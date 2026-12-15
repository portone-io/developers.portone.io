import clsx from "clsx";
import { type JSXElement, type ParentProps, Show } from "solid-js";

import { ParameterIdent } from "./ParameterIdent";

type ParameterDeclarationProps = {
  class?: string;
  ident?: JSXElement;
  type: JSXElement;
  optional?: boolean;
  deprecated?: boolean;
} & ParentProps;

export function ParameterDeclaration(props: ParameterDeclarationProps) {
  // Handwritten V1 guides also use identifiers such as "pg(deprecated)".
  const legacySuffix = "(deprecated)";
  const hasSuffix = () =>
    typeof props.ident === "string" && props.ident.endsWith(legacySuffix);
  const ident = () =>
    typeof props.ident === "string" && hasSuffix()
      ? props.ident.slice(0, -legacySuffix.length)
      : props.ident;

  return (
    <span class={clsx("text-slate-7", props.class)}>
      <Show when={props.ident}>
        <ParameterIdent>{ident()}</ParameterIdent>
        <span class="font-mono">
          {props.optional === true ? "?" : ""}
          {": "}
        </span>
      </Show>
      {props.type}
      <Show when={props.deprecated || hasSuffix()}>
        <span class="ml-2 inline-block rounded bg-orange-1 px-1.5 py-0.5 text-xs font-medium text-orange-8">
          사용 중단 예정
        </span>
      </Show>
    </span>
  );
}
