// 사용법:
//   npm run gen -- --passage samples/passage-a.txt --order "어법:중:1,순서:중:1,빈칸:중:1"
//   npm run gen -- --preset all42          (14유형 × 상중하 한 문항씩 = 42문항, 비용 측정용)
//   npm run gen -- --preset stage1 --models opus,opus,opus   (상,중,하 모두 Opus로 비교)
//   npm run gen -- --dry-run               (API 안 부르고 프롬프트만 확인)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { parseArgs } from "node:util";
import { AnthropicLLM, type Effort } from "./llm.js";
import { DEFAULT_CONFIG, generateSet, type EngineConfig, type OrderLine } from "./engine.js";
import { LEVELS, TYPE_NAMES, type Level, type TypeName } from "./types.js";
import { markdownReport } from "./report.js";
import { SYSTEM, passageBlock, taskBlock } from "./prompt.js";
import { getSpec } from "./specs/index.js";
import { normalizePassage, splitSentences, seededRng } from "./text.js";

const ALIAS: Record<string, TypeName> = {
  어법: "어법", 어휘: "어휘", 일치: "내용 일치·불일치", 불일치: "내용 일치·불일치", 순서: "순서 배열", 삽입: "문장 삽입", 빈칸: "빈칸 추론",
  주제: "주제·제목·요지", 제목: "주제·제목·요지", 요지: "주제·제목·요지", 요약: "요약문 완성", 무관: "무관한 문장", 지칭: "지칭 추론",
  조건영작: "조건 영작", 배열영작: "배열 영작", 고쳐쓰기: "어법 고쳐 쓰기", 요약쓰기: "요약문 빈칸 쓰기",
};
const MODEL_ALIAS: Record<string, string> = { opus: "claude-opus-5-5", sonnet: "claude-sonnet-5-5", haiku: "claude-haiku-5-5", fable: "claude-fable-5-2" };

function parseOrder(s: string): OrderLine[] {
  return s.split(",").map((part) => {
    const [t, l, c] = part.split(":").map((x) => x.trim());
    const type = (TYPE_NAMES as readonly string[]).includes(t) ? (t as TypeName) : ALIAS[t.replace(/\s/g, "")];
    if (!type) throw new Error(`모르는 유형: ${t}`);
    if (!(LEVELS as readonly string[]).includes(l)) throw new Error(`난이도는 상/중/하: ${l}`);
    return { type, level: l as Level, count: Number(c ?? 1) };
  });
}

const PRESETS: Record<string, OrderLine[]> = {
  // 설계안 1단계: 어법·순서 배열·빈칸 추론
  stage1: parseOrder("어법:중:1,순서:중:1,빈칸:중:1"),
  // 비용 측정용: 42칸 한 문항씩
  all42: TYPE_NAMES.flatMap((type) => LEVELS.map((level) => ({ type, level, count: 1 }))),
  // 객관식 10유형 중 난이도
  mid10: TYPE_NAMES.slice(0, 10).map((type) => ({ type, level: "중" as Level, count: 1 })),
};

const { values: a } = parseArgs({
  options: {
    passage: { type: "string", default: "samples/passage-a.txt" },
    source: { type: "string" },
    order: { type: "string" },
    preset: { type: "string" },
    models: { type: "string", description: "상,중,하 순서. 예: opus,sonnet,haiku" },
    effort: { type: "string", description: "상,중,하 순서. 예: high,medium,medium" },
    solver: { type: "string", default: "sonnet" },
    "no-solve": { type: "boolean", default: false },
    retries: { type: "string", default: "2" },
    concurrency: { type: "string", default: "3" },
    seed: { type: "string" },
    krw: { type: "string", default: "1450" },
    out: { type: "string", default: "out" },
    "dry-run": { type: "boolean", default: false },
  },
});

const order = a.order ? parseOrder(a.order) : PRESETS[a.preset ?? "stage1"];
if (!order) throw new Error(`모르는 preset: ${a.preset} (stage1, all42, mid10)`);
const config: EngineConfig = structuredClone(DEFAULT_CONFIG);
if (a.models) a.models.split(",").forEach((m, i) => (config.models[(["상", "중", "하"] as Level[])[i]].model = MODEL_ALIAS[m] ?? m));
if (a.effort) a.effort.split(",").forEach((e, i) => (config.models[(["상", "중", "하"] as Level[])[i]].effort = e as Effort));
config.solver = a["no-solve"] ? null : { model: MODEL_ALIAS[a.solver!] ?? a.solver!, effort: "low" };
config.maxRetries = Number(a.retries);
config.concurrency = Number(a.concurrency);
config.seed = a.seed ? Number(a.seed) : undefined;
config.source = a.source;
const passage = readFileSync(a.passage!, "utf8");

if (a["dry-run"]) {
  const sentences = splitSentences(passage);
  const ctx = { passage: normalizePassage(passage), sentences, targetSlot: 1, rng: seededRng(1) };
  const o = order[0];
  console.log("=== 규칙서(캐시) 글자 수:", SYSTEM.length, "\n");
  console.log(passageBlock(ctx, a.source), "\n");
  console.log(taskBlock(o.type, o.level, getSpec(o.type, o.level).task(ctx), []));
  console.log("\n주문:", order.map((x) => `${x.type} ${x.level}×${x.count}`).join(", "));
  console.log("모델:", JSON.stringify(config.models), "다시 풀기:", config.solver?.model ?? "안 함");
  process.exit(0);
}

if (!process.env.ANTHROPIC_API_KEY) console.error("※ ANTHROPIC_API_KEY가 없어요. 키가 없으면 호출이 실패해요.");
const rate = Number(a.krw);
const res = await generateSet(passage, order, new AnthropicLLM(), config, (m) => console.error(m));
mkdirSync(a.out!, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const md = markdownReport(res, rate);
writeFileSync(`${a.out}/${stamp}.md`, md);
writeFileSync(`${a.out}/${stamp}.json`, JSON.stringify({ config, order, ...res }, null, 2));
console.log(md.split("## 문항")[0]);
console.log(`\n저장: ${a.out}/${stamp}.md, ${a.out}/${stamp}.json`);
