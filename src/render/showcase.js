/**
 * ユニットの詳細に出す、3Dキャラクターの舞台。スワイプで回して眺められる。
 * カードなどに使う顔アイコンも、ここで同じモデルを撮って作る。
 *
 * 盤のキャンバスは画面の一番下にあり、詳細シートの上には出せない。
 * そこで専用の小さなキャンバスを持つ。表示中は盤が完全に隠れるので、
 * 呼び出し側は active のあいだ盤の描画を休んでよい。
 */

import * as THREE from "three";
import { characterOf, closeUpOf } from "./characters.js";
import { Motion } from "./motion.js";

const FOV = 28;
/** 見下ろす角度（ラジアン）。縦のスワイプで、この範囲だけ傾けられる */
const TILT = { start: 0.16, min: -0.05, max: 0.7 };
/** 出てきたときの向き。真正面より少し斜めのほうが、立体に見える */
const FRONT = -0.4;
const RAD_PER_PX = 0.011;
/** 指を離したあとの回る速さの上限（ラジアン/秒）。目で追える速さにとどめる */
const MAX_SPIN = 6;
/** 顔アイコンの1辺（ピクセル）と、撮る向き */
const FACE_SIZE = 176;
const FACE_YAW = -0.38;
/** 鼻先の長い顔は、横を向かせたほうが形が分かる */
const GIANT_FACE_YAW = -0.8;
/** アイコンは望遠で撮る。輪郭線は画角に対する太さなので、狭いほど縮小しても残る太い線になる */
const FACE_FOV = 6;

/** これより動いたらスワイプ。動かなければタップとして扱う */
const TAP_SLOP = 6;

export class Showcase {
  constructor() {
    this.el = document.createElement("div");
    this.el.className = "showcase";
    this.el.innerHTML = `
      <canvas class="showcase__canvas" role="img"></canvas>
      <span class="showcase__hint">スワイプで回転</span>
    `;
    this.canvas = this.el.querySelector("canvas");
    this.active = false;
    /** 直前の操作がスワイプだったか（タップで閉じる処理と区別する） */
    this.swiped = false;

    this.motion = null;
    /** 表示中の、曲面の細かいモデル。盤と共有しないので、使い終わったら捨てる */
    this.closeUp = null;
    this.yaw = FRONT;
    this.tilt = TILT.start;
    this.spin = 0;
    this.elapsed = 0;
    this.fit = { height: 1, radius: 0.5 };
    /** 撮った顔アイコン @type {Map<string, string>} */
    this.faces = new Map();

    this._bindSwipe();
    new ResizeObserver(() => this.active && this._resize()).observe(this.el);
  }

  /** 描く準備。最初に使うときに1度だけ行う */
  _prepare() {
    if (this.renderer || this.el.hidden) return;
    try {
      this._build();
    } catch (err) {
      // 2枚目の描画面を作れない端末では、3Dなしで詳細だけを出す
      console.warn("3D表示を用意できませんでした", err);
      this.el.hidden = true;
    }
  }

  _build() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 40);
    this.faceCamera = new THREE.PerspectiveCamera(FACE_FOV, 1, 0.1, 40);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x4a4468, 1.5));
    const key = new THREE.DirectionalLight(0xfff4e0, 2.4);
    key.position.set(-2.2, 3.4, 3.6);
    this.scene.add(key);

    // 台座
    const stone = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1.06, 0.09, 56).translate(0, -0.045, 0),
      new THREE.MeshLambertMaterial({ color: 0x39425f }),
    );
    this.rim = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.018, 8, 72).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    const shade = new THREE.Mesh(
      new THREE.CircleGeometry(0.72, 40).rotateX(-Math.PI / 2).translate(0, 0.004, 0),
      new THREE.MeshBasicMaterial({ map: shadeTexture(), transparent: true, depthWrite: false }),
    );
    this.stand = new THREE.Group();
    this.stand.add(stone, this.rim, shade);
    this.scene.add(this.stand);
  }

  /**
   * 舞台に立たせる。el が画面に出てから呼ぶ（大きさを測るため）。
   * @param {string} typeId
   * @param {{team?: "player"|"enemy", name?: string, color?: string}} opts color は台座のふちの色
   */
  show(typeId, { team = "player", name = "", color = "#ffffff" } = {}) {
    this._prepare();
    if (!this.renderer) return;
    this.canvas.setAttribute("aria-label", `${name}の3Dモデル`);
    const closeUp = closeUpOf(typeId, team);
    this._place(closeUp);
    this.closeUp = closeUp;
    this.motion.smile(1.5);
    this.fit = measure(this.motion.model);
    this.stand.scale.setScalar(Math.min(0.62, Math.max(0.42, this.fit.radius * 0.85)));
    this.rim.material.color.set(color);

    this.yaw = FRONT - 1.5; // くるりと回りながら出てくる
    this.settle = FRONT;
    this.tilt = TILT.start;
    this.spin = 0;
    this.swiped = false;
    this.active = true;
    this._resize();
  }

  /**
   * 顔アイコンの画像（data URL）。初めてのものはその場で撮る。
   * 用意できないとき（3Dが使えない・舞台を表示中）は null。
   */
  face(typeId, team = "player") {
    const key = `${typeId}:${team}`;
    if (this.faces.has(key)) return this.faces.get(key);
    this._prepare();
    if (!this.renderer || this.active) return null;

    this._place(characterOf(typeId, team));
    this.motion.model.rotation.y = this.motion.def.giant ? GIANT_FACE_YAW : FACE_YAW;
    const { x, y, z, side } = faceFrame(this.motion);
    const cam = this.faceCamera;
    const distance = side / 2 / Math.tan(THREE.MathUtils.degToRad(FACE_FOV / 2));
    cam.position.set(x, y + distance * 0.1, z + distance);
    cam.lookAt(x, y, z);

    this.renderer.setPixelRatio(1);
    this.renderer.setSize(FACE_SIZE, FACE_SIZE, false);
    this.stand.visible = false;
    this.renderer.render(this.scene, cam);
    this.stand.visible = true;
    const url = this.canvas.toDataURL("image/png"); // 描いた直後でないと中身が消える
    this._clear();
    this.faces.set(key, url);
    return url;
  }

  hide() {
    this.active = false;
    this._drag = null;
    this._clear();
  }

  _place(character) {
    this._clear();
    this.motion = new Motion(character);
    this.motion.update(0, this.elapsed);
    this.scene.add(this.motion.model);
  }

  _clear() {
    if (!this.motion) return;
    this.scene.remove(this.motion.model);
    this.motion.dispose();
    this.motion = null;
    // 細かい版は使い回さないので、ここで片付ける
    this.closeUp?.geometry.dispose();
    this.closeUp?.outline.dispose();
    this.closeUp = null;
  }

  // ------------------------------------------------------------------ 操作

  _bindSwipe() {
    const el = this.el;
    el.addEventListener("pointerdown", (e) => {
      if (this._drag) return; // 2本目の指は無視
      this._drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, at: e.timeStamp };
      this.swiped = false;
      this.spin = 0;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener("pointermove", (e) => {
      const d = this._drag;
      if (d?.id !== e.pointerId) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      d.far += Math.hypot(dx, dy);
      if (d.far > TAP_SLOP && !this.swiped) {
        this.swiped = true;
        this.settle = null;
        el.dataset.touched = "true"; // 回し方が分かったら、案内は消す
      }
      if (!this.swiped) return;

      this.yaw += dx * RAD_PER_PX;
      this.tilt = THREE.MathUtils.clamp(this.tilt + dy * RAD_PER_PX * 0.5, TILT.min, TILT.max);
      // 離したあとも少し回り続けるように、指の速さを覚えておく
      const dt = Math.max(1, e.timeStamp - d.at) / 1000;
      const speed = THREE.MathUtils.clamp((dx * RAD_PER_PX) / dt, -MAX_SPIN, MAX_SPIN);
      this.spin += (speed - this.spin) * 0.4;
      Object.assign(d, { x: e.clientX, y: e.clientY, at: e.timeStamp });
    });
    const end = (e) => {
      if (this._drag?.id !== e.pointerId) return;
      if (e.timeStamp - this._drag.at > 80) this.spin = 0; // 止めてから離した
      this._drag = null;
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  // ------------------------------------------------------------------ 描画

  _resize() {
    const { clientWidth: w, clientHeight: h } = this.el;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this._render();
  }

  update(dt) {
    if (!this.active) return;
    this.elapsed += dt;
    if (this.settle != null) {
      this.yaw += (this.settle - this.yaw) * (1 - Math.exp(-dt * 6));
    } else if (!this._drag) {
      this.yaw += this.spin * dt;
      this.spin *= Math.exp(-dt * 3.5);
    }
    this.motion.update(dt, this.elapsed);
    this._render();
  }

  _render() {
    this.motion.model.rotation.y = this.yaw;

    // どの向きに回しても武器や翼がはみ出さない距離まで下がる
    const { height, radius } = this.fit;
    const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const tall = (height / 2 + 0.16) / half;
    const wide = (radius + 0.05) / (half * this.camera.aspect);
    const distance = Math.max(tall, wide) + radius * 0.5;
    const middle = height / 2 - 0.03;
    this.camera.position.set(
      0,
      middle + Math.sin(this.tilt) * distance,
      Math.cos(this.tilt) * distance,
    );
    this.camera.lookAt(0, middle, 0);
    this.renderer.render(this.scene, this.camera);
  }
}

/** いまの姿勢での頂点を順に渡す。bone は、その頂点が付いている骨の番号 */
function eachVertex(model, visit) {
  model.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  const mesh = model.children.find((o) => o.isSkinnedMesh);
  mesh.skeleton.update();
  const { position, skinIndex } = mesh.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    visit(mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld), skinIndex.getX(i));
  }
}

/** 構えた姿勢での高さと、中心軸からの張り出し */
function measure(model) {
  let height = 0;
  let radius = 0;
  eachVertex(model, (p) => {
    height = Math.max(height, p.y);
    radius = Math.max(radius, Math.hypot(p.x, p.z));
  });
  return { height, radius };
}

/** 顔アイコンに入れる正方形。首の少し下（獣はあごの下）から、帽子や角のてっぺんまで */
function faceFrame({ model, rig, bones, def }) {
  const { giant } = def;
  const names = Object.keys(rig);
  const parts = (giant ? ["head", "jaw"] : ["head"]).map((name) => names.indexOf(name));
  const box = new THREE.Box3();
  eachVertex(model, (p, bone) => parts.includes(bone) && box.expandByPoint(p));
  const neck = bones.head.getWorldPosition(new THREE.Vector3()).y;
  // 長い髪やたてがみは首より下まで届くので、下端は首の高さで決める
  const bottom = def.beast ? box.min.y - 0.02 : neck - 0.07 * model.scale.y;
  const side = Math.max(box.max.y - bottom, (box.max.x - box.min.x) * (giant ? 1 : 0.92)) * 1.06;
  // 首の長い大きなコマは、頭が体よりずっと前にある。頭の位置に合わせて下がる
  return { x: (box.min.x + box.max.x) / 2, y: (box.max.y + bottom) / 2, z: giant ? (box.min.z + box.max.z) / 2 : 0, side };
}

/** 足元のやわらかい影 */
function shadeTexture() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const ctx = cv.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  g.addColorStop(0, "rgba(6,8,18,0.7)");
  g.addColorStop(1, "rgba(6,8,18,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}
