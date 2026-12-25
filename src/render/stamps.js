/**
 * エフェクトの「絵」。星・炎・煙・ハートなどを、細い縁取りと塗りだけで描いた判子。
 *
 * 絵は1枚の画像にまとめておき、出ている判子を全部まとめて1回で描く。
 * なので、乱戦で何十個も飛び散っても、描画の回数は増えない。
 *
 * 画像には色そのものではなく、塗り分けだけを入れておく（下の BODY など）。
 * 色は判子を押すときに決めるので、同じ炎を赤くも紫にも出せる。
 */

import * as THREE from "three";

/**
 * 縁の色。塗りの色をそのまま暗くした色にする。
 * どれも同じ濃い紺で縁取ると、色より線のほうが目立ってしまう。
 */
export const LINE_OF = `
  vec3 lineOf(vec3 paint) { return paint * 0.3 + vec3(0.016, 0.008, 0.022); }`;

/** 画面の文字やバーの縁と同じ、濃い紺 */
export const INK = 0x1c0c24;
/** 金の飾りの色 */
export const GOLD = 0xffd257;

// 赤 = 押すときの色で塗る量 / 緑 = 白へ寄せる量 / 青 = 金へ寄せる量。どれも無ければ縁
const LINE = "rgb(0,0,0)";
const BODY = "rgb(255,0,0)";
const SHADE = "rgb(176,0,0)";
const CORE = "rgb(255,255,0)";
const TRIM = "rgb(255,0,255)";
/** 金で塗るところの縁 */
const TRIM_LINE = "rgb(0,0,84)";
/** 縁の太さ。下の絵に書いてある数字に、まとめて掛ける */
const THIN = 0.55;

const COLS = 6;
const ROWS = 5;
const CELL = 192;
/** 手前へ寄せる量の代わりに入れて、床に寝かせる印にする */
const FLAT = -99;
/** 同時に出せる数。あふれたぶんは出さない */
const MAX = 480;

// ---------------------------------------------------------------- 絵を描く道具
// 1こまは -50〜50。上がマイナス（canvas と同じ向き）

const poly = (points) => {
  const p = new Path2D();
  points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
};
const disc = (x, y, r) => {
  const p = new Path2D();
  p.arc(x, y, r, 0, Math.PI * 2);
  return p;
};
/** とげの並んだ星。radii は1周ぶんの半径を順に並べたもの */
const spiky = (radii, turn = 0) =>
  poly(radii.map((r, i) => {
    const a = (i / radii.length) * Math.PI * 2 + turn - Math.PI / 2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  }));
const star = (n, outer, inner, turn = 0) =>
  spiky(Array.from({ length: n * 2 }, (_, i) => (i % 2 ? inner : outer)), turn);

/** 縁取りしてから塗る */
function shape(ctx, path, fill = BODY, line = 9) {
  if (line) {
    ctx.strokeStyle = fill === TRIM ? TRIM_LINE : LINE;
    ctx.lineWidth = line * THIN;
    ctx.stroke(path);
  }
  ctx.fillStyle = fill;
  ctx.fill(path);
}
/** 線で描くもの。太い縁の上に、細い色を重ねる */
function wire(ctx, path, width, fill = BODY, line = 8) {
  for (const [w, c] of [[line && width + line * THIN, fill === TRIM ? TRIM_LINE : LINE], [width, fill]]) {
    if (!w) continue;
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.stroke(path);
  }
}

const HEART = "M0 38C-14 24-40 8-40-13C-40-30-27-38-17-38C-8-38-2-32 0-26C2-32 8-38 17-38C27-38 40-30 40-13C40 8 14 24 0 38Z";
const FLAME = "M2-46C8-28 30-16 30 12C30 32 17 44 0 44C-18 44-30 31-30 13C-30 0-22-6-19-18C-12-12-10-8-9-3C-2-12 4-26 2-46Z";
const FLAME_IN = "M2-8C6 2 15 8 15 21C15 31 9 37 0 37C-10 37-15 30-15 21C-15 14-11 11-9 5C-6 8-5 10-4 13C0 8 3 1 2-8Z";
const SHIELD = "M0-43C12-34 26-32 37-32C38 2 28 28 0 44C-28 28-38 2-37-32C-26-32-12-34 0-43Z";
const FEATHER = "M-40 34C-34 4-14-30 38-40C40-14 28 6 12 16L15 25L-2 24L-1 32C-14 36-26 32-30 28Z";

const ARTS = {
  /** 打撃。ふぞろいのとげ */
  burst(ctx) {
    const r = [46, 22, 36, 20, 47, 23, 34, 21, 44, 22, 37, 20, 46, 23, 35, 21];
    shape(ctx, spiky(r));
    shape(ctx, spiky(r.map((v) => v * 0.6), 0.1), CORE, 0);
  },
  /** 斬撃。長い十字の光 */
  flash(ctx) {
    shape(ctx, spiky([48, 9, 22, 9, 48, 9, 22, 9, 48, 9, 22, 9, 48, 9, 22, 9]), BODY, 8);
    shape(ctx, spiky([36, 6, 12, 6, 36, 6, 12, 6, 36, 6, 12, 6, 36, 6, 12, 6]), CORE, 0);
  },
  /** きらめき */
  spark(ctx) {
    const p = new Path2D("M0-46C5-14 14-5 46 0C14 5 5 14 0 46C-5 14-14 5-46 0C-14-5-5-14 0-46Z");
    shape(ctx, p, BODY, 9);
    ctx.scale(0.55, 0.55);
    shape(ctx, p, CORE, 0);
  },
  star(ctx) {
    shape(ctx, star(5, 45, 21), BODY, 10);
    ctx.fillStyle = SHADE;
    ctx.fill(poly([[0, 4], [0, 21], [-26, 37], [-20, 7]]));
    ctx.fill(poly([[0, 4], [20, 7], [26, 37], [0, 21]]));
    shape(ctx, star(5, 20, 9), CORE, 0);
  },
  /** 煙・土ぼこり */
  cloud(ctx) {
    const lumps = [[-20, 6, 21], [19, 8, 20], [0, -14, 24], [0, 16, 21]];
    for (const [x, y, r] of lumps) shape(ctx, disc(x, y, r), BODY, 10);
    for (const [x, y, r] of lumps) shape(ctx, disc(x, y, r), SHADE, 0);
    for (const [x, y, r] of lumps) shape(ctx, disc(x - 4, y - 7, r * 0.82), BODY, 0);
    shape(ctx, disc(-10, -20, 8), CORE, 0);
  },
  flame(ctx) {
    shape(ctx, new Path2D(FLAME));
    shape(ctx, new Path2D(FLAME_IN), TRIM, 0);
    ctx.translate(0, 13);
    ctx.scale(0.55, 0.6);
    shape(ctx, new Path2D(FLAME_IN), CORE, 0);
  },
  rock(ctx) {
    shape(ctx, poly([[-34, 12], [-22, -26], [8, -36], [36, -8], [28, 26], [-8, 34]]), BODY, 10);
    ctx.fillStyle = SHADE;
    ctx.fill(poly([[-34, 12], [-4, 4], [36, -8], [28, 26], [-8, 34]]));
    ctx.fillStyle = CORE;
    ctx.fill(poly([[-18, -20], [4, -28], [-4, -12]]));
  },
  /** 氷や水晶のかけら */
  shard(ctx) {
    shape(ctx, poly([[0, -47], [17, -14], [10, 40], [-10, 40], [-17, -14]]), BODY, 9);
    ctx.fillStyle = SHADE;
    ctx.fill(poly([[0, -47], [17, -14], [10, 40], [2, 40], [4, -12]]));
    ctx.fillStyle = CORE;
    ctx.fill(poly([[-4, -30], [0, -14], [-3, 28], [-9, 24], [-11, -12]]));
  },
  snow(ctx) {
    const p = new Path2D();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const at = (r, off) => [Math.cos(a + off) * r, Math.sin(a + off) * r];
      p.moveTo(0, 0);
      p.lineTo(...at(41, 0));
      p.moveTo(...at(38, 0.34));
      p.lineTo(...at(24, 0));
      p.lineTo(...at(38, -0.34));
    }
    wire(ctx, p, 6, CORE, 9);
  },
  heart(ctx) {
    shape(ctx, new Path2D(HEART), BODY, 10);
    ctx.fillStyle = SHADE;
    ctx.fill(new Path2D("M0 38C-14 24-40 8-40-13C-32 6-12 16 6 14C22 12 34 2 39-18C44 6 14 24 0 38Z"));
    shape(ctx, disc(-20, -19, 8), CORE, 0);
  },
  note(ctx) {
    const p = new Path2D("M-4 26V-40C10-38 30-28 32-4C24-18 12-20 6-20V28");
    p.ellipse(-12, 28, 19, 14, -0.35, 0, Math.PI * 2);
    shape(ctx, p, BODY, 10);
    shape(ctx, disc(-17, 24, 5), CORE, 0);
  },
  /** 人魂 */
  wisp(ctx) {
    shape(ctx, new Path2D("M-24 12C-26-14-8-24 2-24C10-24 14-34 30-44C28-30 36-20 32-2C30 22 16 40-2 40C-16 40-23 28-24 12Z"), BODY, 10);
    ctx.fillStyle = CORE;
    ctx.fill(new Path2D("M-13 14C-14 0-4-10 6-10C18-10 21 4 17 16C13 28 4 31-2 31C-9 31-13 24-13 14Z"));
    shape(ctx, disc(-3, 10, 4), LINE, 0);
    shape(ctx, disc(9, 10, 4), LINE, 0);
  },
  plus(ctx) {
    const p = poly([[-13, -40], [13, -40], [13, -13], [40, -13], [40, 13], [13, 13], [13, 40], [-13, 40], [-13, 13], [-40, 13], [-40, -13], [-13, -13]]);
    shape(ctx, p, BODY, 11);
    ctx.scale(0.55, 0.55);
    shape(ctx, p, CORE, 0);
  },
  feather(ctx) {
    shape(ctx, new Path2D(FEATHER), BODY, 9);
    ctx.fillStyle = CORE;
    ctx.fill(new Path2D("M-30 22C-20 0 0-24 32-36C16-20-4-2-22 22Z"));
    wire(ctx, new Path2D("M-42 42C-26 10 2-16 26-30"), 3, LINE, 0);
  },
  shield(ctx) {
    const p = new Path2D(SHIELD);
    shape(ctx, p, TRIM, 9);
    ctx.scale(0.78, 0.78);
    shape(ctx, p, BODY, 6);
    ctx.fillStyle = SHADE;
    ctx.fill(new Path2D("M0-43C12-34 26-32 37-32C38 2 28 28 0 44Z"));
    shape(ctx, poly([[0, -20], [13, -2], [0, 18], [-13, -2]]), CORE, 5);
  },
  /** 強化のしるし。上向きの山形ふたつ */
  chevron(ctx) {
    for (const y of [16, -14]) shape(ctx, poly([[0, y - 28], [36, y + 4], [36, y + 22], [0, y - 8], [-36, y + 22], [-36, y + 4]]), y > 0 ? BODY : TRIM, 9);
  },
  /** 走る線。高さは幅の3割で使う */
  line(ctx) {
    const p = (k, h) => poly([[-46 * k, 0], [10, -h], [46 * k, 0], [10, h]]);
    ctx.scale(1, 1 / 0.3);
    shape(ctx, p(1, 9.5), BODY, 4);
    shape(ctx, p(0.6, 5), CORE, 0);
  },
  /** 斬りあと。わずかに反った細い刃で、高さは幅の3割5分で使う */
  cut(ctx) {
    const p = (k, h) => new Path2D(`M${-46 * k} 4Q0 ${-h} ${46 * k} 4Q0 ${h * 0.55} ${-46 * k} 4Z`);
    ctx.scale(1, 1 / 0.35);
    shape(ctx, p(1, 22), BODY, 3.4);
    shape(ctx, p(0.7, 14), CORE, 0);
  },
  ringlet(ctx) {
    wire(ctx, disc(0, 0, 35), 13, BODY, 10);
    wire(ctx, disc(0, 0, 36), 5, CORE, 0);
  },
  /** 狙いのしるし */
  scope(ctx) {
    const p = disc(0, 0, 29);
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      p.moveTo(x * 14, y * 14);
      p.lineTo(x * 45, y * 45);
    }
    wire(ctx, p, 6, BODY, 9);
    shape(ctx, disc(0, 0, 4), CORE, 6);
  },
  crown(ctx) {
    const p = poly([[-40, -20], [-20, -2], [0, -36], [20, -2], [40, -20], [32, 28], [-32, 28]]);
    shape(ctx, p, TRIM, 10);
    ctx.fillStyle = BODY;
    ctx.fillRect(-29, 12, 58, 9);
    for (const [x, y] of [[-40, -22], [0, -38], [40, -22]]) shape(ctx, disc(x, y, 6), CORE, 6);
  },
  /** 怒りのしるし */
  angry(ctx) {
    const p = new Path2D();
    for (let i = 0; i < 4; i++) {
      const m = new DOMMatrix().rotate(i * 90);
      p.addPath(new Path2D("M8-40C8-18 18-8 40-8"), m);
    }
    wire(ctx, p, 11, BODY, 11);
  },
  /** つむじ風 */
  swirl(ctx) {
    wire(ctx, new Path2D("M-44 22C-20 40 30 34 36 4C40-22 8-36-10-22C-24-10-12 10 4 6C14 3 14-8 6-9"), 9, BODY, 10);
    wire(ctx, new Path2D("M-20 27C4 32 26 22 28 4"), 4, CORE, 0);
  },
  /** 火の粉・光の粒 */
  ember(ctx) {
    shape(ctx, disc(0, 0, 32), BODY, 13);
    shape(ctx, disc(-5, -6, 15), CORE, 0);
  },
  /** 光の帯。左が根元で、右の先がとがる。引き伸ばして使う */
  ray(ctx) {
    const band = (h, tip) => poly([[-50, -h], [tip - 22, -h], [tip, 0], [tip - 22, h], [-50, h]]);
    shape(ctx, band(39, 47), TRIM_LINE, 0);
    shape(ctx, band(35, 44), TRIM, 0);
    shape(ctx, band(26, 38), BODY, 0);
    shape(ctx, band(13, 28), CORE, 0);
  },
  /** 足元の紋。画面の金枠と同じ、細い金の線とひし形 */
  seal(ctx) {
    wire(ctx, disc(0, 0, 41), 4, TRIM, 4);
    wire(ctx, disc(0, 0, 30), 2, TRIM, 3);
    wire(ctx, poly([[0, -30], [30, 0], [0, 30], [-30, 0]]), 2, TRIM, 3);
    wire(ctx, poly([[-21, -21], [21, -21], [21, 21], [-21, 21]]), 2, TRIM, 3);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      shape(ctx, poly([[0, -49], [7, -41], [0, -33], [-7, -41]]), BODY, 4);
      shape(ctx, poly([[0, -45], [3, -41], [0, -37], [-3, -41]]), CORE, 0);
    }
  },
  /** 地割れ */
  crack(ctx) {
    const legs = [[0.1, 47], [0.95, 36], [1.75, 45], [2.6, 34], [3.35, 46], [4.2, 38], [5.0, 44], [5.75, 33]];
    for (const [grow, fill] of [[1, LINE], [0.7, BODY]]) {
      const p = new Path2D();
      for (const [a, r] of legs) {
        const at = (d, off) => [Math.cos(a + off) * d, Math.sin(a + off) * d];
        const pts = [at(4, -0.9), at(r * 0.4, -0.16 * grow), at(r * 0.52, 0.1 - 0.12 * grow), at(r * (0.7 + grow * 0.3), 0.04), at(r * 0.5, 0.1 + 0.12 * grow), at(r * 0.36, 0.16 * grow), at(4, 0.9)];
        p.addPath(poly(pts));
      }
      p.addPath(disc(0, 0, 9 * grow));
      ctx.fillStyle = fill;
      ctx.fill(p);
    }
  },
  /** 大きく出す打撃。縁が太くなりすぎないように、細い線で描く */
  nova(ctx) {
    const r = [48, 25, 38, 27, 45, 24, 40, 26, 49, 25, 36, 27, 46, 25, 41, 24, 47, 26, 37, 25];
    shape(ctx, spiky(r), BODY, 4.5);
    shape(ctx, spiky(r.map((v) => v * 0.78), 0.06), TRIM, 0);
    shape(ctx, spiky(r.map((v) => v * 0.58), 0.12), CORE, 0);
  },
  bolt(ctx) {
    shape(ctx, poly([[10, -46], [-24, 6], [-4, 6], [-14, 46], [26, -10], [5, -10], [22, -46]]), BODY, 9);
    ctx.fillStyle = CORE;
    ctx.fill(poly([[8, -34], [-12, 0], [4, 0], [-3, 24], [14, -5], [-1, -5], [14, -34]]));
  },
};
const ART_IDS = Object.fromEntries(Object.keys(ARTS).map((id, i) => [id, i]));

function drawAtlas() {
  const cv = document.createElement("canvas");
  cv.width = COLS * CELL;
  cv.height = ROWS * CELL;
  const ctx = cv.getContext("2d");
  ctx.lineJoin = ctx.lineCap = "round";
  Object.values(ARTS).forEach((draw, i) => {
    ctx.save();
    ctx.translate(((i % COLS) + 0.5) * CELL, (Math.floor(i / COLS) + 0.5) * CELL);
    ctx.scale(CELL / 112, CELL / 112); // 縁取りが隣のこまへはみ出さないだけの余白を取る
    draw(ctx);
    ctx.restore();
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------- 動き方

const easeOut = (t) => 1 - (1 - t) ** 3;
const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** 出てから消えるまでの大きさ。k は 0〜1 */
const CURVES = {
  /** 一瞬で開いて、そのまま。hollow と合わせて、内側から抜けて消える */
  pop: (k) => (k < 0.18 ? 0.35 + easeOut(k / 0.18) * 0.75 : 1.1 - Math.min(1, (k - 0.18) * 3) * 0.1),
  /** 開いて、最後にしぼむ */
  bloom: (k) => easeOut(clamp01(k / 0.22)) * (1 + 0.15 * (1 - clamp01(k / 0.35))) * (1 - clamp01((k - 0.7) / 0.3) ** 2),
  /** 出た瞬間がいちばん大きい */
  shrink: (k) => 1 - k * k,
  /** 開いたまま動かない（薄れて消える、床の印に使う） */
  hold: (k) => 0.3 + easeOut(clamp01(k / 0.25)) * 0.7,
};

// ---------------------------------------------------------------- まとめて描く

const material = () =>
  new THREE.ShaderMaterial({
    uniforms: {
      atlas: { value: drawAtlas() },
      gold: { value: new THREE.Color(GOLD) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    vertexShader: `
      attribute vec3 iPos;
      attribute vec4 iBox;   // 画面上のずれ x, y / 幅, 高さ
      attribute vec4 iMisc;  // 傾き / 絵の番号 / 手前へ寄せる量（FLAT なら床に寝かせる） / 抜けの大きさ
      attribute vec4 iTint;  // 色 / 濃さ
      varying vec2 vUv;
      varying vec2 vAt;
      varying float vHollow;
      varying vec4 vTint;
      void main() {
        vAt = position.xy * 2.0;
        vHollow = iMisc.w;
        vTint = iTint;
        vec2 cell = vec2(mod(iMisc.y, ${COLS}.0), floor(iMisc.y / ${COLS}.0));
        vUv = (cell + vec2(position.x + 0.5, 0.5 - position.y)) / vec2(${COLS}.0, ${ROWS}.0);
        vUv.y = 1.0 - vUv.y;
        float c = cos(iMisc.x), s = sin(iMisc.x);
        vec2 q = mat2(c, s, -s, c) * (position.xy * iBox.zw);
        if (iMisc.z < ${FLAT}.0 + 1.0) {
          gl_Position = projectionMatrix * viewMatrix * vec4(iPos + vec3(-q.x, 0.0, q.y), 1.0);
          return;
        }
        vec4 mv = viewMatrix * vec4(iPos, 1.0);
        mv.xy += q + iBox.xy;
        gl_Position = projectionMatrix * mv;
        // 位置はそのままで、奥行きだけ手前にする。相手の体に埋もれない
        vec4 near = projectionMatrix * vec4(mv.xy, mv.z + iMisc.z, 1.0);
        gl_Position.z = near.z / near.w * gl_Position.w;
      }`,
    fragmentShader: `
      uniform sampler2D atlas;
      uniform vec3 gold;
      varying vec2 vUv;
      varying vec2 vAt;
      varying float vHollow;
      varying vec4 vTint;
      ${LINE_OF}
      void main() {
        vec4 t = texture2D(atlas, vUv);
        float r = length(vAt);
        if (t.a < 0.02 || r < vHollow) discard;
        vec3 line = lineOf(vTint.rgb);
        vec3 paint = mix(line, vTint.rgb, t.r);
        paint = mix(paint, gold, t.b);
        paint = mix(paint, mix(vTint.rgb, vec3(1.0), 0.86), t.g);
        // 抜けた穴の内側にも縁を付ける
        paint = mix(paint, line, vHollow > 0.0 ? 1.0 - smoothstep(vHollow + 0.015, vHollow + 0.04, r) : 0.0);
        gl_FragColor = vec4(paint, t.a * vTint.a);
        #include <colorspace_fragment>
      }`,
  });

const tint = new THREE.Color();

export class Stamps {
  constructor() {
    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute("position", quad.attributes.position);
    this.data = {};
    for (const [name, n] of [["iPos", 3], ["iBox", 4], ["iMisc", 4], ["iTint", 4]]) {
      const attr = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n);
      attr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, attr);
      this.data[name] = attr;
    }
    geo.instanceCount = 0;
    geo.userData.shared = true;
    this.mesh = new THREE.Mesh(geo, material());
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9; // 頭上のバー（10）は隠さない
    this.mesh.raycast = () => {};
    this.live = [];
  }

  /**
   * 判子を1つ押す。
   * @param {keyof typeof ARTS} art
   * @param {THREE.Vector3} at
   * @param {object} o
   * @param {number} o.tint 色
   * @param {number} [o.size] 幅。tall を渡すと高さだけ別にできる
   * @param {number} [o.life] 出ている秒数
   * @param {number} [o.rot] 傾き。spin は1秒あたりの回転
   * @param {THREE.Vector3} [o.vel] 1秒あたりの動き。gravity で落ち、drag で止まる
   * @param {[number, number, number]} [o.fly] 画面の上での飛び方 [角度, 出るところ, 止まるところ]
   * @param {keyof typeof CURVES} [o.curve]
   * @param {boolean} [o.hollow] 内側から抜けて消える
   * @param {boolean} [o.flat] 床に寝かせる
   * @param {number} [o.near] どれだけ手前に描くか。負なら奥
   * @param {number} [o.fade] 終わりの何割を、薄れて消えるのに使うか
   * @param {(k: number) => number} [o.growX] 幅だけ別の伸び方にするとき。高さは growY
   * @returns {object|null} 出した判子。x, y, z を書き換えると、ほかのものに付いて動かせる
   */
  add(art, at, { tint = 0xffffff, size = 0.5, tall = size, life = 0.3, rot = 0, spin = 0, vel = null, gravity = 0, drag = 0, fly = null, curve = "bloom", hollow = false, flat = false, near = 0.9, fade = 0.35, growX = null, growY = null } = {}) {
    if (this.live.length >= MAX) return null;
    const stamp = {
      art: ART_IDS[art], x: at.x, y: at.y, z: at.z, tint, size, tall, life, rot, spin,
      vx: vel?.x ?? 0, vy: vel?.y ?? 0, vz: vel?.z ?? 0, gravity, drag, fly,
      curve: CURVES[curve], hollow, near: flat ? FLAT : near, fade, growX, growY, t: 0,
    };
    this.live.push(stamp);
    return stamp;
  }

  update(dt) {
    const { iPos, iBox, iMisc, iTint } = this.data;
    let n = 0;
    for (const s of this.live) {
      s.t += dt;
      const k = s.t / s.life;
      if (k >= 1) continue;
      this.live[n] = s;

      s.vy -= s.gravity * dt;
      const slow = Math.exp(-s.drag * dt);
      s.vx *= slow;
      s.vy *= slow;
      s.vz *= slow;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.rot += s.spin * dt;

      const grow = s.curve(k);
      const [a, from, to] = s.fly ?? [0, 0, 0];
      const out = from + (to - from) * easeOut(k);
      iPos.setXYZ(n, s.x, s.y, s.z);
      iBox.setXYZW(n, Math.cos(a) * out, Math.sin(a) * out, s.size * (s.growX ? s.growX(k) : grow), s.tall * (s.growY ? s.growY(k) : grow));
      iMisc.setXYZW(n, s.rot, s.art, s.near, s.hollow ? clamp01((k - 0.25) / 0.65) ** 1.4 * 1.05 : 0);
      tint.set(s.tint);
      iTint.setXYZW(n, tint.r, tint.g, tint.b, s.fade ? clamp01((1 - k) / s.fade) : 1);
      n++;
    }
    this.live.length = n;
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    if (!n) return;
    for (const attr of Object.values(this.data)) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, n * attr.itemSize);
      attr.needsUpdate = true;
    }
  }

  clear() {
    this.live.length = 0;
    this.mesh.geometry.instanceCount = 0;
    this.mesh.visible = false;
  }
}
