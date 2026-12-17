import type { ListItem, Root } from "mdast";
import type { MdxJsxFlowElement } from "mdast-util-mdx";
import type { Processor } from "unified";
import { SKIP, visit } from "unist-util-visit";
import YAML from "yaml";

import { readSchema, resolveResources } from "./resolver.ts";
import { getResourceRef, type Parameter } from "./schema.ts";

let resources: Record<string, Parameter> | undefined;

function resource(path: string): Parameter {
  resources ??= resolveResources({
    v1: readSchema("v1"),
    v2: readSchema("v2"),
  }).resources;
  const parameter = resources[path];
  if (!parameter || !Object.hasOwn(resources, path)) {
    throw new Error(`Unknown SDK resource: ${path}`);
  }
  return parameter;
}

function resolve(parameter: Parameter): Parameter {
  return parameter.type === "resourceRef"
    ? resolve(resource(getResourceRef(parameter.$ref)))
    : parameter;
}

function fieldDescription(parameter: Parameter): string | undefined {
  if (parameter.description !== undefined) return parameter.description;
  if (parameter.type === "resourceRef") {
    return fieldDescription(resource(getResourceRef(parameter.$ref)));
  }
  if (parameter.type === "array") return fieldDescription(parameter.items);
  return undefined;
}

function fieldsOf(source: Parameter, path: string): Record<string, Parameter> {
  const target = resolve(source);
  if (target.type === "array") return fieldsOf(target.items, path);
  if (target.type === "object" || target.type === "oneOf") {
    return target.properties;
  }
  if (target.type === "intersection") {
    const fields: Record<string, Parameter> = {};
    for (const part of target.types) {
      for (const [key, field] of Object.entries(fieldsOf(part, path))) {
        if (Object.hasOwn(fields, key)) {
          throw new Error(`Ambiguous SDK field: ${path}.${key}`);
        }
        fields[key] = field;
      }
    }
    return fields;
  }
  throw new Error(`Expected SDK object at ${path}`);
}

// The guide supplies the enum values and object details next to the field.
function typeLabel(parameter: Parameter): string {
  const value = resolve(parameter);
  switch (value.type) {
    case "enum":
      return "string";
    case "emptyObject":
    case "oneOf":
    case "intersection":
      return "object";
    case "jsonValue":
      return "JsonValue";
    case "integer":
      return "number";
    case "nullLiteral":
      return "null";
    case "booleanLiteral":
      return String(value.value);
    case "array": {
      const item = typeLabel(value.items);
      return item.includes(" | ") ? `(${item})[]` : `${item}[]`;
    }
    case "union":
      return [...new Set(value.types.map(typeLabel))].join(" | ");
    case "string":
    case "number":
    case "boolean":
    case "json":
    case "object":
      return value.type;
    default:
      throw new Error(`Unsupported SDK field type: ${value.type}`);
  }
}

function expandFields(
  node: MdxJsxFlowElement,
  source: Parameter,
  path: string,
  parseDescription: (text: string) => ListItem["children"],
) {
  const fields = fieldsOf(source, path);
  for (const list of node.children) {
    if (list.type === "mdxJsxFlowElement" && list.name === "Condition") {
      expandFields(list, source, path, parseDescription);
      continue;
    }
    if (list.type !== "list") continue;
    for (const item of list.children) {
      const [first, ...description] = item.children;
      if (first?.type !== "paragraph") continue;
      const [key] = first.children;
      if (!key || first.children.length !== 1) continue;

      // A PG may override an object's type or requiredness but still use SDK fields inside it.
      const shorthand = key.type === "inlineCode";
      const name = shorthand
        ? key.value
        : key.type === "text"
          ? /^(\w+)\??:\s+/.exec(key.value)?.[1]
          : undefined;
      if (!name) continue;
      const field = fields[name];
      if (!field || !Object.hasOwn(fields, name)) {
        if (!shorthand) continue;
        throw new Error(`Unknown SDK field: ${path}.${name}`);
      }
      if (shorthand) {
        const ident = field.deprecated ? `${name}(deprecated)` : name;
        first.children = [
          {
            type: "text",
            value: `${ident}${field.optional ? "?" : ""}: ${typeLabel(field)}`,
          },
        ];
      }
      // A typed field overrides only its declaration, so it keeps the SDK description.
      if (
        description.every(
          (child) =>
            child.type === "mdxJsxFlowElement" &&
            child.name === "Parameter.Details",
        )
      ) {
        const text = fieldDescription(field);
        if (text) item.children.splice(1, 0, ...parseDescription(text));
      }
      for (const child of description) {
        if (
          child.type === "mdxJsxFlowElement" &&
          child.name === "Parameter.Details"
        ) {
          // A union has no single set of field declarations across its variants.
          if (!shorthand && resolve(field).type === "union") continue;
          expandFields(child, field, `${path}.${name}`, parseDescription);
        }
      }
    }
  }
}

// Read the two predicate forms used in SDK descriptions without executing MDX.
function matchesPg(node: MdxJsxFlowElement, pg: string): boolean {
  const attr = node.attributes.find(
    (attr) => attr.type === "mdxJsxAttribute" && attr.name === "pgName",
  );
  const value = attr?.type === "mdxJsxAttribute" && attr.value;
  const statement =
    value && typeof value === "object" && value.data?.estree?.body[0];
  const fn =
    statement &&
    statement.type === "ExpressionStatement" &&
    statement.expression;
  if (
    fn &&
    fn.type === "ArrowFunctionExpression" &&
    fn.params[0]?.type === "Identifier"
  ) {
    const { body } = fn;
    const name = fn.params[0].name;
    if (
      body.type === "BinaryExpression" &&
      body.operator === "===" &&
      body.left.type === "Identifier" &&
      body.left.name === name &&
      body.right.type === "Literal" &&
      typeof body.right.value === "string"
    ) {
      return body.right.value === pg;
    }
    if (
      body.type === "CallExpression" &&
      body.callee.type === "MemberExpression" &&
      !body.callee.computed &&
      body.callee.property.type === "Identifier" &&
      body.callee.property.name === "includes" &&
      body.callee.object.type === "ArrayExpression" &&
      body.arguments.length === 1 &&
      body.arguments[0]?.type === "Identifier" &&
      body.arguments[0].name === name &&
      body.callee.object.elements.every(
        (el) => el?.type === "Literal" && typeof el.value === "string",
      )
    ) {
      return body.callee.object.elements.some(
        (el) => el?.type === "Literal" && el.value === pg,
      );
    }
  }
  throw new Error(`Unsupported PgSection predicate for ${pg}`);
}

function filterPgSections(tree: Root, pg: string) {
  visit(tree, "mdxJsxFlowElement", (node, index, parent) => {
    if (node.name !== "PgSection" || !parent || index === undefined) return;
    const children = matchesPg(node, pg) ? node.children : [];
    parent.children.splice(index, 1, ...children);
    return [SKIP, index];
  });
}

// Expand before remark-param-tree so the UI, headings and Markdown use the same declarations.
export function remarkSdkFields(this: Processor) {
  return (tree: Root) => {
    let needsPgSection = false;
    // Parse with the host MDX parser so links, GFM and JSX survive all pipelines.
    const parseDescription = (text: string) => {
      const description = this.parse(text) as Root;
      visit(description, "mdxJsxFlowElement", (node) => {
        if (node.name === "PgSection") needsPgSection = true;
      });
      return description.children as ListItem["children"];
    };

    visit(tree, "mdxJsxFlowElement", (node) => {
      if (node.name !== "Parameter") return;
      const sdk = node.attributes.find(
        (attr) => attr.type === "mdxJsxAttribute" && attr.name === "sdk",
      );
      if (!sdk) return;
      if (sdk.type !== "mdxJsxAttribute" || typeof sdk.value !== "string") {
        throw new Error("Expected a static SDK resource path");
      }
      node.attributes.splice(node.attributes.indexOf(sdk), 1);
      expandFields(node, resource(sdk.value), sdk.value, parseDescription);
    });

    const frontmatter = tree.children.find((node) => node.type === "yaml");
    if (
      frontmatter?.type === "yaml" &&
      frontmatter.value.includes("targetPg")
    ) {
      const targetPg = YAML.parseDocument(frontmatter.value).get("targetPg");
      if (typeof targetPg === "string" && targetPg !== "dynamic") {
        filterPgSections(tree, targetPg);
        return;
      }
    }

    if (!needsPgSection) return;
    const imported = tree.children.some(
      (node) =>
        node.type === "mdxjsEsm" &&
        node.data?.estree?.body.some(
          (statement) =>
            statement.type === "ImportDeclaration" &&
            statement.specifiers.some((s) => s.local.name === "PgSection"),
        ),
    );
    if (!imported) {
      const esm = this.parse(
        'import { PgSection } from "~/components/PgSection";',
      ) as Root;
      tree.children.unshift(...esm.children);
    }
  };
}
