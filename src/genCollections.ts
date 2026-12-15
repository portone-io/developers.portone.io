import * as fs from "node:fs/promises";
import path from "node:path";

import { subscribe } from "@parcel/watcher";
import { remarkSdkFields } from "@portone-io/browser-sdk-mdx-codegen";
import remarkParamTree from "@portone-io/remark-param-tree";
import fastGlob from "fast-glob";
import Slugger from "github-slugger";
import type { Root } from "mdast";
import { toString } from "mdast-util-to-string";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import remarkStringify from "remark-stringify";
import * as seroval from "seroval";
import { type Plugin, unified } from "unified";
import { visit } from "unist-util-visit";

import type {
  CollectionConfig,
  Import,
  parseFrontmatter,
} from "./content/config.ts";
import type { NavMenuItem, NavMenuPage } from "./state/nav.ts";
import type {
  SystemVersion,
  YamlNavMenuItem,
  YamlNavMenuToplevelItem,
} from "./type.ts";
import { generateSlug } from "./utils/slugs.ts";
import { loadYaml } from "./utils/yaml.ts";

type Collection = {
  files: Set<string>;
  entries: Map<string, CollectionEntry>;
};

type CollectionEntry = {
  slug: string;
  file: string;
  frontmatter: unknown;
  headings: Heading[];
  imports: Import[];
};

type ParseFrontmatter = typeof parseFrontmatter;

const docsNavNames = ["opi", "sdk", "platform"] as const;
type DocsNavName = (typeof docsNavNames)[number];

export type Heading = {
  title: string;
  id: string;
  depth: number;
  children: Heading[];
};

type NavMenuFrontmatter = {
  title?: string;
};

type NavMenuFrontmatters = Record<string, NavMenuFrontmatter>;

const cwd = process.cwd();

async function getCollection(
  config: CollectionConfig,
  outDir: string,
  parseFrontmatter: ParseFrontmatter,
  changedFiles?: Set<string>,
): Promise<Collection> {
  let files = changedFiles;
  if (!files) {
    const allFiles = await fastGlob(
      `${fastGlob.escapePath(config.path)}/**/*.mdx`,
    );
    files = new Set(allFiles.filter((path) => !path.includes("/_")));
  }

  const entries = await Promise.all(
    [...files].map(async (file) => {
      const slug = generateSlug(file, config.path);
      const content = await fs.readFile(file, "utf-8");
      const parsed = await parseMdx(
        config,
        file,
        content,
        outDir,
        parseFrontmatter,
      );
      return [slug, { slug, file, ...parsed }] as const;
    }),
  );

  return { files, entries: new Map(entries) };
}

async function parseMdx(
  config: CollectionConfig,
  fileName: string,
  content: string,
  outDir: string,
  parseFrontmatter: ParseFrontmatter,
) {
  const result = await unified()
    .use(remarkParse)
    .use(remarkStringify)
    .use(remarkMdx)
    .use(remarkGfm)
    .use(remarkSdkFields)
    .use(remarkFrontmatter)
    .use(remarkParamTree)
    .use(remarkHeadings)
    .use(function () {
      return function (_, file) {
        const match = file.toString().match(/^---\n([\s\S]*?)\n---\n/);
        file.data.frontmatter = match?.[1] ? loadYaml(match[1]) : {};
      };
    })
    .process(content);

  const data = result.data as {
    headings: Heading[];
    frontmatter: unknown;
  };

  const { imports, data: frontmatter } = await parseFrontmatter(
    fileName,
    outDir,
    data.frontmatter,
    config.entrySchema,
  );

  return {
    headings: data.headings,
    imports,
    frontmatter,
  };
}

async function generate(watch = false) {
  const { config, parseFrontmatter } = (await import(
    `./content/config.ts?t=${Date.now()}`
  )) as typeof import("./content/config.ts");

  const outDir = path.join(import.meta.dirname, "./content/__generated__");

  const collections = new Map(
    await Promise.all(
      Object.entries(config).map(async ([name, config]) => {
        const collection = await getCollection(
          config,
          outDir,
          parseFrontmatter,
        );
        await writeCollection(name, collection, outDir);
        return [name, collection] as const;
      }),
    ),
  );

  await writeIndex(collections, outDir);
  await writeThumbnail(collections, path.join(outDir, "client"));
  await writeTitleMap(collections, path.join(outDir, "client"));
  await writeVersionMap(collections, path.join(outDir, "client"));
  await writeNavMenu(collections, path.join(outDir, "client"));
  if (!watch) return () => {};

  const subscriptions = await Promise.all(
    Object.entries(config).map(([name, config]) =>
      subscribe(path.join(cwd, config.path), (err, events) => {
        if (err) {
          console.error(err);
          return;
        }

        let collection = collections.get(name);
        let files: Set<string> | undefined;

        for (const event of events) {
          const file = path.relative(cwd, event.path);
          if (event.type === "update" && collection?.files.has(file)) {
            if (!files) files = new Set();
            files.add(file);
          } else {
            files = undefined;
            break;
          }
        }

        void getCollection(config, outDir, parseFrontmatter, files).then(
          async (newCollection) => {
            if (!collection) {
              collections.set(name, newCollection);
              collection = newCollection;
              await writeCollection(name, collection, outDir);
              await writeIndex(collections, outDir);
              await writeThumbnail(collections, path.join(outDir, "client"));
              await writeTitleMap(collections, path.join(outDir, "client"));
              await writeVersionMap(collections, path.join(outDir, "client"));
              await writeNavMenu(collections, path.join(outDir, "client"));
            } else {
              for (const [slug, entry] of newCollection.entries) {
                collection.entries.set(slug, entry);
              }
              await writeCollection(name, collection, outDir);
              await writeThumbnail(collections, path.join(outDir, "client"));
              await writeTitleMap(collections, path.join(outDir, "client"));
              await writeVersionMap(collections, path.join(outDir, "client"));
              await writeNavMenu(collections, path.join(outDir, "client"));
            }
          },
        );
      }),
    ),
  );

  return () => Promise.allSettled(subscriptions.map((s) => s.unsubscribe()));
}

async function writeCollection(
  name: string,
  collection: Collection,
  outDir: string,
) {
  const content = `// @vinxi-ignore-style-collection
/* eslint-disable */

import "#server-only";

${[...collection.entries.values()]
  .flatMap((entry) => entry.imports)
  .map(
    ({ ident, path }) =>
      `import ${ident} from "${path.replaceAll("\\", "/")}";`,
  )
  .join("\n")}

// prettier-ignore
export const ${name} = {
${[...collection.entries.values()]
  .map(
    (entry) => `  ${JSON.stringify(entry.slug)}: {
    file: ${JSON.stringify(entry.file)},
    slug: ${JSON.stringify(entry.slug)},
    frontmatter: ${seroval.serialize(entry.frontmatter).replaceAll(/\{ident:"(import_[0-9a-fA-F]+?)"\}/g, "$1")},
    headings: ${JSON.stringify(entry.headings)},
  },`,
  )
  .join("\n")}
};
`;

  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, `${name}.ts`), content);
}

async function writeIndex(
  collections: Map<string, Collection>,
  outDir: string,
) {
  const content = `// @vinxi-ignore-style-collection
/* eslint-disable */

import "#server-only";

${[...collections.keys()].map((name) => `import { ${name} } from "./${name}";`).join("\n")}

export { ${[...collections.keys()].join(", ")} };

export type Contents = {
${[...collections.keys()].map((name) => `  ${name}: typeof ${name};`).join("\n")}
};
`;

  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, "index.ts"), content);
}

async function writeThumbnail(
  collections: Map<string, Collection>,
  outDir: string,
) {
  const thumbnails = [...collections.values()]
    .flatMap((entry) => [...entry.entries.values()])
    .flatMap((entry) => entry.frontmatter as { thumbnail: { ident: string } }[])
    .map(({ thumbnail }) => thumbnail)
    .filter((thumbnail) => thumbnail && thumbnail.ident);
  const content = `// @vinxi-ignore-style-collection
/* eslint-disable */

${[...collections.values()]
  .flatMap((entry) => [...entry.entries.values()])
  .flatMap((entry) => [...entry.imports])
  .filter(({ ident }) => thumbnails.some((t) => t.ident === ident))
  .map(({ path }) => `import "../${path.replaceAll("\\", "/")}";`)
  .join("\n")}
`;

  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, "thumbnail.ts"), content);
}

async function writeTitleMap(
  collections: Map<string, Collection>,
  outDir: string,
) {
  const entries: [string, string][] = [];

  for (const name of docsNavNames) {
    const collection = collections.get(name);
    if (!collection) continue;

    for (const entry of collection.entries.values()) {
      const frontmatter = entry.frontmatter as { title?: string };
      if (!frontmatter.title) continue;

      entries.push([`/${name}/${entry.slug}`, frontmatter.title]);
    }
  }

  const content = `// @vinxi-ignore-style-collection
/* eslint-disable */

export const titleMap: Record<string, string> = ${JSON.stringify(Object.fromEntries(entries))};
`;

  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, "titleMap.ts"), content);
}

async function writeVersionMap(
  collections: Map<string, Collection>,
  outDir: string,
) {
  const entries: [string, SystemVersion[]][] = [];

  for (const name of docsNavNames) {
    const collection = collections.get(name);
    if (!collection) continue;

    for (const entry of collection.entries.values()) {
      const frontmatter = entry.frontmatter as {
        targetVersions?: SystemVersion[];
      };
      if (!frontmatter.targetVersions) continue;
      entries.push([`/${name}/${entry.slug}`, frontmatter.targetVersions]);
    }
  }

  const content = `// @vinxi-ignore-style-collection
/* eslint-disable */

import type { SystemVersion } from "~/type";

export const versionMap: Record<string, SystemVersion[]> = ${JSON.stringify(Object.fromEntries(entries))};
`;

  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, "versionMap.ts"), content);
}

async function writeNavMenu(
  collections: Map<string, Collection>,
  outDir: string,
) {
  const navYamlPaths: Record<DocsNavName, string> = {
    opi: "src/routes/(root)/opi/ko/_nav.yaml",
    sdk: "src/routes/(root)/sdk/ko/_nav.yaml",
    platform: "src/routes/(root)/platform/ko/_nav.yaml",
  };

  const navMenuEntries = await Promise.all(
    docsNavNames.map(async (name) => {
      const yaml = loadYaml(
        await fs.readFile(navYamlPaths[name], "utf-8"),
      ) as YamlNavMenuToplevelItem[];
      const frontmatters = getNavFrontmatters(collections.get(name));
      return [name, toNavMenuItems(name, yaml, frontmatters)] as const;
    }),
  );

  const navMenu = {
    ko: Object.fromEntries(navMenuEntries),
  };

  const content = `// @vinxi-ignore-style-collection
/* eslint-disable */

import type { NavMenuItem } from "~/state/nav";
import type { Lang } from "~/type";

type DocsNavName = "opi" | "sdk" | "platform";

export const navMenu = ${JSON.stringify(navMenu)} satisfies Record<Lang, Record<DocsNavName, NavMenuItem[]>>;
`;

  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, "navMenu.ts"), content);
}

function getNavFrontmatters(collection?: Collection): NavMenuFrontmatters {
  if (!collection) return {};

  return [...collection.entries.values()].reduce((acc, entry) => {
    acc[`/${entry.slug}`] = entry.frontmatter ?? {};
    return acc;
  }, {} as NavMenuFrontmatters);
}

function toNavMenuItems(
  baseDir: DocsNavName,
  yaml: YamlNavMenuToplevelItem[] | YamlNavMenuItem[],
  frontmatters: NavMenuFrontmatters,
  systemVersion?: SystemVersion,
): NavMenuItem[] {
  return yaml.map((item) => {
    if (item === "===") {
      return {
        type: "page",
        path: "===",
        title: "",
        items: [],
        systemVersion,
      };
    }

    if (typeof item === "string") {
      return {
        type: "page",
        path: `/${baseDir}${item}`,
        title: frontmatters[item]?.title || "",
        items: [],
        systemVersion,
      };
    } else if ("slug" in item) {
      const nextSystemVersion = item.systemVersion || systemVersion;
      return {
        type: "page",
        path: `/${baseDir}${item.slug}`,
        title: frontmatters[item.slug]?.title || "",
        items: item.items
          ? (toNavMenuItems(
              baseDir,
              item.items,
              frontmatters,
              nextSystemVersion,
            ) as NavMenuPage[])
          : [],
        systemVersion: nextSystemVersion,
      };
    } else if ("href" in item) {
      const nextSystemVersion = item.systemVersion || systemVersion;
      return {
        type: "page",
        path: `/${baseDir}${item.href}`,
        title: item.label,
        items: item.items
          ? (toNavMenuItems(
              baseDir,
              item.items,
              frontmatters,
              nextSystemVersion,
            ) as NavMenuPage[])
          : [],
        systemVersion: nextSystemVersion,
      };
    } else {
      const nextSystemVersion = item.systemVersion || systemVersion;
      return {
        type: "group",
        label: item.label,
        items: toNavMenuItems(
          baseDir,
          item.items,
          frontmatters,
          nextSystemVersion,
        ) as NavMenuPage[],
        systemVersion: nextSystemVersion,
      };
    }
  });
}

if (process.argv[2] === "watch") {
  try {
    let dispose: () => (void | Promise<void>) | undefined =
      await generate(true);

    await subscribe(
      path.join(import.meta.dirname, "./content"),
      async (error) => {
        await dispose?.();
        if (error) {
          console.error(error);
          return;
        }

        try {
          dispose = await generate(true);
        } catch (e) {
          console.error(e);
        }
      },
      { ignore: ["__generated__"] },
    );
  } catch (e) {
    console.error(e);
  }
} else {
  await generate();
}

function remarkHeadings(): ReturnType<Plugin<[], Root>> {
  return function (tree, file) {
    const headings: Heading[] = [];
    const slugger = new Slugger();
    let stack: Heading[] = [];

    visit(tree, "heading", (node) => {
      const value = toString(node, { includeImageAlt: false });
      const newHeading: Heading = {
        title: value,
        id: slugger.slug(value),
        depth: node.depth,
        children: [],
      };

      const parent = stack.findLast((h) => h.depth < node.depth);
      if (!parent) {
        headings.push(newHeading);
        stack = [newHeading];
      } else {
        parent.children.push(newHeading);
        stack.splice(
          stack.indexOf(parent) + 1,
          Number.POSITIVE_INFINITY,
          newHeading,
        );
      }
    });

    file.data.headings = headings;
  };
}
