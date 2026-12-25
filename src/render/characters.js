/**
 * 全29体（ミニゴーレムとボスを含む）のトゥーン調キャラクター。
 *
 * 外部モデルは使わず、sculpt.js の部品を骨に貼り付けて作る。
 * 頭を大きくした2頭身で、帽子・武器・マントの形と、ユニット固有色の衣装で見分ける。
 * 原点は足元、+Z が正面。+X がキャラクターの左手側。
 *
 * 動きは motion.js が付ける。ここでは「どの動きを使うか」だけを選ぶ。
 */

import * as THREE from "three";
import { colorOf, UNIT_TYPES } from "../core/units.js";
import { faceBones, skull, flatFace, drawEyes, drawBrows, drawMouths, drawCheeks, drawNose, drawSlit } from "./faces.js";
import { Sculpt, ball, rbox, tube, lock, loop, soft, shell, lathe, cone, cyl, ring, gem, plate, cloth, withFineness } from "./sculpt.js";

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

/**
 * ドラゴンの骨組み。首と尾は2本ずつ、翼は付け根と先で折れる。
 * 体は4マス四方に収める（盤に置くと、ここでの 0.86 が4マスぶん）。
 */
function dragonRig() {
  const head = [0, 0.47, 0.31];
  const rig = {
    root: { parent: null, at: [0, 0, 0] },
    hips: { parent: "root", at: [0, 0.2, -0.12] },
    chest: { parent: "hips", at: [0, 0.23, 0.08] },
    neck: { parent: "chest", at: [0, 0.3, 0.15] },
    nape: { parent: "neck", at: [0, 0.41, 0.2] },
    head: { parent: "nape", at: head },
    ...faceBones([0, 0.475, 0.33], [0.045, 0.045, 0.06]),
    jaw: { parent: "head", at: [0, 0.452, 0.335] },
    tail: { parent: "hips", at: [0, 0.19, -0.24] },
    tailTip: { parent: "tail", at: [0.12, 0.08, -0.36] },
  };
  for (const [s, k] of SIDES) {
    rig[`arm${s}`] = { parent: "chest", at: [k * 0.155, 0.2, 0.12] };
    rig[`leg${s}`] = { parent: "hips", at: [k * 0.155, 0.2, -0.07] };
    rig[`wing${s}`] = { parent: "chest", at: [k * 0.07, 0.34, 0.0] };
    rig[`tip${s}`] = { parent: `wing${s}`, at: [k * 0.25, 0.53, -0.06] };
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
    if (ear === "round") s.add(ball(0.034, 0.042, 0.022, 12), "head", skin, [k * 0.186, 0.14, 0]);
    if (ear === "elf") {
      s.add(tube([[0, 0, 0], [k * 0.06, 0.03, -0.02], [k * 0.13, 0.07, -0.05]], [0.034, 0.024, 0.004], { flat: 0.6 }), "head", skin, [k * 0.172, 0.13, 0]);
    }
  }
}

/** 暗い奥で光るだけの目。面を閉じた兜と、石のゴーレム */
const lampEyes = (s, on, color, { x = 0.056, w = 0.024, h = 0.02, y = -0.005, slant = 0 } = {}) =>
  drawEyes(s, on, { x, y, w, h, slant, lid: 0.02, lamp: color });

const VISOR_LAMP = { mine: 0x7fe6ff, foe: 0xff4a30 };
const RUNE_LAMP = { mine: 0x6af0e0, foe: 0xff5a3a };
const LAVA_LAMP = { mine: 0xffa53a, foe: 0xffa53a };

/** 口ひげと、口の下から垂れるあごひげ。口は隠さない */
function beard(s, color, { len = 0.15, wide = 0.074, curl = 0.012 } = {}) {
  const tip = { fade: { to: darker(color, 0.16), weight: (x, y) => -y / len } };
  s.add(tube([[0, -0.012, 0.12], [0, -0.02 - len * 0.35, 0.15], [0, -0.012 - len, 0.115]], [wide, wide * 0.95, 0.012], { seg: 12, steps: 7, flat: 1.25 }), "head", color, [0, 0, 0], tip);
  for (const [, k] of SIDES) {
    // あごひげの房
    s.add(lock([[k * 0.075, 0.0, 0.135], [k * 0.07, -0.02 - len * 0.3, 0.16], [k * 0.038, -0.01 - len * 0.8, 0.135]], 0.04, { root: 0.7, up: [k * 0.5, 0, 1] }), "head", color, [0, 0, 0], tip);
    s.add(tube([[k * 0.18, 0.115, 0.02], [k * 0.155, 0.032, 0.078], [k * 0.06, -0.012, 0.124]], [0.022, 0.038, 0.046], { seg: 9, steps: 6 }), "head", color);
    if (curl !== null) {
      s.add(tube([[k * 0.004, 0.103, 0.172], [k * 0.045, 0.096, 0.174], [k * 0.092, 0.098 + curl, 0.156]], [0.014, 0.018, 0.004], { seg: 8, steps: 6 }), "head", color);
    }
  }
}

const RAD = Math.PI / 180;
/** 髪の束を並べるときの、頭の中心 */
const SCALP = [0, 0.165, -0.015];

/**
 * 髪を植える位置。頭と、髪の土台の丸みのうち外側にあるほうの表面から、lift だけ浮いた点。
 * @param {number} az 正面から左手側へ回る角度（度）。180 が真後ろ
 * @param {number} el 見上げる角度（度）。90 が頭のてっぺん
 */
function scalp(az, el, lift = 0.01) {
  const d = [Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), Math.cos(az * RAD) * Math.cos(el * RAD)];
  let far = 0;
  for (const [y, z, rx, ry, rz] of [[FACE_Y, 0, 0.19, 0.18, 0.178], [0.178, -0.03, 0.2, 0.19, 0.187]]) {
    const o = [0, (SCALP[1] - y) / ry, (SCALP[2] - z) / rz];
    const v = [d[0] / rx, d[1] / ry, d[2] / rz];
    const a = v[0] ** 2 + v[1] ** 2 + v[2] ** 2;
    const b = o[1] * v[1] + o[2] * v[2];
    const c = o[1] ** 2 + o[2] ** 2 - 1;
    far = Math.max(far, (-b + Math.sqrt(b * b - a * c)) / a);
  }
  return d.map((n, i) => SCALP[i] + n * (far + lift));
}

/**
 * 髪。頭を包む土台の上に、つむじから流れる毛束を重ねる。
 * @param {{fringe?:number, sweep?:number, sides?:boolean, nape?:boolean, back?:number, spiky?:boolean,
 *          under?:boolean, over?:number, drop?:number}} o
 *   fringe … 前髪の束の数 / sweep … 前髪を流す角度（度。正で左手側） / sides … 顔の横の束
 *   nape … えりあしまでの短い後ろ髪 / back … 背中へ垂らす長さ / spiky … 逆立てる
 *   under … 頭巾などをかぶる。根元を沈めて、かぶりものの下から出す
 *   over … 鉢巻きなどの上へ、前髪を浮かせる分 / drop … 前髪を長くする分（度）
 */
function hair(s, color, { fringe = 5, sweep = 0, sides = true, nape = false, back = 0, spiky = false, under = false, over = 0, drop = 0 } = {}) {
  const deep = darker(color, 0.24);
  // 毛先へ向かって、わずかに濃くする
  const strand = (points, width, { from = 0.26, to = 0.06, bone = "head", ...o } = {}) =>
    s.add(lock(points, width, { out: SCALP, ...o }), bone, color, [0, 0, 0], {
      fade: { to: deep, weight: (x, y) => (from - y) / (from - to) },
    });

  s.add(ball(0.2, 0.19, 0.187, 24), "head", color, [0, 0.178, -0.03]);

  // 前髪。真ん中が短く、端へ行くほど長い
  for (let i = 0; i < fringe; i++) {
    const t = fringe > 1 ? (i / (fringe - 1)) * 2 - 1 : 0; // -1〜1
    const az = t * 46;
    strand(
      [
        scalp(az * 0.5 - sweep * 0.5, under ? 66 : 80, under ? -0.03 : 0.002),
        scalp(az * 0.8, under ? 50 : 54, (under ? -0.012 : 0.016) + over * 0.5),
        scalp(az + sweep * 0.4, 35, (under ? 0.01 : 0.02) + over),
        scalp(az + sweep, 20 - Math.abs(t) * 9 - (i % 2) * 3 - drop, 0.012 + over),
      ],
      fringe > 3 ? 0.044 : 0.056,
      { from: 0.27, to: 0.17, belly: 0.55 },
    );
  }
  if (sides) {
    for (const [, k] of SIDES) {
      strand(
        under
          ? [scalp(k * 44, 46, -0.03), scalp(k * 52, 24, 0), scalp(k * 56, 2, 0.012), scalp(k * 54, -20, 0.014)]
          : [scalp(k * 44, 72, 0.002), scalp(k * 62, 44, 0.014), scalp(k * 69, 12, 0.016), scalp(k * 63, -19, 0.016)],
        under ? 0.034 : 0.042,
        { from: 0.2, to: 0.08, belly: 0.5 },
      );
    }
  }
  // 後ろ髪の、つむじから頭の横まで。かぶりものがあれば、その中へ沈める
  const crownTo = (d) => under
    ? [scalp(180 + d, 40, -0.05), scalp(180 + d, 18, -0.012)]
    : [scalp(180 + d * 0.65, 74, 0), scalp(180 + d, 36, 0.012)];
  if (nape) {
    for (const [d, end] of [[78, -24], [-78, -24], [52, -38], [-52, -38], [26, -44], [-26, -44], [0, -50]]) {
      strand([...crownTo(d), scalp(180 + d, 0, 0.018), scalp(180 + d * 0.92, end, 0.03)], 0.058, { from: 0.16, to: 0.02, belly: 0.55 });
    }
  }
  if (back) {
    // 背中へ垂れる髪。頭の動きに少し遅れてなびく
    const bone = { from: "head", to: "cape", weight: (x, y) => (0.05 - y) * 2.2 };
    [82, -82, 56, -56, 28, -28, 0].forEach((d, i) => {
      const end = 0.16 - back * (1.12 - Math.abs(d) * 0.0052 - (i % 2) * 0.06);
      const [x, y, z] = scalp(180 + d, -4, 0.012);
      const tuck = 1 - Math.min(0.45, back * 1.3); // 長いほど毛先をまとめる
      strand(
        [...crownTo(d), [x, y, z], [x * (0.5 + tuck * 0.5), y + (end - y) * 0.55, z - 0.012], [x * tuck, end, z - 0.03 - back * 0.05]],
        0.062,
        { bone, from: 0.14, to: end, belly: 0.62, steps: 8 },
      );
    });
  }
  if (spiky) {
    // 逆立った毛束。えりあしから頭のてっぺんへ、順に重ねる
    for (const [az, el, len, w] of [
      [180, -26, 0.1, 0.06], [146, -22, 0.1, 0.058], [-146, -22, 0.1, 0.058], [112, -8, 0.09, 0.052], [-112, -8, 0.09, 0.052],
      [164, 8, 0.13, 0.066], [-164, 8, 0.13, 0.066], [128, 18, 0.13, 0.062], [-128, 18, 0.13, 0.062],
      [180, 36, 0.15, 0.07], [140, 44, 0.14, 0.064], [-140, 44, 0.14, 0.064], [94, 38, 0.12, 0.056], [-94, 38, 0.12, 0.056],
      [170, 68, 0.16, 0.066], [60, 66, 0.13, 0.056], [-60, 66, 0.13, 0.056],
    ]) {
      const [x, y, z] = scalp(az, el - 5, len);
      strand([scalp(az, el + 20, -0.03), scalp(az, el + 5, 0.03), [x, y + 0.012, z]], w, { thick: 0.62, root: 0.8, belly: 0.3, from: 0.12, to: -0.06 });
    }
  }
}

/**
 * 頭にかぶさる丸み。形と、顔との境目の線を同じ寸法から作る。
 * @param {number[]} r 半径 [x, y, z]
 * @param {number} y 中心の高さ（頭の骨から）
 * @param {{z?:number, open?:number, on?:object}} o
 *   open … 額のどの高さで口が開くか。前後の位置はここから決まる（z を渡せば、それを使う） / on … 下になる面
 */
function dome([rx, ry, rz], y, { open = 0.24, on = HEAD, z = null } = {}) {
  z ??= on.z(0, open - FACE_Y) - rz * Math.sqrt(1 - ((open - y) / ry) ** 2);
  return {
    z,
    add: (s, color) => s.add(ball(rx, ry, rz, 26), "head", color, [0, y, z]),
    covers: ([px, py, pz]) => (px / rx) ** 2 + ((py - y) / ry) ** 2 + ((pz - z) / rz) ** 2 < 1,
  };
}

/**
 * かぶりものの開いた口のふち。頭とかぶりものが交わる線をたどるので、めり込んで途切れない。
 * @param {ReturnType<typeof dome>[]} domes @param {{r?:number, on?:object}} o on は下になる面
 */
function brim(s, domes, color, { r = 0.012, on = HEAD } = {}) {
  const points = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const at = (spread) => {
      const [x, y, z] = on.point([Math.sin(spread) * Math.sin(a), Math.sin(spread) * Math.cos(a), Math.cos(spread)]);
      return [x, y + FACE_Y, z];
    };
    let [open, shut] = [0, Math.PI];
    for (let n = 0; n < 14; n++) {
      const mid = (open + shut) / 2;
      if (domes.some((d) => d.covers(at(mid)))) shut = mid;
      else open = mid;
    }
    points.push(at(shut));
  }
  s.add(loop(points, r, { steps: 40 }), "head", color);
}

/** 胴・手足。robe を渡すと足元まで隠れるローブになる */
function body(s, o) {
  const { top, pants = DARK, boots = LEATHER, sleeve = top, glove = SKIN, belt = LEATHER } = o;
  const { trim = null, robe = null, tunic = null, fat = 0, pads = null, padSize = 1 } = o;
  const hip = s.rig.hips.at[1];
  const torso = s.rig.head.at[1] - 0.02 - hip;
  const w = 1 + fat;

  // 胴。鎧を着ていれば、胸が張って腰でくびれる
  const chest = pads !== null
    ? [[0.09, -0.088], [0.108, -0.05], [0.1, 0.005], [0.122, torso * 0.42], [0.127, torso * 0.62], [0.106, torso - 0.055], [0.06, torso - 0.03]]
    : [[0.09, -0.088], [0.114, -0.05], [0.106, 0.02], [0.12, torso * 0.52], [0.106, torso - 0.065], [0.058, torso - 0.03]];
  s.add(lathe([[0, -0.09], ...soft(chest, { closed: false, per: 2 }), [0, torso - 0.03]], 18).scale(w, 1, w * 0.86), "chest", top);
  if (pads !== null) {
    // 首まわりの鎧と、そのふち
    const y = torso - 0.055;
    s.add(lathe([[0.05, y + 0.055], [0.066, y + 0.05], [0.076, y + 0.024], [0.104, y], [0.1, y - 0.012], [0.05, y + 0.01]], 18).scale(w, 1, w * 0.94), "chest", pads);
    if (trim !== null) s.add(ring(0.103, 0.008, 22).rotateX(Math.PI / 2).scale(w, 1, w * 0.94), "chest", trim, [0, y - 0.004, 0]);
  }
  if (belt !== null) s.add(ring(0.112, 0.018, 20).rotateX(Math.PI / 2).scale(w, 1, w * 0.88), "hips", belt, [0, 0.03, 0]);
  if (belt !== null) s.add(rbox(0.048, 0.042, 0.02), "hips", GOLD, [0, 0.03, 0.112 * w]);

  for (const [n, k] of SIDES) {
    // 脚と靴
    const leg = hip - 0.02;
    if (robe !== null) {
      // 足元まで隠れる服では、脚を振らせない。踏み込んだときに靴が裾を突き抜けるため
      s.add(ball(0.058 * w, 0.05, 0.082 * w, 12), "hips", boots, [k * 0.07, -leg + 0.025, 0.02]);
    } else {
      s.add(tube([[0, -0.03, 0], [0, -leg * 0.55, 0], [0, -leg + 0.03, 0]], [0.046 * w, 0.053 * w, 0.048 * w], { seg: 9 }), `leg${n}`, pants);
      s.add(ball(0.058 * w, 0.05, 0.082 * w, 14), `leg${n}`, boots, [0, -leg + 0.025, 0.02]);
      // 履き口。上へ少し広がる
      s.add(lathe([[0.046 * w, -0.03], [0.055 * w, -0.02], [0.056 * w, 0.01], [0.063 * w, 0.035], [0.058 * w, 0.04], [0.046 * w, 0.03]], 14), `leg${n}`, boots, [0, -leg + 0.055, 0]);
    }
    // 腕。二の腕・前腕・手
    s.add(tube([[0, 0, 0], [k * 0.018, -0.055, 0], [k * 0.03, -0.105, 0]], [0.05 * w, 0.046 * w, 0.042 * w], { seg: 9 }), `arm${n}`, sleeve);
    const wrist = [k * 0.005, -0.11, 0];
    s.add(ball(0.047 * w, 0.047 * w, 0.047 * w, 12), `hand${n}`, glove);
    if (robe !== null) {
      // 口の広がった袖。中から手がのぞく
      s.add(lathe([[0, 0.044], [0.026, 0.038], [0.042, 0.018], [0.046, -0.03], [0.056, -0.07], [0.07, -0.1], [0.062, -0.102], [0.04, -0.07], [0, -0.06]], 16), `fore${n}`, sleeve, [k * 0.003, 0, 0]);
      if (trim !== null) s.add(ring(0.067, 0.01, 18).rotateX(Math.PI / 2), `fore${n}`, trim, [k * 0.003, -0.098, 0]);
    } else {
      s.add(tube([[0, 0, 0], [k * 0.003, -0.05, 0], [k * 0.005, -0.09, 0]], [0.043 * w, 0.042 * w, 0.04 * w], { seg: 9 }), `fore${n}`, sleeve);
      if (glove !== SKIN) {
        // 手袋や籠手の、広がった口
        const r = w * (pads !== null ? 1.14 : 1);
        s.add(lathe([[0.036 * w, -0.01], [0.044 * w, 0], [0.049 * r, 0.03], [0.057 * r, 0.054], [0.05 * r, 0.056], [0.036 * w, 0.03]], 14), `fore${n}`, glove, wrist);
        if (trim !== null) s.add(ring(0.055 * r, 0.008, 16).rotateX(Math.PI / 2), `fore${n}`, trim, [wrist[0], wrist[1] + 0.055, 0]);
      } else if (trim !== null) {
        s.add(ring(0.043 * w, 0.011, 14).rotateX(Math.PI / 2), `fore${n}`, trim, [wrist[0], wrist[1] + 0.035, 0]);
      }
    }
    if (pads !== null) pauldron(s, n, k, pads, trim, padSize);
  }

  if (robe !== null) {
    const h = hip - 0.02;
    s.add(lathe([...soft([[0.1, 0.05], [0.124, 0.0], [0.156, -h * 0.5], [0.2, -h * 0.93], [0.207, -h]], { closed: false, per: 2 }), [0.17, -h], [0.09, 0]], 22), "hips", robe);
    if (trim !== null) s.add(ring(0.204, 0.015, 26).rotateX(Math.PI / 2), "hips", trim, [0, -h + 0.012, 0]);
  }
  if (tunic !== null) {
    // 左右に分けて、それぞれの脚の動きに裾をついて来させる
    const skirt = [...soft([[0.1, 0.05], [0.123, 0.0], [0.146, -0.055], [0.168, -0.1]], { closed: false, per: 2 }), [0.152, -0.106], [0.09, 0]];
    for (const [n, k] of SIDES) {
      const follow = { from: "hips", to: `leg${n}`, weight: (x, y) => Math.min(1, Math.abs(x) / 0.07) * Math.min(1, -y / 0.09) * 0.85 };
      s.add(lathe(skirt, 11, { start: k > 0 ? 0 : Math.PI, sweep: Math.PI }).scale(w, 1, w * 0.95), follow, tunic);
    }
  }
}

/** 肩当て。丸い板を2枚重ね、ふちに沿って飾りを回す */
function pauldron(s, n, k, color, trim, size) {
  const at = [k * 0.01, 0.008, 0];
  const opts = { rot: [0, 0, k * -0.28], scale: size };
  const add = (geo, c) => s.add(geo, `arm${n}`, c, at, opts);
  add(lathe([[0, 0.02], [0.07, 0], [0.076, -0.04], [0.084, -0.042], ...soft([[0.082, -0.01], [0.07, 0.03], [0, 0.05]], { closed: false, per: 2 })], 18), darker(color, 0.12));
  add(lathe([[0, 0.012], [0.082, 0], ...soft([[0.091, 0], [0.086, 0.03], [0.062, 0.062], [0.03, 0.076], [0, 0.08]], { closed: false, per: 2 })], 18), color);
  if (trim !== null) add(ring(0.088, 0.0095, 20).rotateX(Math.PI / 2), trim);
}

/** マント。上は肩に留まり、裾が cape の骨でなびく */
function cape(s, color, { width = 0.16, len = 0.34, lining = null, collar = null } = {}) {
  const swing = { from: "chest", to: "cape", weight: (x, y) => (0.13 - y) * 3.6 };
  const top = s.rig.cape.at[1] - s.rig.chest.at[1];
  const sheet = (off, grow) => (u, v) => {
    const a = (u - 0.5) * (1.9 + v * 0.35);
    const r = width * (0.82 + v * 0.75) + grow;
    // 裾へ向かって、ひだが深くなる。両端は丸く持ち上げる
    const fold = Math.cos((u - 0.5) * Math.PI * 6) * 0.016 * v ** 1.4;
    const drop = v * len * (1 - 0.16 * Math.abs(u * 2 - 1) ** 3.2 * v);
    return [Math.sin(a) * (r + fold), top - drop, -Math.cos(a) * (r * 0.72 + fold) - 0.01 + off];
  };
  s.add(cloth(sheet(0, 0), 16, 6, 0.014), swing, color);
  if (lining !== null) s.add(cloth(sheet(0.012, -0.004), 16, 6, 0.008), swing, lining, [0, 0, 0], { line: false });
  if (collar !== null) s.add(ring(0.105, 0.036, 20).rotateX(Math.PI / 2).scale(1.15, 1, 1), "chest", collar, [0, top - 0.005, -0.01]);
}

// ---------------------------------------------------------------- かぶりもの

/** 閉じた兜の、顔の側の面。あごへ向かって細くなる */
const VISOR = skull(0.2, 0.186, 0.194, { chin: 0.2 });

/** 兜。頭の後ろ半分と額を覆う。visor なら顔も閉じる */
function helmet(s, color, { trim = GOLD, visor = false } = {}) {
  const top = dome([0.212, 0.202, 0.202], 0.182, visor ? { z: -0.028 } : {});
  top.add(s, color);
  if (visor) {
    s.add(VISOR.geometry(26), "head", color, [0, FACE_Y, 0]);
    // のぞき穴の奥で、目だけが光る
    drawSlit(s, VISOR);
    lampEyes(s, VISOR, VISOR_LAMP, { slant: 0.25 });
    // 鼻筋からあごへ通る峰
    const on = (y) => [0, FACE_Y + y, VISOR.z(0, y) + 0.004];
    s.add(tube([on(0.1), on(0.04), on(-0.03), on(-0.09), on(-0.15)], [0.012, 0.016, 0.015, 0.013, 0.005], { seg: 8, steps: 8 }), "head", trim);
    // 息を通す切れ込み
    for (const [, k] of SIDES) {
      for (const [x, y, h] of [[0.042, -0.088, 0.022], [0.066, -0.084, 0.02], [0.09, -0.076, 0.016]]) {
        s.add(ball(0.0065, h, 0.007, 8), "head", 0x2a2233, [k * x, FACE_Y + y, VISOR.z(x, y)], { rot: [0.42, 0, k * 0.12], line: false });
      }
    }
  }
  brim(s, [top], trim, { r: 0.015, on: visor ? VISOR : HEAD });
  // 頭頂の峰と、首の後ろを守る重ね板
  const ridge = (a) => [0, 0.182 + Math.sin(a) * 0.205, top.z + Math.cos(a) * 0.205];
  s.add(tube([0.9, 1.3, 1.8, 2.3, 2.8, 3.2].map(ridge), [0.006, 0.013, 0.015, 0.015, 0.012, 0.005], { seg: 7, steps: 12 }), "head", darker(color, 0.14));
  for (const i of [1, 0]) {
    const plateAt = (u, v) => {
      const a = (u - 0.5) * (2.4 - i * 0.2);
      const near = 1 - Math.abs(u * 2 - 1) ** 3; // 端へ行くほど細く、頭に沿わせる
      const r = 0.192 + v * 0.034 * near + i * 0.006 * near;
      return [Math.sin(a) * r, 0.1 - (i * 0.045 + v * 0.055) * (0.3 + near * 0.7), top.z - Math.cos(a) * r * 0.97];
    };
    s.add(cloth(plateAt, 14, 2, 0.012), "head", i ? darker(color, 0.12) : color);
  }
}

/** 冠。波打つふちの先に宝玉をのせる */
function crown(s, color, { y = 0.33, r = 0.115, points = 6, h = 0.075, jewel = 0xe23c5a } = {}) {
  const around = points * 6;
  const tip = (u) => Math.abs(Math.cos(u * Math.PI * points)) ** 2.4;
  const band = new THREE.CylinderGeometry(1, 1, 1, around, 3, true);
  // 帯の表と裏。上のふちだけを山形に持ち上げる
  for (const inside of [false, true]) {
    const geo = band.clone();
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = p.getY(i) + 0.5;
      const u = Math.atan2(p.getX(i), p.getZ(i)) / (Math.PI * 2);
      const out = r * (0.96 + v * 0.16 + v * tip(u) * 0.06) - (inside ? 0.012 : 0);
      p.setXYZ(i, p.getX(i) * out, -0.03 + v * (0.05 + tip(u) * h), p.getZ(i) * out);
    }
    if (inside) geo.index.array.reverse();
    geo.computeVertexNormals();
    s.add(geo, "head", inside ? darker(color, 0.25) : color, [0, y, -0.01], { line: !inside });
  }
  band.dispose();
  s.add(ring(r * 0.98, 0.012, 24).rotateX(Math.PI / 2), "head", color, [0, y - 0.026, -0.01]);
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    // 山の芯。帯だけだと、横から見たときに薄い線になる
    const [sin, cos] = [Math.sin(a) * r, Math.cos(a) * r];
    s.add(tube([[sin * 1.02, -0.01, cos * 1.02], [sin * 1.1, h * 0.5, cos * 1.1], [sin * 1.15, h + 0.02, cos * 1.15]], [0.02, 0.014, 0.006]), "head", color, [0, y, -0.01]);
    s.add(ball(0.017, 0.017, 0.017, 9), "head", i % 2 ? WHITE : jewel, [Math.sin(a) * r * 1.18, y + 0.03 + h, Math.cos(a) * r * 1.18 - 0.01], { line: false });
    s.add(ball(0.012), "head", i % 2 ? jewel : WHITE, [Math.sin(a) * r * 1.02, y + 0.004, Math.cos(a) * r * 1.02 - 0.01], { line: false });
  }
}

/** 兜の横に付ける小さな翼。羽根を3枚重ねる */
function helmWings(s, color, { size = 1 } = {}) {
  for (const [, k] of SIDES) {
    [[0.05, 0.2], [0.0, 0.17], [-0.05, 0.12]].forEach(([rise, len], i) => {
      const at = [k * 0.196, 0.2 - i * 0.026, 0.0];
      s.add(lock([[0, 0, 0], [k * 0.03, 0.05 + rise, -len * 0.45], [k * 0.035, 0.09 + rise * 2.1, -len]], 0.036 - i * 0.003, { up: [k, 0, 0.25], thick: 0.35, root: 0.6 }), "head", i === 1 ? lighter(color, 0.25) : color, at, { scale: size });
    });
    s.add(ball(0.026, 0.03, 0.03, 10), "head", color, [k * 0.206, 0.19, 0.008]);
  }
}

/** 曲がった角 */
function horns(s, color, { r = 0.04, size = 1, x = 0.12, y = 0.27, curl = 0.4 } = {}) {
  for (const [, k] of SIDES) {
    s.add(tube([[0, 0, 0], [k * 0.07 * size, 0.045 * size, -0.02], [k * 0.1 * size, 0.12 * size, 0], [k * (0.1 - curl * 0.1) * size, 0.2 * size, 0.03]], [r, r * 0.82, r * 0.5, 0.004], { seg: 9, steps: 9 }), "head", color, [k * x, y, -0.01]);
  }
}

/** 頭巾。先のたれた袋と、肩にかかる裾 */
function hood(s, color, { trim = null, peak = 0 } = {}) {
  const top = dome([0.226, 0.214, 0.212], 0.17, { open: 0.284 });
  top.add(s, color);
  brim(s, [top], trim ?? darker(color, 0.18), { r: trim === null ? 0.013 : 0.018 });
  if (peak) s.add(tube([[0, 0.27, -0.06], [0, 0.35, -0.15], [0, 0.31, -0.21 - peak * 0.5], [0, 0.23, -0.25 - peak]], [0.13, 0.095, 0.055, 0.008], { seg: 12, steps: 9 }), "head", color);
  s.add(lathe([[0.09, 0.05], ...soft([[0.12, 0.035], [0.158, 0.0], [0.182, -0.05]], { closed: false }), [0.17, -0.056], [0.1, -0.02]], 20), "chest", color, [0, s.rig.cape.at[1] - s.rig.chest.at[1] + 0.005, 0]);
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
    const edge = Array.from({ length: 22 }, (_, i) => [Math.sin((i / 22) * Math.PI * 2) * 0.152, Math.cos((i / 22) * Math.PI * 2) * 0.152]);
    put(shell(edge, { bulge: 0.036 }), color, 0);
    put(ring(0.15, 0.017, 26), trim, 0);
    put(ring(0.092, 0.006, 22), trim, 0.024, { line: false });
    put(ball(0.045, 0.045, 0.03, 14), trim, 0.036);
  } else {
    // 角を立てる点だけ true。ほかは曲線でつなぐ
    const k = shape === "tower"
      ? [[-0.145, 0.19, true], [-0.07, 0.218], [0, 0.226], [0.07, 0.218], [0.145, 0.19, true], [0.152, 0], [0.138, -0.19, true], [0, -0.242, true], [-0.138, -0.19, true], [-0.152, 0]]
      : [[-0.142, 0.172, true], [-0.07, 0.178], [0, 0.206, true], [0.07, 0.178], [0.142, 0.172, true], [0.146, 0.04], [0.098, -0.12], [0, -0.246, true], [-0.098, -0.12], [-0.146, 0.04]];
    const bulge = 0.036;
    put(shell(soft(k), { bulge }), color, 0);
    put(loop(soft(k, { per: 4 }).map(([x, y]) => [x, y, 0]), 0.0155), trim, 0);
    for (const [x, y, corner] of k) if (corner) put(ball(0.021, 0.021, 0.021, 10).translate(x, y, 0), trim, 0);
    put(ball(0.018, 0.115, 0.012, 10), emblem, bulge - 0.004, { line: false });
    put(ball(0.078, 0.018, 0.012, 10), emblem, bulge - 0.004, { line: false });
    put(ball(0.03, 0.03, 0.018, 12), trim, bulge, { line: false });
  }
}

/** 長い柄。握りの位置が原点 */
function pole(s, color, { bone = "handR", up = 0.42, down = 0.26, r = 0.016 } = {}) {
  s.held(cyl(r, r, up + down, 9), bone, color, [0, (up - down) / 2, 0]);
  s.held(ball(r * 1.6, r * 1.6, r * 1.6, 10), bone, GOLD, [0, -down, 0]);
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
    const pts = soft([[0, 0.02, true], [0.045, 0.1], [0.1, 0.16, true], [0.2, 0.198], [0.31, 0.2, true], [0.335, 0.1], [0.33, 0.0, true], [0.28, 0.04], [0.22, -0.07, true], [0.16, 0.0], [0.08, -0.1, true], [0.045, -0.03]], { per: 2 });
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
 * shot:   飛ばすものの形（遠距離）。effects.js の SOLIDS の名前
 * trail:  斬撃の軌跡（近接）。null なら出さない
 * gown:   裾の長い服か（歩幅を小さくする）
 * muzzle: 弾が出る場所。[骨, 握った向きでの位置]
 */
const CHARACTERS = {
  // ------------------------------------------------------------ チェス
  pawn: {
    attack: "thrust", skill: "raise", stance: "spear", trail: "stab",
    make(s, c) {
      face(s, { ear: null, eye: { iris: 0x8a5426, lid: 0.03 }, brow: 0x6b4a33, brows: { tilt: 0.2 } });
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
      face(s, { ear: null, eye: { iris: 0x2f6fb8, slant: 0.16, lid: 0.1 }, brow: DARK, brows: { tilt: 0.42 }, mouth: { shape: "flat" } });
      // 馬の頭をかたどった兜
      const coat = lighter(c, 0.25);
      const helm = dome([0.212, 0.202, 0.204], 0.185);
      helm.add(s, coat);
      brim(s, [helm], darker(c, 0.1), { r: 0.014 });
      s.add(tube([[0, 0.29, 0.0], [0, 0.35, 0.12], [0, 0.29, 0.26]], [0.14, 0.105, 0.075], { seg: 14, steps: 8 }), "head", coat);
      s.add(ball(0.078, 0.062, 0.05), "head", WHITE, [0, 0.28, 0.285]);
      for (const [, k] of SIDES) {
        s.add(ball(0.012), "head", DARK, [k * 0.03, 0.29, 0.332], { line: false });
        s.add(ball(0.02, 0.028, 0.02), "head", DARK, [k * 0.098, 0.365, 0.13], { line: false });
        s.add(lock([[0, 0, 0], [k * 0.014, 0.07, 0], [k * 0.02, 0.15, -0.012]], 0.04, { up: [k * 0.4, 0, 1], thick: 0.6, root: 0.75 }), "head", coat, [k * 0.075, 0.38, 0.0]);
        s.add(lock([[0, 0, 0], [k * 0.012, 0.05, 0], [k * 0.016, 0.105, -0.008]], 0.022, { up: [k * 0.4, 0, 1], thick: 0.5, root: 0.75 }), "head", lighter(c, 0.7), [k * 0.077, 0.395, 0.017], { line: false });
      }
      // たてがみ
      const mane = darker(c, 0.35);
      for (let i = 0; i < 7; i++) {
        const a = 1.15 + i * 0.36;
        const on = (t, r) => [0, 0.185 + Math.sin(t) * r, -0.03 + Math.cos(t) * r];
        for (const [, k] of SIDES) {
          const [x, w] = [k * 0.03, 0.052 - Math.abs(i - 3) * 0.003];
          const [, y1, z1] = on(a + 0.26, 0.27);
          const [, y2, z2] = on(a + 0.72, 0.265);
          s.add(lock([[x * 0.3, ...on(a, 0.19).slice(1)], [x, y1, z1], [x * 2, y2, z2]], w, { thick: 0.6, root: 0.75, up: [k * 0.45, Math.sin(a + 0.3), Math.cos(a + 0.3)] }), "head", mane);
        }
      }
      body(s, { top: STEEL, tunic: c, pants: IRON, sleeve: IRON, glove: STEEL, boots: STEEL, pads: STEEL, trim: GOLD });
      cape(s, c, { lining: darker(c) });
      sword(s, "handR", { gemColor: 0xc9a6ff });
      shield(s, { color: c });
    },
  },

  bishop: {
    gown: true, attack: "cast", skill: "raise", stance: "staff", shot: "holy", muzzle: ["handR", [0, 0.5, 0]],
    make(s, c) {
      face(s, { eye: { iris: 0x5c8f3f, slant: -0.12, lid: 0.12 }, brow: 0xb9a68c, brows: { tilt: -0.12, arch: 0.009 } });
      hair(s, 0xe9dcc0, { fringe: 4, nape: true, under: true });
      // 司教帽
      const mitre = soft([[-0.15, -0.02, true], [-0.172, 0.09], [-0.1, 0.22], [0, 0.32, true], [0.1, 0.22], [0.172, 0.09], [0.15, -0.02, true]]);
      for (const z of [0.06, -0.1]) {
        s.add(plate(mitre, 0.07, 0.02), "head", WHITE, [0, 0.29, z], { rot: [z > 0 ? -0.14 : 0.14, 0, 0] });
      }
      s.add(lathe([[0.17, -0.032], [0.196, -0.03], [0.2, 0.002], [0.192, 0.035], [0.17, 0.037]], 24), "head", c, [0, 0.29, -0.02]);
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
      lampEyes(s, flatFace(0.183), VISOR_LAMP, { y: 0.01, w: 0.026, h: 0.028 });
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
    gown: true, attack: "cast", skill: "raise", stance: "staff", shot: "star", muzzle: ["handR", [0, 0.36, 0]],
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
      s.add(lathe([...soft([[0.1, 0.05], [0.136, 0.012], [0.19, -0.075], [0.226, -h * 0.68], [0.255, -h + 0.02]], { closed: false }), [0.22, -h + 0.015], [0.09, 0]], 24), "hips", c);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        s.add(ball(0.05, 0.035, 0.05), "hips", WHITE, [Math.sin(a) * 0.23, -h + 0.03, Math.cos(a) * 0.23]);
      }
      s.add(ring(0.095, 0.03, 20).rotateX(Math.PI / 2), "chest", WHITE, [0, s.rig.cape.at[1] - s.rig.chest.at[1], 0]);
      cape(s, darker(c, 0.25), { len: 0.38, width: 0.15, lining: GOLD });
      pole(s, GOLD, { up: 0.28, down: 0.14, r: 0.015 });
      s.held(plate(soft([[0, -0.065, true], [0.05, -0.008], [0.066, 0.036], [0.038, 0.068], [0, 0.04, true], [-0.038, 0.068], [-0.066, 0.036], [-0.05, -0.008]]), 0.05, 0.018), "handR", 0xff5aa8, [0, 0.34, 0], { glow: 0.55 });
    },
  },

  king: {
    attack: "smash", skill: "raise", stance: "mace", trail: "crush", size: 1.04,
    rig: { leg: 0.19, torso: 0.22, wide: 0.02 },
    make(s, c) {
      const white = 0xf4ecdc;
      face(s, { eye: { iris: 0x6a4526, lid: 0.13, slant: 0.06 }, brow: darker(white, 0.3), brows: { tilt: 0.3, thick: 0.02, len: 0.037 }, mouth: { shape: "flat" } });
      hair(s, white, { fringe: 0, sides: false, back: 0.15 });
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
      hair(s, 0x8a4b26, { spiky: true, sweep: 9, over: 0.014, drop: 7 });
      s.add(ring(0.203, 0.011, 28).scale(1, 0.97, 2), "head", c, [0, 0.232, -0.012], { rot: [Math.PI / 2 - 0.12, 0, 0] });
      for (const [, k] of SIDES) {
        s.add(lock([[0, 0, 0], [k * 0.04, -0.05, -0.09], [k * 0.07, -0.05, -0.2]], 0.034, { up: [0, 1, 0.4], thick: 0.3 }), "head", c, [k * 0.01, 0.22, -0.23]);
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
      s.add(lock([[0, 0.36, 0.05], [0, 0.5, 0.0], [0, 0.5, -0.15], [0, 0.33, -0.28]], 0.062, { up: [1, 0, 0], thick: 0.62, root: 0.45, belly: 0.55, seg: 8, steps: 9 }), "head", c);
      s.add(lock([[0, 0.38, -0.02], [0, 0.44, -0.12], [0, 0.36, -0.22], [0, 0.22, -0.27]], 0.05, { up: [1, 0, 0], thick: 0.75, belly: 0.55 }), "head", darker(c, 0.15));
      s.add(ball(0.032, 0.024, 0.04, 10), "head", GOLD, [0, 0.385, 0.03]);
      helmWings(s, GOLD);
      body(s, { top: WHITE, tunic: c, pants: STEEL, sleeve: STEEL, glove: WHITE, boots: WHITE, pads: WHITE, padSize: 1.25, trim: GOLD, fat: 0.18 });
      s.add(gem(0.04), "chest", c, [0, 0.07, 0.125], { glow: 0.5 });
      cape(s, c, { len: 0.38, width: 0.19, lining: darker(c) });
      sword(s, "handR", { len: 0.46, w: 0.1, blade: 0xe6f0ff, gemColor: 0x7ec8ff });
      shield(s, { color: c, size: 1.18 });
    },
  },

  archer: {
    attack: "bow", skill: "bow", stance: "bow", shot: "arrow", muzzle: ["handL", [0, 0, 0.05]],
    bow: true,
    make(s, c) {
      const leaf = darker(c, 0.35);
      face(s, { eye: { iris: 0x3c9a4e, slant: 0.16, lash: 1.2 }, brow: 0xc99a3a, brows: { tilt: 0.2 }, ear: "elf" });
      hair(s, 0xf0c860, { sweep: 7, under: true });
      hood(s, leaf, { peak: 0.1 });
      s.add(lock([[0, 0, 0], [0.035, 0.09, -0.03], [0.02, 0.21, -0.11]], 0.034, { up: [1, 0, 0.3], thick: 0.3, root: 0.3 }), "head", 0xffe08a, [0.18, 0.26, -0.03]);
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
    gown: true, attack: "cast", skill: "raise", stance: "staff", shot: "holy", muzzle: ["handR", [0, 0.48, 0]],
    make(s, c) {
      face(s, { ear: null, eye: { iris: 0x2f9aa8, slant: -0.14, lash: 1.3, lid: 0.04 }, brow: 0xd9a25a, brows: { tilt: -0.2, arch: 0.01, thick: 0.01 }, mouth: { w: 0.028 } });
      hair(s, 0xf2c078, { sweep: -6, under: true });
      // 頭巾
      const veil = dome([0.224, 0.208, 0.212], 0.185, { open: 0.288 });
      veil.add(s, WHITE);
      brim(s, [veil], c, { r: 0.017 });
      s.add(cloth((u, v) => {
        const a = (u - 0.5) * 2.5;
        const r = 0.206 + v * 0.03 + Math.cos((u - 0.5) * Math.PI * 6) * 0.012 * v;
        return [Math.sin(a) * r, 0.18 - v * (0.29 - 0.07 * Math.abs(u * 2 - 1) ** 3), -Math.cos(a) * r * 0.95 - 0.03];
      }, 14, 5, 0.018), { from: "head", to: "cape", weight: (x, y) => (0.08 - y) * 2.5 }, WHITE);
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
    gown: true, attack: "cast", skill: "raise", stance: "staff", shot: "fire", muzzle: ["handR", [0, 0.5, 0]],
    make(s, c) {
      const white = 0xe9e4f2;
      face(s, { eye: { iris: 0x3f6fc4, lid: 0.1, slant: -0.12 }, brow: darker(white, 0.25), brows: { tilt: -0.1, arch: 0.01, thick: 0.02, len: 0.037 }, mouth: { w: 0.02 } });
      hair(s, white, { fringe: 0, back: 0.12, under: true });
      beard(s, white, { len: 0.22, curl: -0.03 });
      // 先の折れた大きな帽子
      s.add(lathe([[0, 0.05], ...soft([[0.15, 0.05], [0.23, 0.028], [0.3, -0.008], [0.312, -0.022]], { closed: false }), [0.28, -0.028], [0.13, 0.0]], 28), "head", c, [0, 0.26, -0.03], { rot: [-0.2, 0, 0] });
      s.add(tube([[0, 0.28, -0.03], [0, 0.4, -0.06], [0.03, 0.52, -0.12], [0.12, 0.56, -0.2]], [0.175, 0.125, 0.065, 0.012], { seg: 16, steps: 10 }), "head", c);
      s.add(ring(0.172, 0.022, 26).rotateX(Math.PI / 2), "head", GOLD, [0, 0.315, -0.035], { rot: [-0.2, 0, 0] });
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
      hair(s, 0x6b4630, { sweep: -10, under: true, nape: true, drop: 8 });
      // バンダナ
      s.add(ball(0.222, 0.136, 0.214, 24), "head", c, [0, 0.286, -0.032]);
      s.add(ring(0.212, 0.018, 28).scale(1, 0.97, 1), "head", cloth_, [0, 0.262, -0.028], { rot: [Math.PI / 2 - 0.1, 0, 0] });
      for (const [, k] of SIDES) {
        s.add(lock([[0, 0, 0], [k * 0.05, -0.04, -0.08], [k * 0.09, -0.12, -0.13]], 0.038, { up: [0, 0.6, -1], thick: 0.3 }), "head", c, [k * 0.012, 0.225, -0.235]);
      }
      body(s, { top: cloth_, tunic: 0x4a3c30, pants: 0x4a3c30, sleeve: SKIN, glove: LEATHER, belt: LEATHER, trim: LEATHER });
      // 口元まで上げた襟巻き
      s.add(ring(0.115, 0.045, 22).rotateX(Math.PI / 2), "chest", c, [0, s.rig.cape.at[1] - s.rig.chest.at[1] + 0.015, 0.01]);
      s.add(cloth((u, v) => [(u - 0.5) * 0.1 + 0.05, 0.15 - v * 0.24, -0.13 - v * 0.05], 2, 4, 0.02), { from: "chest", to: "cape", weight: (x, y) => (0.13 - y) * 5 }, c);
      for (const [n] of SIDES) sword(s, `hand${n}`, { len: 0.24, w: 0.07, guard: cloth_ });
    },
  },

  dragoon: {
    attack: "thrust", skill: "dive", stance: "spear", trail: "stab", size: 1.04,
    rig: { leg: 0.22, torso: 0.21 },
    make(s, c) {
      const scale = darker(c, 0.35);
      face(s, { ear: null, eye: { iris: 0x3b74d0, slant: 0.22, lid: 0.13 }, brow: DARK, brows: { tilt: 0.4 }, blush: false, mouth: { shape: "flat" } });
      hair(s, 0x2b3550, { fringe: 0, under: true, back: 0.22 });
      // 竜の頭の兜。上あごが庇になる
      const helm = dome([0.224, 0.206, 0.214], 0.194, { open: 0.244 });
      helm.add(s, c);
      brim(s, [helm], scale, { r: 0.014 });
      s.add(tube([[0, 0.3, 0.02], [0, 0.335, 0.15], [0, 0.275, 0.27]], [0.135, 0.1, 0.052], { seg: 14, steps: 8, flat: 1.1 }), "head", c);
      // 鼻先から後ろへ続く、背びれ
      for (let i = 0; i < 4; i++) {
        const a = 1.0 + i * 0.5;
        const on = (t, r) => [0, 0.198 + Math.sin(t) * r, -0.03 + Math.cos(t) * r];
        s.add(lock([on(a, 0.19), on(a + 0.18, 0.255), on(a + 0.5, 0.3 - i * 0.008)], 0.05, { up: [1, 0, 0], thick: 0.3, root: 0.9, belly: 0.2 }), "head", scale);
      }
      for (const [, k] of SIDES) {
        s.add(ball(0.026, 0.02, 0.026, 12), "head", 0xffd23f, [k * 0.09, 0.372, 0.13], { glow: 0.8 });
        s.add(ball(0.009, 0.011, 0.009), "head", scale, [k * 0.03, 0.3, 0.315], { line: false });
        s.add(fang(0.014, 0.05), "head", WHITE, [k * 0.045, 0.235, 0.262], { line: false });
        s.add(tube([[0, 0, 0], [k * 0.05, 0.05, -0.1], [k * 0.07, 0.13, -0.2]], [0.036, 0.028, 0.004], { seg: 9, steps: 7 }), "head", 0xf0dfb0, [k * 0.11, 0.34, -0.05]);
        // えらのように広がるひれ
        [[0.09, 0.16], [0.02, 0.15], [-0.05, 0.11]].forEach(([rise, len]) =>
          s.add(lock([[0, 0, 0], [k * len * 0.55, rise * 0.6, -0.04], [k * len, rise * 1.3, -0.1]], 0.034, { up: [k * 0.3, 0.2, 1], thick: 0.28, root: 0.8 }), "head", scale, [k * 0.205, 0.2, -0.045]),
        );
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
      const wraps = [dome([0.208, 0.198, 0.2], 0.186), dome([0.198, 0.122, 0.187], 0.054, { z: 0 })];
      for (const w of wraps) w.add(s, suit);
      brim(s, wraps, darker(suit, 0.2), { r: 0.011 });
      s.add(rbox(0.2, 0.06, 0.03, 0.01), "head", STEEL, [0, 0.262, 0.146], { rot: [-0.45, 0, 0] });
      s.add(ball(0.05), "head", suit, [0, 0.33, -0.16]);
      for (const x of [-0.05, 0, 0.05]) s.add(lock([[0, 0.33, -0.17], [x * 0.7, 0.39 - Math.abs(x) * 0.3, -0.25], [x * 1.4, 0.26 - Math.abs(x), -0.34]], 0.04, { up: [x * 6, 1, -0.6], thick: 0.6 }), "head", DARK);
      body(s, { top: suit, tunic: suit, pants: suit, sleeve: suit, glove: DARK, boots: DARK, belt: scarf, trim: scarf });
      s.add(ring(0.115, 0.042, 22).rotateX(Math.PI / 2), "chest", scarf, [0, s.rig.cape.at[1] - s.rig.chest.at[1] + 0.01, 0]);
      // 長くなびく襟巻き
      for (const [, k] of SIDES) {
        s.add(cloth((u, v) => [(u - 0.5) * 0.09 + k * 0.05 * (1 + v), 0.15 - v * 0.18, -0.12 - v * 0.22], 2, 5, 0.018), { from: "chest", to: "cape", weight: (x, y) => (0.14 - y) * 6 }, scarf);
      }
      // 反りのある刀
      s.held(plate(soft([[-0.022, 0, true], [-0.03, 0.22], [-0.078, 0.47, true], [-0.02, 0.38], [0.018, 0.2], [0.024, 0, true]]), 0.022, 0.008), "handR", 0xe8f1ff, [0, 0.06, 0]);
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
        const half = soft([[0.01, -0.05, true], [0.09, -0.08], [0.2, -0.15, true], [0.24, 0], [0.2, 0.15, true], [0.09, 0.08], [0.01, 0.05, true]]);
        s.held(plate(mirror(half, k), 0.036, 0.014), "handR", STEEL, [0, 0.38, 0]);
        s.held(plate(mirror([[0.03, -0.05], [0.11, -0.08], [0.11, 0.08], [0.03, 0.05]], k), 0.044, 0.006), "handR", c, [0, 0.38, 0], { line: false });
      }
      s.held(ball(0.035), "handR", GOLD, [0, 0.44, 0]);
    },
  },

  sniper: {
    attack: "gun", skill: "gun", stance: "gun", shot: "bullet", muzzle: ["handR", [0, 0.56, 0]],
    make(s, c) {
      face(s, { eye: { iris: 0x4a8a5a, slant: 0.14, lid: 0.15, only: 1 }, brow: 0x4f3423, brows: { tilt: 0.3 }, mouth: { shape: "smirk" } });
      hair(s, 0xb5652f, { fringe: 4, sweep: -12, back: 0.15, under: true });
      // 片目の照準器
      s.add(cyl(0.04, 0.045, 0.05, 12), "head", LEATHER, [-0.072, 0.147, 0.18], { rot: [Math.PI / 2, 0, 0.38] });
      s.add(ball(0.03, 0.03, 0.012), "head", 0x66f0ff, [-0.076, 0.147, 0.207], { glow: 0.9, line: false });
      s.add(ring(0.192, 0.012, 22), "head", LEATHER, [0, 0.16, 0], { rot: [Math.PI / 2, 0.1, 0] });
      // つばの広い帽子
      s.add(lathe([[0, 0.02], ...soft([[0.17, 0.02], [0.24, 0.008], [0.295, 0.018], [0.322, 0.046]], { closed: false }), [0.328, 0.032], [0.29, -0.006], [0.15, -0.01]], 28), "head", c, [0, 0.285, -0.02], { rot: [-0.18, 0, 0] });
      s.add(lathe(soft([[0.17, 0], [0.166, 0.08], [0.13, 0.13], [0.06, 0.118], [0, 0.115]], { closed: false }), 22), "head", c, [0, 0.285, -0.02], { rot: [-0.18, 0, 0] });
      s.add(ring(0.17, 0.018, 20).rotateX(Math.PI / 2), "head", 0xe0b04a, [0, 0.315, -0.024], { rot: [-0.18, 0, 0] });
      s.add(lock([[0, 0, 0], [0.05, 0.07, -0.06], [0.06, 0.1, -0.18]], 0.036, { up: [1, 0.2, 0], thick: 0.3, root: 0.3 }), "head", 0xf2efe2, [0.15, 0.32, -0.06]);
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
    gown: true, attack: "conjure", skill: "raise", stance: "book", shot: "ghost", muzzle: ["pet", [0, 0, 0.08]],
    rig: { extra: { pet: { parent: "chest", at: [-0.27, 0.62, 0.05] } } },
    make(s, c) {
      const deep = darker(c, 0.5);
      face(s, { ear: null, eye: { iris: 0x8b4fd0, slant: 0.08, lid: 0.13, lash: 1.2 }, brow: 0x6d5a86, brows: { tilt: 0.05 }, mouth: { shape: "flat" } });
      hair(s, 0xe8dcf6, { under: true });
      hood(s, deep, { trim: GOLD, peak: 0.06 });
      for (const [, k] of SIDES) s.add(lock([[0, 0, 0], [k * 0.035, 0.07, -0.005], [k * 0.05, 0.155, -0.02]], 0.058, { up: [k * 0.3, 0, 1], thick: 0.7, root: 0.85, belly: 0.25 }), "head", deep, [k * 0.11, 0.325, -0.05]);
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
    attack: "strum", skill: "strum", stance: "lute", shot: "note", muzzle: ["chest", [0, 0.05, 0.22]],
    make(s, c) {
      const deep = darker(c, 0.35);
      face(s, { eye: { iris: 0x4f9a3c, slant: -0.05, lid: 0.03 }, brow: 0xa8763a, brows: { y: 0.066, tilt: -0.1, arch: 0.012 }, mouth: { shape: "open", w: 0.026 } });
      hair(s, 0xe0a850, { sweep: 10, back: 0.18, under: true });
      // 羽根つきの帽子
      s.add(ball(0.215, 0.085, 0.205), "head", c, [0, 0.31, -0.02], { rot: [-0.12, 0, 0.16] });
      s.add(ring(0.19, 0.022, 22), "head", deep, [0, 0.275, -0.012], { rot: [Math.PI / 2 - 0.12, 0.16, 0] });
      s.add(lock([[0, 0, 0], [0.05, 0.15, -0.03], [0.04, 0.24, -0.16], [0, 0.19, -0.29]], 0.046, { up: [1, 0, 0.2], thick: 0.3, root: 0.3, belly: 0.5, steps: 8 }), "head", WHITE, [0.13, 0.33, -0.02]);
      body(s, { top: c, tunic: deep, pants: 0x5c4a8a, sleeve: 0xfff0e0, glove: SKIN, boots: deep, trim: GOLD, belt: GOLD });
      cape(s, 0x5c4a8a, { len: 0.24, width: 0.16, lining: GOLD });
      // リュート
      const tilt = [0, 0, -1.05];
      s.add(ball(0.115, 0.145, 0.05, 18), "chest", 0xb8742f, [-0.03, -0.0, 0.17], { rot: tilt });
      s.add(ball(0.1, 0.13, 0.02, 18), "chest", 0xf0c070, [-0.03, -0.0, 0.207], { rot: tilt, line: false });
      s.add(ball(0.032, 0.032, 0.012), "chest", 0x4a2a18, [-0.02, 0.002, 0.226], { line: false });
      s.add(rbox(0.04, 0.26, 0.026, 0.008), "chest", 0x6d3f1f, [0.19, 0.125, 0.19], { rot: tilt });
      s.add(rbox(0.06, 0.08, 0.026, 0.01), "chest", GOLD, [0.32, 0.2, 0.185], { rot: tilt });
    },
  },

  icemage: {
    gown: true, attack: "cast", skill: "raise", stance: "staff", shot: "ice", muzzle: ["handR", [0, 0.5, 0]],
    make(s, c) {
      const deep = 0x4c86c6;
      const ice = 0xd8f8ff;
      face(s, { eye: { iris: 0x3f9fe0, slant: 0.12, lid: 0.12, lash: 1.3 }, brow: 0x9fb8dc, brows: { tilt: 0.12, thick: 0.01 }, mouth: { shape: "frown", w: 0.02 } });
      hair(s, 0xeaf6ff, { back: 0.34 });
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
    attack: "thrust", skill: "thrust", stance: "spear", shot: "wave", muzzle: ["handR", [0, 0.6, 0]], size: 1.06,
    rig: { leg: 0.2, torso: 0.23, wide: 0.045 },
    make(s, c) {
      const plateColor = c;
      const deep = darker(c, 0.45);
      helmet(s, plateColor, { trim: GOLD, visor: true });
      // 横に張った鶏冠
      for (let i = 0; i < 15; i++) {
        const a = (i / 14 - 0.5) * 2.2;
        const out = (r) => [Math.sin(a) * r, 0.182 + Math.cos(a) * r, -0.03];
        s.add(lock([out(0.2), out(0.26), out(0.322 + Math.cos(a * 1.4) * 0.03)], 0.03, { up: [0, 0, 1], thick: 1.1, root: 0.8, belly: 0.72 }), "head", i % 2 ? 0xb8402f : 0xa03526);
      }
      s.add(tube([-1.15, -0.6, 0, 0.6, 1.15].map((a) => [Math.sin(a) * 0.214, 0.182 + Math.cos(a) * 0.206, -0.03]), [0.022, 0.026, 0.028, 0.026, 0.022], { seg: 8, steps: 12 }), "head", GOLD);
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
        // ほほの毛
        for (const [y, len] of [[0.0, 0.12], [-0.045, 0.13], [-0.085, 0.09]]) {
          s.add(lock([[k * 0.09, y + 0.01, 0.05], [k * (0.09 + len * 0.55), y - 0.01, 0.0], [k * (0.09 + len), y - 0.045, -0.05]], 0.046, { up: [k * 0.4, 0.2, 1], thick: 0.7, root: 0.8 }), "head", pale);
        }
        s.add(lock([[0, 0, 0], [k * 0.012, 0.07, -0.005], [k * 0.022, 0.16, -0.02]], 0.058, { up: [k * 0.3, 0, 1], thick: 0.55, root: 0.85, belly: 0.25 }), "head", fur, [k * 0.08, 0.095, -0.025]);
        s.add(lock([[0, 0, 0], [k * 0.01, 0.05, -0.003], [k * 0.018, 0.115, -0.012]], 0.032, { up: [k * 0.3, 0, 1], thick: 0.5, root: 0.85, belly: 0.25 }), "head", 0xd98a94, [k * 0.083, 0.11, -0.003], { line: false });
      }
      s.add(tube([[0, 0, 0], [0, -0.008, 0.07], [0, -0.012, 0.13]], [0.07, 0.056, 0.042], { seg: 9 }), "head", pale, [0, -0.015, 0.09]);
      s.add(ball(0.026, 0.02, 0.02), "head", DARK, [0, -0.002, 0.255], { line: false });
      s.add(tube([[0, 0, 0], [0, -0.004, 0.11]], [0.048, 0.03], { seg: 8 }), "jaw", pale);
      for (const [, k] of SIDES) s.add(fang(0.012, 0.045), "head", 0xffffff, [k * 0.028, -0.055, 0.205], { line: false });
      drawEyes(s, head, { x: 0.074, y: 0.034, w: 0.029, h: 0.035, slant: 0.32, lid: 0.12, lash: 0.6, iris: 0xd99a1a });
      drawBrows(s, head, pale, { x: 0.066, y: 0.078, len: 0.024, tilt: 0.5, thick: 0.02 });
      // 背のたてがみ
      for (let i = 0; i < 4; i++) {
        s.add(lock([[0, 0, 0.02], [0, 0.045, -0.05], [0, 0.03, -0.15]], 0.052, { up: [0, 1, 0.3], thick: 0.8, root: 0.75 }), i < 2 ? "chest" : "hips", deep, [0, 0.13 - i * 0.004, i < 2 ? 0.05 - i * 0.09 : 0.14 - (i - 2) * 0.09]);
      }
      s.add(tube([[0, 0, 0], [0, 0.09, -0.1], [0, 0.2, -0.13], [0, 0.29, -0.09]], [0.035, 0.07, 0.065, 0.008], { seg: 10, steps: 10 }), "tail", fur);
      s.add(tube([[0, 0.18, -0.13], [0, 0.24, -0.12], [0, 0.3, -0.085]], [0.069, 0.05, 0.006], { seg: 10, steps: 6 }), "tail", pale);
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
        s.add(lock([[0, 0, 0], [k * 0.03, 0.07, -0.06], [k * 0.05, 0.1, -0.16]], 0.036, { up: [k, 0, 0.4], thick: 0.4, root: 0.7 }), "head", c, [k * 0.075, 0.1, -0.04]);
      }
      s.add(lock([[0, 0, 0], [0, 0.07, -0.05], [0, 0.07, -0.16]], 0.042, { up: [0, 1, 0.4], thick: 0.6, root: 0.7 }), "head", wing, [0, 0.12, -0.03]);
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
    attack: "throw", skill: "throw", stance: "claw", shot: "fire", muzzle: ["handR", [0, 0.03, 0]], size: 0.92,
    rig: { leg: 0.14, torso: 0.15 },
    make(s, c) {
      const deep = darker(c, 0.4);
      face(s, { skin: c, eye: { iris: 0xd9a400, white: 0xfff3c4, slant: 0.28, h: 0.046 }, brow: deep, brows: { tilt: 0.5, thick: 0.016 }, blush: false, ear: "elf", mouth: { shape: "cat", w: 0.032, fangs: true, color: 0x4a1220 } });
      horns(s, 0x3a2233, { size: 0.85, r: 0.036, x: 0.1, y: 0.28, curl: 0.2 });
      for (const x of [0, -0.05, 0.05]) s.add(lock([[x, 0.305, 0.06], [x * 1.2, 0.375 - Math.abs(x) * 0.4, 0.0], [x * 1.7, 0.41 - Math.abs(x), -0.12]], 0.042, { up: [x * 6, 1, 0.5], thick: 0.7, root: 0.7 }), "head", deep);
      body(s, { top: c, tunic: deep, pants: c, sleeve: c, glove: c, boots: deep, belt: deep });
      s.add(ball(0.07, 0.075, 0.03), "chest", lighter(c, 0.4), [0, 0.0, 0.085], { line: false });
      batWings(s, 0x7a2440, deep, { size: 0.85 });
      devilTail(s, c, deep);
      s.held(ball(0.05, 0.06, 0.05), "handR", 0xffa030, [0, 0.07, 0], { glow: 1 });
      s.held(ball(0.028, 0.036, 0.03), "handR", 0xfff0a0, [0, 0.07, 0.025], { glow: 1, line: false });
    },
  },

  succubus: {
    gown: true, attack: "conjure", skill: "raise", stance: "claw", shot: "heart", muzzle: ["handR", [0, 0.06, 0.05]],
    make(s, c) {
      const night = 0x3a2350;
      const hairColor = 0xf09ad0;
      // 夜会服の小悪魔。長い髪とリボン、コウモリの翼
      face(s, { eye: { iris: 0xd03a8a, slant: 0.18, lash: 1.5 }, brow: 0xb85a96, brows: { tilt: 0.15, arch: 0.01, thick: 0.01 }, ear: "elf", mouth: { shape: "cat", fangs: true, w: 0.026 } });
      hair(s, hairColor, { nape: true });
      for (const [, k] of SIDES) {
        // 二つ結び。太い束に、細い束を2本添える
        for (const [x, y, z, w] of [[0, 0, 0, 0.066], [0.03, -0.045, -0.025, 0.042], [-0.034, -0.03, 0.02, 0.038]]) {
          s.add(lock([[0, 0, 0], [k * (0.085 + x), 0.035, -0.015 + z * 0.6], [k * (0.13 + x * 1.3), -0.09, -0.03 + z], [k * (0.09 + x), -0.27 - y * 0.7, -0.02 + z]], w, { up: [k, 0, 0.35], thick: 0.75, root: 0.55, belly: 0.5, steps: 8 }), "head", hairColor, [k * 0.155, 0.245, -0.05], { fade: { to: darker(hairColor, 0.24), weight: (px, py) => -py * 3.2 } });
        }
        s.add(ball(0.035, 0.026, 0.03), "head", night, [k * 0.175, 0.255, -0.05]);
      }
      horns(s, night, { size: 0.9, r: 0.036, x: 0.1, y: 0.31, curl: 0.55 });
      body(s, { top: night, sleeve: c, glove: night, boots: night, pants: night, belt: c, trim: WHITE });
      const h = s.rig.hips.at[1];
      s.add(lathe([...soft([[0.1, 0.05], [0.136, 0.006], [0.2, -h * 0.46], [0.238, -h * 0.72]], { closed: false }), [0.2, -h * 0.72], [0.09, 0]], 24), "hips", c);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        s.add(ball(0.045, 0.026, 0.045), "hips", WHITE, [Math.sin(a) * 0.215, -h * 0.72, Math.cos(a) * 0.215]);
      }
      s.add(ring(0.09, 0.03, 20).rotateX(Math.PI / 2), "chest", WHITE, [0, s.rig.cape.at[1] - s.rig.chest.at[1], 0]);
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
        s.add(tube([[0, 0, 0], [k * 0.12, 0.02, -0.03], [k * 0.2, 0.13, -0.02], [k * 0.15, 0.28, 0.05]], [0.055, 0.05, 0.034, 0.004], { seg: 10, steps: 9 }), "head", 0x2a1f30, [k * 0.13, 0.27, -0.02]);
        s.add(ring(0.05, 0.013, 16), "head", GOLD, [k * 0.19, 0.28, -0.035], { rot: [0, Math.PI / 2, 0] });
      }
      s.add(gem(0.034), "head", 0xff3355, scalp(0, 44, 0.034), { glow: 0.9, rot: [-0.7, 0, 0] });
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
      lampEyes(s, flatFace(0.137), RUNE_LAMP, { x: 0.06, w: 0.03, h: 0.032, y: -0.034 });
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

  // ------------------------------------------------------------ ボス
  // 大きさは、占めるマス（units.js の size）に合わせて UnitView が掛ける。
  // fine は、大きく映るぶん曲面を細かくする倍率。giant は、重い体らしくゆっくり動く

  bossGolem: {
    attack: "slam", skill: "slam", stance: "fist", trail: "crush", size: 0.98,
    rig: { leg: 0.17, torso: 0.3, wide: 0.15 },
    make(s, c) {
      const deep = darker(c, 0.34);
      const pale = lighter(c, 0.2);
      const moss = 0x6f9a4e;
      const lava = 0xff8a2a;
      const crystal = 0x59e0e8;
      /** 岩のひび。光る細い棒を折れ線に並べる */
      const crack = (bone, z, points) => {
        for (let i = 1; i < points.length; i++) {
          const [[x0, y0], [x1, y1]] = [points[i - 1], points[i]];
          s.add(rbox(Math.hypot(x1 - x0, y1 - y0) + 0.008, 0.013, 0.012, 0.004), bone, lava, [(x0 + x1) / 2, (y0 + y1) / 2, z], { rot: [0, 0, Math.atan2(y1 - y0, x1 - x0)], glow: 0.95, line: false });
        }
      };

      // 頭は小さく、肩のあいだに沈める。眉の岩が張り出して、奥で目が光る
      s.add(rbox(0.22, 0.19, 0.2, 0.05), "head", c, [0, 0.075, 0.05]);
      s.add(rbox(0.26, 0.06, 0.11, 0.022), "head", deep, [0, 0.135, 0.115], { rot: [0.12, 0, 0] });
      s.add(rbox(0.2, 0.075, 0.1, 0.03), "head", pale, [0, 0.0, 0.12]);
      for (const [, k] of SIDES) {
        s.add(cone(0.036, 0.13, 6), "head", deep, [k * 0.1, 0.19, 0.03], { rot: [-0.2, 0, -k * 0.5] });
      }
      lampEyes(s, flatFace(0.152), LAVA_LAMP, { x: 0.056, w: 0.042, h: 0.036, y: -0.072, slant: 0.3 });

      // 胴。胸の核から、ひびが広がる
      s.add(rbox(0.46, 0.3, 0.32, 0.08), "chest", c, [0, 0.12, 0]);
      s.add(rbox(0.34, 0.12, 0.1, 0.035), "chest", pale, [0, 0.19, 0.13]);
      s.add(rbox(0.3, 0.17, 0.24, 0.055), "hips", deep, [0, 0.0, 0]);
      s.add(rbox(0.2, 0.09, 0.05, 0.02), "hips", c, [0, 0.0, 0.115]);
      s.add(gem(0.07), "chest", lava, [0, 0.085, 0.158], { glow: 0.95 });
      s.add(ring(0.078, 0.017, 20), "chest", deep, [0, 0.085, 0.155]);
      crack("chest", 0.163, [[0.08, 0.07], [0.125, 0.045], [0.14, 0.085], [0.19, 0.06]]);
      crack("chest", 0.163, [[-0.08, 0.07], [-0.12, 0.095], [-0.15, 0.05], [-0.19, 0.07]]);
      crack("chest", 0.163, [[0.0, 0.0], [0.02, -0.02]]);

      // 背中の水晶と苔
      for (const [x, y, z, r, h, rx, rz] of [
        [0, 0.27, -0.13, 0.062, 0.3, -0.45, 0.05],
        [0.12, 0.25, -0.13, 0.046, 0.22, -0.5, -0.45],
        [-0.13, 0.25, -0.12, 0.05, 0.24, -0.4, 0.5],
        [0.05, 0.16, -0.18, 0.04, 0.18, -1.0, -0.2],
        [-0.07, 0.15, -0.18, 0.036, 0.16, -1.05, 0.25],
      ]) s.add(cone(r, h, 6), "chest", crystal, [x, y, z], { rot: [rx, 0, rz], glow: 0.55 });
      s.add(ball(0.13, 0.04, 0.1), "chest", moss, [0.1, 0.27, -0.02]);
      s.add(ball(0.08, 0.03, 0.07), "chest", moss, [-0.12, 0.275, 0.04]);

      for (const [n, k] of SIDES) {
        // 肩は大岩。拳は頭より大きい
        s.add(rbox(0.23, 0.22, 0.25, 0.065), `arm${n}`, c, [k * 0.045, 0.03, 0]);
        s.add(rbox(0.17, 0.07, 0.19, 0.028), `arm${n}`, pale, [k * 0.06, 0.13, 0], { rot: [0, 0, -k * 0.22] });
        s.add(cone(0.042, 0.15, 6), `arm${n}`, k > 0 ? crystal : deep, [k * 0.12, 0.17, -0.02], { rot: [-0.15, 0, -k * 0.5], glow: k > 0 ? 0.55 : 0 });
        s.add(rbox(0.13, 0.13, 0.14, 0.04), `fore${n}`, deep, [k * 0.02, 0.01, 0]);
        s.add(rbox(0.23, 0.22, 0.24, 0.06), `hand${n}`, c, [k * 0.025, -0.02, 0.01]);
        for (const i of [-1, 0, 1]) s.add(rbox(0.062, 0.075, 0.05, 0.016), `hand${n}`, pale, [k * 0.025 + i * 0.07, -0.05, 0.13]);
        crack(`hand${n}`, 0.133, [[k * 0.025 - 0.08, 0.045], [k * 0.025 - 0.02, 0.025], [k * 0.025 + 0.03, 0.05], [k * 0.025 + 0.085, 0.03]]);
        s.add(ball(0.06, 0.022, 0.06), `hand${n}`, moss, [k * 0.05, 0.09, -0.03]);
        s.add(rbox(0.17, 0.16, 0.2, 0.05), `leg${n}`, c, [k * 0.01, -0.075, 0.01]);
        s.add(rbox(0.2, 0.07, 0.24, 0.028), `leg${n}`, deep, [k * 0.012, -0.155, 0.02]);
      }
    },
  },

  bossDragon: {
    attack: "dragon", skill: "breath", stance: "beast", trail: "claw", skillHit: "fire", beast: true, giant: true, muzzle: ["jaw", [0, 0.0, 0.13]],
    rig: dragonRig, fine: 1.5, size: 1.06,
    make(s, c) {
      const deep = darker(c, 0.42);
      const belly = 0xf3cf8e;
      const plateHue = mix(belly, 0xb9763a, 0.4);
      const horn = 0xf4e6c6;
      const web = mix(c, 0xff8a2e, 0.42);
      const at = (bone) => s.rig[bone].at;
      /** 骨の付け根から見た位置に直す */
      const from = (bone, points) => points.map((p) => p.map((v, i) => v - at(bone)[i]));

      // 胴。腰から胸へ太くなる
      const spine = { from: "hips", to: "chest", weight: (x, y, z) => z / 0.2 };
      s.add(tube(from("hips", [[0, 0.19, -0.27], [0, 0.215, -0.12], [0, 0.235, 0.06], [0, 0.27, 0.17]]), [0.075, 0.155, 0.17, 0.11], { seg: 14, steps: 12 }), spine, c);
      // 腹の甲板。前から見えるように、胸からのどへ重ねて並べる
      for (const [y, z, w, tilt] of [[0.1, 0.14, 0.11, 1.15], [0.145, 0.2, 0.116, 0.85], [0.2, 0.236, 0.11, 0.5], [0.255, 0.25, 0.094, 0.3]]) {
        s.add(ball(w, 0.036, 0.04, 14), "chest", belly, from("chest", [[0, y, z]])[0], { rot: [-tilt, 0, 0], fade: { to: plateHue, weight: (x, py) => -py * 22 } });
      }

      // 首。2本の骨でしなる
      s.add(tube(from("neck", [[0, 0.24, 0.1], [0, 0.32, 0.165], [0, 0.4, 0.2], [0, 0.43, 0.215]]), [0.105, 0.085, 0.068, 0.062], { seg: 12, steps: 9 }), { from: "neck", to: "nape", weight: (x, y) => (y - 0.03) / 0.09 }, c);
      s.add(tube(from("nape", [[0, 0.39, 0.195], [0, 0.44, 0.24], [0, 0.475, 0.31]]), [0.067, 0.063, 0.064], { seg: 12, steps: 7 }), { from: "nape", to: "head", weight: (x, y) => (y - 0.03) / 0.04 }, c);
      for (const [y, z, w, tilt] of [[0.305, 0.243, 0.066, 0.25], [0.35, 0.258, 0.056, 0.35], [0.39, 0.272, 0.05, 0.5]]) {
        s.add(ball(w, 0.03, 0.03, 12), y < 0.38 ? "neck" : "nape", belly, from(y < 0.38 ? "neck" : "nape", [[0, y, z]])[0], { rot: [-tilt, 0, 0], fade: { to: plateHue, weight: (x, py) => -py * 26 } });
      }

      // 頭。角ばった額と、太い鼻づら
      const head = skull(0.088, 0.074, 0.085, { chin: 0 });
      const face = from("head", [at("eyes")])[0];
      s.add(head.geometry(20), "head", c, face);
      s.add(tube([[0, 0, 0], [0, -0.006, 0.06], [0, -0.012, 0.118]], [0.066, 0.056, 0.042], { seg: 12, steps: 7, flat: 1.12 }), "head", c, [0, 0.002, 0.075]);
      s.add(tube([[0, 0, 0], [0, 0.004, 0.05], [0, -0.004, 0.1]], [0.02, 0.019, 0.012], { seg: 8 }), "head", deep, [0, 0.055, 0.085], { line: false });
      s.add(tube([[0, 0, 0], [0, -0.006, 0.06], [0, 0.0, 0.112]], [0.05, 0.046, 0.034], { seg: 11, steps: 6, flat: 1.1 }), "jaw", c, [0, -0.02, 0.05]);
      s.add(tube([[0, 0, 0], [0, -0.004, 0.09]], [0.036, 0.024], { seg: 8 }), "jaw", 0x8c1c2a, [0, 0.0, 0.055], { line: false });
      s.add(tube([[0, 0, 0], [0, 0.006, 0.07]], [0.018, 0.012], { seg: 7 }), "jaw", 0xf08a7a, [0, 0.022, 0.065], { line: false });
      for (const [, k] of SIDES) {
        // 鼻の穴・牙・頬の棘
        s.add(ball(0.015, 0.012, 0.014), "head", c, [k * 0.024, 0.02, 0.19]);
        s.add(ball(0.007, 0.006, 0.006), "head", 0x2a1018, [k * 0.027, 0.02, 0.203], { line: false });
        for (const [x, z, h] of [[0.036, 0.17, 0.034], [0.05, 0.125, 0.026]]) s.add(cone(0.009, h, 7).rotateX(Math.PI), "head", WHITE, [k * x, -0.048, z], { line: false });
        s.add(cone(0.008, 0.026, 7), "jaw", WHITE, [k * 0.03, 0.02, 0.135], { line: false });
        for (const [y, z, len] of [[0.02, 0.01, 0.07], [-0.02, 0.0, 0.055]]) s.add(lock([[0, 0, 0], [k * len * 0.5, 0.004, -len * 0.4], [k * len * 0.95, 0.02, -len]], 0.02, { up: [0, 1, 0.3], thick: 0.7, root: 0.8 }), "head", deep, [k * 0.072, y, z]);
        // 後ろへ反る大きな角と、小さな角
        s.add(tube([[0, 0, 0], [k * 0.035, 0.05, -0.05], [k * 0.05, 0.075, -0.13], [k * 0.04, 0.13, -0.19]], [0.027, 0.024, 0.016, 0.003], { seg: 10, steps: 10 }), "head", horn, [k * 0.045, 0.055, -0.005], { fade: { to: 0x9a6a4a, weight: (x, y) => 1 - y * 14 } });
        s.add(tube([[0, 0, 0], [k * 0.03, 0.02, -0.03], [k * 0.05, 0.05, -0.05]], [0.014, 0.011, 0.002], { seg: 8 }), "head", horn, [k * 0.074, 0.035, 0.0]);
        // 目の上に張り出す、うろこのひさし
        s.add(tube([[k * 0.018, 0.034, 0.088], [k * 0.05, 0.052, 0.076], [k * 0.085, 0.062, 0.03]], [0.009, 0.012, 0.004], { seg: 8, steps: 6 }), "head", deep, [face[0], face[1] + 0.006, face[2] - 0.004]);
      }
      drawEyes(s, head, { x: 0.049, y: 0.016, w: 0.026, h: 0.029, slant: 0.4, lid: 0.12, lash: 0, iris: 0xffc21a, white: 0xfff2b8 });

      // 背びれ。首から尾の先まで1列に並ぶ
      const fin = (bone, [y, z], h, lean) => s.add(plate([[-0.032, 0], [0.036, 0], [0.012, h * 0.55], [-0.02, h]], 0.016, 0.005).rotateY(-Math.PI / 2), bone, deep, from(bone, [[0, y, z]])[0], { rot: [lean, 0, 0] });
      fin("nape", [0.485, 0.2], 0.065, -0.75);
      fin("neck", [0.43, 0.145], 0.07, -0.85);
      fin("neck", [0.375, 0.1], 0.08, -0.7);
      fin("chest", [0.36, 0.035], 0.09, -0.25);
      fin("chest", [0.355, -0.035], 0.095, -0.1);
      fin("hips", [0.33, -0.11], 0.09, 0.05);
      fin("hips", [0.295, -0.18], 0.075, 0.25);

      // 尾。根元から先へ、横へ曲がりながら細くなる
      s.add(tube(from("tail", [[0, 0.2, -0.2], [0.02, 0.15, -0.29], [0.1, 0.085, -0.36], [0.17, 0.06, -0.37]]), [0.09, 0.07, 0.048, 0.04], { seg: 11, steps: 10 }), { from: "tail", to: "tailTip", weight: (x) => (x - 0.07) / 0.08 }, c);
      s.add(tube(from("tailTip", [[0.14, 0.066, -0.368], [0.26, 0.05, -0.35], [0.35, 0.07, -0.26], [0.375, 0.1, -0.17]]), [0.043, 0.034, 0.022, 0.012], { seg: 10, steps: 9 }), "tailTip", c);
      s.add(plate([[0, 0.12], [0.052, 0.015], [0.022, -0.02], [0, 0], [-0.022, -0.02], [-0.052, 0.015]], 0.02, 0.006), "tailTip", deep, from("tailTip", [[0.378, 0.108, -0.155]])[0], { rot: [1.25, 0, 0] });
      for (const [x, y, z, h] of [[0.05, 0.19, -0.3, 0.055], [0.13, 0.125, -0.365, 0.045]]) s.add(cone(0.018, h, 6), "tail", deep, from("tail", [[x, y, z]])[0], { rot: [-0.3, 0, 0.1] });
      for (const [x, y, z, h] of [[0.23, 0.085, -0.355, 0.04], [0.315, 0.09, -0.305, 0.034]]) s.add(cone(0.014, h, 6), "tailTip", deep, from("tailTip", [[x, y, z]])[0]);

      for (const [n, k] of SIDES) {
        // 太ももと後ろ脚
        s.add(ball(0.07, 0.1, 0.095, 14), `leg${n}`, c, [k * 0.022, -0.02, -0.01]);
        s.add(tube([[k * 0.03, -0.06, -0.02], [k * 0.04, -0.12, -0.035], [k * 0.04, -0.165, 0.0]], [0.055, 0.04, 0.038], { seg: 9 }), `leg${n}`, c);
        s.add(ball(0.056, 0.03, 0.075, 12), `leg${n}`, c, [k * 0.042, -0.172, 0.03]);
        // 肩と前脚。胸の前に踏ん張る
        s.add(ball(0.062, 0.076, 0.07, 14), `arm${n}`, c, [k * 0.018, 0.01, 0.0]);
        s.add(tube([[k * 0.028, 0, 0], [k * 0.05, -0.08, -0.01], [k * 0.048, -0.165, 0.03]], [0.052, 0.037, 0.034], { seg: 9 }), `arm${n}`, c);
        s.add(ball(0.052, 0.03, 0.062, 12), `arm${n}`, c, [k * 0.05, -0.172, 0.052]);
        for (const bone of [`leg${n}`, `arm${n}`]) {
          const z = bone[0] === "l" ? 0.09 : 0.102;
          for (const i of [-1, 0, 1]) s.add(cone(0.012, 0.042, 7).rotateX(Math.PI / 2 + 0.3), bone, horn, [k * 0.046 + i * 0.03, -0.18, z + (i ? 0 : 0.012)]);
        }
        // 肩と腿に、後ろへ流れるうろこ
        for (const [bone, x, y, z, w] of [["arm", 0.035, 0.075, 0.04, 0.036], ["arm", 0.066, 0.045, 0.045, 0.036], ["arm", 0.072, 0.0, 0.05, 0.03], ["leg", 0.05, 0.07, 0.045, 0.036], ["leg", 0.082, 0.035, 0.05, 0.034]]) {
          s.add(lock([[0, 0, 0], [k * 0.012, 0.008, -0.045], [k * 0.02, 0.012, -0.1]], w, { up: [k, 0.6, 0], thick: 0.45, root: 0.6 }), `${bone}${n}`, deep, [k * x, y, z]);
        }

        // 翼。付け根からひじ、ひじから指3本。あいだに膜を張る
        const root = at(`wing${n}`);
        const bend = [k * 0.25, 0.53, -0.06];
        const tips = [[k * 0.43, 0.5, -0.09], [k * 0.405, 0.345, -0.14], [k * 0.3, 0.27, -0.165]];
        const rel = (bone, p) => from(bone, [p])[0];
        s.add(tube([rel(`wing${n}`, root), rel(`wing${n}`, [k * 0.13, 0.46, -0.045]), rel(`wing${n}`, bend)], [0.034, 0.028, 0.02], { seg: 8, steps: 6 }), `wing${n}`, c);
        s.add(cone(0.014, 0.06, 7), `tip${n}`, horn, [k * 0.004, 0.03, 0.006], { rot: [0.1, 0, -k * 0.15] });
        for (const p of tips) s.add(tube([[0, 0, 0], rel(`tip${n}`, p).map((v, i) => v * 0.55 + (i === 1 ? 0.018 : 0)), rel(`tip${n}`, p)], [0.017, 0.012, 0.004], { seg: 7, steps: 6 }), `tip${n}`, c);
        const skin = (bone, corners) => {
          // corners は [要, 端, 端]。外側の縁を内へたわませて、膜らしくする
          const [o, ...ends] = corners.map((p) => rel(bone, p));
          // 左右の翼で、表が裏返らないようにそろえる
          const [p, q] = ends;
          const [a, b] = (q[0] - p[0]) * (o[1] - (p[1] + q[1]) / 2) - (q[1] - p[1]) * (o[0] - (p[0] + q[0]) / 2) > 0 ? [p, q] : [q, p];
          s.add(cloth((u, v) => {
            const sag = 1 - 0.2 * Math.sin(u * Math.PI) * v;
            return [0, 1, 2].map((i) => o[i] + ((a[i] + (b[i] - a[i]) * u) - o[i]) * v * sag);
          }, 8, 6, 0.01), bone, web, [0, 0, -0.004], { fade: { to: mix(web, 0xffd27a, 0.35), weight: (x, y, z) => Math.hypot(x - o[0], y - o[1], z - o[2]) * 3.4 - 0.2 } });
        };
        skin(`tip${n}`, [bend, tips[1], tips[0]]);
        skin(`tip${n}`, [bend, tips[2], tips[1]]);
        skin(`wing${n}`, [bend, [k * 0.085, 0.27, -0.12], tips[2]]);
        skin(`wing${n}`, [bend, root, [k * 0.085, 0.27, -0.12]]);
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
/** 曲面の細かさ。盤では1体が小さく数も多いので抑え、1体だけ大きく映す詳細画面で上げる */
const ON_BOARD = 0.78;
const CLOSE_UP = 1.8;

/**
 * 大きく映すための、曲面の細かい版。盤で使うには重いので覚えておかない。
 * 使い終わったら、呼び出し側が geometry と outline を dispose する。
 */
export const closeUpOf = (typeId, team) => withFineness(CLOSE_UP, () => assemble(typeId, team));

/**
 * ユニットの形と骨組みを返す。陣営ごとに1度だけ作って使い回す。
 * @returns {{def: object, rig: object, geometry: THREE.BufferGeometry, outline: THREE.BufferGeometry,
 *   inverses: THREE.Matrix4[], height: number}}
 */
export function characterOf(typeId, team) {
  const id = `${typeId}:${team}`;
  if (!cache.has(id)) cache.set(id, withFineness(ON_BOARD * (CHARACTERS[typeId].fine ?? 1), () => assemble(typeId, team)));
  return cache.get(id);
}

function assemble(typeId, team) {
  const def = CHARACTERS[typeId];
  const rig = typeof def.rig === "function" ? def.rig() : def.beast ? beastRig(def.rig) : humanRig(def.rig);
  if (def.bow) {
    // 弦の真ん中と、そこにつがえる矢
    rig.string = { parent: "handL", at: [...rig.handL.at] };
    rig.arrow = { parent: "string", at: [...rig.handL.at] };
  }
  const s = new Sculpt(rig, painter(team));
  def.make(s, colorOf(typeId));
  const { geometry, outline } = s.build();

  return {
    def,
    rig,
    geometry,
    outline,
    inverses: Object.values(rig).map(({ at }) => new THREE.Matrix4().makeTranslation(-at[0], -at[1], -at[2])),
    height: headTop(geometry, Object.keys(rig).indexOf("head")) * (def.size ?? 1),
  };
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
  const queue = ["player", "enemy"]
    .flatMap((team) => CHARACTER_IDS.map((id) => [id, team]))
    .filter(([id, team]) => team === "enemy" || !UNIT_TYPES[id].boss); // ボスは敵としてしか出ない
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
