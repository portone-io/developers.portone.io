import { createUniqueId, For } from "solid-js";

import Diagram, { type Step } from "./Diagram";
import { Arrow, blue, Box, gray, green, Label, Pill, red } from "./Shapes";

interface RdsStep extends Step {
  connection: "blue" | "cut" | "green";
  replication?: "normal" | "catchup";
  testing?: boolean;
  dnsChanged?: boolean;
}
const downtime = {
  status: "다운타임",
  tone: "bad",
  connection: "cut",
} as const;
const steps: RdsStep[] = [
  {
    title: "시작",
    description: () => (
      <>
        App 서버는 DNS 로 <b>db.example.com</b> 을 찾아서 Blue DB 에 직접
        연결합니다. 연결 자체는 DNS 를 거치지 않고, DNS 는 어느 DB 로 연결할지만
        정해줍니다.
      </>
    ),
    connection: "blue",
  },
  {
    title: "1. Green DB 생성",
    description: () => (
      <>
        새 버전의 Green DB 를 만들고, Blue DB 로부터 replication 을 걸어
        변경사항을 따라가게 합니다.
      </>
    ),
    connection: "blue",
    replication: "normal",
  },
  {
    title: "2. Green DB 테스트",
    description: () => (
      <>
        Green DB 는 read_only 입니다. 운영 트래픽은 그대로 Blue DB 로 가는 동안,
        Green DB 로 여러가지 테스트를 합니다.
      </>
    ),
    connection: "blue",
    replication: "normal",
    testing: true,
  },
  {
    title: "3-1. 연결 끊기",
    description: () => (
      <>
        Blue DB 의 연결을 모두 끊습니다. 여기서부터 다운타임이 시작됩니다.
        진행중이던 요청은 실패하고, 서버에 재시도 로직이 없으면 그대로 에러가
        됩니다.
      </>
    ),
    ...downtime,
    replication: "normal",
  },
  {
    title: "3-2. 복제 대기",
    description: () => (
      <>
        Green DB 가 Blue DB 의 마지막 변경사항까지 모두 따라잡을 때까지
        기다립니다.
      </>
    ),
    ...downtime,
    replication: "catchup",
  },
  {
    title: "3-3. DNS 레코드 변경",
    description: () => (
      <>
        DNS 레코드가 Green DB 를 가리키도록 바뀌었습니다.{" "}
        <b>
          하지만 서버는 캐시된 이전 주소를 그대로 보고 있어서, 캐시가 만료될
          때까지는 새 DB 로 연결하지 못합니다.
        </b>
      </>
    ),
    ...downtime,
    dnsChanged: true,
  },
  {
    title: "완료",
    description: () => (
      <>
        DNS 캐시가 만료된 서버부터 Green DB 로 다시 연결됩니다. 3-1 부터
        여기까지가 다운타임입니다.
      </>
    ),
    connection: "green",
    dnsChanged: true,
  },
];

export default function RdsBlueGreen() {
  const arrow = createUniqueId();
  return (
    <Diagram interval={2400} steps={steps}>
      {(step) => {
        const cut = () => step().connection === "cut";
        const switched = () => step().connection === "green";
        const dns = () => step().dnsChanged;
        return (
          <svg
            viewBox="0 0 760 380"
            role="img"
            aria-label="Blue DB 에서 Green DB 로 DNS 레코드 전환"
          >
            <defs>
              <Arrow id={arrow} />
              <Arrow id={arrow + "-blue"} color="#9bb4ef" />
              <Arrow id={arrow + "-green"} color="#8cba89" />
            </defs>
            <For each={[111, 169, 227]}>
              {(y, i) => (
                <>
                  <path
                    class={
                      cut()
                        ? "flow cut"
                        : switched()
                          ? "flow faded"
                          : "flow run"
                    }
                    d={`M140 ${y} C260 ${y},330 88,472 88`}
                  />
                  <path
                    class={
                      switched()
                        ? "flow recv"
                        : dns()
                          ? "flow inactive"
                          : "flow faded"
                    }
                    d={`M140 ${y} C260 ${y},330 292,472 292`}
                  />
                  <Box x={14} y={y - 23} width={126} height={46} />
                  <Label kind="sub" x={77} y={y + 5}>
                    App 서버 {i() + 1}
                  </Label>
                </>
              )}
            </For>
            <g opacity={dns() ? 1 : 0}>
              <Pill kind="amber" x={8} y={44} width={212}>
                DNS 캐시 TTL 만료 대기
              </Pill>
            </g>
            <Box
              x={150}
              y={276}
              width={244}
              height={88}
              kind={dns() ? "green" : "proxy"}
            />
            <Label kind="header" x={166} y={298} anchor="start">
              DNS 레코드
            </Label>
            <Label kind="note" x={378} y={298} anchor="end">
              연결 대상만 정합니다
            </Label>
            <path d="M150 308 H394" stroke="#e7e9eb" />
            <Label kind="mono" x={166} y={330} anchor="start">
              db.example.com
            </Label>
            <Label x={166} y={352} anchor="start" color={dns() ? green : blue}>
              → {dns() ? "Green" : "Blue"} DB
            </Label>
            <path
              d={dns() ? "M300 274 V244" : "M300 274 V142"}
              stroke={dns() ? "#8cba89" : "#9bb4ef"}
              stroke-width="1.5"
              stroke-dasharray="3 4"
              marker-end={`url(#${arrow}-${dns() ? "green" : "blue"})`}
            />
            <g opacity={step().replication ? 1 : 0}>
              <path
                class={
                  step().replication === "catchup"
                    ? "flow recv fast"
                    : "flow replication"
                }
                d="M562 134 V246"
                marker-end={`url(#${arrow})`}
              />
              <Label x={576} y={195} anchor="start" color={green}>
                {step().replication === "catchup"
                  ? "마지막 변경사항 따라잡는 중"
                  : "replication"}
              </Label>
            </g>
            <Box
              x={472}
              y={42}
              width={180}
              height={92}
              kind={switched() ? "off" : "blue"}
            />
            <Label kind="title" x={562} y={82} color={switched() ? gray : blue}>
              Blue DB
            </Label>
            <Label kind="sub" x={562} y={106}>
              이전 버전 (현재 운영)
            </Label>
            <g opacity={step().replication || dns() ? 1 : 0.16}>
              <Box x={472} y={246} width={180} height={92} kind="green" />
              <Label kind="title" x={562} y={286} color={green}>
                Green DB
              </Label>
              <Label kind="sub" x={562} y={310}>
                새 버전
              </Label>
              <g opacity={step().testing ? 1 : 0}>
                <Pill x={472} y={350} width={180} kind="green">
                  read_only 테스트 중
                </Pill>
              </g>
            </g>
            <g opacity={cut() ? 1 : 0}>
              <Label x={424} y={58} anchor="end" color={red}>
                모든 연결 끊김
              </Label>
              <circle
                cx="444"
                cy="89"
                r="11"
                fill="white"
                stroke={red}
                stroke-width="1.5"
              />
              <path
                d="M439 84 L449 94 M449 84 L439 94"
                stroke={red}
                stroke-width="2.5"
                stroke-linecap="round"
              />
            </g>
          </svg>
        );
      }}
    </Diagram>
  );
}
