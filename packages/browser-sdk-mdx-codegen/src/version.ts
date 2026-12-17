export const schemaFiles = {
  v1: "browser-sdk-v1.yml",
  v2: "browser-sdk.yml",
} as const;

export type SdkVersion = keyof typeof schemaFiles;

export function sdkVersion(value: unknown): SdkVersion {
  if (value === undefined) return "v2";
  if (value === "v1" || value === "v2") return value;
  throw new Error(`Invalid SDKParameter version: ${JSON.stringify(value)}`);
}
