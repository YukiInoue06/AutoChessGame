/**
 * 顔。目・眉・口を、頭の丸みに沿った薄い形で描く。
 *
 * 画像を貼らずに形で作るので、大きく映してもぼけず、体と同じ1つのメッシュに収まる。
 * 表情は骨で切り替える。表情ごとの目と口を別々の骨に付けておき、使わないものは
 * 頭の中心へ縮めて隠す（切り替えは motion.js）。
 *
 *   eyes … 開いた目      calm  … ふだんの口    joy   … 笑った目と口
 *   shut … まばたき      shout … 叫ぶ口        pain  … 痛がる目と口
 *   browL, browR … 眉                          dizzy … 目を回した顔
 *
 * 目・眉・口の座標は頭の中心が原点。x は正面から見て右（キャラクターの左手側）、y は上。
 */

import * as THREE from "three";

/** 表情で出し分ける骨 */
export const FACE_PARTS = ["eyes", "shut", "calm", "shout", "joy", "pain", "dizzy"];

/** 顔の骨。center は頭の中心、brow は眉の付け根（頭の中心から） */
export function faceBones(center, brow = [0.074, 0.06, 0.155]) {
  const rig = {};
  for (const name of FACE_PARTS) rig[name] = { parent: "head", at: [...center] };
  for (const [n, k] of [["L", 1], ["R", -1]]) {
    rig[`brow${n}`] = { parent: "head", at: [center[0] + k * brow[0], center[1] + brow[1], center[2] + brow[2]] };
  }
  return rig;
}

/** 頭の中心を、別の骨の付け根から見た位置 */
const centerFrom = (s, bone) => s.rig.eyes.at.map((v, i) => v - s.rig[bone].at[i]);

const LINE = 0x2b1a2e;
const LIP = 0x7d2f38;
const INSIDE = 0x6b1c2a;
const TONGUE = 0xf0808a;
const TEETH = 0xfffaf2;

/** 味方と敵で色を変える部品の色 */
const byTeam = (mine, foe) => ({ mine, foe });

const lerp = (a, b, t) => a + (b - a) * t;
const mixHex = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

// ---------------------------------------------------------------- 面

/** あごを少し細くした頭の丸み。面の高さ z(x, y) と、体に使う形の両方をここから作る */
export function skull(rx, ry, rz, { chin = 0.14 } = {}) {
  const narrow = (y) => 1 - chin * Math.max(0, -y / ry) ** 2;
  return {
    z(x, y) {
      const u = x / (rx * narrow(y));
      return rz * Math.sqrt(Math.max(0.02, 1 - u * u - (y / ry) ** 2));
    },
    normal: (x, y, z) => new THREE.Vector3(x / rx ** 2, y / ry ** 2, z / rz ** 2).normalize(),
    /** 単位球の上の向きにあたる、表面の点 */
    point: ([x, y, z]) => [x * rx * narrow(y * ry), y * ry, z * rz],
    geometry(seg = 24) {
      const geo = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)).scale(rx, ry, rz);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * narrow(p.getY(i)));
      return geo;
    },
  };
}

/** 平らな面。兜のすき間の奥や、石の顔に使う */
export const flatFace = (z) => ({ z: () => z, normal: () => new THREE.Vector3(0, 0, 1) });

// ---------------------------------------------------------------- 形

/** 面に沿わせる。layer が大きいほど手前に重なる */
function drape(points, index, on, layer) {
  const pos = [];
  const nor = [];
  for (const [x, y] of points) {
    const z = on.z(x, y);
    const n = on.normal(x, y, z);
    const lift = 0.0035 + layer * 0.0013;
    pos.push(x + n.x * lift, y + n.y * lift, z + n.z * lift);
    nor.push(n.x, n.y, n.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(index);
  return geo;
}

/** 塗りつぶした形。reach(角度) が中心からの距離を返す */
function blob(on, [cx, cy], reach, layer, { seg = 16, rings = 2 } = {}) {
  const points = [[cx, cy]];
  const index = [];
  for (let r = 1; r <= rings; r++) {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const d = (reach(a) * r) / rings;
      points.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d]);
      const here = 1 + (r - 1) * seg + i;
      const next = 1 + (r - 1) * seg + ((i + 1) % seg);
      if (r === 1) index.push(0, here, next);
      else index.push(here - seg, here, next, here - seg, next, next - seg);
    }
  }
  return drape(points, index, on, layer);
}

const oval = (w, h) => (a) => 1 / Math.hypot(Math.cos(a) / w, Math.sin(a) / h);

/** 線。通る点と、両端・真ん中の太さ。点の間はなめらかに結ぶ */
function stroke(on, points, [w0, w1, w2], layer, steps = 8) {
  const curve = new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const verts = [];
  const index = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPoint(t);
    const d = curve.getTangent(t);
    const w = (t < 0.5 ? lerp(w0, w1, t * 2) : lerp(w1, w2, t * 2 - 1)) / 2;
    verts.push([p.x - d.y * w, p.y + d.x * w], [p.x + d.y * w, p.y - d.x * w]);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  return drape(verts, index, on, layer);
}

/** 表情の部品は、影で濁らないように塗ったままの色で出し、輪郭線は付けない */
const INK = { glow: 1, line: false };

/** 閉じた兜の、のぞき穴。面に沿った角の丸い暗い帯。目はこの上（layer 0 より手前）に描く */
export function drawSlit(s, on, { y = -0.005, w = 0.12, h = 0.034, color = 0x120e1a } = {}) {
  const reach = (a) => 1 / (Math.abs(Math.cos(a) / w) ** 4 + Math.abs(Math.sin(a) / h) ** 4) ** 0.25;
  s.add(blob(on, [0, y], reach, -1, { seg: 44, rings: 3 }), "head", color, centerFrom(s, "head"), INK);
}

// ---------------------------------------------------------------- 目

/**
 * @param {import("./sculpt.js").Sculpt} s
 * @param {{x?:number, y?:number, w?:number, h?:number, slant?:number, lid?:number,
 *          lash?:number, iris?:number, lamp?:object|null, white?:number}} o
 *   slant … 目じりの上がり具合（負なら、たれ目） / lid … まぶたの下がり具合（0〜0.5）
 *   lamp  … 兜や石の顔の、光るだけの目の色
 */
export function drawEyes(s, on, o) {
  const { x = 0.073, y = -0.008, w = 0.037, h = 0.05, slant = 0, lid = 0.06, lash = 1 } = o;
  const { iris = 0x7a4b2a, lamp = null, white = 0xffffff, only = 0 } = o;

  for (const k of [1, -1]) {
    if (only && only !== k) continue;
    const at = [k * x, y];
    // まぶたの線（目じり側が slant で上下する）で、だ円の上を切り落とした形
    const top = h * (1 - lid * 2);
    const open = (a) => {
      const full = oval(w, h)(a);
      const rise = Math.sin(a) - Math.cos(a) * k * slant;
      return rise > 1e-3 ? Math.min(full, top / rise) : full;
    };
    const edge = (a, grow = 0) => [at[0] + Math.cos(a) * (open(a) + grow), at[1] + Math.sin(a) * (open(a) + grow)];
    const line = lamp ?? LINE;

    if (lamp) {
      s.add(blob(on, at, open, 0, { rings: 1 }), "eyes", lamp, undefined, INK);
    } else {
      s.add(blob(on, at, open, 0), "eyes", byTeam(white, 0xf2cdbf), undefined, INK);
      // 瞳は上が濃く、下へ向かって明るい
      const ix = at[0] - k * w * 0.06;
      const [iw, ih] = [w * 0.78, h * 0.86];
      const inside = (cx, cy, reach) => (a) => {
        // 白目の外へはみ出さないように切る
        let d = reach(a);
        for (let i = 0; i < 12; i++) {
          const px = cx + Math.cos(a) * d - at[0];
          const py = cy + Math.sin(a) * d - at[1];
          if (Math.hypot(px, py) <= open(Math.atan2(py, px)) * 0.985) break;
          d *= 0.94;
        }
        return d;
      };
      const iy = at[1] - h * 0.04;
      s.add(
        blob(on, [ix, iy], inside(ix, iy, oval(iw, ih)), 1),
        "eyes",
        byTeam(mixHex(iris, 0x1a1030, 0.62), 0x8c0f14),
        undefined,
        { ...INK, fade: { to: byTeam(mixHex(iris, 0xffffff, 0.22), 0xff6a3c), weight: (px, py) => (iy + ih * 0.45 - py) / (ih * 1.25) } },
      );
      const py = iy + h * 0.02;
      s.add(blob(on, [ix, py], inside(ix, py, oval(iw * 0.42, ih * 0.44)), 2, { seg: 12, rings: 1 }), "eyes", byTeam(0x140c1e, 0x3a0408), undefined, INK);
      // 光は左右の目で同じ側に入れる
      s.add(blob(on, [ix + w * 0.3, at[1] + Math.min(h * 0.36, top * 0.62)], oval(w * 0.27, h * 0.23), 3, { seg: 9, rings: 1 }), "eyes", 0xffffff, undefined, INK);
      s.add(blob(on, [ix - w * 0.3, at[1] - h * 0.42], oval(w * 0.14, h * 0.12), 3, { seg: 7, rings: 1 }), "eyes", 0xffffff, undefined, INK);

      // 上まつげ。目頭から目じりへ太くなり、先を跳ねさせる
      const arc = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        const a = lerp(Math.PI * 0.94, Math.PI * 0.08, t);
        arc.push(edge(k > 0 ? a : Math.PI - a, 0.002));
      }
      const [ex, ey] = arc[arc.length - 1];
      if (lash) arc.push([ex + k * 0.011 * lash, ey + 0.004 + (slant > 0 ? 0.008 : -0.002) * lash]);
      s.add(stroke(on, arc, [0.005, 0.0125, 0.006], 4, 12), "eyes", LINE, undefined, INK);
      // 下まつげは短く、細く
      const low = [-0.42, -0.24, -0.1].map((t) => edge(k > 0 ? Math.PI * t : Math.PI - Math.PI * t, 0.001));
      s.add(stroke(on, low, [0.0015, 0.0045, 0.003], 4, 5), "eyes", LINE, undefined, INK);
    }

    // 閉じた目・笑った目・痛がる目・目を回した顔
    const cx = at[0];
    const cy = at[1] - h * 0.18;
    const ww = w * 1.02;
    const thick = lamp ? 0.013 : 0.0105;
    const bow = (dy, tilt = 0) => [[cx - ww, cy - dy * 0.5 - tilt * k], [cx, cy + dy * 0.5], [cx + ww, cy - dy * 0.5 + tilt * k]];
    s.add(stroke(on, bow(-h * 0.36, slant * 0.02), [thick * 0.5, thick, thick * 0.6], 1), "shut", line, undefined, INK);
    s.add(stroke(on, bow(h * 0.72), [thick * 0.5, thick * 1.1, thick * 0.6], 1), "joy", line, undefined, INK);
    s.add(stroke(on, [[cx + k * ww, cy + h * 0.5], [cx - k * ww * 0.15, cy + h * 0.13], [cx - k * ww * 0.75, cy], [cx - k * ww * 0.15, cy - h * 0.13], [cx + k * ww, cy - h * 0.5]], [thick * 0.5, thick, thick * 0.5], 1, 12), "pain", line, undefined, INK);
    const swirl = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 3.6;
      const r = lerp(0.1, 1, i / 16);
      swirl.push([cx + Math.cos(a) * ww * r, cy + h * 0.12 + Math.sin(a) * ww * r]);
    }
    s.add(stroke(on, swirl, [thick * 0.5, thick * 0.7, thick * 0.6], 1, 26), "dizzy", line, undefined, INK);
  }
}

// ---------------------------------------------------------------- 眉

/**
 * tilt … 眉頭の下がり具合（正で勇ましく、負で困り顔） / arch … 山の高さ
 */
export function drawBrows(s, on, color, { x = 0.074, y = 0.06, len = 0.034, tilt = 0.1, arch = 0.006, thick = 0.013 } = {}) {
  for (const [n, k] of [["L", 1], ["R", -1]]) {
    const slope = tilt * len;
    const geo = stroke(
      on,
      [[k * (x - len), y - slope], [k * (x + len * 0.1), y + arch + slope * 0.3], [k * (x + len), y + slope - 0.003]],
      [thick, thick * 0.95, thick * 0.35],
      3,
      6,
    );
    s.add(geo, `brow${n}`, color, centerFrom(s, `brow${n}`), INK);
  }
}

// ---------------------------------------------------------------- 口

/** 開いた口。上がまっすぐで下が丸い形。舌と歯が見える */
function openMouth(s, on, bone, y, w, h, { fangs = false, teeth = true } = {}) {
  const lipTop = h * 0.32;
  const jaw = (a) => (Math.sin(a) > 0 ? Math.min(oval(w, h)(a), lipTop / Math.sin(a)) : oval(w, h * 1.1)(a));
  const grow = (d) => (a) => jaw(a) + d;
  s.add(blob(on, [0, y], grow(0.005), 0), bone, LINE, undefined, INK);
  s.add(blob(on, [0, y], jaw, 1), bone, INSIDE, undefined, INK);
  const ty = y - h * 0.62;
  s.add(blob(on, [0, ty], (a) => Math.min(oval(w * 0.6, h * 0.42)(a), h * 0.42), 2, { seg: 12, rings: 1 }), bone, TONGUE, undefined, INK);
  if (teeth) {
    const ry = y + lipTop - h * 0.13;
    s.add(stroke(on, [[-w * 0.78, ry], [0, ry], [w * 0.78, ry]], [h * 0.18, h * 0.26, h * 0.18], 2, 4), bone, TEETH, undefined, INK);
  }
  if (fangs) drawFangs(s, on, bone, w * 0.55, y + lipTop, 3);
}

function drawFangs(s, on, bone, x, y, layer) {
  for (const k of [1, -1]) {
    s.add(stroke(on, [[k * x, y + 0.001], [k * x, y - 0.011], [k * x, y - 0.022]], [0.014, 0.009, 0.001], layer, 3), bone, TEETH, undefined, INK);
  }
}

/**
 * @param {"smile"|"flat"|"frown"|"smirk"|"cat"|"grin"|"open"} shape ふだんの口
 */
export function drawMouths(s, on, { shape = "smile", y = -0.077, w = 0.024, color = LIP, fangs = false } = {}) {
  const t = 0.0075;
  const curve = (points, thick = [t * 0.5, t, t * 0.5]) =>
    s.add(stroke(on, points.map(([px, py]) => [px * w, y + py]), thick, 1, 10), "calm", color, undefined, INK);
  if (shape === "smile") curve([[-1, 0.006], [0, -0.005], [1, 0.006]]);
  if (shape === "flat") curve([[-0.75, 0], [0, 0.001], [0.75, 0]]);
  if (shape === "frown") curve([[-0.9, -0.006], [0, 0.004], [0.9, -0.006]]);
  if (shape === "smirk") curve([[-0.8, -0.003], [0.1, -0.004], [1.2, 0.011]]);
  if (shape === "cat") curve([[-1.1, 0.005], [-0.55, -0.006], [0, 0.004], [0.55, -0.006], [1.1, 0.005]]);
  if (shape === "open") openMouth(s, on, "calm", y + 0.004, w * 0.95, 0.024, { teeth: false, fangs });
  if (shape === "grin") {
    // 歯を見せて、にやりと笑う
    const moon = (a) => (Math.sin(a) > 0 ? Math.min(oval(w * 1.7, 0.02)(a), 0.005 / Math.sin(a)) : oval(w * 1.7, 0.02)(a));
    s.add(blob(on, [0, y + 0.004], (a) => moon(a) + 0.0045, 0), "calm", LINE, undefined, INK);
    s.add(blob(on, [0, y + 0.004], moon, 1), "calm", TEETH, undefined, INK);
  }
  if (fangs && shape !== "open") drawFangs(s, on, "calm", w * 0.85, y + 0.002, 3);

  openMouth(s, on, "shout", y + 0.004, w * 1.35, 0.036, { fangs });
  openMouth(s, on, "joy", y + 0.006, w * 1.45, 0.03, { fangs });
  // 食いしばる口と、ぽかんと開いた口
  s.add(stroke(on, [[-1.2, -0.004], [-0.6, 0.006], [0, -0.005], [0.6, 0.006], [1.2, -0.004]].map(([px, py]) => [px * w, y + py]), [t * 0.6, t * 1.1, t * 0.6], 1, 12), "pain", color, undefined, INK);
  s.add(blob(on, [0, y], oval(w * 0.62, 0.02), 0, { seg: 12, rings: 1 }), "dizzy", INSIDE, undefined, INK);
}

// ---------------------------------------------------------------- 肌

/** ほお。中心から肌の色へ溶けこませる */
export function drawCheeks(s, on, skin, { x = 0.118, y = -0.056, w = 0.03, h = 0.02, strength = 0.4 } = {}) {
  for (const k of [1, -1]) {
    s.add(blob(on, [k * x, y], oval(w, h), -1.5, { seg: 14, rings: 2 }), "head", mixHex(skin, 0xff4f5f, strength), centerFrom(s, "head"), {
      line: false,
      fade: { to: skin, weight: (px, py) => Math.hypot((px - k * x) / w, (py - y) / h) },
    });
  }
}

/** 小さな鼻。影の色をひとつ置くだけ */
export function drawNose(s, on, skin, y = -0.034) {
  s.add(blob(on, [0, y], oval(0.0075, 0.0048), 0, { seg: 9, rings: 1 }), "head", mixHex(skin, 0xa8432f, 0.42), centerFrom(s, "head"), INK);
}
