import { z } from "zod";
import type { BuildContext, Level, Question, TypeName } from "./types.js";
import type { Effort, LLM, Usage } from "./llm.js";
import { ZERO, addUsage } from "./llm.js";
import { getSpec } from "./specs/index.js";
import { normalizePassage, splitSentences, seededRng, shuffle, NUM } from "./text.js";
import { SYSTEM, SOLVER_SYSTEM, passageBlock, taskBlock, solverTask } from "./prompt.js";

export interface OrderLine {
  type: TypeName;
  level: Level;
  count: number;
}

export interface ModelChoice {
  model: string;
  effort: Effort;
}

export interface EngineConfig {
  /** 난이도별 출제 모델 */
  models: Record<Level, ModelChoice>;
  /** 다시 풀기 검사 모델 (null이면 다시 풀기 안 함) */
  solver: ModelChoice | null;
  /** 검사에 걸렸을 때 자동으로 다시 만드는 횟수 */
  maxRetries: number;
  concurrency: number;
  seed?: number;
  source?: string;
}

export const DEFAULT_CONFIG: EngineConfig = {
  models: {
    상: { model: "claude-opus-5-5", effort: "high" },
    중: { model: "claude-sonnet-5-5", effort: "medium" },
    하: { model: "claude-haiku-5-5", effort: "medium" },
  },
  solver: { model: "claude-sonnet-5-5", effort: "low" },
  maxRetries: 2,
  concurrency: 3,
};

export interface Attempt {
  model: string;
  usage: Usage;
  costUSD: number;
  problems: string[];
  warnings: string[];
  solve?: { model: string; usage: Usage; costUSD: number; got: number[]; expected: number[] };
}

export interface ItemResult {
  index: number;
  type: TypeName;
  level: Level;
  /** ok: 검사 통과 / flagged: 자동 재시도 후에도 걸림 → 선생님 확인 / failed: 문항을 못 만듦 */
  status: "ok" | "flagged" | "failed";
  question: Question | null;
  attempts: Attempt[];
  problems: string[];
  warnings: string[];
  costUSD: number;
  usage: Usage;
}

export interface SetResult {
  passage: string;
  sentences: string[];
  items: ItemResult[];
  costUSD: number;
  usage: Usage;
  seconds: number;
}

const SolveOut = z.object({ answers: z.array(z.number()).describe("정답 선지 번호 1~5") });

export type Progress = (msg: string, item?: ItemResult) => void;

export async function generateSet(rawPassage: string, order: OrderLine[], llm: LLM, config: EngineConfig = DEFAULT_CONFIG, onProgress: Progress = () => {}): Promise<SetResult> {
  const t0 = Date.now();
  const passage = normalizePassage(rawPassage);
  const sentences = splitSentences(passage);
  if (sentences.length < 3) throw new Error(`지문이 너무 짧아요 (${sentences.length}문장). 3문장 이상 넣어 주세요.`);
  const rng = seededRng(config.seed ?? Date.now());

  const jobs: { type: TypeName; level: Level }[] = [];
  for (const o of order) for (let i = 0; i < o.count; i++) jobs.push({ type: o.type, level: o.level });

  // 정답 번호 고르게: 객관식 문항마다 목표 위치를 ①~⑤ 돌아가며 섞어서 배정
  const objIdx = jobs.map((j, i) => (getSpec(j.type, j.level).objective ? i : -1)).filter((i) => i >= 0);
  const slots: number[] = [];
  while (slots.length < objIdx.length) slots.push(...shuffle([0, 1, 2, 3, 4], rng));
  const targetOf = new Map(objIdx.map((ji, k) => [ji, slots[k]]));

  const results: ItemResult[] = new Array(jobs.length);
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const i = next++;
      const j = jobs[i];
      onProgress(`${i + 1}/${jobs.length} ${j.type} ${j.level} 만드는 중`);
      results[i] = await makeItem(i, j.type, j.level, { passage, sentences, targetSlot: targetOf.get(i) ?? Math.floor(rng() * 5), rng }, llm, config);
      onProgress(`${i + 1}/${jobs.length} ${j.type} ${j.level} → ${results[i].status}`, results[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, config.concurrency) }, worker));

  return {
    passage,
    sentences,
    items: results,
    costUSD: results.reduce((a, r) => a + r.costUSD, 0),
    usage: results.reduce((a, r) => addUsage(a, r.usage), ZERO),
    seconds: (Date.now() - t0) / 1000,
  };
}

export async function makeItem(index: number, type: TypeName, level: Level, ctx: BuildContext, llm: LLM, config: EngineConfig): Promise<ItemResult> {
  const spec = getSpec(type, level);
  const mc = config.models[level];
  const item: ItemResult = { index, type, level, status: "failed", question: null, attempts: [], problems: [], warnings: [], costUSD: 0, usage: ZERO };
  const pblock = passageBlock(ctx, config.source);
  let feedback: string[] = [];
  const why = spec.feasible?.(ctx);
  if (why) {
    item.problems = [why];
    return item; // AI를 부르지 않음 (비용 0)
  }

  for (let a = 0; a <= config.maxRetries; a++) {
    let attempt: Attempt;
    let built: ReturnType<typeof spec.build> | null = null;
    try {
      const res = await llm.structured({ model: mc.model, effort: mc.effort, system: SYSTEM, passageBlock: pblock, task: taskBlock(type, level, spec.task(ctx), feedback), schema: spec.schema });
      attempt = { model: res.model, usage: res.usage, costUSD: res.costUSD, problems: [], warnings: [] };
      if (!res.data) attempt.problems.push(res.error ?? "응답 없음");
      else {
        built = spec.build(res.data, ctx);
        attempt.problems.push(...built.problems);
        attempt.warnings.push(...built.warnings);
      }
    } catch (e: any) {
      attempt = { model: mc.model, usage: ZERO, costUSD: 0, problems: [`API 오류: ${e?.status ?? ""} ${e?.message ?? e}`], warnings: [] };
    }

    // 다시 풀기 검사 (객관식, 코드 검사를 통과했을 때만)
    if (built?.question && !attempt.problems.length && spec.objective && config.solver && built.answerSlots) {
      try {
        const s = await llm.structured({ model: config.solver.model, effort: config.solver.effort, system: SOLVER_SYSTEM, passageBlock: "[문제]", task: solverTask(built.question), schema: SolveOut });
        const got = (s.data?.answers ?? []).map((n) => n - 1).sort();
        const expected = built.answerSlots.slice().sort();
        attempt.solve = { model: s.model, usage: s.usage, costUSD: s.costUSD, got, expected };
        if (!s.data) attempt.problems.push(`다시 풀기 실패: ${s.error}`);
        else if (got.join() !== expected.join())
          attempt.problems.push(`다른 AI가 정답을 모른 채 풀었더니 ${got.map((g) => NUM[g] ?? g + 1).join(", ") || "답 없음"} (출제 정답 ${expected.map((g) => NUM[g]).join(", ")}) — 정답이 하나로 안 정해지거나 오답이 정답처럼 보임`);
      } catch (e: any) {
        attempt.warnings.push(`다시 풀기 검사를 못 함: ${e?.message ?? e}`);
      }
    }

    item.attempts.push(attempt);
    item.costUSD += attempt.costUSD + (attempt.solve?.costUSD ?? 0);
    item.usage = addUsage(addUsage(item.usage, attempt.usage), attempt.solve?.usage ?? ZERO);
    if (built?.question) item.question = built.question;
    item.problems = attempt.problems;
    item.warnings = attempt.warnings;

    if (built?.question && !attempt.problems.length) {
      item.status = "ok";
      return item;
    }
    if (built?.fatal) break;
    feedback = attempt.problems;
  }
  item.status = item.question ? "flagged" : "failed";
  return item;
}
