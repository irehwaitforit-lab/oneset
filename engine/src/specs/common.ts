import { z } from "zod";
import type { BuildContext, BuildResult } from "../types.js";
import { locate, type Span } from "../text.js";

export const Target = z.object({
  sentence: z.number().describe("문장 번호 ([n]의 n)"),
  original: z.string().describe("그 문장에 있는 글자를 대소문자·구두점까지 그대로 복사"),
  occurrence: z.number().describe("같은 구절이 그 문장에 여러 번 나오면 몇 번째인지. 보통 1"),
});
export type TargetT = z.infer<typeof Target>;

export const TARGET_HELP =
  "위치는 sentence(문장 번호) + original(그 문장에 있는 글자 그대로) + occurrence(그 문장에서 몇 번째로 나오는지, 보통 1)로 지정한다.";

export type Resolved = { sent: number; start: number; end: number; original: string };

export function resolveTarget(t: TargetT, ctx: BuildContext, what = "위치"): Resolved | string {
  if (!Number.isInteger(t.sentence) || t.sentence < 1 || t.sentence > ctx.sentences.length)
    return `${what}: 문장 번호 ${t.sentence}이(가) 없음 (1~${ctx.sentences.length})`;
  const s = ctx.sentences[t.sentence - 1];
  const r = locate(s, t.original, t.occurrence);
  if ("error" in r) return `${what}: ${t.sentence}번 문장 — ${r.error}`;
  return { sent: t.sentence - 1, start: r.start, end: r.end, original: s.slice(r.start, r.end) };
}

export function result(): BuildResult & { problems: string[]; warnings: string[] } {
  return { question: null, problems: [], warnings: [] };
}

export function toSpan(r: Resolved, shown: string, label: string, kind: Span["kind"]): Span {
  return { ...r, shown, label, kind };
}

export const sameText = (a: string, b: string) => a.trim().toLowerCase().replace(/\s+/g, " ") === b.trim().toLowerCase().replace(/\s+/g, " ");

export function distinct(list: string[]): boolean {
  const s = new Set(list.map((x) => x.trim().toLowerCase().replace(/\s+/g, " ")));
  return s.size === list.length;
}

export const stripNum = (s: string) => s.replace(/^\s*(?:[①-⑤]|\(?[1-5][.)])\s*/, "").trim();
