// 밑줄 여러 개 + 그중 일부를 틀리게/어색하게 바꾸는 유형
// 어법 하·중·상, 어휘 중·상, 어법 고쳐 쓰기 하
import { z } from "zod";
import type { Spec } from "../types.js";
import { NUM, CIRCLED_LOWER, renderSpans, restore, sortSpans, overlaps, wordCount, type Span } from "../text.js";
import { Target, TARGET_HELP, resolveTarget, result, toSpan } from "./common.js";

const MarkedOut = z.object({
  targets: z.array(
    Target.extend({
      shown: z.string().describe("문제지에 보일 글. 바꾼 밑줄은 바꾼 형태, 나머지는 original과 똑같이"),
      is_error: z.boolean().describe("바꾼(틀린/어색한) 밑줄이면 true"),
    }),
  ),
  explanation: z.string(),
});
type MarkedOutT = z.infer<typeof MarkedOut>;

interface Opts {
  n: number;
  labels: string[];
  errors: [number, number];
  mode: "single" | "all" | "count" | "write1";
  unit: "word" | "phrase" | "long";
  kind: "어법" | "어휘";
  instruction: string;
  /** 틀리지 않게 바꾼 밑줄 허용 (예: that → which). 어법 상의 함정용 */
  allowVariants?: boolean;
}

const UNIT_HELP = {
  word: "밑줄은 단어 하나(조동사+동사 같은 두 단어까지) 단위.",
  phrase: "밑줄은 구·절 단위(2단어 이상). 바꾼 부분은 그 구·절 안의 한 곳.",
  long: "밑줄은 긴 구·절 단위(3단어 이상).",
};

function errorTarget(o: Opts, slot: number): number {
  if (o.mode === "count") return Math.min(o.errors[1], Math.max(o.errors[0], slot + 1));
  return o.errors[0];
}

export function markedSpec(o: Opts): Spec<MarkedOutT> {
  return {
    schema: MarkedOut,
    objective: o.mode !== "write1",
    task: (ctx) => {
      const k = errorTarget(o, ctx.targetSlot);
      const change =
        o.kind === "어법"
          ? "어법상 틀린 형태로 바꾼다(수일치, 시제, 태, 분사, 관계사, 형용사/부사, to부정사/동명사, 병렬 등 내신 단골 포인트). 나머지 밑줄은 원문 그대로 두되, 학생이 헷갈릴 만한 어법 포인트에 긋는다."
          : "문맥상 어색한 낱말(주로 반의어)로 바꾼다. 나머지 밑줄은 원문 그대로 두되, 바꿔도 될 것처럼 보이는 핵심 낱말에 긋는다.";
      const where =
        o.mode === "single" || o.mode === "write1"
          ? ` 바꾼 밑줄은 지문 순서로 ${ctx.targetSlot + 1}번째 밑줄이 되게 한다.`
          : "";
      return [
        `targets에 밑줄 ${o.n}개를 지문 순서대로 쓴다. ${TARGET_HELP}`,
        UNIT_HELP[o.unit],
        `그중 정확히 ${k}개를 ${change}${where}`,
        o.allowVariants
          ? `바꾼 밑줄은 is_error=true, shown=바꾼 형태. 나머지는 is_error=false, shown=original과 똑같이(함정으로 틀리지 않게 바꾼 표현을 1개 넣어도 됨. 예: that → which).`
          : `바꾼 밑줄은 is_error=true, shown=바꾼 형태. 나머지는 is_error=false, shown=original과 똑같이.`,
        `explanation: 정답 근거와 고친 형태(예: produces → produce).`,
      ].join("\n");
    },
    build(out, ctx) {
      const r = result();
      const k = errorTarget(o, ctx.targetSlot);
      if (out.targets.length !== o.n) r.problems.push(`밑줄이 ${o.n}개가 아니라 ${out.targets.length}개`);
      const spans: Span[] = [];
      const flags: boolean[] = [];
      out.targets.forEach((t, i) => {
        const res = resolveTarget(t, ctx, `밑줄 ${i + 1}`);
        if (typeof res === "string") return r.problems.push(res);
        const changed = t.shown.trim() !== res.original;
        if (t.is_error && !changed) r.problems.push(`밑줄 ${i + 1}: 바꿨다고 했는데 원문과 같음 ("${t.shown}")`);
        if (!t.is_error && changed) {
          if (o.allowVariants) r.warnings.push(`밑줄 ${i + 1}: 맞는 표현으로 바꾼 함정 ("${res.original}" → "${t.shown}")`);
          else r.problems.push(`밑줄 ${i + 1}: 바꾸지 않았다고 했는데 원문과 다름 ("${res.original}" → "${t.shown}")`);
        }
        const wc = wordCount(res.original);
        if (o.unit === "word" && wc > 2) r.problems.push(`밑줄 ${i + 1}: 단어 단위여야 하는데 ${wc}단어 ("${res.original}")`);
        if (o.unit === "phrase" && wc < 2) r.problems.push(`밑줄 ${i + 1}: 구·절 단위여야 하는데 한 단어 ("${res.original}")`);
        if (o.unit === "long" && wc < 3) r.problems.push(`밑줄 ${i + 1}: 긴 구·절이어야 하는데 ${wc}단어 ("${res.original}")`);
        spans.push(toSpan(res, t.shown.trim(), "", "u"));
        flags.push(t.is_error);
      });
      const nErr = out.targets.filter((t) => t.is_error).length;
      if (nErr < o.errors[0] || nErr > o.errors[1])
        r.problems.push(`바꾼 밑줄 개수 ${nErr}개 (${o.errors[0] === o.errors[1] ? o.errors[0] : o.errors.join("~")}개여야 함)`);
      else if (nErr !== k) r.warnings.push(`바꾼 밑줄 ${nErr}개 (요청 ${k}개)`);
      if (overlaps(spans)) r.problems.push("밑줄끼리 겹침");
      if (r.problems.length) return r;

      // 지문 순서로 정렬하고 번호 붙이기
      const order = spans.map((s, i) => ({ s, err: flags[i] }));
      order.sort((a, b) => a.s.sent - b.s.sent || a.s.start - b.s.start);
      order.forEach((x, i) => (x.s.label = o.labels[i]));
      const sorted = order.map((x) => x.s);
      const passage = renderSpans(ctx.sentences, sorted);
      if (restore(passage, sortSpans(sorted)) !== ctx.passage) r.problems.push("밑줄 말고 다른 곳이 바뀜 (원문 대조 실패)");

      const errIdx = order.map((x, i) => (x.err ? i : -1)).filter((i) => i >= 0);
      let answer: string;
      let options: string[] | undefined;
      let answerSlots: number[] | undefined;
      if (o.mode === "count") {
        options = ["1개", "2개", "3개", "4개", "5개"];
        answer = NUM[nErr - 1];
        answerSlots = [nErr - 1];
      } else if (o.mode === "write1") {
        const x = order[errIdx[0]].s;
        answer = `${x.label} ${x.shown} → ${x.original}`;
      } else {
        answer = errIdx.map((i) => o.labels[i]).join(", ");
        answerSlots = errIdx;
        if (o.mode === "single" && errIdx[0] !== ctx.targetSlot) r.warnings.push(`정답 위치 ${o.labels[errIdx[0]]} (요청 ${o.labels[ctx.targetSlot]})`);
      }
      r.question = { instruction: o.instruction, passage, options, answer, explanation: out.explanation };
      r.answerSlots = answerSlots;
      return r;
    },
  };
}

export const MARKED = {
  "어법|하": markedSpec({ n: 5, labels: NUM, errors: [1, 1], mode: "single", unit: "word", kind: "어법", instruction: "다음 글의 밑줄 친 부분 중, 어법상 틀린 것은?" }),
  "어법|중": markedSpec({ n: 5, labels: NUM, errors: [1, 1], mode: "single", unit: "phrase", kind: "어법", instruction: "다음 글의 밑줄 친 부분 중, 어법상 틀린 것은?" }),
  "어법|상": markedSpec({ n: 7, labels: CIRCLED_LOWER, errors: [2, 4], mode: "count", unit: "long", kind: "어법", allowVariants: true, instruction: "다음 글의 밑줄 친 ⓐ~ⓖ 중, 어법상 틀린 것의 개수는?" }),
  "어휘|중": markedSpec({ n: 5, labels: NUM, errors: [1, 1], mode: "single", unit: "word", kind: "어휘", instruction: "다음 글의 밑줄 친 부분 중, 문맥상 낱말의 쓰임이 적절하지 않은 것은?" }),
  "어휘|상": markedSpec({ n: 5, labels: NUM, errors: [2, 2], mode: "all", unit: "word", kind: "어휘", instruction: "다음 글의 밑줄 친 부분 중, 문맥상 낱말의 쓰임이 적절하지 않은 것을 모두 고르시오." }),
  "어법 고쳐 쓰기|하": markedSpec({ n: 5, labels: CIRCLED_LOWER.slice(0, 5), errors: [1, 1], mode: "write1", unit: "word", kind: "어법", instruction: "밑줄 친 부분 중 어법상 틀린 것을 하나 찾아 바르게 고치시오." }),
};
