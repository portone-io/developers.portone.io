import { remarkSdkFields } from "@portone-io/browser-sdk-mdx-codegen";
import remarkFrontmatter from "remark-frontmatter";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { describe, expect, it } from "vitest";

import { astToMarkdownString, transformAstForMarkdown } from "./index";

function renderFields(fields: string) {
  const processor = unified()
    .use(remarkParse)
    .use(remarkMdx)
    .use(remarkFrontmatter)
    .use(remarkSdkFields);
  const content = `---
targetPg: toss
---

<Parameter sdk="v2/request/PaymentRequest" flatten>
${fields}
</Parameter>`;
  const ast = processor.parse(content);
  processor.runSync(ast);
  const result = transformAstForMarkdown("guide", {
    guide: {
      slug: "guide",
      filePath: "guide.mdx",
      frontmatter: {},
      imports: [],
      content,
      ast,
    },
  });
  expect(result.unhandledTags.size).toBe(0);
  return astToMarkdownString(result.ast);
}

describe("Parameter.Append", () => {
  it("타입을 지정해도 스키마 설명, 추가 설명, 중첩 필드를 순서대로 표시한다", () => {
    const markdown = renderFields(`
  - card: object

    <Parameter.Append>
      카드 안내
    </Parameter.Append>

    <Parameter.Details>
      - \`installment\`

        <Parameter.Append>
          할부 예시
        </Parameter.Append>
    </Parameter.Details>`);

    expect(markdown).toMatch(
      /card: object.*카드 결제 설정.*카드 안내.*installment\?: object.*할부 설정.*별도 계약.*할부 예시/s,
    );
    expect(markdown).not.toContain("##");
  });

  it("직접 작성한 설명은 스키마 설명을 대체한다", () => {
    const markdown = renderFields(`
  - \`card\`

    직접 작성한 설명

    <Parameter.Append>
      추가 안내
    </Parameter.Append>`);

    expect(markdown).toMatch(/직접 작성한 설명.*추가 안내/s);
    expect(markdown).not.toContain("카드 결제 설정");
  });
});
