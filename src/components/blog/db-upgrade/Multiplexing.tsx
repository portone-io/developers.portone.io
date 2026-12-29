import { For, Show } from "solid-js";

import Diagram, { type Step } from "./Diagram";
import { blue, Box, gray, green, Label, Pill } from "./Shapes";

interface QueryStep extends Step {
  completed: number;
  exclusive?: boolean;
}
const shared: QueryStep[] = [
  {
    title: "시작",
    description: () => (
      <>
        앞단 연결은 하나지만, Multiplexing 이 켜져 있으면 ProxySQL 은{" "}
        <b>query 마다 뒷단 연결을 골라서</b> 보냅니다. user variable 은 DB
        연결마다 따로 저장되고, 지금 뒷단 연결 A, B, C 에는{" "}
        <code>@order_id</code> 가 없습니다.
      </>
    ),
    completed: 0,
    status: "Multiplexing 켜짐",
  },
  {
    title: "① user variable 조회",
    description: () => (
      <>
        첫 query 가 <b>뒷단 연결 A</b> 로 갔습니다. A 에는 아직{" "}
        <code>@order_id</code> 가 없어서 NULL 이 돌아옵니다.
      </>
    ),
    completed: 1,
    status: "Multiplexing 켜짐",
  },
  {
    title: "② user variable 저장",
    description: () => (
      <>
        두번째 query 는 <b>뒷단 연결 B</b> 로 갔습니다. 그래서{" "}
        <b>연결 B 에만</b> <code>@order_id = 123</code> 이 저장됩니다. A 와 C
        에는 여전히 없습니다.
      </>
    ),
    completed: 2,
    status: "Multiplexing 켜짐",
  },
  {
    title: "③ user variable 로 조회",
    description: () => (
      <>
        세번째 query 는 <b>뒷단 연결 C</b> 로 갔습니다. C 에서는{" "}
        <code>@order_id</code> 가 NULL 이라서 아무 row 도 나오지 않습니다.{" "}
        <b>ProxySQL 이 없었다면 id 가 123 인 주문이 나왔어야 합니다.</b>
      </>
    ),
    completed: 3,
    status: "결과가 다름",
    tone: "bad",
  },
];
const defaults: QueryStep[] = [
  {
    title: "시작",
    description: () => (
      <>
        여기까지는 같습니다. 아직 <code>@</code> 가 들어간 query 가 오지 않았기
        때문에 Multiplexing 은 켜져 있습니다.
      </>
    ),
    completed: 0,
    status: "Multiplexing 켜짐",
  },
  {
    title: "① user variable 조회",
    description: () => (
      <>
        첫 query 가 <b>뒷단 연결 A</b> 로 갑니다. ProxySQL 은 query 에{" "}
        <code>@</code> 가 들어 있어서 user variable 을 쓴다는 것을 알기 때문에,{" "}
        <b>
          이 앞단 연결의 Multiplexing 을 끄고 연결 A 를 독점으로 배정합니다.
        </b>
      </>
    ),
    completed: 1,
    exclusive: true,
    status: "Multiplexing 꺼짐",
  },
  {
    title: "② user variable 저장",
    description: () => (
      <>
        두번째 query 도 <b>같은 연결 A</b> 로 갑니다. 그래서{" "}
        <code>@order_id = 123</code> 이 이 앞단 연결이 쓰는 바로 그 뒷단 연결에
        저장됩니다.
      </>
    ),
    completed: 2,
    exclusive: true,
    status: "Multiplexing 꺼짐",
  },
  {
    title: "③ user variable 로 조회",
    description: () => (
      <>
        세번째 query 도 <b>같은 연결 A</b> 로 가서, ProxySQL 이 없을 때와 똑같이
        id 가 123 인 주문이 나옵니다. 대신 이 뒷단 연결은 앞단 연결이 사라질
        때까지 묶여 있어서, <b>Switchover 때 draining 이 되지 않습니다.</b>
      </>
    ),
    completed: 3,
    exclusive: true,
    status: "결과 정상",
    tone: "ok",
  },
];
const modes = [
  {
    label: "Multiplexing 항상 켜짐",
    steps: shared,
    caption: () => (
      <div>
        <b>가정</b> — 앞단 연결의 Multiplexing 이 끝까지 켜져 있다면
      </div>
    ),
  },
  {
    label: "ProxySQL 기본 설정",
    steps: defaults,
    caption: () => (
      <div>
        <b>실제</b> — ProxySQL 기본 설정. <code>@</code> 가 들어간 query 가
        오기만 해도 그 앞단 연결의 Multiplexing 을 끕니다
      </div>
    ),
  },
];
const queries = [
  "SELECT @order_id;",
  "SET @order_id = 123;",
  "SELECT * FROM orders WHERE id = @order_id;",
];
const connections = ["A", "B", "C"];

export default function Multiplexing() {
  return (
    <Diagram modes={modes} modeLabel="Multiplexing 설정" restartOnModeChange>
      {(step) => {
        const exclusive = () => step().exclusive;
        const flow = () => (exclusive() ? "recv" : "run");
        const connection = (query: number) => (exclusive() ? 0 : query);
        return (
          <>
            <svg
              viewBox="0 0 760 290"
              role="img"
              aria-label="ProxySQL 의 뒷단 연결별 user variable 값"
            >
              <path
                class={step().completed ? `flow ${flow()}` : "flow"}
                d="M126 144 H206"
              />
              <Box x={8} y={122} width={118} height={44} />
              <Label x={67} y={149} kind="sub">
                App 서버
              </Label>
              <Label x={166} y={132} kind="sub">
                앞단 연결 1개
              </Label>
              <Box x={206} y={64} width={170} height={160} kind="proxy" />
              <Label x={291} y={96} kind="title">
                ProxySQL
              </Label>
              <Pill
                x={222}
                y={110}
                width={138}
                kind={exclusive() ? "green" : "blue"}
              >
                Multiplexing {exclusive() ? "꺼짐" : "켜짐"}
              </Pill>
              <Label x={291} y={162} kind="sub">
                {exclusive() ? "앞단 연결 하나에" : "query 마다"}
              </Label>
              <Label x={291} y={180} kind="sub">
                {exclusive() ? "뒷단 연결을 독점 배정" : "뒷단 연결을 배정"}
              </Label>
              <For each={connections}>
                {(name, i) => {
                  const y = 59 + 85 * i();
                  const active = () => connection(step().completed - 1) === i();
                  const stored = () =>
                    step().completed >= 2 && connection(1) === i();
                  return (
                    <g opacity={exclusive() && !active() ? 0.3 : 1}>
                      <path
                        class={active() ? `flow ${flow()}` : "flow"}
                        d={`M376 144 C396 144,400 ${y},415 ${y} M595 ${y} C612 ${y},614 145,630 145`}
                      />
                      <Box
                        x={415}
                        y={y - 19}
                        width={180}
                        height={38}
                        kind={
                          !active() ? undefined : exclusive() ? "green" : "blue"
                        }
                      />
                      <Label anchor="start" x={430} y={y - 2}>
                        뒷단 연결 {name}
                      </Label>
                      <Label
                        anchor="start"
                        x={430}
                        y={y + 13}
                        kind="mono"
                        color={stored() ? green : "#6b7076"}
                      >
                        @order_id = {stored() ? "123" : "NULL"}
                      </Label>
                    </g>
                  );
                }}
              </For>
              <g opacity={exclusive() ? 1 : 0}>
                <Pill x={415} y={82} width={180} kind="green">
                  이 앞단 연결에 독점 배정
                </Pill>
              </g>
              <Box x={630} y={100} width={122} height={90} kind="proxy" />
              <Label x={691} y={140} kind="title">
                MySQL DB
              </Label>
              <Label x={691} y={160} kind="sub">
                @order_id 없음
              </Label>
            </svg>
            <table>
              <thead>
                <tr>
                  <th>앞단 연결에서 보낸 query</th>
                  <th>간 곳</th>
                  <th>결과</th>
                </tr>
              </thead>
              <tbody>
                <For each={queries}>
                  {(query, i) => {
                    const sent = () => i() < step().completed;
                    return (
                      <tr
                        classList={{
                          pending: !sent(),
                          current: i() === step().completed - 1,
                        }}
                      >
                        <td>
                          <code>{query}</code>
                        </td>
                        <td
                          style={{
                            color: !sent() ? gray : exclusive() ? green : blue,
                          }}
                        >
                          {sent()
                            ? `연결 ${connections[connection(i())]}`
                            : "—"}
                        </td>
                        <td>
                          <Show when={sent()}>
                            {i() === 0
                              ? "NULL"
                              : i() === 1
                                ? "OK"
                                : exclusive()
                                  ? "1 row (id = 123)"
                                  : "0 rows"}
                            <Show when={i() === 2 && !exclusive()}>
                              <small>기대한 값: 1 row (id = 123)</small>
                            </Show>
                          </Show>
                        </td>
                      </tr>
                    );
                  }}
                </For>
              </tbody>
            </table>
          </>
        );
      }}
    </Diagram>
  );
}
