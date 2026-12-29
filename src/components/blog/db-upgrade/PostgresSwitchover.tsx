import { blue, gray, green, Label } from "./Shapes";
import Switchover, {
  draining,
  rollback,
  success,
  type SwitchStep,
  timeout,
} from "./Switchover";

interface PostgresStep extends SwitchStep {
  lag: number;
  sequenceSet?: boolean;
}
const running: PostgresStep["settings"] = ["blue.pgbouncer.ini", "RUNNING"];
const pausing: PostgresStep["settings"] = [
  "blue.pgbouncer.ini",
  "PAUSE 진행중",
];
const paused = {
  ...draining,
  settings: ["blue.pgbouncer.ini", "PAUSED"],
  connections: 0,
  held: 3,
  passed: 1,
} satisfies Partial<PostgresStep>;
const synced = { ...paused, lag: 0, passed: 3 };
const reloaded = {
  ...synced,
  reloaded: true,
  settings: ["green.pgbouncer.ini", "PAUSED"],
  sequenceSet: true,
} satisfies Partial<PostgresStep>;

export default function PostgresSwitchover() {
  return (
    <Switchover<PostgresStep>
      proxy="PgBouncer"
      settings={["pgbouncer.ini →", "DB 상태"]}
      checks={[
        "pg_stat_activity 에 app 연결 없음",
        "slot lag 0 bytes",
        "marker row 가 새 DB 에 있음",
      ]}
      start={[
        {
          title: "시작",
          description: () => (
            <>
              App 서버들은 PgBouncer 를 통해 이전 DB 를 사용합니다.{" "}
              <code>pgbouncer.ini</code> 는 이전 DB 를 바라보는{" "}
              <code>blue.pgbouncer.ini</code> 의 symlink 입니다. 새 DB 는
              logical replication 으로 이전 DB 를 따라가고 있습니다.
            </>
          ),
          settings: running,
          connections: 2,
          held: 0,
          lag: 2048,
          meter: [0, "0.0초"],
        },
        {
          title: "1. draining — PAUSE",
          description: () => (
            <>
              PgBouncer 에서 <code>PAUSE</code> 를 실행합니다. 진행중인
              transaction 은 끝날 때까지 기다리고, 새 transaction 은 PgBouncer
              안에서 <b>보류</b>됩니다.
            </>
          ),
          ...draining,
          settings: pausing,
          connections: 2,
          held: 1,
          lag: 2048,
          command: "PAUSE <db>;",
          note: "진행중인 transaction 이 끝나길 기다림",
          meter: [10, "0.5초"],
        },
      ]}
      finish={[
        {
          title: "1. draining — PAUSE 완료",
          description: () => (
            <>
              진행중인 transaction 이 모두 끝나서 PAUSE 가 완료되었습니다. 이전
              DB 의 <code>pg_stat_activity</code> 에도 서버 어플리케이션의
              연결이 없는 것을 확인합니다.
            </>
          ),
          ...paused,
          lag: 512,
          command: "PAUSE <db>;",
          note: "모든 query 를 보류중",
          meter: [22, "1.1초"],
        },
        {
          title: "2. marker row 추가",
          description: () => (
            <>
              PostgreSQL 에서는 새 DB 가 WAL 을 어디까지 <b>실행</b>했는지 볼 수
              없기 때문에, 이전 DB 의 <code>switchover_marker</code> table 에
              row 를 하나 추가합니다. 이 row 가 새 DB 에 보이면 그 전의 변경도
              모두 반영된 것입니다.
            </>
          ),
          ...paused,
          lag: 640,
          catchingUp: true,
          meter: [26, "1.3초"],
        },
        {
          title: "3. polling — 복제 완료",
          description: () => (
            <>
              replication slot 의 lag 가 0 이 되었고, marker row 도 새 DB 에서
              보입니다. 이전 DB 의 변경사항이 모두 새 DB 에 반영되었습니다.
            </>
          ),
          ...synced,
          meter: [32, "1.6초"],
        },
        {
          title: "4. 새 DB 사용 — sequence 반영",
          description: () => (
            <>
              logical replication 은 sequence 를 복제하지 않기 때문에, 이전 DB
              의 sequence 값들을 새 DB 에 <code>setval</code> 로 넣어줍니다.
            </>
          ),
          ...synced,
          sequenceSet: true,
          command: "SELECT setval(…);",
          meter: [34, "1.7초"],
        },
        {
          title: "4. 새 DB 사용 — 설정 교체",
          description: () => (
            <>
              <code>pgbouncer.ini</code> symlink 를{" "}
              <code>green.pgbouncer.ini</code> 로 바꾸고 <code>RELOAD</code>{" "}
              합니다. 이제 PgBouncer 는 새 DB 를 바라보지만, 아직 PAUSE 상태라
              query 는 보류중입니다.
            </>
          ),
          ...reloaded,
          command: "RELOAD;",
          note: "symlink 교체 후 RELOAD",
          meter: [36, "1.8초"],
        },
        {
          title: "4. 새 DB 사용 — RESUME",
          description: () => (
            <>
              <code>RESUME</code> 으로 보류하던 query 들을 <b>새 DB 로</b>{" "}
              보냅니다. 서버 입장에서는 query 가 2초 정도 느려진 것뿐입니다.
            </>
          ),
          ...reloaded,
          ...success,
          settings: ["green.pgbouncer.ini", "RUNNING"],
          command: "RESUME <db>;",
          meter: [38, "1.9초"],
        },
      ]}
      failure={[
        {
          title: "1. draining — 타임아웃",
          description: () => (
            <>
              <code>idle in transaction</code> 상태로 오래 남아 있는 session
              때문에, 타임아웃 안에 PAUSE 가 끝나지 않았습니다.
            </>
          ),
          ...timeout,
          settings: pausing,
          lag: 2048,
          command: "PAUSE <db>;",
          note: "transaction 이 끝나지 않음",
        },
        {
          title: "5. 롤백",
          description: () => (
            <>
              PgBouncer 설정을 이전 DB 로 둔 채로 <code>RESUME</code> 합니다.
              (설정을 이미 바꿨다면 먼저 되돌리고 <code>RELOAD</code> 합니다.)
              보류한 query 들은 <b>이전 DB 로</b> 가고, 다음에 다시 시도하면
              됩니다.
            </>
          ),
          ...rollback,
          settings: running,
          lag: 2048,
          command: "RESUME <db>;",
        },
      ]}
    >
      {(step) => {
        const caughtUp = () => step().lag === 0;
        const marked = () => step().catchingUp || caughtUp();
        return (
          <>
            <Label x={486} y={114} anchor="start" kind="mono">
              slot lag
            </Label>
            <Label
              x={706}
              y={114}
              anchor="end"
              color={caughtUp() ? green : "#444"}
            >
              {caughtUp() ? "✓ 0" : step().lag.toLocaleString("en-US")} bytes
            </Label>
            <Label x={486} y={140} anchor="start" kind="mono">
              switchover_marker
            </Label>
            <Label x={706} y={140} anchor="end" color={marked() ? blue : gray}>
              {marked() ? "+ 1 row" : "-"}
            </Label>
            <Label x={486} y={164} anchor="start" kind="mono">
              payment_id_seq
            </Label>
            <Label x={706} y={164} anchor="end">
              1042
            </Label>
            <Label x={486} y={290} anchor="start" kind="mono">
              switchover_marker
            </Label>
            <Label
              x={706}
              y={290}
              anchor="end"
              color={caughtUp() ? green : gray}
            >
              {caughtUp() ? "✓ 1 row" : "-"}
            </Label>
            <Label x={486} y={316} anchor="start" kind="mono">
              payment_id_seq
            </Label>
            <Label
              x={706}
              y={316}
              anchor="end"
              color={step().sequenceSet ? green : "#444"}
            >
              {step().sequenceSet ? "✓ 1042" : "1"}
            </Label>
          </>
        );
      }}
    </Switchover>
  );
}
