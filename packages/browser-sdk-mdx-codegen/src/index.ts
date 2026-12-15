import fs from "node:fs";
import path from "node:path";

import { TypescriptWriter } from "./common.ts";
import { generateParameter } from "./parameter.ts";
import { readSchema, resolveResources } from "./resolver.ts";
import { type Parameter, type Schema } from "./schema.ts";
import type { SdkVersion } from "./version.ts";

export { remarkSdkFields } from "./remark-sdk-fields.ts";
export { schemaFiles, sdkVersion } from "./version.ts";

export function generate(root: string, schemas: Record<SdkVersion, Schema>) {
  const { resources, maps } = resolveResources(schemas);
  const srcPath = path.resolve(root, "__generated__");
  if (fs.existsSync(srcPath)) {
    fs.rmSync(srcPath, { recursive: true });
  }
  fs.mkdirSync(srcPath, { recursive: true });
  generateParameterDirectory(srcPath, resources);
  generateIndex(path.join(srcPath, "v1"), maps.v1);
  generateIndex(path.join(srcPath, "v2"), maps.v2);
}

function generateFlagsFile(flags: Schema["flags"], outputPath: string) {
  const writer = TypescriptWriter();

  writer.writeLine("// @vinxi-ignore-style-collection");
  writer.writeLine("/* eslint-disable */");
  writer.writeLine("");
  writer.writeLine('import { z } from "zod";');
  writer.writeLine("");

  const flagKeys = Object.keys(flags);

  writer.writeLine("export const Flags = z.enum([");
  writer.indent();
  flagKeys.forEach((flag, index) => {
    const isLast = index === flagKeys.length - 1;
    writer.writeLine(`"${flag}"${isLast ? "" : ","}`);
  });
  writer.outdent();
  writer.writeLine("]);");
  writer.writeLine("export type Flags = z.infer<typeof Flags>;");

  const dir = path.dirname(outputPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(outputPath, writer.content);
}

function generateParameterDirectory(
  srcPath: string,
  resourceMap: Record<string, Parameter>,
) {
  for (const [key, value] of Object.entries(resourceMap)) {
    const parameterPath = path.join(srcPath, key);
    fs.mkdirSync(parameterPath, { recursive: true });
    generateParameter({
      parameter: value,
      parameterPath,
      resourceMap,
    });
  }
}

function generateIndex(
  srcPath: string,
  resourceMap: Record<string, Parameter>,
) {
  fs.mkdirSync(srcPath, { recursive: true });
  const writer = TypescriptWriter();
  writer.writeLine('import { lazy } from "solid-js";');
  writer.writeLine("");

  writer.writeLine("export const browserSdk = {");
  writer.indent();

  for (const [key, _] of Object.entries(resourceMap)) {
    const resourcePath = key;
    const relativePath = `./${path.posix.join(resourcePath, "index.ts")}`;

    writer.writeLine(`"#/resources/${resourcePath}": {`);
    writer.indent();
    writer.writeLine("typeDef: lazy(() =>");
    writer.indent();
    writer.writeLine(
      `import("${relativePath}").then(({ TypeDef }) => ({ default: TypeDef })),`,
    );
    writer.outdent();
    writer.writeLine("),");
    writer.writeLine("type: lazy(() =>");
    writer.indent();
    writer.writeLine(
      `import("${relativePath}").then(({ Type }) => ({ default: Type })),`,
    );
    writer.outdent();
    writer.writeLine("),");
    writer.writeLine("details: lazy(() =>");
    writer.indent();
    writer.writeLine(
      `import("${relativePath}").then(({ Details }) => ({ default: Details })),`,
    );
    writer.outdent();
    writer.writeLine("),");
    writer.writeLine("description: lazy(() =>");
    writer.indent();
    writer.writeLine(
      `import("${relativePath}").then(({ Description }) => ({ default: Description })),`,
    );
    writer.outdent();
    writer.writeLine("),");
    writer.outdent();
    writer.writeLine("},");
  }

  writer.outdent();
  writer.writeLine("};");

  // Write index.ts file
  fs.writeFileSync(path.posix.join(srcPath, "index.ts"), writer.content);
}

if (import.meta.main) {
  const v1 = readSchema("v1");
  const v2 = readSchema("v2");
  generate(
    path.resolve(import.meta.dirname, "../../../src/components/parameter"),
    { v1, v2 },
  );
  generateFlagsFile(
    { ...v2.flags, ...v1.flags },
    path.resolve(
      import.meta.dirname,
      "../../../src/types/__generated__/flags.ts",
    ),
  );
}
