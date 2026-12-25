/**
 * 3D ステージ（レンダラ / カメラ / ライト / チェス盤）のセットアップ。
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  SIZE,
  isLightTile,
  allTiles,
  BENCH_TILES,
  isBenchTile,
} from "../core/board.js";
import { covers } from "../core/board.js";
import { buildArena, masonryTexture, speckle, GROUND_Y } from "./arena.js";

export const TILE = 1;
export const BOARD_HALF = (SIZE * TILE) / 2;

export const COLORS = {
  player: 0x5ad2ff,
  enemy: 0xff6b6b,
  bg: 0x1a110c,
};

/** ベンチ列の Z 位置（盤の手前に少し離して置く） */
export const BENCH_Z = -(SIZE / 2) * TILE - 1.15;

/** 盤上（またはベンチ）の座標 -> ワールド座標 */
export function worldOf(tile, y = 0) {
  // 大きなコマの範囲（size 付き）なら、その真ん中
  const mid = ((tile.size ?? 1) - 1) / 2;
  const x = (tile.c + mid - (SIZE - 1) / 2) * TILE;
  if (isBenchTile(tile)) return new THREE.Vector3(x, y, BENCH_Z);
  return new THREE.Vector3(x, y, (tile.r + mid - (SIZE - 1) / 2) * TILE);
}

/** 外壁の上にのぞく夕暮れの空 */
function makeBackgroundTexture() {
  const cv = document.createElement("canvas");
  cv.width = 32;
  cv.height = 256;
  const ctx = cv.getContext("2d");
  const grd = ctx.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, "#1b1730");
  grd.addColorStop(0.35, "#4a2a34");
  grd.addColorStop(0.6, "#2a1a14");
  grd.addColorStop(1, "#120b07");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 石板1枚ぶんの模様。縁を暗く落として、1枚ずつ敷いてあるように見せる */
function slabTexture(base, veinColor) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  speckle(ctx, 128, 128, 900, 0.1);

  // ひび・石目
  ctx.strokeStyle = veinColor;
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    let x = Math.random() * 128;
    let y = Math.random() * 128;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x += (Math.random() - 0.5) * 50;
      y += (Math.random() - 0.5) * 50;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(30,20,10,0.35)";
  ctx.lineWidth = 5;
  ctx.strokeRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 控え列の床板。木目を縦に流し、板の継ぎ目を入れる */
function plankTexture() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const ctx = cv.getContext("2d");
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = ["#6b4a2c", "#5f4026", "#704e30", "#64452a"][i];
    ctx.fillRect(i * 32, 0, 32, 128);
    for (let k = 0; k < 7; k++) {
      const x = i * 32 + 3 + Math.random() * 26;
      ctx.strokeStyle = `rgba(32,18,8,${0.12 + Math.random() * 0.2})`;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 3, 40, x - 3, 84, x + 1, 128);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(20,10,4,0.65)";
    ctx.fillRect(i * 32, 0, 2, 128);
  }
  // 1枠ずつの区切り。置き場所がひと目で数えられるようにする
  ctx.strokeStyle = "#2a190c";
  ctx.lineWidth = 12;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeStyle = "rgba(214,160,92,0.55)";
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, 112, 112);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 同じ石でも柄違いを数枚用意して、並べたときの繰り返しを目立たなくする */
const slabMaterials = (base, vein, roughness) =>
  Array.from(
    { length: 4 },
    () => new THREE.MeshStandardMaterial({ map: slabTexture(base, vein), roughness }),
  );

function buildBoard() {
  const board = new THREE.Group();
  const tileMeshes = [];

  const tileGeo = new THREE.BoxGeometry(TILE * 0.985, 0.16, TILE * 0.985);
  // 市松は砂岩と玄武岩。控え列は木の床にして、戦う場所ではないと分かるようにする
  const lightMats = slabMaterials("#cdbd9c", "rgba(110,86,54,0.4)", 0.85);
  const darkMats = slabMaterials("#54473c", "rgba(190,160,120,0.22)", 0.75);
  const benchMats = [new THREE.MeshStandardMaterial({ map: plankTexture(), roughness: 0.9 })];

  const addTile = (t, mats) => {
    const mesh = new THREE.Mesh(tileGeo, mats[(t.c * 7 + (t.r + 1) * 3) % mats.length]);
    const p = worldOf(t);
    mesh.position.set(p.x, -0.08, p.z);
    mesh.receiveShadow = true;
    mesh.userData.tile = t;
    board.add(mesh);
    tileMeshes.push(mesh);
  };
  for (const t of allTiles()) addTile(t, isLightTile(t.c, t.r) ? lightMats : darkMats);
  for (const t of BENCH_TILES) addTile(t, benchMats);

  const slab = (w, h, d, topY, z, mat) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(0, topY - h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    board.add(mesh);
  };
  const outer = SIZE * TILE + 1.0;

  // --- 石の舞台。盤と控え列を載せて、砂から一段高くする ---
  const rimMat = new THREE.MeshStandardMaterial({
    map: masonryTexture("#8a7454", "#54432d", [3, 3], 4),
    roughness: 0.85,
  });
  const stepMat = new THREE.MeshStandardMaterial({
    color: 0x6a573f,
    roughness: 0.95,
  });
  slab(outer, 0.5, outer, -0.01, 0, rimMat);
  slab(SIZE * TILE + 0.5, 0.42, TILE + 0.4, -0.02, BENCH_Z, rimMat);
  // 裾の段は控え列まで含めて1枚
  const back = outer / 2 + 0.35;
  const front = BENCH_Z - TILE / 2 - 0.2 - 0.35;
  slab(outer + 0.7, -0.45 - GROUND_Y, back - front, -0.45, (back + front) / 2, stepMat);

  // --- 青銅の縁取りと、四隅の鋲 ---
  const bronze = new THREE.MeshStandardMaterial({
    color: 0xc08a3e,
    roughness: 0.38,
    metalness: 0.65,
    emissive: 0x3a2208,
  });
  const e = BOARD_HALF + 0.1;
  for (const s of [-1, 1]) {
    const alongX = new THREE.Mesh(new THREE.BoxGeometry(e * 2 + 0.07, 0.05, 0.07), bronze);
    alongX.position.set(0, 0, s * e);
    const alongZ = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, e * 2 + 0.07), bronze);
    alongZ.position.set(s * e, 0, 0);
    board.add(alongX, alongZ);
    for (const s2 of [-1, 1]) {
      const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.12, 8), bronze);
      stud.position.set(s * (BOARD_HALF + 0.29), 0.04, s2 * (BOARD_HALF + 0.29));
      board.add(stud);
    }
  }

  return { board, tileMeshes };
}

/** マスのハイライト板（64枚を使い回す） */
function buildHighlights(parent) {
  const geo = new THREE.PlaneGeometry(TILE * 0.9, TILE * 0.9);
  const meshes = new Map();
  for (const t of [...allTiles(), ...BENCH_TILES]) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    const p = worldOf(t);
    m.position.set(p.x, 0.015, p.z);
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
    m.visible = false;
    parent.add(m);
    meshes.set(`${t.c},${t.r}`, m);
  }
  return meshes;
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {(ratio:number, label:string) => Promise<void>} report 組み立ての進み具合（0〜1）
 */
export async function createStage(canvas, report) {
  await report(0, "盤を並べています");
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  // PCFSoftShadowMap は廃止済みで、描画時に PCFShadowMap へ切り替わる。
  // すると warmUp で用意したシェーダーが全部作り直しになるので、最初からこちらを指定する
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.background = makeBackgroundTexture();
  scene.fog = new THREE.Fog(COLORS.bg, 30, 70);

  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 120);
  camera.position.set(0, 9.6, -11.0);

  const controls = new OrbitControls(camera, canvas);
  // 盤とベンチ列をまとめた中心を見る
  const LOOK_AT = new THREE.Vector3(0, 0.2, BENCH_Z / 2 + 0.3);
  controls.target.copy(LOOK_AT);
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.enablePan = false;
  /**
   * 回転は固定。盤は常に同じ向きで見る。
   *
   * 回せるようにしていた頃は、コマを掴み損ねたドラッグがそのまま
   * カメラ回転になってしまい、配置のたびに盤の向きが変わっていた。
   * 向きを変える必要のあるゲームではないので、ズームだけ残す。
   */
  controls.enableRotate = false;
  controls.minDistance = 7.5;
  controls.maxDistance = 22;
  controls.mouseButtons = {
    LEFT: null,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: null,
  };
  // 1本指はコマの操作に使うので、ズームは2本指のピンチだけ。
  // TOUCH に単独の DOLLY は無いので DOLLY_PAN を使う（パンは無効なので実質ズームのみ）
  controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.update();

  // --- ライト ---
  scene.add(new THREE.HemisphereLight(0xffe2bd, 0x2a1c12, 0.85));
  scene.add(new THREE.AmbientLight(0xffffff, 0.18));

  const key = new THREE.DirectionalLight(0xfff2d8, 2.1);
  key.position.set(6.5, 13, -5.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 40;
  const d = 8.5;
  Object.assign(key.shadow.camera, { left: -d, right: d, top: d, bottom: -d });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0009;
  key.shadow.normalBias = 0.02;
  scene.add(key);

  const fill = new THREE.DirectionalLight(0x8fb6ff, 0.55);
  fill.position.set(-7, 6, 7);
  scene.add(fill);

  // 陣営カラーのリムライト
  const allyRim = new THREE.PointLight(COLORS.player, 18, 15, 2);
  allyRim.position.set(0, 2.6, -6.2);
  scene.add(allyRim);
  const enemyRim = new THREE.PointLight(COLORS.enemy, 18, 15, 2);
  enemyRim.position.set(0, 2.6, 6.2);
  scene.add(enemyRim);

  // --- 盤 ---
  const { board, tileMeshes } = buildBoard();
  scene.add(board);

  const arena = await buildArena((ratio, label) => report(0.3 + ratio * 0.7, label));
  scene.add(arena.group);

  const highlights = buildHighlights(scene);

  // --- ユニットや演出を入れる層 ---
  const unitLayer = new THREE.Group();
  const fxLayer = new THREE.Group();
  scene.add(unitLayer, fxLayer);

  // --- レイキャスト ---
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  /** 画面座標から盤上のマスを取得 */
  function pickTile(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(tileMeshes, false)[0];
    return hit ? hit.object.userData.tile : null;
  }

  /** 画面座標からユニット（unitLayer の子）を取得 */
  function pickUnit(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(unitLayer.children, true);
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.unitRoot) o = o.parent;
      if (o) return o.userData.unitRoot;
    }
    return null;
  }

  /** そのマスに乗っているユニット（生存しているもの） */
  function unitAtTile(tile) {
    if (!tile) return null;
    for (const o of unitLayer.children) {
      const view = o.userData.unitRoot;
      const u = view?.unit;
      if (!u?.alive || !u.tile) continue;
      if (covers(u.tile, tile.c, tile.r)) return view;
    }
    return null;
  }

  /**
   * ユニットを拾う。モデルに当たらなくても、乗っているマスに当たれば拾う。
   * ポーンのように細いコマを指で正確に突くのは難しいため。
   */
  function pickUnitLoose(clientX, clientY) {
    return pickUnit(clientX, clientY) ?? unitAtTile(pickTile(clientX, clientY));
  }

  /** マスのハイライト表示 */
  function highlight(tiles, color, opacity = 0.32) {
    clearHighlights();
    for (const t of tiles) {
      const m = highlights.get(`${t.c},${t.r}`);
      if (!m) continue;
      m.visible = true;
      m.material.color.setHex(color);
      m.material.opacity = opacity;
    }
  }

  /** 色ごとにまとめてハイライトする（配置可能エリアと控え列で色を分ける） */
  function highlightGroups(groups) {
    clearHighlights();
    for (const { tiles, color, opacity = 0.32 } of groups) {
      for (const t of tiles) {
        const m = highlights.get(`${t.c},${t.r}`);
        if (!m) continue;
        m.visible = true;
        m.material.color.setHex(color);
        m.material.opacity = opacity;
      }
    }
  }

  function clearHighlights() {
    for (const m of highlights.values()) {
      m.visible = false;
      m.material.opacity = 0;
    }
  }

  function highlightOne(tile, color, opacity = 0.5) {
    const m = highlights.get(`${tile.c},${tile.r}`);
    if (!m) return;
    m.visible = true;
    m.material.color.setHex(color);
    m.material.opacity = opacity;
  }

  /**
   * マスの並びが画面のどこに映るか。ページの上に重ねる枠を合わせるのに使う。
   * @param {number} height 上に立つコマの高さまで含めたいとき
   */
  function tilesRect(tiles, height = 0) {
    const rect = canvas.getBoundingClientRect();
    const xs = [];
    const ys = [];
    const p = new THREE.Vector3();
    for (const tile of tiles) {
      const at = worldOf(tile);
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        for (const y of [0, height]) {
          p.set(at.x + (dx * TILE) / 2, y, at.z + (dz * TILE) / 2).project(camera);
          xs.push(rect.left + ((p.x + 1) / 2) * rect.width);
          ys.push(rect.top + ((1 - p.y) / 2) * rect.height);
        }
      }
    }
    const [x, y] = [Math.min(...xs), Math.min(...ys)].map(Math.round);
    return { x, y, w: Math.round(Math.max(...xs)) - x, h: Math.round(Math.max(...ys)) - y };
  }

  /**
   * 画面比率が変わっても盤全体が収まるように、カメラの最短距離を計算して押し出す。
   * 縦長のスマホでは自動的に引きの画になる。
   */
  function fitCamera() {
    const halfFov = THREE.MathUtils.degToRad(camera.fov) / 2;
    const halfBoard = BOARD_HALF + 0.9; // 枠のぶんの余白
    // 縦は盤＋ベンチ列ぶん必要
    const halfDepth = (BOARD_HALF + Math.abs(BENCH_Z) + 0.9) / 2;
    const needH = halfBoard / (Math.tan(halfFov) * camera.aspect); // 横方向で必要な距離
    const needV = (halfDepth * 0.96) / Math.tan(halfFov); // 傾けて見るぶん縦は短くなる
    const need = Math.min(Math.max(needH, needV), 30);

    // 既定はぴったり収まる距離。寄って見たい人のために少しだけ近づけるようにしておく
    controls.minDistance = Math.max(7.5, need * 0.5);
    controls.maxDistance = Math.max(need * 1.7, 22);

    // 回転を固定したので画角は決め打ちできる。遠すぎる場合も寄せて、
    // 盤と控え列が画面いっぱいに写るようにする（縦画面ほど効く）。
    const back = camera.position.clone().sub(controls.target).normalize();
    const { shift, distance } = makeHeadroom(back, need, Math.tan(halfFov));
    controls.target.copy(LOOK_AT).add(shift);
    camera.position.copy(controls.target).addScaledVector(back, distance);
    controls.update();
  }

  /** 背の高いコマの頭と、それより上に見せてはいけない画面の高さ */
  let headroom = null;

  /**
   * 背の高いコマが画面の上の情報欄に隠れるときは、盤の手前の端の位置を変えずに、隠れないところまで引く。
   * @param {{at: THREE.Vector3, px: () => number}|null} next at は頭の上のワールド座標、
   *   px は情報欄の下端（画面の上からのピクセル数）。null で元の画角に戻す
   */
  function setHeadroom(next) {
    if (!next && !headroom) return;
    headroom = next;
    fitCamera();
  }

  function makeHeadroom(back, need, tan) {
    const shift = new THREE.Vector3();
    if (!headroom) return { shift, distance: need };
    const forward = back.clone().negate();
    const up = new THREE.Vector3(0, 1, 0).addScaledVector(forward, -forward.y).normalize();
    // カメラから見た、注視点からの高さ u と奥行き f
    const seen = (p) => ({ u: p.clone().sub(LOOK_AT).dot(up), f: p.clone().sub(LOOK_AT).dot(forward) });
    const head = seen(headroom.at);
    const near = seen(new THREE.Vector3(0, 0, BENCH_Z - 0.9));
    const top = 1 - (2 * headroom.px()) / (canvas.clientHeight || window.innerHeight);
    const bottom = near.u / (tan * (need + near.f));
    if (head.u / (tan * (need + head.f)) <= top) return { shift, distance: need };
    const distance = ((head.u - near.u) / tan - top * head.f + bottom * near.f) / (top - bottom);
    return { shift: up.multiplyScalar(near.u - bottom * tan * (distance + near.f)), distance };
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    fitCamera();
  }
  window.addEventListener("resize", resize);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  resize();

  /**
   * 最初の1枚を描く準備（シェーダーのコンパイルと、テクスチャの転送）を済ませる。
   * ここを飛ばすと、画面が出た直後に固まって見える。
   * @param {{scene: THREE.Scene, camera: THREE.Camera, render: () => void}} view 省くと盤
   */
  async function warmUp(view = { scene, camera, render }) {
    // コンパイルの完了が返らない環境でも、起動だけはできるようにする
    const giveUp = new Promise((resolve) => setTimeout(resolve, 8000));
    await Promise.race([renderer.compileAsync(view.scene, view.camera), giveUp]);
    view.render();
    // 1ピクセル読み戻して、GPU 側の処理が本当に終わるまで待つ
    const gl = renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  function render() {
    arena.update(performance.now() / 1000);
    controls.update();
    renderer.render(scene, camera);
  }

  return {
    renderer,
    scene,
    camera,
    controls,
    board,
    unitLayer,
    fxLayer,
    pickTile,
    pickUnit,
    pickUnitLoose,
    unitAtTile,
    tilesRect,
    highlight,
    highlightGroups,
    highlightOne,
    clearHighlights,
    resize,
    setHeadroom,
    warmUp,
    render,
  };
}
