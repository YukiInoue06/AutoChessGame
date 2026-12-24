/**
 * キャラクターの形を組み立てる道具。
 *
 * 部品（球・角丸の箱・筒・板…）を色つきで骨に貼り付けていき、最後に1つの
 * ジオメトリへまとめる。1体が何十個の部品でできていても、描画は
 * 「本体・輪郭線・影」の3回で済むので、スマホでも数を並べられる。
 */

import * as THREE from "three";

const V3 = (p) => new THREE.Vector3(p[0], p[1], p[2]);

// ---------------------------------------------------------------- 形

/** つぶせる球 */
export function ball(rx, ry = rx, rz = rx, seg = rx > 0.13 ? 16 : rx > 0.05 ? 10 : 7) {
  return new THREE.SphereGeometry(1, seg, Math.max(5, Math.round(seg * 0.7))).scale(rx, ry, rz);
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
  const curve = new THREE.CatmullRomCurve3(points.map(V3));
  const frames = curve.computeFrenetFrames(steps, false);
  const pos = [];
  const index = [];
  const at = new THREE.Vector3();
  const off = new THREE.Vector3();
  const radiusAt = (t) => {
    const x = t * (radii.length - 1);
    const i = Math.min(radii.length - 2, Math.floor(x));
    return radii[i] + (radii[i + 1] - radii[i]) * (x - i);
  };
  // 両端は半球ぶん丸める
  const rings = [];
  for (let i = 0; i <= steps; i++) rings.push([i, 1, 0]);
  rings.unshift([0, 0.7, -0.7]);
  rings.push([steps, 0.7, 0.7]);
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

/** 回転体。ローブ・帽子・冠など。輪郭はどちら回りに書いてもよい */
export function lathe(profile, seg = 14) {
  // LatheGeometry は下から上へ書いたときに外側が表になる。逆回りなら並べ直す
  let area = 0;
  profile.forEach(([x, y], i) => {
    const [nx, ny] = profile[(i + 1) % profile.length];
    area += x * ny - nx * y;
  });
  const points = area < 0 ? [...profile].reverse() : profile;
  return new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg);
}

/** 円錐・円柱 */
export const cone = (r, h, seg = 8) => new THREE.ConeGeometry(r, h, seg);
export const cyl = (top, bottom, h, seg = 8) => new THREE.CylinderGeometry(top, bottom, h, seg);
export const ring = (r, t, seg = 16) => new THREE.TorusGeometry(r, t, 5, seg);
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
    bevelSegments: 1,
    curveSegments: 6,
  });
  return geo.translate(0, 0, -(depth / 2 - bevel));
}

/** マントのような布。fn(u, v) が [x, y, z] を返す（u, v は 0〜1） */
export function cloth(fn, nu = 6, nv = 5, thick = 0.014) {
  const geo = new THREE.BoxGeometry(1, 1, 1, nu, nv, 1);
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
      const keys = [];
      for (let i = 0; i < pos.count; i++) {
        const k = `${Math.round(pos.getX(i) * 2e3)},${Math.round(pos.getY(i) * 2e3)},${Math.round(pos.getZ(i) * 2e3)}`;
        keys.push(k);
        const s = sums.get(k) ?? [0, 0, 0];
        s[0] += nor.getX(i);
        s[1] += nor.getY(i);
        s[2] += nor.getZ(i);
        sums.set(k, s);
      }

      for (let i = 0; i < pos.count; i++) {
        const j = v + i;
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        position.set([x + origin[0], y + origin[1], z + origin[2]], j * 3);
        normal.set([nor.getX(i), nor.getY(i), nor.getZ(i)], j * 3);
        const s = sums.get(keys[i]);
        const len = Math.hypot(...s);
        hull.set(len > 1e-3 ? s.map((n) => n / len) : [nor.getX(i), nor.getY(i), nor.getZ(i)], j * 3);
        tint.lerpColors(c, c2, blend ? blend[i] : 0);
        color.set([tint.r, tint.g, tint.b, glow], j * 4);
        const w = a === b ? 0 : Math.min(1, Math.max(0, bone.weight(x, y, z)));
        skinIndex.set([a, b, 0, 0], j * 4);
        skinWeight.set([1 - w, w, 0, 0], j * 4);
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
