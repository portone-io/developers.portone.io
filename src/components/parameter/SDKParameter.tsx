import { createMemo } from "solid-js";
import { Dynamic } from "solid-js/web";

import { browserSdk as v1 } from "./__generated__/v1/index.ts";
import { browserSdk as v2 } from "./__generated__/v2/index.ts";

type SDKParameterProps = (
  | { version: "v1"; path: keyof typeof v1 }
  | { version?: "v2"; path: keyof typeof v2 }
) & {
  ident?: string;
  optional?: boolean;
  /** default: `full` */
  mode?:
    "full" | "type-only" | "ident-only" | "ident-and-type" | "details-only";
};

export function SDKParameter(props: SDKParameterProps) {
  const option = createMemo(() => {
    if (props.mode === undefined || props.mode === "full") {
      return "typeDef";
    }
    if (props.mode === "details-only") {
      return "details";
    }
    return "type";
  });

  const resource = createMemo(() =>
    props.version === "v1" ? v1[props.path] : v2[props.path],
  );

  return (
    <Dynamic
      component={resource()[option()]}
      ident={props.ident}
      optional={props.optional}
    />
  );
}
