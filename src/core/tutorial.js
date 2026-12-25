/**
 * チュートリアルの中身。本番と同じルールのまま、品揃えと相手だけを決め打ちにする。
 *
 *   R1 … 雇う・並べる・戦う
 *   R2 … 3体で★アップ・レベルを上げる・特性をそろえる
 *
 * 案内の文は ui/coach.js に渡す手順（src/tutorial.js）の側にある。
 */

/** R1で後ろへ下げてもらうコマ。はじめは、わざと最前列に立たせておく */
export const FRAGILE = "wizard";
/** R2で3体そろえて★アップさせるコマ */
export const MERGED = "warrior";
/** R2で4体目に雇うコマ。MERGED と同じ特性を持つ */
export const FRIEND = "archer";
export const SHARED_TRAIT = "adventurer";

export const TUTORIAL = {
  rounds: 2,
  /** ラウンドごとの品揃え。このとおりに買えるだけのゴールドが、ふつうの収入で手に入る */
  shops: [
    [MERGED, "rook", FRAGILE],
    [MERGED, FRIEND, MERGED],
  ],
  /** 教わったとおりに並べれば必ず勝てて、スキルを見られるくらいには長引く強さ */
  waves: [
    { name: "見習い兵団", comp: ["pawn", "pawn", "archer"], power: 0.6 },
    { name: "訓練部隊", comp: ["warrior", "rook", "thief", "archer"], power: 0.7 },
  ],
  /** それでも負けたら、相手をこの倍率で弱くしてやり直す */
  easier: 0.7,
};
