import YAML from "yaml";

import type { SdkVersion } from "./version.ts";

export interface Schema {
  sdkVersion: SdkVersion;
  flags: Record<string, Flag>;
  resources: Resource;
  methods: Record<string, Method>;
}

export interface Flag {
  description: string;
}

type Resource = Parameter | { [key: string]: Resource };

export type Parameter = {
  name?: string;
  description?: string;
  optional?: boolean;
  flagOptions?: Record<string, FlagOption>;
  deprecated?: boolean;
} & ParameterType;

export type ParameterType =
  | { type: "string" }
  | { type: "stringLiteral"; value: string }
  | { type: "integer" }
  | { type: "number" }
  | { type: "boolean" }
  | { type: "booleanLiteral"; value: boolean }
  | { type: "nullLiteral" }
  | { type: "array"; items: Parameter; hideIfEmpty?: boolean }
  | {
      type: "object";
      properties: Record<string, Parameter>;
      hideIfEmpty?: boolean;
    }
  | { type: "emptyObject" }
  | {
      type: "enum";
      variants: Record<string, EnumVariant>;
      valuePrefix?: string;
    }
  | {
      type: "oneOf";
      properties: Record<string, Parameter>;
      hideIfEmpty?: boolean;
    }
  | {
      type: "union";
      types: (Parameter & { alias?: string })[];
      hideIfEmpty?: boolean;
    }
  | { type: "intersection"; types: Parameter[]; hideIfEmpty?: boolean }
  | {
      type: "discriminatedUnion";
      types: Record<string, Parameter>;
      discriminator: string;
      optional?: boolean;
      hideIfEmpty?: boolean;
    }
  | { type: "resourceRef"; $ref: string }
  | {
      type: "error";
      transactionType?: string;
      properties: Record<string, Parameter>;
    }
  | { type: "json" }
  | { type: "jsonValue" };

export interface EnumVariant {
  description?: string;
}

export interface FlagOption {
  visible?: boolean;
}

export interface Method {
  description?: string;
  input: Parameter;
  callbacks?: Record<string, Callback>;
  output?: Parameter;
}

export interface Callback {
  description?: string;
  input: Record<string, Parameter>;
}

export function getResourceRef(resourceRef: string): string {
  return resourceRef.replace(/^#\/resources\//, "");
}

export function parseSchema(yamlText: string): Schema {
  const data: unknown = YAML.parse(yamlText);
  return data as Schema;
}

export function makeResourceMap(
  resources: Resource,
): Record<string, Parameter> {
  const index: Record<string, Parameter> = {};

  function collectResources(path: string, resource: Resource): void {
    if (isParameter(resource)) {
      index[path] = resource;
    } else {
      for (const key in resource) {
        const newPath = path ? `${path}/${key}` : key;
        collectResources(newPath, resource[key]!);
      }
    }
  }

  collectResources("", resources);
  return index;
}

function isParameter(obj: unknown): obj is Parameter {
  if (obj && typeof obj === "object") {
    if ("name" in obj && "parameter" in obj) {
      return true;
    }
    if ("type" in obj) {
      return true;
    }
  }
  return false;
}
