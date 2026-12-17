# @portone-io/browser-sdk-mdx-codegen

브라우저 SDK의 V1·V2 스키마로 MDX 문서에 사용할 파라미터 컴포넌트를 생성합니다.

## 스키마 동기화와 코드 생성

문서 저장소 루트에서 실행합니다. 이미 `src/schema`에 최신 스키마가 있으면 `pnpm update-schema`만 실행합니다.

```sh
node packages/browser-sdk-mdx-codegen/src/sync.ts ../browser-sdk/schema
pnpm update-schema
```

[`sync.ts`](./src/sync.ts)는 V2 문서의 제외 목록을 적용하고 두 스키마의 참조를 검증합니다.
생성된 컴포넌트는 `src/components/parameter/__generated__/{v1,v2}`에 저장됩니다.

## 리소스 전체 표시

`SDKParameter`의 기본 버전은 V2입니다. V1 리소스에는 `version="v1"`을 지정합니다.

```mdx
import { SDKParameter } from "~/components/parameter/SDKParameter";

<SDKParameter path="#/resources/request/PaymentRequest" ident="request" />

<SDKParameter version="v1" path="#/resources/request/PaymentRequest" ident="request" />
```

## 필드별 설명 작성

`Parameter`의 `sdk`에 버전과 리소스 경로를 지정합니다. 목록 첫 줄에 필드명만 인라인 코드로 적으면
[`remarkSdkFields`](./src/remark-sdk-fields.ts)가 타입, 선택 여부, 사용 중단 여부를 채웁니다.

```mdx
import Parameter from "~/components/parameter/Parameter";

<Parameter sdk="v2/request/PaymentRequest" flatten>
  - `storeId`
  - `orderName`

    토스페이먼츠에서는 주문명을 100자 이내로 입력합니다.

  - channelKey: string

    결제에 사용할 채널 키를 입력합니다.
</Parameter>
```

- `storeId`처럼 설명을 생략하면 필드의 `description`을 사용합니다. 필드에 설명이 없으면 참조한 리소스나 배열 원소의 설명을 사용합니다.
- `orderName`처럼 설명을 작성하면 해당 설명을 그대로 사용합니다.
- `channelKey`처럼 타입까지 작성하면 PG별 필수 여부와 타입을 직접 지정할 수 있습니다.
  이때도 설명을 생략하면 스키마의 설명을 사용합니다.

## 스키마 설명에 내용 덧붙이기

필드에 `Parameter.Append`를 사용하면 스키마 설명 뒤에 문서별 안내나 예시를 덧붙일 수 있습니다.
타입을 직접 지정한 필드에도 사용할 수 있으며, 하위 필드는 `Parameter.Details`에 작성합니다.
두 컴포넌트 밖에 설명을 직접 작성하면 그 설명이 스키마 설명을 대체합니다.

```mdx
<Parameter sdk="v2/request/SubscriptionRegistrationRequest" flatten>
  - `billingKeyMethod`

    <Parameter.Append>
      간편결제로 등록하려면 `EASY_PAY`를 지정합니다.
    </Parameter.Append>
</Parameter>
```

할부 설정(`Installment`, `FreeInstallmentPlan`)은 동기화할 때 예시와 절 제목을 제외하고 주의사항을 유지합니다.
가이드에서 예시를 추가할 때는 문서 목차에 포함되지 않도록 제목 대신 굵은 글씨를 사용합니다.

## 중첩 필드 작성

필드에 `Parameter.Details`만 있으면 상위 필드의 설명은 스키마에서 가져옵니다.
하위 필드는 문서에 나열한 항목만 표시합니다.

객체나 배열 원소의 하위 필드는 `Parameter.Details`로 감쌉니다. 객체가 중첩될 때마다 한 단계씩 추가합니다.

```mdx
import Parameter from "~/components/parameter/Parameter";

<Parameter sdk="v1/request/PaymentRequest" flatten>
  - `card`

    <Parameter.Details>
      - `direct`

        <Parameter.Details>
          - `code`
        </Parameter.Details>
    </Parameter.Details>
</Parameter>
```

`Condition` 안에서도 같은 문법을 사용합니다. 상위 객체의 타입을 직접 작성한 경우에도 필드명이 스키마와 일치하면 하위 필드를 참조할 수 있습니다.
여러 타입 중 하나를 선택하는 `union`의 하위 필드는 직접 작성합니다.
잘못된 리소스나 필드명, 교차 타입에서 이름이 중복된 필드는 빌드 시 오류로 표시됩니다.

## PG별 설명

PG 전용 가이드에서는 문서 상단의 frontmatter에 `targetPg: ksnet`처럼 PG를 지정합니다.
웹과 Markdown 모두 공통 설명과 해당 PG의 `PgSection` 내용만 남깁니다.
특정 결제수단에서만 적용되는 안내가 필요하면 필드에 직접 설명을 작성합니다.

`targetPg`에는 SDK 스키마의 `flags`와 [문서 전용 PG](../../src/type.ts)를 사용할 수 있습니다.
SDK 레퍼런스의 `targetPg: dynamic`은 스키마의 PG 목록을 사용하고,
결제 퀵 가이드는 [pgOptions](<../../src/routes/(root)/opi/ko/quick-guide/payment/_preview/type.ts>)에 있는 PG만 선택할 수 있습니다.
고정 PG가 없는 문서의 Markdown에는 모든 PG 조건과 설명을 보존합니다.
