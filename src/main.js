/**
 * エントリポイント。
 * ゲーム進行（Game）・戦闘（BattleEngine）・描画（Stage/UnitView/Effects）・UI（Hud）を繋ぐ。
 */

import * as THREE from "three";
import { createStage, worldOf, COLORS } from "./render/scene.js";
import { UnitView, DEATH_TIME, DEATH_LAND } from "./render/unitView.js";
import { prepareCharacters } from "./render/characters.js";
import { Effects } from "./render/effects.js";
import * as fx from "./render/attackEffects.js";
import { Showcase } from "./render/showcase.js";
import { createTitle } from "./render/title.js";
import { BattleEngine, createUnit } from "./core/battle.js";
import { Game, Phase } from "./core/game.js";
import { DamageType, UNIT_TYPES } from "./core/units.js";
import { FRAGILE, TUTORIAL } from "./core/tutorial.js";
import { PlacementController, isDeployTile } from "./input/placement.js";
import { PLAYER_ROWS, covers, isBenchTile } from "./core/board.js";
import { activeTraits } from "./core/traits.js";

import { scoreRun } from "./core/points.js";
import { Sound } from "./audio/sound.js";

import { Hud } from "./ui/hud.js";
import { Verdict } from "./ui/verdict.js";
import { Loading, loadFonts } from "./ui/loading.js";
import { installPlates } from "./ui/plates.js";
import { startTutorial } from "./tutorial.js";

const SPEEDS = [1, 1.5, 2, 3];

const DAMAGE_COLOR = {
  [DamageType.PHYSICAL]: "#ffd08a",
  [DamageType.MAGIC]: "#d9a8ff",
  [DamageType.TRUE]: "#ffffff",
};

installPlates();
const loading = new Loading(document.getElementById("loading"));
const fontsReady = loadFonts(); // 盤の組み立てと並行して読み込む

/** 起動に失敗したら、読み込み中のまま止まって見えないようにエラー表示へ切り替える */
function failLoading(err) {
  loading.fail();
  throw err;
}

const stage = await createStage(document.getElementById("stage"), (ratio, label) =>
  loading.report(0.1 + ratio * 0.45, label),
).catch(failLoading);
const title = await createTitle(stage.renderer, (ratio) =>
  loading.report(0.55 + ratio * 0.25, "コマを並べています"),
).catch(failLoading);
const effects = new Effects(stage.fxLayer, stage.camera);
const game = new Game();

/** @type {Map<number, UnitView>} */
const views = new Map();
/** @type {BattleEngine|null} */
let engine = null;
let wave = null;
let phase = Phase.SELECT;
let speedIndex = 0;
let elapsed = 0;
let selectedUid = null;
let inspectorTimer = 0;
let busy = false; // オーバーレイ表示中などの入力ロック
let slowMotion = false; // 決着の瞬間だけ、ゆっくり見せる
let paused = false; // オプションを開いているあいだは、戦いを止める
const verdict = new Verdict();
/** ランが終わった（ゲームオーバー）ことをホームのループへ伝える */
let endRun = null;
/** チュートリアルの案内役。ふだんのランでは null */
let tutorial = null;

// ------------------------------------------------------------------ UI 初期化

const sound = new Sound();
// タイトルに着いたらすぐ鳴らせるように、曲は読み込みの間に作り始める
sound.prepare();
const showcase = new Showcase();

const hud = new Hud({
  onStart: () => beginBattle(),
  onSpeedToggle: () => cycleSpeed(),
  onHelp: () => hud.showHelp(),
  onOptions: () => openOptions(),
  onShop: () => openShop(),
  onEnemyInfo: () => hud.showEnemyInfo(wave),
  onBenchToggle: () => toggleBench(),
  sound,
  showcase,
});

/** 兵舎を開く。買った/売ったぶんは即座に盤へ反映する */
async function openShop({ first = false } = {}) {
  if (busy || (phase !== Phase.PREP && !first)) return;
  sound.music("shop");
  busy = true;
  placement.setActive(false);
  await hud.showShop(game, {
    first,
    onChange: () => {
      // 所持ユニットが変わったので盤の見た目を作り直す
      setupPrep();
      hud.setStats(game);
    },
  });
  busy = false;
  if (phase === Phase.PREP) {
    placement.setActive(true);
    refreshPrepUI();
  }
}

/** オプションを開く。閉じるまで、戦いも盤の動きも止めておく */
async function openOptions() {
  if (busy) return;
  busy = paused = true;
  await hud.showOptions();
  busy = paused = false;
}

const placement = new PlacementController(stage, {
  canPlace: () => phase === Phase.PREP,
  onSelect: (view) => selectUnit(view),
  onPlace: (view, tile) => placeUnit(view, tile),
  onPickedChange: () => refreshPrepUI(),
});

/**
 * 選んでいるコマを 盤 ⇄ 控え で入れ替える。
 * 控え列は縦画面だと細い帯にしかならず狙いにくいので、
 * 確実に押せるボタンからも同じことをできるようにしておく。
 */
function toggleBench() {
  const view = placement.picked;
  const entry = view?.squadEntry;
  if (!entry) return;
  const res = entry.onBoard ? game.unfield(entry) : game.field(entry);
  if (!res.ok) {
    hud.toast(res.reason);
    sound.sfx("error");
    return;
  }
  sound.sfx("place");
  view.unit.tile = { ...entry.tile };
  view.snapTo(entry.tile);
  view.setBenched(!entry.onBoard);
  placement.clearPicked();
  refreshPrepUI();
}

window.addEventListener("keydown", (e) => {
  if (e.code !== "Space") return;
  e.preventDefault();
  if (busy) return;
  if (phase === Phase.PREP) beginBattle();
  else if (phase === Phase.BATTLE) cycleSpeed();
});

function cycleSpeed() {
  speedIndex = (speedIndex + 1) % SPEEDS.length;
  hud.setSpeedLabel(SPEEDS[speedIndex]);
}

function selectUnit(view) {
  selectedUid = view?.unit.uid ?? null;
  for (const v of views.values()) v.setSelected(v.unit.uid === selectedUid);
  hud.showInspector(view?.unit ?? null);
}

// ------------------------------------------------------------- ラウンド構築

function clearBoard() {
  for (const v of views.values()) v.dispose();
  views.clear();
  effects.clear();
  selectedUid = null;
  hud.showInspector(null);
}

/**
 * 準備フェーズの見た目を作る。
 * この時点では戦闘は始まっていないので engine は作らず、
 * 所持ユニット（盤＋控え）と敵のプレビューをビューとして並べるだけ。
 */
function setupPrep() {
  clearBoard();
  // ビューを作り直すので、タップで選んでいた参照は捨てる
  placement.clearPicked();
  engine = null;
  hud.setFoe(wave);

  for (const entry of game.roster) {
    const u = createUnit({
      typeId: entry.typeId,
      team: "player",
      tile: entry.tile,
      star: entry.star,
    });
    const view = new UnitView(u, stage.unitLayer);
    view.squadEntry = entry;
    view.setBenched(!entry.onBoard);
    views.set(u.uid, view);
  }

  for (const e of wave.units) {
    const u = createUnit({
      typeId: e.typeId,
      team: "enemy",
      tile: e.tile,
      star: e.star,
      power: wave.power,
    });
    views.set(u.uid, new UnitView(u, stage.unitLayer));
  }

  // 背の高いボスは、頭と体力バーが上の情報欄に隠れないところまでカメラを引く
  const giant = [...views.values()].find((v) => v.def.giant);
  stage.setHeadroom(giant ? { at: giant.worldPos(giant.topHeight), px: () => hud.topbarBottom } : null);
}

/**
 * 出撃メンバーで戦闘を組み立てる。
 * 準備フェーズのビューは捨てて作り直すが、位置は同じなので
 * 登場アニメーションを省けば見た目は連続して見える。
 */
function buildBattle() {
  clearBoard();

  const fielded = game.squad;
  const playerUnits = fielded.map((s) =>
    createUnit({ typeId: s.typeId, team: "player", tile: s.tile, star: s.star }),
  );
  const enemyUnits = wave.units.map((u) =>
    createUnit({
      typeId: u.typeId,
      team: "enemy",
      tile: u.tile,
      star: u.star,
      power: wave.power,
    }),
  );

  engine = new BattleEngine({
    units: [...playerUnits, ...enemyUnits],
    onEvent: handleEvent,
    traitBonus: game.traitBonus,
  });

  for (const u of engine.units) {
    views.set(u.uid, new UnitView(u, stage.unitLayer, { animateSpawn: false }));
  }
  playerUnits.forEach((u, i) => {
    views.get(u.uid).squadEntry = fielded[i];
  });
}

/**
 * 作戦を1つ選ばせる。
 * ラン開始時と、区切りのラウンド（openings.js の OPENING_ROUNDS）で呼ぶ。
 */
async function pickOpening({ first = false } = {}) {
  // いまの編成と発動中の特性を渡す。噛み合う作戦を選べるようにするため
  const squad = game.squad;
  const chosen = await hud.showOpeningSelect({
    first,
    choices: game.drawOpeningChoices(),
    taken: game.openings,
    rerollsLeft: game.openingRerolls,
    onReroll: () => game.rerollOpeningChoices(),
    squad,
    traits: activeTraits(
      squad.map((u) => ({ typeId: u.typeId, def: UNIT_TYPES[u.typeId] })),
      game.traitBonus,
    ),
  });
  game.addOpening(chosen);
  hud.setOpenings(game.openings);
  hud.setStats(game);
  return chosen;
}

async function enterPrep() {
  phase = Phase.PREP;
  game.phase = Phase.PREP;
  sound.music("shop");

  // 区切りのラウンドに来ていたら、盤を組む前に作戦を1つ足す
  let added = null;
  if (game.needsOpening) {
    busy = true;
    added = await pickOpening();
    busy = false;
  }

  wave = game.buildEnemyWave();
  setupPrep();
  hud.setPhase(phase);
  hud.clearLog();
  // ログは clearLog のあとに出す（先に出すと消えてしまう）
  if (added) hud.log(`<em>作戦</em> — <b class="ally">${added.name}</b> を選んだ`);
  refreshPrepUI();
  placement.setActive(true);
  if (wave.boss) hud.announce("ボス戦", "danger");
  else hud.announce(`ラウンド ${game.round}`, "info");
}

/**
 * ドラッグで配置する。
 * 盤 ⇄ 控え列をまたぐと出撃/待機が切り替わり、コスト上限のチェックが入る。
 * 味方が居るマスに落とした場合は入れ替え。
 */
function placeUnit(view, tile) {
  const entry = view.squadEntry;
  if (!isDeployTile(tile) || !entry) {
    view.snapTo(view.unit.tile);
    return;
  }

  const toBench = isBenchTile(tile);
  const occupant = [...views.values()].find(
    (v) =>
      v !== view &&
      v.unit.alive &&
      covers(v.unit.tile, tile.c, tile.r),
  );
  if (occupant && occupant.unit.team !== "player") {
    view.snapTo(view.unit.tile);
    return;
  }
  const other = occupant?.squadEntry ?? null;
  const from = { ...entry.tile };

  if (toBench === !entry.onBoard) {
    // 同じ領域内での移動。相手が居ればマスを交換するだけ
    if (other) {
      other.tile = from;
      occupant.unit.tile = { ...from };
      occupant.snapTo(from);
    }
    entry.tile = { c: tile.c, r: tile.r };
  } else if (toBench) {
    // 盤 → 控え。入れ替え相手が控えに居るならその相手を盤へ
    game.unfield(entry, tile);
    if (other && !other.onBoard) {
      game.field(other, from);
      occupant.unit.tile = { ...from };
      occupant.snapTo(from);
      occupant.setBenched(false);
    }
  } else {
    // 控え → 盤。コストと人数の上限を満たすか確認する
    if (other?.onBoard) game.unfield(other, from); // 先に相手を控えへ退避
    const check = game.canField(entry);
    if (!check.ok) {
      if (other?.onBoard === false && other.tile.r === from.r) game.field(other, tile);
      view.snapTo(view.unit.tile);
      hud.toast(check.reason);
      refreshPrepUI();
      return;
    }
    game.field(entry, tile);
    if (other) {
      occupant.unit.tile = { ...other.tile };
      occupant.snapTo(other.tile);
      occupant.setBenched(!other.onBoard);
    }
  }

  view.unit.tile = { c: tile.c, r: tile.r };
  view.snapTo(tile);
  view.setBenched(!entry.onBoard);
  sound.sfx("place");
  refreshPrepUI();
}

/** ゴールド・レベル・特性の表示とバトル開始ボタンの状態を更新する */
function refreshPrepUI() {
  hud.setStats(game);
  // 盤に出ているユニットから、いま効いている特性を出す
  hud.setTraits(
    activeTraits(
      game.squad.map((u) => ({ typeId: u.typeId, def: UNIT_TYPES[u.typeId] })),
      game.traitBonus,
    ),
  );
  const fielded = game.squad.length;
  const picked = placement?.picked?.squadEntry ?? null;
  hud.setBenchToggle(
    picked ? { onBoard: picked.onBoard, name: UNIT_TYPES[picked.typeId].name } : null,
  );
  hud.setActionBar({
    visible: phase === Phase.PREP,
    label: "バトル開始",
    disabled: fielded === 0,
    hint:
      `${wave?.boss ? "ボス" : "次の相手"}は <button type="button" class="hintbtn" data-act="enemyInfo">` +
      `${wave?.name ?? "?"}（★${wave?.star ?? 1}）</button> ／ ` +
      `出撃 <b>${fielded}</b>/${game.maxUnits}体（レベル${game.level}）` +
      (fielded === 0 ? ' — <b style="color:#ff6b6b">1体以上を盤に出そう</b>' : ""),
  });
}

function beginBattle() {
  if (phase !== Phase.PREP || busy) return;
  if (game.squad.length === 0) {
    hud.toast("盤に1体以上を出してください");
    return;
  }
  buildBattle();
  phase = Phase.BATTLE;
  game.phase = Phase.BATTLE;
  placement.setActive(false);
  stage.clearHighlights();
  sound.sfx("battleStart");
  sound.music("battle");
  hud.setPhase(phase);
  hud.setActionBar({ visible: false });
  hud.log(`<em>ラウンド ${game.round}</em> — 対 <b class="enemy">${wave.name}</b>`);
  hud.announce("BATTLE!", "danger");
  hud.setTraits(engine.traits.get("player") ?? []);

  for (const a of engine.traits.get("player") ?? []) {
    if (a.tier) {
      hud.log(`<em>${a.trait.name} ${a.count}</em> — ${a.tier.text}`);
    }
  }

  for (const v of views.values()) {
    const enemies = engine.units.filter((u) => u.alive && u.team !== v.unit.team);
    if (enemies.length) v.faceTile(enemies[0].tile);
  }
}

// ------------------------------------------------------------- 戦闘イベント

function viewOf(unit) {
  return views.get(unit.uid) ?? null;
}

function headPos(unit, extra = 0.25) {
  const v = viewOf(unit);
  if (v) return v.worldPos(v.chestHeight + extra);
  return worldOf(unit.tile, 1);
}

/** 戦闘の音を、盤の上の位置に合わせて鳴らす。delay は戦闘の時間での秒数（早送りに合わせて縮む） */
function hear(unit, part, delay = 0, where = unit.tile) {
  // 味方が倒れたときは低く鳴らして、画面を見ていなくても分かるようにする
  const low = unit.team === "player" && (part === "fall" || part === "drop");
  effects.after(delay, () => sound.strike(unit.typeId, part, { pan: worldOf(where).x / 4, low }));
}

function handleEvent(type, p) {
  switch (type) {
    case "move": {
      const v = viewOf(p.unit);
      if (!v) break;
      // 跳躍系の移動パターンは大きく弧を描く
      const isLeap = p.unit.def.move.kind === "jump";
      const { giant } = v.def;
      const duration = Math.min(giant ? 0.6 : 0.34, p.unit.moveInterval * 0.6);
      v.moveTo(p.from, p.to, { arc: isLeap ? 0.55 : giant ? 0.05 : 0.16, duration });
      if (giant) effects.after(duration * 0.9, () => fx.stomp(effects, v));
      break;
    }

    case "leap": {
      const v = viewOf(p.unit);
      v?.leapTo(p.from, p.to, {
        arc: p.high ? 1.8 : 1.1,
        duration: p.high ? 0.46 : 0.34,
      });
      break;
    }

    case "attack": {
      const v = viewOf(p.unit);
      if (!v) break;
      const fromRight = v.strike(p.target.tile, 1 / engine.effectiveAttackSpeed(p.unit));
      const to = headPos(p.target, 0);
      hear(p.unit, "swing");
      hear(p.unit, "hit", v.def.shot ? 0.16 : 0.05, p.target.tile);
      if (v.def.shot) fx.shoot(effects, v, to);
      else fx.swing(effects, v, to, fromRight); // 軌跡は、当たる瞬間に出す
      break;
    }

    case "damage": {
      const { unit, amount, type, delay } = p;
      // 倒れるのは、最後の一撃が届いてから
      const hitView = viewOf(unit);
      if (hitView) hitView.hitDelay = delay ?? 0;
      effects.after(delay ?? 0, () => {
        const v = viewOf(unit);
        v?.flash(type === DamageType.MAGIC ? 1.2 : 1);
        // スキルに巻き込まれた全員に、攻撃した側の印を付ける
        const by = p.skill && viewOf(p.source);
        if (by && unit !== p.source) fx.land(effects, by.def, p.source.typeId, headPos(unit, 0), 0.75, { skill: true });
        // 大きなコマには一度に何人もの数字が出るので、体の上へ散らす
        const wide = (unit.tile.size ?? 1) > 1;
        effects.floatingText(headPos(unit, wide ? -0.3 : 0.34), String(amount), DAMAGE_COLOR[type] ?? "#fff", {
          scale: amount > 200 ? 0.78 : 0.6,
          spread: wide ? 3 : 1,
          rise: wide ? 0.7 : 1.1,
        });
      });
      break;
    }

    case "heal": {
      effects.floatingText(headPos(p.unit, 0.34), `+${p.amount}`, "#7ef2a8", { scale: 0.55 });
      const v = viewOf(p.unit);
      if (v) fx.heal(effects, v);
      hear(p.unit, "heal");
      break;
    }

    case "shield": {
      effects.floatingText(headPos(p.unit, 0.34), `+${p.amount}`, "#a9ccff", { scale: 0.55 });
      const v = viewOf(p.unit);
      if (v) fx.shield(effects, v);
      break;
    }

    case "death": {
      const v = viewOf(p.unit);
      if (v) {
        const area = { ...p.unit.tile };
        effects.after(v.hitDelay ?? 0, () => {
          v.die();
          effects.after(DEATH_TIME * 0.72, () => effects.poof(area));
          hear(p.unit, "fall", 0, area);
          hear(p.unit, "drop", DEATH_LAND, area);
          hear(p.unit, "poof", DEATH_TIME * 0.72, area);
        });
        if (v.unit.uid === selectedUid) {
          selectedUid = null;
          hud.showInspector(null);
        }
      }
      break;
    }

    case "skill": {
      hear(p.unit, "cast");
      const v = viewOf(p.unit);
      if (v) {
        v.pulse(0xffe27a);
        v.castSkill(p.target?.tile);
        fx.cast(effects, v);
        // 背の高いコマは、技の名前が頭上の体力バーに重ならないところで止める
        const { giant } = v.def;
        effects.floatingText(headPos(p.unit, giant ? 0.3 : 0.6), p.name, "#ffe27a", {
          scale: giant ? 0.85 : 0.5,
          rise: giant ? 0.15 : 0.6,
          spread: giant ? 0.3 : 1,
          front: true,
          life: 1.1,
        });
      }
      break;
    }

    // スキルが炸裂した
    case "impact": {
      const v = viewOf(p.unit);
      if (v) fx.burst(effects, v, p.tile, p.delay);
      hear(p.unit, "skill", p.delay, p.tile);
      break;
    }

    // 強化・回復・弱体などを受けた
    case "bless": {
      const v = viewOf(p.unit);
      if (v) {
        v.pulse(fx.tintOf(p.by));
        fx.bless(effects, p.by, v);
      }
      break;
    }

    // 召喚でユニットが増えた
    case "spawn": {
      const view = new UnitView(p.unit, stage.unitLayer);
      views.set(p.unit.uid, view);
      hud.log(`${p.owner.team === "player" ? '<b class="ally">' : '<b class="enemy">'}${p.owner.def.name}</b> が <em>${p.unit.def.name}</em> を召喚`);
      break;
    }

    // 行動不能
    case "stun": {
      const v = viewOf(p.unit);
      if (v) {
        v.pulse(0xb08aff);
        v.stun(p.duration);
        fx.stunned(effects, v);
        effects.floatingText(headPos(p.unit, 0.5), "スタン", "#c9a8ff", {
          scale: 0.44,
          rise: 0.5,
          life: 0.9,
        });
      }
      break;
    }

    // 弓兵の追加の矢
    case "arrow": {
      const v = viewOf(p.unit);
      if (!v) break;
      const to = headPos(p.target, 0);
      effects.after(p.delay, () => fx.shoot(effects, v, to, { duration: 0.1, mark: false })); // 印はダメージのほうで出す
      hear(p.unit, "swing", p.delay);
      hear(p.unit, "hit", p.delay + 0.1, p.target.tile);
      break;
    }

    // 狙撃手の一撃
    case "snipe": {
      const v = viewOf(p.unit);
      if (!v) break;
      v.faceTile(p.target.tile);
      fx.snipe(effects, v, headPos(p.target, 0), p.delay);
      hear(p.unit, "skill", p.delay - 0.05);
      break;
    }

    // ドラゴンのブレス
    case "breath": {
      const v = viewOf(p.unit);
      if (!v) break;
      v.faceTowards(new THREE.Vector3(p.dir.dc, 0, p.dir.dr));
      fx.breath(effects, v, p.dir, p.reach, p.delay);
      hear(p.unit, "skill", p.delay * 0.5);
      break;
    }

    // 重装兵の突き（貫通ライン）
    case "thrust": {
      const v = viewOf(p.unit);
      if (!v) break;
      fx.pierce(effects, v, p.target.tile, p.dir);
      hear(p.unit, "skill");
      break;
    }

    case "manaFull":
      break;

    case "log":
      hud.log(p.html);
      break;

    case "announce":
      hud.announce(p.text, p.tone);
      break;

    case "end":
      onBattleEnd(p.winner);
      break;

    default:
      break;
  }
}

// ---------------------------------------------------------------- 決着処理

async function onBattleEnd(winner) {
  if (busy) return;
  busy = true;
  phase = Phase.RESULT;
  game.phase = Phase.RESULT;
  hud.setPhase(phase);

  const win = winner === "player";
  const { round } = game; // いま戦ったラウンド。勝つと applyResult で次へ進む
  sound.music(null);
  hud.log(win ? "<em>勝利!</em>" : "<em>敗北…</em>");

  // とどめの一撃をスローで見せてから、結果を出す
  slowMotion = true;
  await wait(450);
  slowMotion = false;

  const mvp = pickMvp();
  const outcome = game.applyResult(winner);
  // 勝った側は勝どきを上げる
  for (const v of views.values()) if (v.unit.team === winner) v.cheer();
  sound.sfx(win ? "win" : "lose");
  await verdict.play({ win, round, streak: game.streak, life: game.life });

  const income = game.grantIncome(win);
  hud.setStats(game);

  if (game.lesson && round === game.lesson.rounds && win) {
    game.finishLesson();
    sound.sfx("levelup");
    const next = await hud.showTutorialClear();
    closeRun({ gained: 0, next });
    return;
  }

  if (outcome === "gameover") {
    // ラウンド数と最後の編成をポイントに換算して、ホームへ持ち帰る
    const earned = scoreRun({
      round: game.round,
      roster: game.roster,
      newBest: game.newBest,
    });
    const points = game.addPoints(earned.total);
    sound.sfx("gameover");
    await hud.showGameOver({ round: game.round, best: game.best, earned, points });
    closeRun({ gained: earned.total });
    return;
  }

  const res = await hud.showRoundResult({
    win,
    round,
    enemyName: wave.name,
    mvp,
    life: game.life,
    income,
    gold: game.gold,
    level: game.level,
  });

  busy = false;
  await enterPrep();
  if (res.action === "shop") await openShop();
}

/** ランを片付けて、ホームのループへ返す */
function closeRun(result) {
  tutorial?.stop();
  tutorial = null;
  phase = Phase.SELECT;
  engine = null;
  game.reset();
  hud.setPhase(phase);
  hud.setStats(game);
  hud.setOpenings([]);
  hud.setTraits([]);
  hud.setActionBar({ visible: false });
  busy = false;
  endRun?.(result);
}

/** チュートリアルを途中でやめる。案内役が出ているのは画面が人の操作を待っている間だけなので、そのまま片付けられる */
function quitTutorial() {
  hud.closeOverlay();
  placement.setActive(false);
  closeRun({ gained: 0 });
}

function pickMvp() {
  const allies = engine.units.filter((u) => u.team === "player");
  if (!allies.length) return null;
  const top = allies.reduce((a, b) => (b.damageDealt > a.damageDealt ? b : a));
  if (top.damageDealt <= 0) return null;
  const stars = top.star > 1 ? "★".repeat(top.star) : "";
  return { name: `${top.def.name}${stars}`, damage: Math.round(top.damageDealt) };
}

/** チュートリアル。作戦は選ばず、決め打ちの品揃えと相手で2ラウンドだけ戦う */
async function startLesson() {
  game.reset(TUTORIAL);
  hud.setStats(game);
  hud.setOpenings([]);
  phase = Phase.SELECT;
  hud.setPhase(phase);
  hud.setActionBar({ visible: false });
  placement.setActive(false);

  wave = game.buildEnemyWave();
  setupPrep();
  tutorial = startTutorial({
    game,
    hud,
    stage,
    placement,
    viewOf: (typeId) => [...views.values()].find((v) => v.squadEntry?.typeId === typeId),
    phase: () => phase,
    busy: () => busy,
    onQuit: quitTutorial,
  });
  await openShop({ first: true });
  // 自動では後ろに並ぶ。下げる練習のために、最前列へ立たせておく
  const weak = game.squad.find((u) => u.typeId === FRAGILE);
  if (weak) weak.tile = { c: 2, r: PLAYER_ROWS.at(-1) };
  await enterPrep();
}

/** 新しい挑戦のはじまり。まず兵舎でユニットを雇う */
async function startNewRun() {
  phase = Phase.SELECT;
  game.phase = Phase.SELECT;
  hud.setPhase(phase);
  hud.setActionBar({ visible: false });
  placement.setActive(false);

  // 開幕の作戦を選ぶ。開始値そのものが変わるので、盤を組む前に決める
  await pickOpening({ first: true });

  wave = game.buildEnemyWave();
  setupPrep();
  await openShop({ first: true });
  await enterPrep();
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ ループ

let last = performance.now();

function frame(now) {
  const realDt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const speed = paused ? 0 : phase === Phase.BATTLE ? SPEEDS[speedIndex] : slowMotion ? 0.3 : 1;
  const dt = realDt * speed;
  elapsed += dt;

  if (phase === Phase.BATTLE && engine && !engine.finished) {
    // 大きな dt でも判定が飛ばないように細かく刻む
    let remaining = dt;
    while (remaining > 0 && !engine.finished) {
      const step = Math.min(remaining, 1 / 60);
      engine.update(step);
      remaining -= step;
    }
    // 次の攻撃が近いコマを、当たる時刻に合わせて振りかぶらせる
    for (const v of views.values()) {
      const next = engine.upcomingAttack(v.unit);
      if (next) v.windUp(next.target.tile, next.remaining, next.interval);
    }
  }

  for (const v of [...views.values()]) {
    v.update(dt, elapsed);
    if (v.removed) views.delete(v.unit.uid);
  }
  effects.update(dt);

  // 選択中ユニットのステータスを追従表示
  inspectorTimer -= realDt;
  if (selectedUid != null && inspectorTimer <= 0) {
    inspectorTimer = 0.15;
    const u = engine?.units.find((x) => x.uid === selectedUid);
    if (u) hud.showInspector(u);
  }

  tutorial?.update();

  // 一度に見えるのは1つだけなので、描くのも1つだけ
  if (showcase.active) showcase.update(realDt);
  else if (title.active) title.update(realDt);
  else stage.render();
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ 起動

async function boot() {
  hud.setStats(game);
  hud.setPhase(Phase.SELECT);
  hud.setSpeedLabel(SPEEDS[speedIndex]);
  hud.setActionBar({ visible: false });

  // 盤とタイトルの両方を一度ずつ描いておき、切り替えたときに引っかからないようにする
  await loading.report(0.8, "かがり火を灯しています");
  const sample = new UnitView(
    createUnit({ typeId: "pawn", team: "player", tile: { c: 3, r: 1 } }),
    stage.unitLayer,
  );
  effects.rehearse();
  await stage.warmUp().catch(failLoading);
  effects.clear();
  // 片付けると用意したシェーダーまで消えるので、盤から降ろすだけにする
  stage.unitLayer.remove(sample.group);
  await loading.report(0.92, "かがり火を灯しています");
  await stage.warmUp(title).catch(failLoading);
  await fontsReady;
  if (!sound.ready) await loading.touch();
  loading.finish();
  // 顔アイコンは先回りして撮っておく。ロゴの登場が引っかからないように、終わってから始める
  setTimeout(() => prepareCharacters((typeId, team) => showcase.face(typeId, team)), 2600);
  requestAnimationFrame(frame);

  // ホーム → ラン → ゲームオーバー → ホーム、をずっと繰り返す
  let gained = null;
  let next = "home";
  for (;;) {
    sound.music("title");
    if (next === "home") {
      title.show();
      next = await hud.showHome({ best: game.best, points: game.points, learned: game.learned, gained });
      title.hide();
    }
    ({ gained, next = "home" } = await runOnce(next));
    clearBoard(); // 前のランの盤を片付ける
  }
}

/**
 * 1ラン走らせる。ゲームオーバーになるか、チュートリアルを終えたら解決する
 * @param {"play"|"tutorial"} kind
 * @returns {Promise<{gained:number, next?:"play"|"home"}>} next … 次に開くところ。省くとホーム
 */
function runOnce(kind) {
  return new Promise((resolve) => {
    endRun = (result) => {
      endRun = null;
      resolve(result ?? { gained: 0 });
    };
    if (kind === "tutorial") startLesson();
    else startNewRun();
  });
}

boot();

// デバッグ用に覗けるようにしておく
Object.assign(window, {
  __game: game,
  __sound: sound,
  __stage: stage,
  __title: title,
  __showcase: showcase,
  __THREE: THREE,
  __units: UNIT_TYPES,
  __views: views,
  __createUnit: createUnit,
  __UnitView: UnitView,
  __clearBoard: clearBoard,
});
