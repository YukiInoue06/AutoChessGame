/**
 * 画面で使うアイコン。作戦の紋章・特性のメダル・ボタンの中の小さな絵。
 *
 * 紋章とメダルは「金の縁・宝石色の地・象牙色の絵」の同じ作りで、違うのは絵と地の色だけにする。
 * 作戦は四角い板（四隅のえぐりはボタンやパネルの枠と同じ形）、特性は丸いメダルにして見分ける。
 * 絵は 48×48 の枠の中に描く。チェスのコマは 40×56 で描いたものを縮めて置く。
 */

const INK = "#2a1030";
let serial = 0;

/** #rrggbb どうしを混ぜる */
export function mix(a, b, t) {
  const at = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2]
    .map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * t).toString(16).padStart(2, "0"))
    .join("")}`;
}

// ------------------------------------------------------------------ 絵の部品

/** 面。縁取りと塗りは外側の g でまとめて付ける */
const face = (d) => `<path d="${d}"/>`;
const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
/** 縁取りと同じ色の、細い描き込み */
const cut = (d, width = 1.8) => `<path class="emblem__cut" d="${d}" stroke-width="${width}"/>`;
/** 太さのある線（弓・鎖など）。縁取りの分を下に敷く */
const cord = (d, width) =>
  `<path class="emblem__cord" d="${d}" stroke="${INK}" stroke-width="${width + 3.6}"/>` +
  `<path class="emblem__cord" d="${d}" stroke-width="${width}"/>`;
/** 40×56 で描いたコマを、中心と大きさを決めて置く */
const piece = (body, { x = 24, y = 24, size = 0.62 } = {}) =>
  `<g transform="translate(${x} ${y}) scale(${size}) translate(-20 -28.5)" stroke-width="${3.4 / size}">${body}</g>`;

/** 中心へ向けて縮める。枠にかからないようにするため */
const fit = (body, k) => `<g transform="translate(24 24) scale(${k}) translate(-24 -24)" stroke-width="${3.4 / k}">${body}</g>`;

/** 四方へとがった星 */
const spark = (x, y, r) => {
  const k = r * 0.16;
  return `M${x} ${y - r}Q${x + k} ${y - k} ${x + r} ${y} ${x + k} ${y + k} ${x} ${y + r} ${x - k} ${y + k} ${x - r} ${y} ${x - k} ${y - k} ${x} ${y - r}z`;
};
/** 五角の星 */
const star = (x, y, r) =>
  `M${Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const q = i % 2 ? r * 0.5 : r;
    return `${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`;
  }).join("L")}z`;
/** 歯が8つの歯車。r は歯の先、root は歯の付け根までの長さ */
const cog = (x, y, r, root) =>
  `M${Array.from({ length: 8 }, (_, i) =>
    [[-0.27, root], [-0.17, r], [0.17, r], [0.27, root]].map(([turn, far]) => {
      const a = (i * Math.PI) / 4 + turn;
      return `${(x + Math.sin(a) * far).toFixed(1)} ${(y - Math.cos(a) * far).toFixed(1)}`;
    }),
  ).flat().join("L")}z`;
const inlay = (d) => `<path class="emblem__inlay" d="${d}"/>`;
const mark = (d) => `<path class="emblem__mark" d="${d}"/>`;
const sword = (turn) =>
  `<g transform="rotate(${turn} 24 24)">` +
  face("M21.7 7L24 3.5 26.3 7V29.5H21.7z") + face("M22.4 33h3.2v6h-3.2z") + face("M17 29.5h14v3.6H17z") + dot(24, 41, 2.3) +
  `</g>`;
const SPEAKER = face("M8 18.5h7.5L25 10.5v27l-9.5-8H8z");

const BASE = face("M7 45h26v6H7z");
const PAWN = face("M20 6a8 8 0 0 1 5 14.2h3v4h-4c0 8 3 13 7 18H9c4-5 7-10 7-18h-4v-4h3A8 8 0 0 1 20 6z") + BASE;
const ROOK = face("M8 7h6v5h3V7h6v5h3V7h6v12l-4 4c0 8 1 13 4 19H8c3-6 4-11 4-19l-4-4z") + BASE;
const BISHOP =
  dot(20, 5, 3.4) + face("M20 8c7 5 11 10 11 16 0 5-3 8-6 9H15c-3-1-6-4-6-9C9 18 13 13 20 8z") +
  face("M14 35h12c0 3 2 5 6 7H8c4-2 6-4 6-7z") + BASE + cut("M23 15l-5 8", 3.4);
const KNIGHT =
  face("M15 11L16 3l6 6c9 1 13 10 12 21-.4 5-1 9-2 12H11c0-7 6-10 8-16-3 1-5 1-7 3l-4 3-5-5c2-7 6-12 12-16z") +
  BASE + dot(15, 18, 0.6) + cut("M24 14c4 4 5 10 4 18", 2.6) + `<circle class="emblem__eye" cx="15.5" cy="17.5" r="2"/>`;

// ------------------------------------------------------------------ 紋章

const ART = {
  shield: fit(
    face("M24 9c4 3 9 4 13.5 4v11c0 8-6.5 13-13.5 16-7-3-13.5-8-13.5-16V13C15 13 20 12 24 9z") +
    `<path class="emblem__inlay" d="M24 14.5c3 1.8 5.8 2.6 9 2.9V24c0 5.2-4.2 8.7-9 11z"/>`,
    0.86,
  ),
  coin:
    dot(24, 24, 14.5) + `<circle class="emblem__cut" cx="24" cy="24" r="11" stroke-width="1.4"/>` +
    `<path class="emblem__mark" d="M16 19l4 4 4-7 4 7 4-4-1.6 11H17.6z"/>`,
  bishop: piece(BISHOP),
  bolt: face("M28 8L13 26.5h8.5L18 40l17-20.5h-9L30.5 8z"),
  knight: piece(KNIGHT),
  rook: piece(ROOK),
  heart: fit(
    face("M24 39C13 31 8.5 25.5 8.5 19a8 8 0 0 1 15.5-3 8 8 0 0 1 15.5 3C39.5 25.5 35 31 24 39z") + cut("M14 20a3.5 3.5 0 0 1 3.5-3.5", 2.2),
    0.92,
  ),
  /** 上向きの山形を2つ */
  levelUp: fit(face("M24 8L38.5 22v7.5L24 15.5 9.5 29.5V22z") + face("M24 21L38.5 35v7.5L24 28.5 9.5 42.5V35z"), 0.84),
  /** 追いかけ合う2本の矢印 */
  reroll: fit(
    cord("M12.5 21.5a12 12 0 0 1 20-6.5", 4) + face("M37.5 8.5v12h-12z") +
      cord("M35.5 26.5a12 12 0 0 1-20 6.5", 4) + face("M10.5 39.5v-12h12z"),
    0.94,
  ),
  /** 日よけの付いた屋台 */
  stall: fit(
    face("M13 22h22v17H13z") + mark("M17 26.5h14v7H17z") +
      face("M13 9h22l5 11a4 4 0 0 1-8 0 4 4 0 0 1-8 0 4 4 0 0 1-8 0 4 4 0 0 1-8 0z") + cut("M20 9.5L16 20M28 9.5l4 10.5M24 9.5V20", 1.6),
    0.92,
  ),
  pawns: piece(PAWN, { x: 14.5, y: 23, size: 0.42 }) + piece(PAWN, { x: 33.5, y: 23, size: 0.42 }) + piece(PAWN, { x: 24, y: 26, size: 0.56 }),
  cross: face("M19 10h10v9h9v10h-9v9H19v-9h-9V19h9z") + cut("M24 15v18M15 24h18", 1.6),
  bow: fit(
    cord("M14 10.5C30 11 37 18 37.5 34", 3.2) + cord("M14 10.5L37.5 34", 0.6) + cord("M12 36L31 17", 2.2) +
      face("M36.5 11.5L34.3 21 27 13.7z") + face("M9.5 33.5l5-1.5 1.5 1.5-1.5 5z"),
    0.88,
  ),
  chain: fit(
    cord("M26.5 21.5l5-5a5.3 5.3 0 0 1 7.5 7.5l-5 5a5.3 5.3 0 0 1-7.5 0", 3.2) +
      cord("M21.5 26.5l-5 5a5.3 5.3 0 0 1-7.5-7.5l5-5a5.3 5.3 0 0 1 7.5 0", 3.2) +
      cord("M20 28l8-8", 3.2),
    0.8,
  ),

  // --- 特性だけで使うもの
  pawn: piece(PAWN),
  compass: fit(
    dot(24, 24, 14.5) + `<circle class="emblem__cut" cx="24" cy="24" r="11.2" stroke-width="1.2"/>` +
    mark("M32.5 15.5L27 27 21 21z") + inlay("M15.5 32.5L21 21 27 27z"),
    0.92,
  ),
  orb: fit(
    face("M14.5 32.5h19l3.5 7H11z") + dot(24, 20.5, 12.5) + inlay(spark(24, 20.5, 9)),
    0.88,
  ),
  moon: fit(
    face("M27.5 8.5A15.5 15.5 0 1 0 39 29.5 12.5 12.5 0 0 1 27.5 8.5z") + face(spark(34, 15.5, 6.5)),
    0.88,
  ),
  crown: fit(
    face("M9.5 16.5L17 22.5 24 11.5l7 11 7.5-6L35.5 32h-23z") + dot(9.5, 15.5, 2.4) + dot(24, 10, 2.6) + dot(38.5, 15.5, 2.4) +
    face("M12.5 33h23v5.5h-23z"),
    0.82,
  ),
  paw: fit(
    face("M24 23.5c5.5 0 10 5.2 10 10 0 3.2-2.5 4.9-5.3 4.3-1.8-.4-3.1-.8-4.7-.8s-2.9.4-4.7.8C16.5 38.4 14 36.7 14 33.5c0-4.8 4.5-10 10-10z") +
    [[11.5, 23.5, -20], [19, 14.5, -6], [29, 14.5, 6], [36.5, 23.5, 20]]
      .map(([x, y, a]) => `<ellipse cx="${x}" cy="${y}" rx="3.5" ry="4.8" transform="rotate(${a} ${x} ${y})"/>`).join(""),
    0.9,
  ),
  horns: fit(
    face("M12 7c-5 7-3.5 13.5 3 17h18c6.5-3.5 8-10 3-17-.5 5.5-3 8.5-7 9.5H19C15 15.5 12.5 12.5 12 7z") +
    face("M14 20h20c1.2 8.5-2.5 15.5-10 20.5C16.5 35.5 12.8 28.5 14 20z") +
    mark("M17.5 24.5l5 3.2-4.3 1.6zM30.5 24.5l-5 3.2 4.3 1.6z") + cut("M20.5 33.5q3.5 2.5 7 0", 1.6),
    0.82,
  ),
  swords: fit(sword(-45) + sword(45), 0.92),
  wand: fit(
    cord("M11.5 37.5L26 23", 3.4) + face(star(30, 17.5, 10.5)) + face(spark(14, 18, 4.5)),
    0.88,
  ),

  // --- レアリティの宝石。色だけに頼らず、形でも見分ける
  common: dot(24, 24, 13.5) + cut("M15.5 23a8.5 8.5 0 0 1 7.5-7.5", 2.4),
  uncommon: face("M17 8h14l6.5 6.5v19L31 40H17l-6.5-6.5v-19z") + cut("M19.5 15h9l2.5 2.5v13L28.5 33h-9L17 30.5v-13zM11.5 14.5l5.5 3M36.5 14.5l-5.5 3M11.5 33.5l5.5-3M36.5 33.5l-5.5-3"),
  rare: face("M24 5.5L39 24 24 42.5 9 24z") + cut("M10 24h28M24 7l-6.5 17L24 41l6.5-17z"),
  epic: face("M24 6l15.5 9v18L24 42 8.5 33V15z") + cut("M24 14.5l8.5 5v9L24 33.5l-8.5-5v-9zM24 7v7.5M38.5 15.5l-6 4M38.5 32.5l-6-4M24 41v-7.5M9.5 32.5l6-4M9.5 15.5l6 4"),
  legendary: face("M13.5 8.5h21L43 19 24 41.5 5 19z") + cut("M6 19h36M13.5 9l3.5 10 7-10 7 10 3.5-10M17 19l7 21 7-21"),

  // --- 上の帯とボタンの中
  flag: face("M16.5 9.5c7-3.5 12.5 3 22 0-2.5 4.5-2.5 9.5 0 14-9.5 3-15-3.5-22 0z") + face("M12.5 7h4v34h-4z"),
  flame:
    face("M25 5.5c1.5 7.5 12.5 11.5 12.5 22.5a13.5 13.5 0 0 1-27 0c0-5.5 3-9 5.5-12.5 1 3.5 2.3 5 4.5 6C20.5 15.5 22 10 25 5.5z") +
    `<path fill="#ffeaa0" stroke="none" d="M24.5 23c1 4 5.5 5.5 5.5 10.3a6 6 0 0 1-12 0c0-4.3 4-6 6.5-10.3z"/>`,
  gear: face(cog(24, 24, 19, 14)) + `<circle cx="24" cy="24" r="6" fill="${INK}" stroke="none"/>`,
  soundLoud: SPEAKER + cord("M30 18a8.5 8.5 0 0 1 0 12M35 12.5a16 16 0 0 1 0 23", 3),
  soundLow: SPEAKER + cord("M30 18a8.5 8.5 0 0 1 0 12", 3),
  soundOff: SPEAKER + cord("M31 19l10 10M41 19L31 29", 3),
  pin: fit(
    face("M22.3 29h3.4L24 41.5z") + face("M16.5 7.5h15v4.5l-2.7 1.8v7.7l6 5.5V31H13.2v-4l6-5.5v-7.7L16.5 12z"),
    0.9,
  ),
};

/** 絵の塗り。ふつうは上から下へ、白から金へ */
const IVORY = ["#ffffff", "#fff0c4", "#f0bd62"];
/** 台なしで置くときだけ、色を付ける絵 */
const TINTS = {
  heart: ["#ffc2ca", "#f5405e", "#a5163a"],
  flame: ["#ffd76a", "#ff8a2a", "#d63427"],
  coin: ["#fff6c8", "#ffd05a", "#d98f26"],
  flag: ["#dcc8ff", "#9a6cf5", "#5a35bd"],
};
const paint = (id, [top, mid, low]) =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="8" x2="0" y2="41"><stop stop-color="${top}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${low}"/></linearGradient>`;
/** 明るすぎる地は、象牙色の絵が沈むので落とす */
const field = (color) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  return mix(color, "#2a1440", Math.max(0, 0.3 * r + 0.59 * g + 0.11 * b - 0.45) * 0.95);
};

/** 台の形と、その上半分のつや */
const SHAPES = {
  plate: [
    "M11 4.5H37A6.5 6.5 0 0 0 43.5 11V37A6.5 6.5 0 0 0 37 43.5H11A6.5 6.5 0 0 0 4.5 37V11A6.5 6.5 0 0 0 11 4.5z",
    "M11 4.5H37A6.5 6.5 0 0 0 43.5 11V20Q24 25 4.5 20V11A6.5 6.5 0 0 0 11 4.5z",
  ],
  medal: ["M24 4.5a19.5 19.5 0 1 1 0 39 19.5 19.5 0 0 1 0-39z", "M4.9 20A19.5 19.5 0 0 1 43.1 20Q24 25 4.9 20z"],
};

/**
 * 金の縁の付いた絵（SVG）。大きさは CSS の .emblem で決める。
 * @param {keyof typeof ART | ""} name 絵の名前（core/openings.js と core/traits.js の icon）。空なら台だけ
 * @param {string} color 地の色（#rrggbb）
 * @param {"plate"|"medal"} shape 作戦は plate、特性は medal
 */
export function emblem(name, color, shape = "plate") {
  const id = `emblem${serial++}`;
  const base = field(color);
  const [board, gloss] = SHAPES[shape];
  return `<svg xmlns="http://www.w3.org/2000/svg" class="emblem" viewBox="0 0 48 48" aria-hidden="true">
    <defs>
      <linearGradient id="${id}g" x2="0" y2="1"><stop stop-color="#fff6c8"/><stop offset=".42" stop-color="#ffd05a"/><stop offset=".6" stop-color="#d98f26"/><stop offset="1" stop-color="#ffe08a"/></linearGradient>
      <linearGradient id="${id}f" x2="0" y2="1"><stop stop-color="${mix(base, "#ffffff", 0.22)}"/><stop offset=".5" stop-color="${mix(base, "#1a0b30", 0.12)}"/><stop offset="1" stop-color="${mix(base, "#1a0b30", 0.62)}"/></linearGradient>
      ${paint(`${id}a`, IVORY)}
    </defs>
    <path d="${board}" fill="${INK}" stroke="${INK}" stroke-width="7.5" stroke-linejoin="round"/>
    <path d="${board}" fill="url(#${id}f)"/>
    <path d="${gloss}" fill="#fff" fill-opacity=".16"/>
    <path d="${board}" fill="none" stroke="url(#${id}g)" stroke-width="3.6" stroke-linejoin="round"/>
    ${name && art(name, id, mix(base, "#1a0b30", 0.2))}
  </svg>`;
}

/** 紋章の台の、金の縁だけ。ユニットの顔の上に重ねる */
export const plateEdge = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#fff6c8"/><stop offset=".42" stop-color="#ffd05a"/><stop offset=".6" stop-color="#d98f26"/><stop offset="1" stop-color="#ffe08a"/></linearGradient></defs>` +
  `<path d="${SHAPES.plate[0]}" fill="none" stroke="url(#g)" stroke-width="3.2" stroke-linejoin="round"/></svg>`;
/** 紋章の台の形。ユニットの顔をこの形に切り抜く */
export const plateMask = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path d="${SHAPES.plate[0]}"/></svg>`;

/** 台のない絵だけのもの。すでに金枠のあるボタンの中や、文の途中に置く */
export function glyph(name, tint = TINTS[name] ?? IVORY) {
  const id = `emblem${serial++}`;
  return `<svg class="glyph" viewBox="4 4 40 40" aria-hidden="true"><defs>${paint(`${id}a`, tint)}</defs>${art(name, id, INK)}</svg>`;
}

/** レアリティの宝石。色は縁の色と同じ（core/units.js の RARITY） */
export const gem = ({ id, color }) => glyph(id, [mix(color, "#ffffff", 0.6), color, mix(color, "#1a0b30", 0.38)]);

const art = (name, id, inlayColor) =>
  `<g class="emblem__art" fill="url(#${id}a)" stroke="${INK}" stroke-width="3.4" style="--field:${inlayColor};--art:url(#${id}a)">${ART[name]}</g>`;
