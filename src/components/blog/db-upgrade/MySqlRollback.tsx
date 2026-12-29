import { createUniqueId, For } from "solid-js";

import Diagram, { type Step } from "./Diagram";
import { amber, Arrow, blue, Box, gray, green, Label } from "./Shapes";

const databases = [
  {
    name: "MySQL 5.5",
    role: "이전 DB",
    target: "→ 5.5 (이전 DB)",
    color: blue,
    kind: "blue",
    path: "M380 66 C260 66,140 90,140 150",
    flow: "run",
  },
  {
    name: "MySQL 8.0",
    role: "새 DB",
    target: "→ 8.0 (새 DB)",
    color: green,
    kind: "green",
    path: "M430 82 V150",
    flow: "recv",
  },
  {
    name: "MySQL 5.5",
    role: "롤백용 DB",
    target: "→ 롤백용 5.5",
    color: amber,
    kind: "amber",
    path: "M480 66 C600 66,720 90,720 150",
    flow: "warning",
  },
] as const;
const steps: (Step & { active: 0 | 1 | 2 })[] = [
  {
    title: "준비",
    description: () => (
      <>
        업그레이드 전에 DB 3개를 연결해 둡니다. 5.5 → 8.0 은{" "}
        <b>binlog replication</b> 으로, 8.0 → 롤백용 5.5 는 binlog replication
        이 되지 않아서 <b>AWS DMS</b> 로 복제합니다. ProxySQL 은 아직 이전 5.5
        를 사용합니다.
      </>
    ),
    active: 0,
  },
  {
    title: "Switchover",
    description: () => (
      <>
        Switchover 로 ProxySQL 이 8.0 을 사용합니다. 이전 5.5 에는 더 이상
        변경이 생기지 않습니다. 8.0 의 변경사항은 AWS DMS 를 통해{" "}
        <b>롤백용 5.5 에 계속 쌓입니다.</b>
      </>
    ),
    active: 1,
  },
  {
    title: "문제 발생 → 롤백",
    description: () => (
      <>
        8.0 에서 미리 발견하지 못한 큰 문제가 생기면, 롤백용 5.5 로 Switchover
        합니다. 8.0 에서 생긴 변경사항도 DMS 로 모두 받았기 때문에{" "}
        <b>데이터 정합성 문제 없이</b> 5.5 로 돌아갈 수 있습니다. (실제로는 이
        롤백 플랜을 사용하지 않았습니다.)
      </>
    ),
    active: 2,
    tone: "warn",
    status: "롤백",
  },
];

export default function MySqlRollback() {
  const arrow = createUniqueId();
  return (
    <Diagram steps={steps}>
      {(step) => (
        <svg
          viewBox="0 0 860 280"
          role="img"
          aria-label="MySQL 5.5, 8.0 과 롤백용 DB 사이의 복제 경로"
        >
          <defs>
            <Arrow id={arrow} />
            <Arrow id={arrow + "-dms"} color={amber} />
          </defs>
          <For each={databases}>
            {(db, i) => {
              const x = 140 + i() * 290;
              const active = () => step().active === i();
              const retired = () => step().active > i();
              const status = () => {
                if (active()) return { color: db.color, label: "사용중" };
                if (retired()) return { color: gray, label: "사용 안함" };
                return { color: "#6b7076", label: "read_only (복제중)" };
              };
              return (
                <>
                  <path
                    class={`flow ${db.flow}`}
                    opacity={active() ? 1 : 0}
                    d={db.path}
                  />
                  <Box
                    x={x - 100}
                    y={150}
                    width={200}
                    height={86}
                    kind={retired() ? "off" : db.kind}
                  />
                  <Label x={x} y={182} kind="title" color={db.color}>
                    {db.name}
                  </Label>
                  <Label x={x} y={202} kind="sub">
                    {db.role}
                  </Label>
                  <Label x={x} y={222} color={status().color}>
                    {status().label}
                  </Label>
                </>
              );
            }}
          </For>
          <Box x={330} y={22} width={200} height={60} kind="proxy" />
          <Label x={430} y={50} kind="title">
            ProxySQL
          </Label>
          <Label x={430} y={69} kind="sub">
            {databases[step().active].target}
          </Label>
          <path
            class={step().active === 0 ? "flow recv" : "flow inactive"}
            d="M244 193 H326"
            marker-end={`url(#${arrow})`}
          />
          <Label x={285} y={258} color={step().active === 0 ? green : gray}>
            binlog replication
          </Label>
          <path
            class={step().active < 2 ? "flow warning" : "flow inactive"}
            d="M534 193 H616"
            marker-end={`url(#${arrow}-dms)`}
          />
          <Label x={575} y={258} color={step().active < 2 ? amber : gray}>
            AWS DMS
          </Label>
        </svg>
      )}
    </Diagram>
  );
}
