/**
 * どの攻撃で、どんな演出を出すか。
 *
 * 色と形はユニットごとに決めて、通常攻撃・当たった印・スキルで揃える。
 * 出すための道具は effects.js、絵そのものは stamps.js にある。
 */

import * as THREE from "three";
import { SIZE } from "../core/board.js";
import { colorOf } from "../core/units.js";
import { worldOf } from "./scene.js";
import { GOLD } from "./stamps.js";

const TAU = Math.PI * 2;
const WHITE = 0xffffff;
const DUST = [0xd8c3a5, 0xb79c80];
const STONE = [0xc2a785, 0x9a8068];
const HEAL = 0x6df0a8;

// ---------------------------------------------------------------- 色

/** 衣装の色のままでは沈むものは、近い明るい色に置き換える */
const TINTS = {
  pawn: 0xb9cdf0,
  rook: 0xf2b052,
  guardian: 0xffd98a,
  sniper: 0x7be07a,
  dragoon: 0x2fdcc6,
  ninja: 0xa07cff,
  berserker: 0xff5a48,
  wolf: 0xc4daf2,
  bear: 0xf2a95e,
  demonlord: 0xff3d62,
  golem: 0xd9c3a4,
  bossGolem: 0xffa45c,
  bossDragon: 0xff6a2c,
};
const hsl = {};
/** ユニットの攻撃の色。固有色を、床の上でも目立つ明るさまで持ち上げる */
export function tintOf(typeId) {
  if (TINTS[typeId]) return TINTS[typeId];
  const c = new THREE.Color(colorOf(typeId));
  c.getHSL(hsl);
  return (TINTS[typeId] = c.setHSL(hsl.h, Math.max(0.6, hsl.s), Math.min(0.74, Math.max(0.62, hsl.l))).getHex());
}

const up = (at, y) => new THREE.Vector3(at.x, at.y + y, at.z);
/** 床の位置から、体の真ん中の高さへ */
const mid = (at) => new THREE.Vector3(at.x, 0.55, at.z);

// ---------------------------------------------------------------- 当たった印

/** 近接は軌跡（characters.js の trail）、遠距離は弾の形（shot）の名前で選ぶ */
const HITS = {
  cut(fx, at, tint, s) {
    fx.stamp("flash", at, { tint, size: 0.95 * s, life: 0.24, rot: Math.random() * TAU, curve: "pop", hollow: true });
    fx.streaks(at, { n: 4, tint, size: 0.34 * s, to: 0.5 * s });
  },
  wide(fx, at, tint, s) {
    HITS.cut(fx, at, tint, s * 1.2);
    fx.spray("flame", at, { n: 3, tint, size: 0.32 * s, speed: 0.8, up: 1.3, life: 0.42 });
  },
  crush(fx, at, tint, s) {
    fx.stamp("burst", at, { tint, size: 0.95 * s, life: 0.28, rot: Math.random() * TAU, curve: "pop", hollow: true });
    fx.spray("rock", at, { n: 4, tint: STONE, size: 0.19 * s, speed: 1.6, up: 2.2, gravity: 8, drag: 0.5, life: 0.5, spin: 9 });
    fx.wave(at, tint, { radius: 0.75 * s, life: 0.32 });
  },
  claw(fx, at, tint, s) {
    fx.stamp("burst", at, { tint: WHITE, size: 0.6 * s, life: 0.2, curve: "pop", hollow: true });
    clawMarks(fx, at, tint, s);
  },
  stab(fx, at, tint, s) {
    fx.stamp("ringlet", at, { tint, size: 0.75 * s, life: 0.24, curve: "pop", hollow: true });
    fx.stamp("flash", at, { tint, size: 0.75 * s, life: 0.2, curve: "pop", hollow: true });
  },
  arrow(fx, at, tint, s) {
    fx.stamp("flash", at, { tint, size: 0.8 * s, life: 0.22, rot: 0.4, curve: "pop", hollow: true });
    fx.spray("feather", at, { n: 2, tint, size: 0.2 * s, speed: 1, up: 1.2, gravity: 4, life: 0.45, spin: 5 });
  },
  bullet(fx, at, tint, s) {
    fx.stamp("burst", at, { tint: 0xffc23c, size: 0.85 * s, life: 0.24, rot: Math.random(), curve: "pop", hollow: true });
    fx.streaks(at, { n: 6, tint: 0xffe08a, size: 0.36 * s, to: 0.55 * s });
  },
  fire(fx, at, tint, s) {
    fx.stamp("burst", at, { tint, size: 0.9 * s, life: 0.26, rot: Math.random(), curve: "pop", hollow: true });
    fx.spray("flame", at, { n: 5, tint: [tint, 0xffb02e], size: 0.36 * s, speed: 1, up: 1.4, life: 0.45 });
  },
  ice(fx, at, tint, s) {
    fx.stamp("burst", at, { tint, size: 0.8 * s, life: 0.24, rot: Math.random(), curve: "pop", hollow: true });
    fx.spray("shard", at, { n: 5, tint, size: 0.28 * s, speed: 1.5, up: 1.6, gravity: 6, drag: 0.8, life: 0.45, spin: 7 });
    fx.spray("snow", at, { n: 1, tint, size: 0.28 * s, speed: 0.8, up: 0.9, life: 0.55, spin: 2 });
  },
  holy(fx, at, tint, s) {
    fx.stamp("spark", at, { tint, size: 1.0 * s, life: 0.3, curve: "pop", hollow: true });
    fx.stamp("ringlet", at, { tint: GOLD, size: 0.75 * s, life: 0.28, curve: "pop", hollow: true });
    fx.spray("spark", at, { n: 4, tint: [GOLD, tint], size: 0.22 * s, speed: 1.1, up: 1.2, life: 0.45, tilt: 0 });
  },
  star(fx, at, tint, s) {
    fx.stamp("burst", at, { tint, size: 0.85 * s, life: 0.24, curve: "pop", hollow: true });
    fx.spray("star", at, { n: 5, tint: [tint, GOLD], size: 0.28 * s, speed: 1.5, up: 1.5, gravity: 4, life: 0.5, spin: 7 });
  },
  heart(fx, at, tint, s) {
    fx.stamp("ringlet", at, { tint, size: 0.85 * s, life: 0.28, curve: "pop", hollow: true });
    fx.spray("heart", at, { n: 5, tint: [tint, 0xffa8dc], size: 0.3 * s, speed: 1, up: 1.3, life: 0.55 });
  },
  note(fx, at, tint, s) {
    fx.stamp("ringlet", at, { tint, size: 0.9 * s, life: 0.3, curve: "pop", hollow: true });
    fx.spray("note", at, { n: 3, tint: [tint, GOLD], size: 0.32 * s, speed: 0.9, up: 1.3, life: 0.55 });
  },
  ghost(fx, at, tint, s) {
    fx.stamp("burst", at, { tint, size: 0.8 * s, life: 0.24, curve: "pop", hollow: true });
    fx.spray("wisp", at, { n: 4, tint, size: 0.34 * s, speed: 0.9, up: 1.3, life: 0.55 });
  },
  wave(fx, at, tint, s) {
    HITS.stab(fx, at, tint, s * 1.1);
    fx.streaks(at, { n: 4, tint: GOLD, size: 0.36 * s, to: 0.55 * s });
  },
};

/** 相手の体に残る、3本の爪あと */
function clawMarks(fx, at, tint, s = 1, { flip = false, delay = 0 } = {}) {
  const k = flip ? -1 : 1;
  for (const i of [-1, 0, 1]) {
    fx.after(delay + (i + 1) * 0.025, () =>
      fx.stamp("cut", at, { tint, size: 0.92 * s, tall: 0.32 * s, life: 0.28, rot: k * 0.95, fly: [k * 0.95 + Math.PI / 2, i * 0.2 * s, i * 0.24 * s], curve: "pop", hollow: true }),
    );
  }
}

/** ×の字の斬りあと */
function crossCut(fx, at, tint, s = 1) {
  for (const [rot, delay] of [[0.7, 0], [-0.7, 0.07]]) {
    fx.after(delay, () => fx.stamp("cut", at, { tint, size: 1.5 * s, tall: 0.5 * s, life: 0.3, rot, curve: "pop", hollow: true }));
  }
}

/** 印の種類。スキルだけ別の攻撃になるものは skillHit で選ぶ */
const hitKind = (def, skill) => (skill && def.skillHit) || (def.trail ?? def.shot);

/**
 * 攻撃が当たった印を、相手の体に出す。
 * @param {object} def 攻撃した側のキャラクター（characters.js の定義）
 */
export function land(fx, def, typeId, at, size = 1, { skill = false } = {}) {
  HITS[hitKind(def, skill)](fx, at, tintOf(typeId), size);
}

// ---------------------------------------------------------------- 通常攻撃

/** 弾の通ったあとに残すもの */
const TRAILS = {
  arrow: (fx, at, tint) => fx.stamp("ember", at, { tint, size: 0.1, life: 0.16, curve: "shrink" }),
  bullet: (fx, at) => fx.stamp("cloud", at, { tint: 0xeee6da, size: 0.17, life: 0.22 }),
  fire: (fx, at, tint) => fx.stamp("flame", at, { tint, size: 0.26, life: 0.26, curve: "shrink" }),
  ice: (fx, at, tint) => fx.stamp("snow", at, { tint, size: 0.22, life: 0.3, rot: Math.random(), curve: "shrink" }),
  holy: (fx, at, tint) => fx.stamp("spark", at, { tint, size: 0.24, life: 0.28, curve: "shrink" }),
  star: (fx, at, tint) => fx.stamp("star", at, { tint, size: 0.2, life: 0.28, rot: Math.random() * TAU, curve: "shrink" }),
  heart: (fx, at, tint) => fx.stamp("heart", at, { tint, size: 0.2, life: 0.28, curve: "shrink" }),
  note: (fx, at, tint) => fx.stamp("ringlet", at, { tint, size: 0.24, life: 0.24, curve: "shrink" }),
  ghost: (fx, at, tint) => fx.stamp("ember", at, { tint, size: 0.18, life: 0.3, curve: "shrink" }),
  wave: (fx, at) => fx.stamp("ember", at, { tint: GOLD, size: 0.14, life: 0.2, curve: "shrink" }),
};

/** 飛び道具を1本。mark なら、着いたところに当たった印を出す */
export function shoot(fx, view, to, { duration = 0.16, mark = true } = {}) {
  const { typeId } = view.unit;
  const shape = view.def.shot;
  const tint = tintOf(typeId);
  const from = view.muzzle();
  if (shape === "bullet") {
    fx.stamp("flash", from, { tint: 0xffc23c, size: 0.6, life: 0.14, rot: 0.3, curve: "pop" });
    fx.streak(from, to, { tint: 0xffd98a, width: 0.13, life: 0.16 });
  }
  if (shape === "arrow") fx.streak(from, to, { tint, width: 0.1, life: 0.2 });
  fx.shoot(from, to, shape, tint, {
    duration,
    trail: (at) => TRAILS[shape](fx, at, tint),
    onArrive: () => mark && land(fx, view.def, typeId, to),
  });
}

/** 近接攻撃のひと振り */
export function swing(fx, view, target, fromRight) {
  const { typeId } = view.unit;
  const kind = view.def.trail;
  const tint = tintOf(typeId);
  const from = view.worldPos(view.chestHeight * 0.85);
  // 大きなコマほど大きく。ただし、相手が隠れない大きさまで
  const size = Math.min(1.9, view.size ** 0.8);
  if (view.def.giant) {
    // 体の真ん中からでは相手に届かないので、体の縁から出す。かみつきの番は、軌跡なしで印だけ
    from.addScaledVector(aheadOf(view), view.size * 0.3);
    if (!fromRight) fx.blade(from, view.yaw, kind, tint, { size });
  } else if (kind === "stab") thrust(fx, view, tint, 1);
  else fx.blade(from, view.yaw, kind, tint, { fromRight, size });
  fx.after(0.05, () => land(fx, view.def, typeId, target, size));
}

/** 向いている先（床と平行な、長さ1の向き） */
const aheadOf = (view) => new THREE.Vector3(Math.sin(view.yaw), 0, Math.cos(view.yaw));

/** 重い足音。踏み出した先の足元に土ぼこりが立つ */
export function stomp(fx, view) {
  const at = view.worldPos(0);
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) dust(fx, new THREE.Vector3(at.x + x * view.size * 0.24, 0, at.z + z * view.size * 0.24), 1);
}

/** 向いている先へ伸びる突き */
function thrust(fx, view, tint, reach) {
  const from = view.worldPos(view.chestHeight * 0.8);
  const to = from.clone().addScaledVector(aheadOf(view), 1.05 * reach);
  fx.streak(from, to, { tint, width: 0.42 * Math.sqrt(reach), life: 0.22, over: 0.3 });
}

// ---------------------------------------------------------------- スキル

/** スキルを放った合図。足元に金の紋が開き、光の粒が立ちのぼる */
export function cast(fx, view) {
  const at = view.worldPos(0);
  const tint = tintOf(view.unit.typeId);
  const { size } = view;
  fx.mark("seal", at, { size: 1.5 * size, tint, life: 0.75, spin: 1.6 });
  fx.spray(["spark", "ember"], up(at, 0.15), { n: 7, tint: [GOLD, tint], size: 0.2, from: 0.42 * size, speed: 0.15, up: 2.4 * size, drag: 1.5, life: 0.6, tilt: 0 });
}

/** 隕石。炎をまとい、通ったあとに煙を残す */
function meteor(fx, at, seconds) {
  fx.drop(at, "meteor", {
    seconds,
    tail: [
      ["flame", 0.8, { tint: 0xff5a2a, size: 1.6, tall: 2.7, near: -1.1 }],
      ["flame", 0.62, { tint: 0xffb02e, size: 1.05, tall: 1.8, near: -1.0 }],
    ],
    trail: (p) => fx.stamp("cloud", new THREE.Vector3(p.x + 0.4, p.y + 1.1, p.z + 0.3), { tint: 0x7a5560, size: 0.6, life: 0.32, curve: "shrink", near: -1.6 }),
  });
}

/** まとめて燃え上がる爆発 */
function blast(fx, at, { tint, hot = 0xffb02e, smoke = [0x6a4a5c, 0x8d6a72], size = 1 }) {
  const c = up(at, 0.25);
  fx.spray("cloud", c, { n: 8, tint: smoke, size: 0.62 * size, from: 0.35 * size, speed: 1.9 * size, up: 0.9 * size, life: 0.6, near: 0.2 });
  fx.spray("flame", c, { n: 8, tint: [tint, hot], size: 0.6 * size, from: 0.2 * size, speed: 1.5 * size, up: 1.6 * size, life: 0.55 });
  fx.stamp("nova", up(at, 0.45), { tint, size: 2.0 * size, life: 0.34, rot: Math.random(), curve: "pop", hollow: true });
  fx.stamp("nova", up(at, 0.45), { tint: hot, size: 1.25 * size, life: 0.26, rot: Math.random(), curve: "pop", hollow: true });
}

const dust = (fx, at, size = 1, from = 0.25) =>
  fx.spray("cloud", up(at, 0.12), { n: Math.round(6 * size), tint: DUST, size: 0.36 * Math.sqrt(size), from: from * size, speed: 1.5 * size, up: 0.6, life: 0.5, near: 0.2 });

/**
 * スキルが炸裂したとき。ground は中心のマスの床。
 * view は放った側、tint はその色。
 */
const SKILLS = {
  // ---- チェスのコマ
  knight(fx, { ground, tint }) {
    fx.wave(ground, tint, { radius: 1.2, spikes: 0.18 });
    fx.stamp("nova", mid(ground), { tint: GOLD, size: 1.3, life: 0.3, curve: "pop", hollow: true });
    fx.streaks(mid(ground), { n: 7, tint, size: 0.5, from: 0.3, to: 0.85 });
    dust(fx, ground);
  },

  /** 斜め4方向へ、盤の端まで光の帯が走る */
  bishop(fx, { ground, tint, tile }) {
    const { c, r, size = 1 } = tile;
    const far = c + size - 1;
    const deep = r + size - 1;
    for (const [dc, dr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const steps = Math.min(dc > 0 ? 7 - far : c, dr > 0 ? 7 - deep : r) + size / 2;
      const len = Math.max(0.9, steps * Math.SQRT2);
      const dir = new THREE.Vector3(dc, 0, dr).normalize();
      fx.beam(ground, ground.clone().addScaledVector(dir, len), { tint, width: 0.62, life: 0.5 });
      for (let i = 1; i <= Math.min(4, steps); i++) {
        fx.after(i * 0.035, () => fx.stamp("spark", mid(ground).addScaledVector(dir, i * Math.SQRT2), { tint: GOLD, size: 0.42, life: 0.4, vel: new THREE.Vector3(0, 0.8, 0) }));
      }
    }
    pillar(fx, ground, tint);
    fx.wave(ground, GOLD, { radius: 1.1 });
  },

  /** 引きつけた相手の足元まで、壁の輪が広がる */
  rook(fx, { ground, tint }) {
    fx.wave(ground, tint, { reach: 2.5, spikes: 0.1, life: 0.55 });
    fx.sprout(ground, "rock3", { life: 0.6 });
    fx.stamp("angry", up(ground, 1.45), { tint: 0xff5a4a, size: 0.42, life: 0.7 });
    dust(fx, ground, 1.3);
  },

  queen(fx, { ground, tint }) {
    fx.wave(ground, tint, { reach: 1.5, spikes: 0.22 });
    fx.stamp("nova", mid(ground), { tint, size: 2.1, life: 0.36, curve: "pop", hollow: true });
    fx.stamp("crown", up(ground, 1.05), { tint, size: 0.85, life: 0.7, vel: new THREE.Vector3(0, 0.7, 0) });
    fx.spray("star", mid(ground), { n: 10, tint: [tint, GOLD, 0xff9ad0], size: 0.4, speed: 2.6, up: 1.8, gravity: 4, life: 0.6, spin: 7 });
  },

  king(fx, { ground }) {
    fx.wave(ground, GOLD, { radius: 3, life: 0.6 });
    fx.after(0.1, () => fx.wave(ground, 0xff6a5a, { radius: 2.2, life: 0.5 }));
    fx.stamp("crown", up(ground, 1.45), { tint: 0xff5a4a, size: 0.8, life: 0.85, vel: new THREE.Vector3(0, 0.45, 0) });
    fx.spray("spark", up(ground, 0.6), { n: 8, tint: GOLD, size: 0.3, speed: 2.4, up: 1.4, life: 0.6, tilt: 0 });
  },

  // ---- ジョブ
  /** ぐるりと一回転の薙ぎ払い */
  warrior(fx, { ground, tint, view }) {
    fx.blade(up(ground, 0.5), view.yaw, "spin", tint, { size: 1.45, life: 0.34 });
    fx.after(0.05, () => fx.blade(up(ground, 0.42), view.yaw + 2.4, "spin", GOLD, { size: 1.05, life: 0.3 }));
    dust(fx, ground, 1.2, 0.6);
  },

  paladin(fx, { ground, tint }) {
    fx.wave(ground, tint, { reach: 1.5, life: 0.5 });
    fx.after(0.08, () => fx.wave(ground, GOLD, { radius: 1.4, life: 0.5 }));
    pillar(fx, ground, 0xbcd4ff);
  },

  cleric(fx, { ground, tint }) {
    fx.wave(ground, tint, { radius: 1.6, life: 0.5 });
    fx.spray(["plus", "spark"], up(ground, 0.5), { n: 6, tint: [HEAL, tint], size: 0.28, speed: 1.2, up: 1.6, life: 0.6, tilt: 0 });
  },

  /** 隕石。着いたところから 5×5 に炎が走る */
  wizard(fx, { ground, tint }) {
    fx.mark("crack", ground, { size: 2.9, tint: 0xff7a2a, life: 0.95 });
    blast(fx, ground, { tint, size: 1.35 });
    fx.wave(ground, tint, { reach: 2.5, spikes: 0.2, life: 0.55 });
    fx.after(0.09, () => fx.wave(ground, 0xffc23c, { radius: 2.3, life: 0.5 }));
    fx.spray("flame", up(ground, 0.2), { n: 12, tint: [tint, 0xffb02e, 0xff5a2a], size: 0.46, from: 1.5, speed: 1.4, up: 1.5, life: 0.6 });
    fx.spray("rock", up(ground, 0.3), { n: 8, tint: [0x8a5a48, 0x6b3a2c], size: 0.26, speed: 2.8, up: 3.4, gravity: 9, drag: 0.4, life: 0.75, spin: 9 });
  },

  thief(fx, { ground, tint }) {
    crossCut(fx, mid(ground), tint, 0.95);
    fx.after(0.1, () => fx.stamp("flash", mid(ground), { tint: WHITE, size: 1.15, life: 0.24, curve: "pop", hollow: true }));
  },

  /** 真上から突き刺さる槍の光 */
  dragoon(fx, { ground, tint }) {
    fx.stamp("line", up(ground, 1.5), { tint, size: 3.6, tall: 0.75, life: 0.36, rot: Math.PI / 2, curve: "shrink", growX: () => 1 });
    fx.wave(ground, tint, { reach: 1.5, spikes: 0.24, life: 0.48 });
    fx.mark("crack", ground, { size: 1.9, tint, life: 0.8 });
    fx.sprout(ground, "rock3", { life: 0.55 });
    fx.stamp("nova", mid(ground), { tint, size: 1.5, life: 0.3, curve: "pop", hollow: true });
    dust(fx, ground, 1.4);
  },

  /** 影に縫いとめる */
  ninja(fx, { ground, tint }) {
    fx.mark("seal", ground, { size: 1.5, tint, life: 0.9, spin: -2 });
    crossCut(fx, mid(ground), tint, 0.9);
    fx.spray("cloud", up(ground, 0.2), { n: 6, tint: [0x4a3a78, 0x6a56a8], size: 0.38, from: 0.3, speed: 1, up: 0.7, life: 0.55, near: 0.2 });
    fx.spray("wisp", mid(ground), { n: 3, tint, size: 0.34, speed: 0.6, up: 1.4, life: 0.6 });
  },

  /** 怒りの炎が噴き上がる */
  berserker(fx, { ground, tint }) {
    fx.wave(ground, tint, { radius: 1.6, spikes: 0.26 });
    fx.spray("flame", up(ground, 0.2), { n: 10, tint: [tint, 0xff9a2e], size: 0.52, from: 0.42, speed: 0.4, up: 2.2, life: 0.65 });
    fx.stamp("angry", up(ground, 1.4), { tint: 0xff4038, size: 0.55, life: 0.8 });
  },

  summoner(fx, { ground, tint }) {
    fx.mark("seal", ground, { size: 1.9, tint, life: 0.9, spin: 2.4 });
    pillar(fx, ground, tint);
    fx.spray("wisp", up(ground, 0.3), { n: 5, tint, size: 0.36, from: 0.4, speed: 0.4, up: 1.7, life: 0.65 });
    dust(fx, ground);
  },

  bard(fx, { ground, tint }) {
    fx.wave(ground, tint, { radius: 3.1, life: 0.65 });
    fx.after(0.12, () => fx.wave(ground, GOLD, { radius: 2.4, life: 0.6 }));
    fx.spray("note", up(ground, 0.6), { n: 9, tint: [tint, GOLD, 0x8fd8ff], size: 0.42, from: 0.3, speed: 2.6, up: 1.5, life: 0.8 });
  },

  /** 3×3 に氷の柱が突き出て、砕ける */
  icemage(fx, { ground, tint }) {
    fx.sprout(ground, "ice3", { life: 0.75 });
    fx.wave(ground, tint, { reach: 1.5, spikes: 0.2 });
    fx.spray("snow", up(ground, 0.5), { n: 4, tint, size: 0.36, from: 0.5, speed: 1, up: 1, life: 0.8, spin: 2 });
    fx.after(0.55, () => fx.spray("shard", up(ground, 0.4), { n: 9, tint: [tint, 0x7fd6ff], size: 0.32, from: 0.7, speed: 1.6, up: 1.8, gravity: 7, drag: 0.6, life: 0.5, spin: 8 }));
  },

  // ---- 獣
  wolf(fx, { ground, tint }) {
    clawMarks(fx, mid(ground), tint, 1.05);
    clawMarks(fx, mid(ground), WHITE, 1.05, { flip: true, delay: 0.16 });
  },

  bear(fx, { ground, tint }) {
    clawMarks(fx, mid(ground), tint, 1.9);
    fx.wave(ground, tint, { radius: 1.5, spikes: 0.2 });
    fx.mark("crack", ground, { size: 1.7, tint: 0x9a6b43, life: 0.8 });
    fx.spray("rock", up(ground, 0.3), { n: 7, tint: STONE, size: 0.24, speed: 2.2, up: 2.8, gravity: 9, drag: 0.5, life: 0.6, spin: 9 });
    dust(fx, ground, 1.3);
  },

  griffon(fx, { ground, tint }) {
    fx.wave(ground, tint, { reach: 1.5, life: 0.5 });
    fx.spray("feather", mid(ground), { n: 9, tint: [tint, 0xfff3d0], size: 0.4, speed: 2, up: 2, gravity: 2.5, drag: 1.6, life: 0.85, spin: 3 });
    fx.spray("swirl", up(ground, 0.4), { n: 3, tint: 0xe6f4ff, size: 0.62, from: 0.5, speed: 1.2, up: 0.5, life: 0.5, spin: 6 });
    clawMarks(fx, mid(ground), WHITE, 1.3);
  },

  // ---- 魔族
  imp(fx, { ground, tint }) {
    blast(fx, ground, { tint, size: 0.85 });
    fx.wave(ground, tint, { reach: 1.5, spikes: 0.22 });
  },

  succubus(fx, { ground, tint }) {
    fx.wave(ground, tint, { radius: 1.2 });
    fx.stamp("heart", mid(ground), { tint, size: 1.25, life: 0.4, curve: "pop", hollow: true });
    fx.spray("heart", mid(ground), { n: 8, tint: [tint, 0xff8ad0], size: 0.36, from: 0.2, speed: 1.6, up: 1.4, life: 0.7 });
  },

  /** 床から黒い棘、その奥から赤い炎 */
  demonlord(fx, { ground, tint, view }) {
    fx.sprout(ground, "hell3", { life: 0.7 });
    fx.blade(up(ground, 0.55), view.yaw, "spin", tint, { size: 1.5, life: 0.34 });
    fx.wave(ground, tint, { reach: 1.5, spikes: 0.26, life: 0.5 });
    fx.mark("crack", ground, { size: 2.6, tint, life: 0.9 });
    fx.spray("flame", up(ground, 0.2), { n: 10, tint: [tint, 0x8c2aff], size: 0.52, from: 0.8, speed: 0.6, up: 2, life: 0.65 });
    fx.spray("bolt", mid(ground), { n: 3, tint: 0xd9a0ff, size: 0.6, from: 0.5, speed: 0.6, up: 0.6, life: 0.35 });
  },

  /** 体のまわり2マスに、岩が輪になって突き上がる */
  bossGolem(fx, { ground, tint }) {
    fx.mark("crack", ground, { size: 5.6, tint: 0xff7a2a, life: 1.1 });
    fx.sprout(ground, "rockRing", { life: 0.8 });
    fx.wave(ground, tint, { reach: 3, spikes: 0.16, life: 0.55 });
    fx.after(0.12, () => fx.wave(ground, 0xffd98a, { radius: 2.7, life: 0.55 }));
    dust(fx, ground, 2.4, 0.5);
    fx.spray("rock", up(ground, 0.3), { n: 14, tint: STONE, size: 0.34, from: 1.3, speed: 2.4, up: 3.6, gravity: 9, drag: 0.4, life: 0.8, spin: 9 });
  },
};

/** 体のまわりの床から、細い光が何本も立ちのぼる。顔に重ならないように、奥と左右だけに出す */
function pillar(fx, ground, tint, { tall = 1.7, from = 0.44, n = 7 } = {}) {
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (-0.12 + 1.24 * (i / (n - 1)));
    const h = tall * (0.6 + ((i * 0.618) % 1) * 0.6);
    fx.after((i % 3) * 0.03, () => {
      v.set(ground.x + Math.cos(a) * from, h * 0.4, ground.z + Math.sin(a) * from);
      fx.stamp("line", v, { tint: i % 3 === 1 ? GOLD : tint, size: h, tall: 0.24, life: 0.5, rot: Math.PI / 2, vel: new THREE.Vector3(0, 1.1, 0), drag: 2, curve: "shrink", growX: (k) => Math.min(1, 0.3 + k * 4), near: 0 });
    });
  }
}

/**
 * スキルの炸裂。
 * @param {object} view 放った側
 * @param {{c:number, r:number, size?:number}} tile 中心
 * @param {number} delay ダメージの数字が出るまでの秒数
 */
export function burst(fx, view, tile, delay = 0) {
  const { typeId } = view.unit;
  const ground = worldOf(tile);
  if (typeId === "wizard") meteor(fx, up(ground, 0.2), delay);
  fx.after(delay, () => SKILLS[typeId]?.(fx, { view, tile, ground, tint: tintOf(typeId) }));
}

/**
 * ドラゴンのブレス。首を振りながら口から炎を吐き、体の幅のまま reach マス先まで、手前の列から順に焼く。
 * @param {{dc:number, dr:number}} dir 吐く向き
 * @param {number} delay すぐ前の列が燃えるまでの秒数。以降は1列ごとに 0.09 秒ずつ遅れる
 */
export function breath(fx, view, { dc, dr }, reach, delay) {
  const { size } = view;
  const middle = worldOf(view.unit.tile);
  const spot = (deep, across, y = 0) =>
    new THREE.Vector3(middle.x + dc * (size / 2 + deep - 0.5) + dr * across, y, middle.z + dr * (size / 2 + deep - 0.5) + dc * across);
  const FIRE = [0xff5a2a, 0xff8a2e, 0xffb93a];
  // 盤の端では、盤の外まで燃やさない
  const onBoard = ({ x, z }) => Math.max(Math.abs(x), Math.abs(z)) < SIZE / 2;
  while (reach > 1 && !onBoard(spot(reach, 0))) reach--;

  // 口から床へ流れる炎。先へ行くほど大きく広がる
  const PUFFS = 30;
  for (let i = 0; i < PUFFS; i++) {
    fx.after(delay * 0.5 + i * 0.022, () => {
      const from = view.muzzle();
      const to = spot(reach * (0.35 + 0.65 * ((i * 0.618) % 1)), Math.sin(i * 0.55) * size * 0.4 + Math.random() - 0.5, 0.3);
      const life = 0.3;
      const { rot } = fx._seen(from, to);
      const s = 1.05 + Math.random() * 0.45;
      fx.stamp("flame", from, { tint: FIRE[i % 3], size: s * 0.8, tall: s * 1.2, life, rot: rot - Math.PI / 2, vel: to.sub(from).divideScalar(life), drag: 0, growX: (k) => 0.35 + k * 0.9, growY: (k) => 0.35 + k * 0.9, near: 0.6 });
    });
  }

  // 床が、手前の列から燃え上がる
  for (let deep = 1; deep <= reach; deep++) {
    fx.after(delay + (deep - 1) * 0.09, () => {
      for (let i = 0; i < size; i++) {
        const at = spot(deep, i - (size - 1) / 2);
        fx.mark("crack", at, { size: 1.15, tint: 0xff7a2a, life: 0.95 });
        fx.spray("flame", up(at, 0.22), { n: 3, tint: FIRE, size: 0.6, from: 0.36, speed: 0.15, up: 1.3, life: 0.75 });
        if ((i + deep) % 2) fx.spray("cloud", up(at, 0.5), { n: 1, tint: [0x7a5560, 0x8d6a72], size: 0.42, from: 0.2, speed: 0.3, up: 1.5, life: 0.7, near: -0.3 });
      }
    });
  }
}

/** 重装兵の串刺し。奥の2マスまで抜ける */
export function pierce(fx, view, tile, dir) {
  const tint = tintOf(view.unit.typeId);
  const steps = Math.hypot(dir.dc, dir.dr) * (2 + (tile.size ?? 1) / 2);
  thrust(fx, view, tint, steps + 1);
  fx.after(0.06, () => thrust(fx, view, GOLD, steps + 0.6));
  fx.wave(worldOf(tile), tint, { radius: 1.1, spikes: 0.2 });
}

/** 狙撃手の一撃。狙いのしるしが絞られて、撃ち抜く */
export function snipe(fx, view, to, delay) {
  fx.stamp("scope", to, { tint: 0xff4a3c, size: 1.5, life: delay + 0.12, spin: 1.5, curve: "shrink" });
  fx.after(delay - 0.05, () => {
    const from = view.muzzle();
    fx.stamp("burst", from, { tint: 0xffc23c, size: 0.8, life: 0.18, curve: "pop" });
    fx.streak(from, to, { tint: 0xffe08a, width: 0.3, life: 0.26 });
    fx.after(0.05, () => {
      fx.stamp("nova", to, { tint: 0xff6a3c, size: 1.5, life: 0.32, curve: "pop", hollow: true });
      fx.streaks(to, { n: 9, tint: 0xffe08a, size: 0.55, from: 0.3, to: 0.95, life: 0.28 });
    });
  });
}

// ---------------------------------------------------------------- 強化・回復・状態

/** スキルの効果を受けたユニットに出す印。名前は、かけた側のユニット */
const BLESSINGS = {
  pawn(fx, at) {
    fx.stamp("crown", up(at, 1.35), { tint: 0xff7ad0, size: 0.7, life: 0.9, vel: new THREE.Vector3(0, 0.4, 0) });
    fx.wave(at, GOLD, { radius: 1.1 });
    rise(fx, at, "chevron", GOLD, 3);
  },
  king: (fx, at) => rise(fx, at, "chevron", 0xff6a4a, 3),
  cleric(fx, at, tint) {
    pillar(fx, at, HEAL, { n: 5 });
    rise(fx, at, "plus", tint, 3);
  },
  thief(fx, at, tint) {
    fx.spray("swirl", up(at, 0.45), { n: 3, tint, size: 0.55, from: 0.35, speed: 0.4, up: 0.8, life: 0.5, spin: 8 });
    rise(fx, at, "chevron", tint, 2);
  },
  berserker: (fx, at, tint) => rise(fx, at, "chevron", tint, 3),
  summoner: (fx, at, tint) => rise(fx, at, "wisp", tint, 3),
  bard: (fx, at, tint) => rise(fx, at, "note", tint, 3),
  icemage: (fx, at, tint) => rise(fx, at, "snow", tint, 2),
  wolf: (fx, at, tint) => rise(fx, at, "chevron", tint, 3),
  succubus: (fx, at, tint) => rise(fx, at, "heart", tint, 4),
};

/** 体のまわりから、ゆっくり立ちのぼる */
function rise(fx, at, art, tint, n) {
  fx.spray(art, up(at, 0.35), { n, tint, size: 0.32, from: 0.32, speed: 0.12, up: 1.3, drag: 1, life: 0.75, tilt: 0 });
}

export function bless(fx, by, view) {
  const at = view.worldPos(0);
  BLESSINGS[by]?.(fx, at, tintOf(by));
}

export function heal(fx, view) {
  rise(fx, view.worldPos(0), "plus", HEAL, 2);
}

export function shield(fx, view) {
  const at = view.worldPos(view.chestHeight * 0.8);
  fx.stamp("shield", at, { tint: 0x5c9cff, size: 1.05 * view.size, life: 0.6 });
}

export function stunned(fx, view) {
  fx.spray("star", view.worldPos(view.height), { n: 4, tint: [0xffe04a, 0xd9b0ff], size: 0.28, speed: 1, up: 0.8, drag: 3, life: 0.7, spin: 5 });
}
