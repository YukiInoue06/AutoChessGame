/**
 * タイトル画面の集合絵。26種のキャラクター全員が、夕暮れの闘技場に並ぶ。
 *
 * 盤と同じ描画面（renderer）に、盤とは別の場面を映す。キャラクターは盤と同じモデルなので、
 * ここで一度描けば GPU への転送も済み、最初の対戦で引っかからない。
 * 縦画面と横画面では入る形がまったく違うため、並び方をそれぞれ持つ。
 */

import * as THREE from "three";
import { characterOf } from "./characters.js";
import { Motion } from "./motion.js";
import {
  arenaTexture,
  bishopStatue,
  board,
  castleTexture,
  circleTexture,
  cloudTexture,
  floorMesh,
  glowTexture,
  kingStatue,
  makeSky,
  moteTexture,
  queenStatue,
  rookStatue,
  shadeTexture,
  stairs,
} from "./titleArt.js";

const FOV = 26;
/** 輪郭線の太さ。望遠で写すぶん、盤と同じ値では太く出すぎる */
const LINE = 0.0011;
const HALF_TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

/** 階段の1段の高さと奥行き。1段目（row 0）が床 */
const RISE = 0.5;
const TREAD = 0.8;

/**
 * 並び方。cast は [種類, 横, 段, { s: 大きさ, yaw: 向き, y: 段からの高さ, z: 段からの前後 }]。
 * half はキャラクターが収まる横幅の半分、tall は画面に入れる縦の長さ、
 * floor は床の高さ（画面の下端からの割合）。
 */
const LAYOUTS = {
  tall: {
    half: 1.72,
    tall: 7.3,
    floor: 0.212,
    steps: [2.4, 2.3, 2.15, 1.95, 1.7],
    cast: [
      ["warrior", -1.14, 0, { s: 1.12, yaw: 0.3 }],
      ["imp", -0.44, 0, { s: 0.86, yaw: 0.15, z: 0.4 }],
      ["queen", 0.24, 0, { s: 1.14, z: 0.2 }],
      ["wizard", 1.14, 0, { s: 1.12, yaw: -0.3 }],

      ["wolf", -1.5, 1, { yaw: 0.5 }],
      ["knight", -0.55, 1, { s: 1.06, yaw: 0.15 }],
      ["king", 0.55, 1, { s: 1.06, yaw: -0.15 }],
      ["archer", 1.42, 1, { yaw: -0.3 }],

      ["ninja", -1.45, 2, { yaw: 0.3 }],
      ["cleric", -0.95, 2, { yaw: 0.15, z: 0.1 }],
      ["pawn", 0, 2, { s: 1.05 }],
      ["thief", 0.95, 2, { yaw: -0.15 }],
      ["bard", 1.5, 2, { yaw: -0.3 }],

      ["icemage", -1.42, 3, { yaw: 0.25 }],
      ["paladin", -0.5, 3, { s: 1.05, yaw: 0.1 }],
      ["bishop", 0.5, 3, { s: 1.05, yaw: -0.1 }],
      ["sniper", 1.42, 3, { yaw: -0.25 }],

      ["guardian", -1.4, 4, { s: 1.1, yaw: 0.2 }],
      ["rook", -0.75, 4, { s: 1.1, yaw: 0.1 }],
      ["dragoon", 0.75, 4, { s: 1.1, yaw: -0.1 }],
      ["berserker", 1.4, 4, { s: 1.1, yaw: -0.2 }],

      ["bear", -0.98, 5, { s: 1.35, yaw: 0.25, y: 0.1 }],
      ["summoner", 0.92, 5, { s: 1.15, yaw: -0.2 }],
      ["demonlord", 0, 5, { s: 1.62, y: -0.1, z: -0.5 }],
      ["griffon", -1.5, 5, { s: 1.1, yaw: 0.7, y: 0.72, z: -0.6, fly: true }],
      ["succubus", 1.5, 5, { s: 1.08, yaw: -0.4, y: 0.62, z: -0.6, fly: true }],
    ],
    castle: { y: 4.9, width: 6.2 },
    arena: { y: 2.7, width: 17 },
    circle: { y: 3.3, size: 5.4 },
    clouds: [[-2.4, 7.0, 3.2], [2.6, 6.3, 3.4], [-2.9, 5.1, 2.6], [3.2, 8.2, 2.6]],
    statues: [
      ["king", -2.35, 0.2, -5.4, 4.6],
      ["queen", 2.35, 0.2, -5.4, 4.6],
    ],
  },
  wide: {
    half: 4.75,
    tall: 6.3,
    floor: 0.185,
    steps: [6.4, 5.4, 4.6, 3.6],
    cast: [
      ["wolf", -4.0, 0, { yaw: 0.45 }],
      ["thief", -2.95, 0, { yaw: 0.35 }],
      ["warrior", -1.95, 0, { s: 1.12, yaw: 0.25 }],
      ["knight", -0.75, 0, { s: 1.12, yaw: 0.12, z: 0.2 }],
      ["queen", 0.55, 0, { s: 1.12, yaw: -0.08, z: 0.2 }],
      ["wizard", 1.85, 0, { s: 1.12, yaw: -0.25 }],
      ["archer", 2.95, 0, { yaw: -0.35 }],
      ["bard", 4.0, 0, { yaw: -0.45 }],

      ["ninja", -3.55, 1, { yaw: 0.35 }],
      ["cleric", -2.45, 1, { yaw: 0.25 }],
      ["pawn", -1.38, 1, { yaw: 0.15 }],
      ["king", -0.1, 1, { s: 1.12 }],
      ["bishop", 1.22, 1, { yaw: -0.15 }],
      ["icemage", 2.42, 1, { yaw: -0.25 }],
      ["sniper", 3.5, 1, { yaw: -0.35 }],

      ["guardian", -2.98, 2, { s: 1.08, yaw: 0.25 }],
      ["paladin", -1.9, 2, { s: 1.06, yaw: 0.2 }],
      ["rook", -0.85, 2, { s: 1.08, yaw: 0.1 }],
      ["summoner", 0.75, 2, { s: 1.06, yaw: -0.1 }],
      ["dragoon", 1.85, 2, { s: 1.06, yaw: -0.2 }],
      ["berserker", 2.98, 2, { s: 1.08, yaw: -0.25 }],

      ["bear", -2.4, 3, { s: 1.45, yaw: 0.3 }],
      ["demonlord", 0, 3, { s: 1.6, y: -0.32, z: -0.4 }],
      ["griffon", -3.9, 3, { s: 1.5, yaw: 0.7, y: 0.95, fly: true }],
      ["succubus", 3.75, 3, { s: 1.3, yaw: -0.4, y: 1.0, fly: true }],
      ["imp", 2.45, 3, { s: 1.05, yaw: -0.35, y: 0.7, fly: true }],
    ],
    castle: { y: 4.4, width: 6.4 },
    arena: { y: 1.9, width: 21 },
    circle: { y: 2.9, size: 6.4 },
    clouds: [[-5.6, 5.2, 4], [5.4, 5.6, 4.2], [-2.6, 6.4, 3], [8.2, 4.4, 3.4]],
    statues: [
      ["rook", -6.3, 0.1, -3.2, 3.6],
      ["king", -4.9, 0.2, -6.2, 5.4],
      ["queen", 4.9, 0.2, -6.2, 5.4],
      ["bishop", 6.3, 0.1, -3.2, 3.6],
    ],
  },
};

const STATUES = {
  king: () => kingStatue(0xf4e2c4, 0xf0b040),
  bishop: () => bishopStatue(0x5a3a72, 0xf0b040),
  queen: () => queenStatue(0x5a3a72, 0xf0b040),
  rook: () => rookStatue(0xf4e2c4, 0xf0b040),
};

/** その場でできて、隣とぶつからないスキルの動き */
const SHOWY = new Set(["raise", "roar", "howl", "brace", "strum"]);
const MOTES = 70;

const still = window.matchMedia("(prefers-reduced-motion: reduce)");

/**
 * @param {THREE.WebGLRenderer} renderer 盤と共用する
 * @param {(ratio:number) => Promise<void>} report 組み立ての進み具合（0〜1）
 */
export async function createTitle(renderer, report) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xe07a6e, 15, 40);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 80);

  scene.add(new THREE.HemisphereLight(0xfff0e0, 0x7a4a78, 1.5));
  const key = new THREE.DirectionalLight(0xffeccc, 2.3);
  key.position.set(-3, 5, 6);
  scene.add(key);

  // --- 背景の絵
  const sky = makeSky();
  const castle = board(castleTexture(), 1);
  const arena = board(arenaTexture(), 1);
  const glow = board(glowTexture(), 1, { additive: true, opacity: 0.8 });
  const circle = board(circleTexture(), 1, { additive: true, opacity: 0.6 });
  const clouds = [11, 23, 5, 41].map((seed) => board(cloudTexture(seed), 1, { opacity: 0.9 }));
  scene.add(sky.mesh, castle, arena, glow, circle, ...clouds);
  clouds.forEach((c, i) => {
    c.renderOrder = -90 + i;
    c.position.z = -16;
  });
  castle.position.z = -14;
  castle.renderOrder = -80;
  arena.position.z = -11;
  arena.renderOrder = -70;
  glow.position.z = -10;
  glow.renderOrder = -65;
  circle.position.z = -5.5;
  circle.renderOrder = -60;

  const floor = floorMesh(28.8, 14.4);
  floor.position.set(0, 0, 1.2);
  scene.add(floor);

  // --- 光の粒
  const motes = new THREE.Points(
    new THREE.BufferGeometry(),
    new THREE.PointsMaterial({
      map: moteTexture(),
      size: 0.12,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      fog: false,
    }),
  );
  const moteAt = new Float32Array(MOTES * 3);
  const moteSeed = Array.from({ length: MOTES }, () => [Math.random(), Math.random(), Math.random(), Math.random()]);
  motes.geometry.setAttribute("position", new THREE.BufferAttribute(moteAt, 3));
  motes.frustumCulled = false;
  motes.renderOrder = 10;
  scene.add(motes);

  // --- キャラクター
  const ids = LAYOUTS.tall.cast.map(([id]) => id);
  /** @type {Map<string, {motion: Motion, root: THREE.Group, shade: THREE.Mesh, fly: boolean, rest: number, until: number}>} */
  const actors = new Map();
  const shadeMap = shadeTexture();
  for (const [i, id] of ids.entries()) {
    if (i % 5 === 0) await report(i / ids.length);
    const motion = new Motion(characterOf(id, "player"), i);
    motion.outline.uniforms.width.value = LINE;
    const root = new THREE.Group();
    root.add(motion.model);
    const shade = board(shadeMap, 0.95);
    shade.geometry.rotateX(-Math.PI / 2);
    shade.position.y = 0.012;
    root.add(shade);
    scene.add(root);
    actors.set(id, { motion, root, shade, fly: false, rest: 0, until: 0 });
  }

  // 形のある背景は、使う並びのぶんだけ作る
  const statues = new Map();
  const flights = new Map();
  function setPieces(name) {
    if (!flights.has(name)) {
      const steps = stairs(LAYOUTS[name].steps, { rise: RISE, tread: TREAD, front: 0.42 });
      flights.set(name, steps);
      scene.add(steps);
    }
    for (const [key, group] of flights) group.visible = key === name;
    for (const s of statues.values()) s.visible = false;
    for (const [kind, x, y, z, size] of LAYOUTS[name].statues) {
      if (!statues.has(kind)) {
        statues.set(kind, STATUES[kind]());
        scene.add(statues.get(kind));
      }
      const s = statues.get(kind);
      s.visible = true;
      s.position.set(x, y, z);
      s.scale.setScalar(size);
      s.rotation.y = x < 0 ? 0.3 : -0.3;
    }
  }

  let layout = null;
  let time = 0;
  let nextAct = 1.2;
  /** 出迎えの勝どきまでの秒数。済んだら null */
  let welcomeIn = null;
  /** カメラの置き場所。ここを中心に、ゆっくり揺れる */
  const eye = new THREE.Vector3();
  const look = new THREE.Vector3();

  function resize() {
    const canvas = renderer.domElement;
    const aspect = (canvas.clientWidth || innerWidth) / (canvas.clientHeight || innerHeight);
    const name = aspect < 0.95 ? "tall" : "wide";
    if (layout !== LAYOUTS[name]) {
      layout = LAYOUTS[name];
      setPieces(name);
      arrange();
    }
    // 全員が横に収まり、上の空とロゴの場所も入る距離まで下がる
    const distance = Math.max(layout.half / (HALF_TAN * aspect), layout.tall / (HALF_TAN * 2));
    const height = distance * HALF_TAN * 2;
    const middle = (0.5 - layout.floor) * height;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    eye.set(0, middle + 0.9, distance);
    look.set(0, middle, 0);
    sky.uniforms.aspect.value = aspect;
    aim(0);
  }

  /** 並び方に合わせて、全員と背景を置き直す */
  function arrange() {
    for (const [id, x, row, o = {}] of layout.cast) {
      const a = actors.get(id);
      a.fly = o.fly ?? false;
      a.home = row * RISE + (o.y ?? 0);
      a.root.position.set(x, a.home, -row * TREAD + (o.z ?? 0));
      a.root.rotation.y = o.yaw ?? 0;
      a.root.scale.setScalar(o.s ?? 1);
      a.shade.visible = !a.fly;
    }
    const place = (mesh, { y, width }) => {
      mesh.scale.setScalar(width);
      mesh.position.y = y;
    };
    place(castle, layout.castle);
    place(arena, layout.arena);
    place(circle, { y: layout.circle.y, width: layout.circle.size });
    place(glow, { y: layout.circle.y, width: layout.circle.size * 2.4 });
    layout.clouds.forEach(([x, y, width], i) => {
      place(clouds[i], { y, width });
      clouds[i].userData.x = x;
    });
  }

  /** カメラと、それに合わせて動く遠景 */
  function aim(t) {
    const sway = still.matches ? 0 : 1;
    const dx = Math.sin(t * 0.27) * 0.22 * sway;
    camera.position.set(eye.x + dx, eye.y + Math.sin(t * 0.19) * 0.07 * sway, eye.z);
    camera.lookAt(look);
    camera.updateMatrixWorld();
    // 太陽は、集合絵の後ろの魔法陣と重ねる
    const sun = circle.position.clone().project(camera);
    sky.uniforms.sun.value.set(sun.x / 2 + 0.5, sun.y / 2 + 0.5);
    for (const [i, c] of clouds.entries()) {
      c.position.x = c.userData.x + Math.sin(t * 0.05 + i * 2) * 0.7 * sway;
    }
  }

  function drift(t) {
    const w = layout.half * 1.5;
    const h = layout.tall;
    moteSeed.forEach(([a, b, c, d], i) => {
      const life = (b + t * (0.03 + c * 0.05)) % 1;
      moteAt[i * 3] = (a * 2 - 1) * w + Math.sin(t * (0.4 + d) + a * 9) * 0.18;
      moteAt[i * 3 + 1] = life * h - 0.4;
      moteAt[i * 3 + 2] = 2.2 - d * 5;
    });
    motes.geometry.attributes.position.needsUpdate = true;
  }

  /** ときどき誰かが、掛け声をあげたり跳ねたりする */
  function direct(dt) {
    if (welcomeIn != null && (welcomeIn -= dt) <= 0) {
      welcomeIn = null;
      for (const a of actors.values()) {
        if (a.fly) continue;
        a.motion.cheering = true;
        a.until = time + 1.1 + Math.random() * 0.5;
      }
    }
    nextAct -= dt;
    if (nextAct <= 0) {
      nextAct = 0.7 + Math.random() * 1.1;
      const idle = [...actors.values()].filter((a) => !a.motion.act && !a.motion.cheering && time > a.rest);
      const a = idle[Math.floor(Math.random() * idle.length)];
      if (a) {
        a.rest = time + 6;
        a.motion.smile(1.6);
        if (SHOWY.has(a.motion.def.skill)) a.motion.castSkill();
        else if (!a.fly) {
          a.motion.cheering = true;
          a.until = time + 1.3;
        }
      }
    }
    for (const a of actors.values()) {
      if (a.motion.cheering && time > a.until) a.motion.cheering = false;
    }
  }

  function update(dt) {
    time += dt;
    direct(dt);
    let i = 0;
    for (const a of actors.values()) {
      if (a.fly) a.root.position.y = a.home + Math.sin(time * 1.5 + i * 2) * 0.07;
      // 跳んでいる途中の姿で羽ばたかせる。裾の長い服は足が出てしまうので、浮くだけにする
      const flap = a.fly && !a.motion.def.gown;
      a.motion.update(dt, time, flap ? { walk: { phase: 0.5 + Math.sin(time * 4 + i) * 0.27, leap: true } } : {});
      i++;
    }
    if (!still.matches) {
      circle.rotation.z = time * 0.045;
      sky.uniforms.time.value = time;
    }
    drift(time);
    aim(time);
  }

  const title = {
    scene,
    camera,
    /** 映しているあいだは true。盤の描画は休んでよい */
    active: false,

    show() {
      title.active = true;
      resize();
      // ロゴに王冠が降りるころ（styles.css の logoCrown）に、全員で勝どきを上げて迎える
      welcomeIn = 1.5;
      nextAct = 4;
    },

    hide() {
      title.active = false;
    },

    update(dt) {
      update(dt);
      renderer.render(scene, camera);
    },

    render() {
      renderer.render(scene, camera);
    },
  };

  window.addEventListener("resize", () => title.active && resize());
  resize();
  update(0);
  return title;
}
