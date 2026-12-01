// 서술형: 조건 영작, 배열 영작, 어법 고쳐 쓰기(중·상)
import { z } from "zod";
import type { Spec } from "../types.js";
import { hasHangul, renderSpans, restore, overlaps, shuffle, tokens, wordCount, type Span } from "../text.js";
import { Target, TARGET_HELP, resolveTarget, result, toSpan, sameText } from "./common.js";

/** 서술형 정답이 지문에 그대로 보이지 않게, 출제 근거 문장을 빈칸으로 가린 지문 */
function hideSentence(sentences: string[], n: number): string {
  return sentences.map((x, i) => (i === n - 1 ? "______________________________" : x)).join(" ");
}

function sourceProblems(n: number, total: number, required: boolean): string[] {
  if (!required && n === 0) return [];
  if (!Number.isInteger(n) || n < 1 || n > total) return [`출제 근거 문장 번호 ${n}이(가) 없음`];
  return [];
}

/** 모범답 단어가 근거 문장에 대부분 있는지 (참고) */
function sourceOverlap(answer: string, sentence: string): number {
  const s = new Set(tokens(sentence));
  const a = tokens(answer);
  return a.filter((w) => s.has(w)).length / Math.max(1, a.length);
}

// ---------- 조건 영작 ----------
const CondOut = z.object({
  source_sentence: z.number().describe("출제 근거 문장 번호 (요지 문장이면 0)"),
  korean: z.string().describe("영작할 우리말 문장 (상 난이도에서 '윗글의 요지'처럼 우리말 없이 내면 빈 문자열)"),
  conditions: z.array(z.string()).describe("조건 목록 (보기 단어 제외)"),
  given_words: z.array(z.string()).describe("보기로 줄 단어·덩어리 (상은 빈 배열)"),
  word_count_min: z.number().describe("단어 수 조건이 있으면 최소, 없으면 0"),
  word_count_max: z.number().describe("단어 수 조건이 있으면 최대, 없으면 0"),
  model_answer: z.string(),
  scoring: z.string().describe("감점 기준 (어순, 형태, 철자, 조건 위반 등)"),
});
function conditionSpec(level: "하" | "중" | "상"): Spec<z.infer<typeof CondOut>> {
  const help = {
    하: "지문 속 핵심 문장 하나를 우리말로 주고, 보기 단어를 준다. 조건은 1개(예: 관계대명사 that을 사용할 것). 보기 단어는 형태를 바꾸지 않고 모범답에 그대로 들어간다.",
    중: "지문 속 핵심 문장 하나를 우리말로 주고, 조건 2~3개(예: whether ~ or not 사용, 단어 형태 변형, 단어 수 제한). 보기 단어는 원형으로 주고 형태를 바꿔 쓰게 할 수 있다.",
    상: "보기 단어 없이 지문 내용(요지 등)을 한 문장으로 쓰게 한다. 조건 3개 이상(주어 지정, 구문, 동명사 등, 단어 수 범위).",
  }[level];
  return {
    schema: CondOut,
    objective: false,
    task: () =>
      `${help}\nsource_sentence에 출제 근거 문장 번호(상의 요지 문장이면 0). 문제지에서는 그 문장을 빈칸으로 가린다.\n조건에 단어 수가 있으면 word_count_min/max에도 같은 값을 넣는다(정확히 N단어면 min=max=N). 모범답은 모든 조건을 지켜야 한다.\nscoring: 부분 점수·감점 기준.`,
    build(out, ctx) {
      const r = result();
      const nc = out.conditions.length;
      const ok = level === "하" ? nc === 1 : level === "중" ? nc >= 2 && nc <= 3 : nc >= 3;
      if (!ok) r.problems.push(`조건 개수 ${nc}개 (${level === "하" ? "1개" : level === "중" ? "2~3개" : "3개 이상"}여야 함)`);
      if (level !== "상" && !out.korean.trim()) r.problems.push("우리말 문장이 없음");
      if (level === "하" && out.given_words.length < 3) r.problems.push("보기 단어가 너무 적음");
      if (level === "상" && out.given_words.length) r.problems.push("상 난이도는 보기 단어를 주지 않음");
      r.problems.push(...sourceProblems(out.source_sentence, ctx.sentences.length, level !== "상"));
      if (hasHangul(out.model_answer)) r.problems.push("모범답에 한글이 섞임");
      if (out.word_count_min > 0) {
        const wc = wordCount(out.model_answer);
        const max = out.word_count_max || out.word_count_min;
        if (wc < out.word_count_min || wc > max) r.problems.push(`모범답이 ${wc}단어 (조건 ${out.word_count_min}${max !== out.word_count_min ? "~" + max : ""}단어)`);
      }
      if (level === "하") {
        const ans = " " + tokens(out.model_answer).join(" ") + " ";
        for (const w of out.given_words) if (!ans.includes(" " + tokens(w).join(" ") + " ")) r.problems.push(`보기 "${w}"이(가) 모범답에 그대로 없음`);
      }
      if (r.problems.length) return r;
      const conditions = out.conditions.map((c) => c.replace(/^\s*\d+\)\s*/, "").trim());
      if (out.given_words.length) conditions.push("보기: " + shuffle(out.given_words, ctx.rng).join(" / "));
      r.question = {
        instruction: out.korean.trim() ? "다음 우리말을 <조건>에 맞게 영작하시오." : "윗글의 요지를 <조건>에 맞게 한 문장으로 쓰시오.",
        given: out.korean.trim() || undefined,
        passage: out.source_sentence >= 1 ? hideSentence(ctx.sentences, out.source_sentence) : ctx.passage,
        conditions,
        answer: out.model_answer.trim(),
        explanation: out.scoring,
      };
      return r;
    },
  };
}

// ---------- 배열 영작 ----------
const ArrOut = z.object({
  source_sentence: z.number().describe("모범답이 나온 지문 문장 번호"),
  korean: z.string(),
  words: z.array(z.string()).describe("보기 단어·덩어리 (상은 불필요한 단어 1개 포함, 형태 바꿀 단어는 원형으로)"),
  transforms: z.array(z.object({ from: z.string().describe("보기에 있는 형태"), to: z.string().describe("모범답에 쓰인 형태") })),
  extra_word: z.string().describe("필요 없는 단어 (상만, 아니면 빈 문자열)"),
  added_word: z.string().describe("보기에 없는데 추가해야 하는 단어 (상만, 아니면 빈 문자열)"),
  model_answer: z.string(),
  explanation: z.string(),
});
function arrangeSpec(level: "하" | "중" | "상"): Spec<z.infer<typeof ArrOut>> {
  const help = {
    하: "보기 단어를 형태 변화 없이 그대로 배열하면 모범답이 된다. transforms는 [], extra_word·added_word는 빈 문자열.",
    중: "보기 단어 중 1~2개는 원형으로 주고 모범답에서는 형태가 바뀐다(transforms에 기록). extra_word·added_word는 빈 문자열.",
    상: "보기에 필요 없는 단어 1개(extra_word)를 섞고, 1개는 형태를 바꾸고(transforms), 보기에 없는 단어 1개를 추가해야(added_word) 모범답이 된다.",
  }[level];
  return {
    schema: ArrOut,
    objective: false,
    task: () =>
      `지문에서 핵심 어법(관계사, 분사, to부정사, 도치 등)이 들어간 문장을 골라 우리말 뜻을 주고 단어를 배열하게 한다. 모범답은 지문 문장 그대로이거나 일부이고, source_sentence에 그 문장 번호를 쓴다(문제지에서는 그 문장을 빈칸으로 가린다). ${help}\n보기 순서는 프로그램이 섞는다.\nexplanation: 어순·형태 포인트.`,
    build(out, ctx) {
      const r = result();
      const tf = out.transforms;
      if (level === "하" && (tf.length || out.extra_word.trim() || out.added_word.trim())) r.problems.push("하 난이도는 형태 변형·추가·불필요 단어가 없어야 함");
      if (level === "중" && (tf.length < 1 || tf.length > 2)) r.problems.push(`형태 바꿀 단어가 1~2개여야 하는데 ${tf.length}개`);
      if (level === "상" && (!out.extra_word.trim() || !out.added_word.trim() || tf.length < 1)) r.problems.push("상 난이도는 불필요 단어·추가 단어·형태 변형이 모두 있어야 함");
      // 코드로 정답 대조: 보기 - 불필요 단어, 형태 변형, + 추가 단어 == 모범답 단어
      let pool = out.words.map((w) => w.trim());
      if (out.extra_word.trim()) {
        const i = pool.findIndex((w) => sameText(w, out.extra_word));
        if (i < 0) r.problems.push(`불필요 단어 "${out.extra_word}"이(가) 보기에 없음`);
        else pool.splice(i, 1);
      }
      for (const t of tf) {
        const i = pool.findIndex((w) => sameText(w, t.from));
        if (i < 0) r.problems.push(`형태 바꿀 단어 "${t.from}"이(가) 보기에 없음`);
        else if (sameText(t.from, t.to)) r.problems.push(`"${t.from}" 형태가 그대로임`);
        else pool[i] = t.to;
      }
      if (out.added_word.trim()) pool.push(out.added_word.trim());
      const a = tokens(pool.join(" ")).sort().join(" ");
      const b = tokens(out.model_answer).sort().join(" ");
      if (a !== b) r.problems.push(`보기 단어로 모범답이 만들어지지 않음 (보기→[${a}] / 모범답→[${b}])`);
      if (out.words.length < 4) r.problems.push("보기 단어가 너무 적음");
      r.problems.push(...sourceProblems(out.source_sentence, ctx.sentences.length, true));
      if (!r.problems.length && sourceOverlap(out.model_answer, ctx.sentences[out.source_sentence - 1]) < 0.6)
        r.warnings.push("모범답이 근거 문장과 많이 다름");
      if (r.problems.length) return r;
      let shown: string[];
      let tries = 0;
      do shown = shuffle(out.words.map((w) => w.trim()), ctx.rng);
      while (tries++ < 20 && sameText(shown.join(" "), out.model_answer.replace(/[.!?]$/, "")));
      const conditions = ["보기: " + shown.join(" / ")];
      if (level === "상") conditions.push("필요 없는 단어 1개를 뺄 것", `${tf.length}개 단어의 형태를 바꾸고, 1개 단어를 추가할 것`);
      r.question = {
        instruction:
          level === "하"
            ? "다음 우리말과 뜻이 같도록 주어진 단어를 배열하시오."
            : level === "중"
              ? "다음 우리말과 뜻이 같도록 <보기>의 단어를 배열하시오. (필요하면 형태를 바꿀 것)"
              : "다음 우리말과 뜻이 같도록 <보기>의 단어를 배열하시오.",
        given: out.korean.trim(),
        passage: hideSentence(ctx.sentences, out.source_sentence),
        conditions,
        answer: out.model_answer.trim(),
        explanation:
          out.explanation +
          (tf.length ? ` (형태: ${tf.map((t) => `${t.from} → ${t.to}`).join(", ")})` : "") +
          (out.extra_word ? ` (불필요: ${out.extra_word})` : "") +
          (out.added_word ? ` (추가: ${out.added_word})` : ""),
      };
      return r;
    },
  };
}

// ---------- 어법 고쳐 쓰기 중·상 (밑줄 없음) ----------
const FixOut = z.object({
  from: z.number().describe("실을 첫 문장 번호"),
  to: z.number().describe("실을 마지막 문장 번호"),
  errors: z.array(Target.extend({ wrong: z.string().describe("틀리게 바꾼 형태"), reason: z.string().describe("고친 이유 (한국어)") })),
  explanation: z.string(),
});
function fixSpec(level: "중" | "상"): Spec<z.infer<typeof FixOut>> {
  const want = level === "중" ? [2, 2] : [2, 3];
  return {
    schema: FixOut,
    objective: false,
    feasible: (ctx) => (ctx.sentences.length < 3 ? "지문이 너무 짧음" : null),
    task: () =>
      `지문에서 연속된 4~7문장(from~to)을 골라 싣고, 그 안의 ${level === "중" ? "정확히 2곳" : "2~3곳"}을 어법상 틀린 형태로 바꾼다(밑줄 없이). errors에 바꾼 곳마다 원래 위치(${TARGET_HELP})와 wrong(틀린 형태), reason(고친 이유).\nexplanation: 채점 기준(위치·수정${level === "상" ? "·이유" : ""} 부분 점수).`,
    build(out, ctx) {
      const r = result();
      const n = ctx.sentences.length;
      const { from, to } = out;
      if (!(Number.isInteger(from) && Number.isInteger(to) && from >= 1 && to <= n && to >= from)) r.problems.push(`문장 범위 ${from}~${to}이(가) 이상함`);
      else if (to - from + 1 < 3) r.problems.push("싣는 문장이 너무 적음 (3문장 이상)");
      if (out.errors.length < want[0] || out.errors.length > want[1]) r.problems.push(`틀린 곳이 ${want.join("~")}개여야 하는데 ${out.errors.length}개`);
      const spans: Span[] = [];
      out.errors.forEach((e, i) => {
        const res = resolveTarget(e, ctx, `틀린 곳 ${i + 1}`);
        if (typeof res === "string") return r.problems.push(res);
        if (res.sent + 1 < from || res.sent + 1 > to) r.problems.push(`틀린 곳 ${i + 1}이(가) 실은 범위 밖 (${res.sent + 1}번 문장)`);
        if (e.wrong.trim() === res.original) r.problems.push(`틀린 곳 ${i + 1}: 바꾼 형태가 원문과 같음`);
        spans.push(toSpan(res, e.wrong.trim(), "", "plain"));
      });
      if (overlaps(spans)) r.problems.push("틀린 곳끼리 겹침");
      if (r.problems.length) return r;
      const passage = renderSpans(ctx.sentences, spans, from - 1, to - 1);
      // 원문 대조: 틀린 곳을 되돌리면 원문 범위와 같아야 함
      const asU = spans.map((s) => ({ ...s, kind: "u" as const, label: "x" }));
      const back = restore(renderSpans(ctx.sentences, asU, from - 1, to - 1), asU.slice().sort((a, b) => a.sent - b.sent || a.start - b.start));
      if (back !== ctx.sentences.slice(from - 1, to).join(" ")) r.problems.push("원문 대조 실패");
      const sorted = out.errors
        .map((e, i) => ({ e, s: spans[i] }))
        .sort((a, b) => a.s.sent - b.s.sent || a.s.start - b.s.start);
      r.question = {
        instruction:
          level === "중" ? "다음 글에서 어법상 틀린 곳 2개를 찾아 바르게 고치시오." : "다음 글에서 어법상 틀린 곳을 모두 찾아 바르게 고치고, 고친 이유를 쓰시오.",
        passage,
        answer: sorted.map(({ e, s }) => `${e.wrong.trim()} → ${s.original}`).join(" / "),
        explanation: (level === "상" ? sorted.map(({ e }, i) => `${i + 1}) ${e.reason}`).join(" ") + " " : "") + out.explanation,
      };
      return r;
    },
  };
}

export const WRITTEN_SPECS = {
  "조건 영작|하": conditionSpec("하"),
  "조건 영작|중": conditionSpec("중"),
  "조건 영작|상": conditionSpec("상"),
  "배열 영작|하": arrangeSpec("하"),
  "배열 영작|중": arrangeSpec("중"),
  "배열 영작|상": arrangeSpec("상"),
  "어법 고쳐 쓰기|중": fixSpec("중"),
  "어법 고쳐 쓰기|상": fixSpec("상"),
};
