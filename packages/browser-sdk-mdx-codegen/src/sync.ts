import fs from "node:fs";
import path from "node:path";

import YAML from "yaml";

import { resolveResources } from "./resolver.ts";
import { parseSchema } from "./schema.ts";
import { schemaFiles } from "./version.ts";

// 문서에서만 제외한 항목입니다. 새 SDK 필드와 열거값은 기본적으로 포함합니다.
// https://github.com/portone-io/developers.portone.io/pull/865
const exclusions: Record<string, string[]> = {
  "entity.Bank.variants": [
    "BANK_OF_KOREA",
    "KOREA_DEVELOPMENT_BANK",
    "EXPORT_IMPORT_BANK_OF_KOREA",
    "LOCAL_NONGHYUP",
    "CITI_BANK_KOREA",
    "JEJU_BANK",
    "KFCC",
    "SHINHYUP",
    "SAVINGS_BANK_KOREA",
    "MORGAN_STANLEY_BANK",
    "HSBC_BANK",
    "DEUTSCHE_BANK",
    "JP_MORGAN_CHASE_BANK",
    "MIZUHO_BANK",
    "MUFG_BANK",
    "BANK_OF_AMERICA_BANK",
    "BNP_PARIBAS_BANK",
    "ICBC",
    "BANK_OF_CHINA",
    "NATIONAL_FORESTRY_COOPERATIVE_FEDERATION",
    "UNITED_OVERSEAS_BANK",
    "BANK_OF_COMMUNICATIONS",
    "CHINA_CONSTRUCTION_BANK",
    "KODIT",
    "KIBO",
    "KAKAO_BANK",
    "TOSS_BANK",
    "KCIS",
    "DAISHIN_SAVINGS_BANK",
    "SBI_SAVINGS_BANK",
    "HK_SAVINGS_BANK",
    "WELCOME_SAVINGS_BANK",
    "SHINHAN_SAVINGS_BANK",
    "KYOBO_SECURITIES",
    "DAISHIN_SECURITIES",
    "MERITZ_SECURITIES",
    "MIRAE_ASSET_SECURITIES",
    "BOOKOOK_SECURITIES",
    "SAMSUNG_SECURITIES",
    "SHINYOUNG_SECURITIES",
    "SHINHAN_FINANCIAL_INVESTMENT",
    "YUANTA_SECURITIES",
    "EUGENE_INVESTMENT_SECURITIES",
    "KAKAO_PAY_SECURITIES",
    "TOSS_SECURITIES",
    "KOREA_FOSS_SECURITIES",
    "HANA_FINANCIAL_INVESTMENT",
    "HI_INVESTMENT_SECURITIES",
    "KOREA_INVESTMENT_SECURITIES",
    "HANWHA_INVESTMENT_SECURITIES",
    "HYUNDAI_MOTOR_SECURITIES",
    "DB_FINANCIAL_INVESTMENT",
    "KB_SECURITIES",
    "KTB_INVESTMENT_SECURITIES",
    "NH_INVESTMENT_SECURITIES",
    "SK_SECURITIES",
    "SCI",
    "KIWOOM_SECURITIES",
    "EBEST_INVESTMENT_SECURITIES",
    "CAPE_INVESTMENT_CERTIFICATE",
  ],
  "entity.Currency.variants": ["XXX"],
  "entity.EasyPayProvider.variants": [
    "CHAI",
    "KPAY",
    "TOSS_BRANDPAY",
    "HYPHEN",
  ],
  "request.LoadPaymentUIRequest.properties": [
    "storeDetails",
    "shippingAddress",
  ],
  "request.PaymentRequestBase.properties": ["shippingAddress"],
  "request.PaymentRequestUnionVirtualAccount.properties": ["fixedOption"],
  "request.PaymentRequestUnionTransfer.properties": ["bankCode"],
  request: ["PaymentRequestUnionVirtualAccountFixedOption"],
  // https://github.com/portone-io/developers.portone.io/pull/1127
  "entity.bypass.identityVerification.InicisUnifiedDirectAgency.variants": [
    "SMS",
  ],
};

function filterV2(source: string): string {
  // 숫자로 보이는 키(01, 02 등)의 원래 표기를 유지합니다.
  const doc = YAML.parseDocument(source, { schema: "failsafe" });
  const [error] = doc.errors;
  if (error) throw error;
  for (const [parent, keys] of Object.entries(exclusions)) {
    for (const key of keys) {
      const field = ["resources", ...parent.split("."), key];
      if (doc.hasIn(field)) doc.deleteIn(field);
    }
  }
  for (const name of ["Installment", "FreeInstallmentPlan"]) {
    const description = doc.getIn(
      ["resources", "entity", name, "description"],
      true,
    );
    if (YAML.isScalar(description) && typeof description.value === "string") {
      description.value = description.value.replace(
        /^## 사용 예시\n[\s\S]*?^## 주의사항\n/m,
        "",
      );
    }
  }

  // SDK 생성기는 JSX 안의 설명을 주석에서 제외하므로 문서용 스키마에서만
  // StoreDetails의 PG별 목록을 감쌉니다. 원문의 안내 문구는 그대로 둡니다.
  const storeDetails = doc.getIn(
    ["resources", "entity", "StoreDetails", "description"],
    true,
  );
  if (YAML.isScalar(storeDetails) && typeof storeDetails.value === "string") {
    const providers = new Map([
      ["KSNET", "ksnet"],
      ["나이스페이먼츠", "nice"],
      ["KG이니시스 일본결제", "inicis_jp"],
    ]);
    storeDetails.value = storeDetails.value.replace(
      /^- (.+)$/gm,
      (_, line: string) => {
        const pg = [...providers].find(([label]) =>
          line.startsWith(label),
        )?.[1];
        if (!pg) throw new Error(`Unknown StoreDetails provider: ${line}`);
        return `<PgSection pgName={(name) => name === '${pg}'}>\n${line}\n</PgSection>`;
      },
    );
  }

  return doc.toString({ lineWidth: 0 });
}

const source = process.argv[2];
if (!source) throw new Error("Expected the browser-sdk schema directory");
const target = path.resolve(import.meta.dirname, "../../../src/schema");
const v1 = fs.readFileSync(path.join(source, schemaFiles.v1), "utf8");
const v2 = filterV2(fs.readFileSync(path.join(source, schemaFiles.v2), "utf8"));

// 두 파일을 쓰기 전에 버전과 외부 참조까지 검증합니다.
resolveResources({ v1: parseSchema(v1), v2: parseSchema(v2) });
fs.writeFileSync(path.join(target, schemaFiles.v1), v1);
fs.writeFileSync(path.join(target, schemaFiles.v2), v2);
