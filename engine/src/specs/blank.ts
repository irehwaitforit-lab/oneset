// 빈칸 유형: 빈칸 추론, 요약문 완성, 요약문 빈칸 쓰기(서술형)
import { z } from "zod";
import type { Spec } from "../types.js";
import { NUM, UPPER, hasHangul, inPassage, placeAnswer, renderSpans, restore, sortSpans, overlaps, tokens, wordCount, type Span } from "../text.js";
import { Target, TARGET_HELP, resolveTarget, result, toSpan, distinct, stripNum, sameText } from "./common.js";

// ---------- 빈칸 추론 ----------
const BlankOut = z.object({
  targets: z.array(Target).describe("빈칸으로 만들 곳 (빈칸 1개면 1개, (A)(B)면 2개, 지문 순서대로)"),
  distractors: z.array(z.array(z.string())).describe("오답 4개. 각 오답은 빈칸 수만큼의 말 (빈칸 1개면 [\"...\"], 2개면 [\"(A)말\", \"(B)말\"])"),
  explanation: z.string(),
});

function blankSpec(level: "하" | "중" | "상"): Spec<z.infer<typeof BlankOut>> {
  const help = {
    하: "빈칸 1개: 핵심 단어 하나(또는 연결어 하나). 오답은 같은 품사의 그럴듯한 단어.",
    중: "빈칸 1개: 주제문 속 구(phrase, 2~8단어). 오답도 같은 형태의 구. 하나는 글 일부와 반대되는 매력적 오답.",
    상: "빈칸 1개를 절·문장 단위(4단어 이상)로 만들거나, 빈칸 2개 (A)(B)를 서로 다른 문장의 핵심 낱말로 만든다. 오답은 매력적으로(한쪽만 맞는 짝 포함).",
  }[level];
  return {
    schema: BlankOut,
    objective: true,
    task: () =>
      `${help}\n${TARGET_HELP} 정답은 빈칸 자리의 원문 그대로라서 따로 쓰지 않는다. distractors에 오답 4개. 선지 순서는 프로그램이 섞는다.\nexplanation: 정답 근거(빈칸 앞뒤 단서) + 매력적 오답이 틀린 이유.`,
    build(out, ctx) {
      const r = result();
      const nb = out.targets.length;
      if (level !== "상" && nb !== 1) r.problems.push(`빈칸이 1개가 아니라 ${nb}개`);
      if (level === "상" && (nb < 1 || nb > 2)) r.problems.push(`빈칸이 1~2개가 아니라 ${nb}개`);
      if (out.distractors.length !== 4) r.problems.push(`오답이 4개가 아니라 ${out.distractors.length}개`);
      out.distractors.forEach((d, i) => d.length !== nb && r.problems.push(`오답 ${i + 1}의 말 개수가 빈칸 수와 다름`));
      const spans: Span[] = [];
      out.targets.forEach((t, i) => {
        const res = resolveTarget(t, ctx, `빈칸 ${i + 1}`);
        if (typeof res === "string") return r.problems.push(res);
        const wc = wordCount(res.original);
        if (level === "하" && wc > 3) r.problems.push(`단어 빈칸인데 ${wc}단어 ("${res.original}")`);
        if (level === "중" && (wc < 2 || wc > 8)) r.problems.push(`구 빈칸은 2~8단어여야 하는데 ${wc}단어 ("${res.original}")`);
        if (level === "상" && nb === 1 && wc < 4) r.problems.push(`절·문장 빈칸은 4단어 이상이어야 하는데 ${wc}단어`);
        spans.push(toSpan(res, "", nb === 2 ? UPPER[i] : "", "blank"));
      });
      if (overlaps(spans)) r.problems.push("빈칸끼리 겹침");
      if (r.problems.length) return r;
      const sorted = sortSpans(spans);
      sorted.forEach((s, i) => nb === 2 && (s.label = UPPER[i]));
      const passage = renderSpans(ctx.sentences, sorted);
      if (restore(passage, sorted) !== ctx.passage) r.problems.push("원문 대조 실패");
      const fmt = (xs: string[]) => xs.map((x) => stripNum(x).replace(/[.,;:]$/, "")).join(" – ");
      const correct = fmt(sorted.map((s) => s.original));
      const dis = out.distractors.map(fmt);
      if (!distinct([correct, ...dis])) r.problems.push("정답과 같은 오답이 있거나 오답끼리 같음");
      if ([correct, ...dis].some(hasHangul)) r.problems.push("선지에 한글이 섞임");
      if (r.problems.length) return r;
      const { options, slot } = placeAnswer(correct, dis, ctx.targetSlot, ctx.rng);
      r.question = {
        instruction: nb === 2 ? "다음 빈칸 (A), (B)에 들어갈 말로 가장 적절한 것은?" : "다음 빈칸에 들어갈 말로 가장 적절한 것은?",
        passage,
        options,
        answer: NUM[slot],
        explanation: out.explanation,
      };
      r.answerSlots = [slot];
      return r;
    },
  };
}

// ---------- 요약문 공통 ----------
function blankMarks(summary: string): string[] {
  return [...summary.matchAll(/\(([A-C])\)/g)].map((m) => m[1]);
}
/** 요약문의 (A) 표시를 ___(A)___ 로 통일 */
function normSummary(summary: string, render: (label: string, i: number) => string): string {
  let i = 0;
  return summary.replace(/_*\s*\(([A-C])\)\s*_*/g, (_m, l: string) => " " + render(l, i++) + " ").replace(/\s+/g, " ").replace(/ ([,.;:])/g, "$1").trim();
}

// ---------- 요약문 완성 (객관식) ----------
const SumOut = z.object({
  summary: z.string().describe("요약문 1문장. 빈칸 자리에 (A), (B)라고만 쓴다"),
  correct: z.array(z.string()).describe("정답 [(A)말, (B)말]"),
  distractors: z.array(z.array(z.string())).describe("오답 4쌍 [[(A)말, (B)말], ...]"),
  explanation: z.string(),
});
function summaryChoiceSpec(level: "하" | "중" | "상"): Spec<z.infer<typeof SumOut>> {
  const help = {
    하: "요약문은 지문 표현을 살려 쓰고, 정답 (A)(B)는 지문에 나온 단어 그대로.",
    중: "정답 (A)(B)는 본문에 없는 어려운 유의어(예: born with → innate, regularly → persistent). 반대 뜻 단어(acquired, sporadic 등)를 오답에 섞는다.",
    상: "요약문 자체를 본문 표현 없이 완전히 바꿔 쓴다(paraphrase). 정답도 본문에 없는 단어.",
  }[level];
  return {
    schema: SumOut,
    objective: true,
    task: () =>
      `글 전체 요지를 담은 영어 요약문 1문장을 쓰고 핵심 낱말 두 곳을 빈칸 (A), (B)로 둔다. ${help}\ncorrect에 정답 짝, distractors에 오답 4쌍(한쪽만 맞는 짝 포함). 선지 순서는 프로그램이 섞는다.\nexplanation: 정답 근거(지문의 어느 표현을 바꾼 것인지).`,
    build(out, ctx) {
      const r = result();
      const marks = blankMarks(out.summary);
      if (marks.join("") !== "AB") r.problems.push(`요약문 빈칸 표시가 (A), (B) 한 번씩이 아님 (${marks.join(",") || "없음"})`);
      if (out.correct.length !== 2) r.problems.push("정답이 두 낱말 짝이 아님");
      if (out.distractors.length !== 4 || out.distractors.some((d) => d.length !== 2)) r.problems.push("오답이 4쌍(각 2낱말)이 아님");
      if (r.problems.length) return r;
      const fmt = (p: string[]) => p.map((x) => x.trim()).join(" – ");
      const all = [fmt(out.correct), ...out.distractors.map(fmt)];
      if (!distinct(all)) r.problems.push("같은 선지가 있음");
      if (all.some(hasHangul) || hasHangul(out.summary)) r.problems.push("한글이 섞임");
      for (const w of out.correct) {
        if (level === "하" && !inPassage(ctx.passage, w)) r.problems.push(`정답 "${w}"이(가) 지문에 그대로 없음 (하: 지문 단어 그대로)`);
        if (level !== "하" && inPassage(ctx.passage, w)) r.problems.push(`정답 "${w}"이(가) 지문에 그대로 있음 (${level}: 본문에 없는 말)`);
      }
      if (level === "상") {
        const sw = new Set(["the", "a", "an", "of", "to", "and", "in", "is", "are", "that", "it", "for", "on", "with", "as", "by", "be", "not", "than", "more", "their", "they", "from", "this"]);
        const st = tokens(out.summary.replace(/\([AB]\)/g, "")).filter((w) => !sw.has(w));
        const pt = new Set(tokens(ctx.passage));
        const overlap = st.filter((w) => pt.has(w)).length / Math.max(1, st.length);
        if (overlap > 0.5) r.warnings.push(`요약문 낱말의 ${Math.round(overlap * 100)}%가 지문과 겹침 (상: 본문 표현 없이 바꿔 쓰기)`);
      }
      if (r.problems.length) return r;
      const { options, slot } = placeAnswer(all[0], all.slice(1), ctx.targetSlot, ctx.rng);
      r.question = {
        instruction: "다음 글의 내용을 요약할 때, 빈칸 (A), (B)에 들어갈 말로 가장 적절한 것은?",
        passage: ctx.passage,
        summary: normSummary(out.summary, (l) => `___(${l})___`),
        options,
        answer: NUM[slot],
        explanation: out.explanation,
      };
      r.answerSlots = [slot];
      return r;
    },
  };
}

// ---------- 요약문 빈칸 쓰기 (서술형) ----------
const SumWOut = z.object({
  summary: z.string().describe("요약문. 빈칸 자리에 (A), (B), (C)라고만 쓴다"),
  answers: z.array(z.object({ answer: z.string().describe("빈칸 정답 (한 단어)"), source_word: z.string().describe("정답의 근거가 된 지문 속 단어 (지문에 쓰인 형태 그대로)") })),
  explanation: z.string(),
});
function summaryWriteSpec(level: "하" | "중" | "상"): Spec<z.infer<typeof SumWOut>> {
  const help = {
    하: "빈칸 2개 (A)(B). 정답은 지문 속 낱말(한 단어). 프로그램이 첫 글자를 보여 준다.",
    중: "빈칸 2개 (A)(B). 정답은 지문에서 그대로 찾아 쓰는 한 단어(지문 형태 그대로).",
    상: "빈칸 2~3개 (A)(B)(C). 정답은 지문 단어를 품사·파생어로 바꾼 형태(예: talent → talented, regularly → regular). source_word와 정답은 달라야 한다.",
  }[level];
  return {
    schema: SumWOut,
    objective: false,
    task: () => `글을 요약하는 영어 문장을 쓰고 빈칸을 둔다. ${help}\nanswers는 (A)부터 순서대로.\nexplanation: 각 정답이 지문의 어느 표현에서 왔는지(형태 변형 포함).`,
    build(out, ctx) {
      const r = result();
      const marks = blankMarks(out.summary);
      const want = level === "상" ? [2, 3] : [2, 2];
      const expect = UPPER.slice(0, out.answers.length).join("");
      if (out.answers.length < want[0] || out.answers.length > want[1]) r.problems.push(`빈칸이 ${want.join("~")}개여야 하는데 ${out.answers.length}개`);
      if (marks.join("") !== expect) r.problems.push(`요약문 빈칸 표시(${marks.join(",") || "없음"})가 정답 수와 맞지 않음`);
      out.answers.forEach((a, i) => {
        const L = UPPER[i];
        if (wordCount(a.answer) !== 1) r.problems.push(`(${L}) 정답은 한 단어여야 함 ("${a.answer}")`);
        if (!inPassage(ctx.passage, a.source_word)) r.problems.push(`(${L}) 근거 단어 "${a.source_word}"이(가) 지문에 없음`);
        if (level === "중" && !inPassage(ctx.passage, a.answer)) r.problems.push(`(${L}) 정답 "${a.answer}"이(가) 지문에 그대로 없음 (중: 지문에서 찾아 쓰기)`);
        if (level === "상" && sameText(a.answer, a.source_word)) r.problems.push(`(${L}) 형태를 바꾸지 않음 ("${a.answer}")`);
      });
      if (hasHangul(out.summary)) r.problems.push("요약문에 한글이 섞임");
      if (r.problems.length) return r;
      const summary = normSummary(out.summary, (l, i) => (level === "하" ? `(${l}) ${out.answers[i].answer.trim()[0]}________` : `___(${l})___`));
      r.question = {
        instruction:
          level === "하"
            ? "윗글의 내용을 요약할 때, 빈칸에 알맞은 말을 주어진 첫 글자로 시작하여 쓰시오."
            : level === "중"
              ? "윗글의 내용을 요약할 때, 빈칸 (A), (B)에 알맞은 말을 글에서 찾아 쓰시오."
              : `윗글의 내용을 요약할 때, 빈칸 (A)~(${UPPER[out.answers.length - 1]})에 들어갈 말을 글에서 찾아 알맞은 형태로 바꾸어 쓰시오.`,
        passage: ctx.passage,
        summary,
        answer: out.answers.map((a, i) => `(${UPPER[i]}) ${a.answer.trim()}`).join(" "),
        explanation: out.explanation,
      };
      return r;
    },
  };
}

export const BLANK = {
  "빈칸 추론|하": blankSpec("하"),
  "빈칸 추론|중": blankSpec("중"),
  "빈칸 추론|상": blankSpec("상"),
  "요약문 완성|하": summaryChoiceSpec("하"),
  "요약문 완성|중": summaryChoiceSpec("중"),
  "요약문 완성|상": summaryChoiceSpec("상"),
  "요약문 빈칸 쓰기|하": summaryWriteSpec("하"),
  "요약문 빈칸 쓰기|중": summaryWriteSpec("중"),
  "요약문 빈칸 쓰기|상": summaryWriteSpec("상"),
};
