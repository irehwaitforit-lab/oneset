// 선지 고르기 유형: 내용 일치·불일치, 주제·제목·요지, 어휘(하, 영영풀이), 지칭 추론
// 선지 섞기와 정답 위치는 코드가 정한다.
import { z } from "zod";
import type { BuildContext, Spec } from "../types.js";
import { NUM, hasHangul, inPassage, placeAnswer, renderSpans, restore, shuffle, sortSpans, overlaps, type Span } from "../text.js";
import { Target, TARGET_HELP, resolveTarget, result, toSpan, distinct, stripNum } from "./common.js";

type Lang = "ko" | "en";

function langProblems(opts: string[], lang: Lang): string[] {
  const out: string[] = [];
  opts.forEach((o, i) => {
    if (lang === "ko" && !hasHangul(o)) out.push(`선지 ${i + 1}이(가) 우리말이 아님`);
    if (lang === "en" && hasHangul(o)) out.push(`선지 ${i + 1}에 한글이 섞임`);
  });
  return out;
}

function basicOptionChecks(correct: string, distractors: string[], lang: Lang, problems: string[]) {
  if (distractors.length !== 4) problems.push(`오답 선지가 4개가 아니라 ${distractors.length}개`);
  const all = [correct, ...distractors].map(stripNum);
  if (all.some((x) => !x)) problems.push("빈 선지가 있음");
  if (!distinct(all)) problems.push("같은 선지가 두 번 나옴");
  problems.push(...langProblems(all, lang));
}

// ---------- 정답 1개짜리 기본형 ----------
const Single = z.object({
  correct: z.string().describe("정답 선지 (번호 없이)"),
  distractors: z.array(z.string()).describe("오답 선지 4개 (번호 없이)"),
  explanation: z.string(),
});

function singleSpec(instruction: string, lang: Lang, help: string): Spec<z.infer<typeof Single>> {
  return {
    schema: Single,
    objective: true,
    task: () =>
      `${help}\ncorrect에 정답 1개, distractors에 오답 4개. 선지는 ${lang === "ko" ? "우리말" : "영어"}로, 번호 없이. 선지 순서는 프로그램이 섞는다.\nexplanation: 정답 근거 + 오답 근거.`,
    build(out, ctx) {
      const r = result();
      basicOptionChecks(out.correct, out.distractors, lang, r.problems);
      if (r.problems.length) return r;
      const { options, slot } = placeAnswer(stripNum(out.correct), out.distractors.map(stripNum), ctx.targetSlot, ctx.rng);
      r.question = { instruction, passage: ctx.passage, options, answer: NUM[slot], explanation: out.explanation };
      r.answerSlots = [slot];
      return r;
    },
  };
}

// ---------- 일치 상: 모두 고르기 (정답 2개) ----------
const All = z.object({
  true_statements: z.array(z.string()).describe("지문과 일치하는 선지 2개"),
  false_statements: z.array(z.string()).describe("일치하지 않는 선지 3개"),
  explanation: z.string(),
});
const allSpec: Spec<z.infer<typeof All>> = {
  schema: All,
  objective: true,
  task: () =>
    "영어 선지 5개를 쓴다. 지문 표현을 그대로 베끼지 말고 바꿔 쓴(paraphrase) 문장으로. true_statements에 일치하는 것 정확히 2개, false_statements에 일치하지 않는 것 3개(지문 일부를 살짝 비틀어 그럴듯하게).\nexplanation: 각 선지가 맞고 틀린 근거.",
  build(out, ctx) {
    const r = result();
    if (out.true_statements.length !== 2) r.problems.push(`일치 선지가 2개가 아니라 ${out.true_statements.length}개`);
    if (out.false_statements.length !== 3) r.problems.push(`불일치 선지가 3개가 아니라 ${out.false_statements.length}개`);
    const all = [...out.true_statements, ...out.false_statements].map(stripNum);
    if (!distinct(all)) r.problems.push("같은 선지가 두 번 나옴");
    r.problems.push(...langProblems(all, "en"));
    if (r.problems.length) return r;
    const tagged = shuffle(
      all.map((s, i) => ({ s, ok: i < 2 })),
      ctx.rng,
    );
    // 첫 정답이 targetSlot 근처에 오게 한 번 돌린다
    const first = tagged.findIndex((x) => x.ok);
    const shift = (first - ctx.targetSlot + 5) % 5;
    const rot = tagged.slice(shift).concat(tagged.slice(0, shift));
    const slots = rot.map((x, i) => (x.ok ? i : -1)).filter((i) => i >= 0);
    r.question = {
      instruction: "Which of the following are true according to the passage? Choose ALL.",
      passage: ctx.passage,
      options: rot.map((x) => x.s),
      answer: slots.map((i) => NUM[i]).join(", "),
      explanation: out.explanation,
    };
    r.answerSlots = slots;
    return r;
  },
};

// ---------- 어휘 하: 영영풀이 ----------
const Def = z.object({
  definition: z.string().describe("영영풀이 (영어 한 문장)"),
  correct: z.string().describe("풀이에 해당하는 지문 속 단어 (지문에 쓰인 형태 그대로)"),
  distractors: z.array(z.string()).describe("오답 4개. 모두 지문에 실제로 나오는 단어, 같은 품사"),
  explanation: z.string(),
});
const defSpec: Spec<z.infer<typeof Def>> = {
  schema: Def,
  objective: true,
  task: () =>
    "지문의 핵심 낱말 하나를 골라 영영풀이(영어 한 문장, 정답 단어나 그 파생어는 쓰지 않음)를 쓴다. correct는 그 단어, distractors는 지문에 실제로 나오는 다른 단어 4개(되도록 같은 품사).\nexplanation: 정답 뜻풀이(한국어).",
  build(out, ctx) {
    const r = result();
    basicOptionChecks(out.correct, out.distractors, "en", r.problems);
    for (const w of [out.correct, ...out.distractors]) if (!inPassage(ctx.passage, w)) r.problems.push(`선지 "${w}"이(가) 지문에 없음`);
    if (inPassage(out.definition, out.correct)) r.problems.push("영영풀이에 정답 단어가 그대로 들어 있음");
    if (hasHangul(out.definition)) r.problems.push("영영풀이에 한글이 섞임");
    if (r.problems.length) return r;
    const { options, slot } = placeAnswer(out.correct.trim(), out.distractors.map((s) => s.trim()), ctx.targetSlot, ctx.rng);
    r.question = {
      instruction: "다음 영영풀이에 해당하는 단어를 글에서 찾으면?",
      given: out.definition.trim(),
      passage: ctx.passage,
      options,
      answer: NUM[slot],
      explanation: out.explanation,
    };
    r.answerSlots = [slot];
    return r;
  },
};

// ---------- 지칭 하·상: 밑줄 하나 + 선지 ----------
const Ref = z.object({
  unsuitable_reason: z.string().describe("이 지문으로 이 유형을 낼 수 없으면 이유, 낼 수 있으면 빈 문자열"),
  target: Target,
  correct: z.string(),
  distractors: z.array(z.string()),
  explanation: z.string(),
});
function refSpec(level: "하" | "상"): Spec<z.infer<typeof Ref>> {
  return {
    schema: Ref,
    objective: true,
    task: () =>
      level === "하"
        ? `지문에서 대명사(it, they, them 등) 하나를 골라 target으로 지정한다. ${TARGET_HELP} 가리키는 대상이 바로 앞에 있어야 한다. correct는 그 대상(지문 속 명사구 그대로), distractors는 지문 속 다른 명사구 4개.`
        : `지문에서 this/that/it 등 '앞 내용'을 가리키는 지시어 하나를 target으로 지정한다. ${TARGET_HELP} correct는 그 지시어가 가리키는 내용을 영어로 바꿔 쓴(paraphrase) 구, distractors는 지문 다른 부분을 바꿔 쓴 그럴듯한 구 4개.`,
    build(out, ctx) {
      const r = result();
      if (out.unsuitable_reason.trim()) {
        r.problems.push(`지문 부적합: ${out.unsuitable_reason}`);
        r.fatal = true;
        return r;
      }
      const res = resolveTarget(out.target, ctx, "밑줄");
      if (typeof res === "string") r.problems.push(res);
      basicOptionChecks(out.correct, out.distractors, "en", r.problems);
      if (level === "하") for (const w of [out.correct, ...out.distractors]) if (!inPassage(ctx.passage, w)) r.warnings.push(`선지 "${w}"이(가) 지문에 그대로 없음`);
      if (r.problems.length || typeof res === "string") return r;
      const sp = toSpan(res, res.original, "", "u");
      const passage = renderSpans(ctx.sentences, [sp]);
      if (restore(passage, [sp]) !== ctx.passage) r.problems.push("원문 대조 실패");
      const { options, slot } = placeAnswer(stripNum(out.correct), out.distractors.map(stripNum), ctx.targetSlot, ctx.rng);
      r.question = {
        instruction: `밑줄 친 ${res.original}${level === "하" ? "이(가) 가리키는 것으로" : "이(가) 가리키는 내용으로"} 가장 적절한 것은?`,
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

// ---------- 지칭 중: 대상이 다른 것 ----------
const Odd = z.object({
  unsuitable_reason: z.string().describe("인물(대상)이 둘 이상 대명사로 섞이지 않아 낼 수 없으면 이유, 아니면 빈 문자열"),
  targets: z.array(Target.extend({ referent: z.string().describe("이 대명사가 가리키는 대상 (예: Mina)") })),
  explanation: z.string(),
});
const oddSpec: Spec<z.infer<typeof Odd>> = {
  schema: Odd,
  objective: true,
  task: (ctx: BuildContext) =>
    `지문에서 대명사(she, her, he, him, they 등) 5개를 지문 순서대로 targets에 지정한다. ${TARGET_HELP} 4개는 같은 대상, 1개만 다른 대상을 가리키게 고른다. 다른 하나는 지문 순서로 ${ctx.targetSlot + 1}번째가 되게. referent에 각 대명사가 가리키는 대상을 쓴다(같은 대상은 똑같은 글자로).`,
  build(out, ctx) {
    const r = result();
    if (out.unsuitable_reason.trim()) {
      r.problems.push(`지문 부적합: ${out.unsuitable_reason}`);
      r.fatal = true;
      return r;
    }
    if (out.targets.length !== 5) r.problems.push(`밑줄이 5개가 아니라 ${out.targets.length}개`);
    const items: { sp: Span; ref: string }[] = [];
    out.targets.forEach((t, i) => {
      const res = resolveTarget(t, ctx, `밑줄 ${i + 1}`);
      if (typeof res === "string") return r.problems.push(res);
      items.push({ sp: toSpan(res, res.original, "", "u"), ref: t.referent.trim().toLowerCase() });
    });
    if (overlaps(items.map((x) => x.sp))) r.problems.push("밑줄끼리 겹침");
    const counts = new Map<string, number>();
    items.forEach((x) => counts.set(x.ref, (counts.get(x.ref) || 0) + 1));
    const vals = [...counts.values()].sort();
    if (!(counts.size === 2 && vals[0] === 1 && vals[1] === 4)) r.problems.push(`가리키는 대상이 4:1로 나뉘지 않음 (${[...counts].map(([k, v]) => `${k} ${v}개`).join(", ")})`);
    if (r.problems.length) return r;
    items.sort((a, b) => a.sp.sent - b.sp.sent || a.sp.start - b.sp.start);
    items.forEach((x, i) => (x.sp.label = NUM[i]));
    const odd = items.findIndex((x) => counts.get(x.ref) === 1);
    const spans = items.map((x) => x.sp);
    const passage = renderSpans(ctx.sentences, spans);
    if (restore(passage, sortSpans(spans)) !== ctx.passage) r.problems.push("원문 대조 실패");
    if (odd !== ctx.targetSlot) r.warnings.push(`정답 위치 ${NUM[odd]} (요청 ${NUM[ctx.targetSlot]})`);
    r.question = { instruction: "밑줄 친 부분이 가리키는 대상이 나머지 넷과 다른 것은?", passage, answer: NUM[odd], explanation: out.explanation };
    r.answerSlots = [odd];
    return r;
  },
};

export const CHOICE = {
  "어휘|하": defSpec,
  "내용 일치·불일치|하": singleSpec("글의 내용과 일치하는 것은?", "ko", "지문 내용으로 우리말 선지 5개를 만든다. correct는 지문과 일치하는 것, distractors는 지문 내용을 살짝 비튼 일치하지 않는 것."),
  "내용 일치·불일치|중": singleSpec(
    "According to the passage, which is NOT true?",
    "en",
    "중학생도 아는 쉬운 영어 단어로만 선지 5개를 만든다. correct는 지문과 일치하지 않는 것(정답), distractors는 지문과 일치하는 것 4개.",
  ),
  "내용 일치·불일치|상": allSpec,
  "주제·제목·요지|하": singleSpec("다음 글의 요지로 가장 적절한 것은?", "ko", "글의 요지를 우리말 한 문장으로 쓴 선지. 오답은 글이 반박하는 통념, 지문 일부만 말한 것, 반대 내용."),
  "주제·제목·요지|중": singleSpec("What is the topic of the passage?", "en", "글의 주제를 영어 명사구로 쓴 선지. 오답은 예시 일부만 다룬 것, 글이 반박하는 통념, 지나치게 넓거나 좁은 것."),
  "주제·제목·요지|상": singleSpec(
    "Which is the best title for the passage?",
    "en",
    "글의 제목 선지(영어). 정답은 비유적 표현을 쓴 제목(예: Don’t Wait for the Muse: ...). 오답은 지문 일부만 말하거나 반대 내용인 그럴듯한 제목.",
  ),
  "지칭 추론|하": refSpec("하"),
  "지칭 추론|중": oddSpec,
  "지칭 추론|상": refSpec("상"),
};
