import { green, Label } from "./Shapes";
import Switchover, {
  draining,
  rollback,
  success,
  type SwitchStep,
  timeout,
} from "./Switchover";

interface MySqlStep extends SwitchStep {
  positions: [number, number, number];
}
const online: MySqlStep["settings"] = ["ONLINE", "사용 안함"];
const offline: MySqlStep["settings"] = ["OFFLINE_SOFT", "사용 안함"];
const initial: MySqlStep["positions"] = [4120, 4096, 4050];
const synced: MySqlStep["positions"] = [4210, 4210, 4210];
const note = "새 뒷단 연결을 만들지 않음";

export default function MySqlSwitchover() {
  return (
    <Switchover<MySqlStep>
      proxy="ProxySQL"
      settings={["이전 DB (5.5)", "새 DB (8.0)"]}
      checks={[
        "ProxySQL 뒷단 연결 0개",
        "processlist 에 app 연결 없음",
        "binlog 위치 3개가 같음",
      ]}
      start={[
        {
          title: "시작",
          description: () => (
            <>
              App 서버들은 ProxySQL 을 통해 이전 DB (5.5) 를 사용합니다. 새 DB
              (8.0) 는 ProxySQL 에 등록만 되어 있고 사용하지 않으며, binlog
              replication 으로 이전 DB 를 따라가고 있습니다.
            </>
          ),
          settings: online,
          connections: 2,
          held: 0,
          positions: initial,
          meter: [0, "0.0초"],
        },
        {
          title: "1. OFFLINE_SOFT",
          description: () => (
            <>
              이전 DB 를 <code>OFFLINE_SOFT</code> 로 바꾸고 타이머를
              시작합니다. 이미 쓰고 있는 뒷단 연결은 그대로 쓰지만, 새 뒷단
              연결은 만들지 않습니다. 서버 3 의 새 query 는 ProxySQL 안에서{" "}
              <b>보류</b>됩니다.
            </>
          ),
          ...draining,
          settings: offline,
          connections: 2,
          held: 1,
          positions: initial,
          note,
          meter: [10, "0.5초"],
        },
      ]}
      finish={[
        {
          title: "2. polling — draining 중",
          description: () => (
            <>
              서버 2 의 query 가 끝나서 뒷단 연결이 반납되었고, 새로 만들지 않기
              때문에 그대로 사라집니다. 스크립트는 <b>확인 조건</b> 3개를 계속
              polling 합니다.
            </>
          ),
          ...draining,
          settings: offline,
          connections: 1,
          held: 2,
          positions: [4180, 4150, 4050],
          note,
          meter: [18, "0.9초"],
        },
        {
          title: "2. polling — draining 완료",
          description: () => (
            <>
              서버 1 의 transaction 도 끝나서 이전 DB 로의 연결이 0개가
              되었습니다. 이제 이전 DB 에는 변경이 더 생기지 않습니다. 남은 것은
              새 DB 가 <b>마지막 binlog 까지 실행</b>하는 것입니다.
            </>
          ),
          ...draining,
          settings: offline,
          connections: 0,
          held: 3,
          positions: [4210, 4210, 4180],
          note: "모든 query 를 보류중",
          catchingUp: true,
          passed: 2,
          meter: [26, "1.3초"],
        },
        {
          title: "2. polling — 복제 완료",
          description: () => (
            <>
              이전 DB 의 <code>Position</code> 과 새 DB 의{" "}
              <code>Read_Master_Log_Pos</code>, <code>Exec_Master_Log_Pos</code>{" "}
              가 모두 4210 으로 같아졌습니다. 확인 조건 3개가 모두
              만족되었습니다.
            </>
          ),
          ...draining,
          settings: offline,
          connections: 0,
          held: 3,
          positions: synced,
          note: "모든 query 를 보류중",
          passed: 3,
          meter: [32, "1.6초"],
        },
        {
          title: "3. 새 DB 를 ONLINE",
          description: () => (
            <>
              새 DB 를 <code>ONLINE</code> 으로 바꿉니다. ProxySQL 이 보류하고
              있던 query 들을 <b>새 DB 로 보냅니다.</b> 서버 입장에서는 query 가
              2초 정도 느려진 것뿐이고, 앞단 연결은 한번도 끊기지 않았습니다.
            </>
          ),
          ...success,
          settings: ["OFFLINE_SOFT", "ONLINE"],
          positions: synced,
          meter: [36, "1.8초"],
        },
      ]}
      failure={[
        {
          title: "2. polling — 타임아웃",
          description: () => (
            <>
              서버 1 의 transaction 이 너무 길어서, 타임아웃 안에 이전 DB 로의
              연결이 0개가 되지 않았습니다.
            </>
          ),
          ...timeout,
          settings: offline,
          positions: initial,
          note: "긴 transaction 이 끝나지 않음",
        },
        {
          title: "4. 롤백",
          description: () => (
            <>
              이전 DB 를 다시 <code>ONLINE</code> 으로 바꿉니다. 보류하고 있던
              query 들은 <b>이전 DB 로</b> 갑니다. 요청은 실패하지 않고 그만큼
              느려지기만 하고, 다음에 Switchover 를 다시 시도하면 됩니다.
            </>
          ),
          ...rollback,
          settings: online,
          positions: initial,
        },
      ]}
    >
      {(step) => {
        const position = (index: number) =>
          step().passed === 3
            ? `✓ ${step().positions[index]}`
            : step().positions[index];
        const color = () => (step().passed === 3 ? green : "#444");
        return (
          <>
            <Label x={486} y={118} anchor="start" kind="header">
              show master status
            </Label>
            <Label x={486} y={140} anchor="start" kind="mono">
              Position
            </Label>
            <Label x={706} y={140} anchor="end" color={color()}>
              {position(0)}
            </Label>
            <Label x={486} y={272} anchor="start" kind="header">
              show slave status
            </Label>
            <Label x={486} y={296} anchor="start" kind="mono">
              Read_Master_Log_Pos
            </Label>
            <Label x={706} y={296} anchor="end" color={color()}>
              {position(1)}
            </Label>
            <Label x={486} y={320} anchor="start" kind="mono">
              Exec_Master_Log_Pos
            </Label>
            <Label x={706} y={320} anchor="end" color={color()}>
              {position(2)}
            </Label>
          </>
        );
      }}
    </Switchover>
  );
}
