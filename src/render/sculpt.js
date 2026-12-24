/**
 * キャラクターの形を組み立てる道具。
 *
 * 部品（球・角丸の箱・筒・板…）を色つきで骨に貼り付けていき、最後に1つの
 * ジオメトリへまとめる。1体が何十個の部品でできていても、描画は
 * 「本体・輪郭線・影」の3回で済むので、スマホでも数を並べられる。
 */

import * as THREE from "three";

const V3 = (p) => new THREE.Vector3(p[0], p[1], p[2]);

/** 曲面の細かさの倍率 */
let fineness = 1;

/** make の中で作る形を、k 倍の細かさにする。映る大きさに合わせて選ぶ */
export function withFineness(k, make) {
  const before = fineness;
  fineness = k;
  try {
    return make();
  } finally {
    fineness = before;
  }
}

/** 分割数。6以下は、羽根や水晶のようにわざと角を立てた形なので変えない */
const segs = (n) => (n <= 6 ? n : Math.round(n * fineness));

// ---------------------------------------------------------------- 形

/** つぶせる球 */
export function ball(rx, ry = rx, rz = rx, seg = null) {
  const r = Math.max(rx, ry, rz);
  const n = segs(seg ?? (r > 0.13 ? 18 : r > 0.05 ? 12 : r > 0.022 ? 9 : 7));
  return new THREE.SphereGeometry(1, n, Math.max(5, Math.round(n * 0.7))).scale(rx, ry, rz);
}

/** 角の丸い箱 */
export function rbox(w, h, d, r = Math.min(w, h, d) * 0.3) {
  const geo = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3);
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const s = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    n.set(...s.map((v) => v - Math.sign(v) / 6)).normalize();
    pos.setXYZ(
      i,
      Math.sign(s[0]) * (w / 2 - r) + n.x * r,
      Math.sign(s[1]) * (h / 2 - r) + n.y * r,
      Math.sign(s[2]) * (d / 2 - r) + n.z * r,
    );
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  return geo;
}

/** 点をなめらかに結ぶ、太さの変わる筒。角・尻尾・髪の束・腕などに使う */
export function tube(points, radii, { seg = 7, steps = Math.max(3, (points.length - 1) * 2), flat = 1 } = {}) {
  seg = Math.round(seg * fineness);
  steps = Math.round(steps * fineness);
  const curve = new THREE.CatmullRomCurve3(points.map(V3));
  const frames = curve.computeFrenetFrames(steps, false);
  const pos = [];
  const index = [];
  const at = new THREE.Vector3();
  const off = new THREE.Vector3();
  // 太さも曲線でつなぐ。直線でつなぐと、太さの変わり目に折れ目が出る
  const radiusAt = (t) => {
    const x = t * (radii.length - 1);
    const i = Math.min(radii.length - 2, Math.floor(x));
    return Math.max(0.002, spline(radii[i - 1] ?? radii[i], radii[i], radii[i + 1], radii[i + 2] ?? radii[i + 1], x - i));
  };
  // 両端は半球ぶん丸める
  const rings = [];
  for (let i = 0; i <= steps; i++) rings.push([i, 1, 0]);
  const caps = fineness > 1 ? [[0.92, 0.38], [0.7, 0.7], [0.38, 0.92]] : [[0.7, 0.7]];
  for (const [k, push] of caps) {
    rings.unshift([0, k, -push]);
    rings.push([steps, k, push]);
  }
  for (const [i, k, push] of rings) {
    curve.getPoint(i / steps, at);
    const r = radiusAt(i / steps);
    at.addScaledVector(frames.tangents[i], push * r);
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      off
        .copy(frames.normals[i])
        .multiplyScalar(Math.cos(a) * r * k)
        .addScaledVector(frames.binormals[i], Math.sin(a) * r * k * flat);
      pos.push(at.x + off.x, at.y + off.y, at.z + off.z);
    }
  }
  const n = rings.length;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j;
      const b = i * seg + ((j + 1) % seg);
      index.push(a, b, a + seg, b, b + seg, a + seg);
    }
  }
  for (const [ring, i, dir] of [[0, 0, -1], [n - 1, steps, 1]]) {
    curve.getPoint(i / steps, at).addScaledVector(frames.tangents[i], dir * radiusAt(i / steps));
    const c = pos.length / 3;
    pos.push(at.x, at.y, at.z);
    for (let j = 0; j < seg; j++) {
      const a = ring * seg + j;
      const b = ring * seg + ((j + 1) % seg);
      if (dir < 0) index.push(c, b, a);
      else index.push(c, a, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** 4つの値の、真ん中2つの間をなめらかにつなぐ（Catmull-Rom） */
function spline(p0, p1, p2, p3, t) {
  const m1 = (p2 - p0) / 2;
  const m2 = (p3 - p1) / 2;
  return ((2 * (p1 - p2) + m1 + m2) * t + 3 * (p2 - p1) - 2 * m1 - m2) * t * t + m1 * t + p1;
}

/**
 * 毛束。頭の丸みに沿う平たい筋で、根元からふくらみ、毛先でとがる。
 * tube と違い、平たい面がいつも out（頭の中心）の反対を向くので、並べるとそろって重なる。
 * @param {number[][]} points 根元から毛先まで
 * @param {number} width いちばん広いところの、幅の半分
 * @param {{thick?:number, root?:number, belly?:number, out?:number[], up?:number[]|null, seg?:number, steps?:number}} o
 *   thick … 幅に対する厚み / root … 根元の幅の割合 / belly … いちばん広いところの位置（0〜1）
 *   up … 平たい面の向きを固定するとき（羽根飾りなど）
 */
export function lock(points, width, { thick = 0.42, root = 0.5, belly = 0.4, out = [0, 0.16, -0.02], up = null, seg = 6, steps = 6 } = {}) {
  seg = Math.round(seg * fineness);
  steps = Math.round(steps * fineness);
  const curve = new THREE.CatmullRomCurve3(points.map(V3));
  const pos = [];
  const index = [];
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const face = new THREE.Vector3();
  const side = new THREE.Vector3();
  const widthAt = (k) => {
    if (k < belly) return root + (1 - root) * Math.sin((k / belly) * Math.PI * 0.5);
    return 1 - ((k - belly) / (1 - belly)) ** 1.9;
  };
  for (let i = 0; i < steps; i++) {
    const k = i / steps;
    curve.getPoint(k, p);
    curve.getTangent(k, t);
    if (i === 0) pos.push(...p.clone().addScaledVector(t, -width * 0.3).toArray());
    face.copy(up ? V3(up) : p.clone().sub(V3(out)));
    face.addScaledVector(t, -face.dot(t)).normalize();
    side.crossVectors(t, face);
    const w = width * widthAt(k);
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const rise = Math.sin(a) * w * thick * (Math.sin(a) < 0 ? 0.6 : 1);
      pos.push(
        p.x + side.x * Math.cos(a) * w + face.x * rise,
        p.y + side.y * Math.cos(a) * w + face.y * rise,
        p.z + side.z * Math.cos(a) * w + face.z * rise,
      );
    }
  }
  curve.getPoint(1, p);
  pos.push(p.x, p.y, p.z);
  const tip = pos.length / 3 - 1;
  for (let j = 0; j < seg; j++) {
    const next = (j + 1) % seg;
    index.push(0, 1 + j, 1 + next);
    for (let i = 0; i < steps - 1; i++) {
      const a = 1 + i * seg + j;
      const b = 1 + i * seg + next;
      index.push(a, a + seg, b, b, a + seg, b + seg);
    }
    const last = 1 + (steps - 1) * seg;
    index.push(last + j, tip, last + next);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** 点を通る輪。兜や頭巾の縁に使う */
export function loop(points, r, { seg = 6, steps = points.length } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(V3), true);
  return new THREE.TubeGeometry(curve, Math.round(steps * fineness), r, Math.round(seg * fineness), true);
}

/**
 * 角ばった輪郭 [x, y] を、同じ点を通る曲線にする。
 * 3つ目に true を付けた点は、角のまま残す。
 */
export function soft(points, { closed = true, per = 3 } = {}) {
  const n = Math.round(per * fineness);
  const at = ([x, y]) => new THREE.Vector3(x, y, 0);
  const trace = (run, loops = false) =>
    new THREE.CatmullRomCurve3(run.map(at), loops)
      .getPoints((loops ? run.length : run.length - 1) * n)
      .slice(0, -1)
      .map(({ x, y }) => [x, y]);

  if (!closed) return [...trace(points), points.at(-1).slice(0, 2)];
  const first = points.findIndex((p) => p[2]);
  if (first < 0) return trace(points, true);
  // 角から角までを1本ずつの曲線にする
  const ordered = [...points.slice(first), ...points.slice(0, first), points[first]];
  const out = [];
  let run = [ordered[0]];
  for (const p of ordered.slice(1)) {
    run.push(p);
    if (!p[2]) continue;
    out.push(...(run.length === 2 ? [run[0].slice(0, 2)] : trace(run)));
    run = [p];
  }
  return out;
}

/** 表の中央がふくらんだ板。盾に使う。輪郭は原点を囲むように書く */
export function shell(outline, { bulge = 0.03, thick = 0.02, rings = 3 } = {}) {
  let area = 0;
  outline.forEach(([x, y], i) => {
    const [nx, ny] = outline[(i + 1) % outline.length];
    area += x * ny - nx * y;
  });
  const edge = area < 0 ? [...outline].reverse() : outline;
  const n = edge.length;
  const pos = [0, 0, bulge];
  const index = [];
  const ringAt = (k, z) => edge.forEach(([x, y]) => pos.push(x * k, y * k, z));
  const join = (a, b) => {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      index.push(a + i, b + i, b + j, a + i, b + j, a + j);
    }
  };
  for (let r = 1; r <= rings; r++) {
    ringAt(r / rings, bulge * (1 - (r / rings) ** 2));
    if (r === 1) for (let i = 0; i < n; i++) index.push(0, 1 + i, 1 + ((i + 1) % n));
    else join(1 + (r - 2) * n, 1 + (r - 1) * n);
  }
  // 側面と裏。ふちの点を分けて、角を立てる
  const front = pos.length / 3;
  ringAt(1, 0);
  ringAt(1, -thick);
  join(front, front + n);
  const back = pos.length / 3;
  ringAt(1, -thick);
  pos.push(0, 0, -thick);
  for (let i = 0; i < n; i++) index.push(back + n, back + ((i + 1) % n), back + i);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 回転体。ローブ・帽子・冠など。輪郭はどちら回りに書いてもよい。
 * start から sweep（ラジアン）だけを作ることもできる。0 が正面で、左手側へ回る。
 */
export function lathe(profile, seg = 16, { start = 0, sweep = Math.PI * 2 } = {}) {
  // LatheGeometry は下から上へ書いたときに外側が表になる。逆回りなら並べ直す
  let area = 0;
  profile.forEach(([x, y], i) => {
    const [nx, ny] = profile[(i + 1) % profile.length];
    area += x * ny - nx * y;
  });
  const points = area < 0 ? [...profile].reverse() : profile;
  return new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segs(seg), start, sweep);
}

/** 円錐・円柱 */
export const cone = (r, h, seg = 8) => new THREE.ConeGeometry(r, h, segs(seg));
export const cyl = (top, bottom, h, seg = 8) => new THREE.CylinderGeometry(top, bottom, h, segs(seg));
export const ring = (r, t, seg = 18) => new THREE.TorusGeometry(r, t, Math.round(6 * fineness), segs(seg));
export const gem = (r) => new THREE.OctahedronGeometry(r);

/** 平たい形を厚みのある板にする。刃・盾・翼など（XY 平面に描く） */
export function plate(points, depth = 0.03, bevel = 0.008) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, depth - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: fineness > 1 ? 2 : 1,
  });
  return geo.translate(0, 0, -(depth / 2 - bevel));
}

/** マントのような布。fn(u, v) が [x, y, z] を返す（u, v は 0〜1） */
export function cloth(fn, nu = 6, nv = 5, thick = 0.014) {
  const geo = new THREE.BoxGeometry(1, 1, 1, Math.round(nu * fineness), Math.round(nv * fineness), 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const p = fn(pos.getX(i) + 0.5, 0.5 - pos.getY(i));
    pos.setXYZ(i, p[0], p[1], p[2] + pos.getZ(i) * thick);
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------- 組み立て

const HOLD = new THREE.Matrix4().makeRotationX(Math.PI / 2);

const cell = (v) => Math.round(v * 2e3) + 32768;
const put = (array, at, x, y, z) => {
  array[at] = x;
  array[at + 1] = y;
  array[at + 2] = z;
};

/**
 * 部品を集めて、骨つきの1つのジオメトリにする。
 *
 * 位置はすべて「貼り付ける骨の付け根」からの相対で書く。
 */
export class Sculpt {
  /**
   * @param {Record<string, {parent: string|null, at: number[]}>} rig
   * @param {(color: number|{mine:number, foe:number}) => THREE.Color} paint 色に陣営の味付けをする
   */
  constructor(rig, paint) {
    this.rig = rig;
    this.names = Object.keys(rig);
    this.paint = paint;
    this.parts = [];
  }

  /**
   * @param {THREE.BufferGeometry} geo
   * @param {string|{from:string, to:string, weight:(x:number,y:number,z:number)=>number}} bone
   *   2本の骨を渡すと、その間でしなる（弓の弦・マント・尻尾）
   * @param {number|{mine:number, foe:number}} color 後者は、味方と敵で別の色にするとき
   * @param {number[]} at
   * @param {{rot?:number[], scale?:number|number[], glow?:number, line?:boolean,
   *          fade?:{to:number|object, weight:(x:number,y:number,z:number)=>number}}} opts
   *   fade は色のぼかし。weight が 0 なら color、1 なら to の色になる（位置は部品を置く前のもの）
   */
  add(geo, bone, color, at = [0, 0, 0], { rot, scale = 1, glow = 0, line = true, fade = null } = {}, pre = null) {
    let blend = null;
    if (fade) {
      const p = geo.attributes.position;
      blend = Float32Array.from({ length: p.count }, (_, i) =>
        Math.min(1, Math.max(0, fade.weight(p.getX(i), p.getY(i), p.getZ(i)))),
      );
    }
    const m = new THREE.Matrix4().compose(
      V3(at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]))),
      Array.isArray(scale) ? V3(scale) : new THREE.Vector3(scale, scale, scale),
    );
    geo.applyMatrix4(pre ? m.premultiply(pre) : m);
    this.parts.push({ geo, bone, color, glow, line, blend, fadeTo: fade?.to });
    return this;
  }

  /**
   * 手に持つもの。まっすぐ立てて構えた姿（+Y が切っ先、+Z が正面）で描くと、
   * 握った向きに直して手の骨に付ける。
   */
  held(geo, bone, color, at, opts) {
    return this.add(geo, bone, color, at, opts, HOLD);
  }

  build() {
    let vertices = 0;
    for (const p of this.parts) vertices += p.geo.attributes.position.count;

    const position = new Float32Array(vertices * 3);
    const normal = new Float32Array(vertices * 3);
    const hull = new Float32Array(vertices * 3); // 輪郭線をふくらませる向き
    const color = new Float32Array(vertices * 4); // a は発光の強さ
    const skinIndex = new Uint8Array(vertices * 4);
    const skinWeight = new Float32Array(vertices * 4);
    const index = [];
    const lineIndex = [];
    let v = 0;

    const tint = new THREE.Color();
    for (const { geo, bone, color: raw, glow, line, blend, fadeTo } of this.parts) {
      const pos = geo.attributes.position;
      const nor = geo.attributes.normal;
      const c = this.paint(raw);
      const c2 = blend ? this.paint(fadeTo) : c;
      const from = typeof bone === "string" ? bone : bone.from;
      const a = this.names.indexOf(from);
      const b = typeof bone === "string" ? a : this.names.indexOf(bone.to);
      const origin = this.rig[from].at;

      // 同じ位置の頂点で向きをならす。角のある形でも輪郭線が切れない
      const sums = new Map();
      const own = new Array(pos.count);
      for (let i = 0; i < pos.count; i++) {
        // 0.5mm 刻みの位置を1つの整数にまとめる（±16 までなら重ならない）
        const k = cell(pos.getX(i)) * 2 ** 32 + cell(pos.getY(i)) * 2 ** 16 + cell(pos.getZ(i));
        let s = sums.get(k);
        if (!s) sums.set(k, (s = [0, 0, 0]));
        s[0] += nor.getX(i);
        s[1] += nor.getY(i);
        s[2] += nor.getZ(i);
        own[i] = s;
      }

      for (let i = 0; i < pos.count; i++) {
        const j = v + i;
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const [nx, ny, nz] = [nor.getX(i), nor.getY(i), nor.getZ(i)];
        put(position, j * 3, x + origin[0], y + origin[1], z + origin[2]);
        put(normal, j * 3, nx, ny, nz);
        const s = own[i];
        const len = Math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]);
        if (len > 1e-3) put(hull, j * 3, s[0] / len, s[1] / len, s[2] / len);
        else put(hull, j * 3, nx, ny, nz);
        tint.lerpColors(c, c2, blend ? blend[i] : 0);
        put(color, j * 4, tint.r, tint.g, tint.b);
        color[j * 4 + 3] = glow;
        const w = a === b ? 0 : Math.min(1, Math.max(0, bone.weight(x, y, z)));
        put(skinIndex, j * 4, a, b, 0);
        put(skinWeight, j * 4, 1 - w, w, 0);
      }
      const idx = geo.index;
      const count = idx ? idx.count : pos.count;
      for (let i = 0; i < count; i++) {
        const k = v + (idx ? idx.getX(i) : i);
        index.push(k);
        if (line) lineIndex.push(k);
      }
      v += pos.count;
      geo.dispose();
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute("hull", new THREE.BufferAttribute(hull, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(color, 4));
    geometry.setAttribute("skinIndex", new THREE.BufferAttribute(skinIndex, 4));
    geometry.setAttribute("skinWeight", new THREE.BufferAttribute(skinWeight, 4));
    geometry.setIndex(index);
    geometry.computeBoundingBox();

    // 目などの小物には輪郭線を付けない。頂点は共有して、面の一覧だけ分ける
    const outline = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(geometry.attributes)) outline.setAttribute(name, attr);
    outline.setIndex(lineIndex);

    geometry.userData.shared = outline.userData.shared = true;
    return { geometry, outline };
  }
}
