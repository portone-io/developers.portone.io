import { type JSX, Show } from "solid-js";
import type { Picture as PictureDef } from "vite-imagetools";

import Picture from "./Picture";

type Props =
  | {
      src: string | PictureDef;
      caption?: string;
      width?: string | number;
      children?: never;
    }
  | { src?: never; caption: string; children: JSX.Element };

export default function Figure(props: Props) {
  function content() {
    if (props.src === undefined) return props.children;
    if (typeof props.src === "string") {
      return (
        <img
          class="border"
          src={props.src}
          alt={props.caption}
          width={props.width}
        />
      );
    }
    return (
      <Picture
        picture={props.src}
        alt={props.caption ?? ""}
        width={props.width == null ? undefined : Number(props.width)}
      />
    );
  }

  return (
    <figure class="my-4 flex flex-col items-center gap-2">
      {content()}
      <Show when={props.caption}>
        <figcaption class="text-sm text-slate-5">{props.caption}</figcaption>
      </Show>
    </figure>
  );
}
