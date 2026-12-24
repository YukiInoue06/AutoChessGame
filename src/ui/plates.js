/**
 * ゲーム中のボタンに使う、金枠の銘板の絵。ホームの大きなボタン（home.js）と同じ意匠。
 *
 * ボタンの幅は文字や画面で変わるので、絵を「左端・中央・右端」に分けて CSS の border-image で
 * 貼り、中央だけを伸ばす。絵は起動時に作って :root の変数に入れておき、styles.css から
 * var(--wide-blue) のように使う。押している間の絵は --wide-blue-down。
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

/** 絵を CSS の変数に入れる。data-plates が付くまでは、CSS は枠なしの簡単な姿で出す */
export function installPlates(root = document.documentElement) {
  for (const [name, colors] of Object.entries(COLORS)) {
    for (const shape of Object.keys(SHAPES)) {
      for (const down of [false, true]) {
        const url = `url("data:image/svg+xml,${encodeURIComponent(draw(shape, colors, down))}")`;
        root.style.setProperty(`--${shape}-${name}${down ? "-down" : ""}`, url);
      }
    }
  }
  root.dataset.plates = "true";
}
