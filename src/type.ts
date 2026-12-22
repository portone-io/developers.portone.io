import { z } from "zod";

import { Flags } from "./types/__generated__/flags.ts";

export const Lang = z.enum(["ko"]);
export type Lang = z.infer<typeof Lang>;

export const isLang = (v: unknown) => Lang.safeParse(v).success;

export const SystemVersion = z.enum(["v1", "v2"]);
export type SystemVersion = z.infer<typeof SystemVersion>;

// PGs that have integration guides but no SDK flag.
const guideOnlyGateways = [
  "bluewalnut",
  "danal",
  "daou",
  "galaxia",
  "payco",
  "settle",
  "smilepay",
] as const;

export const PaymentGateway = z.enum([...Flags.options, ...guideOnlyGateways]);
export type PaymentGateway = z.infer<typeof PaymentGateway>;

export type YamlNavMenuToplevelItem =
  | YamlNavMenuPageSugar
  | YamlNavMenuPage
  | YamlNavMenuExternalPage
  | YamlNavMenuGroup;
export type YamlNavMenuItem =
  YamlNavMenuPageSugar | YamlNavMenuPage | YamlNavMenuExternalPage;
type YamlNavMenuPageSugar = string;
interface YamlNavMenuPage {
  slug: string;
  items?: YamlNavMenuItem[];
  systemVersion?: SystemVersion;
}
interface YamlNavMenuExternalPage {
  label: string;
  href: string;
  items?: YamlNavMenuItem[];
  systemVersion?: SystemVersion;
}
interface YamlNavMenuGroup {
  label: string;
  items: YamlNavMenuItem[];
  systemVersion: SystemVersion;
}
