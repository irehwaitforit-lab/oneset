// 지문 구조를 바꾸는 유형: 순서 배열, 문장 삽입, 무관한 문장
// AI는 '몇 번 문장에서 나눌지/뺄지/어디에 끼울지'만 정하고, 자르기·섞기·번호·선지는 전부 코드가 한다.
import { z } from "zod";
import type { Spec } from "../types.js";
import { NUM, UPPER, LOWER, shuffle, hasHangul } from "../text.js";
import { result } from "./common.js";

// ---------- 순서 배열 ----------
const OrderOut = z.object({
  given_end: z.number().describe("'주어진 글'의 마지막 문장 번호 (1번부터 여기까지가 주어진 글)"),
  part_starts: z.array(z.number()).describe("각 단락이 시작하는 문장 번호 (지문 순서대로, 첫 값은 given_end+1)"),
  explanation: z.string(),
});

function permutations(n: number): number[][] {
  if (n === 1) return [[0]];
  const out: number[][] = [];
  for (const p of permutations(n - 1)) for (let i = 0; i <= p.length; i++) out.push([...p.slice(0, i), n - 1, ...p.slice(i)]);
  return out;
}
const key = (p: number[]) => p.join(",");
const cmp = (a: string[], b: string[]) => (a.join("") < b.join("") ? -1 : a.join("") > b.join("") ? 1 : 0);

function orderSpec(level: "하" | "중" | "상"): Spec<z.infer<typeof OrderOut>> {
  const want = level === "하" ? [3, 3] : level === "중" ? [4, 4] : [5, 6];
  return {
    schema: OrderOut,
    objective: true,
    feasible: (ctx) => {
      const need = level === "상" ? 6 : want[0] + 1;
      return ctx.sentences.length < need ? `지문이 ${ctx.sentences.length}문장이라 순서 배열 ${level}(${need}문장 이상)을 낼 수 없음` : null;
    },
    task: (ctx) =>
      level === "상"
        ? `given_end를 정해 그 뒤 문장이 정확히 5~6개 남게 하고, 남은 문장을 한 문장씩 단락으로 삼는다(part_starts = given_end+1, given_end+2, ... 마지막 문장까지). 문장 순서가 하나로만 정해지는지(연결어·지시어·대명사 단서) 확인하고, 다른 순서도 말이 되면 given_end를 바꾼다. 지문은 ${ctx.sentences.length}문장.\nexplanation: 정답 순서의 근거(단서 표현).`
        : `주어진 글(1~given_end번 문장) 뒤를 단락 ${want[0]}개로 나눈다. 나누는 지점은 ${level === "하" ? "연결어·지시어 단서가 분명한 곳" : "단서가 있되 너무 뻔하지 않은 곳"}. part_starts에 각 단락의 시작 문장 번호(첫 값은 given_end+1). 지문은 ${ctx.sentences.length}문장. 단락 순서는 프로그램이 섞는다.\nexplanation: 정답 순서의 근거(단서 표현).`,
    build(out, ctx) {
      const r = result();
      const n = ctx.sentences.length;
      const g = out.given_end;
      const starts = out.part_starts;
      if (!Number.isInteger(g) || g < 1 || g >= n) r.problems.push(`given_end ${g}이(가) 이상함 (1~${n - 1})`);
      if (starts[0] !== g + 1) r.problems.push(`첫 단락은 ${g + 1}번 문장에서 시작해야 함 (받은 값 ${starts[0]})`);
      for (let i = 1; i < starts.length; i++) if (!(starts[i] > starts[i - 1]) || starts[i] > n) r.problems.push(`part_starts 순서가 이상함 (${starts.join(",")})`);
      if (starts.length < want[0] || starts.length > want[1]) r.problems.push(`단락이 ${want.join("~")}개여야 하는데 ${starts.length}개`);
      if (level === "상" && n - g !== starts.length) r.problems.push("상 난이도는 남은 문장을 한 문장씩 나눠야 함");
      if (r.problems.length) return r;

      const k = starts.length;
      const parts = starts.map((s, i) => ctx.sentences.slice(s - 1, i + 1 < k ? starts[i + 1] - 1 : n).join(" "));
      const given = ctx.sentences.slice(0, g).join(" ");
      if ([given, ...parts].join(" ") !== ctx.passage) r.problems.push("원문 대조 실패");

      // 단락 i(원래 순서)에 붙일 라벨: 정답이 (A)-(B)-(C) 순서가 되지 않게 섞는다
      let lab: number[];
      do lab = shuffle([...Array(k).keys()], ctx.rng);
      while (lab.every((v, i) => v === i));
      const L = (i: number) => `(${UPPER[lab[i]]})`;
      const correct = [...Array(k).keys()].map(L);

      // 오답 순서 고르기: 상은 정답과 비슷한(인접 교환 1~2번) 순서 위주
      let pool: number[][];
      if (k <= 4) pool = permutations(k);
      else {
        const near = new Map<string, number[]>();
        const id = [...Array(k).keys()];
        const swaps = (p: number[]) => p.slice(0, -1).map((_, i) => { const q = p.slice(); [q[i], q[i + 1]] = [q[i + 1], q[i]]; return q; });
        for (const a of swaps(id)) { near.set(key(a), a); for (const b of swaps(a)) near.set(key(b), b); }
        pool = [...near.values()];
      }
      const seqs = pool.filter((p) => !p.every((v, i) => v === i)).map((p) => p.map(L));
      const less = shuffle(seqs.filter((s) => cmp(s, correct) < 0), ctx.rng);
      const more = shuffle(seqs.filter((s) => cmp(s, correct) > 0), ctx.rng);
      let t = Math.min(ctx.targetSlot, less.length);
      if (4 - t > more.length) t = 4 - more.length;
      const opts = [...less.slice(0, t), correct, ...more.slice(0, 4 - t)].sort(cmp);
      const slot = opts.indexOf(correct);
      if (opts.length !== 5) {
        r.problems.push("오답 순서를 4개 만들 수 없음");
        return r;
      }

      r.question = {
        instruction: level === "상" ? "주어진 글 다음에 이어질 문장의 순서로 가장 적절한 것은?" : "주어진 글 다음에 이어질 글의 순서로 가장 적절한 것은?",
        given,
        parts: [...Array(k).keys()].map((i) => lab.indexOf(i)).map((orig) => [`(${UPPER[lab[orig]]})`, parts[orig]] as [string, string]),
        options: opts.map((s) => s.join("-")),
        answer: NUM[slot],
        explanation: out.explanation,
      };
      r.answerSlots = [slot];
      if (slot !== ctx.targetSlot) r.warnings.push(`정답 위치 ${NUM[slot]} (요청 ${NUM[ctx.targetSlot]})`);
      return r;
    },
  };
}

// ---------- 문장 삽입 ----------
const InsOut = z.object({
  remove: z.array(z.number()).describe("빼서 '주어진 문장'으로 쓸 문장 번호 (하·중은 1개, 상은 2개)"),
  explanation: z.string(),
});

/** gap g = 남은 문장 g개 뒤. 후보 gap 목록에서 5개짜리 창을 고른다. */
function pickWindow(cands: number[], must: number[], slot: number): number[] | null {
  let best: number[] | null = null;
  let bestScore = Infinity;
  for (let s = 0; s + 5 <= cands.length; s++) {
    const w = cands.slice(s, s + 5);
    if (!must.every((m) => w.includes(m))) continue;
    const score = Math.abs(w.indexOf(must[0]) - slot);
    if (score < bestScore) (best = w), (bestScore = score);
  }
  return best;
}

function insertionSpec(level: "하" | "중" | "상"): Spec<z.infer<typeof InsOut>> {
  const two = level === "상";
  return {
    schema: InsOut,
    objective: true,
    feasible: (ctx) => {
      const need = two ? 8 : 7;
      return ctx.sentences.length < need ? `지문이 ${ctx.sentences.length}문장이라 문장 삽입 ${level}(${need}문장 이상, 위치 5곳)을 낼 수 없음` : null;
    },
    task: (ctx) =>
      two
        ? `서로 떨어진(붙어 있지 않은) 문장 2개를 골라 remove에 지문 순서대로 쓴다. 첫 문장은 고르지 않는다. 각 문장의 위치가 흐름으로 하나로 정해져야 하지만, 다른 후보 위치도 그럴듯해 보이는 문장이 좋다. 지문은 ${ctx.sentences.length}문장.\nexplanation: 두 문장이 들어갈 자리의 근거.`
        : `문장 1개를 골라 remove에 쓴다(첫 문장 제외). ${level === "하" ? "연결어·대명사 단서가 분명한 문장" : "연결어 단서가 약해 내용 흐름으로 판단해야 하는 문장"}. 그 문장이 들어갈 자리가 하나로만 정해져야 한다. 지문은 ${ctx.sentences.length}문장.\nexplanation: 들어갈 자리의 근거.`,
    build(out, ctx) {
      const r = result();
      const n = ctx.sentences.length;
      const rm = out.remove;
      if (rm.length !== (two ? 2 : 1)) r.problems.push(`뺄 문장이 ${two ? 2 : 1}개가 아니라 ${rm.length}개`);
      for (const x of rm) if (!Number.isInteger(x) || x < 2 || x > n) r.problems.push(`문장 번호 ${x}은(는) 뺄 수 없음 (2~${n})`);
      if (two && rm.length === 2 && !(rm[1] > rm[0] + 1)) r.problems.push("두 문장은 지문 순서대로, 서로 붙어 있지 않아야 함");
      if (n - rm.length < 6) r.problems.push(`지문이 짧아 위치 5곳을 만들 수 없음 (${n}문장)`);
      if (r.problems.length) return r;

      const rest = ctx.sentences.filter((_, i) => !rm.includes(i + 1));
      const m = rest.length;
      const gaps = rm.map((x, j) => x - 1 - j); // 빠진 문장 앞에 남은 문장 수
      const cands = [...Array(m).keys()].map((i) => i + 1).filter((g) => g < m || gaps.includes(m));
      const win = pickWindow(cands, gaps, ctx.targetSlot);
      if (!win) {
        r.problems.push("삽입 위치 5곳을 고를 수 없음");
        return r;
      }
      const labels = two ? LOWER.map((x) => `( ${x} )`) : NUM.map((x) => `( ${x} )`);
      const pieces: string[] = [];
      rest.forEach((s, i) => {
        pieces.push(s);
        const w = win.indexOf(i + 1);
        if (w >= 0) pieces.push(labels[w]);
      });
      const passage = pieces.join(" ");
      // 원문 대조: 빠진 문장을 제자리에 넣고 표시를 지우면 원문
      const back = rest.slice();
      rm.forEach((x) => back.splice(x - 1, 0, ctx.sentences[x - 1]));
      if (back.join(" ") !== ctx.passage) r.problems.push("원문 대조 실패");

      if (!two) {
        const slot = win.indexOf(gaps[0]);
        r.question = {
          instruction: "글의 흐름으로 보아, 주어진 문장이 들어가기에 가장 적절한 곳은?",
          given: ctx.sentences[rm[0] - 1],
          passage,
          answer: NUM[slot],
          explanation: out.explanation,
        };
        r.answerSlots = [slot];
      } else {
        const [ga, gb] = gaps.map((g) => win.indexOf(g));
        const pairs: [number, number][] = [];
        for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) if (!(a === ga && b === gb)) pairs.push([a, b]);
        // 한쪽이 맞는 오답을 먼저
        const sorted = shuffle(pairs, ctx.rng).sort((p, q) => Number(q[0] === ga || q[1] === gb) - Number(p[0] === ga || p[1] === gb));
        const fmt = (p: [number, number]) => `(A)-(${LOWER[p[0]]}) (B)-(${LOWER[p[1]]})`;
        const d = sorted.slice(0, 4).map(fmt);
        const correct = fmt([ga, gb]);
        const slot = Math.min(4, ctx.targetSlot);
        const options = shuffle(d, ctx.rng);
        options.splice(slot, 0, correct);
        r.question = {
          instruction: "글의 흐름으로 보아, 주어진 두 문장 (A), (B)가 들어가기에 가장 적절한 곳을 바르게 짝지은 것은?",
          given2: [
            ["(A)", ctx.sentences[rm[0] - 1]],
            ["(B)", ctx.sentences[rm[1] - 1]],
          ],
          passage,
          options,
          answer: NUM[slot],
          explanation: out.explanation,
        };
        r.answerSlots = [slot];
      }
      return r;
    },
  };
}

// ---------- 무관한 문장 ----------
const IrrOut = z.object({
  insert_after: z.number().describe("새 문장을 끼워 넣을 자리: 이 번호 문장 바로 뒤"),
  sentence: z.string().describe("끼워 넣을 영어 문장 1개"),
  explanation: z.string(),
});
const IRR_HELP = {
  하: "주제에서 확실히 벗어난 문장(소재만 살짝 걸침, 예: 피아노 이야기에 피아노의 역사)",
  중: "같은 소재지만 관점이 다른 문장(예: 반대 의견, 다른 측면)",
  상: "지문 키워드는 겹치지만 논리 흐름만 깨는 문장",
};
function irrelevantSpec(level: "하" | "중" | "상"): Spec<z.infer<typeof IrrOut>> {
  return {
    schema: IrrOut,
    objective: true,
    feasible: (ctx) => (ctx.sentences.length < 5 ? `지문이 ${ctx.sentences.length}문장이라 무관한 문장을 낼 수 없음` : null),
    task: (ctx) =>
      `${IRR_HELP[level]}을 영어로 1개 쓰고, insert_after에 끼워 넣을 자리(그 번호 문장 바로 뒤)를 정한다. 첫 문장 바로 뒤나 마지막 문장 뒤는 피한다. 지문 문체·길이와 비슷하게. 지문은 ${ctx.sentences.length}문장. 번호(①~⑤)는 프로그램이 붙인다.\nexplanation: 그 문장이 흐름과 관계없는 이유.`,
    build(out, ctx) {
      const r = result();
      const n = ctx.sentences.length;
      const a = out.insert_after;
      const s = out.sentence.trim();
      if (!Number.isInteger(a) || a < 1 || a >= n) r.problems.push(`insert_after ${a}이(가) 이상함 (1~${n - 1})`);
      if (!s || !/[.!?]["'”’]?$/.test(s)) r.problems.push("끼워 넣을 문장이 비었거나 마침표로 끝나지 않음");
      if (hasHangul(s)) r.problems.push("끼워 넣을 문장에 한글이 섞임");
      if (ctx.sentences.some((x) => x === s)) r.problems.push("원문에 이미 있는 문장");
      if (n < 5) r.problems.push("지문이 너무 짧음");
      if (r.problems.length) return r;
      const list = ctx.sentences.slice();
      list.splice(a, 0, s);
      const p = a; // 끼운 문장 위치 (0부터)
      // 5문장 창: 첫 문장(0) 제외, p 포함, p가 targetSlot 자리에 오게
      let start = p - ctx.targetSlot;
      start = Math.max(1, Math.min(start, list.length - 5));
      if (p < start || p > start + 4) start = Math.max(1, Math.min(p, list.length - 5));
      const out2 = list.map((x, i) => (i >= start && i < start + 5 ? `${NUM[i - start]} ${x}` : x));
      const slot = p - start;
      if (list.filter((_, i) => i !== p).join(" ") !== ctx.passage) r.problems.push("원문 대조 실패");
      r.question = { instruction: "다음 글에서 전체 흐름과 관계 없는 문장은?", passage: out2.join(" "), answer: NUM[slot], explanation: out.explanation };
      r.answerSlots = [slot];
      if (slot !== ctx.targetSlot) r.warnings.push(`정답 위치 ${NUM[slot]} (요청 ${NUM[ctx.targetSlot]})`);
      return r;
    },
  };
}

export const STRUCTURE = {
  "순서 배열|하": orderSpec("하"),
  "순서 배열|중": orderSpec("중"),
  "순서 배열|상": orderSpec("상"),
  "문장 삽입|하": insertionSpec("하"),
  "문장 삽입|중": insertionSpec("중"),
  "문장 삽입|상": insertionSpec("상"),
  "무관한 문장|하": irrelevantSpec("하"),
  "무관한 문장|중": irrelevantSpec("중"),
  "무관한 문장|상": irrelevantSpec("상"),
};
