import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export interface Usage {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
}

export interface CallRequest<T> {
  model: string;
  effort: Effort;
  /** 매번 똑같은 규칙서 (캐시) */
  system: string;
  /** 같은 지문으로 여러 문항 만들 때 재사용 (캐시) */
  passageBlock: string;
  /** 문항마다 달라지는 부분 */
  task: string;
  schema: z.ZodType<T>;
}

export interface CallResult<T> {
  /** 형식이 맞으면 data, 아니면 error */
  data: T | null;
  error?: string;
  usage: Usage;
  model: string;
  costUSD: number;
}

export interface LLM {
  structured<T>(req: CallRequest<T>): Promise<CallResult<T>>;
}

// 달러 / 100만 토큰 (2026-11 Anthropic 공시가). 캐시 쓰기는 5분 캐시 = 입력가 × 1.25.
// 가격이 바뀌면 여기만 고치면 돼요.
export const PRICES: Record<string, { in: number; out: number; cacheRead: number }> = {
  "claude-opus-5-5": { in: 4, out: 20, cacheRead: 0.2 },
  "claude-sonnet-5-5": { in: 2, out: 10, cacheRead: 0.1 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5, cacheRead: 0.01 },
  "claude-opus-4-8": { in: 5, out: 25, cacheRead: 0.5 },
  "claude-sonnet-5": { in: 2, out: 10, cacheRead: 0.2 },
};

export function costOf(model: string, u: Usage): number {
  const p = PRICES[model] ?? PRICES[Object.keys(PRICES).find((k) => model.startsWith(k)) ?? ""];
  if (!p) return NaN;
  return (
    (u.input_tokens * p.in + u.cache_creation_input_tokens * p.in * 1.25 + u.cache_read_input_tokens * p.cacheRead + u.output_tokens * p.out) / 1e6
  );
}

export const ZERO: Usage = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
export function addUsage(a: Usage, b: Usage): Usage {
  return {
    input_tokens: a.input_tokens + b.input_tokens,
    output_tokens: a.output_tokens + b.output_tokens,
    cache_creation_input_tokens: a.cache_creation_input_tokens + b.cache_creation_input_tokens,
    cache_read_input_tokens: a.cache_read_input_tokens + b.cache_read_input_tokens,
  };
}

// Opus 5.5 / Sonnet 5.5는 안전 분류기가 드물게 거절할 수 있어서, 서버 쪽 대체 모델(fallbacks: "default")을 켜 둔다.
const SERVER_FALLBACK = new Set(["claude-opus-5-5", "claude-sonnet-5-5"]);

export class AnthropicLLM implements LLM {
  private client: Anthropic;
  constructor(client?: Anthropic) {
    // API 키는 ANTHROPIC_API_KEY 환경변수에서 읽는다 (코드·저장소에 넣지 않음)
    this.client = client ?? new Anthropic();
  }

  async structured<T>(req: CallRequest<T>): Promise<CallResult<T>> {
    const fb = SERVER_FALLBACK.has(req.model);
    const res = await this.client.beta.messages.create({
      model: req.model,
      max_tokens: 16000,
      ...(fb ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      output_config: { effort: req.effort, format: betaZodOutputFormat(req.schema as any) },
      system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: req.passageBlock, cache_control: { type: "ephemeral" } },
            { type: "text", text: req.task },
          ],
        },
      ],
    });
    const u = res.usage;
    const usage: Usage = {
      input_tokens: u.input_tokens ?? 0,
      output_tokens: u.output_tokens ?? 0,
      cache_creation_input_tokens: u.cache_creation_input_tokens ?? 0,
      cache_read_input_tokens: u.cache_read_input_tokens ?? 0,
    };
    const base = { usage, model: res.model, costUSD: costOf(res.model, usage) };
    if (res.stop_reason === "refusal") return { ...base, data: null, error: `AI가 거절함 (${res.stop_details?.category ?? "이유 없음"})` };
    if (res.stop_reason === "max_tokens") return { ...base, data: null, error: "응답이 너무 길어 잘림" };
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return { ...base, data: null, error: "JSON 형식 오류" };
    }
    const parsed = req.schema.safeParse(json);
    if (!parsed.success) return { ...base, data: null, error: "출력 형식이 약속과 다름: " + parsed.error.issues.map((i) => i.path.join(".")).join(", ") };
    return { ...base, data: parsed.data };
  }
}
