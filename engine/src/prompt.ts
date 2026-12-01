import type { BuildContext, Level, Question, TypeName } from "./types.js";
import { WRITTEN } from "./types.js";
import { COMMON_RULES, RULES, rulesTable } from "./data/rules.js";
import { PASSAGE_A, PASSAGE_B, allExamples, exampleNumber } from "./data/examples.js";
import { numbered, splitSentences, plainMarks, NUM } from "./text.js";

// 규칙서 + 견본 42문항: 매번 똑같으므로 캐시된다 (두 번째 호출부터 입력값이 1/10~1/20).
export const SYSTEM = `너는 한국 고등학교 영어 내신 변형 문제 출제를 돕는 조수다. 출제자는 현직 영어 강사이고, 아래 기준표와 견본이 그 사람의 스타일이다.

[작업 방식 — 꼭 지킬 것]
- 지문은 [1], [2]처럼 번호 붙은 문장으로 주어진다.
- 너는 지문을 다시 쓰지 않는다. 밑줄·빈칸·뺄 문장·끼울 자리 같은 '위치'만 문장 번호와 원문 글자로 지정한다. 프로그램이 원문에 표시를 넣어 문제지를 조립하고, 선지 순서·정답 번호·발문도 프로그램이 정한다.
- 위치를 지정할 때 original에는 그 문장에 있는 글자를 대소문자·구두점·따옴표까지 그대로 복사한다. 고쳐 쓰거나 줄이지 않는다.
- 프로그램이 개수·원문 일치·선지 수를 검사하고, 다른 AI가 정답을 모른 채 다시 풀어 본다. 걸리면 그 문항만 다시 만든다.
- 출력은 약속한 JSON 형식만.

${COMMON_RULES}

[유형별 난이도 기준표] 난이도는 지문 난이도가 아니라 문제 형식(밑줄 길이, 정답 개수, 선지 매력도)으로 준다.
${rulesTable()}

[견본 42문항] 아래는 출제자가 직접 만든 견본이다. 1~27번, 31~42번은 지문 A, 28~30번은 지문 B로 만들었다. 문장 번호는 각 지문 기준.
지문 A:
${numbered(splitSentences(PASSAGE_A))}
지문 B:
${numbered(splitSentences(PASSAGE_B))}

${allExamples()}`;

export function passageBlock(ctx: BuildContext, source?: string): string {
  return `[이번 지문]${source ? ` (출처: ${source})` : ""}\n${numbered(ctx.sentences)}`;
}

export function taskBlock(type: TypeName, level: Level, specTask: string, feedback: string[]): string {
  const lines = [
    `[만들 문항] ${type} · ${level}${WRITTEN.has(type) ? " (서술형)" : ""}`,
    `[이 칸의 기준] ${RULES[type][level]}`,
    `[참고 견본] 견본 ${exampleNumber(type, level)}번의 형식·말투·오답 수준을 따른다. 견본 내용을 베끼지 말고 이번 지문으로 새로 만든다.`,
    `[출력 방법]\n${specTask}`,
  ];
  if (feedback.length) lines.push(`[이전 시도에서 검사에 걸린 점 — 이것을 고쳐서 새로 만든다]\n${feedback.map((f) => "- " + f).join("\n")}`);
  return lines.join("\n\n");
}

/** 문항을 평문으로 (AI 다시 풀기·미리보기용). withAnswer=false면 정답·해설 뺌 */
export function questionText(q: Question, withAnswer = false): string {
  const out: string[] = [q.instruction];
  if (q.given) out.push(q.given);
  for (const [l, s] of q.given2 ?? []) out.push(`${l} ${s}`);
  if (q.passage) out.push(plainMarks(q.passage));
  for (const [l, s] of q.parts ?? []) out.push(`${l} ${s}`);
  if (q.summary) out.push(`<요약문> ${q.summary}`);
  if (q.conditions?.length) out.push("<조건> " + q.conditions.map((c, i) => `${i + 1}) ${c}`).join(" "));
  if (q.options?.length) out.push(q.options.map((o, i) => `${NUM[i]} ${o}`).join("\n"));
  if (withAnswer) out.push(`정답: ${q.answer}`, `해설: ${q.explanation}`);
  return out.join("\n\n");
}

export const SOLVER_SYSTEM =
  "너는 한국 고등학생이 보는 영어 시험 문제를 푸는 사람이다. <...>로 감싼 부분은 밑줄 친 부분, ________ 는 빈칸이다. 지문을 꼼꼼히 읽고 정답 번호를 고른다. '모두 고르시오'면 정답을 모두, 개수를 묻는 문제면 그 개수에 해당하는 선지 번호 하나를 고른다.";

export function solverTask(q: Question): string {
  return `${questionText(q)}\n\nanswers에 정답 선지 번호(1~5)를 숫자로 쓴다.`;
}
