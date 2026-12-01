// 지문 다루는 도구 (AI 없이 코드로)

export const NUM = ["①", "②", "③", "④", "⑤"];
export const CIRCLED_LOWER = ["ⓐ", "ⓑ", "ⓒ", "ⓓ", "ⓔ", "ⓕ", "ⓖ"];
export const UPPER = ["A", "B", "C", "D", "E", "F"];
export const LOWER = ["a", "b", "c", "d", "e"];

export function normalizePassage(p: string): string {
  return p.replace(/\s+/g, " ").trim();
}

const ABBR = /(?:^|[\s(“"])(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e|U\.S|U\.K|No|Fig|approx|Inc|Ltd|Co|a\.m|p\.m)\.$/i;

/** 문장 나누기. 나눈 문장을 공백 하나로 이으면 원문과 똑같아야 한다. */
export function splitSentences(passage: string): string[] {
  const text = normalizePassage(passage);
  const out: string[] = [];
  const re = /[.!?]+["'”’)\]]*(?=\s+["'“‘(\[]?[A-Z0-9])/g;
  let start = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const end = m.index + m[0].length;
    if (ABBR.test(text.slice(start, m.index + 1))) continue;
    out.push(text.slice(start, end).trim());
    start = end;
  }
  const rest = text.slice(start).trim();
  if (rest) out.push(rest);
  if (out.join(" ") !== text) throw new Error("문장 나누기 결과가 원문과 달라요 (프로그램 오류)");
  return out;
}

export function numbered(sentences: string[]): string {
  return sentences.map((s, i) => `[${i + 1}] ${s}`).join("\n");
}

const isWordChar = (c: string | undefined) => !!c && /[A-Za-z0-9]/.test(c);
// 따옴표 모양만 다른 경우를 같은 글자로 본다 (글자 수는 그대로라 위치가 어긋나지 않음)
const loose = (s: string) => s.replace(/[’‘`]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-");

export type Located = { start: number; end: number } | { error: string };

/** 문장 안에서 구절 찾기 (단어 경계 지킴). occurrence는 1부터. */
export function locate(sentence: string, needle: string, occurrence = 1): Located {
  if (!needle || !needle.trim()) return { error: "빈 구절" };
  const hay = loose(sentence);
  const n = loose(needle);
  const hits: number[] = [];
  let from = 0;
  let idx: number;
  while ((idx = hay.indexOf(n, from)) !== -1) {
    const okL = !isWordChar(n[0]) || !isWordChar(hay[idx - 1]);
    const okR = !isWordChar(n[n.length - 1]) || !isWordChar(hay[idx + n.length]);
    if (okL && okR) hits.push(idx);
    from = idx + 1;
  }
  if (!hits.length) return { error: `"${needle}"이(가) 원문 문장에 그대로 없음` };
  const k = Number.isInteger(occurrence) && occurrence >= 1 ? occurrence : 1;
  if (k > hits.length) return { error: `"${needle}"은(는) 그 문장에 ${hits.length}번만 나옴 (occurrence=${occurrence})` };
  return { start: hits[k - 1], end: hits[k - 1] + n.length };
}

export function wordCount(s: string): number {
  return s
    .trim()
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

/** 소문자 + 구두점 뺀 단어 목록 */
export function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[’']/g, "'")
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, ""))
    .filter(Boolean);
}

const SUFFIX = ["", "s", "es", "d", "ed", "ing", "ly"];
const sameWord = (a: string, b: string) => SUFFIX.some((x) => a + x === b || b + x === a);

/** 지문에 그 단어(구)가 단어 단위로 있는지 (대소문자 무시, routine/routines처럼 어미만 다른 것도 같다고 봄) */
export function inPassage(passage: string, phrase: string): boolean {
  const p = tokens(passage);
  const t = tokens(phrase);
  if (!t.length) return false;
  for (let i = 0; i + t.length <= p.length; i++) if (t.every((w, j) => sameWord(w, p[i + j]))) return true;
  return false;
}

export const hasHangul = (s: string) => /[가-힣]/.test(s);

export function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 정답을 slot 자리에 두고 나머지를 섞는다. 정답 위치를 돌려준다. */
export function placeAnswer<T>(correct: T, distractors: T[], slot: number, rng: () => number): { options: T[]; slot: number } {
  const d = shuffle(distractors, rng);
  const s = Math.max(0, Math.min(d.length, slot));
  d.splice(s, 0, correct);
  return { options: d, slot: s };
}

export function seededRng(seed: number): () => number {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

/** 밑줄·빈칸 표시 하나 */
export interface Span {
  sent: number; // 0부터
  start: number;
  end: number;
  original: string; // 원문 그대로 (sentence.slice(start,end))
  shown: string; // 문제지에 보이는 글
  label: string; // ①, ⓐ, (A) ... 밑줄 번호 없으면 ""
  kind: "u" | "blank" | "plain";
}

export function overlaps(spans: Span[]): boolean {
  const s = spans.slice().sort((a, b) => a.sent - b.sent || a.start - b.start);
  for (let i = 1; i < s.length; i++) if (s[i].sent === s[i - 1].sent && s[i].start < s[i - 1].end) return true;
  return false;
}

export function sortSpans(spans: Span[]): Span[] {
  return spans.slice().sort((a, b) => a.sent - b.sent || a.start - b.start);
}

function mark(sp: Span): string {
  if (sp.kind === "u") return `[[${sp.label}|${sp.shown}]]`;
  if (sp.kind === "blank") return sp.label ? `___(${sp.label})___` : "________";
  return sp.shown;
}

/** 원문 문장들에 표시를 넣어 문제용 지문을 만든다. from~to 는 문장 범위(0부터, 포함). */
export function renderSpans(sentences: string[], spans: Span[], from = 0, to = sentences.length - 1): string {
  const out: string[] = [];
  for (let i = from; i <= to; i++) {
    let s = sentences[i];
    const mine = spans.filter((x) => x.sent === i).sort((a, b) => b.start - a.start);
    for (const sp of mine) s = s.slice(0, sp.start) + mark(sp) + s.slice(sp.end);
    out.push(s);
  }
  return out.join(" ");
}

/**
 * 문제용 지문에서 밑줄·빈칸을 원문 글자로 되돌린다.
 * 결과가 원문과 같으면 '표시한 곳 말고는 한 글자도 안 바뀌었다'는 뜻.
 */
export function restore(rendered: string, spansInOrder: Span[]): string {
  let i = 0;
  return rendered.replace(/\[\[[^|\]]*\|[^\]]*\]\]|___\([A-Z]\)___|_{8}/g, () => {
    const sp = spansInOrder[i++];
    return sp ? sp.original : "\u0000";
  });
}

/** [[①|x]] → ① <x>  (AI 풀이용·미리보기용 평문) */
export function plainMarks(s: string): string {
  return s.replace(/\[\[([^|\]]*)\|([^\]]*)\]\]/g, (_a, l: string, t: string) => (l ? l + " " : "") + "<" + t + ">");
}
