import { RARITY } from "../core/units.js";
import { emblem, mix, plateEdge, plateMask } from "./emblems.js";

/**
 * ゲーム中のボタンとパネルに使う、金枠の絵。ホームの大きなボタン（home.js）と同じ意匠。
 *
 * ボタンの幅は文字や画面で変わるので、絵を「左端・中央・右端」に分けて CSS の border-image で
 * 貼り、中央だけを伸ばす。絵は起動時に作って :root の変数に入れておき、styles.css から
 * var(--wide-blue) のように使う。押している間の絵は --wide-blue-down。
 * パネルの枠も同じやり方で、四隅はそのまま、辺だけを伸ばす（--frame-panel など）。
 */

/** 上・中・下の色と、両端の宝石 */
const COLORS = {
  blue: ["#7cc4ff", "#3f7cf0", "#2a3fb4", "#ff4b62"],
  purple: ["#8f66bd", "#5c3590", "#3a1f68", "#58d6ff"],
  amber: ["#ffbf5c", "#e8792a", "#a83e12", "#7df0c8"],
  teal: ["#6fdcc8", "#1f8f86", "#12565c", "#ffd25a"],
  red: ["#ff8d8d", "#cf3448", "#82182e", "#ffe08a"],
  night: ["#57508c", "#332e62", "#1e1a40", "#58d6ff"],
};

/**
 * 形は2つ。高さはどちらも 100 で、cap が伸ばさない端の幅。
 *   wide  … 両端がとがり、宝石が付く。ふつうのボタン
 *   small … 四隅をえぐっただけ。カードの中や上の帯の、文字ぎりぎりのボタン
 */
const SHAPES = {
  wide: {
    width: 240,
    cap: 48,
    side: 9, // 厚み
    gold: 12,
    ink: 22,
    path: "M35 11H205Q207 21 217 23L228 45.5 217 68Q207 70 205 80H35Q33 70 23 68L12 45.5 23 23Q33 21 35 11z",
    line: "M41 18H199Q202 27 211 29L219 45.5 211 62Q202 64 199 73H41Q38 64 29 62L21 45.5 29 29Q38 27 41 18z",
  },
  small: {
    width: 200,
    cap: 36,
    side: 7,
    gold: 12,
    ink: 20,
    path: "M25 10H175Q176 23 190 25V68Q176 70 175 83H25Q24 70 10 68V25Q24 23 25 10z",
  },
};

const gem = (x, color) =>
  `<g transform="translate(${x} 45.5)" stroke-linejoin="round">` +
  `<path d="M0-14L10 0 0 14-10 0z" fill="#ffd25a" stroke="#2a1030" stroke-width="3"/>` +
  `<path d="M0-9L6.5 0 0 9-6.5 0z" fill="${color}"/><path d="M0-9L-6.5 0 0 0z" fill="#fff" fill-opacity=".55"/></g>`;

function draw(shape, [top, mid, low, jewel], down) {
  const { width, side, gold, ink, path, line } = SHAPES[shape];
  // 押している間は、表を厚みのぶん沈める
  const face = down ? side : 0;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 3}" height="300" viewBox="0 0 ${width} 100" preserveAspectRatio="none">` +
    `<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#fff6c8"/><stop offset=".42" stop-color="#ffd05a"/>` +
    `<stop offset=".58" stop-color="#d98f26"/><stop offset="1" stop-color="#ffe08a"/></linearGradient>` +
    `<linearGradient id="f" x2="0" y2="1"><stop stop-color="${top}"/><stop offset=".5" stop-color="${mid}"/><stop offset="1" stop-color="${low}"/></linearGradient>` +
    `<clipPath id="c"><path d="${path}"/></clipPath></defs>` +
    `<path d="${path}" transform="translate(0 ${side})" fill="#2a1030" stroke="#2a1030" stroke-width="${ink}" stroke-linejoin="round"/>` +
    `<g transform="translate(0 ${face})">` +
    `<path d="${path}" fill="none" stroke="#2a1030" stroke-width="${ink}" stroke-linejoin="round"/>` +
    `<path d="${path}" fill="none" stroke="url(#g)" stroke-width="${gold}" stroke-linejoin="round"/>` +
    `<path d="${path}" fill="url(#f)"/><path clip-path="url(#c)" d="M0 0H${width}V41H0z" fill="#fff" fill-opacity=".18"/>` +
    (line ? `<path d="${line}" fill="none" stroke="#ffe7a6" stroke-width="1.6" stroke-opacity=".6"/>${gem(13, jewel)}${gem(width - 13, jewel)}` : "") +
    `</g></svg>`
  );
}

/* ---------- パネルの枠 ---------- */

const GOLD =
  `<linearGradient id="g" x2="0" y2="1"><stop stop-color="#fff6c8"/><stop offset=".3" stop-color="#ffd05a"/>` +
  `<stop offset=".7" stop-color="#d98f26"/><stop offset="1" stop-color="#ffe08a"/></linearGradient>`;

/** 四隅を丸くえぐった四角。i … 端からの距離、r … えぐりの半径 */
const notched = (size, i, r, bottom = size - i) => {
  const a = i + r;
  const z = size - i;
  return (
    `M${a} ${i}H${z - r}A${r} ${r} 0 0 0 ${z} ${a}V${bottom - r}A${r} ${r} 0 0 0 ${z - r} ${bottom}` +
    `H${a}A${r} ${r} 0 0 0 ${i} ${bottom - r}V${a}A${r} ${r} 0 0 0 ${a} ${i}z`
  );
};

/** 四隅の宝石 */
const stud = (x, y, r, color) =>
  `<g transform="translate(${x} ${y})" stroke-linejoin="round">` +
  `<path d="M0-${r}L${r} 0 0 ${r}-${r} 0z" fill="#ffd25a" stroke="#1c0c24" stroke-width="${r * 0.5}" paint-order="stroke"/>` +
  `<path d="M0-${r * 0.62}L${r * 0.62} 0 0 ${r * 0.62}-${r * 0.62} 0z" fill="${color}"/>` +
  `<path d="M0-${r * 0.62}L-${r * 0.62} 0 0 0z" fill="#fff" fill-opacity=".55"/></g>`;

const svg = (size, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size * 3}" height="${size * 3}" viewBox="0 0 ${size} ${size}"><defs>${GOLD}</defs>${body}</svg>`;

/** 大きなパネル。金の縁取り・紫の帯・細い内枠の三重。中は塗らず、パネルの地を見せる */
function panelFrame() {
  const outer = notched(120, 6, 13);
  const inner = notched(120, 15.5, 10);
  const studs = [[10, 10], [110, 10], [10, 110], [110, 110]].map(([x, y]) => stud(x, y, 6.5, "#ff4b62")).join("");
  return svg(
    120,
    `<path d="${outer}" fill="none" stroke="#1c0c24" stroke-width="8"/>` +
      `<path d="${outer}${inner}" fill="#2b1d55" fill-rule="evenodd"/>` +
      `<path d="${outer}" fill="none" stroke="url(#g)" stroke-width="4"/>` +
      `<path d="${inner}" fill="none" stroke="#e7b75a" stroke-width="1.2"/>${studs}`,
  );
}

/** 盤の上に浮かぶ小さなパネル。細い一重の枠で、中の色ごと塗る */
function slimFrame(fill) {
  const path = notched(60, 3.5, 6);
  return svg(
    60,
    `<path d="${path}" fill="${fill}" stroke="#1c0c24" stroke-width="5" paint-order="stroke"/>` +
      `<path d="${path}" fill="none" stroke="url(#g)" stroke-width="2"/>`,
  );
}

/** パネルの中の選択肢。ふだんは鈍い金の細い線、選ぶと明るい金の枠になる。地は CSS の側で塗る */
function choiceFrame(on) {
  const path = notched(60, 3.5, 5.5);
  return svg(
    60,
    on
      ? `<path d="${path}" fill="none" stroke="#1c0c24" stroke-width="5"/><path d="${path}" fill="none" stroke="url(#g)" stroke-width="2.4"/>`
      : `<path d="${path}" fill="none" stroke="#a5824c" stroke-width="1.3"/>`,
  );
}

/** ユニットのカード。選択肢の枠と同じ形で、金属の色と地がレアリティの色になる */
function cardFrame(color) {
  const path = notched(60, 3.5, 5.5);
  const stops = [mix(color, "#ffffff", 0.62), color, mix(color, "#1a0b30", 0.42), mix(color, "#ffffff", 0.3)];
  return svg(
    60,
    `<defs><linearGradient id="m" x2="0" y2="1">${stops.map((c, i) => `<stop offset="${[0, 0.3, 0.7, 1][i]}" stop-color="${c}"/>`).join("")}</linearGradient>` +
      `<linearGradient id="f" x2="0" y2="1"><stop stop-color="${mix(color, "#161c33", 0.72)}"/><stop offset=".6" stop-color="#171d33"/><stop offset="1" stop-color="#121728"/></linearGradient></defs>` +
      `<path d="${path}" fill="url(#f)" stroke="#1c0c24" stroke-width="5" paint-order="stroke"/>` +
      `<path d="${path}" fill="none" stroke="url(#m)" stroke-width="2.2"/>`,
  );
}

/**
 * バーの縁。ローディングのバーと同じ、両端のとがった形。
 * 横 120 のうち左右 24 ずつが、伸ばさない端。中身の上に重ねるので、真ん中は空けておく
 */
const gaugeFrame = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="120" viewBox="0 0 120 40" preserveAspectRatio="none"><defs>${GOLD}</defs>` +
  `<g fill="none" stroke-linejoin="round"><path d="M20 4H100L115 20 100 36H20L5 20z" stroke="#1c0c24" stroke-width="11"/>` +
  `<path d="M20 4H100L115 20 100 36H20L5 20z" stroke="url(#g)" stroke-width="5.5"/></g></svg>`;

/** ユニットの詳細シート。帯と宝石がレアリティの色になる。下は画面の端まで続くので枠を付けない */
function sheetFrame(color) {
  const outer = notched(100, 3, 13, 160);
  const inner = notched(100, 9, 11, 160);
  return svg(
    100,
    `<path d="${outer}" fill="none" stroke="#1c0c24" stroke-width="6"/>` +
      `<path d="${outer}${inner}" fill="${color}" fill-rule="evenodd"/>` +
      `<path d="${outer}" fill="none" stroke="url(#g)" stroke-width="3"/>` +
      `<path d="${inner}" fill="none" stroke="#1c0c24" stroke-width="1.2"/>` +
      stud(8.5, 8.5, 6.5, color) + stud(91.5, 8.5, 6.5, color),
  );
}

/** 絵を CSS の変数に入れる。data-plates が付くまでは、CSS は枠なしの簡単な姿で出す */
export function installPlates(root = document.documentElement) {
  const set = (name, image) =>
    root.style.setProperty(`--${name}`, `url("data:image/svg+xml,${encodeURIComponent(image)}")`);

  for (const [name, colors] of Object.entries(COLORS)) {
    for (const shape of Object.keys(SHAPES)) {
      set(`${shape}-${name}`, draw(shape, colors, false));
      set(`${shape}-${name}-down`, draw(shape, colors, true));
    }
  }
  set("frame-panel", panelFrame());
  set("frame-slim", slimFrame("rgba(15,20,34,.84)"));
  set("frame-slim-solid", slimFrame("#121728"));
  set("frame-gauge", gaugeFrame());
  set("knob", svg(40, stud(20, 20, 14.5, "#ff4b62")));
  set("badge-level", emblem("", "#3f7cf0"));
  set("frame-choice", choiceFrame(false));
  set("frame-choice-on", choiceFrame(true));
  set("face-edge", plateEdge());
  set("face-mask", plateMask());
  for (const r of RARITY) {
    if (!r) continue;
    set(`frame-sheet-${r.id}`, sheetFrame(r.color));
    set(`frame-card-${r.id}`, cardFrame(r.color));
    set(`face-${r.id}`, emblem("", r.color));
  }
  root.dataset.plates = "true";
}
