import "./diagram.css";

import {
  type Accessor,
  createSignal,
  For,
  type JSX,
  onCleanup,
  Show,
} from "solid-js";

export interface Step {
  title: string;
  description: () => JSX.Element;
  status?: string;
  tone?: "warn" | "bad" | "ok";
  meter?: [percent: number, value: string];
}

interface Mode<T> {
  label: string;
  steps: T[];
  caption?: () => JSX.Element;
}

type Props<T extends Step> = {
  interval?: number;
  meterLabel?: string;
  defaultStatus?: string;
  children: (step: Accessor<T>) => JSX.Element;
} & (
  | {
      steps: T[];
      modes?: never;
      modeLabel?: never;
      restartOnModeChange?: never;
    }
  | { modes: Mode<T>[]; modeLabel: string; restartOnModeChange?: boolean }
);

export default function Diagram<T extends Step>(props: Props<T>) {
  const modes = props.modes ?? [{ label: "", steps: props.steps }];
  const [selection, setSelection] = createSignal({ mode: 0, index: 0 });
  const mode = () => modes[selection().mode]!;
  const index = () => selection().index;
  const [timer, setTimer] = createSignal<number>();
  const last = () => mode().steps.length - 1;
  const step = () => mode().steps[index()]!;

  function stop() {
    clearInterval(timer());
    setTimer(undefined);
  }

  function select(next: number, mode = selection().mode) {
    stop();
    setSelection({
      mode,
      index: Math.min(next, modes[mode]!.steps.length - 1),
    });
  }

  function togglePlayback() {
    if (timer() !== undefined) return stop();
    if (index() === last()) select(0);
    setTimer(
      window.setInterval(() => {
        setSelection(({ mode, index }) => ({ mode, index: index + 1 }));
        if (index() === last()) stop();
      }, props.interval ?? 2600),
    );
  }

  onCleanup(stop);

  return (
    <div class="db-upgrade w-full">
      <div class="diagram-panel" data-tone={step().tone}>
        <div class="diagram-header">
          <span>
            STEP {index() + 1} / {mode().steps.length}
          </span>
          <Show when={props.modes}>
            <div role="group" aria-label={props.modeLabel}>
              <For each={modes}>
                {(scenario, i) => (
                  <button
                    type="button"
                    aria-pressed={selection().mode === i() ? "true" : "false"}
                    onClick={() =>
                      select(props.restartOnModeChange ? 0 : index(), i())
                    }
                  >
                    {scenario.label}
                  </button>
                )}
              </For>
            </div>
          </Show>
          <Show when={(step().status ?? props.defaultStatus) !== ""}>
            <span class="diagram-status">
              {step().status ?? props.defaultStatus ?? "서비스 정상"}
            </span>
          </Show>
        </div>
        {mode().caption?.()}
        {props.children(step)}
        <Show when={step().meter}>
          {(meter) => (
            <div class="diagram-meter">
              {props.meterLabel}
              <div>
                <div style={{ width: meter()[0] + "%" }} />
              </div>
              <b>{meter()[1]}</b>
            </div>
          )}
        </Show>
        <p aria-live="polite" aria-atomic="true">
          <b>{step().title}</b> — {step().description()}
        </p>
        <div class="diagram-controls">
          <button
            type="button"
            aria-label="이전 단계"
            disabled={index() === 0}
            onClick={() => select(index() - 1)}
          >
            ◀
          </button>
          <For each={mode().steps}>
            {(item, i) => (
              <button
                type="button"
                aria-label={`${i() + 1}단계: ${item.title}`}
                aria-current={i() === index()}
                onClick={() => select(i())}
              >
                {i() + 1}
              </button>
            )}
          </For>
          <button
            type="button"
            aria-label="다음 단계"
            disabled={index() === last()}
            onClick={() => select(index() + 1)}
          >
            ▶
          </button>
          <button type="button" onClick={togglePlayback}>
            {timer() === undefined ? "▶ 자동 재생" : "❚❚ 정지"}
          </button>
        </div>
      </div>
    </div>
  );
}
