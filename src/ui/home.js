/**
 * ホーム画面に重ねる、ロゴ・ボタン・札の中身。背景の集合絵は render/title.js が描く。
 *
 * ロゴは「剣が交わる → 文字が打ち込まれる → 王冠が降りてくる → 光が走る」の順に現れる。
 * 時刻はすべて styles.css の「ホーム画面」にあり、--t を起点に数える。
 */

import { glyph } from "./emblems.js";
import { lettering } from "./verdict.js";

/** 飾りの絵は同じ枠で描いて重ね、それぞれ別に動かす */
const layer = (name, body) =>
  `<svg class="crest ${name}" viewBox="-215 -170 430 270" aria-hidden="true">${body}</svg>`;

/** 寝かせた剣。柄が2行目の両脇にのぞく */
const sword = (side, turn) =>
  layer(
    `crest--sword crest--${side}`,
    `<g transform="translate(0 6) rotate(${turn})">
      <path class="crest__blade" d="M-10 130V-190L0-212 10-190V130z"/>
      <path class="crest__light" d="M-10 130V-190L0-212V130z"/>
      <path class="crest__gold" d="M-34 128h68v13h-68zM-7 141H7v42H-7z"/>
      <circle class="crest__gold" cy="190" r="12"/>
    </g>`,
  );

const crown = layer(
  "crest--crown",
  `<g transform="translate(0 -96)">
    <path class="crest__gold" d="M-50 34L-62-20-31 2 0-42 31 2 62-20 50 34z"/>
    <path class="crest__shade" d="M-50 34L-54 14Q0 28 54 14L50 34z"/>
    <g class="crest__gold"><circle cx="-62" cy="-24" r="9"/><circle cy="-47" r="10"/><circle cx="62" cy="-24" r="9"/></g>
  </g>`,
);

/** 剣が交わった瞬間に飛び散る火花。向き（度）と長さ */
const sparks = Array.from({ length: 12 }, (_, i) => {
  const angle = i * 30 + (i % 2 ? 9 : -6);
  return `<i style="--a:${angle}deg;--far:${i % 2 ? 2.4 : 3.5}em"></i>`;
}).join("");

/** 文字の上で、ときどきまたたく星。位置は em、at は順番 */
const STAR = `<svg viewBox="-10 -10 20 20" aria-hidden="true"><path d="M0-10Q1.2-1.2 10 0 1.2 1.2 0 10-1.2 1.2-10 0-1.2-1.2 0-10z"/></svg>`;
const twinkles = [[-3.35, 0.2, 1], [2.72, 0.12, 0.8], [-2.1, 1.35, 0.75], [1.5, 1.28, 1.05]]
  .map(([x, y, size], at) => `<span class="twinkle" style="--x:${x}em;--y:${y}em;--size:${size};--at:${at}">${STAR}</span>`)
  .join("");

const logo = () => `
  <h1 class="home__logo" aria-label="AUTO CHESS ARENA">
    <span class="logo__shade"></span>
    ${sword("left", -70)}${sword("right", 70)}
    <span class="logo__flash"></span>
    <span class="logo__sparks">${sparks}</span>
    ${crown}
    <span class="logo__words">
      ${lettering("AUTO CHESS", "win")}
      ${lettering("ARENA", "win")}
    </span>
    ${twinkles}
  </h1>`;

// ------------------------------------------------------------------ ボタン

/** 金の枠に色を張った銘板。両端がとがり、角はえぐれている */
const PLATE = "M34 12H286Q288 22 298 24L308 44 298 64Q288 66 286 76H34Q32 66 22 64L12 44 22 24Q32 22 34 12z";
/** 枠の内側に沿う細い線 */
const INSET = "M40 18H280Q283 27 292 29L299 44 292 59Q283 61 280 70H40Q37 61 28 59L21 44 28 29Q37 27 40 18z";
const GEM = (x) => `
  <g transform="translate(${x} 44)">
    <path class="plate__gemEdge" d="M0-15L11 0 0 15-11 0z"/>
    <path class="plate__gem" d="M0-10L7 0 0 10-7 0z"/>
    <path class="plate__gemLight" d="M0-10L-7 0 0 0z"/>
  </g>`;

/**
 * 銘板のボタン。厚みの部分は動かさず、表だけを押し込む。
 * @param {string} act 押したときの役目（data-act）
 * @param {"play"|"sub"} kind 色と大きさ
 */
const plateButton = (act, kind, label, attrs = "") => `
  <button class="plate plate--${kind}" data-act="${act}" ${attrs}>
    <svg class="plate__side" viewBox="0 0 320 92" aria-hidden="true"><path d="${PLATE}"/></svg>
    <span class="plate__face">
      <svg viewBox="0 0 320 92" aria-hidden="true">
        <defs>
          <linearGradient id="plateGold-${kind}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#fff6c8"/><stop offset="0.42" stop-color="#ffd05a"/>
            <stop offset="0.58" stop-color="#d98f26"/><stop offset="1" stop-color="#ffe08a"/>
          </linearGradient>
          <linearGradient id="plate-${kind}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="var(--top)"/><stop offset="0.5" stop-color="var(--mid)"/>
            <stop offset="1" stop-color="var(--low)"/>
          </linearGradient>
          <clipPath id="plateClip-${kind}"><path d="${PLATE}"/></clipPath>
        </defs>
        <path class="plate__edge" d="${PLATE}"/>
        <path class="plate__gold" d="${PLATE}" stroke="url(#plateGold-${kind})"/>
        <path d="${PLATE}" fill="url(#plate-${kind})"/>
        <g clip-path="url(#plateClip-${kind})">
          <path class="plate__gloss" d="M0 0H320V34Q160 48 0 34z"/>
          <path class="plate__shine" d="M-70 0H-34L-58 92H-94z"/>
        </g>
        <path class="plate__line" d="${INSET}"/>
        ${GEM(12)}${GEM(308)}
      </svg>
      <span class="plate__label">${label}</span>
    </span>
  </button>`;

const BOOK = `<svg class="plate__icon" viewBox="0 0 24 20" aria-hidden="true">
  <path d="M12 4C9 1.6 5 1.4 1.5 2.2v14C5 15.4 9 15.8 12 18c3-2.2 7-2.6 10.5-1.8v-14C19 1.4 15 1.6 12 4z"/>
  <path d="M12 4v14M4.5 6.2c1.7-.2 3.3 0 4.8.8M4.5 10c1.7-.2 3.3 0 4.8.8M19.5 6.2c-1.7-.2-3.3 0-4.8.8M19.5 10c-1.7-.2-3.3 0-4.8.8"/>
</svg>`;

/** チュートリアルの旗。教わる一歩目の印 */
const FLAG = `<svg class="plate__icon" viewBox="0 0 24 20" aria-hidden="true">
  <path d="M5 1.2h2.6V19H5z"/><path d="M7.6 2.4c4-1.8 7 1.6 12.4 0-1.4 2.8-1.4 5.4 0 8.2-5.4 1.6-8.4-1.8-12.4 0z"/>
</svg>`;

/**
 * @param {{best:number, points:number, learned:boolean, gained:number|null, intro:"boot"|"back"|"none"}} state
 *   intro … ロゴの現れ方。boot はローディングが薄れるのを待つ。none は出そろった姿から
 */
export function homeScreen({ best, points, learned, gained, intro }) {
  // 初挑戦のときだけ、チュートリアルのボタンを目立たせる
  const firstTime = best === 0 && points === 0 && !learned;
  return `
    <div class="home" data-intro="${intro}">
      <div class="home__bar">
        <button class="btn btn--ghost home__options" data-act="options" title="オプション" aria-label="オプション">${glyph("gear")}</button>
        <div class="home__stat">
          <span class="home__statLabel">自己ベスト</span>
          <span class="home__statValue">${best > 0 ? `R${best}` : "—"}</span>
        </div>
        <div class="home__stat home__stat--points">
          <span class="home__statLabel">ポイント</span>
          <span class="home__statValue">${points.toLocaleString("ja-JP")}</span>
          ${gained ? `<span class="home__statGain">+${gained.toLocaleString("ja-JP")}</span>` : ""}
        </div>
      </div>
      ${logo()}
      <div class="home__actions">
        ${plateButton("play", "play", lettering("プレイ", "play"))}
        ${plateButton("tutorial", "sub", `${FLAG}チュートリアル`, `data-first="${firstTime}"`)}
        ${plateButton("help", "sub", `${BOOK}遊びかた`)}
      </div>
    </div>`;
}
