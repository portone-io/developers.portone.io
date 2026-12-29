import type { JSX } from "solid-js";

export const blue = "#2563eb";
export const green = "#2b8728";
export const amber = "#ba6c31";
export const gray = "#9aa0a6";
export const red = "#ba313b";

interface Point {
  x: number;
  y: number;
}

export function Label(
  props: Point & {
    kind?: "title" | "sub" | "header" | "note" | "mono" | "tag";
    anchor?: "start" | "end";
    color?: string;
    children: JSX.Element;
  },
) {
  return (
    <text
      x={props.x}
      y={props.y}
      class={`label-${props.kind ?? "tag"}`}
      text-anchor={props.anchor ?? "middle"}
      style={{ fill: props.color }}
    >
      {props.children}
    </text>
  );
}

export function Box(
  props: Point & {
    width: number;
    height: number;
    kind?: "proxy" | "blue" | "green" | "amber" | "off" | "empty" | "wait";
  },
) {
  return (
    <rect
      class="db-box"
      data-kind={props.kind}
      x={props.x}
      y={props.y}
      width={props.width}
      height={props.height}
      rx="8"
    />
  );
}

export type PillKind = "blue" | "green" | "amber" | "off";

export function Pill(
  props: Point & {
    width: number;
    kind?: PillKind;
    children: JSX.Element;
  },
) {
  return (
    <g data-kind={props.kind} class="db-pill">
      <rect x={props.x} y={props.y} width={props.width} height="26" rx="13" />
      <Label x={props.x + props.width / 2} y={props.y + 18}>
        {props.children}
      </Label>
    </g>
  );
}

export function Arrow(props: Readonly<{ id: string; color?: string }>) {
  return (
    <marker
      id={props.id}
      viewBox="0 0 10 10"
      refX="9"
      refY="5"
      markerWidth="6"
      markerHeight="6"
      orient="auto-start-reverse"
    >
      <path d="M0 0 L10 5 L0 10 z" fill={props.color ?? green} />
    </marker>
  );
}
