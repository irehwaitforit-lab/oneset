import { test } from "node:test";
import assert from "node:assert/strict";
import { getSpec, missingCells } from "../src/specs/index.js";
import { PASSAGE_A, PASSAGE_B } from "../src/data/examples.js";
import { normalizePassage, splitSentences, seededRng, plainMarks } from "../src/text.js";
import { LEVELS, TYPE_NAMES, type Level, type TypeName } from "../src/types.js";
import { LILY } from "./lily42.js";

const ctxOf = (which: "A" | "B", slot: number) => {
  const p = normalizePassage(which === "A" ? PASSAGE_A : PASSAGE_B);
  return { passage: p, sentences: splitSentences(p), targetSlot: slot, rng: seededRng(7) };
};

test("42칸이 모두 있다", () => assert.deepEqual(missingCells(), []));

test("문장 나누기: Ms. 같은 약어에서 안 나눔", () => {
  assert.equal(splitSentences(PASSAGE_A).length, 11);
  assert.equal(splitSentences(PASSAGE_B).length, 8);
});

for (const type of TYPE_NAMES)
  for (const level of LEVELS) {
    const key = `${type}|${level}`;
    test(`견본 재현: ${key}`, () => {
      const c = LILY[key];
      const r = getSpec(type as TypeName, level as Level).build(c.out, ctxOf(c.passage, c.slot));
      assert.deepEqual(r.problems, [], r.problems.join("\n"));
      assert.ok(r.question);
      if (c.answer) assert.equal(r.question!.answer, c.answer);
      if (r.question!.options) assert.equal(r.question!.options.length, 5);
    });
  }

test("어법 하: 견본 1번과 같은 밑줄 지문", () => {
  const c = LILY["어법|하"];
  const r = getSpec("어법", "하").build(c.out, ctxOf("A", 3));
  assert.match(plainMarks(r.question!.passage!), /Many people ① <believe> that creativity ② <is> a rare gift/);
  assert.match(r.question!.passage!, /these small habits \[\[④\|produces\]\] a large body/);
});

test("검사: 원문에 없는 구절을 밑줄로 지정하면 탈락", () => {
  const out = structuredClone(LILY["어법|하"].out);
  out.targets[0].original = "beleive"; // 철자 틀림 = 지문을 바꾼 것
  const r = getSpec("어법", "하").build(out, ctxOf("A", 3));
  assert.ok(r.problems.some((p) => p.includes("원문 문장에 그대로 없음")));
});

test("검사: 밑줄 개수가 다르면 탈락", () => {
  const out = structuredClone(LILY["어법|하"].out);
  out.targets.pop();
  assert.ok(getSpec("어법", "하").build(out, ctxOf("A", 3)).problems.some((p) => p.includes("5개가 아니라 4개")));
});

test("검사: 틀린 곳이 2개면 탈락 (정답 1개 규칙)", () => {
  const out = structuredClone(LILY["어법|하"].out);
  out.targets[0].shown = "believes";
  out.targets[0].is_error = true;
  assert.ok(getSpec("어법", "하").build(out, ctxOf("A", 3)).problems.some((p) => p.includes("바꾼 밑줄 개수 2개")));
});

test("검사: 오답 선지가 4개가 아니면 탈락", () => {
  const out = structuredClone(LILY["주제·제목·요지|중"].out);
  out.distractors.push("one more");
  assert.ok(getSpec("주제·제목·요지", "중").build(out, ctxOf("A", 0)).problems.length);
});

test("검사: 정답과 같은 오답 선지면 탈락", () => {
  const out = structuredClone(LILY["빈칸 추론|하"].out);
  out.distractors[0] = ["Quantity"];
  assert.ok(getSpec("빈칸 추론", "하").build(out, ctxOf("A", 1)).problems.some((p) => p.includes("같음")));
});

test("검사: 요약문 완성 하 — 정답이 지문에 없으면 탈락, 중 — 지문에 있으면 탈락", () => {
  const a = structuredClone(LILY["요약문 완성|하"].out);
  a.correct = ["innate", "daily"];
  assert.ok(getSpec("요약문 완성", "하").build(a, ctxOf("A", 0)).problems.some((p) => p.includes("지문에 그대로 없음")));
  const b = structuredClone(LILY["요약문 완성|중"].out);
  b.correct = ["rare", "persistent"];
  assert.ok(getSpec("요약문 완성", "중").build(b, ctxOf("A", 0)).problems.some((p) => p.includes("지문에 그대로 있음")));
});

test("검사: 배열 영작 — 보기로 모범답이 안 만들어지면 탈락", () => {
  const out = structuredClone(LILY["배열 영작|하"].out);
  out.words[3] = "produce";
  assert.ok(getSpec("배열 영작", "하").build(out, ctxOf("A", 0)).problems.some((p) => p.includes("모범답이 만들어지지 않음")));
});

test("검사: 조건 영작 — 단어 수 조건 위반이면 탈락", () => {
  const out = structuredClone(LILY["조건 영작|중"].out);
  out.model_answer = "She writes every single morning whether she feels inspired or not.";
  assert.ok(getSpec("조건 영작", "중").build(out, ctxOf("A", 0)).problems.some((p) => p.includes("11단어")));
});

test("검사: 지칭 추론 — 지문에 인물이 하나면 다시 만들지 않고 멈춤", () => {
  const out = { ...LILY["지칭 추론|중"].out, unsuitable_reason: "인물이 한 명뿐" };
  const r = getSpec("지칭 추론", "중").build(out, ctxOf("A", 0));
  assert.equal(r.fatal, true);
});

test("순서 배열: 정답이 (A)-(B)-(C)가 아니고, 단락을 원래 순서로 이으면 원문", () => {
  for (let seed = 1; seed < 30; seed++) {
    const c = { ...ctxOf("A", seed % 5), rng: seededRng(seed) };
    const r = getSpec("순서 배열", "하").build(LILY["순서 배열|하"].out, c);
    assert.deepEqual(r.problems, []);
    const q = r.question!;
    const correct = q.options![r.answerSlots![0]];
    assert.notEqual(correct, "(A)-(B)-(C)");
    const map = Object.fromEntries(q.parts!);
    assert.equal([q.given, ...correct.split("-").map((l) => map[l])].join(" "), c.passage);
    assert.deepEqual([...q.options!].sort(), q.options); // 선지는 사전순
  }
});

test("문장 삽입·무관한 문장: 정답 위치가 요청한 자리로 감", () => {
  for (let slot = 0; slot < 5; slot++) {
    const r1 = getSpec("문장 삽입", "중").build({ remove: [6], explanation: "" }, ctxOf("A", slot));
    assert.equal(r1.answerSlots![0], slot);
    const r2 = getSpec("무관한 문장", "하").build(LILY["무관한 문장|하"].out, ctxOf("A", slot));
    assert.equal(r2.answerSlots![0], slot);
  }
});
