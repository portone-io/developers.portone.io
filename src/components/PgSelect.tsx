import { Select } from "@kobalte/core/select";
import { createMemo, Show } from "solid-js";
import type { Picture as VitePicture } from "vite-imagetools";

import eximbayLogo from "~/assets/pg-circle/eximbay.png";
import inicisLogo from "~/assets/pg-circle/inicis.png";
import kakaoLogo from "~/assets/pg-circle/kakao.png";
import kcpLogo from "~/assets/pg-circle/kcp.png";
import kpnLogo from "~/assets/pg-circle/kpn.png";
import ksnetLogo from "~/assets/pg-circle/ksnet.png";
import naverLogo from "~/assets/pg-circle/naver.png";
import niceLogo from "~/assets/pg-circle/nice.png";
import payletterLogo from "~/assets/pg-circle/payletter.png";
import paypalLogo from "~/assets/pg-circle/paypal.png";
import portoneLogo from "~/assets/pg-circle/portone.svg?url";
import smartroLogo from "~/assets/pg-circle/smartro.png";
import tossLogo from "~/assets/pg-circle/toss.png";
import tripleALogo from "~/assets/pg-circle/triple-a.png";
import welcomeLogo from "~/assets/pg-circle/welcome.png";
import { usePaymentGateway } from "~/state/payment-gateway";
import type { PaymentGateway } from "~/type";
import { Flags } from "~/types/__generated__/flags";

export type PgSelectOption = {
  label: string;
  icon?: VitePicture | string;
};

export const PgOptions: Record<PaymentGateway | "all", PgSelectOption> = {
  all: { label: "모든 PG사", icon: portoneLogo },
  nice: { label: "나이스정보통신", icon: niceLogo },
  smartro: { label: "스마트로", icon: smartroLogo },
  toss: { label: "토스페이먼츠", icon: tossLogo },
  kpn: { label: "한국결제네트웍스", icon: kpnLogo },
  inicis: { label: "KG이니시스", icon: inicisLogo },
  ksnet: { label: "KSNET", icon: ksnetLogo },
  kcp: { label: "NHN KCP", icon: kcpLogo },
  kakao: { label: "카카오페이", icon: kakaoLogo },
  naver: { label: "네이버페이", icon: naverLogo },
  tosspay: { label: "토스페이", icon: tossLogo },
  eximbay: { label: "엑심베이", icon: eximbayLogo },
  toss_brandpay: { label: "토스브랜드페이", icon: tossLogo },
  welcome: { label: "웰컴페이먼츠", icon: welcomeLogo },
  inicis_jp: { label: "KG이니시스(일본)", icon: inicisLogo },
  payletter_global: { label: "페이레터해외결제", icon: payletterLogo },
  triple_a: { label: "Triple-A", icon: tripleALogo },
  hyphen: { label: "하이픈" },
  kicc: { label: "한국정보통신(KICC)" },
  paymentwall: { label: "페이먼트월" },
  hecto_global: { label: "헥토파이낸셜 해외결제" },
  mobilians: { label: "KG파이낸셜(모빌리언스)" },
  paypal: { label: "페이팔", icon: paypalLogo },
  payletter: { label: "페이레터", icon: payletterLogo },
  bluewalnut: { label: "블루월넛" },
  danal: { label: "다날" },
  daou: { label: "키움페이" },
  galaxia: { label: "갤럭시아머니트리" },
  payco: { label: "페이코" },
  settle: { label: "헥토파이낸셜" },
  smilepay: { label: "스마일페이" },
};

export function PgIcon(props: { pg: PaymentGateway | "all"; class: string }) {
  return (
    <Show
      when={PgOptions[props.pg].icon}
      keyed
      fallback={<span class={props.class} aria-hidden="true" />}
    >
      {(icon) => (
        <img
          src={typeof icon === "string" ? icon : icon.img.src}
          alt=""
          class={`rounded-full ${props.class}`}
        />
      )}
    </Show>
  );
}

const sdkOptions: (PaymentGateway | "all")[] = ["all", ...Flags.options];

interface PgSelectProps {
  class?: string;
  options?: (keyof typeof PgOptions)[];
}

export function PgSelect(props: PgSelectProps) {
  const { paymentGateway, setPaymentGateway } = usePaymentGateway();
  const handleChange = (pgName: PaymentGateway | "all" | null) => {
    if (!pgName) return;
    setPaymentGateway(pgName);
  };
  return (
    <Select
      class={props.class}
      value={paymentGateway()}
      onChange={handleChange}
      options={props.options ?? sdkOptions}
      placeholder="PG사 선택"
      disallowEmptySelection
      itemComponent={(props) => {
        const optionInfo = createMemo(() => PgOptions[props.item.rawValue]);
        return (
          <Select.Item
            class="flex cursor-default gap-1.5 rounded-md px-1 py-1.5 text-[#09090B] data-[disabled]:text-slate-5 [&:not([data-disabled])]:hover:bg-[#F3F4F6]"
            item={props.item}
          >
            <div class="flex w-5 items-center">
              <Select.ItemIndicator class="flex">
                <i class="icon-[ic--round-check] inline-block" />
              </Select.ItemIndicator>
            </div>
            <PgIcon pg={props.item.rawValue} class="h-5 w-5" />
            <Select.ItemLabel class="text-sm font-medium">
              {optionInfo().label}
            </Select.ItemLabel>
          </Select.Item>
        );
      }}
    >
      <Select.Trigger
        class="flex items-center gap-1 px-3 py-2"
        aria-label="Payment Gateway"
      >
        <Select.Value<
          PaymentGateway | "all" | undefined
        > class="text-sm font-medium text-[#09090B]">
          {(state) => {
            const selectedOption = () => state.selectedOption() ?? "all";
            return (
              <div class="flex gap-1.5">
                <PgIcon pg={selectedOption()} class="h-5 w-5" />
                {PgOptions[selectedOption()].label}
              </div>
            );
          }}
        </Select.Value>
        <Select.Icon class="flex items-center">
          <i class="icon-[ic--baseline-keyboard-arrow-down] inline-block text-xl" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content class="z-dropdown-link max-h-[min(28rem,var(--kb-popper-content-available-height))] overflow-y-auto rounded-md border bg-white p-1.5 shadow-md">
          <Select.Listbox class="flex flex-col gap-0.5" />
        </Select.Content>
      </Select.Portal>
    </Select>
  );
}
