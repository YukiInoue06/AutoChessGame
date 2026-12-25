/**
 * 戦闘演出（弾・ダメージ数値・衝撃波・光の十字）をまとめて管理する。
 * すべて生成 → 寿命が来たら自動で破棄される。
 */

import * as THREE from "three";
import { worldOf } from "./scene.js";
import { plate, ball, cyl, cone, gem } from "./sculpt.js";

const textCache = new Map();

/** ダメージ数値などの文字スプライト用テクスチャ */
function textTexture(text, color, { bold = true, size = 44 } = {}) {
  const cacheKey = `${text}|${color}|${size}`;
  if (textCache.has(cacheKey)) return textCache.get(cacheKey);

  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext("2d");
  ctx.font = `${bold ? "800 " : ""}${size}px Cinzel, "Shippori Mincho B1", serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 8;
  ctx.strokeStyle = "rgba(0,0,0,0.85)";
  ctx.strokeText(text, 128, 64);
  ctx.fillStyle = color;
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

/** 中心が明るい丸のテクスチャ（弾・グロー用） */
let glowTex = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const ctx = cv.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.75)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(cv);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

/** 漫画風の、とげとげした当たりの印 */
let sparkTex = null;
function sparkTexture() {
  if (sparkTex) return sparkTex;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const ctx = cv.getContext("2d");
  for (const [outer, inner, color] of [[62, 24, "rgba(255,255,255,0.55)"], [48, 16, "#ffffff"]]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const r = i % 2 ? inner : outer * (i % 4 ? 0.7 : 1);
      const a = (i / 16) * Math.PI * 2;
      ctx.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
    }
    ctx.fill();
  }
  sparkTex = new THREE.CanvasTexture(cv);
  sparkTex.colorSpace = THREE.SRGBColorSpace;
  return sparkTex;
}

/** 使い回す形。破棄しない */
const keep = (geo) => {
  geo.userData.shared = true;
  return geo;
};

/**
 * 斬撃の軌跡になる三日月。XZ 平面で +Z を中心に開き、振り終わり（+X 側）ほど濃い。
 * 明るい盤の上でも見えるように、光の加算ではなく白い塗りで描く。
 */
function crescent(spread, inner, outer) {
  const n = 18;
  const pos = [];
  const col = [];
  const index = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = (t - 0.5) * spread;
    const w = Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.8) * (outer - inner);
    const alpha = Math.min(1, t * 1.6) * (t > 0.92 ? (1 - t) * 12.5 : 1);
    for (const r of [outer - w, outer]) {
      pos.push(Math.sin(a) * r, 0, Math.cos(a) * r);
      col.push(1, 1, 1, r === outer ? alpha : alpha * 0.4);
    }
    if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  geo.setIndex(index);
  return keep(geo);
}

/**
 * 近接攻撃の軌跡。
 * arcs は三日月の枚数ぶんの [傾き, 高さのずれ]、spread は開き。
 */
const TRAILS = {
  cut: { spread: 2.5, inner: 0.42, outer: 0.72, arcs: [[-0.6, 0]] },
  wide: { spread: 3.6, inner: 0.5, outer: 1.0, arcs: [[-0.12, 0]] },
  crush: { spread: 2.3, inner: 0.4, outer: 0.78, arcs: [[-1.45, 0]] },
  claw: { spread: 1.9, inner: 0.5, outer: 0.64, arcs: [[-0.75, 0.12], [-0.75, 0], [-0.75, -0.12]] },
};
const trailGeo = {};

/** 飛んでいくものの形。+Z が進む向き */
const SHOTS = {
  arrow: () => [
    [cyl(0.012, 0.012, 0.42, 5).rotateX(Math.PI / 2), 0xf5e6c8],
    [cone(0.034, 0.09, 5).rotateX(Math.PI / 2).translate(0, 0, 0.24), 0xe6eef8],
    [cone(0.032, 0.08, 4).rotateX(Math.PI / 2).translate(0, 0, -0.19), 0xff7a5a],
  ],
  bullet: (c) => [[ball(0.03, 0.03, 0.12), c]],
  fire: (c) => [
    [ball(0.1, 0.1, 0.14), c],
    [ball(0.06, 0.06, 0.09).translate(0, 0, 0.04), 0xfff0a0],
  ],
  ice: (c) => [
    [gem(1).scale(0.055, 0.055, 0.2), c],
    [gem(1).scale(0.03, 0.03, 0.12).translate(0.07, 0.03, -0.08), 0xffffff],
    [gem(1).scale(0.03, 0.03, 0.12).translate(-0.06, -0.04, -0.1), 0xffffff],
  ],
  holy: (c) => [
    [ball(0.075), 0xffffff],
    [cone(0.035, 0.3, 4), c],
    [cone(0.035, 0.3, 4).rotateX(Math.PI), c],
    [cone(0.035, 0.24, 4).rotateZ(Math.PI / 2), c],
    [cone(0.035, 0.24, 4).rotateZ(-Math.PI / 2), c],
  ],
  star: (c) => [
    [plate(Array.from({ length: 10 }, (_, i) => {
      const r = i % 2 ? 0.065 : 0.15;
      return [Math.sin((i / 10) * Math.PI * 2) * r, Math.cos((i / 10) * Math.PI * 2) * r];
    }), 0.05, 0.012), c],
  ],
  heart: (c) => [
    [plate([[0, -0.13], [0.13, 0.02], [0.115, 0.1], [0.05, 0.115], [0, 0.07], [-0.05, 0.115], [-0.115, 0.1], [-0.13, 0.02]], 0.07, 0.02), c],
  ],
  note: (c) => [
    [ball(0.062, 0.048, 0.04).translate(-0.05, -0.09, 0), c],
    [cyl(0.012, 0.012, 0.23, 5).translate(0.004, 0.02, 0), c],
    [plate([[0, 0.14], [0.1, 0.08], [0.1, 0.02], [0, 0.07]], 0.025, 0.006), c],
  ],
  ghost: (c) => [
    [ball(0.095, 0.095, 0.1), 0xf3e8ff],
    [cone(0.08, 0.26, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.13), c],
    [ball(0.016, 0.026, 0.012).translate(0.035, 0.02, 0.09), 0x4a2a6a],
    [ball(0.016, 0.026, 0.012).translate(-0.035, 0.02, 0.09), 0x4a2a6a],
  ],
  wave: (c) => [
    [cone(0.1, 0.5, 4).rotateX(Math.PI / 2).scale(1, 0.35, 1), c],
    [cone(0.05, 0.36, 4).rotateX(Math.PI / 2).scale(1, 0.5, 1), 0xffffff],
  ],
};
const SPINNING = new Set(["star", "ice", "holy"]);
const shotGeo = new Map();

export class Effects {
  constructor(layer) {
    this.layer = layer;
    this.items = [];
    this.timers = [];

    this.ringGeo = keep(new THREE.RingGeometry(0.42, 0.5, 48));
    this.puffGeo = keep(new THREE.SphereGeometry(1, 10, 8));
  }

  /** dt 秒後にコールバックを実行（ゲーム速度に追従させたいのでここで管理する） */
  after(delay, fn) {
    if (delay <= 0) {
      fn();
      return;
    }
    this.timers.push({ t: delay, fn });
  }

  // ---------------------------------------------------------------- 生成

  /**
   * 遠距離攻撃・魔法の弾。
   * @param {string} shape SHOTS の名前
   */
  projectile(from, to, color, { duration = 0.18, shape = "fire", onArrive } = {}) {
    const shot = new THREE.Group();
    const id = `${shape}:${color}`;
    if (!shotGeo.has(id)) shotGeo.set(id, SHOTS[shape](color).map(([geo, c]) => [keep(geo), c]));
    const spin = new THREE.Group();
    for (const [geo, c] of shotGeo.get(id)) {
      spin.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, toneMapped: false })));
    }
    shot.add(spin);

    if (shape !== "arrow") {
      const glow = this._glow(color, 0.62);
      shot.add(glow);
    }
    shot.position.copy(from);
    shot.lookAt(to);
    this.layer.add(shot);

    // 矢や弾はまっすぐ、魔法は山なりに飛ぶ
    const flat = shape === "bullet" || shape === "wave";
    this.items.push({
      obj: shot,
      t: 0,
      life: duration,
      kind: "projectile",
      from: from.clone(),
      to: to.clone(),
      arc: flat ? 0 : Math.max(0.12, from.distanceTo(to) * 0.1),
      spin: SPINNING.has(shape) ? spin : null,
      tail: shape === "arrow" ? 0xfff2d0 : color,
      tailIn: 0,
      onArrive,
    });
  }

  _glow(color, size) {
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glow.scale.setScalar(size);
    return glow;
  }

  /**
   * 近接攻撃の軌跡。
   * @param {THREE.Vector3} pos 攻撃する側の胸元
   * @param {number} yaw 向き（+Z 基準）
   * @param {string} kind "cut" | "wide" | "crush" | "claw" | "stab"
   * @param {boolean} fromRight 右から振ったか
   */
  slash(pos, yaw, kind, color, { fromRight = true, size = 1 } = {}) {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.rotation.y = yaw;
    const paint = (c, opacity) =>
      new THREE.MeshBasicMaterial({
        color: c,
        vertexColors: kind !== "stab",
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      });

    if (kind === "stab") {
      // 突きは、相手へ伸びる細い光
      trailGeo.stab ??= keep(gem(1).scale(0.05, 0.03, 0.42).translate(0, 0, 0.62));
      g.add(new THREE.Mesh(trailGeo.stab, paint(color, 0.95)));
      g.scale.setScalar(size);
      this.items.push({ obj: g, t: 0, life: 0.2, kind: "stab", size });
    } else {
      const { spread, inner, outer, arcs } = TRAILS[kind];
      trailGeo[kind] ??= crescent(spread, inner, outer);
      const blades = [];
      for (const [tilt, y] of arcs) {
        const plane = new THREE.Group();
        plane.position.y = y;
        plane.rotation.z = fromRight ? tilt : -tilt;
        const blade = new THREE.Mesh(trailGeo[kind], paint(color, 1));
        // 左から振ったときは裏返して、濃い側を振り終わりに合わせる
        blade.scale.x = fromRight ? 1 : -1;
        plane.add(blade);
        g.add(plane);
        blades.push(blade);
      }
      g.scale.setScalar(size);
      this.items.push({ obj: g, t: 0, life: 0.24, kind: "slash", size, blades, dir: fromRight ? 1 : -1 });
    }
    g.traverse((o) => (o.renderOrder = 11)); // 相手の体より手前に見せる
    this.layer.add(g);
  }

  /** 当たった瞬間の火花 */
  spark(pos, color = 0xfff0c0, size = 0.6) {
    const star = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sparkTexture(),
        color,
        transparent: true,
        depthTest: false,
        rotation: Math.random() * Math.PI,
        toneMapped: false,
      }),
    );
    star.position.copy(pos);
    star.renderOrder = 12;
    star.scale.setScalar(size * 0.5);
    this.layer.add(star);
    this.items.push({ obj: star, t: 0, life: 0.16, kind: "spark", size });
  }

  /** 退場の煙。丸い雲がふくらんで、しぼんで消える */
  poof(tile) {
    const { size = 1 } = tile;
    this._puffs(worldOf(tile, 0.18 * size), { n: 6 * size, size, colors: [0xd9cfe8, 0xf4eefc] });
  }

  /** ボスの大地割り。土けむりが上がり、衝撃が床を2度走る */
  quake(tile) {
    const reach = tile.size / 2 + 2; // 届くのは、体のまわり2マス
    this.impact(tile, 0xffb36b, reach * 2);
    this.after(0.1, () => this.impact(tile, 0xff7a3c, reach * 1.5));
    this._puffs(worldOf(tile, 0.1), { n: 14, size: 1.5, from: tile.size / 2, colors: [0xb79c80, 0xd8c3a5] });
  }

  /** 四方へ散る丸い雲。from は中心からどれだけ離れて湧くか */
  _puffs(center, { n, size, from = 0, colors }) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random();
      const puff = new THREE.Mesh(
        this.puffGeo,
        new THREE.MeshBasicMaterial({ color: colors[i % 2], toneMapped: false }),
      );
      puff.position.copy(center);
      puff.position.x += Math.cos(a) * from;
      puff.position.z += Math.sin(a) * from;
      this.layer.add(puff);
      this.items.push({
        obj: puff,
        t: 0,
        life: 0.42 + Math.random() * 0.14,
        kind: "puff",
        size: (0.13 + Math.random() * 0.07) * size,
        dir: new THREE.Vector3(Math.cos(a) * 0.9, 0.5 + Math.random() * 0.7, Math.sin(a) * 0.9).multiplyScalar(size),
      });
    }
  }

  /**
   * 浮かび上がるダメージ数値。
   * 乱戦だと数字が重なって読めなくなるので、出現位置は広めに散らす。
   */
  floatingText(pos, text, color, { scale = 0.62, rise = 1.1, life = 0.75, spread = 1 } = {}) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textTexture(text, color),
        transparent: true,
        depthTest: false,
      }),
    );
    sprite.scale.set(scale * 2, scale, 1);
    sprite.position.copy(pos);
    sprite.position.x += (Math.random() - 0.5) * 0.55 * spread;
    sprite.position.y += (Math.random() - 0.5) * 0.3 * spread;
    sprite.position.z += (Math.random() - 0.5) * 0.4;
    sprite.renderOrder = 20;
    this.layer.add(sprite);

    this.items.push({ obj: sprite, t: 0, life, kind: "text", rise, baseScale: scale });
  }

  /** 地面に広がる衝撃波リング */
  impact(tile, color, radius = 1.2) {
    const p = worldOf(tile, 0.03);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.ringGeo, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(p);
    ring.scale.setScalar(0.25);
    ring.renderOrder = 4;
    this.layer.add(ring);
    this.items.push({ obj: ring, t: 0, life: 0.5, kind: "ring", radius });

    // 中心の閃光
    const flashSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    flashSprite.position.copy(p).setY(0.45);
    flashSprite.scale.setScalar(radius * 1.4);
    this.layer.add(flashSprite);
    this.items.push({ obj: flashSprite, t: 0, life: 0.32, kind: "flash" });
  }

  /** ビショップの聖光十字（斜め4方向へ伸びる光の帯） */
  beamCross(centerTile, color) {
    const p = worldOf(centerTile, 0.04);
    const group = new THREE.Group();
    group.position.copy(p);

    const geo = new THREE.PlaneGeometry(0.42, 11);
    for (const rot of [Math.PI / 4, -Math.PI / 4]) {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beam = new THREE.Mesh(geo, mat);
      beam.rotation.x = -Math.PI / 2;
      beam.rotation.z = rot;
      group.add(beam);
    }
    group.renderOrder = 4;
    this.layer.add(group);
    this.items.push({ obj: group, t: 0, life: 0.55, kind: "beam" });
    this.impact(centerTile, color, 1.4);
  }

  /** 狙撃の弾道（2点を結ぶ細い光の線） */
  tracer(from, to, color) {
    const dir = to.clone().sub(from);
    const len = dir.length();
    if (len < 0.01) return;

    const geo = new THREE.CylinderGeometry(0.018, 0.018, len, 6, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(geo, mat);
    beam.position.copy(from).addScaledVector(dir, 0.5);
    // 円柱の軸(+Y)を from→to の向きへ倒す
    beam.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize(),
    );
    this.layer.add(beam);
    this.items.push({ obj: beam, t: 0, life: 0.3, kind: "tracer" });
  }

  /** 天から降りる光柱（スキル詠唱の合図） */
  castPillar(pos, color) {
    const geo = new THREE.CylinderGeometry(0.34, 0.5, 3.2, 20, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const cyl = new THREE.Mesh(geo, mat);
    cyl.position.copy(pos).setY(1.6);
    this.layer.add(cyl);
    this.items.push({ obj: cyl, t: 0, life: 0.5, kind: "pillar" });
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
        case "projectile": {
          it.obj.position.lerpVectors(it.from, it.to, k);
          it.obj.position.y += Math.sin(k * Math.PI) * it.arc;
          if (it.spin) it.spin.rotation.z += dt * 14;
          // 尾を引く
          it.tailIn -= dt;
          if (it.tailIn <= 0) {
            it.tailIn = 0.03;
            const puff = this._glow(it.tail, 0.34);
            puff.position.copy(it.obj.position);
            this.layer.add(puff);
            this.items.push({ obj: puff, t: 0, life: 0.18, kind: "fade" });
          }
          break;
        }
        case "fade": {
          it.obj.material.opacity = 1 - k;
          it.obj.scale.setScalar(0.34 * (1 - k * 0.7));
          break;
        }
        case "slash": {
          // 振り抜く向きに少し回しながら消す
          for (const b of it.blades) {
            b.rotation.y = it.dir * (k * 0.9 - 0.5);
            b.material.opacity = 1 - k * k;
          }
          it.obj.scale.setScalar(it.size * (0.9 + k * 0.22));
          break;
        }
        case "stab": {
          it.obj.scale.set(it.size * (1 - k * 0.7), it.size, it.size * (0.7 + k * 0.45));
          it.obj.children[0].material.opacity = 1 - k * k;
          break;
        }
        case "spark": {
          it.obj.scale.setScalar(it.size * (0.5 + k * 0.6));
          it.obj.material.opacity = k < 0.5 ? 1 : (1 - k) * 2;
          break;
        }
        case "puff": {
          it.obj.position.addScaledVector(it.dir, dt * (1 - k));
          it.obj.scale.setScalar(it.size * Math.sin(Math.min(1, k * 1.15 + 0.12) * Math.PI) + 0.001);
          break;
        }
        case "text": {
          it.obj.position.y += it.rise * dt;
          const pop = k < 0.18 ? 1 + (0.18 - k) * 2.2 : 1;
          it.obj.scale.set(it.baseScale * 2 * pop, it.baseScale * pop, 1);
          it.obj.material.opacity = k > 0.55 ? 1 - (k - 0.55) / 0.45 : 1;
          break;
        }
        case "ring": {
          it.obj.scale.setScalar(0.25 + k * it.radius);
          it.obj.material.opacity = 0.7 * (1 - k);
          break;
        }
        case "flash": {
          // 光を足す描き方なので、強くすると盤ごと白く飛んでキャラクターが見えなくなる
          it.obj.material.opacity = 0.45 * (1 - k);
          it.obj.scale.multiplyScalar(1 + dt * 1.6);
          break;
        }
        case "beam": {
          const s = 0.3 + k * 1.1;
          it.obj.scale.set(s, 1, 1);
          for (const c of it.obj.children) c.material.opacity = 0.85 * (1 - k);
          break;
        }
        case "pillar": {
          it.obj.material.opacity = 0.32 * (1 - k);
          it.obj.scale.set(1 + k * 0.4, 1, 1 + k * 0.4);
          break;
        }
        case "tracer": {
          it.obj.material.opacity = 0.95 * (1 - k);
          it.obj.scale.set(1 - k * 0.7, 1, 1 - k * 0.7);
          break;
        }
        default:
          break;
      }

      if (k >= 1) {
        if (it.kind === "projectile") it.onArrive?.();
        this._dispose(it.obj);
        this.items.splice(i, 1);
      }
    }
  }

  _dispose(obj) {
    this.layer.remove(obj);
    obj.traverse?.((o) => {
      if (o.isMesh || o.isSprite) {
        if (o.isMesh && !o.geometry.userData.shared) {
          o.geometry.dispose();
        }
        o.material?.dispose?.();
      }
    });
  }

  /** 戦闘で使う素材を一通り出しておく。起動時に描いておけば、最初の一撃で引っかからない */
  rehearse() {
    const p = new THREE.Vector3(0, 0.5, 0);
    this.slash(p, 0, "cut", 0xffffff);
    this.slash(p, 0, "stab", 0xffffff);
    this.projectile(p, new THREE.Vector3(0, 0.5, 1), 0xffffff, { shape: "fire" });
    this.spark(p);
    this.poof({ c: 3, r: 3 });
    this.impact({ c: 3, r: 3 }, 0xffffff);
  }

  /** ラウンドをまたぐ時の後始末 */
  clear() {
    for (const it of this.items) this._dispose(it.obj);
    this.items.length = 0;
    this.timers.length = 0;
  }
}
