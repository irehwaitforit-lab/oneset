import type { SetResult, ItemResult } from "./engine.js";
import { questionText } from "./prompt.js";

const usd = (n: number) => (Number.isNaN(n) ? "?" : "$" + n.toFixed(4));
const krw = (n: number, rate: number) => (Number.isNaN(n) ? "?" : Math.round(n * rate).toLocaleString("ko-KR") + "원");
const STATUS = { ok: "✅ 통과", flagged: "⚠️ 확인 필요", failed: "❌ 실패" };

export function costTable(r: SetResult, rate: number): string {
  const rows = r.items.map((it) => {
    const gen = it.attempts.reduce((a, x) => a + x.costUSD, 0);
    const solve = it.attempts.reduce((a, x) => a + (x.solve?.costUSD ?? 0), 0);
    const models = [...new Set(it.attempts.map((a) => a.model.replace("claude-", "")))].join(", ");
    return `| ${it.index + 1} | ${it.type} | ${it.level} | ${STATUS[it.status]} | ${it.attempts.length} | ${models} | ${usd(gen)} | ${usd(solve)} | ${usd(it.costUSD)} | ${krw(it.costUSD, rate)} |`;
  });
  // 유형×난이도별 평균 (문항당 비용)
  const groups = new Map<string, ItemResult[]>();
  r.items.forEach((it) => groups.set(`${it.type}|${it.level}`, [...(groups.get(`${it.type}|${it.level}`) ?? []), it]));
  const avg = [...groups].map(([k, xs]) => {
    const [t, l] = k.split("|");
    const c = xs.reduce((a, x) => a + x.costUSD, 0) / xs.length;
    const tries = xs.reduce((a, x) => a + x.attempts.length, 0) / xs.length;
    return `| ${t} | ${l} | ${xs.length} | ${tries.toFixed(1)} | ${usd(c)} | ${krw(c, rate)} |`;
  });
  const u = r.usage;
  const ok = r.items.filter((i) => i.status === "ok").length;
  return [
    `## 비용`,
    ``,
    `- 총 ${r.items.length}문항 · 통과 ${ok} · 확인 필요 ${r.items.filter((i) => i.status === "flagged").length} · 실패 ${r.items.filter((i) => i.status === "failed").length} · ${r.seconds.toFixed(0)}초`,
    `- **총 비용 ${usd(r.costUSD)} (${krw(r.costUSD, rate)})**, 문항당 평균 ${usd(r.costUSD / Math.max(1, r.items.length))} (${krw(r.costUSD / Math.max(1, r.items.length), rate)})`,
    `- 토큰: 입력 ${u.input_tokens.toLocaleString()} · 캐시 쓰기 ${u.cache_creation_input_tokens.toLocaleString()} · 캐시 읽기 ${u.cache_read_input_tokens.toLocaleString()} · 출력 ${u.output_tokens.toLocaleString()}`,
    `- 환율 1달러 = ${rate.toLocaleString()}원으로 계산 (가정)`,
    ``,
    `### 유형·난이도별 문항당 비용`,
    ``,
    `| 유형 | 난이도 | 문항 수 | 평균 시도 | 문항당 | 원 |`,
    `|---|---|---|---|---|---|`,
    ...avg,
    ``,
    `### 문항별`,
    ``,
    `| # | 유형 | 난이도 | 결과 | 시도 | 모델 | 출제 | 다시 풀기 | 합계 | 원 |`,
    `|---|---|---|---|---|---|---|---|---|---|`,
    ...rows,
  ].join("\n");
}

export function markdownReport(r: SetResult, rate: number, title = "원셋 출제 엔진 결과"): string {
  const qs = r.items.map((it) => {
    const head = `### ${it.index + 1}. ${it.type} · ${it.level} — ${STATUS[it.status]}`;
    if (!it.question) return `${head}\n\n문항을 만들지 못했어요.\n\n${it.problems.map((p) => "- " + p).join("\n")}`;
    const checks = it.attempts
      .map((a, k) => `- 시도 ${k + 1} (${a.model.replace("claude-", "")}): ${a.problems.length ? a.problems.join(" / ") : "검사 통과"}${a.warnings.length ? ` · 참고: ${a.warnings.join(" / ")}` : ""}`)
      .join("\n");
    return `${head}\n\n\`\`\`text\n${questionText(it.question, true)}\n\`\`\`\n\n${checks}`;
  });
  return [`# ${title}`, ``, costTable(r, rate), ``, `## 문항`, ``, ...qs, ``].join("\n");
}
