import { For } from "solid-js";

import Diagram, { type Step } from "./Diagram";
import { blue, Box, gray, green, Label } from "./Shapes";
interface SelectStep extends Step {
  action: "setX" | "readA" | "readC" | "setY" | "disconnect";
  result?: string;
}
const steps: SelectStep[] = [
  {
    title: "시작",
    description: () => (
      <>
        앞단 연결 X 는 예전에 user variable 을 <b>변경</b>했기 때문에
        Multiplexing 이 꺼졌고, 뒷단 연결 D 를 독점으로 쓰고 있습니다. 바뀐 값은{" "}
        <b>D 에만</b> 있습니다. 공용 pool 에 있는 A, B, C 는 모두 연결
        초기값입니다.
      </>
    ),
    action: "setX",
  },
  {
    title: "값을 SELECT 만 하면",
    description: () => (
      <>
        앞단 연결 Y 가 user variable 을 <b>읽기만</b> 합니다. mysql_query_rules
        때문에 Multiplexing 은 꺼지지 않고, 공용 pool 의 <b>연결 A</b> 로
        갑니다.
      </>
    ),
    action: "readA",
    result: "결과: NULL (연결 초기값)",
  },
  {
    title: "다른 뒷단 연결로 가도",
    description: () => (
      <>
        같은 SELECT 가 이번에는 <b>연결 C</b> 로 갔습니다. 그래도 결과는
        같습니다. 공용 pool 의 연결들은 <b>모두 같은 초기값</b>을 가지고 있기
        때문에, 어느 연결로 가도 SELECT 결과는 바뀌지 않습니다.
      </>
    ),
    action: "readC",
    result: "결과: NULL (똑같음)",
  },
  {
    title: "값을 변경하면",
    description: () => (
      <>
        이번에는 Y 가 user variable 을 <b>변경</b>했습니다. 이 때는 Multiplexing
        이 꺼지고, 값이 바뀐 <b>연결 B 는 Y 만 쓰게 됩니다.</b> 그래서 바뀐 값이
        다른 앞단 연결로 새지 않습니다.
      </>
    ),
    action: "setY",
    result: "연결 B 를 Y 에 독점 배정",
  },
  {
    title: "앞단 연결이 끊기면",
    description: () => (
      <>
        X 가 끊기면 독점 배정된 연결 D 도{" "}
        <b>pool 로 돌아가지 않고 같이 닫힙니다.</b> 그래서 공용 pool 에는 항상
        초기값을 가진 연결만 남고,{" "}
        <b>SELECT 만 하는 query 는 Multiplexing 을 꺼지 않아도 됩니다.</b>
      </>
    ),
    action: "disconnect",
    result: "pool 에는 초기값만 남음",
    tone: "ok",
    status: "SELECT 는 Multiplexing 유지해도 안전",
  },
];

export default function MultiplexingSelect() {
  return (
    <Diagram steps={steps} defaultStatus="">
      {(step) => {
        const action = () => step().action;
        const closed = () => action() === "disconnect";
        const owned = () => action() === "setY" || closed();
        const read = () => action() === "readA" || action() === "readC";
        return (
          <svg
            viewBox="0 0 760 290"
            role="img"
            aria-label="독점 배정된 연결과 공용 pool 의 user variable 값"
          >
            <path
              class={
                closed()
                  ? "flow faded"
                  : action() === "setX"
                    ? "flow recv"
                    : "flow inactive"
              }
              d="M150 89 H176 M404 89 C428 89,426 58,450 58"
            />
            <path
              class={owned() ? "flow recv" : read() ? "flow run" : "flow faded"}
              d="M150 219 H176"
            />
            <path
              class="flow"
              d="M640 58 C655 58,655 150,670 150 M640 138 L670 150 M640 190 L670 150 M640 242 C655 242,655 150,670 150"
            />
            <Box
              x={8}
              y={60}
              width={142}
              height={58}
              kind={closed() ? "empty" : "green"}
            />
            <Label x={79} y={84}>
              앞단 연결 X
            </Label>
            <Label x={79} y={104} kind="sub" color={closed() ? gray : green}>
              {closed() ? "연결 끊김" : "Multiplexing 꺼짐"}
            </Label>
            <Box
              x={8}
              y={190}
              width={142}
              height={58}
              kind={owned() ? "green" : read() ? "blue" : undefined}
            />
            <Label x={79} y={214}>
              앞단 연결 Y
            </Label>
            <Label x={79} y={234} kind="sub" color={owned() ? green : blue}>
              Multiplexing {owned() ? "꺼짐" : "켜짐"}
            </Label>
            <Box x={176} y={30} width={228} height={246} kind="proxy" />
            <Label kind="title" x={290} y={58}>
              ProxySQL
            </Label>
            <Label kind="header" x={290} y={104}>
              받은 query
            </Label>
            <Label kind="mono" x={290} y={126}>
              {closed() ? "" : read() ? "SELECT @order_id" : "SET @order_id"}
            </Label>
            <Label kind="mono" x={290} y={144}>
              {!closed() && !read() ? "= 123" : ""}
            </Label>
            <Label kind="note" x={290} y={182}>
              {closed()
                ? "독점 배정된 뒷단 연결은"
                : read()
                  ? "mysql_query_rules: multiplex = 2"
                  : "user variable 변경"}
            </Label>
            <Label kind="note" x={290} y={200}>
              {closed()
                ? "pool 로 돌아가지 않고 같이 닫힘"
                : read()
                  ? "→ Multiplexing 유지"
                  : `→ ${owned() ? "Y" : "X"} 의 Multiplexing 을 끔`}
            </Label>
            <Label x={290} y={246} color={owned() ? green : blue}>
              {step().result}
            </Label>
            <Label x={545} y={28} kind="header">
              독점 배정된 뒷단 연결
            </Label>
            <g opacity={closed() ? 0 : 1}>
              <Box x={450} y={38} width={190} height={40} kind="green" />
              <Label x={464} y={55} anchor="start">
                연결 D
              </Label>
              <Label x={464} y={70} anchor="start" kind="mono" color={green}>
                @order_id = 123
              </Label>
              <Label x={628} y={55} anchor="end" color={green}>
                X 전용
              </Label>
            </g>
            <Label x={545} y={62} kind="note">
              {closed() ? "연결 D 는 X 와 함께 사라짐" : ""}
            </Label>
            <Label x={545} y={108} kind="header">
              공용 pool (Multiplexing)
            </Label>
            <For each={["A", "B", "C"]}>
              {(name, i) => {
                const y = 138 + i() * 52;
                const reserved = () => owned() && name === "B";
                return (
                  <>
                    <path
                      class={
                        reserved()
                          ? "flow recv"
                          : action() === "read" + name
                            ? "flow run"
                            : "flow faded"
                      }
                      d={`M404 219 C428 219,426 ${y},450 ${y}`}
                    />
                    <Box
                      x={450}
                      y={y - 20}
                      width={190}
                      height={40}
                      kind={reserved() ? "green" : undefined}
                    />
                    <Label x={464} y={y - 3} anchor="start">
                      연결 {name}
                    </Label>
                    <Label
                      x={464}
                      y={y + 12}
                      anchor="start"
                      kind="mono"
                      color={reserved() ? green : undefined}
                    >
                      @order_id = {reserved() ? "123" : "NULL"}
                    </Label>
                    <Label x={628} y={y - 3} anchor="end" color={green}>
                      {reserved() ? "Y 전용" : ""}
                    </Label>
                  </>
                );
              }}
            </For>
            <Box x={670} y={105} width={82} height={90} kind="proxy" />
            <Label x={711} y={146} kind="title">
              MySQL
            </Label>
            <Label x={711} y={166} kind="sub">
              @order_id
            </Label>
            <Label x={711} y={182} kind="sub">
              없음
            </Label>
          </svg>
        );
      }}
    </Diagram>
  );
}
