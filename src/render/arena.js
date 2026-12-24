/**
 * 闘技場（背景）。
 *
 * 砂の地面 → 腰壁 → 階段状の観客席 → 柱廊の外壁、という円形闘技場を組む。
 * テクスチャは画像を使わず canvas で生成する（音と同じく、外部ファイルを持たない）。
 *
 * カメラは -Z 側から見下ろす向きで固定なので、それに合わせて作ってある。
 *   - 奥の客席が画面に入るよう、砂の半径は盤のすぐ外側まで詰める
 *   - 手前側（-Z）の外壁は、引いたときに控え列を隠すので建てない
 */

import * as THREE from "three";

/** 砂の高さ。盤の上面が y=0 なので、盤はこのぶん高い石の舞台に載る */
export const GROUND_Y = -0.9;

const SAND_R = 8.3;
const PODIUM_H = 1.35;
const TIERS = 6;
const TIER_DEPTH = 1.15;
const TIER_RISE = 0.72;
const WALL_H = 4.2;
const PILLARS = 36;
const CROWD = 620;
const SEGMENTS = 72;

const OUTER_R = SAND_R + TIERS * TIER_DEPTH;
const SEAT_Y = GROUND_Y + PODIUM_H;
const WALL_Y = SEAT_Y + TIERS * TIER_RISE;

/** 奥の入場門の角度（+Z）と、客席を空ける幅（ラジアン） */
const GATE_ANGLE = Math.PI / 2;
const GATE_HALF = 0.17;

const inGate = (a) =>
  Math.abs(Math.atan2(Math.sin(a - GATE_ANGLE), Math.cos(a - GATE_ANGLE))) < GATE_HALF;
/** 外壁を建てる範囲。手前側は開けておく */
const hasWall = (a) => Math.sin(a) > -0.35;

/**
 * 手前の客席ほど暗くする係数。
 * 縦画面では手前の客席が画面の下に大きく写るので、盤より目立たないように沈める。
 */
const shadeAt = (sin) => THREE.MathUtils.lerp(0.34, 1, THREE.MathUtils.smoothstep(sin, -0.75, 0.1));

const UP = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------- テクスチャ

function canvasTexture(w, h, draw, repeat = null) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(...repeat);
  }
  return tex;
}

/** 細かい粒のむらを散らす（砂・石の共通の下地） */
export function speckle(ctx, w, h, count, alpha, size = 2) {
  for (let i = 0; i < count; i++) {
    const tone = Math.random() > 0.5 ? "255,240,212" : "58,42,26";
    ctx.fillStyle = `rgba(${tone},${Math.random() * alpha})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, size, size);
  }
}

/** 砂。1枚で全体を覆うので、中央から外へ踏み跡と影を描き込める */
const sandTexture = () =>
  canvasTexture(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = "#a98a5e";
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 42000, 0.16);

    // 踏み荒らされた濃淡
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = 20 + Math.random() * 80;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      const tone = Math.random() > 0.5 ? "82,60,34" : "214,184,136";
      g.addColorStop(0, `rgba(${tone},0.2)`);
      g.addColorStop(1, `rgba(${tone},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // 熊手でならした筋
    ctx.lineWidth = 1.5;
    for (let r = 300; r < 512; r += 9) {
      ctx.strokeStyle = `rgba(74,54,30,${0.07 + Math.random() * 0.08})`;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 腰壁ぎわの影
    const edge = ctx.createRadialGradient(w / 2, h / 2, w * 0.36, w / 2, h / 2, w * 0.5);
    edge.addColorStop(0, "rgba(40,26,14,0)");
    edge.addColorStop(1, "rgba(40,26,14,0.6)");
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, w, h);
  });

/** 石積み */
export const masonryTexture = (base, line, repeat, rows = 3) =>
  canvasTexture(
    256,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      speckle(ctx, w, h, 1500, 0.16, 3);
      ctx.strokeStyle = line;
      ctx.lineWidth = 3;
      const rh = h / rows;
      for (let r = 0; r < rows; r++) {
        ctx.strokeRect(-4, r * rh, w + 8, rh);
        for (let x = r % 2 ? 32 : 0; x < w; x += 64) {
          ctx.beginPath();
          ctx.moveTo(x, r * rh);
          ctx.lineTo(x, (r + 1) * rh);
          ctx.stroke();
        }
      }
    },
    repeat,
  );

const flameTexture = () =>
  canvasTexture(64, 96, (ctx) => {
    // 下がふくらんだ炎の形。中心ほど白い
    for (const [r, color] of [
      [30, "rgba(214,70,14,0.35)"],
      [22, "rgba(255,136,34,0.6)"],
      [13, "rgba(255,222,140,0.95)"],
    ]) {
      ctx.filter = `blur(${r / 5}px)`;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(32, 92 - r * 2.7);
      ctx.quadraticCurveTo(32 + r * 1.1, 74, 32, 88);
      ctx.quadraticCurveTo(32 - r * 1.1, 74, 32, 92 - r * 2.7);
      ctx.fill();
    }
  });

const glowTexture = () =>
  canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, "rgba(255,170,80,0.7)");
    g.addColorStop(0.4, "rgba(240,120,40,0.22)");
    g.addColorStop(1, "rgba(200,80,20,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });

const bannerTexture = (color) =>
  canvasTexture(64, 160, (ctx, w, h) => {
    // 裾を三角に切った布。金の縁と紋章
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h - 26);
    ctx.lineTo(w / 2, h);
    ctx.lineTo(0, h - 26);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "#e0b75c";
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.save();
    ctx.translate(w / 2, h * 0.42);
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-12, -12, 24, 24);
    ctx.restore();
  });

// -------------------------------------------------------------------- 部品

/** 石・布・砂。画面の広い範囲を占めるので、計算の軽い Lambert で塗る */
const matte = (params) => new THREE.MeshLambertMaterial(params);
const metal = (params) => new THREE.MeshStandardMaterial(params);

/** 円周に沿って並べる InstancedMesh を作る。angles の数だけ描画される */
function ringInstances(geo, mat, angles, radius, y, facing) {
  const mesh = new THREE.InstancedMesh(geo, mat, angles.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  angles.forEach((a, i) => {
    q.setFromAxisAngle(UP, facing - a);
    m.compose(p.set(Math.cos(a) * radius, y, Math.sin(a) * radius), q, one);
    mesh.setMatrixAt(i, m);
  });
  mesh.frustumCulled = false;
  return mesh;
}

function buildGround() {
  const sand = new THREE.Mesh(
    new THREE.CircleGeometry(SAND_R, SEGMENTS),
    matte({ map: sandTexture() }),
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.y = GROUND_Y;
  sand.receiveShadow = true;
  return sand;
}

/** 腰壁と、階段状の観客席 */
function buildStands() {
  const g = new THREE.Group();

  const podium = new THREE.Mesh(
    new THREE.CylinderGeometry(SAND_R, SAND_R, PODIUM_H, SEGMENTS, 1, true),
    matte({
      map: masonryTexture("#8f7a5b", "#54432d", [22, 1]),
      side: THREE.BackSide, // 内側から見る面だけ描く
    }),
  );
  podium.position.y = GROUND_Y + PODIUM_H / 2;
  podium.receiveShadow = true;
  g.add(podium);

  const cap = new THREE.Mesh(
    new THREE.TorusGeometry(SAND_R + 0.06, 0.13, 6, SEGMENTS),
    matte({ color: 0xc2a97f }),
  );
  cap.rotation.x = Math.PI / 2;
  cap.position.y = SEAT_Y;
  g.add(cap);

  const treadMat = matte({ color: 0x6f5d43, vertexColors: true, side: THREE.DoubleSide });
  const riserMat = matte({ color: 0x44372a, side: THREE.DoubleSide });
  for (let i = 0; i < TIERS; i++) {
    const r = SAND_R + i * TIER_DEPTH;
    const y = SEAT_Y + i * TIER_RISE;
    const ring = new THREE.RingGeometry(r, r + TIER_DEPTH, SEGMENTS);
    const at = ring.attributes.position;
    const shade = new Float32Array(at.count * 3);
    for (let k = 0; k < at.count; k++) {
      // 寝かせると +Y が -Z（手前）になる
      shade.fill(shadeAt(-at.getY(k) / Math.hypot(at.getX(k), at.getY(k))), k * 3, k * 3 + 3);
    }
    ring.setAttribute("color", new THREE.BufferAttribute(shade, 3));
    const tread = new THREE.Mesh(ring, treadMat);
    tread.rotation.x = -Math.PI / 2;
    tread.position.y = y;
    const riser = new THREE.Mesh(
      new THREE.CylinderGeometry(
        r + TIER_DEPTH, r + TIER_DEPTH, TIER_RISE, SEGMENTS, 1, true,
      ),
      riserMat,
    );
    riser.position.y = y + TIER_RISE / 2;
    g.add(tread, riser);
  }
  return g;
}

/** 奥の入場門。敵はここから出てくる見立て */
function buildGate() {
  const g = new THREE.Group();
  const stone = matte({ map: masonryTexture("#a08a68", "#5a4830", [1.5, 1.5]) });
  const dark = new THREE.MeshBasicMaterial({ color: 0x120b06 });
  const iron = metal({ color: 0x3a3430, roughness: 0.5, metalness: 0.7 });

  const H = 2.5;
  const block = new THREE.Mesh(new THREE.BoxGeometry(3.1, H, 1.6), stone);
  block.position.set(0, H / 2, 0.75);
  const lintel = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.24, 1.9),
    matte({ color: 0xc2a97f }),
  );
  lintel.position.set(0, H + 0.1, 0.75);
  g.add(block, lintel);

  // 口はアーチ形（長方形 + 半円）
  const hole = new THREE.Shape();
  hole.moveTo(-0.85, 0);
  hole.lineTo(-0.85, 1.05);
  hole.absarc(0, 1.05, 0.85, Math.PI, 0, true);
  hole.lineTo(0.85, 0);
  const mouth = new THREE.Mesh(new THREE.ShapeGeometry(hole), dark);
  mouth.position.z = -0.06;
  mouth.rotation.y = Math.PI; // 盤のほうを向ける
  g.add(mouth);

  for (let i = -2; i <= 2; i++) {
    const h = i === 0 ? 1.85 : Math.abs(i) === 1 ? 1.75 : 1.4;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.06), iron);
    bar.position.set(i * 0.32, h / 2, -0.1);
    g.add(bar);
  }
  for (const y of [0.5, 1.05]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.06, 0.06), iron);
    bar.position.set(0, y, -0.1);
    g.add(bar);
  }

  g.position.set(0, GROUND_Y, SAND_R - 0.25);
  return g;
}

/** 柱廊のある外壁 */
function buildWall() {
  const g = new THREE.Group();
  const mat = matte({ map: masonryTexture("#97815f", "#5a4830", [1, 2]) });
  const trim = matte({ color: 0xb79f77 });
  const step = (Math.PI * 2) / PILLARS;
  const all = Array.from({ length: PILLARS }, (_, i) => i * step);
  const posts = all.filter(hasWall);
  const bays = all.map((a) => a + step / 2).filter(hasWall);
  const R = OUTER_R + 0.35;

  // 柱の奥は暗い回廊に見せる
  const back = new THREE.Mesh(
    new THREE.CylinderGeometry(R + 0.8, R + 0.8, WALL_H, SEGMENTS, 1, true, -1.93, 3.86),
    new THREE.MeshBasicMaterial({ color: 0x1c120b, side: THREE.BackSide }),
  );
  back.position.y = WALL_Y + WALL_H / 2;
  g.add(back);

  g.add(ringInstances(new THREE.BoxGeometry(0.6, WALL_H, 0.62), mat, posts, R, WALL_Y + WALL_H / 2, 0));

  // 柱のあいだに渡すアーチと、その上の軒
  const span = step * R;
  const arch = new THREE.TorusGeometry(span * 0.42, 0.17, 5, 10, Math.PI);
  g.add(ringInstances(arch, trim, bays, R, WALL_Y + WALL_H - 1.55, Math.PI / 2));
  const eave = new THREE.BoxGeometry(span * 1.06, 0.5, 0.9);
  g.add(ringInstances(eave, trim, bays, R, WALL_Y + WALL_H, Math.PI / 2));
  return g;
}

/** 陣営色の垂れ幕。盤の横から手前が味方色、奥が敵色 */
function buildBanners() {
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(0.85, 2.1);
  const hang = (color, angles) => {
    const mat = matte({ map: bannerTexture(color), transparent: true, side: THREE.DoubleSide });
    // 平面の表（+Z）を内側へ向ける
    g.add(ringInstances(geo, mat, angles, OUTER_R - 0.05, WALL_Y + 2.1, -Math.PI / 2));
    // 腰壁にも短い幕を掛ける。外壁が画面に入らない横長の画面でも陣営が分かる
    const low = ringInstances(
      new THREE.PlaneGeometry(0.62, 1.1), mat, angles, SAND_R - 0.06, SEAT_Y - 0.6, -Math.PI / 2,
    );
    g.add(low);
  };
  const deg = (d) => (d * Math.PI) / 180;
  hang("#a8322c", [40, 58, 72, 108, 122, 140].map(deg));
  hang("#2b6d9c", [-8, 8, 172, 188, 205, -25].map(deg));
  return g;
}

/** 観客。体と頭をそれぞれ InstancedMesh 1つで描く */
function buildCrowd() {
  const body = new THREE.InstancedMesh(
    new THREE.CapsuleGeometry(0.16, 0.24, 1, 6), matte({}), CROWD,
  );
  const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.115, 5, 4), matte({}), CROWD);
  body.frustumCulled = head.frustumCulled = false;

  const seats = [];
  const color = new THREE.Color();
  // 段の長さに比例して割り振り、等間隔 + 少しのずれで座らせる（重なりを防ぐ）
  const weights = Array.from({ length: TIERS }, (_, i) => SAND_R + (i + 0.5) * TIER_DEPTH);
  const total = weights.reduce((s, w) => s + w, 0);
  let i = 0;
  weights.forEach((r, tier) => {
    const last = tier === TIERS - 1;
    const n = last ? CROWD - i : Math.round((CROWD * r) / total);
    for (let k = 0; k < n; k++, i++) {
      let a = ((k + (Math.random() - 0.5) * 0.7) / n) * Math.PI * 2;
      if (inGate(a) && tier < 2) a = GATE_ANGLE + GATE_HALF * (Math.random() > 0.5 ? 1.15 : -1.15);
      seats.push({
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        y: SEAT_Y + tier * TIER_RISE + 0.26,
        phase: Math.random() * Math.PI * 2,
        speed: 1.6 + Math.random() * 2.4,
      });
      // 奥は敵の応援（赤寄り）、手前は味方の応援（青寄り）。3割ほどは素の服
      const plain = Math.random() < 0.35;
      const hue = plain ? 0.09 : Math.sin(a) > 0.35 ? 0.01 : 0.56;
      color.setHSL(hue + Math.random() * 0.04, plain ? 0.2 : 0.45, 0.18 + Math.random() * 0.16);
      const shade = shadeAt(Math.sin(a));
      body.setColorAt(i, color.multiplyScalar(shade));
      color.setHSL(0.07, 0.4, 0.26 + Math.random() * 0.24);
      head.setColorAt(i, color.multiplyScalar(shade));
    }
  });

  const m = new THREE.Matrix4();
  const update = (elapsed) => {
    seats.forEach((s, idx) => {
      const hop = Math.max(0, Math.sin(elapsed * s.speed + s.phase)) * 0.09;
      body.setMatrixAt(idx, m.makeTranslation(s.x, s.y + hop, s.z));
      head.setMatrixAt(idx, m.makeTranslation(s.x, s.y + 0.37 + hop, s.z));
    });
    body.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { meshes: [body, head], update };
}

/** かがり火。実際の光源は奥の2つだけにして、手前は絵だけで済ませる（描画負荷のため） */
function buildBraziers() {
  const g = new THREE.Group();
  const stone = matte({ color: 0x8f7a5b });
  const iron = metal({ color: 0x3a2f26, roughness: 0.45, metalness: 0.6 });
  const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const flameTex = flameTexture();
  const glowTex = glowTexture();
  const fires = [];

  for (const [x, z, lit] of [
    [-5.9, 4.3, true],
    [5.9, 4.3, true],
    [-6.2, -3.2, false],
    [6.2, -3.2, false],
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 1.3, 8), stone);
    post.position.set(x, GROUND_Y + 0.65, z);
    post.castShadow = true;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.2, 0.34, 10), iron);
    bowl.position.set(x, GROUND_Y + 1.45, z);
    bowl.castShadow = true;

    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, ...additive }));
    flame.center.set(0.5, 0.08);
    flame.position.set(x, GROUND_Y + 1.56, z);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, ...additive }));
    glow.scale.setScalar(3.4);
    glow.position.set(x, GROUND_Y + 2, z);
    g.add(post, bowl, flame, glow);

    let light = null;
    if (lit) {
      light = new THREE.PointLight(0xff9440, 20, 12, 2);
      light.position.set(x, GROUND_Y + 2.4, z);
      g.add(light);
    }
    fires.push({ flame, glow, light, phase: Math.random() * 10 });
  }

  const update = (elapsed) => {
    for (const f of fires) {
      const n =
        Math.sin(elapsed * 11 + f.phase) * 0.5 +
        Math.sin(elapsed * 19.7 + f.phase * 2.3) * 0.3 +
        Math.sin(elapsed * 4.3 + f.phase * 0.7) * 0.2;
      f.flame.scale.set(0.95 - n * 0.08, 1.5 + n * 0.22, 1);
      f.glow.material.opacity = 0.75 + n * 0.2;
      if (f.light) f.light.intensity = 20 + n * 5;
    }
  };
  update(0);
  return { group: g, update };
}

// -------------------------------------------------------------------- 本体

/**
 * 一度に組むと画面が固まるので、部品ごとに report を待って区切る。
 * @param {(ratio:number, label:string) => Promise<void>} report 進み具合（0〜1）
 * @returns {Promise<{group: THREE.Group, update: (elapsed:number) => void}>}
 */
export async function buildArena(report) {
  const group = new THREE.Group();
  await report(0, "砂を敷いています");
  group.add(buildGround());
  await report(0.4, "客席を組み上げています");
  group.add(buildStands(), buildGate(), buildWall(), buildBanners());
  await report(0.75, "観客を入れています");
  const crowd = buildCrowd();
  const braziers = buildBraziers();
  group.add(...crowd.meshes, braziers.group);
  let frame = 0;
  return {
    group,
    update(elapsed) {
      braziers.update(elapsed);
      // 観客は小さくて遠いので、動きは2フレームに1回で足りる
      if (frame++ % 2 === 0) crowd.update(elapsed);
    },
  };
}
