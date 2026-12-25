/**
 * 1ユニットぶんの見た目。3Dモデル・足元リング・HP/マナバーと、その演出を持つ。
 */

import * as THREE from "three";
import { characterOf } from "./characters.js";
import { Motion } from "./motion.js";
import { worldOf, COLORS } from "./scene.js";

const BAR_W = 160;
const BAR_H = 52;

const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** 盤のマスに対するキャラクターの大きさ */
const BODY_SCALE = 1.16;
/** 退場の長さ（秒）と、そのうち倒れ込みに使う割合 */
export const DEATH_TIME = 0.9;
const DEATH_FALL = 0.6;
/** 倒れ始めてから、体が床に着くまでの秒数（motion.js の倒れ込みは、割合 1/1.6 のところで寝きる） */
export const DEATH_LAND = (DEATH_TIME * DEATH_FALL) / 1.6;

/** クリック・タップの当たり判定。手足の形によらず、体をおおう筒で取る */
const HIT_GEO = new THREE.CylinderGeometry(0.34, 0.36, 1.1, 8).translate(0, 0.55, 0);
HIT_GEO.userData.shared = true;
const HIT_MAT = new THREE.MeshBasicMaterial();
const WHITE = new THREE.Color(0xffffff);

export class UnitView {
  /**
   * @param {object} unit battle.js のユニット実体
   * @param {THREE.Group} layer
   * @param {{animateSpawn?: boolean}} opts
   */
  constructor(unit, layer, { animateSpawn = true } = {}) {
    this.unit = unit;
    this.layer = layer;
    this.dead = false;
    this.removed = false;

    this.group = new THREE.Group();
    this.group.userData.unitRoot = this;
    /** 盤上の論理位置（演出オフセットを足す前の座標） */
    this.basePos = worldOf(unit.tile);
    this.group.position.copy(this.basePos);

    /** 何マス四方のコマか。体・輪・バーも、その大きさに合わせる */
    this.size = unit.tile.size ?? 1;
    const character = characterOf(unit.typeId, unit.team);
    this.def = character.def;
    const bodyScale = BODY_SCALE * this.size;
    this.height = character.height * bodyScale;
    this.motion = new Motion(character, unit.uid);
    this.model = this.motion.model;
    this.model.scale.multiplyScalar(bodyScale);
    // 相手陣を向かせる
    this.homeYaw = unit.team === "player" ? 0 : Math.PI;
    this.model.rotation.y = this.homeYaw;
    this.group.add(this.model);

    const hit = new THREE.Mesh(HIT_GEO, HIT_MAT);
    hit.visible = false; // 描かないが、レイキャストには当たる
    hit.scale.setScalar(this.size);
    this.group.add(hit);

    this.teamColor = new THREE.Color(
      unit.team === "player" ? COLORS.player : COLORS.enemy,
    );

    // 足元リング
    const ringMat = new THREE.MeshBasicMaterial({
      color: this.teamColor,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const outer = this.size / 2 - 0.08;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(outer - 0.11, outer, 40 * this.size), ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.02;
    this.ring.renderOrder = 3;
    this.group.add(this.ring);

    // ステータスバー
    this._initBar();

    layer.add(this.group);

    // アニメーション状態
    this.anim = { move: null, flash: 0, death: null, spawn: 0 };
    this.baseY = 0;
    /** ドラッグ中の持ち上げ量 */
    this.lift = 0;
    this._lastBarKey = "";
    this.selected = false;
    this.hovered = false;
    /** 控え（ベンチ）にいるか。小さく・くすんだ表示にする */
    this.benched = false;
    this.scaleTarget = 1;

    if (animateSpawn) {
      this.group.scale.setScalar(0.01);
      this.anim.spawn = 0.001;
    } else {
      this.anim.spawn = null;
      this.group.scale.setScalar(1);
    }
  }

  /** 控えに置かれているかを設定する */
  setBenched(on) {
    this.benched = on;
    this.scaleTarget = on ? 0.78 : 1;
    // 控えではこちらを向いて待つ。盤に出すと相手陣へ向き直る
    this.targetYaw = on ? Math.PI : this.homeYaw;
  }

  // ------------------------------------------------------------------ バー

  _initBar() {
    const cv = document.createElement("canvas");
    cv.width = BAR_W;
    cv.height = BAR_H;
    this.barCanvas = cv;
    this.barCtx = cv.getContext("2d");

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    this.barTexture = tex;

    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }),
    );
    const wide = this.size > 1 ? 1.2 + this.size * 0.3 : 1;
    sprite.scale.set(0.96 * wide, 0.312 * wide, 1);
    sprite.position.y = this.height + (this.def.giant ? 0.05 : 0.2 * wide);
    sprite.renderOrder = 10;
    this.barSprite = sprite;
    this.group.add(sprite);

    this.drawBar();
  }

  drawBar() {
    const u = this.unit;
    this.barSprite.visible = !this.benched && !this.dead;
    const hpR = Math.max(0, u.hp / u.maxHp);
    const shR = Math.min(1, u.shield / u.maxHp);
    const mpR = u.manaMax > 0 ? Math.min(1, u.mana / u.manaMax) : 0;

    // 変化がなければ描き直さない
    const k = `${hpR.toFixed(3)}|${shR.toFixed(3)}|${mpR.toFixed(3)}|${u.star}`;
    if (k === this._lastBarKey) return;
    this._lastBarKey = k;

    const ctx = this.barCtx;
    ctx.clearRect(0, 0, BAR_W, BAR_H);

    const ally = u.team === "player";
    const pad = 6;
    const w = BAR_W - pad * 2;

    // ★
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#f5c451";
    ctx.shadowColor = "rgba(0,0,0,0.9)";
    ctx.shadowBlur = 3;
    ctx.fillText("★".repeat(u.star), pad, 0);
    ctx.shadowBlur = 0;

    // HP。シールドは、残りHPの先に白く継ぎ足す。
    // 残りわずかでも、とがった端に隠れて倒れたように見えないだけの幅は塗る
    const hpW = hpR > 0 ? Math.max(0.07, hpR) : 0;
    drawGauge(ctx, pad, 17, w, 15, 2.2, [
      [hpW, ...(ally ? ["#8df5b1", "#22b45c"] : ["#ffa3a3", "#dc343c"])],
      [Math.min(1, hpW + shR), "#ffffff", "#cfdcf5"],
    ]);
    // マナ。満ちると金色に変わる
    drawGauge(ctx, pad, 36, w, 9, 1.4, [
      [mpR, ...(mpR >= 1 ? ["#fff3b0", "#f5bd3c"] : ["#8fd0ff", "#3f7cf0"])],
    ]);

    this.barTexture.needsUpdate = true;
  }

  // ------------------------------------------------------------------ 演出

  /** 盤上の移動 */
  moveTo(from, to, { arc = 0.18, duration = 0.28 } = {}) {
    const a = worldOf(from);
    const b = worldOf(to);
    this.anim.move = { a, b, t: 0, duration, arc };
    this.faceTowards(b.clone().sub(a));
  }

  /** 補間なしで即座にマスへ置く（配置フェーズ用） */
  snapTo(tile) {
    this.anim.move = null;
    this.baseY = 0;
    this.basePos.copy(worldOf(tile));
    this.group.position.copy(this.basePos);
  }

  /** 指定方向を向く（+Z 基準） */
  faceTowards(dir) {
    if (dir.lengthSq() < 1e-5) return;
    const yaw = Math.atan2(dir.x, dir.z);
    // 長い体を斜めに向けると、占めるマスからはみ出す。体は前後左右へ向け、残りは首で狙う
    this.targetYaw = this.def.giant ? Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2) : yaw;
    this.motion.aim = yaw - this.targetYaw;
  }

  faceTile(tile) {
    const d = worldOf(tile).sub(this.group.position);
    d.y = 0;
    this.faceTowards(d);
  }

  /** 次の攻撃に向けて振りかぶる（remaining 秒後に当たる） */
  windUp(tile, remaining, interval) {
    this.motion.windUp(remaining, interval);
    this.faceTile(tile);
  }

  /** 攻撃を当てる。返り値は、右から振ったかどうか */
  strike(tile, interval) {
    this.faceTile(tile);
    return this.motion.strike(interval);
  }

  castSkill(tile) {
    if (tile) this.faceTile(tile);
    this.motion.castSkill();
  }

  /** スキルの跳躍。着地に合わせて振り下ろす */
  leapTo(from, to, opts) {
    this.moveTo(from, to, opts);
    this.motion.landIn(opts.duration);
  }

  stun(seconds) {
    this.motion.stun(seconds);
  }

  cheer() {
    if (!this.dead) this.motion.cheering = true;
  }

  /** 被弾フラッシュ */
  flash(strength = 1) {
    this.anim.flash = Math.max(this.anim.flash, 0.16 * strength);
    this.motion.hurt();
  }

  /** スキル発動などの発光パルス */
  pulse(color = 0xffd76a) {
    this.pulseColor = new THREE.Color(color);
    this.anim.flash = 0.4;
  }

  setSelected(on) {
    this.selected = on;
  }

  setHovered(on) {
    this.hovered = on;
  }

  die() {
    if (this.dead) return;
    this.dead = true;
    this.anim.death = 0;
    this.barSprite.visible = false;
  }

  dispose() {
    this.layer.remove(this.group);
    this.group.traverse((o) => {
      if (o.isMesh || o.isSprite) {
        // コマ種で共有しているジオメトリは残す
        if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
        if (o.material !== HIT_MAT) o.material?.dispose?.();
      }
    });
    this.barTexture.dispose();
    this.motion.dispose();
    this.removed = true;
  }

  // ------------------------------------------------------------------ 更新

  update(dt, elapsed) {
    const a = this.anim;

    // 登場
    if (a.spawn !== null && a.spawn < 1 && !this.dead) {
      a.spawn = Math.min(1, a.spawn + dt / 0.35);
      const k = easeOutCubic(a.spawn);
      this.group.scale.setScalar(this.scaleTarget * k * (1 + 0.12 * (1 - k)));
      if (a.spawn >= 1) a.spawn = null;
    } else if (a.spawn === null && !this.dead) {
      // 出撃/控えの切り替えでなめらかに大きさを変える
      const cur = this.group.scale.x;
      if (Math.abs(cur - this.scaleTarget) > 0.002) {
        this.group.scale.setScalar(cur + (this.scaleTarget - cur) * Math.min(1, dt * 10));
      }
    }

    // 死亡。倒れ込んでから、縮んで消える
    if (a.death !== null) {
      a.death += dt / DEATH_TIME;
      const t = Math.min(1, a.death);
      const vanish = Math.max(0, (t - DEATH_FALL) / (1 - DEATH_FALL));
      this.group.scale.setScalar(this.scaleTarget * Math.max(0.01, 1 - vanish * vanish));
      this.ring.material.opacity = 0.55 * (1 - t);
      this.motion.material.emissive.setScalar(0);
      this.motion.update(dt, elapsed, { fall: Math.min(1, t / DEATH_FALL) });
      if (t >= 1 && !this.removed) this.dispose();
      return;
    }

    // 移動（論理位置 basePos を更新する）
    let walk = null;
    if (a.move) {
      a.move.t += dt;
      const t = Math.min(1, a.move.t / a.move.duration);
      this.basePos.lerpVectors(a.move.a, a.move.b, easeInOutQuad(t));
      this.baseY = Math.sin(t * Math.PI) * a.move.arc;
      walk = { phase: t, leap: a.move.arc > 0.4 };
      if (t >= 1) {
        a.move = null;
        this.baseY = 0;
      }
    }

    // つままれているあいだは、宙で足をばたつかせる
    if (this.lift > 0) walk = { phase: (elapsed * 1.6) % 1, leap: false };

    this.group.position.copy(this.basePos);
    this.group.position.y += this.baseY + this.lift;

    // 向き
    if (this.targetYaw !== undefined) {
      const cur = this.model.rotation.y;
      let diff = this.targetYaw - cur;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.model.rotation.y = cur + diff * Math.min(1, dt * 12);
    }

    // フラッシュ
    const glow = this.motion.material.emissive;
    if (a.flash > 0) {
      a.flash = Math.max(0, a.flash - dt);
      // スキルの光は長く続くので、被弾の点滅より弱くする
      // 大きな体は画面を広く占め、一度に何人からも殴られる。同じ強さで光らせるとちらつく
      const strength = (this.pulseColor ? 0.2 : 0.42) * (this.def.giant ? 0.35 : 1);
      glow.copy(this.pulseColor ?? WHITE).multiplyScalar(Math.min(1, a.flash / 0.16) * strength);
      if (a.flash === 0) {
        this.pulseColor = null;
        glow.setScalar(0);
      }
    }

    this.motion.update(dt, elapsed, { walk });

    // リング（選択・ホバー・マナ満タンで強調）
    const manaFull = !this.benched && this.unit.mana >= this.unit.manaMax;
    let ringOpacity = this.benched ? 0.22 : 0.45;
    if (manaFull) ringOpacity = 0.55 + Math.sin(elapsed * 8) * 0.35;
    if (this.hovered) ringOpacity = Math.max(ringOpacity, 0.8);
    if (this.selected) ringOpacity = 0.7 + Math.sin(elapsed * 6) * 0.3;
    this.ring.material.opacity = ringOpacity;
    this.ring.material.color.copy(
      manaFull
        ? new THREE.Color(0xffe27a)
        : this.benched
          ? new THREE.Color(0x8fa0bd)
          : this.teamColor,
    );
    const ringScale = this.selected ? 1.12 + Math.sin(elapsed * 6) * 0.05 : 1;
    this.ring.scale.setScalar(ringScale);

    this.drawBar();
  }

  /** 現在のワールド座標（エフェクトの発射位置に使う） */
  worldPos(height = 0.5) {
    return new THREE.Vector3(
      this.group.position.x,
      this.group.position.y + height,
      this.group.position.z,
    );
  }

  /** 胸から頭のあたり。弾の当たる高さ・数字の出る高さの基準 */
  get chestHeight() {
    return this.height * 0.6;
  }

  /** 頭上のバーまで含めた、てっぺんの高さ */
  get topHeight() {
    return this.barSprite.position.y + this.barSprite.scale.y / 2;
  }

  /** 弾の出る場所（弓・杖の先・銃口など） */
  muzzle() {
    const { muzzle } = this.def;
    return muzzle ? this.motion.pointOn(...muzzle) : this.worldPos(this.chestHeight);
  }

  /** 体の向き（+Z 基準の角度）。振り向き途中なら、向き終わる先 */
  get yaw() {
    return (this.targetYaw ?? this.model.rotation.y) + this.motion.aim;
  }
}

/**
 * 頭上のバー。画面のバー（styles.css の .gauge）と同じ、両端のとがった金縁の形。
 * 小さく映るので、つやは上下2色の塗り分けだけで出す。
 * @param {[to:number, light:string, dark:string][]} parts 左から順に、どこまで（0〜1）を何色で塗るか
 */
function drawGauge(ctx, x, y, w, h, gold, parts) {
  const cap = h / 2;
  ctx.beginPath();
  ctx.moveTo(x + cap, y);
  ctx.lineTo(x + w - cap, y);
  ctx.lineTo(x + w, y + cap);
  ctx.lineTo(x + w - cap, y + h);
  ctx.lineTo(x + cap, y + h);
  ctx.lineTo(x, y + cap);
  ctx.closePath();

  ctx.lineJoin = "round";
  ctx.lineWidth = gold + 4;
  ctx.strokeStyle = "#1c0c24";
  ctx.stroke();
  ctx.fillStyle = "#241440";
  ctx.fill();

  ctx.save();
  ctx.clip();
  let from = 0;
  for (const [to, light, dark] of parts) {
    if (to <= from) continue;
    ctx.fillStyle = dark;
    ctx.fillRect(x + w * from, y, w * (to - from), h);
    ctx.fillStyle = light;
    ctx.fillRect(x + w * from, y, w * (to - from), h * 0.45);
    from = to;
  }
  ctx.restore();

  ctx.lineWidth = gold;
  ctx.strokeStyle = "#ffd873";
  ctx.stroke();
}
