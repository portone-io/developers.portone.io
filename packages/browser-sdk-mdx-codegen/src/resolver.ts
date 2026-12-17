import fs from "node:fs";
import path from "node:path";

import {
  makeResourceMap,
  type Parameter,
  parseSchema,
  type Schema,
} from "./schema.ts";
import { schemaFiles, type SdkVersion } from "./version.ts";

export function readSchema(version: SdkVersion) {
  const file = path.resolve(
    import.meta.dirname,
    "../../../src/schema",
    schemaFiles[version],
  );
  return parseSchema(fs.readFileSync(file, "utf8"));
}

// Keep public paths local to each index. Generated imports use versioned paths
// so a V1 reference into V2 continues to resolve its own children in V2.
export function resolveResources(schemas: Record<SdkVersion, Schema>) {
  const resources: Record<string, Parameter> = {};
  const versions = Object.keys(schemaFiles) as SdkVersion[];
  const maps = {
    v1: makeResourceMap(schemas.v1.resources),
    v2: makeResourceMap(schemas.v2.resources),
  };

  for (const version of versions) {
    if (schemas[version].sdkVersion !== version) {
      throw new Error(
        `${schemaFiles[version]} must declare sdkVersion: ${version}`,
      );
    }
  }

  function resolve(parameter: Parameter, version: SdkVersion, source: string) {
    if (parameter.type === "resourceRef") {
      const [file, key, extra] = parameter.$ref.split("#/resources/");
      const target =
        file === ""
          ? version
          : versions.find((v) => file === `./${schemaFiles[v]}`);
      if (
        extra !== undefined ||
        !target ||
        !key ||
        !Object.hasOwn(maps[target], key)
      ) {
        throw new Error(
          `Unresolved SDK reference in ${source}: ${parameter.$ref}`,
        );
      }
      parameter.$ref = `#/resources/${target}/${key}`;
    } else if (parameter.type === "array") {
      resolve(parameter.items, version, source);
    } else if ("properties" in parameter || "types" in parameter) {
      const children =
        "properties" in parameter ? parameter.properties : parameter.types;
      for (const child of Object.values(children)) {
        resolve(child, version, source);
      }
    }
  }

  for (const version of versions) {
    for (const [key, parameter] of Object.entries(maps[version])) {
      const source = `${version}/${key}`;
      const resolved = structuredClone(parameter);
      resolve(resolved, version, source);
      resources[source] = resolved;
    }
  }

  return { resources, maps };
}
