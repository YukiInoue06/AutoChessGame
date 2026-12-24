/**
 * 全27体（ゴーレム含む）のトゥーン調キャラクター。
 *
 * 外部モデルは使わず、sculpt.js の部品を骨に貼り付けて作る。
 * 頭を大きくした2頭身で、帽子・武器・マントの形と、ユニット固有色の衣装で見分ける。
 * 原点は足元、+Z が正面。+X がキャラクターの左手側。
 *
 * 動きは motion.js が付ける。ここでは「どの動きを使うか」だけを選ぶ。
 */

import * as THREE from "three";
import { colorOf } from "../core/units.js";
import { faceBones, skull, flatFace, drawEyes, drawBrows, drawMouths, drawCheeks, drawNose } from "./faces.js";
import { Sculpt, ball, rbox, tube, lathe, cone, cyl, ring, gem, plate, cloth } from "./sculpt.js";

const SKIN = 0xffd9b8;
const TAN = 0xd99a6c;
const WHITE = 0xf7f3ea;
const GOLD = 0xf2b632;
const STEEL = 0xc9d4e2;
const IRON = 0x76839a;
const LEATHER = 0x7c4f2e;
const WOOD = 0x8d5c33;
const DARK = 0x2c2836;

/** 左右ひとそろい。[骨の名前の末尾, 向き] */
const SIDES = [
  ["L", 1],
  ["R", -1],
];

const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
const lighter = (c, t = 0.35) => mix(c, 0xffffff, t);
const darker = (c, t = 0.35) => mix(c, 0x140c24, t);
/** 左手側で描いた輪郭を、右手側へ裏返す */
const mirror = (points, k) => points.map(([x, y]) => [x * k, y]);

// ---------------------------------------------------------------- 骨組み

function humanRig({ leg = 0.2, torso = 0.2, wide = 0, extra = {} } = {}) {
  const hip = leg + 0.02;
  const sh = hip + torso;
  const x = 0.128 + wide;
  const rig = {
    root: { parent: null, at: [0, 0, 0] },
    hips: { parent: "root", at: [0, hip, 0] },
    chest: { parent: "hips", at: [0, hip + 0.05, 0] },
    head: { parent: "chest", at: [0, sh + 0.02, 0] },
    ...faceBones([0, sh + 0.17, 0]),
    cape: { parent: "chest", at: [0, sh, -0.1] },
    tail: { parent: "hips", at: [0, hip, -0.09] },
  };
  for (const [s, k] of SIDES) {
    rig[`arm${s}`] = { parent: "chest", at: [k * x, sh - 0.03, 0] };
    rig[`fore${s}`] = { parent: `arm${s}`, at: [k * (x + 0.03), sh - 0.135, 0] };
    rig[`hand${s}`] = { parent: `fore${s}`, at: [k * (x + 0.035), sh - 0.245, 0] };
    rig[`leg${s}`] = { parent: "root", at: [k * (0.07 + wide * 0.5), hip, 0] };
    rig[`wing${s}`] = { parent: "chest", at: [k * 0.06, sh - 0.03, -0.1] };
  }
  return Object.assign(rig, extra);
}

function beastRig({ leg = 0.2, len = 0.34, head = [0, 0.16, 0.13], wide = 0.09 } = {}) {
  const y = leg + 0.08;
  const front = len / 2 - 0.03;
  const at = [0, y + head[1], front + head[2]];
  const rig = {
    root: { parent: null, at: [0, 0, 0] },
    hips: { parent: "root", at: [0, y, -front] },
    chest: { parent: "hips", at: [0, y, front] },
    head: { parent: "chest", at },
    ...faceBones(at, [0.07, 0.07, 0.12]),
    jaw: { parent: "head", at: [0, at[1] - 0.05, at[2] + 0.06] },
    tail: { parent: "hips", at: [0, y + 0.05, -len / 2 - 0.02] },
  };
  for (const [s, k] of SIDES) {
    rig[`arm${s}`] = { parent: "chest", at: [k * wide, y - 0.02, front] };
    rig[`leg${s}`] = { parent: "hips", at: [k * wide, y - 0.02, -front] };
    rig[`wing${s}`] = { parent: "chest", at: [k * 0.06, y + 0.1, front - 0.08] };
  }
  return rig;
}

// ---------------------------------------------------------------- 体

/** 顔の中心の高さ（頭の骨から） */
const FACE_Y = 0.15;
const HEAD = skull(0.19, 0.18, 0.178);

/**
 * 頭と顔。表情のもとになる目つき・眉・口の形をキャラクターごとに選ぶ。
 * @param {{skin?:number, blush?:boolean, ear?:"round"|"elf"|null, eye?:object,
 *          brow?:number|null, brows?:object, mouth?:object|null}} o
 *   eye / brows / mouth の中身は faces.js。mouth が null なら口を描かない（ひげなどで隠れるとき）
 */
function face(s, { skin = SKIN, blush = true, ear = "round", eye = {}, brow = null, brows = {}, mouth = {} } = {}) {
  s.add(HEAD.geometry(), "head", skin, [0, FACE_Y, 0]);
  drawEyes(s, HEAD, eye);
  if (brow !== null) drawBrows(s, HEAD, brow, brows);
  if (mouth) drawMouths(s, HEAD, mouth);
  drawNose(s, HEAD, skin);
  if (blush) drawCheeks(s, HEAD, skin);
  for (const [, k] of SIDES) {
    if (ear === "round") s.add(ball(0.034, 0.042, 0.022), "head", skin, [k * 0.186, 0.14, 0]);
    if (ear === "elf") {
      s.add(tube([[0, 0, 0], [k * 0.06, 0.03, -0.02], [k * 0.13, 0.07, -0.05]], [0.034, 0.024, 0.004], { flat: 0.6 }), "head", skin, [k * 0.172, 0.13, 0]);
    }
  }
}

/** 暗い奥で光るだけの目。面を閉じた兜と、石のゴーレム */
const lampEyes = (s, z, color, { x = 0.056, w = 0.024, h = 0.02, y = -0.005, slant = 0 } = {}) =>
  drawEyes(s, flatFace(z), { x, y, w, h, slant, lid: 0.02, lamp: color });

const VISOR_LAMP = { mine: 0x7fe6ff, foe: 0xff4a30 };
const RUNE_LAMP = { mine: 0x6af0e0, foe: 0xff5a3a };

/** 口ひげと、口の下から垂れるあごひげ。口は隠さない */
function beard(s, color, { len = 0.15, wide = 0.074, curl = 0.012 } = {}) {
  s.add(tube([[0, -0.012, 0.12], [0, -0.02 - len * 0.35, 0.15], [0, -0.012 - len, 0.115]], [wide, wide * 0.95, 0.012], { seg: 12, steps: 7, flat: 1.25 }), "head", color);
  for (const [, k] of SIDES) {
    s.add(tube([[k * 0.18, 0.115, 0.02], [k * 0.155, 0.032, 0.078], [k * 0.06, -0.012, 0.124]], [0.022, 0.038, 0.046], { seg: 8, steps: 6 }), "head", color);
    if (curl !== null) {
      s.add(tube([[k * 0.004, 0.103, 0.172], [k * 0.045, 0.096, 0.174], [k * 0.092, 0.098 + curl, 0.156]], [0.014, 0.018, 0.004], { seg: 7, steps: 6 }), "head", color);
    }
  }
}

/** 髪。頭より一回り大きい球を後ろへずらしてかぶせ、前髪の束を足す */
function hair(s, color, { fringe = 5, back = 0, spiky = false } = {}) {
  s.add(ball(0.2, 0.19, 0.187, 26), "head", color, [0, 0.178, -0.03]);
  for (let i = 0; i < fringe; i++) {
    const t = fringe > 1 ? i / (fringe - 1) - 0.5 : 0;
    const x = t * 0.27;
    const z = Math.sqrt(Math.max(0, 0.034 - x * x));
    s.add(tube([[x * 0.6, 0.33, 0.07], [x, 0.29, z - 0.008], [x * 1.14, 0.236 + Math.abs(t) * -0.1, z + 0.008]], [0.045, 0.04, 0.008], { seg: 6 }), "head", color);
  }
  if (back) {
    // うしろ髪。頭の動きに少し遅れてなびく
    s.add(cloth((u, v) => {
      const a = (u - 0.5) * (2.7 - v * 0.7);
      const r = 0.188 - v * v * 0.05;
      // 毛先は房ごとに長さを変えて、すぼめる
      const tip = back * (1 + (Math.cos((u - 0.5) * Math.PI * 6) * 0.13 - Math.abs(u - 0.5) * 0.5) * v);
      return [Math.sin(a) * r, 0.16 - v * tip, -Math.cos(a) * r - v * 0.035];
    }, 12, 4, 0.05), { from: "head", to: "cape", weight: (x, y) => (0.05 - y) * 2.2 }, color);
  }
  if (spiky) {
    for (const [x, y, z, l] of [[0, 0.35, -0.06, 0.13], [0.1, 0.32, -0.08, 0.12], [-0.1, 0.32, -0.08, 0.12], [0.16, 0.23, -0.1, 0.12], [-0.16, 0.23, -0.1, 0.12], [0, 0.25, -0.19, 0.13], [0.09, 0.16, -0.18, 0.11], [-0.09, 0.16, -0.18, 0.11]]) {
      const dir = new THREE.Vector3(x, y - 0.16, z).normalize().multiplyScalar(l);
      s.add(tube([[0, 0, 0], [dir.x * 0.6, dir.y * 0.6 + 0.01, dir.z * 0.6], [dir.x, dir.y + 0.03, dir.z]], [0.062, 0.04, 0.005], { seg: 6 }), "head", color, [x * 0.8, y * 0.92, z * 0.8]);
    }
  }
}

/** 胴・手足。robe を渡すと足元まで隠れるローブになる */
function body(s, o) {
  const { top, pants = DARK, boots = LEATHER, sleeve = top, glove = SKIN, belt = LEATHER } = o;
  const { trim = null, robe = null, tunic = null, fat = 0, pads = null, padSize = 1 } = o;
  const hip = s.rig.hips.at[1];
  const torso = s.rig.head.at[1] - 0.02 - hip;
  const w = 1 + fat;

  // 胴
  s.add(lathe([[0, -0.09], [0.1, -0.085], [0.116, -0.04], [0.105, 0.02], [0.122, torso * 0.55], [0.105, torso - 0.07], [0.055, torso - 0.03], [0, torso - 0.03]]).scale(w, 1, w * 0.86), "chest", top);
  if (belt !== null) s.add(ring(0.112, 0.018).rotateX(Math.PI / 2).scale(w, 1, w * 0.88), "hips", belt, [0, 0.03, 0]);
  if (belt !== null) s.add(rbox(0.048, 0.042, 0.02), "hips", GOLD, [0, 0.03, 0.108 * w]);

  for (const [n, k] of SIDES) {
    // 脚と靴
    const leg = hip - 0.02;
    s.add(tube([[0, 0, 0], [0, -leg * 0.5, 0], [0, -leg + 0.03, 0]], [0.06 * w, 0.054 * w, 0.048 * w]), `leg${n}`, robe ? darker(robe, 0.5) : pants);
    s.add(ball(0.058 * w, 0.05, 0.082 * w), `leg${n}`, boots, [0, -leg + 0.025, 0.02]);
    // 腕。二の腕・前腕・手
    s.add(tube([[0, 0, 0], [k * 0.018, -0.055, 0], [k * 0.03, -0.105, 0]], [0.05 * w, 0.046 * w, 0.042 * w]), `arm${n}`, sleeve);
    s.add(tube([[0, 0, 0], [k * 0.003, -0.05, 0], [k * 0.005, -0.09, 0]], robe ? [0.044, 0.052, 0.066] : [0.043 * w, 0.042 * w, 0.04 * w]), `fore${n}`, sleeve);
    s.add(ball(0.047 * w), `hand${n}`, glove);
    if (trim !== null) s.add(ring(robe ? 0.06 : 0.042 * w, 0.013, 12).rotateX(Math.PI / 2), `hand${n}`, trim, [0, 0.03, 0]);
    if (pads !== null) {
      s.add(ball(0.085 * padSize, 0.07 * padSize, 0.085 * padSize), `arm${n}`, pads, [k * 0.012, 0.02, 0]);
      if (trim !== null) s.add(ring(0.078 * padSize, 0.012, 14).rotateX(Math.PI / 2), `arm${n}`, trim, [k * 0.012, 0.0, 0], { rot: [0, 0, k * 0.25] });
    }
  }

  if (robe !== null) {
    const h = hip - 0.02;
    s.add(lathe([[0.1, 0.05], [0.125, 0.0], [0.16, -h * 0.5], [0.205, -h], [0.17, -h], [0.09, 0]], 18), "hips", robe);
    if (trim !== null) s.add(ring(0.2, 0.018, 20).rotateX(Math.PI / 2), "hips", trim, [0, -h + 0.012, 0]);
  }
  if (tunic !== null) {
    s.add(lathe([[0.1, 0.05], [0.125, 0.0], [0.165, -0.1], [0.15, -0.105], [0.09, 0]], 16).scale(w, 1, w * 0.95), "hips", tunic);
  }
}

/** マント。上は肩に留まり、裾が cape の骨でなびく */
function cape(s, color, { width = 0.16, len = 0.34, lining = null, collar = null } = {}) {
  const swing = { from: "chest", to: "cape", weight: (x, y) => (0.13 - y) * 3.6 };
  const top = s.rig.cape.at[1] - s.rig.chest.at[1];
  const sheet = (off, grow) => (u, v) => {
    const a = (u - 0.5) * (1.9 + v * 0.35);
    const r = width * (0.82 + v * 0.75) + grow;
    const wave = Math.sin(u * Math.PI * 4) * 0.012 * v;
    return [Math.sin(a) * r, top - v * len, -Math.cos(a) * r * 0.72 - 0.01 + wave + off];
  };
  s.add(cloth(sheet(0, 0), 10, 5, 0.016), swing, color);
  if (lining !== null) s.add(cloth(sheet(0.012, -0.004), 10, 5, 0.01), swing, lining, [0, 0, 0], { line: false });
  if (collar !== null) s.add(ring(0.105, 0.036, 16).rotateX(Math.PI / 2).scale(1.15, 1, 1), "chest", collar, [0, top - 0.005, -0.01]);
}

// ---------------------------------------------------------------- かぶりもの

/** 顔の出る兜。頭の後ろ半分と額を覆う */
function helmet(s, color, { trim = GOLD, visor = false } = {}) {
  s.add(ball(0.212, 0.2, 0.2, 28), "head", color, [0, 0.182, -0.028]);
  s.add(ring(0.196, 0.018, 22).scale(1, 0.96, 1), "head", trim, [0, 0.215, 0.012], { rot: [Math.PI / 2 - 0.42, 0, 0] });
  if (visor) {
    // 面を閉じた兜。暗い隙間の奥で目だけが光る
    s.add(ball(0.2, 0.178, 0.19), "head", color, [0, 0.135, 0.006]);
    s.add(rbox(0.25, 0.07, 0.05, 0.02), "head", 0x120e1a, [0, 0.15, 0.17], { line: false });
    lampEyes(s, 0.197, VISOR_LAMP, { slant: 0.25 });
    s.add(rbox(0.026, 0.12, 0.03, 0.01), "head", trim, [0, 0.09, 0.19]);
  }
}

function crown(s, color, { y = 0.33, r = 0.115, points = 6, h = 0.075, jewel = 0xe23c5a } = {}) {
  s.add(lathe([[r * 0.9, -0.03], [r, -0.03], [r * 1.08, 0.03], [r * 0.98, 0.03], [r * 0.9, -0.03]], 18), "head", color, [0, y, -0.01]);
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const x = Math.sin(a) * r * 1.04;
    const z = Math.cos(a) * r * 1.04;
    s.add(cone(0.028, h, 5), "head", color, [x, y + 0.02 + h / 2, z - 0.01]);
    s.add(ball(0.016), "head", i % 2 ? WHITE : jewel, [x, y + 0.025 + h, z - 0.01], { line: false });
  }
}

/** 曲がった角 */
function horns(s, color, { r = 0.04, size = 1, x = 0.12, y = 0.27, curl = 0.4 } = {}) {
  for (const [, k] of SIDES) {
    s.add(tube([[0, 0, 0], [k * 0.07 * size, 0.045 * size, -0.02], [k * 0.1 * size, 0.12 * size, 0], [k * (0.1 - curl * 0.1) * size, 0.2 * size, 0.03]], [r, r * 0.82, r * 0.5, 0.004]), "head", color, [k * x, y, -0.01]);
  }
}

function hood(s, color, { trim = null, peak = 0 } = {}) {
  s.add(ball(0.222, 0.212, 0.208, 28), "head", color, [0, 0.17, -0.035]);
  if (trim !== null) s.add(ring(0.19, 0.02, 22).scale(1, 0.98, 1), "head", trim, [0, 0.175, 0.062], { rot: [-0.16, 0, 0] });
  if (peak) s.add(tube([[0, 0.3, -0.08], [0, 0.36, -0.17], [0, 0.31, -0.17 - peak]], [0.12, 0.075, 0.008]), "head", color);
  // 肩にかかる裾
  s.add(lathe([[0.09, 0.05], [0.16, -0.01], [0.175, -0.05], [0.1, -0.02]], 16), "chest", color, [0, s.rig.cape.at[1] - s.rig.chest.at[1] + 0.005, 0]);
}

// ---------------------------------------------------------------- 武器

const BLADE = (len, w) => [[-w * 0.42, 0], [-w * 0.5, len * 0.72], [0, len], [w * 0.5, len * 0.72], [w * 0.42, 0]];

function sword(s, bone, { len = 0.4, w = 0.075, blade = STEEL, guard = GOLD, grip = LEATHER, gemColor = null } = {}) {
  s.held(plate(BLADE(len, w), 0.03, 0.012), bone, blade, [0, 0.07, 0]);
  s.held(rbox(w * 0.2, len * 0.62, 0.036, 0.006), bone, lighter(blade, 0.6), [0, 0.09 + len * 0.31, 0], { line: false });
  s.held(rbox(w * 2.3, 0.034, 0.045, 0.012), bone, guard, [0, 0.055, 0]);
  s.held(cyl(0.017, 0.017, 0.12, 8), bone, grip, [0, -0.01, 0]);
  s.held(ball(0.026), bone, guard, [0, -0.075, 0]);
  if (gemColor !== null) s.held(ball(0.02), bone, gemColor, [0, 0.058, 0.02], { glow: 0.6, line: false });
}

function shield(s, { color, trim = GOLD, shape = "kite", size = 1, emblem = WHITE } = {}) {
  const at = [0.055, 0.01, 0.045];
  const rot = [0, 0.55, 0];
  const put = (geo, c, z, opts = {}) =>
    s.held(geo.translate(0, 0, z), "handL", c, at, { rot, scale: size, ...opts });
  if (shape === "round") {
    put(cyl(0.15, 0.16, 0.03, 20).rotateX(Math.PI / 2), color, 0);
    put(ring(0.15, 0.018, 22), trim, 0.008);
    put(ball(0.045, 0.045, 0.03), trim, 0.02);
  } else {
    const k = shape === "tower" ? [[-0.14, 0.2], [0, 0.23], [0.14, 0.2], [0.14, -0.2], [0, -0.24], [-0.14, -0.2]] : [[-0.14, 0.16], [0, 0.2], [0.14, 0.16], [0.13, -0.04], [0, -0.24], [-0.13, -0.04]];
    put(plate(k.map(([x, y]) => [x * 1.13, y * 1.1]), 0.03, 0.01), trim, 0);
    put(plate(k, 0.03, 0.01), color, 0.014);
    put(rbox(0.035, 0.24, 0.02, 0.008), emblem, 0.034, { line: false });
    put(rbox(0.16, 0.035, 0.02, 0.008), emblem, 0.034, { line: false });
  }
}

/** 長い柄。握りの位置が原点 */
function pole(s, color, { bone = "handR", up = 0.42, down = 0.26, r = 0.016 } = {}) {
  s.held(cyl(r, r, up + down, 8), bone, color, [0, (up - down) / 2, 0]);
  s.held(ball(r * 1.6), bone, GOLD, [0, -down, 0]);
}

const spearHead = (s, y, color, k = 1) =>
  s.held(plate([[0, 0.17 * k], [0.045 * k, 0.05 * k], [0.02 * k, 0], [-0.02 * k, 0], [-0.045 * k, 0.05 * k]], 0.034, 0.013), "handR", color, [0, y, 0]);

/** 杖の先の光る玉 */
function orb(s, y, color, r = 0.05) {
  s.held(ball(r, r, r, 14), "handR", color, [0, y, 0], { glow: 0.85 });
}

/** コウモリの翼 */
function batWings(s, color, bone, { size = 1 } = {}) {
  for (const [n, k] of SIDES) {
    const pts = [[0, 0.02], [0.1, 0.16], [0.3, 0.2], [0.33, 0.02], [0.26, 0.05], [0.22, -0.07], [0.15, 0.0], [0.08, -0.1]];
    s.add(plate(mirror(pts, k), 0.016, 0.005), `wing${n}`, color, [0, 0, -0.01], { rot: [0.1, k * 0.35, 0], scale: size });
    s.add(tube([[0, 0.02, 0], [k * 0.1, 0.165, 0], [k * 0.31, 0.205, 0]], [0.018, 0.016, 0.005], { seg: 6 }), `wing${n}`, bone, [0, 0, -0.004], { rot: [0.1, k * 0.35, 0], scale: size });
  }
}

function devilTail(s, color, tip) {
  s.add(tube([[0, 0, 0], [0, -0.07, -0.1], [0, 0.02, -0.2], [0, 0.14, -0.21]], [0.024, 0.02, 0.016, 0.012], { seg: 6 }), "tail", color);
  s.add(plate([[0, 0.08], [0.05, 0], [0, 0.018], [-0.05, 0]], 0.022, 0.006), "tail", tip, [0, 0.13, -0.21]);
}

/** 牙や爪 */
const fang = (r = 0.012, h = 0.035) => cone(r, h, 5).rotateX(Math.PI);

// ---------------------------------------------------------------- 獣の体

function beastBody(s, o) {
  const { fur, belly = lighter(fur), paw = darker(fur, 0.25), girth = 0.13, haunch = girth, leg = 0.055, mane = null } = o;
  const front = s.rig.chest.at;
  const back = s.rig.hips.at;
  const len = front[2] - back[2];
  const spine = { from: "hips", to: "chest", weight: (x, y, z) => (z - len * 0.25) / (len * 0.5) };
  s.add(tube([[0, 0.02, -0.05], [0, 0.03, len * 0.5], [0, 0.03, len + 0.05]], [haunch, (haunch + girth) * 0.47, girth], { seg: 12, steps: 8 }), spine, fur);
  s.add(ball(girth * 0.72, girth * 0.6, len * 0.62), spine, belly, [0, -0.045, len * 0.5], { line: false });
  if (mane !== null) s.add(ball(girth * 1.16, girth * 1.12, girth * 0.9), "chest", mane, [0, 0.05, 0.03]);
  for (const [n, k] of SIDES) {
    for (const bone of [`arm${n}`, `leg${n}`]) {
      const h = s.rig[bone].at[1];
      s.add(tube([[0, 0.03, 0], [0, -h * 0.5, bone[0] === "l" ? -0.015 : 0.005], [0, -h + 0.04, 0]], [leg * 1.35, leg, leg * 0.9]), bone, fur);
      s.add(ball(leg * 1.15, 0.036, leg * 1.5), bone, paw, [0, -h + 0.034, 0.018]);
      s.add(ball(leg * 0.3), bone, WHITE, [k * leg * 0.5, -h + 0.026, leg * 1.35], { line: false });
      s.add(ball(leg * 0.3), bone, WHITE, [-k * leg * 0.5, -h + 0.026, leg * 1.35], { line: false });
    }
  }
}

// ---------------------------------------------------------------- 27体

/**
 * attack: 通常攻撃の動き / skill: スキルの動き / stance: 構え（motion.js）
 * shot:   飛ばすものの形と色（遠距離）
 * trail:  斬撃の軌跡（近接）。null なら出さない
 * gown:   裾の長い服か（歩幅を小さくする）
 * muzzle: 弾が出る場所。[骨, 握った向きでの位置]
 */
const CHARACTERS = {
  // ------------------------------------------------------------ チェス
  pawn: {
    attack: "thrust", skill: "raise", stance: "spear", trail: "stab",
    make(s, c) {
      face(s, { eye: { iris: 0x8a5426, lid: 0.03 }, brow: 0x6b4a33, brows: { tilt: 0.2 } });
      // ポーンの丸い頭を、そのまま兜にする
      helmet(s, lighter(c, 0.15), { trim: GOLD });
      s.add(ball(0.05), "head", GOLD, [0, 0.4, -0.03]);
      body(s, { top: c, tunic: WHITE, pants: darker(c), sleeve: WHITE, glove: LEATHER, pads: lighter(c, 0.15), trim: GOLD });
      pole(s, WOOD);
      spearHead(s, 0.42, STEEL);
      shield(s, { color: c, shape: "round", size: 0.88 });
    },
  },

  knight: {
    attack: "slash", skill: "leapCut", stance: "sword", trail: "cut",
    rig: { leg: 0.22 },
    make(s, c) {
      face(s, { eye: { iris: 0x2f6fb8, slant: 0.16, lid: 0.1 }, brow: DARK, brows: { tilt: 0.42 }, mouth: { shape: "flat" } });
      // 馬の頭をかたどった兜
      const coat = lighter(c, 0.25);
      s.add(ball(0.21, 0.2, 0.2, 28), "head", coat, [0, 0.185, -0.03]);
      s.add(tube([[0, 0.3, 0.02], [0, 0.35, 0.13], [0, 0.29, 0.27]], [0.13, 0.1, 0.075], { seg: 12 }), "head", coat);
      s.add(ball(0.078, 0.062, 0.05), "head", WHITE, [0, 0.28, 0.285]);
      for (const [, k] of SIDES) {
        s.add(ball(0.012), "head", DARK, [k * 0.03, 0.29, 0.332], { line: false });
        s.add(ball(0.02, 0.028, 0.02), "head", DARK, [k * 0.098, 0.365, 0.13], { line: false });
        s.add(cone(0.036, 0.12, 7), "head", coat, [k * 0.075, 0.44, 0.0], { rot: [-0.1, 0, -k * 0.2] });
      }
      // たてがみ
      for (let i = 0; i < 6; i++) {
        const a = -0.35 + i * 0.44;
        s.add(tube([[0, 0, 0], [0, 0.05, -0.05], [0, 0.0, -0.13]], [0.05, 0.045, 0.008], { seg: 6 }), "head", darker(c, 0.35), [0, 0.2 + Math.cos(a) * 0.2, -0.03 - Math.sin(a) * 0.19], { rot: [-a * 0.8, 0, 0] });
      }
      body(s, { top: STEEL, tunic: c, pants: IRON, sleeve: IRON, glove: STEEL, boots: STEEL, pads: STEEL, trim: GOLD });
      cape(s, c, { lining: darker(c) });
      sword(s, "handR", { gemColor: 0xc9a6ff });
      shield(s, { color: c });
    },
  },

  bishop: {
    gown: true, attack: "cast", skill: "raise", stance: "staff", shot: ["holy", 0xffe9a8], muzzle: ["handR", [0, 0.5, 0]],
    make(s, c) {
      face(s, { eye: { iris: 0x5c8f3f, slant: -0.12, lid: 0.12 }, brow: 0xb9a68c, brows: { tilt: -0.12, arch: 0.009 } });
      hair(s, 0xe9dcc0, { fringe: 4 });
      // 司教帽
      const mitre = [[-0.15, -0.02], [-0.17, 0.1], [0, 0.32], [0.17, 0.1], [0.15, -0.02]];
      for (const z of [0.06, -0.1]) {
        s.add(plate(mitre, 0.07, 0.02), "head", WHITE, [0, 0.29, z], { rot: [z > 0 ? -0.14 : 0.14, 0, 0] });
      }
      s.add(lathe([[0.17, -0.03], [0.185, -0.03], [0.185, 0.035], [0.17, 0.035]], 18), "head", c, [0, 0.29, -0.02]);
      s.add(rbox(0.034, 0.17, 0.02, 0.006), "head", GOLD, [0, 0.42, 0.093], { rot: [-0.14, 0, 0], line: false });
      s.add(rbox(0.12, 0.034, 0.02, 0.006), "head", GOLD, [0, 0.43, 0.094], { rot: [-0.14, 0, 0], line: false });
      s.add(rbox(0.034, 0.17, 0.02, 0.006), "head", GOLD, [0, 0.42, -0.133], { rot: [0.14, 0, 0], line: false });
      s.add(rbox(0.12, 0.034, 0.02, 0.006), "head", GOLD, [0, 0.43, -0.134], { rot: [0.14, 0, 0], line: false });
      body(s, { top: WHITE, robe: WHITE, sleeve: c, trim: GOLD, belt: null });
      cape(s, c, { len: 0.3, lining: lighter(c) });
      for (const [, k] of SIDES) s.add(rbox(0.045, 0.3, 0.02, 0.008), "hips", c, [k * 0.045, -0.03, 0.142], { rot: [-0.22, 0, 0] });
      // 先の巻いた杖
      pole(s, GOLD, { up: 0.4 });
      s.held(tube([[0, 0.4, 0], [0, 0.5, 0], [0.07, 0.57, 0], [0.13, 0.5, 0], [0.07, 0.45, 0]], [0.017, 0.018, 0.018, 0.016, 0.012]), "handR", GOLD);
      s.held(ball(0.03), "handR", c, [0.07, 0.51, 0], { glow: 0.8 });
    },
  },

  rook: {
    attack: "smash", skill: "brace", stance: "heavy", trail: "crush", size: 1.06,
    rig: { leg: 0.17, torso: 0.24, wide: 0.05 },
    make(s, c) {
      const stone = mix(c, 0xd8c4a0, 0.45);
      const dark = darker(c, 0.3);
      // 頭がそのまま城塔になっている
      s.add(cyl(0.19, 0.175, 0.26, 18), "head", stone, [0, 0.14, 0]);
      s.add(cyl(0.235, 0.2, 0.07, 18), "head", c, [0, 0.29, 0]);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        s.add(rbox(0.09, 0.09, 0.06, 0.012), "head", stone, [Math.sin(a) * 0.2, 0.36, Math.cos(a) * 0.2], { rot: [0, a, 0] });
      }
      s.add(cyl(0.18, 0.18, 0.01, 18), "head", dark, [0, 0.327, 0], { line: false });
      s.add(rbox(0.24, 0.085, 0.05, 0.02), "head", 0x17110f, [0, 0.16, 0.155], { line: false });
      lampEyes(s, 0.183, VISOR_LAMP, { y: 0.01, w: 0.026, h: 0.028 });
      // 石積みの目地
      for (const [x, y, z, ry] of [[0.12, 0.06, 0.135, 0.72], [-0.13, 0.08, 0.125, -0.8], [0.1, 0.2, -0.155, 2.6], [-0.09, 0.1, -0.158, -2.6], [0, 0.05, -0.18, 0]]) {
        s.add(rbox(0.09, 0.045, 0.02, 0.008), "head", darker(stone, 0.18), [x, y, z], { rot: [0, ry, 0], line: false });
      }
      body(s, { top: c, tunic: dark, pants: dark, sleeve: IRON, glove: stone, boots: stone, pads: stone, padSize: 1.35, trim: GOLD, fat: 0.42 });
      // 城壁を模した大槌
      pole(s, WOOD, { up: 0.36, down: 0.2, r: 0.022 });
      s.held(rbox(0.3, 0.17, 0.17, 0.03), "handR", stone, [0, 0.42, 0]);
      for (const [, k] of SIDES) s.held(rbox(0.04, 0.19, 0.19, 0.012), "handR", GOLD, [k * 0.11, 0.42, 0]);
    },
  },

  queen: {
    gown: true, attack: "cast", skill: "raise", stance: "staff", shot: ["star", 0xff7ac0], muzzle: ["handR", [0, 0.36, 0]],
    rig: { leg: 0.24, torso: 0.19 },
    make(s, c) {
      const hairColor = 0x5a2344;
      face(s, { eye: { iris: 0x8a3fb0, slant: 0.2, lash: 1.5, lid: 0.08 }, brow: hairColor, brows: { tilt: 0.18, arch: 0.01, thick: 0.01 }, mouth: { shape: "smirk", color: 0xb8324a } });
      hair(s, hairColor, { fringe: 5, back: 0.34 });
      crown(s, GOLD, { y: 0.36, r: 0.12, points: 7, h: 0.09, jewel: c });
      for (const [, k] of SIDES) s.add(ball(0.017), "head", GOLD, [k * 0.192, 0.095, 0.02], { line: false });
      body(s, { top: c, sleeve: lighter(c, 0.55), glove: WHITE, belt: GOLD, boots: c });
      // 裾の広がったドレス
      const h = s.rig.hips.at[1];
      s.add(lathe([[0.1, 0.05], [0.14, 0.01], [0.2, -0.09], [0.255, -h + 0.02], [0.22, -h + 0.015], [0.09, 0]], 20), "hips", c);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        s.add(ball(0.05, 0.035, 0.05), "hips", WHITE, [Math.sin(a) * 0.23, -h + 0.03, Math.cos(a) * 0.23]);
      }
      s.add(ring(0.095, 0.03, 16).rotateX(Math.PI / 2), "chest", WHITE, [0, s.rig.cape.at[1] - s.rig.chest.at[1], 0]);
      cape(s, darker(c, 0.25), { len: 0.38, width: 0.15, lining: GOLD });
      pole(s, GOLD, { up: 0.28, down: 0.14, r: 0.015 });
      s.held(plate([[0, -0.06], [0.065, 0.01], [0.055, 0.06], [0.02, 0.065], [0, 0.04], [-0.02, 0.065], [-0.055, 0.06], [-0.065, 0.01]], 0.05, 0.018), "handR", 0xff5aa8, [0, 0.34, 0], { glow: 0.55 });
    },
  },

  king: {
    attack: "smash", skill: "raise", stance: "mace", trail: "crush", size: 1.04,
    rig: { leg: 0.19, torso: 0.22, wide: 0.02 },
    make(s, c) {
      const white = 0xf4ecdc;
      face(s, { eye: { iris: 0x6a4526, lid: 0.13, slant: 0.06 }, brow: darker(white, 0.3), brows: { tilt: 0.3, thick: 0.02, len: 0.037 }, mouth: { shape: "flat" } });
      hair(s, white, { fringe: 0, back: 0.14 });
      beard(s, white, { len: 0.13, wide: 0.084, curl: 0.004 });
      crown(s, GOLD, { y: 0.33, r: 0.15, points: 6, h: 0.08 });
      s.add(ball(0.13, 0.09, 0.13), "head", 0xb3263c, [0, 0.35, -0.01]);
      s.add(rbox(0.034, 0.13, 0.034, 0.008), "head", GOLD, [0, 0.47, -0.01]);
      s.add(rbox(0.1, 0.034, 0.034, 0.008), "head", GOLD, [0, 0.485, -0.01]);
      body(s, { top: c, tunic: mix(c, 0xffffff, 0.3), pants: 0x8a2235, sleeve: 0xb3263c, glove: WHITE, boots: 0x8a2235, trim: WHITE, fat: 0.24 });
      cape(s, 0xb3263c, { len: 0.38, width: 0.2, lining: c, collar: WHITE });
      pole(s, GOLD, { up: 0.3, down: 0.16, r: 0.02 });
      s.held(ball(0.085, 0.085, 0.085, 14), "handR", GOLD, [0, 0.36, 0]);
      s.held(ring(0.086, 0.014).rotateX(Math.PI / 2), "handR", 0xb3263c, [0, 0.36, 0]);
      s.held(rbox(0.028, 0.1, 0.028, 0.006), "handR", GOLD, [0, 0.48, 0]);
      s.held(rbox(0.08, 0.028, 0.028, 0.006), "handR", GOLD, [0, 0.485, 0]);
    },
  },

  // ------------------------------------------------------------ ジョブ
  warrior: {
    attack: "slash", skill: "spin", stance: "sword", trail: "cut",
    make(s, c) {
      face(s, { eye: { iris: 0xb5581e, slant: 0.14, lid: 0.07 }, brow: 0x5d3420, brows: { tilt: 0.45, thick: 0.017 }, mouth: { shape: "grin" } });
      hair(s, 0x8a4b26, { spiky: true });
      s.add(ring(0.193, 0.024, 22).scale(1, 0.96, 1), "head", c, [0, 0.23, -0.008], { rot: [Math.PI / 2 - 0.12, 0, 0] });
      for (const [, k] of SIDES) {
        s.add(tube([[0, 0, 0], [k * 0.03, -0.05, -0.07], [k * 0.05, -0.04, -0.16]], [0.022, 0.026, 0.006], { flat: 0.5, seg: 6 }), "head", c, [k * 0.01, 0.23, -0.2]);
      }
      body(s, { top: c, tunic: darker(c), pants: 0x4b3a3a, sleeve: SKIN, glove: LEATHER, pads: STEEL, trim: GOLD });
      s.add(rbox(0.045, 0.26, 0.02, 0.008), "chest", LEATHER, [0, 0.03, 0.105], { rot: [0, 0, 0.7], line: false });
      sword(s, "handR", { len: 0.42, w: 0.085 });
      shield(s, { color: c, shape: "round" });
    },
  },

  paladin: {
    attack: "slash", skill: "raise", stance: "sword", trail: "cut", size: 1.06,
    rig: { leg: 0.21, torso: 0.22, wide: 0.03 },
    make(s, c) {
      helmet(s, WHITE, { trim: GOLD, visor: true });
      // 羽根飾り
      s.add(tube([[0, 0.38, 0.03], [0, 0.52, -0.05], [0, 0.48, -0.2], [0, 0.3, -0.3]], [0.03, 0.055, 0.055, 0.01], { seg: 8, flat: 0.8 }), "head", c);
      for (const [, k] of SIDES) {
        s.add(plate(mirror([[0, 0], [0.1, 0.05], [0.16, 0.16], [0.05, 0.1]], k), 0.024, 0.008), "head", GOLD, [k * 0.18, 0.19, -0.02], { rot: [0, k * 0.5, 0] });
      }
      body(s, { top: WHITE, tunic: c, pants: STEEL, sleeve: STEEL, glove: WHITE, boots: WHITE, pads: WHITE, padSize: 1.25, trim: GOLD, fat: 0.18 });
      s.add(gem(0.04), "chest", c, [0, 0.07, 0.125], { glow: 0.5 });
      cape(s, c, { len: 0.38, width: 0.19, lining: darker(c) });
      sword(s, "handR", { len: 0.46, w: 0.1, blade: 0xe6f0ff, gemColor: 0x7ec8ff });
      shield(s, { color: c, size: 1.18 });
    },
  },

  archer: {
    attack: "bow", skill: "bow", stance: "bow", shot: ["arrow", 0xffe6a8], muzzle: ["handL", [0, 0, 0.05]],
    bow: true,
    make(s, c) {
      const leaf = darker(c, 0.35);
      face(s, { eye: { iris: 0x3c9a4e, slant: 0.16, lash: 1.2 }, brow: 0xc99a3a, brows: { tilt: 0.2 }, ear: "elf" });
      hair(s, 0xf0c860, { fringe: 5 });
      hood(s, leaf, { peak: 0.1 });
      s.add(tube([[0, 0, 0], [0.03, 0.09, -0.02], [0.02, 0.2, -0.08]], [0.012, 0.028, 0.004], { flat: 0.4, seg: 6 }), "head", 0xffe08a, [0.17, 0.27, -0.03]);
      body(s, { top: c, tunic: leaf, pants: 0x6b5137, sleeve: lighter(c, 0.5), glove: LEATHER, trim: LEATHER });
      // 矢筒
      s.add(cyl(0.055, 0.048, 0.26, 10), "chest", LEATHER, [-0.05, 0.08, -0.15], { rot: [0.1, 0, 0.45] });
      for (const [x, z] of [[-0.12, -0.15], [-0.09, -0.17], [-0.145, -0.175]]) {
        s.add(cone(0.026, 0.07, 4), "chest", 0xff7a5a, [x, 0.235, z], { rot: [0.1, 0, 0.45] });
      }
      // 弓。弦の真ん中は string の骨に引かれる
      s.held(tube([[0, 0.31, -0.1], [0, 0.22, 0.0], [0, 0.08, 0.055], [0, -0.08, 0.055], [0, -0.22, 0.0], [0, -0.31, -0.1]], [0.01, 0.018, 0.024, 0.024, 0.018, 0.01], { seg: 7 }), "handL", WOOD);
      s.held(ring(0.026, 0.01, 10).rotateX(Math.PI / 2), "handL", GOLD, [0, 0.07, 0.055]);
      s.held(ring(0.026, 0.01, 10).rotateX(Math.PI / 2), "handL", GOLD, [0, -0.07, 0.055]);
      s.held(tube([[0, 0.3, -0.1], [0, 0, -0.1], [0, -0.3, -0.1]], [0.006, 0.006], { seg: 4, steps: 2 }), { from: "handL", to: "string", weight: (x, y, z) => 1 - Math.abs(z) / 0.3 }, WHITE, [0, 0, 0], { line: false });
      s.held(cyl(0.01, 0.01, 0.38, 6), "arrow", 0xf5e6c8, [0, 0, 0.09], { rot: [Math.PI / 2, 0, 0] });
      s.held(cone(0.028, 0.07, 5), "arrow", STEEL, [0, 0, 0.3], { rot: [Math.PI / 2, 0, 0] });
      s.held(cone(0.026, 0.07, 4), "arrow", 0xff7a5a, [0, 0, -0.07], { rot: [Math.PI / 2, 0, 0] });
    },
  },

  cleric: {
    gown: true, attack: "cast", skill: "raise", stance: "staff", shot: ["holy", 0x8affd8], muzzle: ["handR", [0, 0.48, 0]],
    make(s, c) {
      face(s, { eye: { iris: 0x2f9aa8, slant: -0.14, lash: 1.3, lid: 0.04 }, brow: 0xd9a25a, brows: { tilt: -0.2, arch: 0.01, thick: 0.01 }, mouth: { w: 0.028 } });
      hair(s, 0xf2c078, { fringe: 5, back: 0.16 });
      // 頭巾
      s.add(ball(0.216, 0.2, 0.2), "head", WHITE, [0, 0.195, -0.045]);
      s.add(ring(0.193, 0.022, 22), "head", c, [0, 0.235, 0.0], { rot: [Math.PI / 2 - 0.55, 0, 0] });
      s.add(cloth((u, v) => {
        const a = (u - 0.5) * 2.3;
        const r = 0.205 + v * 0.03;
        return [Math.sin(a) * r, 0.18 - v * 0.27, -Math.cos(a) * r * 0.95 - 0.03];
      }, 8, 4, 0.02), { from: "head", to: "cape", weight: (x, y) => (0.08 - y) * 2.5 }, WHITE);
      s.add(rbox(0.028, 0.09, 0.016, 0.005), "head", c, [0, 0.33, 0.12], { rot: [-0.8, 0, 0], line: false });
      s.add(rbox(0.075, 0.028, 0.016, 0.005), "head", c, [0, 0.335, 0.115], { rot: [-0.8, 0, 0], line: false });
      body(s, { top: WHITE, robe: WHITE, sleeve: WHITE, trim: c, belt: c });
      s.add(rbox(0.07, 0.2, 0.02, 0.008), "hips", c, [0, -0.07, 0.15], { rot: [-0.22, 0, 0] });
      pole(s, 0xf3e3b4, { up: 0.36 });
      s.held(rbox(0.045, 0.2, 0.045, 0.012), "handR", GOLD, [0, 0.46, 0]);
      s.held(rbox(0.16, 0.045, 0.045, 0.012), "handR", GOLD, [0, 0.48, 0]);
      s.held(ball(0.034), "handR", c, [0, 0.48, 0.015], { glow: 0.9 });
      s.held(ring(0.09, 0.012, 20), "handR", GOLD, [0, 0.48, 0]);
    },
  },

  wizard: {
    gown: true, attack: "cast", skill: "raise", stance: "staff", shot: ["fire", 0xff8a3c], muzzle: ["handR", [0, 0.5, 0]],
    make(s, c) {
      const white = 0xe9e4f2;
      face(s, { eye: { iris: 0x3f6fc4, lid: 0.1, slant: -0.12 }, brow: darker(white, 0.25), brows: { tilt: -0.1, arch: 0.01, thick: 0.02, len: 0.037 }, mouth: { w: 0.02 } });
      hair(s, white, { fringe: 0, back: 0.1 });
      beard(s, white, { len: 0.22, curl: -0.03 });
      // 先の折れた大きな帽子
      s.add(lathe([[0, 0.05], [0.15, 0.05], [0.29, -0.005], [0.31, -0.02], [0.28, -0.028], [0.13, 0.0]], 20), "head", c, [0, 0.26, -0.03], { rot: [-0.2, 0, 0] });
      s.add(tube([[0, 0.28, -0.03], [0, 0.4, -0.06], [0.03, 0.52, -0.12], [0.12, 0.56, -0.2]], [0.175, 0.125, 0.065, 0.012], { seg: 14 }), "head", c);
      s.add(ring(0.172, 0.022, 20).rotateX(Math.PI / 2), "head", GOLD, [0, 0.315, -0.035], { rot: [-0.2, 0, 0] });
      s.add(ball(0.03), "head", GOLD, [0.13, 0.56, -0.21], { glow: 0.4 });
      body(s, { top: c, robe: c, sleeve: c, trim: GOLD, belt: GOLD });
      s.add(rbox(0.08, 0.24, 0.02, 0.008), "hips", darker(c, 0.4), [0, -0.05, 0.146], { rot: [-0.22, 0, 0], line: false });
      // 炎のともる杖
      pole(s, WOOD, { up: 0.38, r: 0.02 });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        s.held(tube([[0, 0.36, 0], [Math.sin(a) * 0.06, 0.42, Math.cos(a) * 0.06], [Math.sin(a) * 0.05, 0.52, Math.cos(a) * 0.05]], [0.018, 0.016, 0.006], { seg: 6 }), "handR", WOOD);
      }
      s.held(tube([[0, 0.42, 0], [0.01, 0.49, 0], [-0.01, 0.6, 0]], [0.045, 0.05, 0.004]), "handR", 0xffb03a, [0, 0, 0], { glow: 0.95 });
      s.held(ball(0.026, 0.036, 0.03), "handR", 0xfff0a0, [0, 0.475, 0.025], { glow: 1, line: false });
    },
  },

  thief: {
    attack: "dual", skill: "dual", stance: "dagger", trail: "cut", size: 0.96,
    make(s, c) {
      const cloth_ = darker(c, 0.45);
      face(s, { eye: { iris: 0xb8801e, slant: 0.18, lid: 0.13 }, brow: 0x4a3326, brows: { tilt: 0.25 }, mouth: { shape: "smirk" } });
      hair(s, 0x6b4630, { fringe: 5 });
      // バンダナ
      s.add(ball(0.208, 0.15, 0.194), "head", c, [0, 0.245, -0.03]);
      s.add(ring(0.194, 0.02, 22), "head", cloth_, [0, 0.235, -0.012], { rot: [Math.PI / 2 - 0.1, 0, 0] });
      for (const [, k] of SIDES) {
        s.add(tube([[0, 0, 0], [k * 0.05, -0.04, -0.07], [k * 0.08, -0.1, -0.12]], [0.028, 0.03, 0.006], { flat: 0.4, seg: 6 }), "head", c, [k * 0.015, 0.22, -0.21]);
      }
      body(s, { top: cloth_, tunic: 0x4a3c30, pants: 0x4a3c30, sleeve: SKIN, glove: LEATHER, belt: LEATHER, trim: LEATHER });
      // 口元まで上げた襟巻き
      s.add(ring(0.115, 0.045, 16).rotateX(Math.PI / 2), "chest", c, [0, s.rig.cape.at[1] - s.rig.chest.at[1] + 0.015, 0.01]);
      s.add(cloth((u, v) => [(u - 0.5) * 0.1 + 0.05, 0.15 - v * 0.24, -0.13 - v * 0.05], 2, 4, 0.02), { from: "chest", to: "cape", weight: (x, y) => (0.13 - y) * 5 }, c);
      for (const [n] of SIDES) sword(s, `hand${n}`, { len: 0.24, w: 0.07, guard: cloth_ });
    },
  },

  dragoon: {
    attack: "thrust", skill: "dive", stance: "spear", trail: "stab", size: 1.04,
    rig: { leg: 0.22, torso: 0.21 },
    make(s, c) {
      const scale = darker(c, 0.35);
      face(s, { eye: { iris: 0x3b74d0, slant: 0.22, lid: 0.13 }, brow: DARK, brows: { tilt: 0.4 }, blush: false, mouth: { shape: "flat" } });
      hair(s, 0x2b3550, { fringe: 3, back: 0.2 });
      // 竜の頭の兜。上あごが庇になる
      s.add(ball(0.215, 0.195, 0.205, 28), "head", c, [0, 0.2, -0.03]);
      s.add(tube([[0, 0.31, 0.04], [0, 0.325, 0.16], [0, 0.265, 0.27]], [0.12, 0.095, 0.05], { seg: 10, flat: 1.1 }), "head", c);
      for (const [, k] of SIDES) {
        s.add(ball(0.026, 0.02, 0.026), "head", 0xffd23f, [k * 0.085, 0.365, 0.14], { glow: 0.8 });
        s.add(fang(0.014, 0.05), "head", WHITE, [k * 0.045, 0.225, 0.245], { line: false });
        s.add(tube([[0, 0, 0], [k * 0.05, 0.05, -0.1], [k * 0.07, 0.13, -0.2]], [0.036, 0.028, 0.004]), "head", 0xf0dfb0, [k * 0.1, 0.33, -0.05]);
        s.add(plate(mirror([[0, -0.05], [0.13, 0.02], [0.1, 0.04], [0.14, 0.12], [0, 0.07]], k), 0.02, 0.006), "head", scale, [k * 0.19, 0.19, -0.05], { rot: [0, k * 0.6, 0] });
      }
      body(s, { top: c, tunic: scale, pants: scale, sleeve: scale, glove: c, boots: c, pads: c, padSize: 1.15, trim: GOLD });
      s.add(ball(0.08, 0.1, 0.03), "chest", 0xf0dfb0, [0, 0.05, 0.095], { line: false });
      cape(s, scale, { len: 0.36, lining: 0xd8453f });
      pole(s, 0x3c4a63, { up: 0.5, down: 0.3 });
      spearHead(s, 0.5, 0xdff6f2, 1.35);
      for (const [, k] of SIDES) {
        s.held(tube([[0, 0.5, 0], [k * 0.07, 0.51, 0], [k * 0.08, 0.6, 0]], [0.018, 0.018, 0.004], { seg: 6 }), "handR", GOLD);
      }
    },
  },

  ninja: {
    attack: "iai", skill: "leapCut", stance: "iai", trail: "cut", size: 0.97,
    make(s, c) {
      const suit = mix(c, 0x1c1a2c, 0.25);
      const scarf = 0xe0364a;
      // 目元だけ出した頭巾
      face(s, { eye: { iris: 0xa8322e, slant: 0.24, lid: 0.15 }, brow: DARK, brows: { tilt: 0.45 }, blush: false, ear: null, mouth: null });
      s.add(ball(0.206, 0.196, 0.194, 28), "head", suit, [0, 0.188, -0.036]);
      s.add(ball(0.196, 0.125, 0.187, 28), "head", suit, [0, 0.062, 0.0]);
      s.add(rbox(0.2, 0.06, 0.03, 0.01), "head", STEEL, [0, 0.262, 0.146], { rot: [-0.45, 0, 0] });
      s.add(ball(0.05), "head", suit, [0, 0.33, -0.16]);
      s.add(tube([[0, 0.33, -0.17], [0, 0.38, -0.24], [0, 0.28, -0.32]], [0.03, 0.05, 0.005], { seg: 6 }), "head", DARK);
      body(s, { top: suit, tunic: suit, pants: suit, sleeve: suit, glove: DARK, boots: DARK, belt: scarf, trim: scarf });
      s.add(ring(0.115, 0.042, 16).rotateX(Math.PI / 2), "chest", scarf, [0, s.rig.cape.at[1] - s.rig.chest.at[1] + 0.01, 0]);
      // 長くなびく襟巻き
      for (const [, k] of SIDES) {
        s.add(cloth((u, v) => [(u - 0.5) * 0.09 + k * 0.05 * (1 + v), 0.15 - v * 0.18, -0.12 - v * 0.22], 2, 5, 0.018), { from: "chest", to: "cape", weight: (x, y) => (0.14 - y) * 6 }, scarf);
      }
      // 反りのある刀
      s.held(plate([[-0.022, 0], [-0.03, 0.22], [-0.075, 0.46], [-0.02, 0.4], [0.02, 0.22], [0.024, 0]], 0.022, 0.008), "handR", 0xe8f1ff, [0, 0.06, 0]);
      s.held(cyl(0.042, 0.042, 0.018, 10), "handR", GOLD, [0, 0.05, 0]);
      s.held(cyl(0.017, 0.017, 0.15, 8), "handR", scarf, [0, -0.03, 0]);
    },
  },

  berserker: {
    attack: "chop", skill: "roar", stance: "heavy", trail: "crush", size: 1.08,
    rig: { leg: 0.2, torso: 0.22, wide: 0.05 },
    make(s, c) {
      const fur = 0x6b4a36;
      face(s, { skin: TAN, eye: { iris: 0xc28a1a, slant: 0.22, lid: 0.1, h: 0.044 }, brow: c, brows: { tilt: 0.6, thick: 0.021 }, blush: false, mouth: { shape: "grin", w: 0.027 } });
      hair(s, c, { spiky: true, fringe: 3, back: 0.2 });
      beard(s, c, { len: 0.13, wide: 0.08, curl: null });
      s.add(ring(0.19, 0.026, 22), "head", IRON, [0, 0.24, -0.015], { rot: [Math.PI / 2 - 0.1, 0, 0] });
      horns(s, 0xf0e2c4, { size: 1.15, x: 0.17, y: 0.26 });
      body(s, { top: TAN, tunic: fur, pants: darker(c), sleeve: TAN, glove: LEATHER, boots: fur, trim: LEATHER, fat: 0.32, belt: LEATHER });
      // 毛皮の肩当て
      for (const [n, k] of SIDES) {
        for (const [x, y, z] of [[0, 0.03, 0.03], [0.03, 0.02, -0.04], [-0.03, 0.04, -0.02], [0.05, -0.005, 0.02]]) {
          s.add(ball(0.06, 0.05, 0.06), `arm${n}`, fur, [k * x, y, z]);
        }
      }
      for (const y of [0.02, 0.07]) s.add(rbox(0.09, 0.014, 0.02, 0.005), "chest", c, [0.04, y, 0.138], { rot: [0, 0.3, 0.3], line: false });
      // 両刃の大斧
      pole(s, WOOD, { up: 0.42, down: 0.24, r: 0.022 });
      for (const [, k] of SIDES) {
        const half = [[0.01, -0.06], [0.1, -0.12], [0.2, -0.14], [0.235, 0], [0.2, 0.14], [0.1, 0.12], [0.01, 0.06]];
        s.held(plate(mirror(half, k), 0.036, 0.014), "handR", STEEL, [0, 0.38, 0]);
        s.held(plate(mirror([[0.03, -0.05], [0.11, -0.08], [0.11, 0.08], [0.03, 0.05]], k), 0.044, 0.006), "handR", c, [0, 0.38, 0], { line: false });
      }
      s.held(ball(0.035), "handR", GOLD, [0, 0.44, 0]);
    },
  },

  sniper: {
    attack: "gun", skill: "gun", stance: "gun", shot: ["bullet", 0xffd08a], muzzle: ["handR", [0, 0.56, 0]],
    make(s, c) {
      face(s, { eye: { iris: 0x4a8a5a, slant: 0.14, lid: 0.15, only: 1 }, brow: 0x4f3423, brows: { tilt: 0.3 }, mouth: { shape: "smirk" } });
      hair(s, 0xb5652f, { fringe: 3, back: 0.12 });
      // 片目の照準器
      s.add(cyl(0.04, 0.045, 0.05, 12), "head", LEATHER, [-0.072, 0.147, 0.18], { rot: [Math.PI / 2, 0, 0.38] });
      s.add(ball(0.03, 0.03, 0.012), "head", 0x66f0ff, [-0.076, 0.147, 0.207], { glow: 0.9, line: false });
      s.add(ring(0.192, 0.012, 22), "head", LEATHER, [0, 0.16, 0], { rot: [Math.PI / 2, 0.1, 0] });
      // つばの広い帽子
      s.add(lathe([[0, 0.02], [0.17, 0.02], [0.29, 0.015], [0.315, 0.045], [0.32, 0.03], [0.29, -0.01], [0.15, -0.01]], 22), "head", c, [0, 0.285, -0.02], { rot: [-0.18, 0, 0] });
      s.add(lathe([[0.17, 0], [0.165, 0.09], [0.13, 0.13], [0.06, 0.115], [0, 0.12]], 18), "head", c, [0, 0.285, -0.02], { rot: [-0.18, 0, 0] });
      s.add(ring(0.17, 0.018, 20).rotateX(Math.PI / 2), "head", 0xe0b04a, [0, 0.315, -0.024], { rot: [-0.18, 0, 0] });
      s.add(tube([[0, 0, 0], [0.05, 0.06, -0.06], [0.06, 0.09, -0.16]], [0.014, 0.03, 0.004], { flat: 0.4, seg: 6 }), "head", 0xf2efe2, [0.15, 0.32, -0.06]);
      body(s, { top: darker(c, 0.2), tunic: darker(c, 0.4), pants: 0x5a4630, sleeve: darker(c, 0.2), glove: LEATHER, trim: 0xe0b04a });
      cape(s, c, { len: 0.34, width: 0.18, collar: darker(c, 0.3) });
      // 長い銃
      s.held(cyl(0.019, 0.022, 0.5, 10), "handR", IRON, [0, 0.3, 0.012]);
      s.held(cyl(0.028, 0.028, 0.05, 10), "handR", GOLD, [0, 0.545, 0.012]);
      s.held(rbox(0.05, 0.24, 0.06, 0.015), "handR", WOOD, [0, 0.1, -0.012]);
      s.held(rbox(0.045, 0.17, 0.085, 0.02), "handR", WOOD, [0, -0.09, -0.045], { rot: [-0.3, 0, 0] });
      s.held(cyl(0.022, 0.022, 0.15, 10), "handR", DARK, [0, 0.13, 0.062]);
      s.held(ball(0.02, 0.01, 0.02), "handR", 0x66f0ff, [0, 0.205, 0.062], { glow: 0.9, line: false });
    },
  },

  summoner: {
    gown: true, attack: "conjure", skill: "raise", stance: "book", shot: ["ghost", 0xd9b0ff], muzzle: ["pet", [0, 0, 0.08]],
    rig: { extra: { pet: { parent: "chest", at: [-0.27, 0.62, 0.05] } } },
    make(s, c) {
      const deep = darker(c, 0.5);
      face(s, { eye: { iris: 0x8b4fd0, slant: 0.08, lid: 0.13, lash: 1.2 }, brow: 0x6d5a86, brows: { tilt: 0.05 }, mouth: { shape: "flat" } });
      hair(s, 0xe8dcf6, { fringe: 5 });
      hood(s, deep, { trim: GOLD, peak: 0.06 });
      for (const [, k] of SIDES) s.add(cone(0.05, 0.12, 6), "head", deep, [k * 0.13, 0.385, -0.05], { rot: [-0.1, 0, -k * 0.45] });
      s.add(plate([[0, 0.05], [0.035, 0], [0, -0.05], [-0.035, 0]], 0.02, 0.006), "head", c, [0, 0.36, 0.09], { rot: [-0.8, 0, 0], glow: 0.6 });
      body(s, { top: deep, robe: deep, sleeve: c, trim: GOLD, belt: GOLD });
      s.add(rbox(0.09, 0.26, 0.02, 0.008), "hips", c, [0, -0.05, 0.146], { rot: [-0.22, 0, 0] });
      cape(s, c, { len: 0.32, width: 0.17, lining: deep });
      // 開いた魔導書
      for (const [, k] of SIDES) {
        s.held(rbox(0.13, 0.028, 0.17, 0.008), "handL", 0x7a2f55, [k * 0.062, 0.05, 0.05], { rot: [0.5, 0, k * 0.22] });
        s.held(rbox(0.115, 0.03, 0.15, 0.006), "handL", 0xfff6dd, [k * 0.06, 0.062, 0.05], { rot: [0.5, 0, k * 0.22], line: false });
      }
      // 肩のあたりに浮かぶ使い魔
      s.add(ball(0.085, 0.085, 0.08), "pet", 0xf3e8ff, [0, 0, 0], { glow: 0.45 });
      s.add(tube([[0, -0.03, 0], [0, -0.1, -0.03], [0.03, -0.16, -0.08]], [0.07, 0.045, 0.005]), "pet", 0xe2c8ff, [0, 0, 0], { glow: 0.45 });
      for (const [, k] of SIDES) {
        s.add(ball(0.012, 0.02, 0.008), "pet", 0x4a2a6a, [k * 0.03, 0.012, 0.077], { line: false });
        s.add(ball(0.022, 0.03, 0.018), "pet", 0xf3e8ff, [k * 0.085, -0.02, 0.01], { glow: 0.45 });
      }
    },
  },

  bard: {
    attack: "strum", skill: "strum", stance: "lute", shot: ["note", 0xff9ab0], muzzle: ["chest", [0, 0.05, 0.22]],
    make(s, c) {
      const deep = darker(c, 0.35);
      face(s, { eye: { iris: 0x4f9a3c, slant: -0.05, lid: 0.03 }, brow: 0xa8763a, brows: { y: 0.066, tilt: -0.1, arch: 0.012 }, mouth: { shape: "open", w: 0.026 } });
      hair(s, 0xe0a850, { fringe: 5, back: 0.16 });
      // 羽根つきの帽子
      s.add(ball(0.215, 0.085, 0.205), "head", c, [0, 0.31, -0.02], { rot: [-0.12, 0, 0.16] });
      s.add(ring(0.19, 0.022, 22), "head", deep, [0, 0.275, -0.012], { rot: [Math.PI / 2 - 0.12, 0.16, 0] });
      s.add(tube([[0, 0, 0], [0.05, 0.15, -0.03], [0.04, 0.24, -0.16], [0, 0.2, -0.27]], [0.014, 0.036, 0.034, 0.005], { flat: 0.45 }), "head", WHITE, [0.13, 0.33, -0.02]);
      body(s, { top: c, tunic: deep, pants: 0x5c4a8a, sleeve: 0xfff0e0, glove: SKIN, boots: deep, trim: GOLD, belt: GOLD });
      cape(s, 0x5c4a8a, { len: 0.24, width: 0.16, lining: GOLD });
      // リュート
      const tilt = [0, 0, 1.05];
      s.add(ball(0.115, 0.145, 0.05), "chest", 0xb8742f, [-0.03, -0.0, 0.17], { rot: tilt });
      s.add(ball(0.1, 0.13, 0.02), "chest", 0xf0c070, [-0.03, -0.0, 0.207], { rot: tilt, line: false });
      s.add(ball(0.032, 0.032, 0.012), "chest", 0x4a2a18, [-0.02, 0.002, 0.226], { line: false });
      s.add(rbox(0.04, 0.26, 0.026, 0.008), "chest", 0x6d3f1f, [0.19, 0.125, 0.19], { rot: tilt });
      s.add(rbox(0.06, 0.08, 0.026, 0.01), "chest", GOLD, [0.32, 0.2, 0.185], { rot: tilt });
    },
  },

  icemage: {
    gown: true, attack: "cast", skill: "raise", stance: "staff", shot: ["ice", 0x9ff0ff], muzzle: ["handR", [0, 0.5, 0]],
    make(s, c) {
      const deep = 0x4c86c6;
      const ice = 0xd8f8ff;
      face(s, { eye: { iris: 0x3f9fe0, slant: 0.12, lid: 0.12, lash: 1.3 }, brow: 0x9fb8dc, brows: { tilt: 0.12, thick: 0.01 }, mouth: { shape: "frown", w: 0.02 } });
      hair(s, 0xeaf6ff, { fringe: 5, back: 0.32 });
      // 氷の冠
      for (let i = 0; i < 7; i++) {
        const a = (i / 6 - 0.5) * 2.4;
        const h = 0.17 - Math.abs(a) * 0.05;
        s.add(cone(0.032, h, 4), "head", ice, [Math.sin(a) * 0.165, 0.32 + h * 0.4, Math.cos(a) * 0.14 - 0.03], { rot: [0.12, a, -Math.sin(a) * 0.3], glow: 0.35 });
      }
      body(s, { top: deep, robe: deep, sleeve: c, trim: WHITE, belt: WHITE });
      s.add(rbox(0.075, 0.26, 0.02, 0.008), "hips", c, [0, -0.05, 0.146], { rot: [-0.22, 0, 0] });
      cape(s, c, { len: 0.36, width: 0.17, lining: WHITE, collar: WHITE });
      pole(s, 0xe8f2ff, { up: 0.38 });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        s.held(gem(1).scale(0.026, 0.085, 0.026), "handR", ice, [Math.sin(a) * 0.05, 0.44, Math.cos(a) * 0.05], { rot: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5], glow: 0.35 });
      }
      s.held(gem(1).scale(0.042, 0.13, 0.042), "handR", 0x8fe8ff, [0, 0.5, 0], { glow: 0.7 });
    },
  },

  guardian: {
    attack: "thrust", skill: "thrust", stance: "spear", shot: ["wave", 0xffe2a0], muzzle: ["handR", [0, 0.6, 0]], size: 1.06,
    rig: { leg: 0.2, torso: 0.23, wide: 0.045 },
    make(s, c) {
      const plateColor = c;
      const deep = darker(c, 0.45);
      helmet(s, plateColor, { trim: GOLD, visor: true });
      // 横に張った鶏冠
      s.add(plate([[-0.17, 0], [-0.19, 0.08], [-0.1, 0.17], [0, 0.2], [0.1, 0.17], [0.19, 0.08], [0.17, 0]], 0.06, 0.015), "head", 0xb8402f, [0, 0.35, -0.03]);
      s.add(rbox(0.36, 0.035, 0.075, 0.012), "head", GOLD, [0, 0.355, -0.03]);
      body(s, { top: plateColor, tunic: 0xb8402f, pants: deep, sleeve: deep, glove: plateColor, boots: plateColor, pads: plateColor, padSize: 1.35, trim: GOLD, fat: 0.36 });
      s.add(rbox(0.16, 0.035, 0.03, 0.01), "chest", GOLD, [0, 0.1, 0.13], { line: false });
      // 三叉の槍
      pole(s, deep, { up: 0.46, down: 0.32, r: 0.02 });
      s.held(rbox(0.2, 0.034, 0.034, 0.01), "handR", GOLD, [0, 0.46, 0]);
      for (const x of [-0.085, 0, 0.085]) {
        s.held(plate([[-0.02, 0], [-0.026, 0.08], [0, x ? 0.17 : 0.23], [0.026, 0.08], [0.02, 0]], 0.03, 0.01), "handR", STEEL, [x, 0.46, 0]);
      }
      shield(s, { color: plateColor, trim: deep, shape: "tower", size: 1.15, emblem: 0xb8402f });
    },
  },

  // ------------------------------------------------------------ 獣
  wolf: {
    attack: "bite", skill: "howl", stance: "beast", trail: "claw", beast: true,
    rig: { leg: 0.21, len: 0.36, head: [0, 0.17, 0.13], wide: 0.085 },
    make(s, c) {
      const fur = c;
      const pale = lighter(c, 0.6);
      const deep = darker(c, 0.4);
      beastBody(s, { fur, belly: pale, paw: pale, girth: 0.128, haunch: 0.112, leg: 0.045, mane: pale });
      const head = skull(0.155, 0.142, 0.145, { chin: 0 });
      s.add(head.geometry(18), "head", fur);
      for (const [, k] of SIDES) {
        s.add(tube([[0, 0, 0], [k * 0.07, -0.02, -0.02], [k * 0.11, -0.05, -0.06]], [0.065, 0.045, 0.006], { seg: 6 }), "head", pale, [k * 0.085, -0.04, 0.02]);
        s.add(cone(0.055, 0.15, 5), "head", fur, [k * 0.085, 0.16, -0.03], { rot: [-0.12, 0, -k * 0.18] });
        s.add(cone(0.03, 0.1, 4), "head", 0xd98a94, [k * 0.085, 0.147, -0.008], { rot: [-0.12, 0, -k * 0.18], line: false });
      }
      s.add(tube([[0, 0, 0], [0, -0.008, 0.07], [0, -0.012, 0.13]], [0.07, 0.056, 0.042], { seg: 9 }), "head", pale, [0, -0.015, 0.09]);
      s.add(ball(0.026, 0.02, 0.02), "head", DARK, [0, -0.002, 0.255], { line: false });
      s.add(tube([[0, 0, 0], [0, -0.004, 0.11]], [0.048, 0.03], { seg: 8 }), "jaw", pale);
      for (const [, k] of SIDES) s.add(fang(0.012, 0.045), "head", 0xffffff, [k * 0.028, -0.055, 0.205], { line: false });
      drawEyes(s, head, { x: 0.074, y: 0.034, w: 0.029, h: 0.035, slant: 0.32, lid: 0.12, lash: 0.6, iris: 0xd99a1a });
      drawBrows(s, head, pale, { x: 0.066, y: 0.078, len: 0.024, tilt: 0.5, thick: 0.02 });
      // 背のたてがみ
      for (let i = 0; i < 4; i++) {
        s.add(tube([[0, 0, 0], [0, 0.04, -0.06], [0, 0.02, -0.13]], [0.05, 0.036, 0.005], { seg: 6 }), i < 2 ? "chest" : "hips", deep, [0, 0.13 - i * 0.004, i < 2 ? 0.05 - i * 0.09 : 0.14 - (i - 2) * 0.09]);
      }
      s.add(tube([[0, 0, 0], [0, 0.09, -0.1], [0, 0.2, -0.13], [0, 0.29, -0.09]], [0.035, 0.07, 0.065, 0.008]), "tail", fur);
      s.add(tube([[0, 0.18, -0.13], [0, 0.24, -0.12], [0, 0.3, -0.085]], [0.069, 0.05, 0.006]), "tail", pale);
    },
  },

  bear: {
    attack: "maul", skill: "maulBig", stance: "beast", trail: "claw", beast: true, size: 1.08,
    rig: { leg: 0.17, len: 0.38, head: [0, 0.15, 0.15], wide: 0.125 },
    make(s, c) {
      const pale = lighter(c, 0.45);
      beastBody(s, { fur: c, belly: pale, paw: darker(c, 0.3), girth: 0.19, haunch: 0.185, leg: 0.074 });
      const head = skull(0.175, 0.16, 0.16, { chin: 0 });
      s.add(head.geometry(18), "head", c);
      for (const [, k] of SIDES) {
        s.add(ball(0.06, 0.06, 0.04), "head", c, [k * 0.13, 0.13, -0.02]);
        s.add(ball(0.036, 0.036, 0.02), "head", 0xe0a48a, [k * 0.13, 0.13, 0.015], { line: false });
      }
      s.add(ball(0.085, 0.068, 0.08), "head", pale, [0, -0.03, 0.13]);
      s.add(ball(0.035, 0.024, 0.02), "head", DARK, [0, 0.008, 0.207], { line: false });
      s.add(ball(0.06, 0.035, 0.06), "jaw", pale, [0, -0.025, 0.045]);
      drawCheeks(s, head, c, { x: 0.122, y: -0.032 });
      drawEyes(s, head, { x: 0.082, y: 0.034, w: 0.027, h: 0.034, lid: 0.05, lash: 0.4, iris: 0x7a4a22 });
      drawBrows(s, head, darker(c, 0.45), { x: 0.08, y: 0.082, len: 0.024, tilt: 0.35, thick: 0.017 });
      // 額の傷と、首の月の輪
      s.add(rbox(0.012, 0.07, 0.01, 0.004), "head", 0xf6c9b0, [0.05, 0.1, 0.125], { rot: [-0.6, 0, 0.4], line: false });
      s.add(tube([[-0.1, 0.03, 0], [0, -0.03, 0.045], [0.1, 0.03, 0]], [0.008, 0.026, 0.008], { seg: 6 }), "chest", 0xfff0d0, [0, -0.01, 0.2], { line: false });
      s.add(ball(0.05), "tail", c, [0, 0.02, -0.03]);
      for (const [n, k] of SIDES) {
        const h = s.rig[`arm${n}`].at[1];
        for (const x of [-0.035, 0, 0.035]) s.add(cone(0.014, 0.05, 5).rotateX(Math.PI / 2), `arm${n}`, WHITE, [x * 1, -h + 0.022, 0.13], { line: false });
        s.add(ball(0.1, 0.08, 0.1), `arm${n}`, c, [k * 0.01, 0.03, 0]);
      }
    },
  },

  griffon: {
    attack: "pounce", skill: "pounce", stance: "beast", trail: "claw", beast: true, size: 1.05,
    rig: { leg: 0.2, len: 0.34, head: [0, 0.2, 0.1], wide: 0.085 },
    make(s, c) {
      const feather = 0xfff6e2;
      const wing = darker(c, 0.15);
      beastBody(s, { fur: c, belly: lighter(c, 0.4), paw: 0xf0a030, girth: 0.125, haunch: 0.118, leg: 0.045, mane: feather });
      s.add(tube([[0, 0.05, 0.0], [0, 0.13, 0.06], [0, 0.2, 0.1]], [0.12, 0.11, 0.1], { seg: 10 }), "chest", feather);
      const head = skull(0.145, 0.138, 0.14, { chin: 0 });
      s.add(head.geometry(18), "head", feather);
      // くちばし
      s.add(tube([[0, 0.01, 0], [0, 0.015, 0.09], [0, -0.06, 0.145]], [0.062, 0.046, 0.006], { seg: 8 }), "head", 0xf5a623, [0, -0.02, 0.1]);
      s.add(tube([[0, 0, 0], [0, -0.012, 0.07]], [0.034, 0.01], { seg: 6 }), "jaw", 0xd98a1a, [0, -0.005, 0.03]);
      drawEyes(s, head, { x: 0.076, y: 0.018, w: 0.029, h: 0.036, slant: 0.34, lid: 0.16, lash: 0.6, iris: 0xe0a010 });
      drawBrows(s, head, wing, { x: 0.074, y: 0.06, len: 0.034, tilt: 0.55, thick: 0.02 });
      for (const [, k] of SIDES) {
        s.add(tube([[0, 0, 0], [k * 0.03, 0.07, -0.06], [k * 0.05, 0.1, -0.15]], [0.034, 0.03, 0.004], { flat: 0.5, seg: 6 }), "head", c, [k * 0.075, 0.1, -0.04]);
      }
      s.add(tube([[0, 0, 0], [0, 0.07, -0.05], [0, 0.07, -0.15]], [0.04, 0.036, 0.005], { flat: 0.6, seg: 6 }), "head", wing, [0, 0.12, -0.03]);
      // 羽ばたく翼。羽根を3段に重ねる
      for (const [n, k] of SIDES) {
        for (let row = 0; row < 3; row++) {
          for (let i = 0; i < 4; i++) {
            const x = 0.06 + i * 0.075;
            const len = (0.17 + i * 0.035) * (1 - row * 0.27);
            s.add(ball(0.042, 0.012, len * 0.62), `wing${n}`, [wing, c, feather][row], [k * x, 0.02 + row * 0.014 + i * 0.012, -len * 0.5 + 0.03], { rot: [0.05, -k * (0.16 + i * 0.14), k * 0.12] });
          }
        }
        s.add(tube([[0, 0, 0], [k * 0.16, 0.05, 0.03], [k * 0.33, 0.06, -0.02]], [0.036, 0.034, 0.012]), `wing${n}`, c, [0, 0.03, 0]);
      }
      s.add(tube([[0, 0, 0], [0, -0.01, -0.12], [0, 0.1, -0.2]], [0.02, 0.018, 0.014], { seg: 6 }), "tail", c);
      s.add(ball(0.045, 0.06, 0.045), "tail", wing, [0, 0.13, -0.2]);
    },
  },

  // ------------------------------------------------------------ 魔族
  imp: {
    attack: "throw", skill: "throw", stance: "claw", shot: ["fire", 0xff6a3a], muzzle: ["handR", [0, 0.03, 0]], size: 0.92,
    rig: { leg: 0.14, torso: 0.15 },
    make(s, c) {
      const deep = darker(c, 0.4);
      face(s, { skin: c, eye: { iris: 0xd9a400, white: 0xfff3c4, slant: 0.28, h: 0.046 }, brow: deep, brows: { tilt: 0.5, thick: 0.016 }, blush: false, ear: "elf", mouth: { shape: "cat", w: 0.032, fangs: true, color: 0x4a1220 } });
      horns(s, 0x3a2233, { size: 0.85, r: 0.036, x: 0.1, y: 0.28, curl: 0.2 });
      s.add(tube([[0, 0.31, 0.02], [0, 0.38, -0.03], [0, 0.4, -0.12]], [0.05, 0.04, 0.005], { seg: 6 }), "head", deep);
      body(s, { top: c, tunic: deep, pants: c, sleeve: c, glove: c, boots: deep, belt: deep });
      s.add(ball(0.07, 0.075, 0.03), "chest", lighter(c, 0.4), [0, 0.0, 0.085], { line: false });
      batWings(s, 0x7a2440, deep, { size: 0.85 });
      devilTail(s, c, deep);
      s.held(ball(0.05, 0.06, 0.05), "handR", 0xffa030, [0, 0.07, 0], { glow: 1 });
      s.held(ball(0.028, 0.036, 0.03), "handR", 0xfff0a0, [0, 0.07, 0.025], { glow: 1, line: false });
    },
  },

  succubus: {
    gown: true, attack: "conjure", skill: "raise", stance: "claw", shot: ["heart", 0xff7ad0], muzzle: ["handR", [0, 0.06, 0.05]],
    make(s, c) {
      const night = 0x3a2350;
      const hairColor = 0xf09ad0;
      // 夜会服の小悪魔。長い髪とリボン、コウモリの翼
      face(s, { eye: { iris: 0xd03a8a, slant: 0.18, lash: 1.5 }, brow: 0xb85a96, brows: { tilt: 0.15, arch: 0.01, thick: 0.01 }, ear: "elf", mouth: { shape: "cat", fangs: true, w: 0.026 } });
      hair(s, hairColor, { fringe: 5 });
      for (const [, k] of SIDES) {
        s.add(tube([[0, 0, 0], [k * 0.09, 0.03, -0.02], [k * 0.13, -0.1, -0.03], [k * 0.09, -0.25, -0.02]], [0.05, 0.062, 0.052, 0.006]), "head", hairColor, [k * 0.15, 0.24, -0.05]);
        s.add(ball(0.035, 0.026, 0.03), "head", night, [k * 0.175, 0.255, -0.05]);
      }
      horns(s, night, { size: 0.9, r: 0.036, x: 0.1, y: 0.31, curl: 0.55 });
      body(s, { top: night, sleeve: c, glove: night, boots: night, pants: night, belt: c, trim: WHITE });
      const h = s.rig.hips.at[1];
      s.add(lathe([[0.1, 0.05], [0.14, 0.0], [0.21, -h * 0.55], [0.235, -h * 0.72], [0.2, -h * 0.72], [0.09, 0]], 18), "hips", c);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        s.add(ball(0.045, 0.026, 0.045), "hips", WHITE, [Math.sin(a) * 0.21, -h * 0.72, Math.cos(a) * 0.21]);
      }
      s.add(ring(0.09, 0.03, 14).rotateX(Math.PI / 2), "chest", WHITE, [0, s.rig.cape.at[1] - s.rig.chest.at[1], 0]);
      for (const [, k] of SIDES) s.add(ball(0.04, 0.026, 0.018), "chest", 0xff6aa8, [k * 0.036, 0.105, 0.112], { rot: [0, 0, k * 0.3] });
      batWings(s, 0x6d3a86, night, { size: 1.12 });
      devilTail(s, night, 0xff6aa8);
    },
  },

  demonlord: {
    attack: "sweep", skill: "smash", stance: "great", trail: "wide", size: 1.14,
    rig: { leg: 0.23, torso: 0.23, wide: 0.045 },
    make(s, c) {
      const armor = 0x3a3248;
      const pale = 0xb9a7c9;
      const blood = mix(c, 0xe02a4a, 0.45);
      face(s, { skin: pale, eye: { iris: 0xc4142c, slant: 0.28, lid: 0.17 }, brow: DARK, brows: { tilt: 0.5 }, blush: false, ear: "elf", mouth: { shape: "smirk", fangs: true, color: 0x4a1a2c } });
      hair(s, 0xe9e2ee, { fringe: 4, back: 0.3 });
      // 大きく反った角
      for (const [, k] of SIDES) {
        s.add(tube([[0, 0, 0], [k * 0.12, 0.02, -0.03], [k * 0.2, 0.13, -0.02], [k * 0.15, 0.28, 0.05]], [0.055, 0.05, 0.034, 0.004], { seg: 9 }), "head", 0x2a1f30, [k * 0.13, 0.27, -0.02]);
        s.add(ring(0.05, 0.013, 12), "head", GOLD, [k * 0.19, 0.28, -0.035], { rot: [0, Math.PI / 2, 0] });
      }
      s.add(gem(0.034), "head", 0xff3355, [0, 0.29, 0.135], { glow: 0.9 });
      body(s, { top: armor, tunic: blood, pants: armor, sleeve: armor, glove: armor, boots: armor, pads: armor, padSize: 1.3, trim: GOLD, fat: 0.22, belt: GOLD });
      for (const [n, k] of SIDES) {
        for (const a of [0.2, 0.9]) s.add(cone(0.03, 0.12, 6), `arm${n}`, GOLD, [k * (0.03 + a * 0.06), 0.1 - a * 0.03, 0], { rot: [0, 0, -k * a] });
      }
      s.add(gem(0.045), "chest", 0xff3355, [0, 0.06, 0.13], { glow: 0.9 });
      cape(s, blood, { len: 0.44, width: 0.21, lining: 0x1d1424, collar: 0x5a4a68 });
      // 禍々しい大剣
      s.held(plate([[-0.05, 0], [-0.075, 0.08], [-0.05, 0.14], [-0.08, 0.3], [-0.055, 0.36], [0, 0.6], [0.055, 0.36], [0.08, 0.3], [0.05, 0.14], [0.075, 0.08], [0.05, 0]], 0.042, 0.014), "handR", 0x5a4d70, [0, 0.07, 0]);
      s.held(rbox(0.026, 0.4, 0.05, 0.008), "handR", 0xff3355, [0, 0.31, 0], { glow: 0.95, line: false });
      s.held(tube([[-0.14, 0.09, 0], [-0.07, 0.04, 0], [0.07, 0.04, 0], [0.14, 0.09, 0]], [0.008, 0.026, 0.026, 0.008]), "handR", GOLD);
      s.held(cyl(0.02, 0.02, 0.16, 8), "handR", 0x2a1f30, [0, -0.02, 0]);
      s.held(gem(0.034), "handR", 0xff3355, [0, -0.11, 0], { glow: 0.7 });
    },
  },

  golem: {
    attack: "slam", skill: "slam", stance: "fist", trail: "crush", size: 1.04,
    rig: { leg: 0.15, torso: 0.26, wide: 0.1 },
    make(s, c) {
      const deep = darker(c, 0.3);
      const moss = 0x7da55a;
      const rune = 0x6af0e0;
      s.add(rbox(0.26, 0.22, 0.23, 0.06), "head", c, [0, 0.1, 0.02]);
      s.add(rbox(0.28, 0.07, 0.1, 0.025), "head", deep, [0, 0.175, 0.1]);
      lampEyes(s, 0.137, RUNE_LAMP, { x: 0.06, w: 0.03, h: 0.032, y: -0.034 });
      s.add(ball(0.11, 0.035, 0.09), "head", moss, [0.02, 0.21, -0.02]);
      s.add(tube([[0, 0, 0], [0.01, 0.06, 0]], [0.01, 0.008], { seg: 5 }), "head", moss, [0.03, 0.235, 0]);
      for (const [, k] of SIDES) s.add(ball(0.03, 0.012, 0.02), "head", moss, [0.04 + k * 0.026, 0.3, 0], { rot: [0, 0, k * 0.5] });
      s.add(rbox(0.36, 0.26, 0.27, 0.07), "chest", c, [0, 0.08, 0]);
      s.add(rbox(0.24, 0.14, 0.2, 0.05), "hips", deep, [0, 0.0, 0]);
      s.add(gem(0.055), "chest", rune, [0, 0.08, 0.135], { glow: 0.95 });
      s.add(rbox(0.1, 0.05, 0.03, 0.012), "chest", deep, [0.1, 0.15, 0.125], { line: false });
      s.add(rbox(0.08, 0.04, 0.03, 0.012), "chest", deep, [-0.11, 0.02, 0.125], { line: false });
      s.add(rbox(0.12, 0.06, 0.03, 0.012), "chest", deep, [-0.06, 0.12, -0.13], { line: false });
      s.add(ball(0.09, 0.03, 0.08), "chest", moss, [-0.12, 0.2, -0.03]);
      for (const [n, k] of SIDES) {
        s.add(rbox(0.15, 0.14, 0.16, 0.045), `arm${n}`, c, [k * 0.03, 0.01, 0]);
        s.add(rbox(0.11, 0.12, 0.12, 0.035), `fore${n}`, deep, [k * 0.015, 0.0, 0]);
        s.add(rbox(0.18, 0.17, 0.18, 0.05), `hand${n}`, c, [k * 0.015, -0.005, 0.01]);
        s.add(rbox(0.09, 0.02, 0.012, 0.004), `hand${n}`, rune, [k * 0.015, 0.0, 0.103], { glow: 0.95, line: false });
        s.add(rbox(0.14, 0.17, 0.17, 0.045), `leg${n}`, deep, [0, -0.085, 0.01]);
      }
    },
  },
};

// ---------------------------------------------------------------- 陣営の味付け

/**
 * 色を陣営に合わせる。味方は明るいまま、敵は影の差した赤紫に寄せて目を光らせる。
 * ユニットの見分けは衣装の色で、敵味方は明暗と目・足元のリングでつく。
 */
function painter(team) {
  const enemy = team === "enemy";
  const shade = new THREE.Color(0x3a1030);
  const hsl = {};
  return (raw) => {
    if (raw.mine !== undefined) return new THREE.Color(enemy ? raw.foe : raw.mine);
    const color = new THREE.Color(raw);
    if (enemy) {
      color.getHSL(hsl);
      color.setHSL(hsl.h, Math.min(1, hsl.s * 1.05), hsl.l * 0.74).lerp(shade, 0.2);
    }
    return color;
  };
}

// ---------------------------------------------------------------- 組み立て

const cache = new Map();

/**
 * ユニットの形と骨組みを返す。陣営ごとに1度だけ作って使い回す。
 * @returns {{def: object, rig: object, geometry: THREE.BufferGeometry, outline: THREE.BufferGeometry,
 *   inverses: THREE.Matrix4[], height: number}}
 */
export function characterOf(typeId, team) {
  const id = `${typeId}:${team}`;
  if (cache.has(id)) return cache.get(id);

  const def = CHARACTERS[typeId];
  const rig = def.beast ? beastRig(def.rig) : humanRig(def.rig);
  if (def.bow) {
    // 弦の真ん中と、そこにつがえる矢
    rig.string = { parent: "handL", at: [...rig.handL.at] };
    rig.arrow = { parent: "string", at: [...rig.handL.at] };
  }
  const s = new Sculpt(rig, painter(team));
  def.make(s, colorOf(typeId));
  const { geometry, outline } = s.build();

  const built = {
    def,
    rig,
    geometry,
    outline,
    inverses: Object.values(rig).map(({ at }) => new THREE.Matrix4().makeTranslation(-at[0], -at[1], -at[2])),
    height: headTop(geometry, Object.keys(rig).indexOf("head")) * (def.size ?? 1),
  };
  cache.set(id, built);
  return built;
}

/** 頭の骨に付いた部品のうち、いちばん高いところ（HPバーの位置に使う） */
function headTop(geometry, head) {
  const { position, skinIndex } = geometry.attributes;
  let top = 0;
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) === head) top = Math.max(top, position.getY(i));
  }
  return top;
}

const CHARACTER_IDS = Object.keys(CHARACTERS);

/**
 * 全種の形を、手の空いたときに1体ずつ先に作っておく。
 * まとめて作ると遅い端末で1秒近くかかり、盤に並べた瞬間に固まって見えるため。
 * @param {(typeId: string, team: "player"|"enemy") => void} each 1体できるたびに呼ぶ
 */
export function prepareCharacters(each) {
  const queue = ["player", "enemy"].flatMap((team) => CHARACTER_IDS.map((id) => [id, team]));
  // 忙しいままでも少しずつは進むように、待つ時間に上限を付ける
  const idle = window.requestIdleCallback
    ? (fn) => requestIdleCallback(fn, { timeout: 400 })
    : (fn) => setTimeout(fn, 30);
  const next = () => {
    const job = queue.shift();
    if (!job) return;
    characterOf(...job);
    each(...job);
    idle(next);
  };
  idle(next);
}
