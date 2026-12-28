import { createMemo, Show } from "solid-js";

interface Props {
  src: string;
  filename?: string;
  caption?: string;
  captionInside?: string;
}

export default function File(props: Props) {
  const filename = createMemo(() => {
    if (props.filename) return props.filename;
    return props.src.split("/").pop();
  });
  return (
    <div>
      <a href={props.src} download={filename()} target="_blank">
        <div class="m-4 flex items-center gap-4 rounded-sm border bg-white p-4 transition-transform hover:translate-y-[-2px] hover:text-portone-accent hover:drop-shadow-[0_12px_13px_rgba(0,0,0,0.02)]">
          <i class="icon-[ic--baseline-download] text-2xl" role="img"></i>
          {props.captionInside ?? filename()}
        </div>
      </a>
      <Show when={props.caption}>
        <div>{props.caption}</div>
      </Show>
    </div>
  );
}
