import { test } from "node:test";
import assert from "node:assert/strict";
import { generateSet, DEFAULT_CONFIG, type EngineConfig } from "../src/engine.js";
import type { CallRequest, CallResult, LLM } from "../src/llm.js";
import { costOf } from "../src/llm.js";
import { PASSAGE_A } from "../src/data/examples.js";
import { SOLVER_SYSTEM } from "../src/prompt.js";
import { TYPE_NAMES, LEVELS } from "../src/types.js";
import { LILY } from "./lily42.js";

const usage = { input_tokens: 1000, output_tokens: 500, cache_creation_input_tokens: 0, cache_read_input_tokens: 4000 };

/** 가짜 AI: 출제는 견본 답을, 다시 풀기는 solve()가 정한 답을 돌려준다 */
class MockLLM implements LLM {
  calls: CallRequest<any>[] = [];
  constructor(
    private solve: (task: string) => number[] = () => [],
    private broken = new Set<string>(),
  ) {}
  async structured<T>(req: CallRequest<T>): Promise<CallResult<T>> {
    this.calls.push(req);
    const base = { usage, model: req.model, costUSD: costOf(req.model, usage) };
    if (req.system === SOLVER_SYSTEM) return { ...base, data: { answers: this.solve(req.task) } as T };
    const m = req.task.match(/\[만들 문항\] (.+?) · (상|중|하)/)!;
    const key = `${m[1]}|${m[2]}`;
    const out = structuredClone(LILY[key].out);
    // 처음 한 번은 망가진 답 (밑줄/선지 하나 빠짐)
    if (this.broken.has(key)) {
      this.broken.delete(key);
      if (out.targets) out.targets.pop();
      if (out.distractors) out.distractors.pop();
    }
    return { ...base, data: out as T };
  }
}

const noSolve: EngineConfig = { ...DEFAULT_CONFIG, solver: null, seed: 3, concurrency: 2 };

test("검사에 걸린 문항만 다시 만들고, 이전 문제점을 알려 준다", async () => {
  const llm = new MockLLM(undefined, new Set(["어법|중"]));
  const r = await generateSet(PASSAGE_A, [{ type: "어법", level: "중", count: 1 }, { type: "빈칸 추론", level: "중", count: 1 }], llm, noSolve);
  const g = r.items[0];
  assert.equal(g.status, "ok");
  assert.equal(g.attempts.length, 2);
  assert.match(g.attempts[0].problems[0], /5개가 아니라 4개/);
  const retryTask = llm.calls.filter((c) => c.task.includes("어법 · 중"))[1].task;
  assert.match(retryTask, /이전 시도에서 검사에 걸린 점[\s\S]*5개가 아니라 4개/);
  assert.equal(r.items[1].attempts.length, 1); // 빈칸은 한 번에 통과 → 다시 안 만듦
});

test("다시 풀기 결과가 다르면 최대 2번 다시 만들고, 그래도 다르면 '확인 필요'", async () => {
  const llm = new MockLLM(() => [1]); // 늘 ①을 고르는 풀이자
  const cfg = { ...noSolve, solver: { model: "claude-sonnet-5-5", effort: "low" as const } };
  const r = await generateSet(PASSAGE_A, [{ type: "주제·제목·요지", level: "중", count: 1 }], llm, { ...cfg, seed: 11 });
  const it = r.items[0];
  if (it.question!.answer === "①") assert.equal(it.status, "ok");
  else {
    assert.equal(it.status, "flagged");
    assert.equal(it.attempts.length, 3);
    assert.match(it.problems[0], /정답을 모른 채 풀었더니/);
  }
});

test("비용 합계 = 출제 + 다시 풀기, 모델별 단가 적용", async () => {
  const llm = new MockLLM(() => [0]);
  const cfg = { ...noSolve, solver: { model: "claude-sonnet-5-5", effort: "low" as const }, maxRetries: 0 };
  const r = await generateSet(PASSAGE_A, [{ type: "어법", level: "상", count: 1 }, { type: "어법", level: "하", count: 1 }], llm, cfg);
  const opus = costOf("claude-opus-5-5", usage);
  const haiku = costOf("claude-haiku-5-5", usage);
  const sonnet = costOf("claude-sonnet-5-5", usage);
  assert.ok(Math.abs(r.items[0].costUSD - (opus + sonnet)) < 1e-9);
  assert.ok(Math.abs(r.items[1].costUSD - (haiku + sonnet)) < 1e-9);
  assert.ok(Math.abs(r.costUSD - (opus + haiku + 2 * sonnet)) < 1e-9);
  assert.ok(opus > 30 * haiku);
});

test("짧은 지문: 낼 수 없는 유형은 AI를 부르지 않고 이유와 함께 실패", async () => {
  const llm = new MockLLM();
  const r = await generateSet("Cats sleep a lot. They nap in the sun. Dogs bark at night. Birds sing at dawn. Fish swim all day. Cows eat grass.", [{ type: "문장 삽입", level: "중", count: 1 }], llm, noSolve);
  assert.equal(r.items[0].status, "failed");
  assert.match(r.items[0].problems[0], /6문장이라 문장 삽입/);
  assert.equal(llm.calls.length, 0);
  assert.equal(r.costUSD, 0);
});

test("42칸 전체(지문 A, 지칭 제외) 한 번에 돌리면 모두 통과, 정답 번호가 고르게", async () => {
  const order = TYPE_NAMES.filter((t) => t !== "지칭 추론").flatMap((type) => LEVELS.map((level) => ({ type, level, count: 1 })));
  const r = await generateSet(PASSAGE_A, order, new MockLLM(), { ...noSolve, concurrency: 5 });
  assert.equal(r.items.length, 39);
  assert.deepEqual(r.items.filter((i) => i.status !== "ok").map((i) => `${i.type} ${i.level}: ${i.problems}`), []);
  const counts = [0, 0, 0, 0, 0];
  for (const it of r.items) {
    const a = it.question!.answer;
    if (/^[①-⑤]$/.test(a)) counts["①②③④⑤".indexOf(a)]++;
  }
  const total = counts.reduce((x, y) => x + y, 0);
  assert.ok(total >= 25);
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 5, `정답 분포 ${counts}`);
});
