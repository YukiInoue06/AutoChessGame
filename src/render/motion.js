/**
 * キャラクターの骨を動かす。
 *
 * 構え（STANCES）に、待機・歩き・攻撃・スキル・被弾の動きを重ねて毎フレームの姿勢を決める。
 * 表情（MOODS）も、いまの出来事に合わせてここで切り替える。
 * 攻撃は「当たる瞬間」を時刻 0 とし、負の時間で振りかぶり、正の時間で戻る。
 * 振りかぶりは戦闘側の残り時間に合わせて進めるので、ダメージと刃の当たりがずれない。
 *
 * 回転の向き（ラジアン）
 *   腕 [x, y, z] … x が負で前へ上げる / y でひねる / 右腕は z が負で外へ開く
 *   胴 [x, y, z] … x が正で前かがみ / y が負で右肩を引く
 *   wpR, wpL     … 武器の傾き。0 で正面を指し、-1.57 で真上、-3.14 で真後ろ
 *   fwd / up / low … 踏み込み（STEP_IN 倍する） / 跳び上がり / しゃがみ
 */

import * as THREE from "three";
import { FACE_PARTS } from "./faces.js";
import { toonMaterial, outlineMaterial } from "./toon.js";

const flipSide = (name) => name.replace(/[LR]$/, (s) => (s === "L" ? "R" : "L"));

/** 攻撃の最中は、構えで外へ倒していた武器をまっすぐ持ち直す */
const straighten = (clip) => ({
  ...clip,
  keys: clip.keys.map(([t, pose]) => (pose.wpR === undefined ? [t, pose] : [t, { handR: [0, 0, 0], ...pose }])),
});

/** 左右を入れ替えた姿勢 */
const mirrored = (pose) =>
  Object.fromEntries(
    Object.entries(pose).map(([k, v]) => [flipSide(k), Array.isArray(v) ? [v[0], -v[1], -v[2]] : v]),
  );
const both = (r) => ({ ...r, ...mirrored(r) });

// ---------------------------------------------------------------- 構え

const RELAXED = { armL: [-0.15, 0, 0.28], foreL: [-0.45, 0, 0], wpL: -1.57 };
const GUARD = { armL: [-0.45, 0, 0.3], foreL: [-0.95, 0, 0], wpL: -1.5 };

const STANCES = {
  sword: { ...GUARD, armR: [-0.15, 0, -0.6], foreR: [-0.95, 0, 0], wpR: -1.4, handR: [0, -0.35, 0] },
  spear: { ...GUARD, armR: [-0.2, 0, -0.6], foreR: [-0.95, 0, 0], wpR: -1.55, handR: [0, -0.55, 0] },
  staff: { ...RELAXED, armR: [-0.25, 0, -0.65], foreR: [-0.95, 0, 0], wpR: -1.5, handR: [0, -0.6, 0] },
  mace: { ...RELAXED, armR: [-0.2, 0, -0.65], foreR: [-1.0, 0, 0], wpR: -1.45, handR: [0, -0.7, 0] },
  heavy: { ...RELAXED, armR: [-0.1, 0, -0.8], foreR: [-1.05, 0, 0], wpR: -1.6, handR: [0, -0.65, 0] },
  great: { ...RELAXED, armR: [-0.1, 0, -0.65], foreR: [-0.9, 0, 0], wpR: -1.5, handR: [0, -0.35, 0] },
  iai: { armL: [-0.4, 0, 0.4], foreL: [-0.9, 0, 0], armR: [-0.1, 0, -0.75], foreR: [-0.9, 0, 0], wpR: -1.9, handR: [0, -0.5, 0], chest: [0.16, 0, 0], head: [-0.12, 0, 0], low: 0.02 },
  dagger: both({ armR: [-0.35, 0, -0.4], foreR: [-1.05, 0, 0], wpR: -0.75 }),
  claw: both({ armR: [-0.45, 0, -0.45], foreR: [-1.1, 0, 0], wpR: -1.57 }),
  fist: both({ armR: [-0.12, 0, -0.1], foreR: [-0.35, 0, 0] }),
  bow: { armL: [-0.95, 0, 0.22], foreL: [-0.35, 0, 0], wpL: -1.45, armR: [-0.35, 0, -0.3], foreR: [-0.95, 0, 0], arrow: 0 },
  gun: { armR: [-0.2, 0, -0.45], foreR: [-1.15, 0, 0], wpR: -1.45, handR: [0, -0.6, 0], armL: [-0.85, -0.45, 0.1], foreL: [-0.9, 0, 0] },
  book: { armL: [-0.55, -0.15, 0.2], foreL: [-1.0, 0, 0], wpL: -1.57, armR: [-0.5, 0, -0.45], foreR: [-1.2, 0, 0], wpR: -1.57 },
  lute: { armR: [-0.75, 0.55, 0.0], foreR: [-0.95, 0, 0], armL: [-1.0, 0.1, 0.55], foreL: [-1.1, 0, 0] },
  beast: {},
};

// ---------------------------------------------------------------- 動き

/**
 * keys の時刻は、-1 が振りかぶりの始まり、0 が命中、1 が構えに戻ったところ。
 * wind / rec はそれぞれにかける秒数の上限（手数の速い相手には自動で縮む）。
 */
const CLIPS = {
  // 袈裟斬りと、返す刀
  slash: [
    {
      wind: 0.26, rec: 0.34,
      keys: [
        [-0.35, { chest: [-0.05, -0.65, 0], head: [0, 0.45, 0], armR: [-2.45, 0, -0.5], foreR: [-0.75, 0, 0], wpR: -3.3, armL: [-0.7, 0, 0.45], fwd: -0.06 }],
        [0, { chest: [0.3, 0.5, 0], head: [-0.15, -0.35, 0], armR: [-1.2, -0.2, 0.25], foreR: [-0.15, 0, 0], wpR: 0.1, armL: [0.3, 0, 0.6], fwd: 0.24, legL: [-0.6, 0, 0], legR: [0.55, 0, 0] }],
        [0.3, { chest: [0.32, 0.8, 0], head: [-0.15, -0.5, 0], armR: [-0.5, -0.1, 0.55], foreR: [-0.2, 0, 0], wpR: 0.9, fwd: 0.22, legL: [-0.5, 0, 0], legR: [0.45, 0, 0] }],
      ],
    },
    {
      wind: 0.26, rec: 0.34,
      keys: [
        [-0.35, { chest: [0.05, 0.75, 0], head: [0, -0.5, 0], armR: [-1.35, -0.3, 0.75], foreR: [-1.2, 0, 0], wpR: -2.7, fwd: -0.04 }],
        [0, { chest: [0.15, -0.3, 0], head: [-0.05, 0.25, 0], armR: [-1.45, 0.1, -0.4], foreR: [-0.05, 0, 0], wpR: -0.1, armL: [-0.7, 0, 0.7], fwd: 0.24, legR: [-0.6, 0, 0], legL: [0.55, 0, 0] }],
        [0.3, { chest: [0.1, -0.75, 0], head: [-0.05, 0.5, 0], armR: [-1.2, 0.2, -1.0], foreR: [-0.1, 0, 0], wpR: -0.3, fwd: 0.22, legR: [-0.5, 0, 0], legL: [0.45, 0, 0] }],
      ],
    },
  ],

  // 両手で振り下ろす
  chop: [
    {
      wind: 0.34, rec: 0.42,
      keys: [
        [-0.3, { chest: [-0.35, -0.15, 0], head: [0.1, 0, 0], armR: [-2.75, 0, -0.35], foreR: [-0.6, 0, 0], wpR: -3.7, armL: [-2.6, 0, 0.35], foreL: [-0.7, 0, 0], up: 0.16, fwd: 0.0, legL: [-0.4, 0, 0], legR: [0.4, 0, 0] }],
        [0, { chest: [0.6, 0.1, 0], head: [-0.35, 0, 0], armR: [-1.15, 0.1, 0.2], foreR: [-0.1, 0, 0], wpR: 0.0, armL: [-1.1, -0.1, -0.2], foreL: [-0.2, 0, 0], up: 0, low: 0.05, fwd: 0.24, legL: [-0.7, 0, 0], legR: [0.6, 0, 0] }],
        [0.4, { chest: [0.55, 0.1, 0], head: [-0.3, 0, 0], armR: [-0.95, 0.1, 0.2], foreR: [-0.1, 0, 0], wpR: 0.12, armL: [-0.9, -0.1, -0.2], foreL: [-0.2, 0, 0], low: 0.05, fwd: 0.22, legL: [-0.6, 0, 0], legR: [0.5, 0, 0] }],
      ],
    },
  ],

  // 大剣の横なぎ
  sweep: [
    {
      wind: 0.34, rec: 0.42,
      keys: [
        [-0.35, { chest: [0.05, -1.05, 0], head: [0, 0.75, 0], armR: [-1.35, 0, -0.75], foreR: [-0.35, 0, 0], wpR: -0.5, armL: [-1.1, -0.4, 0], foreL: [-0.9, 0, 0], fwd: -0.06 }],
        [0, { chest: [0.2, 0.15, 0], head: [-0.1, -0.1, 0], armR: [-1.45, 0, -0.1], foreR: [-0.05, 0, 0], wpR: 0.05, armL: [-0.2, 0, 0.8], fwd: 0.22, legL: [-0.6, 0, 0], legR: [0.6, 0, 0] }],
        [0.35, { chest: [0.15, 1.15, 0], head: [-0.05, -0.75, 0], armR: [-1.35, 0, 0.3], foreR: [-0.1, 0, 0], wpR: 0.0, armL: [0.2, 0, 0.9], fwd: 0.2, legL: [-0.5, 0, 0], legR: [0.5, 0, 0] }],
      ],
    },
    {
      wind: 0.34, rec: 0.42,
      keys: [
        [-0.35, { chest: [0.05, 1.05, 0], head: [0, -0.75, 0], armR: [-1.4, 0, 0.6], foreR: [-0.7, 0, 0], wpR: -0.5, fwd: -0.06 }],
        [0, { chest: [0.2, -0.05, 0], head: [-0.1, 0.1, 0], armR: [-1.45, 0, -0.1], foreR: [-0.05, 0, 0], wpR: 0.05, armL: [-0.4, 0, 0.7], fwd: 0.22, legR: [-0.6, 0, 0], legL: [0.6, 0, 0] }],
        [0.35, { chest: [0.15, -1.1, 0], head: [-0.05, 0.75, 0], armR: [-1.35, 0, -0.6], foreR: [-0.1, 0, 0], wpR: 0.0, fwd: 0.2, legR: [-0.5, 0, 0], legL: [0.5, 0, 0] }],
      ],
    },
  ],

  // 突き。腕の y で胴のひねりを打ち消し、穂先をまっすぐ相手へ向ける
  thrust: [
    {
      wind: 0.28, rec: 0.36,
      keys: [
        [-0.35, { chest: [0.1, -0.8, 0], head: [-0.05, 0.6, 0], armR: [0.35, 0.8, -0.3], foreR: [-1.45, 0, 0], wpR: -0.1, armL: [-1.1, 0.6, 0.1], foreL: [-0.5, 0, 0], fwd: -0.12, low: 0.03, legR: [0.35, 0, 0], legL: [-0.35, 0, 0] }],
        [0, { chest: [0.25, 0.55, 0], head: [-0.2, -0.45, 0], armR: [-1.45, -0.55, 0], foreR: [-0.02, 0, 0], wpR: 0.02, armL: [0.2, 0, 0.55], fwd: 0.28, low: 0.03, legL: [-0.75, 0, 0], legR: [0.7, 0, 0] }],
        [0.3, { chest: [0.22, 0.45, 0], head: [-0.18, -0.4, 0], armR: [-1.35, -0.45, 0], foreR: [-0.1, 0, 0], wpR: 0.02, fwd: 0.24, low: 0.02, legL: [-0.6, 0, 0], legR: [0.55, 0, 0] }],
      ],
    },
  ],

  // 重い槌を肩から叩きつける
  smash: [
    {
      wind: 0.36, rec: 0.46,
      keys: [
        [-0.3, { chest: [-0.25, -0.5, 0], head: [0.05, 0.35, 0], armR: [-2.6, 0, -0.55], foreR: [-0.6, 0, 0], wpR: -3.5, armL: [-1.4, 0, 0.3], foreL: [-0.6, 0, 0], fwd: -0.06, up: 0.05 }],
        [0, { chest: [0.55, 0.3, 0], head: [-0.35, -0.2, 0], armR: [-1.05, -0.15, 0.1], foreR: [-0.08, 0, 0], wpR: 0.02, armL: [0.3, 0, 0.6], up: 0, low: 0.05, fwd: 0.22, legL: [-0.6, 0, 0], legR: [0.55, 0, 0] }],
        [0.4, { chest: [0.5, 0.3, 0], head: [-0.3, -0.2, 0], armR: [-0.95, -0.15, 0.1], foreR: [-0.1, 0, 0], wpR: 0.14, low: 0.04, fwd: 0.2, legL: [-0.5, 0, 0], legR: [0.45, 0, 0] }],
      ],
    },
  ],

  // 短剣の左右突き
  dual: (() => {
    const right = {
      wind: 0.18, rec: 0.24,
      keys: [
        [-0.35, { chest: [0.15, -0.65, 0], head: [-0.05, 0.5, 0], armR: [0.25, 0.4, -0.5], foreR: [-1.6, 0, 0], wpR: -0.4, fwd: -0.04, low: 0.03 }],
        [0, { chest: [0.35, 0.6, 0], head: [-0.25, -0.45, 0], armR: [-1.45, -0.45, 0.1], foreR: [-0.05, 0, 0], wpR: 0, armL: [0.4, 0, 0.6], foreL: [-1.2, 0, 0], fwd: 0.28, low: 0.03, legL: [-0.75, 0, 0], legR: [0.7, 0, 0] }],
      ],
    };
    return [right, { ...right, keys: right.keys.map(([t, pose]) => [t, mirrored(pose)]) }];
  })(),

  // 低く構えて抜き打ち
  iai: [
    {
      wind: 0.22, rec: 0.3,
      keys: [
        [-0.3, { chest: [0.45, 0.85, 0], head: [-0.35, -0.6, 0], armR: [-1.0, -0.2, 0.85], foreR: [-1.3, 0, 0], wpR: -2.9, low: 0.07, fwd: -0.06 }],
        [0, { chest: [0.35, -0.35, 0], head: [-0.25, 0.25, 0], armR: [-1.4, 0, -0.35], foreR: [-0.02, 0, 0], wpR: 0.05, armL: [0.4, 0, 0.6], fwd: 0.32, low: 0.05, legR: [-0.8, 0, 0], legL: [0.75, 0, 0] }],
        [0.35, { chest: [0.3, -0.85, 0], head: [-0.2, 0.6, 0], armR: [-1.3, 0, -1.0], foreR: [-0.05, 0, 0], wpR: 0.0, fwd: 0.28, low: 0.04, legR: [-0.65, 0, 0], legL: [0.6, 0, 0] }],
      ],
    },
    {
      wind: 0.22, rec: 0.3,
      keys: [
        [-0.3, { chest: [0.1, -0.7, 0], head: [-0.1, 0.5, 0], armR: [-2.6, 0, -0.45], foreR: [-0.7, 0, 0], wpR: -3.4, fwd: -0.04 }],
        [0, { chest: [0.45, 0.5, 0], head: [-0.3, -0.35, 0], armR: [-1.15, -0.2, 0.25], foreR: [-0.05, 0, 0], wpR: 0.25, armL: [0.3, 0, 0.6], fwd: 0.3, low: 0.06, legL: [-0.75, 0, 0], legR: [0.7, 0, 0] }],
        [0.35, { chest: [0.45, 0.8, 0], head: [-0.3, -0.5, 0], armR: [-0.6, 0, 0.5], foreR: [-0.05, 0, 0], wpR: 0.9, fwd: 0.26, low: 0.05 }],
      ],
    },
  ],

  // 弓を引き絞って放つ
  bow: [
    {
      wind: 0.42, rec: 0.36, snap: 0.02,
      keys: [
        [-0.75, { chest: [0, -0.7, 0], head: [0, 0.65, 0], armL: [-1.5, 0.7, 0.05], foreL: [0, 0, 0], wpL: -1.57, armR: [-1.45, 0.4, -0.1], foreR: [-0.6, 0, 0], draw: 0, arrow: 1 }],
        [-0.15, { chest: [-0.05, -0.95, 0], head: [0, 0.9, 0], armL: [-1.52, 0.95, 0.05], foreL: [0, 0, 0], wpL: -1.57, armR: [-1.4, 0.2, -0.75], foreR: [-2.0, 0, 0], draw: 0.17, arrow: 1 }],
        [0, { chest: [-0.05, -0.95, 0], head: [0, 0.9, 0], armL: [-1.52, 0.95, 0.05], foreL: [0, 0, 0], wpL: -1.57, armR: [-1.4, 0.2, -0.8], foreR: [-2.0, 0, 0], draw: 0.17, arrow: 1 }],
        [0.06, { draw: -0.02, arrow: 0, armR: [-1.3, 0.1, -1.1], foreR: [-1.6, 0, 0], wpL: -1.35, fwd: -0.04 }],
        [0.4, { chest: [0, -0.8, 0], head: [0, 0.75, 0], armL: [-1.4, 0.8, 0.05], foreL: [-0.05, 0, 0], armR: [-1.0, 0.1, -1.0], foreR: [-1.3, 0, 0], draw: 0, arrow: 0, wpL: -1.45, fwd: 0 }],
      ],
    },
  ],

  // 狙って撃つ。反動で銃口が跳ねる
  gun: [
    {
      wind: 0.6, rec: 0.6,
      keys: [
        [-0.6, { chest: [0.05, -0.35, 0], head: [0.05, 0.35, 0.12], armR: [-1.0, 0.35, -0.1], foreR: [-0.7, 0, 0], wpR: 0, armL: [-1.4, -0.15, -0.15], foreL: [-0.2, 0, 0], low: 0.03 }],
        [0, { chest: [0.08, -0.35, 0], head: [0.08, 0.35, 0.14], armR: [-1.0, 0.35, -0.1], foreR: [-0.7, 0, 0], wpR: 0, armL: [-1.4, -0.15, -0.15], foreL: [-0.2, 0, 0], low: 0.03, fwd: 0 }],
        [0.1, { chest: [-0.28, -0.4, 0], head: [0.0, 0.35, 0], armR: [-1.25, 0.35, -0.1], foreR: [-0.9, 0, 0], wpR: -0.6, armL: [-1.8, -0.15, -0.15], fwd: -0.14, low: 0 }],
        [0.45, { chest: [0, -0.3, 0], armR: [-0.9, 0.3, -0.1], foreR: [-0.8, 0, 0], wpR: -0.2, armL: [-1.3, -0.2, -0.1], fwd: -0.06 }],
      ],
    },
  ],

  // 杖を振りかざして、相手へ突き出す
  cast: [
    {
      wind: 0.32, rec: 0.38,
      keys: [
        [-0.35, { chest: [-0.2, -0.5, 0], head: [0.05, 0.35, 0], armR: [-2.3, 0, -0.45], foreR: [-0.5, 0, 0], wpR: -1.95, armL: [-0.9, 0, 0.6], foreL: [-0.6, 0, 0], up: 0.05, fwd: -0.05 }],
        [0, { chest: [0.35, 0.45, 0], head: [-0.25, -0.35, 0], armR: [-1.5, -0.45, 0], foreR: [-0.08, 0, 0], wpR: -0.45, armL: [-0.2, 0, 0.7], foreL: [-0.5, 0, 0], up: 0, fwd: 0.12, legL: [-0.45, 0, 0], legR: [0.4, 0, 0] }],
        [0.35, { chest: [0.28, 0.4, 0], head: [-0.2, -0.3, 0], armR: [-1.4, -0.4, 0], foreR: [-0.15, 0, 0], wpR: -0.55, fwd: 0.1, legL: [-0.35, 0, 0], legR: [0.3, 0, 0] }],
      ],
    },
  ],

  // 手のひらから放つ
  conjure: [
    {
      wind: 0.32, rec: 0.38,
      keys: [
        [-0.35, { chest: [-0.2, -0.3, 0], head: [0, 0.2, 0], armR: [-1.0, 0, -0.9], foreR: [-1.7, 0, 0], up: 0.06, fwd: -0.04, wing: 0.6 }],
        [0, { chest: [0.25, 0.4, 0], head: [-0.2, -0.3, 0], armR: [-1.5, -0.4, 0], foreR: [-0.05, 0, 0], wpR: -0.7, up: 0.02, fwd: 0.12, wing: -0.5, legL: [-0.4, 0, 0], legR: [0.4, 0, 0] }],
        [0.4, { chest: [0.2, 0.35, 0], head: [-0.15, -0.25, 0], armR: [-1.4, -0.35, 0], foreR: [-0.15, 0, 0], wpR: -0.8, up: 0, fwd: 0.08, wing: 0 }],
      ],
    },
  ],

  // 火の玉を投げつける
  throw: [
    {
      wind: 0.3, rec: 0.36,
      keys: [
        [-0.35, { chest: [-0.3, -0.75, 0], head: [0, 0.55, 0], armR: [-2.5, 0, -0.6], foreR: [-1.0, 0, 0], wpR: -2.6, armL: [-1.3, 0, 0.3], up: 0.12, fwd: -0.06, wing: 0.7, legL: [-0.4, 0, 0] }],
        [0, { chest: [0.5, 0.65, 0], head: [-0.35, -0.45, 0], armR: [-1.4, -0.4, 0.1], foreR: [-0.05, 0, 0], wpR: 0, armL: [0.5, 0, 0.6], up: 0.04, fwd: 0.18, wing: -0.6, legR: [0.6, 0, 0], legL: [-0.4, 0, 0] }],
        [0.35, { chest: [0.45, 0.75, 0], head: [-0.3, -0.5, 0], armR: [-0.6, -0.2, 0.4], foreR: [-0.1, 0, 0], wpR: 0.6, up: 0, fwd: 0.14, wing: 0 }],
      ],
    },
  ],

  // かき鳴らす
  strum: [
    {
      wind: 0.26, rec: 0.4,
      keys: [
        [-0.3, { chest: [-0.18, -0.3, 0.1], head: [-0.05, 0.2, -0.15], armR: [-1.15, 0.45, -0.1], foreR: [-1.35, 0, 0], up: 0.05 }],
        [0, { chest: [0.18, 0.2, -0.08], head: [0.05, -0.1, 0.2], armR: [-0.45, 0.6, 0.05], foreR: [-0.7, 0, 0], up: 0, low: 0.03, fwd: 0.06, legL: [-0.3, 0, 0] }],
        [0.3, { chest: [0.0, 0.1, -0.05], head: [0.0, 0.0, -0.18], armR: [-1.0, 0.5, 0], foreR: [-1.2, 0, 0], up: 0.05, fwd: 0.03 }],
        [0.55, { armR: [-0.55, 0.6, 0.05], foreR: [-0.75, 0, 0], up: 0, head: [0.05, 0, 0.12] }],
      ],
    },
  ],

  // 両のこぶしを組んで叩きつける
  slam: [
    {
      wind: 0.4, rec: 0.5,
      keys: [
        [-0.3, { ...both({ armR: [-2.7, 0, -0.3], foreR: [-0.4, 0, 0] }), chest: [-0.35, 0, 0], head: [0.1, 0, 0], up: 0.08 }],
        [0, { ...both({ armR: [-0.95, 0, 0.12], foreR: [-0.1, 0, 0] }), chest: [0.65, 0, 0], head: [-0.4, 0, 0], up: 0, low: 0.05, fwd: 0.18, legL: [-0.4, 0, 0], legR: [0.35, 0, 0] }],
        [0.45, { ...both({ armR: [-0.85, 0, 0.12], foreR: [-0.1, 0, 0] }), chest: [0.6, 0, 0], head: [-0.35, 0, 0], low: 0.05, fwd: 0.16 }],
      ],
    },
  ],

  // ------------------------------------------------------------ 獣
  // 飛びついて噛む
  bite: [
    {
      wind: 0.22, rec: 0.3,
      keys: [
        [-0.35, { hips: [0.14, 0, 0], chest: [0.05, 0, 0], head: [-0.45, 0, 0], jaw: [0.7, 0, 0], fwd: -0.14, low: 0.05, tail: [-0.5, 0, 0], ...both({ legR: [-0.35, 0, 0], armR: [-0.35, 0, 0] }) }],
        [0, { hips: [-0.1, 0, 0], chest: [0.1, 0, 0], head: [0.35, 0, 0.12], jaw: [0.05, 0, 0], fwd: 0.34, up: 0.07, tail: [0.5, 0, 0], ...both({ legR: [0.8, 0, 0], armR: [-0.8, 0, 0] }) }],
        [0.3, { hips: [0, 0, 0], head: [0.2, 0, -0.35], jaw: [0.05, 0, 0], fwd: 0.26, up: 0, ...both({ legR: [0.3, 0, 0], armR: [-0.3, 0, 0] }) }],
      ],
    },
  ],
  // 立ち上がって前脚で殴る
  maul: (() => {
    const right = {
      wind: 0.36, rec: 0.44,
      keys: [
        [-0.35, { hips: [-0.75, 0.25, 0], head: [0.45, 0, 0], jaw: [0.5, 0, 0], armR: [-1.5, 0, -0.7], armL: [-0.5, 0, 0.3], ...both({ legR: [0.75, 0, 0] }), legL: [0.75, 0, 0], fwd: -0.02 }],
        [0, { hips: [-0.5, -0.35, 0], head: [0.3, 0.2, 0], jaw: [0.6, 0, 0], armR: [-1.35, 0, 0.45], armL: [0.1, 0, 0.2], legR: [0.6, 0, 0], legL: [0.45, 0, 0], fwd: 0.3 }],
        [0.35, { hips: [-0.1, -0.55, 0], head: [0.05, 0.3, 0], jaw: [0.2, 0, 0], armR: [-0.6, 0, 0.9], legR: [0.2, 0, 0], legL: [0, 0, 0], fwd: 0.2 }],
      ],
    };
    return [right, { ...right, keys: right.keys.map(([t, pose]) => [t, mirrored(pose)]) }];
  })(),
  // 羽ばたいて舞い上がり、爪で襲う
  pounce: [
    {
      wind: 0.32, rec: 0.38,
      keys: [
        [-0.35, { hips: [-0.45, 0, 0], head: [0.3, 0, 0], up: 0.24, fwd: -0.08, wing: 0.95, ...both({ armR: [-0.7, 0, 0], legR: [0.5, 0, 0] }) }],
        [0, { hips: [0.25, 0, 0], head: [0.15, 0, 0], jaw: [0.5, 0, 0], up: 0.04, fwd: 0.3, wing: -0.55, ...both({ armR: [-1.3, 0, 0], legR: [0.6, 0, 0] }) }],
        [0.35, { hips: [0.08, 0, 0], head: [-0.05, 0, 0], up: 0, fwd: 0.22, wing: 0.2, ...both({ armR: [-0.4, 0, 0], legR: [0.2, 0, 0] }) }],
      ],
    },
  ],

  // ------------------------------------------------------------ スキル
  // 武器を高く掲げる
  raise: [
    {
      wind: 0.14, rec: 0.66,
      keys: [
        [-0.4, { chest: [0.2, 0, 0], low: 0.06, head: [0.1, 0, 0] }],
        [0, { chest: [-0.2, 0, 0], head: [-0.2, 0, 0], armR: [-2.7, 0, -0.35], foreR: [-0.1, 0, 0], wpR: -1.6, armL: [-1.9, 0, 0.8], foreL: [-0.3, 0, 0], up: 0.16, low: 0, wing: 0.7, ...both({ legR: [0.25, 0, 0] }) }],
        [0.5, { chest: [-0.16, 0, 0], head: [-0.18, 0, 0], armR: [-2.65, 0, -0.35], foreR: [-0.1, 0, 0], wpR: -1.6, armL: [-1.8, 0, 0.8], foreL: [-0.3, 0, 0], up: 0, wing: 0.4 }],
      ],
    },
  ],
  // 身を低くして守りを固める
  brace: [
    {
      wind: 0.14, rec: 0.75,
      keys: [
        [-0.3, { chest: [-0.15, 0, 0], ...both({ armR: [-1.7, 0, -0.6] }), up: 0.08 }],
        [0, { chest: [0.3, 0, 0], head: [-0.25, 0, 0], armR: [-1.05, 0, 0.15], foreR: [-0.5, 0, 0], wpR: -1.57, armL: [-1.05, 0, -0.15], foreL: [-0.9, 0, 0], up: 0, low: 0.07 }],
        [0.6, { chest: [0.28, 0, 0], head: [-0.22, 0, 0], armR: [-1.0, 0, 0.15], foreR: [-0.5, 0, 0], wpR: -1.57, armL: [-1.0, 0, -0.15], foreL: [-0.9, 0, 0], low: 0.06 }],
      ],
    },
  ],
  // 剣を伸ばして一回転
  spin: [
    {
      wind: 0.12, rec: 0.6,
      keys: [
        [-1, { root: [0, 0, 0] }],
        [-0.3, { chest: [0.1, -0.8, 0], armR: [-1.4, 0, -1.0], foreR: [-0.1, 0, 0], wpR: -0.1, low: 0.05, root: [0, -0.3, 0] }],
        [0, { chest: [0.15, -0.2, 0], armR: [-1.45, 0, -1.0], foreR: [0, 0, 0], wpR: 0, armL: [-1.2, 0, 1.0], foreL: [-0.1, 0, 0], low: 0.04, root: [0, 1.2, 0] }],
        [0.55, { chest: [0.1, 0.4, 0], armR: [-1.4, 0, -0.7], foreR: [0, 0, 0], wpR: 0, armL: [-1.2, 0, 0.9], low: 0.02, root: [0, Math.PI * 2, 0] }],
        [1, { root: [0, Math.PI * 2, 0] }],
      ],
    },
  ],
  // 跳びかかって斬る。命中までの時間は跳躍の長さに合わせてある
  leapCut: [
    {
      wind: 0.34, rec: 0.36,
      keys: [
        [-0.7, { chest: [-0.2, -0.4, 0], armR: [-2.6, 0, -0.45], foreR: [-0.6, 0, 0], wpR: -3.3, armL: [-1.6, 0, 0.6], ...both({ legR: [-0.7, 0, 0] }) }],
        [-0.25, { chest: [-0.3, -0.4, 0], armR: [-2.8, 0, -0.4], foreR: [-0.7, 0, 0], wpR: -3.6, ...both({ legR: [0.4, 0, 0] }) }],
        [0, { chest: [0.55, 0.45, 0], head: [-0.35, -0.3, 0], armR: [-1.0, -0.1, 0.2], foreR: [-0.05, 0, 0], wpR: 0.5, armL: [0.4, 0, 0.7], low: 0.07, fwd: 0.16, legL: [-0.8, 0, 0], legR: [0.6, 0, 0] }],
        [0.4, { chest: [0.5, 0.5, 0], head: [-0.3, -0.3, 0], armR: [-0.8, -0.1, 0.3], foreR: [-0.05, 0, 0], wpR: 0.7, low: 0.06, fwd: 0.14 }],
      ],
    },
  ],
  // 高く跳んで、槍を下に向けて落ちる
  dive: [
    {
      wind: 0.46, rec: 0.42,
      keys: [
        [-0.75, { chest: [-0.2, 0, 0], armR: [-2.7, 0, -0.3], foreR: [-0.2, 0, 0], wpR: -1.6, armL: [-1.6, 0, 0.7], ...both({ legR: [0.3, 0, 0] }) }],
        [-0.35, { chest: [0.3, 0, 0], armR: [-2.3, 0, -0.1], foreR: [-0.5, 0, 0], wpR: 1.0, armL: [-2.2, 0, 0.1], foreL: [-0.5, 0, 0], ...both({ legR: [-0.8, 0, 0] }) }],
        [0, { chest: [0.55, 0, 0], head: [-0.35, 0, 0], armR: [-1.3, 0, 0.1], foreR: [-0.2, 0, 0], wpR: 0.75, armL: [-1.3, 0, -0.1], foreL: [-0.2, 0, 0], low: 0.08, legL: [-0.7, 0, 0], legR: [0.5, 0, 0] }],
        [0.4, { chest: [0.5, 0, 0], head: [-0.3, 0, 0], armR: [-1.2, 0, 0.1], foreR: [-0.2, 0, 0], wpR: 0.75, armL: [-1.2, 0, -0.1], foreL: [-0.2, 0, 0], low: 0.06 }],
      ],
    },
  ],
  // 胸を反らせて雄たけび
  roar: [
    {
      wind: 0.14, rec: 0.7,
      keys: [
        [-0.4, { chest: [0.45, 0, 0], head: [0.2, 0, 0], low: 0.07 }],
        [0, { chest: [-0.4, 0, 0], head: [-0.4, 0, 0], ...both({ armR: [-0.6, 0, -1.25], foreR: [-0.9, 0, 0] }), wpR: -1.7, up: 0.08, low: 0 }],
        [0.55, { chest: [-0.36, 0, 0], head: [-0.4, 0, 0], ...both({ armR: [-0.6, 0, -1.2], foreR: [-1.0, 0, 0] }), wpR: -1.7, up: 0 }],
      ],
    },
  ],
  howl: [
    {
      wind: 0.14, rec: 0.6,
      keys: [
        [-0.4, { hips: [0.12, 0, 0], head: [0.3, 0, 0], low: 0.04 }],
        [0, { hips: [-0.3, 0, 0], head: [-0.75, 0, 0], jaw: [0.6, 0, 0], tail: [0.4, 0, 0], legL: [0.3, 0, 0], legR: [0.3, 0, 0], armL: [0.3, 0, 0], armR: [0.3, 0, 0], low: 0 }],
        [0.5, { hips: [-0.28, 0, 0], head: [-0.75, 0, 0], jaw: [0.6, 0, 0], tail: [0.4, 0, 0] }],
      ],
    },
  ],
};
CLIPS.maulBig = [{ ...CLIPS.maul[0], rec: 0.6 }];

// ドラゴン。首を伸ばしてかみつく・前脚で薙ぐ、を交互に出す
CLIPS.dragon = [
  {
    wind: 0.42, rec: 0.55,
    keys: [
      [-0.35, { chest: [-0.08, 0, 0], neck: [-0.55, 0, 0], nape: [0.3, 0, 0], head: [0.3, 0, 0], jaw: [0.5, 0, 0], fwd: -0.05, wing: 0.25 }],
      [0, { chest: [0.12, 0, 0], neck: [0.75, 0, 0], nape: [0.2, 0, 0], head: [-0.55, 0, 0.1], jaw: [0.04, 0, 0], fwd: 0.12, low: 0.015, wing: -0.2 }],
      [0.35, { chest: [0.1, 0, 0], neck: [0.68, 0, 0], nape: [0.15, 0, 0], head: [-0.5, 0, -0.28], jaw: [0.04, 0, 0], fwd: 0.1, low: 0.01, wing: 0 }],
    ],
  },
  {
    wind: 0.42, rec: 0.55,
    keys: [
      [-0.35, { chest: [-0.2, 0.18, 0.06], neck: [-0.1, -0.15, 0], head: [0.15, 0, 0], jaw: [0.35, 0, 0], armR: [-1.3, 0, -0.55], wing: 0.3 }],
      [0, { chest: [0.1, -0.2, -0.05], neck: [0.2, 0.15, 0], head: [-0.1, 0, 0], jaw: [0.5, 0, 0], armR: [-0.85, 0, 0.5], fwd: 0.07, wing: -0.15 }],
      [0.35, { chest: [0.08, -0.25, -0.04], neck: [0.15, 0.2, 0], head: [-0.05, 0, 0], jaw: [0.3, 0, 0], armR: [-0.3, 0, 0.55], fwd: 0.05, wing: 0 }],
    ],
  },
];
// 息を吸って首を反らし、前へ伸ばして炎を吐く。吐いているあいだ、首を左右に振る
CLIPS.breath = [
  {
    wind: 0.1, rec: 1.15,
    keys: [
      [0, { chest: [-0.14, 0, 0], neck: [-0.6, 0, 0], nape: [-0.1, 0, 0], head: [0.35, 0, 0], jaw: [0.15, 0, 0], wing: 0.5, up: 0 }],
      [0.17, { chest: [0.05, 0, 0], neck: [0.2, -0.22, 0], nape: [0.12, -0.12, 0], head: [-0.42, 0, 0], jaw: [0.75, 0, 0], wing: -0.25, low: 0.02, fwd: 0.05 }],
      [0.4, { neck: [0.22, 0.22, 0], nape: [0.12, 0.12, 0] }],
      [0.62, { chest: [0.05, 0, 0], neck: [0.2, -0.14, 0], nape: [0.12, -0.06, 0], head: [-0.38, 0, 0], jaw: [0.75, 0, 0], wing: 0.1, low: 0.02, fwd: 0.05 }],
      [0.75, { jaw: [0.2, 0, 0] }],
    ],
  },
];

// ---------------------------------------------------------------- 部品

/** 姿勢を「骨.軸 → 値」の平らな形にする */
function flatten(pose, out = {}) {
  for (const [k, v] of Object.entries(pose)) {
    if (Array.isArray(v)) {
      out[`${k}.x`] = v[0];
      out[`${k}.y`] = v[1];
      out[`${k}.z`] = v[2];
    } else out[k] = v;
  }
  return out;
}

/** キーの並びを軸ごとの折れ線に直す。両端は構えに戻す */
function compile(clip, stance) {
  const tracks = {};
  for (const [t, pose] of clip.keys) {
    for (const [ch, v] of Object.entries(flatten(pose))) (tracks[ch] ??= []).push([t, v]);
  }
  for (const [ch, track] of Object.entries(tracks)) {
    const rest = stance[ch] ?? 0;
    if (track[0][0] > -1) track.unshift([-1, rest]);
    if (track[track.length - 1][0] < 1) track.push([1, rest]);
  }
  return { wind: clip.wind, rec: clip.rec, tracks };
}

function sample(track, t) {
  let i = 0;
  while (i < track.length - 2 && t > track[i + 1][0]) i++;
  const [t0, v0] = track[i];
  const [t1, v1] = track[i + 1];
  const k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  // 当たる直前は加速して鋭く、そのほかはなめらかに
  const e = t1 === 0 ? k * k : k * k * (3 - 2 * k);
  return v0 + (v1 - v0) * e;
}

const TAU = Math.PI * 2;
/** 踏み込みの深さ。隣のマスの相手と体が重ならないところまで */
const STEP_IN = 0.5;
const compiled = new Map();

/** 気分ごとの、目と眉。口は気分と同じ名前の骨に付いている */
const MOODS = {
  calm: { eyes: "eyes", brow: 0 },
  shout: { eyes: "eyes", brow: 1 },
  joy: { eyes: "joy", brow: -0.7 },
  pain: { eyes: "pain", brow: 0.5 },
  dizzy: { eyes: "dizzy", brow: -1 },
};

/** 構えと動きをまとめて用意する（ユニットの種類ごとに1度だけ） */
function movesOf(def) {
  const id = `${def.stance}/${def.attack}/${def.skill}`;
  if (!compiled.has(id)) {
    const stance = flatten(STANCES[def.stance]);
    compiled.set(id, {
      stance,
      attack: CLIPS[def.attack].map((c) => compile(straighten(c), stance)),
      skill: CLIPS[def.skill].map((c) => compile(straighten(c), stance)),
    });
  }
  return compiled.get(id);
}

// ---------------------------------------------------------------- 本体

export class Motion {
  /** @param {ReturnType<import("./characters.js").characterOf>} character */
  constructor(character, seed = 0) {
    this.def = character.def;
    this.rig = character.rig;
    this.moves = movesOf(character.def);
    this.seed = seed * 1.7;

    this.model = new THREE.Group();
    this.model.scale.setScalar(character.def.size ?? 1);
    this.bones = {};
    for (const [name, { parent, at }] of Object.entries(character.rig)) {
      const bone = new THREE.Bone();
      const from = parent ? character.rig[parent].at : [0, 0, 0];
      bone.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
      // 腕は「ひねり → 上げ下げ → 開き」の順のほうが、胴のひねりを打ち消しやすい
      if (/^(arm|root|neck)/.test(name)) bone.rotation.order = "YXZ";
      (parent ? this.bones[parent] : this.model).add(bone);
      this.bones[name] = bone;
    }
    const at = (name) => character.rig[name]?.at;
    this.hipsY = at("hips")[1];
    this.petY = at("pet") ? at("pet")[1] - at("chest")[1] : 0;

    this.skeleton = new THREE.Skeleton(Object.values(this.bones), character.inverses);
    this.material = toonMaterial();
    this.outline = outlineMaterial();
    for (const [geometry, material] of [
      [character.geometry, this.material],
      [character.outline, this.outline],
    ]) {
      const mesh = new THREE.SkinnedMesh(geometry, material);
      mesh.bind(this.skeleton, new THREE.Matrix4());
      mesh.frustumCulled = false; // 盤はいつも画面に収まっている
      mesh.castShadow = material === this.material;
      mesh.raycast = () => {}; // 当たり判定は UnitView の簡単な筒で取る
      this.model.add(mesh);
    }

    this.cur = {};
    this.act = null;
    this.turn = 0;
    /** 首だけで狙う角度。体ごとは回らない大きなコマが使う */
    this.aim = 0;
    this.aimNow = 0;
    this.pain = 0;
    this.stunned = 0;
    this.blinkIn = 1 + Math.random() * 4;
    this.cheering = false;
    this.smiling = 0;
    this.brow = 0;
  }

  dispose() {
    this.skeleton.dispose();
    this.material.dispose();
    this.outline.dispose();
  }

  // ------------------------------------------------------------ きっかけ

  _start(clip, { wind, rec, kind }) {
    this.act = { clip, kind, wind, rec, t: -wind, fresh: true };
  }

  /**
   * 次の攻撃まで remaining 秒。振りかぶりを、当たる時刻に合わせて進める。
   * 毎フレーム呼ばれているあいだだけ続き、呼ばれなくなったら構えに戻る。
   */
  windUp(remaining, interval) {
    const a = this.act;
    if (a?.kind === "attack" && a.t < 0) {
      a.t = -Math.min(remaining, a.wind);
      a.fresh = true;
      return;
    }
    if (a) return; // 前の動きの途中
    const clip = this.moves.attack[this.turn % this.moves.attack.length];
    const wind = Math.min(clip.wind, interval * 0.45);
    if (remaining > wind) return;
    this._start(clip, { wind, rec: Math.min(clip.rec, interval * 0.5), kind: "attack" });
    this.act.t = -remaining;
  }

  /** 攻撃が当たった */
  strike(interval) {
    const a = this.act;
    if (a?.kind !== "attack" || a.t >= 0) {
      // 振りかぶる間がなかった（着いてすぐ殴るなど）。ごく短く溜めてから出す
      const clip = this.moves.attack[this.turn % this.moves.attack.length];
      this._start(clip, { wind: 0.08, rec: Math.min(clip.rec, interval * 0.5), kind: "hit" });
    } else {
      a.t = 0;
      a.kind = "hit";
    }
    this.turn++;
    return this.turn % 2 === 1; // 左右どちらの振りだったか（軌跡の向きに使う）
  }

  castSkill() {
    const clip = this.moves.skill[0];
    // 効果はすぐに出るので、溜めは短く切り上げる
    this._start(clip, { wind: Math.min(clip.wind, 0.12), rec: clip.rec, kind: "skill" });
  }

  /** 跳躍スキル。着地するまでのあいだを溜めに使う */
  landIn(seconds) {
    const a = this.act;
    if (a?.kind !== "skill") return;
    a.wind = seconds;
    a.t = -seconds;
  }

  hurt() {
    this.pain = 1;
  }

  stun(seconds) {
    this.stunned = Math.max(this.stunned, seconds);
    this.act = null;
  }

  /** しばらく笑顔を見せる */
  smile(seconds) {
    this.smiling = seconds;
  }

  // ------------------------------------------------------------ 毎フレーム

  /**
   * @param {{phase:number, leap:boolean}|null} walk 移動中なら、その進み具合（0〜1）
   * @param {number} fall 倒れ具合（0〜1）
   */
  update(dt, elapsed, { walk = null, fall = 0 } = {}) {
    const { stance } = this.moves;
    const time = elapsed + this.seed;
    const { beast, giant } = this.def;
    const pose = { ...stance };
    const add = (ch, v) => (pose[ch] = (pose[ch] ?? 0) + v);
    this.stunned = Math.max(0, this.stunned - dt);
    this.pain = Math.max(0, this.pain - dt / 0.26);

    // --- 待機。呼吸と、武器・尻尾・布の揺れ
    const breath = Math.sin(time * 2.4);
    add("low", 0.006 - breath * 0.006);
    add("chest.x", breath * 0.025);
    add("head.x", (beast ? 0 : -0.08) - breath * 0.02);
    add("head.z", Math.sin(time * 0.9) * 0.035);
    add("cape.x", 0.1 + Math.sin(time * 1.9) * 0.06);
    if (giant) {
      // 重い体は、首・尾・翼がゆったりと遅れて揺れる
      add("neck.x", Math.sin(time * 1.3) * 0.05);
      add("head.x", -0.2); // 見下ろすカメラに、顔が見えるように
      add("neck.y", Math.sin(time * 0.7) * 0.09);
      add("nape.x", Math.sin(time * 1.3 - 0.7) * 0.05);
      add("tail.y", Math.sin(time * 1.1) * 0.12);
      add("tailTip.y", Math.sin(time * 1.1 - 0.9) * 0.22);
      add("wing", Math.sin(time * 1.5) * 0.07);
      add("tip", Math.sin(time * 1.5 - 0.8) * 0.1);
    } else {
      add("tail.y", Math.sin(time * (beast ? 5 : 2.2)) * (beast ? 0.35 : 0.3));
      add("wing", Math.sin(time * 3.2) * 0.14);
    }
    if (!beast) {
      add("armR.x", breath * 0.03);
      add("armL.x", -breath * 0.03);
      add("wpR", breath * 0.03);
    }

    // --- 移動
    if (walk) {
      const s = Math.sin(walk.phase * TAU);
      if (walk.leap) {
        const air = Math.sin(walk.phase * Math.PI);
        for (const side of ["L", "R"]) add(`leg${side}.x`, (side === "L" ? -0.8 : 0.5) * air);
        if (beast) for (const side of ["L", "R"]) add(`arm${side}.x`, -0.9 * air);
        add("wing", Math.sin(walk.phase * TAU * 1.5) * 0.9);
        add("cape.x", 0.7 * air);
      } else if (beast) {
        for (const [side, k] of [["L", 1], ["R", -1]]) {
          add(`arm${side}.x`, s * 0.75 + k * 0.15);
          add(`leg${side}.x`, -s * 0.75 + k * 0.15);
        }
        add("hips.x", Math.cos(walk.phase * TAU) * 0.1);
        add("up", Math.abs(s) * 0.03);
      } else {
        // 裾の長い服は、足が布を突き抜けないように小股で歩く
        const stride = this.def.gown ? 0.35 : 0.85;
        add("legL.x", s * stride);
        add("legR.x", -s * stride);
        add("armL.x", -s * 0.45);
        add("armR.x", s * 0.25);
        add("hips.y", s * 0.12);
        add("up", Math.abs(s) * 0.045);
      }
      add("chest.x", beast ? 0 : 0.16);
      add("cape.x", 0.45);
    }

    // --- 攻撃・スキル。使う軸だけを上書きする
    const a = this.act;
    if (a) {
      if (a.kind === "attack" && !a.fresh) {
        this.act = null; // 相手が倒れた・離れた
      } else {
        const t = a.t < 0 ? a.t / a.wind : a.t / a.rec;
        for (const ch in a.clip.tracks) pose[ch] = sample(a.clip.tracks[ch], t);
        a.fresh = false;
        if (a.kind !== "attack") a.t += dt;
        if (a.t >= a.rec) {
          this.act = null;
          // 一回転したぶんを巻き戻さずに 0 へ戻す
          if (this.cur["root.y"]) this.cur["root.y"] -= Math.round(this.cur["root.y"] / TAU) * TAU;
        }
      }
    }

    // --- 勝どき
    if (this.cheering && !a) {
      const hop = giant ? 0 : Math.abs(Math.sin(time * 6.5));
      pose.up = (pose.up ?? 0) + hop * 0.2;
      add("head.x", -0.2);
      if (giant) {
        // 首をもたげ、翼を広げて吠える
        const roar = Math.sin(time * 2.4);
        Object.assign(pose, { "neck.x": -0.35, "nape.x": -0.1, "head.x": -0.05 + roar * 0.08, "jaw.x": 0.6 + roar * 0.12 });
        add("wing", 0.35 + roar * 0.2);
      } else if (beast) add("hips.x", -0.2 * hop);
      else {
        Object.assign(pose, { "armR.x": -2.6, "armR.z": -0.45, "foreR.x": -0.2, wpR: -1.6 });
        Object.assign(pose, { "armL.x": -2.5, "armL.z": 0.5, "foreL.x": -0.2 });
      }
      add("wing", hop * 0.5);
    }

    // --- 被弾・スタン・退場
    if (this.pain > 0) {
      const p = this.pain * (a ? 0.35 : 1) * (giant ? 0.25 : 1);
      add(beast ? "hips.x" : "chest.x", -0.32 * p);
      add("head.x", -0.3 * p);
      add("fwd", -0.07 * p);
    }
    if (this.stunned > 0) {
      add("chest.z", Math.sin(time * 5) * 0.16);
      add("head.x", 0.35);
      add("head.z", Math.sin(time * 5 + 1) * 0.3);
      if (!beast) Object.assign(pose, { "armR.x": -0.1, "armL.x": -0.1, "foreR.x": -0.2, "foreL.x": -0.2 });
    }
    if (fall > 0) {
      const k = Math.min(1, fall * 1.6);
      if (giant) {
        // 横倒しにはせず、その場に崩れ落ちる
        for (const [ch, v] of Object.entries({ "neck.x": 0.95, "nape.x": 0.25, "head.x": -0.35, wing: -0.75, tip: -0.7, low: 0.09, "root.z": 0.12, "legR.z": -0.5, "armL.z": 0.5, "armR.z": -0.5 })) add(ch, v * k * k);
      } else if (beast) add("root.z", 1.45 * k * k);
      else {
        add("root.x", -1.45 * k * k);
        add("armR.z", -0.9 * k);
        add("armL.z", 0.9 * k);
      }
      add("legL.x", -0.4 * k);
      if (!giant) add("up", Math.sin(Math.min(1, fall * 1.6) * Math.PI) * 0.16 + (beast ? 0.1 : 0.07) * k);
    }

    // 目標の姿勢へ寄せる。攻撃中は遅れないように強く寄せる
    const rate = 1 - Math.exp(-dt * (a || fall > 0 ? 60 : walk ? 32 : 14));
    const cur = this.cur;
    for (const ch in cur) if (!(ch in pose)) pose[ch] = 0;
    for (const ch in pose) cur[ch] = (cur[ch] ?? pose[ch]) + (pose[ch] - (cur[ch] ?? pose[ch])) * rate;
    this.aimNow += (this.aim - this.aimNow) * (1 - Math.exp(-dt * 9));
    this._apply(cur, elapsed);
    this._express(dt, fall);
  }

  _apply(c, elapsed) {
    const { bones } = this;
    for (const name in bones) {
      bones[name].rotation.set(c[`${name}.x`] ?? 0, c[`${name}.y`] ?? 0, c[`${name}.z`] ?? 0);
    }
    bones.root.position.set(0, c.up ?? 0, (c.fwd ?? 0) * STEP_IN);
    bones.hips.position.y = this.hipsY - (c.low ?? 0);
    // 武器の傾きは体から見た角度で書いてあるので、腕の曲がりぶんを手首で戻す
    for (const s of ["L", "R"]) {
      const w = c[`wp${s}`];
      if (w !== undefined) bones[`hand${s}`].rotation.x = w - (c[`arm${s}.x`] ?? 0) - (c[`fore${s}.x`] ?? 0);
    }
    bones.wingL.rotation.z += c.wing ?? 0;
    bones.wingR.rotation.z -= c.wing ?? 0;
    if (this.def.giant) {
      bones.neck.rotation.y += this.aimNow;
      bones.tipL.rotation.z += c.tip ?? 0;
      bones.tipR.rotation.z -= c.tip ?? 0;
    }
    if (bones.string) {
      bones.string.position.y = c.draw ?? 0;
      bones.arrow.scale.setScalar(Math.max(0.001, c.arrow ?? 0));
    }
    if (bones.pet) {
      bones.pet.position.y = this.petY + Math.sin((elapsed + this.seed) * 2.6) * 0.035 + (c.up ?? 0);
    }
  }

  /** いまの出来事に合う表情を選び、使う目と口だけを出す */
  _express(dt, fall) {
    this.blinkIn -= dt;
    if (this.blinkIn < -0.1) this.blinkIn = 2 + Math.random() * 3.5;
    this.smiling = Math.max(0, this.smiling - dt);

    const a = this.act;
    // 振りかぶりの後半から、振り切るまで
    const effort = a && a.t > -a.wind * 0.6 && a.t < a.rec * 0.55;
    let mood = "calm";
    if (fall > 0 || this.stunned > 0) mood = "dizzy";
    else if (effort) mood = "shout";
    else if (this.pain > 0.3) mood = "pain";
    else if (this.cheering || this.smiling > 0) mood = "joy";

    const { bones } = this;
    const { eyes, brow } = MOODS[mood];
    const look = eyes === "eyes" && this.blinkIn < 0 ? "shut" : eyes;
    // 縮めた部品は頭の中へ隠れる
    for (const name of FACE_PARTS) bones[name].scale.setScalar(name === look || name === mood ? 1 : 0.001);

    // 眉は、下げて寄せる（勇ましい）〜 上げて開く（困り顔・笑顔）
    this.brow += (brow - this.brow) * (1 - Math.exp(-dt * 26));
    for (const [side, k] of [["L", 1], ["R", -1]]) {
      const bone = bones[`brow${side}`];
      const { at } = this.rig[`brow${side}`];
      const { at: head } = this.rig.head;
      const lift = this.brow > 0 ? -0.007 * this.brow : -0.014 * this.brow;
      bone.rotation.z = k * 0.3 * this.brow;
      // 頭が丸いぶん、下げるときは前へ、上げるときは奥へ
      bone.position.set(at[0] - head[0], at[1] - head[1] + lift, at[2] - head[2] - lift * 0.4);
    }
  }

  /**
   * 骨に付いた点のワールド座標。握った向き（+Y が切っ先）で指定する。
   * 弾を武器の先から出すのに使う。
   */
  pointOn(bone, [x, y, z], out = new THREE.Vector3()) {
    const b = this.bones[bone];
    b.updateWorldMatrix(true, false);
    if (/^hand/.test(bone)) out.set(x, -z, y);
    else out.set(x, y, z);
    return out.applyMatrix4(b.matrixWorld);
  }
}
