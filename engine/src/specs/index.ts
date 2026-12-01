import type { Level, Spec, TypeName } from "../types.js";
import { TYPE_NAMES, LEVELS } from "../types.js";
import { MARKED } from "./marked.js";
import { CHOICE } from "./choice.js";
import { STRUCTURE } from "./structure.js";
import { BLANK } from "./blank.js";
import { WRITTEN_SPECS } from "./written.js";

const ALL: Record<string, Spec> = { ...MARKED, ...CHOICE, ...STRUCTURE, ...BLANK, ...WRITTEN_SPECS };

export function getSpec(type: TypeName, level: Level): Spec {
  const s = ALL[`${type}|${level}`];
  if (!s) throw new Error(`아직 없는 칸: ${type} ${level}`);
  return s;
}

/** 14유형 × 3난이도 = 42칸이 빠짐없이 있는지 */
export function missingCells(): string[] {
  return TYPE_NAMES.flatMap((t) => LEVELS.map((l) => `${t}|${l}`)).filter((k) => !ALL[k]);
}
