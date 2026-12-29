import { createUniqueId, For } from "solid-js";

import Diagram, { type Step } from "./Diagram";
import { amber, Arrow, blue, Box, gray, green, Label, Pill } from "./Shapes";

const rows = {
  transaction: {
    front: "transaction 진행중",
    back: "사용중",
    flow: "run",
    color: blue,
  },
  query: { front: "query 실행중", back: "사용중", flow: "run", color: blue },
  idle: { front: "idle", back: "반납됨", flow: "idle", color: gray },
  waiting: {
    front: "query 보류중",
    back: "배정 대기",
    flow: "hold",
    color: amber,
  },
  response: {
    front: "응답 받는 중",
    back: "새로 배정",
    flow: "recv",
    color: green,
  },
};
type Row = keyof typeof rows;
interface ProxyStep extends Step {
  clients: readonly [Row, Row, Row];
  oldDb: string;
  draining?: boolean;
  newDb?: string;
  switched?: boolean;
  testing?: boolean;
  catchingUp?: boolean;
}
const normal = {
  clients: ["transaction", "query", "idle"],
  oldDb: "사용중",
  meter: [2, "~5ms"],
} satisfies Partial<ProxyStep>;
const draining = {
  draining: true,
  oldDb: "draining (신규 연결 차단)",
  newDb: "read_only",
};
const waiting = {
  ...draining,
  tone: "warn",
  status: "서비스 정상 (latency 증가)",
} as const;
const steps: ProxyStep[] = [
  {
    title: "시작",
    description: () => (
      <>
        DB Proxy 는 <b>앞단 연결</b>(클라이언트 ↔ Proxy)과 <b>뒷단 연결</b>
        {"(Proxy ↔ DB)"}을 따로 관리합니다. 앞단 연결은 계속 살아 있고, 뒷단
        연결은 query 를 처리할 때만 배정됩니다.
      </>
    ),
    ...normal,
  },
  {
    title: "1. Green DB 생성",
    description: () => (
      <>
        새 버전의 Green DB 를 만들고, Blue DB 로부터 replication 을 걸어
        변경사항을 따라가게 합니다. 아직 Proxy 는 Green DB 를 쓰지 않습니다.
      </>
    ),
    ...normal,
    newDb: "read_only (복제중)",
  },
  {
    title: "2. Green DB 테스트",
    description: () => (
      <>
        운영 트래픽은 그대로 Blue DB 로 가는 동안, read_only 상태의 Green DB 로
        여러가지 테스트를 합니다.
      </>
    ),
    ...normal,
    testing: true,
    newDb: "read_only 테스트중",
  },
  {
    title: "3-1. draining 시작",
    description: () => (
      <>
        Blue DB 를 draining 상태로 바꿉니다.{" "}
        <b>
          이미 만들어진 뒷단 연결은 그대로 쓰지만, 새 뒷단 연결은 더이상 만들지
          않습니다.
        </b>{" "}
        지금은 아직 아무것도 느려지지 않습니다.
      </>
    ),
    ...normal,
    ...draining,
  },
  {
    title: "3-2. 첫 query 보류",
    description: () => (
      <>
        서버 3 이 새 query 를 보냈습니다. 배정할 뒷단 연결이 없고 새로 만들 수도
        없기 때문에, Proxy 가 이 query 를 들고 기다립니다.{" "}
        <b>
          앞단 연결은 그대로 살아 있어서, 서버는 query 가 느린 것으로만
          느낍니다.
        </b>
      </>
    ),
    ...waiting,
    clients: ["transaction", "query", "waiting"],
    meter: [25, "~0.5초"],
  },
  {
    title: "3-3. 뒷단 연결 반납",
    description: () => (
      <>
        서버 2 의 query 가 끝나서 뒷단 연결이 반납되었고, 새로 만들지 않기
        때문에 그대로 사라집니다. Blue DB 의 연결이 2개에서 1개로 줄었습니다.
      </>
    ),
    ...waiting,
    clients: ["transaction", "waiting", "waiting"],
    meter: [50, "~1.0초"],
  },
  {
    title: "3-4. draining 완료",
    description: () => (
      <>
        서버 1 의 transaction 까지 끝나면서 Blue DB 의 뒷단 연결이 0개가
        되었습니다. 이 시점부터 Blue DB 에는 더이상 변경이 생기지 않습니다. 모든
        query 는 Proxy 안에서 보류중입니다.
      </>
    ),
    ...waiting,
    clients: ["waiting", "waiting", "waiting"],
    oldDb: "draining 완료",
    meter: [68, "~1.4초"],
  },
  {
    title: "3-5. 복제 대기",
    description: () => (
      <>
        Green DB 가 Blue DB 의 마지막 변경사항까지 모두 반영했는지 확인합니다.
        두 DB 의 복제 위치가 같아질 때까지 기다립니다.
      </>
    ),
    ...waiting,
    clients: ["waiting", "waiting", "waiting"],
    oldDb: "연결 0개",
    newDb: "따라잡는 중",
    catchingUp: true,
    meter: [85, "~1.8초"],
  },
  {
    title: "3-6. Green DB 로 전환",
    description: () => (
      <>
        Proxy 가 뒷단을 Green DB 로 바꿉니다. 보류하고 있던 query 들에{" "}
        <b>Green DB 로의 뒷단 연결을 새로 배정해서</b> 그대로 전달합니다. 앞단
        연결은 한번도 끊기지 않았습니다.
      </>
    ),
    ...waiting,
    clients: ["response", "response", "response"],
    oldDb: "사용 안함",
    switched: true,
    newDb: "사용중",
    meter: [95, "~2.0초"],
  },
  {
    title: "완료",
    description: () => (
      <>
        응답이 클라이언트로 정상적으로 돌아갔습니다. 서버 입장에서는 query 가
        2초 정도 느려진 것뿐이고, 실패한 요청도, 끊어진 연결도 없습니다.
      </>
    ),
    ...normal,
    oldDb: "사용 안함",
    switched: true,
    newDb: "사용중",
  },
];

export default function DbProxySwitchover() {
  const arrow = createUniqueId();
  return (
    <Diagram meterLabel="요청 latency" steps={steps}>
      {(step) => {
        const switched = () => step().switched;
        const oldStatus = () => {
          if (switched() || step().catchingUp) return "off";
          return step().draining ? "amber" : "blue";
        };
        const count = () =>
          step().clients.filter((c) => c !== "waiting" && c !== "idle").length;
        return (
          <svg
            viewBox="0 0 880 400"
            role="img"
            aria-label="DB Proxy 의 앞단 연결과 뒷단 연결"
          >
            <defs>
              <Arrow id={arrow} />
              <Arrow id={arrow + "-assign"} color="#6b7076" />
            </defs>
            <Box kind="proxy" x={150} y={36} width={380} height={320} />
            <Label kind="title" x={340} y={66}>
              DB Proxy
            </Label>
            <Label kind="header" x={241} y={96}>
              앞단 연결
            </Label>
            <Label kind="header" x={432} y={96}>
              뒷단 연결
            </Label>
            <path d="M166 310 H514" stroke="#e7e9eb" />
            <Label kind="note" x={340} y={332}>
              transaction 이 끝나면 뒷단 연결은 반납되고, 다음 query 에 다시
              배정됩니다
            </Label>
            <Label x={60} y={312} color={green}>
              앞단 연결은
            </Label>
            <Label x={60} y={330} color={green}>
              끊기지 않음
            </Label>
            <For each={[0, 1, 2] as const}>
              {(i) => {
                const y = 138 + 64 * i;
                const client = () => step().clients[i];
                const row = () => rows[client()];
                const active = () =>
                  client() !== "waiting" && client() !== "idle";
                const target = () => (switched() ? 296 : 102);
                const backend = () => {
                  if (!active()) return { label: "—", color: gray };
                  return switched()
                    ? { label: "Green DB", color: green }
                    : { label: "Blue DB", color: blue };
                };
                const slot = () => {
                  if (active()) return undefined;
                  return client() === "waiting" ? "wait" : "empty";
                };
                return (
                  <>
                    <path class={`flow ${row().flow}`} d={`M112 ${y} H166`} />
                    <path
                      class={switched() ? "flow recv" : "flow run"}
                      opacity={active() ? 1 : 0}
                      d={`M514 ${y} C552 ${y},562 ${target()},600 ${target()}`}
                    />
                    <Box x={8} y={y - 20} width={104} height={40} />
                    <Label kind="sub" x={60} y={y + 5}>
                      App 서버 {i + 1}
                    </Label>
                    <Box x={166} y={y - 26} width={150} height={52} />
                    <Label kind="sub" x={241} y={y - 6}>
                      서버 {i + 1} ↔ Proxy
                    </Label>
                    <Label x={241} y={y + 14} color={row().color}>
                      {row().front}
                    </Label>
                    <path
                      d={`M320 ${y} H344`}
                      stroke="#6b7076"
                      stroke-width="1.5"
                      opacity={active() ? 1 : 0}
                      marker-end={`url(#${arrow}-assign)`}
                    />
                    <path
                      d={`M328 ${y - 7} v14 M336 ${y - 7} v14`}
                      stroke={amber}
                      stroke-width="4"
                      opacity={client() === "waiting" ? 1 : 0}
                    />
                    <Box
                      x={350}
                      y={y - 26}
                      width={164}
                      height={52}
                      kind={slot()}
                    />
                    <Label x={432} y={y - 6} color={backend().color}>
                      {backend().label}
                    </Label>
                    <Label
                      kind="sub"
                      x={432}
                      y={y + 14}
                      color={client() === "waiting" ? amber : undefined}
                    >
                      {row().back}
                    </Label>
                  </>
                );
              }}
            </For>
            <Box
              kind={switched() ? "off" : "blue"}
              x={600}
              y={56}
              width={200}
              height={92}
            />
            <Label kind="title" x={700} y={88} color={switched() ? gray : blue}>
              Blue DB
            </Label>
            <Pill x={622} y={102} width={156} kind={oldStatus()}>
              {step().oldDb}
            </Pill>
            <Label
              kind="sub"
              x={700}
              y={168}
              color={switched() || !count() ? gray : undefined}
            >
              뒷단 연결 {switched() ? 0 : count()}개
            </Label>
            <g opacity={step().newDb && !switched() ? 1 : 0}>
              <path
                class={
                  step().catchingUp ? "flow recv fast" : "flow replication"
                }
                d="M700 186 V242"
                marker-end={`url(#${arrow})`}
              />
              <Label x={710} y={216} color={green} anchor="start">
                {step().catchingUp
                  ? "마지막 변경사항 따라잡는 중"
                  : "replication"}
              </Label>
            </g>
            <g opacity={step().newDb ? 1 : 0.16}>
              <Box kind="green" x={600} y={250} width={200} height={92} />
              <Label kind="title" x={700} y={282} color={green}>
                Green DB
              </Label>
              <g opacity={step().newDb ? 1 : 0}>
                <Pill
                  x={622}
                  y={296}
                  width={156}
                  kind={
                    step().testing || step().catchingUp || switched()
                      ? "green"
                      : undefined
                  }
                >
                  {step().newDb}
                </Pill>
                <Label kind="sub" x={700} y={362}>
                  뒷단 연결 {switched() ? count() : 0}개
                </Label>
              </g>
            </g>
          </svg>
        );
      }}
    </Diagram>
  );
}
