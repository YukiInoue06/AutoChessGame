/** 裏で作っておく音の一覧。どれも、少しずつ作り進められる手順（ジェネレーター）になっている */

import { SONGS } from "./score.js";
import { strikes } from "./strikes.js";

export const WORKS = { ...SONGS, strikes };

/** 作った音に含まれる波形をすべて集める（Worker から渡すときに、写さずに手渡すため） */
export function wavesOf(made) {
  if (made instanceof Float32Array) return [made.buffer];
  if (made && typeof made === "object") return Object.values(made).flatMap(wavesOf);
  return [];
}
