import { createUniqueId } from "solid-js";

import Diagram, { type Step } from "./Diagram";
import { Arrow, blue, Box, green, Label, Pill } from "./Shapes";

interface ReplicationStep extends Step {
  position: number;
  cloned?: boolean;
  copied?: boolean;
  initialLsn?: boolean;
  upgraded?: boolean;
  subscribed?: boolean;
  originSet?: boolean;
  enabled?: boolean;
  oldNote?: string;
  newNote?: string;
}
const clone = { cloned: true, copied: true };
const cleaned = { cloned: true, initialLsn: true };
const upgraded = { ...cleaned, upgraded: true };
const subscribed = { ...upgraded, subscribed: true };
const origin = { ...subscribed, originSet: true };
const steps: ReplicationStep[] = [
  {
    title: "1. publication, slot 생성",
    description: () => (
      <>
        이전 DB 에 publication 과 replication slot 을 만듭니다. slot 을{" "}
        <b>미리</b> 만들어야, 이 시점(A) 이후의 WAL 이 지워지지 않고 남아
        있습니다.
      </>
    ),
    position: 240,
    oldNote: "이 시점(A) 부터 WAL 이 지워지지 않음",
  },
  {
    title: "2. Clone DB 생성",
    description: () => (
      <>
        AWS 의 Create Clone 으로 새 DB 를 만듭니다. 새 DB 는 Clone 시점(B)
        까지의 데이터를 가지고 있고, 이전 DB 의 publication 과 slot 도{" "}
        <b>같이 복사</b>되어 있습니다.
      </>
    ),
    ...clone,
    position: 424,
    newNote: "B 시점까지의 데이터가 들어 있음",
  },
  {
    title: "3. 초기 LSN 확인",
    description: () => (
      <>
        새 DB 에서 <code>aurora_volume_logical_start_lsn()</code> 으로{" "}
        <b>초기 LSN (B)</b> 을 확인합니다. 새 DB 가 이전 DB 의 WAL 을 어디까지
        가지고 있는지 알려주는 값입니다.
      </>
    ),
    ...clone,
    initialLsn: true,
    position: 450,
    newNote: "aurora_volume_logical_start_lsn() = B",
  },
  {
    title: "4. 복사된 publication, slot 삭제",
    description: () => (
      <>
        새 DB 에 같이 복사된 publication 과 replication slot 은 쓰지 않기 때문에
        지웁니다.
      </>
    ),
    ...cleaned,
    position: 480,
  },
  {
    title: "5. 새 DB 버전 업그레이드",
    description: () => (
      <>
        AWS 콘솔에서 새 DB 의 버전을 업그레이드합니다. 그 동안에도 이전 DB 에는
        변경이 쌓이지만, slot 이 있어서 WAL 은 지워지지 않습니다.
      </>
    ),
    ...upgraded,
    position: 560,
    oldNote: "slot 덕분에 그 동안의 WAL 도 남아 있음",
  },
  {
    title: "6. Subscription 생성 (disabled)",
    description: () => (
      <>
        새 DB 에 이전 DB 의 publication 을 받는 Subscription 을 만듭니다.{" "}
        <code>enabled = false</code> 로 만들어서, 시작 위치를 정하기 전에는
        replication 이 시작되지 않게 합니다.
      </>
    ),
    ...subscribed,
    position: 600,
  },
  {
    title: "7. 시작 LSN 을 B 로 설정",
    description: () => (
      <>
        <code>pg_replication_origin_advance</code> 로 replication 을{" "}
        <b>B 부터</b> 받도록 설정합니다. A ~ B 사이의 변경은 Clone 에 이미 들어
        있기 때문에 건너뛰어야 같은 변경이 두번 들어가지 않습니다.
      </>
    ),
    ...origin,
    position: 640,
    newNote: "pg_replication_origin_advance(…, B)",
  },
  {
    title: "8. 논리 복제 활성화",
    description: () => (
      <>
        Subscription 을 enable 합니다. 이제 새 DB 는 B 이후의 변경사항을 logical
        replication 으로 받으면서, 이전 DB 를 계속 따라갑니다.
      </>
    ),
    ...origin,
    enabled: true,
    position: 760,
    newNote: "이전 DB 의 변경사항을 따라가는 중",
    status: "replication 진행중",
    tone: "ok",
  },
];

export default function LogicalReplication() {
  const arrow = createUniqueId();
  return (
    <Diagram steps={steps} defaultStatus="서비스 영향 없음">
      {(step) => {
        return (
          <svg
            viewBox="0 0 860 310"
            role="img"
            aria-label="Aurora Clone 시점과 WAL 논리 복제 시작 위치"
          >
            <defs>
              <Arrow id={arrow} />
              <Arrow id={arrow + "-clone"} color="#8b9097" />
            </defs>
            <Box kind="blue" x={20} y={24} width={280} height={168} />
            <Label x={160} y={52} kind="title" color={blue}>
              이전 DB
            </Label>
            <Label x={160} y={72} kind="sub">
              Aurora PostgreSQL · 이전 버전
            </Label>
            <Pill x={40} y={90} width={240} kind="blue">
              publication
            </Pill>
            <Pill x={40} y={124} width={240} kind="blue">
              replication slot (WAL 보존)
            </Pill>
            <Label x={160} y={176} kind="note">
              {step().oldNote}
            </Label>
            <g opacity={step().cloned ? 1 : 0}>
              <Box kind="green" x={556} y={24} width={284} height={168} />
              <Label x={698} y={52} kind="title" color={green}>
                새 DB
              </Label>
              <Label
                x={698}
                y={72}
                kind="sub"
                color={step().upgraded ? green : undefined}
              >
                Aurora PostgreSQL · {step().upgraded ? "새" : "이전"} 버전
              </Label>
              <Label x={698} y={176} kind="note">
                {step().newNote}
              </Label>
            </g>
            <g opacity={step().copied ? 1 : 0}>
              <path
                d="M304 66 H552"
                stroke="#8b9097"
                stroke-width="2"
                stroke-dasharray="4 4"
                marker-end={`url(#${arrow}-clone)`}
              />
              <Label x={428} y={56} color="#6b7076">
                Aurora Clone
              </Label>
              <Pill x={578} y={90} width={240} kind="off">
                publication (복사됨)
              </Pill>
              <Pill x={578} y={124} width={240} kind="off">
                replication slot (복사됨)
              </Pill>
            </g>
            <g opacity={step().subscribed ? 1 : 0}>
              <path
                class={step().enabled ? "flow recv" : "flow inactive"}
                d="M304 150 H552"
                marker-end={`url(#${arrow})`}
              />
              <Label x={428} y={140}>
                logical replication
              </Label>
              <Pill
                x={578}
                y={90}
                width={240}
                kind={step().enabled ? "green" : undefined}
              >
                subscription ({step().enabled ? "enabled" : "disabled"})
              </Pill>
            </g>
            <Label x={40} y={226} anchor="start" kind="header">
              이전 DB 의 WAL
            </Label>
            <path d="M40 262 H820" stroke="#d7dade" stroke-width="2" />
            <g opacity={step().originSet ? 1 : 0}>
              <Pill x={578} y={124} width={240} kind="blue">
                replication origin → B
              </Pill>
              <rect
                x="180"
                y="256"
                width="220"
                height="12"
                rx="3"
                fill="#d7dade"
              />
              <Label x={290} y={248} kind="note">
                Clone 에 이미 포함 → 건너뜀
              </Label>
            </g>
            <g opacity={step().enabled ? 1 : 0}>
              <rect
                x="400"
                y="256"
                width="360"
                height="12"
                rx="3"
                fill={green}
                opacity="0.35"
              />
              <Label x={580} y={248} kind="note" color={green}>
                subscription 으로 받는 변경
              </Label>
            </g>
            <circle cx="180" cy="262" r="6" fill={blue} />
            <Label x={180} y={290} color={blue}>
              A · slot 생성
            </Label>
            <g opacity={step().cloned ? 1 : 0}>
              <circle cx="400" cy="262" r="6" fill={green} />
              <Label x={400} y={290} color={green}>
                B · {step().initialLsn ? "초기 LSN" : "Clone 시점"}
              </Label>
            </g>
            <g transform={`translate(${step().position},0)`}>
              <path d="M0 250 V274" stroke="#111" stroke-width="2" />
              <Label x={0} y={306} kind="sub">
                현재
              </Label>
            </g>
          </svg>
        );
      }}
    </Diagram>
  );
}
