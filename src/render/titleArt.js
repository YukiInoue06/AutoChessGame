/**
 * タイトル画面の背景画。夕焼けの空・雲・城・闘技場・巨大な駒を、すべてコードで描く。
 *
 * 遠くの景色は canvas に描いた絵を板に貼り、近くの駒と階段は形を作る。
 * 並べ方と動きは title.js が受け持つ。
 */

import * as THREE from "three";
import { Sculpt, ball, lathe, rbox, ring } from "./sculpt.js";
import { outlineMaterial, toonMaterial } from "./toon.js";

/** 毎回同じ絵になるように、決まった並びの乱数を使う */
function dice(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function picture(w, h, draw) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 絵を貼った板。背景なので光も色調補正も受けない */
export function board(map, width, { additive = false, opacity = 1 } = {}) {
  const { width: w, height: h } = map.image;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, (width * h) / w),
    new THREE.MeshBasicMaterial({
      map,
      opacity,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    }),
  );
}

const mix = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), Math.min(1, Math.max(0, t))).getHexString()}`;

// ------------------------------------------------------------------ 空

/**
 * 画面いっぱいの空。太陽から放射状に光が差す。
 * 画面に直接貼るので、縦長でも横長でも端が切れない。
 */
export function makeSky() {
  const uniforms = {
    aspect: { value: 1 },
    time: { value: 0 },
    /** 太陽の位置（画面の左下が 0,0、右上が 1,1） */
    sun: { value: new THREE.Vector2(0.5, 0.5) },
  };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 1.0, 1.0);
        }`,
      fragmentShader: `
        uniform float aspect;
        uniform float time;
        uniform vec2 sun;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
        }

        void main() {
          vec2 p = (vUv - sun) * vec2(aspect, 1.0);
          float up = (vUv.y - sun.y) / (1.0 - sun.y); // 太陽の高さ 0 〜 画面の上端 1

          vec3 sky = mix(vec3(1.0, 0.70, 0.36), vec3(0.93, 0.36, 0.38), smoothstep(-0.05, 0.3, up));
          sky = mix(sky, vec3(0.48, 0.18, 0.50), smoothstep(0.2, 0.62, up));
          sky = mix(sky, vec3(0.13, 0.08, 0.32), smoothstep(0.5, 1.0, up));

          // 放射状の光。区切りをはっきりさせて、絵らしく見せる
          float d = length(p);
          float a = atan(p.y, p.x);
          float ray = smoothstep(-0.12, 0.12, sin(a * 14.0 + time * 0.09));
          float fade = exp(-d * 2.1);
          sky += vec3(1.0, 0.62, 0.30) * ray * fade * 0.34;
          sky += vec3(1.0, 0.86, 0.52) * exp(-d * 5.2) * 0.75;

          // 上のほうだけに星
          vec2 grid = vUv * vec2(aspect, 1.0) * 26.0;
          vec2 cell = floor(grid);
          float pick = hash(cell);
          vec2 at = fract(grid) - 0.5 - (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.7;
          float twinkle = 0.55 + 0.45 * sin(time * 1.6 + pick * 60.0);
          sky += step(0.72, pick) * smoothstep(0.07, 0.0, length(at)) * twinkle * smoothstep(0.55, 0.9, up);

          gl_FragColor = vec4(sky, 1.0);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  return { mesh, uniforms };
}

// ------------------------------------------------------------------ 雲

/** もくもくした雲を1つ。下の面を平らにして、日の当たる縁だけ明るくする */
export function cloudTexture(seed) {
  const rnd = dice(seed);
  return picture(512, 224, (ctx, w, h) => {
    const puffs = Array.from({ length: 9 }, (_, i) => {
      const t = (i + 0.5) / 9;
      const r = 26 + Math.sin(t * Math.PI) * 52 * (0.75 + rnd() * 0.5);
      return [t * (w - 120) + 60, h - 34 - r * (0.45 + rnd() * 0.35), r];
    });
    ctx.beginPath();
    ctx.rect(0, 0, w, h - 30);
    ctx.clip();
    const layer = (color, dx, dy, k) => {
      ctx.fillStyle = color;
      for (const [x, y, r] of puffs) {
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, r * k, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    layer("#ffd9a0", 0, 0, 1);
    layer("#f79a86", 0, 7, 0.96);
    layer("#c76390", 0, 26, 0.92);
  });
}

// ------------------------------------------------------------------ 城

/** 遠くにそびえる城 */
export function castleTexture() {
  return picture(1024, 1024, (ctx, w, h) => {
    const base = h;
    const tower = (x, width, top, roof, tone) => {
      const l = x - width / 2;
      const wall = ctx.createLinearGradient(l, 0, l + width, 0);
      wall.addColorStop(0, mix("#8c4a86", "#d9779a", tone));
      wall.addColorStop(0.55, mix("#74397a", "#b85a8c", tone));
      wall.addColorStop(1, mix("#552765", "#8d4180", tone));
      ctx.fillStyle = wall;
      ctx.fillRect(l, top, width, base - top);
      // 胸壁
      const e = width * 0.12;
      ctx.fillRect(l - e, top - 6, width + e * 2, width * 0.24);
      ctx.fillStyle = "rgba(42,16,56,0.35)";
      ctx.fillRect(l - e, top + width * 0.24 - 6, width + e * 2, 5);
      if (roof) {
        // とんがり屋根。左の面に日が当たる
        const peak = top - roof;
        ctx.fillStyle = mix("#4b2a7c", "#7a3f96", tone);
        ctx.beginPath();
        ctx.moveTo(l - e * 1.6, top - 4);
        ctx.quadraticCurveTo(x - width * 0.16, top - roof * 0.42, x, peak);
        ctx.quadraticCurveTo(x + width * 0.16, top - roof * 0.42, l + width + e * 1.6, top - 4);
        ctx.fill();
        ctx.fillStyle = mix("#7650a8", "#b26ab8", tone);
        ctx.beginPath();
        ctx.moveTo(l - e * 1.6, top - 4);
        ctx.quadraticCurveTo(x - width * 0.16, top - roof * 0.42, x, peak);
        ctx.quadraticCurveTo(x - width * 0.1, top - roof * 0.35, x - width * 0.2, top - 4);
        ctx.fill();
        // 旗
        ctx.fillStyle = "#ffcf6a";
        ctx.fillRect(x - 2, peak - 34, 4, 38);
        ctx.beginPath();
        ctx.moveTo(x + 2, peak - 33);
        ctx.quadraticCurveTo(x + 22, peak - 38, x + 40, peak - 24);
        ctx.quadraticCurveTo(x + 22, peak - 22, x + 2, peak - 13);
        ctx.fill();
      } else {
        ctx.fillStyle = wall;
        const n = 4;
        for (let i = 0; i < n; i++) {
          ctx.fillRect(l - e + ((width + e * 2) * (i * 2)) / (n * 2 - 1), top - 24, (width + e * 2) / (n * 2 - 1), 20);
        }
      }
      // 灯りのともる窓
      ctx.fillStyle = "#ffe08a";
      for (let y = top + width * 0.55, i = 0; y < base - 40; y += width * 0.62, i++) {
        for (const k of width > 110 ? [-0.24, 0.24] : [0]) {
          if ((i + (k > 0 ? 1 : 0)) % 2) continue;
          const wx = x + k * width;
          const s = width > 110 ? 0.055 : 0.09;
          ctx.beginPath();
          ctx.arc(wx, y, width * s, Math.PI, 0);
          ctx.rect(wx - width * s, y, width * s * 2, width * s * 2.4);
          ctx.fill();
        }
      }
    };
    // 奥の塔ほど、空の色に溶けて明るい
    tower(250, 76, 470, 190, 1);
    tower(780, 82, 430, 200, 1);
    tower(392, 104, 330, 210, 0.75);
    tower(642, 100, 372, 200, 0.75);
    tower(120, 110, 640, 0, 0.55);
    tower(906, 116, 610, 0, 0.55);
    tower(512, 168, 292, 262, 0.35);
    tower(300, 150, 660, 0, 0.2);
    tower(726, 150, 640, 0, 0.2);

    // 下は霞に沈める
    const haze = ctx.createLinearGradient(0, h * 0.55, 0, h);
    haze.addColorStop(0, "rgba(246,140,110,0)");
    haze.addColorStop(1, "rgba(246,140,110,0.95)");
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);
  });
}

// ------------------------------------------------------------------ 闘技場

/** 観客で埋まった闘技場。中央が遠く、両端が手前へ回り込む */
export function arenaTexture() {
  const rnd = dice(77);
  return picture(2048, 900, (ctx, w, h) => {
    const near = (u) => 1 + 0.75 * u * u; // 端ほど近い
    const px = (u) => w / 2 + (w / 2) * u * (0.74 + 0.26 * u * u);
    const horizon = 560; // 客席と柱廊の境目（中央）
    const yOf = (u, up) => horizon + 70 * (1 - near(u)) * 0.4 - up * near(u);
    const tone = (u, light, dark) => mix(light, dark, Math.abs(u) * 1.15);

    const band = (from, to, light, dark) => {
      const n = 48;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 2 - 1;
        const b = ((i + 1) / n) * 2 - 1;
        ctx.fillStyle = tone((a + b) / 2, light, dark);
        ctx.beginPath();
        ctx.moveTo(px(a) - 1, yOf(a, from));
        ctx.lineTo(px(b) + 1, yOf(b, from));
        ctx.lineTo(px(b) + 1, yOf(b, to));
        ctx.lineTo(px(a) - 1, yOf(a, to));
        ctx.fill();
      }
    };

    // --- 柱廊
    const wall = 230;
    band(0, wall, "#e79a6c", "#8a4a72");
    const bays = 22;
    for (let i = 0; i < bays; i++) {
      const u0 = ((i + 0.17) / bays) * 2 - 1;
      const u1 = ((i + 0.83) / bays) * 2 - 1;
      const u = (u0 + u1) / 2;
      const x0 = px(u0);
      const x1 = px(u1);
      const foot = yOf(u, 0);
      const spring = yOf(u, 128);
      const r = (x1 - x0) / 2;
      const inside = ctx.createLinearGradient(0, spring - r, 0, foot);
      inside.addColorStop(0, "#3b1a4c");
      inside.addColorStop(1, "#7a3458");
      // 日なた側のふちを残して、少しずらして暗がりを塗る
      ctx.fillStyle = tone(u, "#ffd091", "#b8688a");
      ctx.beginPath();
      ctx.arc((x0 + x1) / 2, spring, r + 7 * near(u), Math.PI, 0);
      ctx.lineTo(x1 + 7 * near(u), foot);
      ctx.lineTo(x0 - 7 * near(u), foot);
      ctx.fill();
      ctx.fillStyle = inside;
      ctx.beginPath();
      ctx.arc((x0 + x1) / 2, spring, r, Math.PI, 0);
      ctx.lineTo(x1, foot);
      ctx.lineTo(x0, foot);
      ctx.fill();
    }
    band(wall - 6, wall + 24, "#ffd9a0", "#a85f86");
    band(wall + 24, wall + 32, "#b7605f", "#5d2c5c");

    // --- 垂れ幕。左が味方の青、右が敵の赤
    for (let i = 1; i < bays; i++) {
      if (i % 2 === 0) continue;
      const u = (i / bays) * 2 - 1;
      const s = near(u);
      const x = px(u);
      const y = yOf(u, wall - 14);
      const half = 25 * s;
      const long = 122 * s;
      const cloth = (color, k) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x - half * k, y);
        ctx.lineTo(x + half * k, y);
        ctx.lineTo(x + half * k, y + long);
        ctx.lineTo(x, y + long + 24 * s * k);
        ctx.lineTo(x - half * k, y + long);
        ctx.fill();
      };
      cloth("#ffcf6a", 1.14);
      cloth(u < 0 ? "#3f7ac8" : "#c93a44", 1);
      ctx.fillStyle = "#ffe2a0";
      ctx.save();
      ctx.translate(x, y + long * 0.52);
      ctx.scale(s, s);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-9, -9, 18, 18);
      ctx.restore();
    }

    // --- 客席と観客
    const tiers = 6;
    const deep = 38;
    for (let t = 0; t < tiers; t++) {
      const top = -t * deep;
      band(top, top - deep, mix("#c4685e", "#96465c", t / tiers), mix("#6d3464", "#4c2352", t / tiers));
      band(top - deep, top - deep - 5, "#e79a6c", "#7c3f6c");
      const n = 118 - t * 6;
      for (let i = 0; i < n; i++) {
        const u = ((i + rnd() * 0.7) / n) * 2 - 1;
        if (rnd() < 0.08) continue;
        const s = near(u);
        const x = px(u);
        const y = yOf(u, top - deep + 4);
        const coat = ["#f0a05a", "#d8586a", "#8a63b8", "#5a86c4", "#e8c06a", "#b45a86"][Math.floor(rnd() * 6)];
        ctx.fillStyle = tone(u, mix(coat, "#ffc890", 0.25), mix(coat, "#4c2352", 0.5));
        ctx.beginPath();
        ctx.ellipse(x, y - 7 * s, 7.5 * s, 11 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = tone(u, "#ffd8b4", "#a86a80");
        ctx.beginPath();
        ctx.arc(x, y - 21 * s, 6 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // 腰壁
    band(-tiers * deep - 4, -tiers * deep - 200, "#a4555c", "#4a2452");
    band(-tiers * deep, -tiers * deep - 12, "#ffcf92", "#9a5680");
  });
}

// ------------------------------------------------------------------ 光の輪

const GLYPHS = [
  // ポーン・ルーク・キング（40×56 の枠）
  "M20 6a8 8 0 0 1 5 14.2h3v4h-4c0 8 3 13 7 18H9c4-5 7-10 7-18h-4v-4h3A8 8 0 0 1 20 6zM6 45h28v6H6z",
  "M8 7h6v5h3V7h6v5h3V7h6v12l-4 4c0 8 1 13 4 19H8c3-6 4-11 4-19l-4-4zM5 45h30v6H5z",
  "M18 2h4v4h4v4h-4v4c7 0 12 3 12 9 0 7-5 11-6 19H12c-1-8-6-12-6-19 0-6 5-9 12-9v-4h-4V6h4zM6 45h28v6H6z",
];

/** 駒の紋章を並べた魔法陣。集合絵の後ろで、ゆっくり回す */
export function circleTexture() {
  return picture(1024, 1024, (ctx, w) => {
    const c = w / 2;
    ctx.translate(c, c);
    ctx.strokeStyle = ctx.fillStyle = "#ffdf9a";
    ctx.shadowColor = "#ffb84a";
    ctx.shadowBlur = 16;
    const circle = (r, width) => {
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    };
    circle(486, 9);
    circle(464, 3);
    circle(352, 5);
    circle(228, 3);
    // 八芒星（四角を2枚重ねる）
    ctx.lineWidth = 4;
    for (const turn of [0, Math.PI / 4]) {
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const a = turn + (i * Math.PI) / 2;
        ctx.lineTo(Math.cos(a) * 350, Math.sin(a) * 350);
      }
      ctx.stroke();
    }
    // 目盛りと紋章
    for (let i = 0; i < 48; i++) {
      ctx.save();
      ctx.rotate((i / 48) * Math.PI * 2);
      ctx.fillRect(-1.5, -464, 3, i % 4 ? 12 : 24);
      ctx.restore();
    }
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.rotate((i / 12) * Math.PI * 2);
      ctx.translate(0, -404);
      ctx.scale(1.25, 1.25);
      ctx.translate(-20, -28);
      ctx.fill(new Path2D(GLYPHS[i % 3]));
      ctx.restore();
    }
  });
}

/** 集合絵の後ろからあふれる夕日。遠景を明るく溶かして、手前の人物を浮き立たせる */
export function glowTexture() {
  return picture(256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(255,206,120,1)");
    g.addColorStop(0.3, "rgba(255,150,84,0.62)");
    g.addColorStop(0.65, "rgba(240,90,90,0.2)");
    g.addColorStop(1, "rgba(220,60,100,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });
}

/** 光の粒 */
export function moteTexture() {
  return picture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,250,220,1)");
    g.addColorStop(0.25, "rgba(255,214,120,0.9)");
    g.addColorStop(1, "rgba(255,150,50,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
}

/** 足元のやわらかい影 */
export function shadeTexture() {
  return picture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 6, 32, 32, 32);
    g.addColorStop(0, "rgba(34,10,46,0.62)");
    g.addColorStop(1, "rgba(34,10,46,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
}

// ------------------------------------------------------------------ 形のある背景

/** 影の境目を少しだけぼかした段階。大きく映る形では、くっきり分けると境目がぎざぎざに見える */
let softRamp = null;
function rampFor() {
  if (softRamp) return softRamp;
  const steps = Uint8Array.from({ length: 64 }, (_, i) => 96 + 159 * THREE.MathUtils.smoothstep(i, 30, 34));
  softRamp = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
  softRamp.minFilter = softRamp.magFilter = THREE.LinearFilter;
  softRamp.needsUpdate = true;
  return softRamp;
}

/** 動かない形を1つにまとめる。キャラクターと同じ塗りと輪郭線で描く */
function solid(make) {
  const s = new Sculpt({ base: { parent: null, at: [0, 0, 0] } }, (c) => new THREE.Color(c));
  make((geo, color, at, opts) => s.add(geo, "base", color, at, opts));
  const { geometry, outline } = s.build();
  const material = toonMaterial();
  material.gradientMap = rampFor();
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geometry, material), new THREE.Mesh(outline, outlineMaterial()));
  return g;
}

/** 台座からくびれた胴まで。高さ1に対する半径で書く */
const STEM = [
  [0, 0], [0.3, 0], [0.31, 0.05], [0.29, 0.1], [0.24, 0.12], [0.25, 0.16], [0.21, 0.2],
  [0.14, 0.29], [0.105, 0.42], [0.095, 0.56], [0.11, 0.63],
];
const trimRing = (add, r, y, color, t = 0.02) => add(ring(r, t, 40), color, [0, y, 0], { rot: [Math.PI / 2, 0, 0] });

/** 巨大なキングの駒。高さ1 */
export const kingStatue = (stone, trim) =>
  solid((add) => {
    add(lathe([...STEM, [0.19, 0.66], [0.19, 0.69], [0.12, 0.705], [0.15, 0.79], [0.185, 0.87], [0.16, 0.885], [0, 0.92]], 40), stone);
    for (const [r, y] of [[0.285, 0.105], [0.19, 0.675], [0.178, 0.872]]) trimRing(add, r, y, trim, 0.014);
    add(rbox(0.045, 0.15, 0.045, 0.012), trim, [0, 0.985, 0]);
    add(rbox(0.125, 0.045, 0.045, 0.012), trim, [0, 1.0, 0]);
  });

/** 巨大なクイーンの駒。高さ1 */
export const queenStatue = (stone, trim) =>
  solid((add) => {
    add(lathe([...STEM, [0.18, 0.655], [0.18, 0.685], [0.115, 0.7], [0.13, 0.78], [0.2, 0.9], [0.15, 0.885], [0, 0.9]], 40), stone);
    for (const [r, y] of [[0.285, 0.105], [0.18, 0.67]]) trimRing(add, r, y, trim, 0.014);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      add(ball(0.03), trim, [Math.cos(a) * 0.19, 0.915, Math.sin(a) * 0.19]);
    }
    add(ball(0.05), trim, [0, 0.95, 0]);
  });

/** 巨大なルークの駒。高さ1 */
export const rookStatue = (stone, trim) =>
  solid((add) => {
    add(lathe([[0, 0], [0.32, 0], [0.33, 0.06], [0.3, 0.13], [0.24, 0.16], [0.19, 0.3], [0.17, 0.56], [0.2, 0.66], [0.27, 0.69], [0.27, 0.82], [0.2, 0.82], [0.2, 0.76], [0, 0.76]], 40), stone);
    for (const [r, y] of [[0.3, 0.135], [0.262, 0.7]]) trimRing(add, r, y, trim, 0.015);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      add(rbox(0.13, 0.15, 0.075, 0.015), stone, [Math.sin(a) * 0.236, 0.88, Math.cos(a) * 0.236], { rot: [0, a, 0] });
    }
  });

/** 巨大なビショップの駒。高さ1 */
export const bishopStatue = (stone, trim) =>
  solid((add) => {
    add(lathe([...STEM, [0.17, 0.655], [0.17, 0.685], [0.1, 0.7], [0.14, 0.755], [0.145, 0.8], [0.11, 0.88], [0.045, 0.94], [0, 0.945]], 40), stone);
    for (const [r, y] of [[0.285, 0.105], [0.17, 0.67]]) trimRing(add, r, y, trim, 0.014);
    add(ball(0.04), trim, [0, 0.965, 0]);
    add(rbox(0.03, 0.13, 0.05, 0.01), trim, [0.045, 0.845, 0.108], { rot: [-0.42, 0, -0.5] });
  });

/**
 * みんなが並ぶ階段。1段ごとに幅が狭くなる。
 * @param {number[]} halves 下の段からの半分の幅
 */
export const stairs = (halves, { rise, tread, front }) =>
  solid((add) => {
    halves.forEach((half, i) => {
      if (!i) return; // いちばん下は床
      const depth = tread * (halves.length - i) + 1.2;
      const z = front - i * tread - depth / 2;
      const top = i * rise;
      add(rbox(half * 2, rise, depth, 0.03), i % 2 ? 0x8d5a78 : 0xa86c80, [0, top - rise / 2, z]);
      // 段の縁の金と、正面の市松
      add(rbox(half * 2 + 0.05, 0.05, 0.06, 0.02), 0xf0b858, [0, top - 0.02, z + depth / 2]);
      const n = Math.round(half * 2 / 0.42);
      const w = (half * 2 - 0.1) / n;
      for (let k = 0; k < n; k++) {
        if ((k + i) % 2) continue;
        add(rbox(w, rise - 0.16, 0.02, 0.004), 0xd29c94, [(k + 0.5 - n / 2) * w, top - rise / 2 - 0.01, z + depth / 2 + 0.004], { line: false });
      }
    });
  });

/** 手前に広がる市松の床 */
export function floorMesh(width, depth) {
  const map = picture(128, 128, (ctx) => {
    ctx.fillStyle = "#f2d6ae";
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "#6d3a62";
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillRect(64, 64, 64, 64);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    for (const [x, y] of [[0, 0], [64, 0], [0, 64], [64, 64]]) ctx.fillRect(x, y, 64, 3);
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(width / 1.8, depth / 1.8);
  map.offset.x = (1 - ((width / 1.8) % 1)) / 2;
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map, toneMapped: false }),
  );
  return mesh;
}
