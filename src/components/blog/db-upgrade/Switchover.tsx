import { type Accessor, createUniqueId, For, type JSX, Show } from "solid-js";

import Diagram, { type Step } from "./Diagram";
import {
  amber,
  Arrow,
  blue,
  Box,
  green,
  Label,
  Pill,
  type PillKind,
  red,
} from "./Shapes";

interface Setting {
  label: string;
  kind: PillKind;
}

export interface SwitchStep extends Step {
  connections: number;
  held: number;
  passed?: number;
  note?: string;
  destination?: "old" | "new";
  catchingUp?: boolean;
  command?: string;
  settings: [Setting, Setting];
}
export const draining = {
  tone: "warn",
  status: "서비스 정상 (latency 증가)",
  passed: 0,
} as const;
export const timeout = {
  tone: "bad",
  status: "타임아웃",
  connections: 1,
  held: 2,
  passed: 0,
  meter: [100, "타임아웃"],
} satisfies Partial<SwitchStep>;
export const rollback = {
  ...timeout,
  tone: "warn",
  status: "서비스 정상 (다시 시도)",
  destination: "old",
  held: 0,
  note: "보류한 query 를 이전 DB 로 전달",
} satisfies Partial<SwitchStep>;
export const success = {
  status: "서비스 정상",
  tone: "ok",
  connections: 0,
  held: 0,
  passed: 3,
  destination: "new",
  note: "보류한 query 를 새 DB 로 전달",
} satisfies Partial<SwitchStep>;

export interface SwitchSteps<T extends SwitchStep> {
  start: [T, T];
  finish: T[];
  failure: [T, T];
}

function clientFlow(step: SwitchStep, index: number) {
  if (step.destination === "new") return "flow recv";
  return index >= 3 - step.held ? "flow hold" : "flow run";
}

function connectionStatus(step: SwitchStep, pg: boolean) {
  if (step.connections === 0) return { label: "✓ app 없음", color: green };
  if (step.tone === "bad" || step.destination === "old") {
    return { label: pg ? "✗ idle in tx 1개" : "✗ app 1개", color: red };
  }
  return { label: `app ${step.connections}개`, color: undefined };
}

function heldColor(step: SwitchStep) {
  if (step.held) return amber;
  return step.destination ? green : undefined;
}

const layouts = {
  ProxySQL: {
    offset: 20,
    noteY: 310,
    oldDbHeight: 124,
    replicationPath: "M596 160 V210",
    replicationY: 190,
    newDbY: 216,
  },
  PgBouncer: {
    offset: 0,
    noteY: 320,
    oldDbHeight: 146,
    replicationPath: "M596 182 V226",
    replicationY: 210,
    newDbY: 232,
  },
};

interface Props<T extends SwitchStep> {
  proxy: keyof typeof layouts;
  settingNames: [string, string];
  checks: [string, string, string];
  steps: SwitchSteps<T>;
  children: (step: Accessor<T>) => JSX.Element;
}

export default function Switchover<T extends SwitchStep>(
  props: Readonly<Props<T>>,
) {
  const arrow = createUniqueId();
  const pg = props.proxy === "PgBouncer";
  const { offset, noteY, oldDbHeight, replicationPath, replicationY, newDbY } =
    layouts[props.proxy];
  const { start, finish, failure } = props.steps;
  const modes = [
    { label: "성공", steps: [...start, ...finish] },
    { label: "타임아웃 → 롤백", steps: [...start, ...failure] },
  ];
  return (
    <Diagram
      modes={modes}
      modeLabel="Switchover 결과"
      meterLabel="경과 시간 / 타임아웃"
    >
      {(step) => {
        const switched = () => step().destination === "new";
        const empty = () => step().connections === 0;
        const connections = () => connectionStatus(step(), pg);
        function checkResult(index: number) {
          const passed = step().passed;
          return passed === undefined ? undefined : String(index < passed);
        }
        return (
          <>
            <svg
              class="switchover"
              viewBox="0 0 730 346"
              role="img"
              aria-label={`${props.proxy} 연결과 복제 상태`}
            >
              <defs>
                <Arrow id={arrow} />
              </defs>
              <For each={[110, 170, 230]}>
                {(y, i) => (
                  <>
                    <path
                      class={clientFlow(step(), i())}
                      d={`M108 ${y} H140`}
                    />
                    <Box x={8} y={y - 20} width={100} height={40} />
                    <Label x={58} y={y + 5} kind="sub">
                      App 서버 {i() + 1}
                    </Label>
                  </>
                )}
              </For>
              <g opacity={step().destination ? 1 : 0}>
                <Label x={58} y={278} kind="note" color={green}>
                  앞단 연결은
                </Label>
                <Label x={58} y={296} kind="note" color={green}>
                  끊기지 않음
                </Label>
              </g>
              <path
                class="flow run"
                opacity={empty() ? 0 : 1}
                d="M430 120 C452 120,450 100,470 100"
              />
              <path
                class="flow recv"
                opacity={switched() ? 1 : 0}
                d="M430 230 C452 230,450 278,470 278"
              />
              <Box x={140} y={30} width={290} height={306} kind="proxy" />
              <Label x={285} y={60} kind="title">
                {props.proxy}
              </Label>
              <Show when={!pg}>
                <Label x={156} y={92} kind="header" anchor="start">
                  mysql_servers
                </Label>
              </Show>
              <For each={[0, 1] as const}>
                {(i) => {
                  const y = 101 + offset + 40 * i;
                  const setting = () => step().settings[i];
                  return (
                    <>
                      <Label x={156} y={y} kind="sub" anchor="start">
                        {props.settingNames[i]}
                      </Label>
                      <Pill
                        x={272}
                        y={y - 18}
                        width={146}
                        kind={setting().kind}
                      >
                        {setting().label}
                      </Pill>
                    </>
                  );
                }}
              </For>
              <path d={`M156 ${168 + offset} H418`} stroke="#e7e9eb" />
              <Label x={156} y={196 + offset} kind="sub" anchor="start">
                이전 DB 로의 뒷단 연결
              </Label>
              <Label
                x={418}
                y={196 + offset}
                anchor="end"
                color={connections().color}
              >
                {step().connections}개
              </Label>
              <Label x={156} y={224 + offset} kind="sub" anchor="start">
                보류중인 query
              </Label>
              <Label
                x={418}
                y={224 + offset}
                anchor="end"
                color={heldColor(step())}
              >
                {step().held}개
              </Label>
              <Show when={pg}>
                <Label x={156} y={264} kind="header" anchor="start">
                  admin console
                </Label>
                <Label x={156} y={288} kind="mono" anchor="start">
                  {step().command}
                </Label>
              </Show>
              <Label x={285} y={noteY} kind="note">
                {step().note}
              </Label>
              <Box
                x={470}
                y={30}
                width={252}
                height={oldDbHeight}
                kind={empty() ? "off" : "blue"}
              />
              <Label x={596} y={58} kind="title" color={blue}>
                이전 DB{pg ? "" : " · 5.5"}
              </Label>
              <Label x={486} y={90} kind="mono" anchor="start">
                {pg ? "pg_stat_activity" : "processlist"}
              </Label>
              <Label
                x={706}
                y={90}
                anchor="end"
                color={connections().color ?? "#444"}
              >
                {connections().label}
              </Label>
              <path
                class={step().catchingUp ? "flow recv fast" : "flow recv"}
                d={replicationPath}
                marker-end={`url(#${arrow})`}
              />
              <Label x={608} y={replicationY} anchor="start" color={green}>
                {pg ? "logical" : "binlog"} replication
              </Label>
              <Box
                x={470}
                y={newDbY}
                width={252}
                height={336 - newDbY}
                kind="green"
              />
              <Label x={596} y={newDbY + 28} kind="title" color={green}>
                새 DB{pg ? "" : " · 8.0"}
              </Label>
              {props.children(step)}
            </svg>
            <div class="diagram-checks">
              확인 조건
              <For each={props.checks}>
                {(check, i) => (
                  <span data-passed={checkResult(i())}>{check}</span>
                )}
              </For>
            </div>
          </>
        );
      }}
    </Diagram>
  );
}
