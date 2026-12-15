import { createSignal, onCleanup, onMount } from "solid-js";

interface Props {
  /** 같은 origin 에서 서빙되는 HTML 페이지 경로 (예: `/blog/<slug>/figure.html`) */
  src: string;
  /** iframe 의 접근성 제목 */
  title: string;
  /** 높이 메시지를 받기 전까지 사용할 높이(px) */
  initialHeight?: number;
}

type HeightMessage = { type: "html-embed:height"; height: number };

function isHeightMessage(data: unknown): data is HeightMessage {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { type?: unknown }).type === "html-embed:height" &&
    typeof (data as { height?: unknown }).height === "number"
  );
}

/**
 * 독립된 HTML 페이지(인터랙티브 그림 등)를 테두리 없는 iframe 으로 본문에 넣습니다.
 * 임베드되는 페이지는 `{ type: "html-embed:height", height }` 메시지를
 * `postMessage` 로 보내서 iframe 높이를 맞춥니다.
 * `{ type: "html-embed:ping" }` 메시지를 받으면 높이를 다시 보내야 합니다.
 */
export default function HtmlEmbed(props: Props) {
  let iframe: HTMLIFrameElement | undefined;
  const [height, setHeight] = createSignal<number>();

  const ping = () => {
    iframe?.contentWindow?.postMessage(
      { type: "html-embed:ping" },
      window.location.origin,
    );
  };

  onMount(() => {
    const onMessage = (event: MessageEvent) => {
      if (!iframe || event.source !== iframe.contentWindow) return;
      if (event.origin !== window.location.origin) return;
      const data: unknown = event.data;
      if (isHeightMessage(data) && data.height > 0) {
        setHeight(Math.ceil(data.height));
      }
    };
    window.addEventListener("message", onMessage);
    onCleanup(() => window.removeEventListener("message", onMessage));
    // hydration 전에 iframe 이 이미 로드되어 메시지를 놓쳤을 수 있으므로 다시 요청합니다.
    ping();
  });

  return (
    <iframe
      ref={iframe}
      src={props.src}
      title={props.title}
      loading="lazy"
      onLoad={ping}
      class="my-10 block w-full border-0"
      style={{ height: `${height() ?? props.initialHeight ?? 480}px` }}
    />
  );
}
