/**
 * 戦闘の演出を出す道具。斬撃・衝撃波・飛び道具・立ち上がる氷や岩・ダメージ数値など。
 * どの攻撃にどれを使うかは attackEffects.js に書く。
 *
 * 絵柄はキャラクターと揃えて、細い縁取りと、くっきり分かれた塗りだけで描く。
 * 縁は、塗りの色を暗くした色にする。光を足す描き方は、白い床の上で見えなくなるので使わない。
 * 消えるときは、細くなるか、しぼむか、内側から抜けながら、最後だけ薄れる。
 *
 * すべて生成 → 寿命が来たら自動で片付く。
 */

import * as THREE from "three";
import { worldOf } from "./scene.js";
import { Sculpt, plate, ball, rbox, cyl, cone, gem } from "./sculpt.js";
import { toonMaterial, outlineMaterial } from "./toon.js";
import { Stamps, INK, GOLD, LINE_OF } from "./stamps.js";

/**
 * 演出の大きさ。ここを変えると、絵・斬撃・立体・散らばり方がまとめて大きく（小さく）なる。
 * スキルの届く範囲を示す輪（wave の reach）と、2点を結ぶ線の長さだけは、これで縮めない。
 */
const SIZE = 0.8;

const TAU = Math.PI * 2;
const between = (a, b) => a + Math.random() * (b - a);
const oneOf = (list) => list[Math.floor(Math.random() * list.length)];
/** 少し行き過ぎてから落ち着く */
const spring = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

// ---------------------------------------------------------------- 文字

const textCache = new Map();

/** ダメージ数値などの文字。画面の見出しと同じ、紺の縁と上が明るい塗り */
function textTexture(text, color) {
  const cacheKey = `${text}|${color}`;
  if (textCache.has(cacheKey)) return textCache.get(cacheKey);

  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext("2d");
  ctx.font = '800 44px Cinzel, "Shippori Mincho B1", serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 10;
  ctx.strokeStyle = `#${INK.toString(16)}`;
  ctx.strokeText(text, 128, 64);
  const fill = ctx.createLinearGradient(0, 44, 0, 82);
  fill.addColorStop(0, "#ffffff");
  fill.addColorStop(0.45, color);
  ctx.fillStyle = fill;
  ctx.fillText(text, 128, 64);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (textCache.size > 220) {
    // 使い捨てが増えすぎないように古いものを捨てる
    const oldest = textCache.keys().next().value;
    textCache.get(oldest)?.dispose?.();
    textCache.delete(oldest);
  }
  textCache.set(cacheKey, tex);
  return tex;
}

// ---------------------------------------------------------------- 斬撃と衝撃波

/** 使い回す形。破棄しない */
const keep = (geo) => {
  geo.userData.shared = true;
  return geo;
};

/** 縁 → 色 → 白 の帯。edge は縁からの距離、mid は帯の幅（どちらも盤の1マスが1） */
const BANDS = `
  uniform float t;
  uniform vec3 tint;
  ${LINE_OF}
  vec3 bands(float edge, float mid) {
    float w = fwidth(edge) + 0.0005;
    float line = min(0.014, mid * 0.22);
    vec3 c = mix(lineOf(tint), tint, smoothstep(line - w, line + w, edge));
    return mix(c, mix(tint, vec3(1.0), 0.88), smoothstep(mid * 0.62 - w, mid * 0.62 + w, edge));
  }
  float leave() { return 1.0 - smoothstep(0.6, 1.0, t); }`;

const bandMaterial = (vertexShader, fragmentShader, uniforms) =>
  new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, tint: { value: new THREE.Color() }, ...uniforms },
    vertexShader,
    fragmentShader: `${BANDS}\n${fragmentShader}`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

/**
 * 斬撃。三日月を、振る順に端から描いていき、追いかけるように端から消す。
 * uv.x が振り始め 0 → 振り終わり 1、uv.y が外側 1 → 内側 0。
 */
const bladeMaterial = (thick) => {
  const mat = bandMaterial(
    `varying vec2 vUv;
     void main() {
       vUv = uv;
       gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
     }`,
    `uniform float thick;
     varying vec2 vUv;
     void main() {
       float head = min(1.0, 0.45 + t * 2.4);
       float tail = smoothstep(0.3, 1.0, t);
       float s = (vUv.x - tail) / max(head - tail, 0.001);
       if (s < 0.0 || s > 1.0) discard;
       float wide = pow(s, 0.65) * sqrt(max(0.0, 1.0 - pow(s, 7.0))) * (1.0 - t * 0.35);
       float d = 1.0 - vUv.y;
       if (d > wide) discard;
       gl_FragColor = vec4(bands(min(d, wide - d) * thick, wide * thick * 0.5), leave());
       #include <colorspace_fragment>
     }`,
    { thick: { value: thick } },
  );
  mat.depthTest = false; // 相手の体に埋もれさせない
  return mat;
};

/** 床を走る衝撃波。広がりながら細くなって消える。spikes を付けると、ふちがとがる */
const waveMaterial = (radius, spikes) =>
  bandMaterial(
    `varying vec2 vAt;
     void main() {
       vAt = position.xy;
       gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
     }`,
    `uniform float radius;
     uniform float spikes;
     varying vec2 vAt;
     void main() {
       float go = 1.0 - pow(1.0 - t, 3.0);
       float a = atan(vAt.y, vAt.x);
       float jag = abs(fract(a * 14.0 / 6.2831853) - 0.5) * 2.0;
       float outer = mix(0.22, 1.0, go) * (1.0 - spikes * jag * (0.7 + 0.3 * sin(a * 5.0)));
       // 大きな輪でも、帯は細いまま。床を覆わない
       float wide = min(outer * 0.5, 0.24 / radius) * pow(1.0 - t, 0.7);
       float d = outer - length(vAt);
       if (d < 0.0 || d > wide) discard;
       gl_FragColor = vec4(bands(min(d, wide - d) * radius, wide * radius * 0.5), leave());
       #include <colorspace_fragment>
     }`,
    { radius: { value: radius }, spikes: { value: spikes } },
  );

/**
 * 近接攻撃の軌跡。arcs は三日月の枚数ぶんの [傾き, 高さのずれ]、spread は開き。
 * XZ 平面で +Z を中心に開く。
 */
const BLADES = {
  cut: { spread: 2.7, inner: 0.36, outer: 0.76, arcs: [[-0.6, 0]] },
  wide: { spread: 3.8, inner: 0.46, outer: 1.06, arcs: [[-0.12, 0]] },
  crush: { spread: 2.4, inner: 0.34, outer: 0.84, arcs: [[-1.4, 0]] },
  claw: { spread: 1.9, inner: 0.46, outer: 0.7, arcs: [[-0.75, 0.17], [-0.75, 0], [-0.75, -0.17]] },
  spin: { spread: TAU * 0.98, inner: 0.5, outer: 1.0, arcs: [[0.08, 0]] },
};
const bladeGeo = new Map();

function bladeOf(kind) {
  if (bladeGeo.has(kind)) return bladeGeo.get(kind);
  const { spread, inner, outer, arcs } = BLADES[kind];
  const n = Math.round(10 + spread * 6);
  const pos = [];
  const uv = [];
  const index = [];
  for (const [tilt, y] of arcs) {
    const base = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const a = (i / n - 0.5) * spread;
      for (const [r, v] of [[inner, 0], [outer, 1]]) {
        const x = Math.sin(a) * r;
        pos.push(x * Math.cos(tilt), x * Math.sin(tilt) + y, Math.cos(a) * r);
        uv.push(i / n, v);
      }
      if (i < n) {
        const k = base + i * 2;
        index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
  }
  const geo = keep(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  bladeGeo.set(kind, geo);
  return geo;
}

// ---------------------------------------------------------------- 立体

const flat5 = (outer, inner) =>
  Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    return [Math.sin((i / 10) * TAU) * r, Math.cos((i / 10) * TAU) * r];
  });

/**
 * 根元が原点の、角ばった柱。先だけがとがる。
 * ただの円錐だと、縁をふくらませる向きが上下に逃げて、横の線が消えてしまう。
 */
function shard(wide, tall, sides) {
  const side = [[wide, 0], [wide * 0.78, tall * 0.62], [0, tall]].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(side, sides).toNonIndexed();
  geo.computeVertexNormals();
  return geo;
}

/** 上へ伸びる柱を n 本、輪に並べる */
function spikes(s, { n, from, to, tall, wide, colors, sides, glow = 0 }) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + (i % 3) * 0.13;
    const r = from + (to - from) * ((i * 0.618) % 1);
    const h = tall * (0.65 + ((i * 0.38) % 1) * 0.6);
    const lean = 0.06 + r * 0.1;
    const w = wide * (0.75 + ((i * 0.27) % 1) * 0.5);
    const at = [Math.sin(a) * r, 0, Math.cos(a) * r];
    s.add(shard(w, h, sides), "root", colors[i % colors.length], at, { rot: [Math.cos(a) * lean, a, -Math.sin(a) * lean], glow });
    s.add(cyl(w + 0.02, w + 0.02, 0.02, sides), "root", new THREE.Color(colors[i % colors.length]).multiplyScalar(0.3), at, { rot: [0, a, 0], line: false }); // 床との境目の縁
  }
}

/**
 * 立体の形。+Z が進む向き（飛び道具）、または +Y が上（床から生えるもの）。
 * キャラクターと同じ素材で塗るので、同じ縁取りと2段の陰影になる。
 */
const SOLIDS = {
  // ---- 飛び道具
  arrow(s) {
    s.add(cyl(0.014, 0.014, 0.46, 6).rotateX(Math.PI / 2), "root", 0xb9793f);
    s.add(cone(0.048, 0.13, 4).rotateX(Math.PI / 2), "root", 0xe6eef8, [0, 0, 0.27]);
    for (const a of [0, 1, 2]) s.add(plate([[0, 0], [0.065, -0.04], [0.065, -0.13], [0, -0.1]], 0.012, 0.003).rotateX(Math.PI / 2).rotateZ((a / 3) * TAU), "root", 0x4ade80, [0, 0, -0.12]);
  },
  bullet(s, c) {
    s.add(ball(0.05, 0.05, 0.1), "root", c, [0, 0, 0], { glow: 0.8 });
    s.add(cone(0.045, 0.3, 8).rotateX(-Math.PI / 2), "root", 0xffa040, [0, 0, -0.18], { glow: 0.9 });
  },
  fire(s, c) {
    s.add(ball(0.13, 0.13, 0.14), "root", c, [0, 0, 0], { glow: 0.85 });
    s.add(ball(0.08, 0.08, 0.07), "root", 0xffe36a, [0, 0.03, 0.08], { glow: 1, line: false });
    for (const [x, y, r, h] of [[0, 0.03, 0.09, 0.34], [0.06, -0.03, 0.06, 0.25], [-0.06, -0.02, 0.06, 0.27]]) s.add(cone(r, h, 7).rotateX(-Math.PI / 2), "root", c, [x, y, -0.18], { glow: 0.85 });
  },
  ice(s, c) {
    s.add(gem(1).scale(0.085, 0.085, 0.24), "root", c, [0, 0, 0], { glow: 0.35 });
    for (const [x, y, z] of [[0.1, 0.04, -0.1], [-0.09, -0.05, -0.12], [0.0, 0.1, -0.14]]) s.add(gem(1).scale(0.04, 0.04, 0.12), "root", 0xe9fbff, [x, y, z], { glow: 0.3 });
  },
  holy(s, c) {
    s.add(ball(0.1), "root", 0xfffbe8, [0, 0, 0], { glow: 0.9 });
    for (let i = 0; i < 4; i++) s.add(gem(1).scale(0.045, 0.2, 0.045).translate(0, 0.14, 0).rotateZ((i / 4) * TAU), "root", c, [0, 0, 0], { glow: 0.6 });
  },
  star(s, c) {
    s.add(plate(flat5(0.19, 0.085), 0.07, 0.016), "root", c, [0, 0, 0], { glow: 0.45 });
    s.add(plate(flat5(0.09, 0.04), 0.1, 0.01), "root", 0xffe9f4, [0, 0, 0], { glow: 0.8, line: false });
  },
  heart(s, c) {
    s.add(plate([[0, -0.16], [0.09, -0.07], [0.16, 0.02], [0.145, 0.12], [0.065, 0.145], [0, 0.085], [-0.065, 0.145], [-0.145, 0.12], [-0.16, 0.02], [-0.09, -0.07]], 0.09, 0.025), "root", c, [0, 0, 0], { glow: 0.45 });
    s.add(ball(0.032, 0.026, 0.02), "root", 0xffffff, [-0.08, 0.075, 0.075], { glow: 1, line: false });
  },
  note(s, c) {
    s.add(ball(0.085, 0.065, 0.055), "root", c, [-0.06, -0.12, 0], { rot: [0, 0, 0.35], glow: 0.45 });
    s.add(rbox(0.034, 0.3, 0.034, 0.01), "root", c, [0.012, 0.02, 0], { glow: 0.45 });
    s.add(plate([[0, 0.17], [0.14, 0.09], [0.15, -0.01], [0.1, 0.05], [0, 0.07]], 0.034, 0.008), "root", c, [0, 0, 0], { glow: 0.45 });
  },
  ghost(s, c) {
    s.add(ball(0.12, 0.12, 0.12), "root", 0xf3e8ff, [0, 0, 0], { glow: 0.5 });
    s.add(cone(0.105, 0.34, 9).rotateX(-Math.PI / 2), "root", c, [0, 0, -0.16], { glow: 0.5 });
    for (const x of [0.045, -0.045]) s.add(ball(0.024, 0.036, 0.018), "root", INK, [x, 0.02, 0.112], { line: false });
  },
  wave(s, c) {
    s.add(cone(0.11, 0.56, 4).rotateX(Math.PI / 2).scale(1, 0.5, 1), "root", c, [0, 0, 0.05], { glow: 0.5 });
    s.add(cone(0.05, 0.4, 4).rotateX(Math.PI / 2).scale(1, 0.7, 1), "root", 0xfffdf0, [0, 0.022, 0.04], { glow: 0.9, line: false });
    for (const k of [1, -1]) s.add(cone(0.05, 0.26, 4).rotateX(-Math.PI / 2), "root", GOLD, [k * 0.09, 0, -0.18], { rot: [0, k * 0.5, 0], glow: 0.3 });
  },

  // ---- 落ちてくる・床から生えるもの
  meteor(s) {
    s.add(new THREE.IcosahedronGeometry(0.46, 1).toNonIndexed(), "root", 0x7a4434);
    for (const [x, y, z, r] of [[0.26, -0.24, 0.2, 0.16], [-0.3, -0.16, 0.2, 0.14], [0.02, 0.1, 0.42, 0.13], [-0.08, -0.4, -0.12, 0.15], [0.38, 0.14, -0.04, 0.12], [-0.2, 0.3, -0.3, 0.13], [0.1, 0.2, -0.42, 0.14]]) s.add(ball(r, r, r), "root", 0xffa030, [x, y, z], { glow: 1, line: false });
  },
  ice3(s) {
    spikes(s, { n: 6, from: 0.05, to: 0.42, tall: 1.35, wide: 0.19, sides: 6, colors: [0xa8ecff, 0x6fd0f5, 0xdff8ff], glow: 0.35 });
    spikes(s, { n: 11, from: 0.75, to: 1.3, tall: 0.95, wide: 0.17, sides: 6, colors: [0x8fe0fb, 0xdff8ff, 0x6fd0f5], glow: 0.35 });
  },
  rock3(s) {
    spikes(s, { n: 9, from: 0.45, to: 0.8, tall: 0.42, wide: 0.17, sides: 5, colors: [0xa58a6c, 0x7d6650, 0xc2a785] });
  },
  rockRing(s) {
    spikes(s, { n: 16, from: 1.55, to: 1.95, tall: 0.75, wide: 0.24, sides: 5, colors: [0xa58a6c, 0x7d6650, 0xc2a785] });
    spikes(s, { n: 20, from: 2.35, to: 2.8, tall: 0.5, wide: 0.19, sides: 5, colors: [0x7d6650, 0xc2a785, 0xa58a6c] });
  },
  hell3(s) {
    spikes(s, { n: 5, from: 0.05, to: 0.35, tall: 1.15, wide: 0.17, sides: 4, colors: [0x5a1230, 0x3a1030], glow: 0.1 });
    spikes(s, { n: 10, from: 0.8, to: 1.3, tall: 0.75, wide: 0.15, sides: 4, colors: [0x8c1a3c, 0x3a1030, 0x5a1230], glow: 0.1 });
  },
};
const solidCache = new Map();
/** 飛び道具のうち、進みながら回るもの */
const SPINNING = new Set(["star", "ice", "holy", "note"]);

function solidOf(kind, color) {
  const id = `${kind}:${color}`;
  if (!solidCache.has(id)) {
    const s = new Sculpt({ root: { parent: null, at: [0, 0, 0] } }, (c) => new THREE.Color(c));
    SOLIDS[kind](s, color);
    solidCache.set(id, s.build());
  }
  return solidCache.get(id);
}

// ---------------------------------------------------------------- 本体

export class Effects {
  /**
   * @param {THREE.Group} layer
   * @param {THREE.Camera} camera 線の傾きを、画面での見え方に合わせるために使う
   */
  constructor(layer, camera) {
    this.layer = layer;
    this.camera = camera;
    this.items = [];
    this.timers = [];
    this.stamps = new Stamps();
    layer.add(this.stamps.mesh);
    this.paint = toonMaterial();
    this.outline = outlineMaterial(0.002, 0.34); // 判子の縁に合わせて、塗りの色を残した線にする
    this.waveGeo = keep(new THREE.PlaneGeometry(2, 2));
  }

  /** dt 秒後にコールバックを実行（ゲーム速度に追従させたいのでここで管理する） */
  after(delay, fn) {
    if (delay <= 0) {
      fn();
      return;
    }
    this.timers.push({ t: delay, fn });
  }

  // ---------------------------------------------------------------- 判子

  /** 絵を1つ出す。指定の中身は stamps.js の add */
  stamp(art, at, { size, tall = size, fly = null, ...rest }) {
    return this.stamps.add(art, at, { size: size * SIZE, tall: tall * SIZE, fly: fly && [fly[0], fly[1] * SIZE, fly[2] * SIZE], ...rest });
  }

  /**
   * 絵を四方へ散らす。
   * @param {string|string[]} art
   * @param {THREE.Vector3} at
   * @param {object} o
   * @param {number} o.n 個数
   * @param {number|number[]} o.tint
   * @param {number} [o.speed] 外への速さ
   * @param {number} [o.up] 上への速さ
   * @param {number} [o.from] 中心からどれだけ離れて出るか
   */
  spray(art, at, { n, tint, size = 0.3, speed = 1.4, up = 1.2, from = 0, gravity = 0, drag = 2, life = 0.5, spin = 0, tilt = null, ...rest }) {
    const arts = [art].flat();
    const tints = [tint].flat();
    const start = Math.random() * TAU;
    const p = new THREE.Vector3();
    const vel = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = start + ((i + Math.random() * 0.6) / n) * TAU;
      p.set(at.x + Math.cos(a) * from * SIZE, at.y, at.z + Math.sin(a) * from * SIZE);
      const v = speed * between(0.6, 1.15) * SIZE;
      vel.set(Math.cos(a) * v, up * between(0.6, 1.2) * SIZE, Math.sin(a) * v);
      this.stamp(oneOf(arts), p, {
        tint: tints[i % tints.length], size: size * between(0.75, 1.2), life: life * between(0.75, 1.15), vel, gravity: gravity * SIZE, drag,
        rot: tilt ?? between(-0.5, 0.5), spin: spin * (Math.random() < 0.5 ? -1 : 1) * between(0.6, 1.2), ...rest,
      });
    }
  }

  /** 当たったところから、画面の上で四方へ飛ぶ線 */
  streaks(at, { n = 6, tint, size = 0.4, from = 0.18, to = 0.5, life = 0.22 }) {
    const start = Math.random() * TAU;
    for (let i = 0; i < n; i++) {
      const a = start + ((i + Math.random() * 0.5) / n) * TAU;
      const s = size * between(0.7, 1.2);
      this.stamp("line", at, { tint, size: s, tall: s * 0.3, life, rot: a, fly: [a, from, to * between(0.8, 1.15)], curve: "shrink" });
    }
  }

  /**
   * 2点を結ぶ線が、画面ではどこに、どんな傾きと長さで見えるか。
   * 奥のものほど小さく見えるぶんも入れて、判子1枚で両端がぴったり合うようにする。
   */
  _seen(from, to) {
    const a = from.clone().applyMatrix4(this.camera.matrixWorldInverse);
    const b = to.clone().applyMatrix4(this.camera.matrixWorldInverse);
    const depth = (a.z + b.z) / 2;
    a.multiplyScalar(depth / a.z);
    b.multiplyScalar(depth / b.z);
    const at = a.clone().add(b).multiplyScalar(0.5).applyMatrix4(this.camera.matrixWorld);
    return { at, size: a.distanceTo(b), rot: Math.atan2(b.y - a.y, b.x - a.x) };
  }

  /** 2点を結ぶ光の線 */
  streak(from, to, { tint, width = 0.3, life = 0.22, over = 0 }) {
    const { at, size, rot } = this._seen(from, to);
    this.stamps.add("line", at, { tint, size: size + over, tall: width * SIZE, life, rot, curve: "shrink", growX: () => 1 });
  }

  /** 床の2点を結ぶ、光の帯 */
  beam(from, to, { tint, width, life }) {
    const at = from.clone().lerp(to, 0.5).setY(0.04);
    // 床の絵は、画面と同じく右が -X
    this.stamps.add("ray", at, { flat: true, tint, size: from.distanceTo(to), tall: width * SIZE, rot: Math.atan2(to.z - from.z, from.x - to.x), life, curve: "shrink", growX: () => 1 });
  }

  // ---------------------------------------------------------------- 斬撃・衝撃波

  /**
   * 近接攻撃の軌跡。
   * @param {THREE.Vector3} pos 攻撃する側の胸元
   * @param {number} yaw 向き（+Z 基準）
   * @param {keyof typeof BLADES} kind
   * @param {{fromRight?: boolean, size?: number, life?: number}} opts fromRight は右から振ったか
   */
  blade(pos, yaw, kind, color, { fromRight = true, size = 1, life = 0.26 } = {}) {
    const { inner, outer } = BLADES[kind];
    const k = size * SIZE;
    const mat = bladeMaterial((outer - inner) * k);
    mat.uniforms.tint.value.set(color);
    const mesh = new THREE.Mesh(bladeOf(kind), mat);
    mesh.position.copy(pos);
    mesh.rotation.y = yaw;
    // 左から振ったときは裏返す
    mesh.scale.set(fromRight ? k : -k, k, k);
    mesh.renderOrder = 8;
    this._put(mesh, "shade", life);
  }

  /**
   * 床を走る衝撃波。radius は広がりきったときの半径。
   * スキルの届く範囲を示すときは、代わりに reach へ実際の半径を渡す（3×3 なら 1.5）
   */
  wave(at, color, { radius: loose = 1, reach = null, life = 0.42, spikes = 0 } = {}) {
    const radius = reach ?? loose * SIZE;
    const mat = waveMaterial(radius, spikes);
    mat.uniforms.tint.value.set(color);
    const mesh = new THREE.Mesh(this.waveGeo, mat);
    mesh.position.set(at.x, 0.03, at.z);
    mesh.rotation.set(-Math.PI / 2, 0, Math.random() * TAU);
    mesh.scale.setScalar(radius);
    mesh.renderOrder = 4;
    this._put(mesh, "shade", life);
  }

  /** 床の印（足元の紋・地割れ） */
  mark(art, at, { size, tint, life = 0.6, spin = 0, fade = 0.35, ...rest }) {
    this.stamp(art, new THREE.Vector3(at.x, 0.035, at.z), { flat: true, curve: "hold", rot: Math.random() * TAU, size, tint, life, spin, fade, ...rest });
  }

  _put(obj, kind, life, extra) {
    this.layer.add(obj);
    this.items.push({ obj, kind, life, t: 0, ...extra });
  }

  // ---------------------------------------------------------------- 立体

  _solid(kind, color) {
    const { geometry, outline } = solidOf(kind, color);
    const g = new THREE.Group();
    g.scale.setScalar(SIZE);
    for (const [geo, mat] of [[geometry, this.paint], [outline, this.outline]]) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.raycast = () => {};
      g.add(mesh);
    }
    return g;
  }

  /**
   * 飛び道具。
   * @param {string} shape SOLIDS の名前
   * @param {{duration?: number, trail?: (at: THREE.Vector3) => void, onArrive?: () => void}} opts
   *   trail は飛んでいるあいだ、通ったあとに何かを残すとき
   */
  shoot(from, to, shape, color, { duration = 0.16, trail = null, onArrive = null } = {}) {
    const shot = new THREE.Group();
    const body = this._solid(shape, color);
    shot.add(body);
    shot.position.copy(from);
    shot.lookAt(to);
    // 矢や弾はまっすぐ、魔法は山なりに飛ぶ
    const straight = shape === "bullet" || shape === "wave";
    this._put(shot, "shot", duration, {
      from: from.clone(),
      to: to.clone(),
      arc: straight ? 0 : Math.max(0.12, from.distanceTo(to) * 0.1),
      spin: SPINNING.has(shape) ? body : null,
      trail,
      trailIn: 0,
      onArrive,
    });
  }

  /**
   * 空から落ちてくるもの。seconds 後に at へ着く。
   * @param {[string, number, object][]} tail 後ろに引く炎。[絵, どれだけ後ろか, 判子の指定]
   * @param {(at: THREE.Vector3) => void} trail 通ったあとに残すもの
   */
  drop(at, shape, { seconds, tail, trail }) {
    const body = this._solid(shape, 0);
    const from = new THREE.Vector3(at.x + 1.7, at.y + 4.6, at.z + 1.2);
    const back = from.clone().sub(at).normalize();
    body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), back);
    body.position.copy(from);
    const rot = this._seen(at, from).rot - Math.PI / 2; // 炎の傾きは、画面で見える落ち方に合わせる
    const riders = tail.map(([art, d, opts]) => [this.stamp(art, from, { life: seconds, curve: "hold", fade: 0, rot, ...opts }), back.clone().multiplyScalar(d * SIZE)]);
    this._put(body, "drop", seconds, { from, to: at.clone(), trail, trailIn: 0, riders });
  }

  /** 床から突き出て、引っ込む */
  sprout(at, shape, { life = 0.6 } = {}) {
    const body = this._solid(shape, 0);
    body.position.set(at.x, 0, at.z);
    body.rotation.y = Math.random() * TAU;
    body.scale.y = 0.01;
    this._put(body, "sprout", life);
  }

  // ---------------------------------------------------------------- 文字

  /**
   * 浮かび上がるダメージ数値。
   * 乱戦だと数字が重なって読めなくなるので、出現位置は広めに散らす。
   */
  floatingText(pos, text, color, { scale = 0.62, rise = 1.1, life = 0.75, spread = 1, front = false } = {}) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textTexture(text, color),
        transparent: true,
        depthTest: false,
        toneMapped: false,
      }),
    );
    sprite.scale.set(scale * 2, scale, 1);
    sprite.position.copy(pos);
    sprite.position.x += (Math.random() - 0.5) * 0.55 * spread;
    sprite.position.y += (Math.random() - 0.5) * 0.3 * spread;
    sprite.position.z += (Math.random() - 0.5) * 0.4;
    sprite.renderOrder = front ? 21 : 20; // 技の名前は、ダメージの数字より手前に
    this._put(sprite, "text", life, { rise, scale });
  }

  /** 退場の煙。縁のある雲がふくらんで、しぼんで消える */
  poof(tile) {
    const { size = 1 } = tile;
    const at = worldOf(tile, 0.25 * size);
    this.spray("cloud", at, { n: 6 * size, tint: [0xd9cfe8, 0xf4eefc], size: 0.42 * size, speed: 1.3 * size, up: 0.9 * size, life: 0.5 });
    this.spray("star", at, { n: 3, tint: GOLD, size: 0.26, speed: 1.5, up: 2.2, gravity: 4, life: 0.55, spin: 6 });
  }

  // ---------------------------------------------------------------- 更新

  update(dt) {
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const timer = this.timers[i];
      timer.t -= dt;
      if (timer.t <= 0) {
        this.timers.splice(i, 1);
        timer.fn();
      }
    }

    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      const k = Math.min(1, it.t / it.life);

      switch (it.kind) {
        case "shade":
          it.obj.material.uniforms.t.value = k;
          break;
        case "shot": {
          it.obj.position.lerpVectors(it.from, it.to, k);
          it.obj.position.y += Math.sin(k * Math.PI) * it.arc;
          if (it.spin) it.spin.rotation.z += dt * 14;
          this._leave(it, dt);
          break;
        }
        case "drop":
          it.obj.position.lerpVectors(it.from, it.to, k ** 1.3);
          for (const [stamp, off] of it.riders) if (stamp) ({ x: stamp.x, y: stamp.y, z: stamp.z } = off.clone().add(it.obj.position));
          this._leave(it, dt);
          break;
        case "sprout": {
          const h = k < 0.25 ? spring(k / 0.25) : k > 0.75 ? 1 - ((k - 0.75) / 0.25) ** 2 : 1;
          const w = SIZE * (0.7 + 0.3 * Math.min(1, h));
          it.obj.scale.set(w, SIZE * Math.max(0.01, h), w);
          break;
        }
        case "text": {
          it.obj.position.y += it.rise * dt;
          const pop = k < 0.18 ? 1 + (0.18 - k) * 3 : 1;
          it.obj.scale.set(it.scale * 2 * pop, it.scale * pop, 1);
          it.obj.material.opacity = k > 0.55 ? 1 - (k - 0.55) / 0.45 : 1;
          break;
        }
        default:
          break;
      }

      if (k >= 1) {
        this._dispose(it.obj);
        this.items.splice(i, 1);
        it.onArrive?.();
      }
    }

    this.stamps.update(dt);
  }

  /** 飛んでいるものの、通ったあとを残す */
  _leave(it, dt) {
    it.trailIn -= dt;
    if (!it.trail || it.trailIn > 0) return;
    it.trailIn = 0.03;
    it.trail(it.obj.position);
  }

  _dispose(obj) {
    this.layer.remove(obj);
    obj.traverse((o) => {
      if (!o.isMesh && !o.isSprite) return;
      // 形と、立体の素材は使い回す
      if (o.isMesh && !o.geometry.userData.shared) o.geometry.dispose();
      if (o.material !== this.paint && o.material !== this.outline && !o.material.userData.keep) o.material.dispose();
    });
  }

  /**
   * 戦闘で使う素材と形を一通り出しておく。起動時に描いておけば、最初の一撃で引っかからない。
   * 同じ素材を使うものが1つもなくなると、用意したシェーダーまで片付いて次の一撃で作り直しになるので、
   * ここで出した素材は捨てずに持ち続ける。
   */
  rehearse() {
    const p = new THREE.Vector3(0, 0.5, 0);
    this.blade(p, 0, "cut", 0xffffff);
    this.wave(p, 0xffffff);
    this.shoot(p, new THREE.Vector3(0, 0.5, 1), "fire", 0xff8a3c);
    this.floatingText(p, "0", "#ffffff");
    this.stamp("burst", p, { size: 0.5, life: 9 });
    this.stamps.update(0.01);
    for (const { obj } of this.items) obj.traverse((o) => o.material && (o.material.userData.keep = true));
  }

  /** ラウンドをまたぐ時の後始末 */
  clear() {
    for (const it of this.items) this._dispose(it.obj);
    this.items.length = 0;
    this.timers.length = 0;
    this.stamps.clear();
  }
}
