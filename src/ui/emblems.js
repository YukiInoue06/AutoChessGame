/**
 * 定跡の紋章。
 *
 * どれも「金枠の板・宝石色の地・象牙色の絵」の同じ作りで、違うのは絵と地の色だけにする。
 * 板の四隅のえぐりは、ボタンやパネルの枠（plates.js）と同じ形。
 * 絵は 48×48 の枠の中に描く。チェスのコマは 40×56 で描いたものを縮めて置く。
 */

const INK = "#2a1030";
let serial = 0;

/** #rrggbb どうしを混ぜる */
function mix(a, b, t) {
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

const BASE = face("M7 45h26v6H7z");
const PAWN = face("M20 6a8 8 0 0 1 5 14.2h3v4h-4c0 8 3 13 7 18H9c4-5 7-10 7-18h-4v-4h3A8 8 0 0 1 20 6z") + BASE;
const ROOK = face("M8 7h6v5h3V7h6v5h3V7h6v12l-4 4c0 8 1 13 4 19H8c3-6 4-11 4-19l-4-4z") + BASE;
const KING = face("M18 2h4v4h4v4h-4v4c7 0 12 3 12 9 0 7-5 11-6 19H12c-1-8-6-12-6-19 0-6 5-9 12-9v-4h-4V6h4z") + BASE;
const QUEEN =
  face("M5 13L13 20 20 8 27 20 35 13 30 31H10z") + dot(5, 12, 3) + dot(20, 6, 3.4) + dot(35, 12, 3) +
  face("M12 33h16c0 4 2 7 5 9H7c3-2 5-5 5-9z") + BASE;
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
  king: piece(KING),
  bolt: face("M28 8L13 26.5h8.5L18 40l17-20.5h-9L30.5 8z"),
  knight: piece(KNIGHT),
  pawns: piece(PAWN, { x: 14.5, y: 23, size: 0.42 }) + piece(PAWN, { x: 33.5, y: 23, size: 0.42 }) + piece(PAWN, { x: 24, y: 26, size: 0.56 }),
  cross: face("M19 10h10v9h9v10h-9v9H19v-9h-9V19h9z") + cut("M24 15v18M15 24h18", 1.6),
  lift: piece(ROOK, { y: 19.5, size: 0.5 }) + cord("M16.5 38.5L24 34.5 31.5 38.5", 2.6),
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
  queen: piece(QUEEN),
};

const PLATE = "M11 4.5H37A6.5 6.5 0 0 0 43.5 11V37A6.5 6.5 0 0 0 37 43.5H11A6.5 6.5 0 0 0 4.5 37V11A6.5 6.5 0 0 0 11 4.5z";

/**
 * 紋章の絵（SVG）。大きさは CSS の .emblem で決める。
 * @param {keyof typeof ART} name 絵の名前（core/openings.js の icon）
 * @param {string} color 地の色（#rrggbb）
 */
export function emblem(name, color) {
  const id = `emblem${serial++}`;
  return `<svg class="emblem" viewBox="0 0 48 48" aria-hidden="true">
    <defs>
      <linearGradient id="${id}g" x2="0" y2="1"><stop stop-color="#fff6c8"/><stop offset=".42" stop-color="#ffd05a"/><stop offset=".6" stop-color="#d98f26"/><stop offset="1" stop-color="#ffe08a"/></linearGradient>
      <linearGradient id="${id}f" x2="0" y2="1"><stop stop-color="${mix(color, "#ffffff", 0.22)}"/><stop offset=".5" stop-color="${mix(color, "#1a0b30", 0.12)}"/><stop offset="1" stop-color="${mix(color, "#1a0b30", 0.62)}"/></linearGradient>
      <linearGradient id="${id}a" gradientUnits="userSpaceOnUse" x1="0" y1="8" x2="0" y2="41"><stop stop-color="#ffffff"/><stop offset=".55" stop-color="#fff0c4"/><stop offset="1" stop-color="#f0bd62"/></linearGradient>
    </defs>
    <path d="${PLATE}" fill="${INK}" stroke="${INK}" stroke-width="7.5" stroke-linejoin="round"/>
    <path d="${PLATE}" fill="url(#${id}f)"/>
    <path d="M11 4.5H37A6.5 6.5 0 0 0 43.5 11V20Q24 25 4.5 20V11A6.5 6.5 0 0 0 11 4.5z" fill="#fff" fill-opacity=".16"/>
    <path d="${PLATE}" fill="none" stroke="url(#${id}g)" stroke-width="3.6" stroke-linejoin="round"/>
    <g class="emblem__art" fill="url(#${id}a)" stroke="${INK}" stroke-width="3.4" style="--field:${mix(color, "#1a0b30", 0.2)};--art:url(#${id}a)">${ART[name] ?? ART.king}</g>
  </svg>`;
}
