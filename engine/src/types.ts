import type { z } from "zod";

export const LEVELS = ["하", "중", "상"] as const;
export type Level = (typeof LEVELS)[number];

export const TYPE_NAMES = [
  "어법",
  "어휘",
  "내용 일치·불일치",
  "순서 배열",
  "문장 삽입",
  "빈칸 추론",
  "주제·제목·요지",
  "요약문 완성",
  "무관한 문장",
  "지칭 추론",
  "조건 영작",
  "배열 영작",
  "어법 고쳐 쓰기",
  "요약문 빈칸 쓰기",
] as const;
export type TypeName = (typeof TYPE_NAMES)[number];

export const WRITTEN: ReadonlySet<TypeName> = new Set(["조건 영작", "배열 영작", "어법 고쳐 쓰기", "요약문 빈칸 쓰기"]);

/**
 * 완성된 문항. app.html 시제품과 같은 모양이라 화면·Word 출력에서 그대로 쓴다.
 * passage 안의 밑줄은 [[라벨|밑줄 친 부분]], 빈칸은 ________ 또는 ___(A)___.
 */
export interface Question {
  instruction: string;
  given?: string;
  given2?: [string, string][];
  passage?: string;
  parts?: [string, string][];
  summary?: string;
  conditions?: string[];
  options?: string[];
  answer: string;
  explanation: string;
}

export interface BuildContext {
  /** 공백을 정리한 원문 */
  passage: string;
  /** 코드로 나눈 문장 (0번부터) */
  sentences: string[];
  /** 정답이 놓였으면 하는 선지 위치 0~4 (정답 번호 고르게 맞추기용) */
  targetSlot: number;
  rng: () => number;
}

export interface BuildResult {
  question: Question | null;
  /** 하나라도 있으면 탈락 → 다시 만들기 */
  problems: string[];
  /** 참고용 (탈락시키지 않음) */
  warnings: string[];
  /** 객관식 정답 위치 (0~4). 다시 풀기 검사에 쓴다 */
  answerSlots?: number[];
  /** 다시 만들어도 소용없는 경우 (예: 지칭 추론인데 지문에 인물이 하나뿐) */
  fatal?: boolean;
}

export interface Spec<T = any> {
  /** AI가 채울 JSON 모양 */
  schema: z.ZodType<T>;
  /** AI에게 주는 '출력 방법' 설명 */
  task: (ctx: BuildContext) => string;
  /** AI 출력 + 원문 → 문항 조립 + 코드 검사 */
  build: (out: T, ctx: BuildContext) => BuildResult;
  /** 다시 풀기 검사 대상인지 (객관식) */
  objective: boolean;
  /** 이 지문으로 낼 수 있는지 AI 부르기 전에 확인. 안 되면 이유 (돈 안 씀) */
  feasible?: (ctx: BuildContext) => string | null;
}
