/**
 * ラウンドの勝ち負けを見せる演出。
 *
 * 文字が1つずつ打ち込まれ、光と紙吹雪がはじけて、リボンが開く。
 * 勝ちは月桂冠を付けたキング、負けは倒れるキング（チェスの投了の合図）を飾る。
 * 盤で喜ぶコマが隠れないように、盤より上に出す。画面を叩けば途中で飛ばせる。
 *
 * 動きの時刻は styles.css の「勝敗の演出」にある。紙吹雪だけは数が多いので canvas に描く。
 */

/** 文字が打ち込まれ終わって、光がはじける時刻（秒） */
const IMPACT = 0.62;
/** 見せる長さと、消えるのにかける時間（ミリ秒） */
const HOLD = 2350;
const LEAVE = 260;
/** 決着の瞬間に盤を叩いていた指で、飛ばしてしまわないための間 */
const GUARD = 350;

const measure = document.createElement("canvas").getContext("2d");
let serial = 0;

/**
 * 縁取りを重ねた見出し。奥から「厚み・濃い縁・明るい縁・塗り・走る光」の順に重ねる。
 * CSS の縁取りだと M や A の角がトゲのように飛び出すので、角を丸められる SVG の文字で描く。
 * 大きさは font-size で決まる（viewBox の 100 が 1em）。
 * @param {"win"|"lose"|"info"|"danger"} tone 配色（styles.css）
 */
export function lettering(text, tone) {
  measure.font = `800 100px ${getComputedStyle(document.documentElement).getPropertyValue("--font-display")}`;
  let x = 0;
  const letters = [...text].map((c, i) => {
    const at = x;
    x += measure.measureText(c).width + 5;
    return `<text x="${at.toFixed(1)}" y="86" style="--i:${i}">${c}</text>`;
  });
  const width = Math.round(x - 5);
  const all = letters.join("");
  const id = `lettering${serial++}`;
  return `<svg class="lettering" data-tone="${tone}" viewBox="0 0 ${width} 112" style="width:${width / 100}em" role="img" aria-label="${text}">
    <defs>
      <linearGradient id="${id}f" gradientUnits="userSpaceOnUse" x1="0" y1="14" x2="0" y2="88">
        ${[0, 0.4, 0.56, 0.78, 1].map((at, i) => `<stop offset="${at}" stop-color="var(--fill${i})"/>`).join("")}
      </linearGradient>
      <linearGradient id="${id}s">
        <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <clipPath id="${id}c">${all}</clipPath>
    </defs>
    <g class="lettering__edge" transform="translate(0 7)">${all}</g>
    <g class="lettering__edge">${all}</g>
    <g class="lettering__rim">${all}</g>
    <g fill="url(#${id}f)">${all}</g>
    <g clip-path="url(#${id}c)">
      <rect class="lettering__shine" style="--far:${width + 90}px" x="-80" width="70" height="112" fill="url(#${id}s)"/>
    </g>
  </svg>`;
}

const KING = `
  <path d="M47 6h8v7h8v8h-8v9h-8v-9h-8v-8h8z"/>
  <path d="M51 28c14 0 25 9 19 24H32c-6-15 5-24 19-24z"/>
  <path d="M31 51h40v8H31z"/>
  <path d="M39 59h24c0 15 4 27 11 36H28c7-9 11-21 11-36z"/>
  <path d="M25 95h52v8H25z"/>
  <path d="M22 103h58l4 13H18z"/>`;

/** 月桂冠の片側。根元から先へ、葉を小さくしながら並べる */
function laurel() {
  let leaves = "";
  for (let i = 0; i < 7; i++) {
    const a = ((106 + i * 17) * Math.PI) / 180;
    const x = 51 + Math.cos(a) * 58;
    const y = 62 + Math.sin(a) * 56;
    const size = 1 - i * 0.07;
    for (const side of [24, -42]) {
      const turn = (a * 180) / Math.PI + 90 + side;
      leaves += `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(0)}) scale(${size.toFixed(2)})" d="M0 0C5-7 15-8 23 0 15 8 5 7 0 0z"/>`;
    }
  }
  return leaves;
}

const crest = (win) => `
  <svg class="verdict__crest" viewBox="0 0 150 120" aria-hidden="true">
    <defs>
      <linearGradient id="verdictKing" x1="0" y1="0" x2="1" y2="1">
        ${win ? '<stop offset="0" stop-color="#fffdf2"/><stop offset="0.55" stop-color="#f6d98a"/><stop offset="1" stop-color="#d1922e"/>' : '<stop offset="0" stop-color="#aeb4c6"/><stop offset="0.5" stop-color="#6d7288"/><stop offset="1" stop-color="#3c3f52"/>'}
      </linearGradient>
    </defs>
    <g transform="translate(24 0)">
    ${win ? `<g class="verdict__laurel">${laurel()}</g><g transform="translate(102 0) scale(-1 1)"><g class="verdict__laurel">${laurel()}</g></g>` : ""}
    <g class="verdict__king" fill="url(#verdictKing)">${KING}</g>
    </g>
  </svg>`;

const HEART = "M12 21C5 15 2 11 2 7a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 4-3 8-10 14z";
/** 残りライフ。最後の1つが、割れて落ちる */
const hearts = (left) => `
  <div class="verdict__hearts" role="img" aria-label="残りライフ ${left}">
    ${`<svg viewBox="0 0 24 24"><path d="${HEART}"/></svg>`.repeat(left)}
    <svg viewBox="0 0 24 24" class="is-lost">
      <path class="verdict__hollow" d="${HEART}"/>
      <path class="verdict__half" d="M12 6 9.5 10l4 3-1.5 8C5 15 2 11 2 7a5 5 0 0 1 10-1z"/>
      <path class="verdict__half" d="M12 6 9.5 10l4 3-1.5 8c7-6 10-10 10-14a5 5 0 0 0-10-1z"/>
    </svg>
  </div>`;

export class Verdict {
  /**
   * @param {{win:boolean, round:number, streak:number, life:number}} result
   *   round … いま戦ったラウンド / life … 負けたあとの残りライフ
   * @returns {Promise<void>} 見せ終わるか、飛ばされたら解決する
   */
  play({ win, round, streak, life }) {
    const el = document.createElement("div");
    el.className = "verdict";
    el.dataset.tone = win ? "win" : "lose";
    el.innerHTML = `
      <div class="verdict__shade"></div>
      <div class="verdict__stage">
        <div class="verdict__light"><div class="verdict__rays"></div><div class="verdict__burst"></div></div>
        ${crest(win)}
        ${lettering(win ? "VICTORY" : "DEFEAT", win ? "win" : "lose")}
        <div class="verdict__ribbon"><span>ラウンド ${round} ${win ? "突破" : "敗北"}</span></div>
        ${win ? (streak > 1 ? `<div class="verdict__streak">${streak}連勝</div>` : "") : hearts(life)}
      </div>
      <canvas class="verdict__motes" aria-hidden="true"></canvas>
    `;
    document.body.append(el);
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stopMotes = calm ? () => {} : scatter(el, win);

    return new Promise((resolve) => {
      const born = performance.now();
      const listening = new AbortController();
      const finish = () => {
        clearTimeout(timer);
        listening.abort();
        el.dataset.leaving = "true";
        setTimeout(() => {
          stopMotes();
          el.remove();
          resolve();
        }, LEAVE);
      };
      const skip = () => performance.now() - born > GUARD && finish();
      const timer = setTimeout(finish, HOLD);
      el.addEventListener("pointerdown", skip, { signal: listening.signal });
      addEventListener("keydown", (e) => ["Enter", "Escape", " "].includes(e.key) && skip(), { signal: listening.signal });
    });
  }
}

// ---------------------------------------------------------------- 紙吹雪と火の粉

const CONFETTI = ["#ffe9a8", "#f5c451", "#d8922b", "#ffffff", "#5ad2ff", "#3f7fe0"];
const ASH = ["#6b6f82", "#4a4d5e", "#8a5a56", "#ff6a4a", "#ff9a5a"];
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (a, b) => a + Math.random() * (b - a);

/** 粒を撒いて描き続ける。止める関数を返す */
function scatter(el, win) {
  const canvas = el.querySelector("canvas");
  const { clientWidth: w, clientHeight: h } = canvas;
  const dpr = Math.min(devicePixelRatio, 1.5);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext("2d");
  const word = el.querySelector(".lettering").getBoundingClientRect();
  const motes = win ? confetti(w, h, word) : ash(w, h);

  const born = performance.now();
  let id = 0;
  const draw = () => {
    const now = (performance.now() - born) / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    for (const m of motes) {
      const t = now - m.at;
      if (t < 0 || t > m.life) continue;
      // 空気の抵抗で失速しながら、重さで落ちる
      const glide = (1 - Math.exp(-m.drag * t)) / m.drag;
      const x = m.x + m.vx * glide + Math.sin(t * m.sway + m.turn) * m.drift;
      const y = m.y + m.vy * glide + m.fall * (t - glide);
      ctx.globalAlpha = Math.min(1, (m.life - t) / (m.life * 0.35)) * m.alpha;
      ctx.fillStyle = m.color;
      ctx.translate(x, y);
      if (m.star) {
        // またたく星
        const s = m.size * Math.sin((t / m.life) * Math.PI);
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const r = i % 2 ? s * 0.16 : s;
          ctx.lineTo(Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r);
        }
        ctx.fill();
      } else {
        ctx.rotate(m.turn + t * m.spin);
        ctx.scale(1, Math.cos(t * m.flip + m.turn)); // ひらひらと裏返る
        ctx.fillRect(-m.size / 2, -m.size * m.slim * 0.5, m.size, m.size * m.slim);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    id = requestAnimationFrame(draw);
  };
  id = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(id);
}

const FLAKE = { drag: 2.6, sway: 3, drift: 6, alpha: 1, slim: 0.55 };
const flake = () => ({ ...FLAKE, turn: between(0, 6.3), spin: between(-5, 5), flip: between(6, 13) });

function confetti(w, h, word) {
  const unit = Math.min(w, h) / 390;
  const cx = word.left + word.width / 2;
  const cy = word.top + word.height / 2;
  const motes = [];
  // 文字の後ろからはじける
  for (let i = 0; i < 54; i++) {
    const a = between(0, Math.PI * 2);
    const speed = between(260, 780) * unit;
    motes.push({ ...flake(), x: cx + Math.cos(a) * word.width * 0.2, y: cy, vx: Math.cos(a) * speed * 1.25, vy: Math.sin(a) * speed * 0.8 - 120 * unit, fall: between(120, 220) * unit, at: IMPACT, life: between(1.1, 2), size: between(5, 10) * unit, color: pick(CONFETTI) });
  }
  // 左右の下から打ち上がる
  for (let i = 0; i < 44; i++) {
    const k = i % 2 ? 1 : -1;
    motes.push({ ...flake(), x: k > 0 ? -10 : w + 10, y: h * 0.7, vx: k * between(0.35, 1.5) * w, vy: -between(0.7, 1.75) * h, fall: between(150, 240) * unit, at: IMPACT + between(0.05, 0.3), life: between(1.3, 2), size: between(6, 11) * unit, color: pick(CONFETTI) });
  }
  // 文字のまわりでまたたく
  for (let i = 0; i < 16; i++) {
    motes.push({ ...FLAKE, star: true, turn: 0, x: cx + between(-0.56, 0.56) * word.width, y: cy + between(-0.95, 0.75) * word.height, vx: 0, vy: 0, fall: 0, drift: 0, at: between(IMPACT, 2), life: between(0.35, 0.6), size: between(7, 15) * unit, color: "#fffbe6" });
  }
  return motes;
}

/** 灰が降り、火の粉が混じる */
function ash(w, h) {
  const unit = Math.min(w, h) / 390;
  return Array.from({ length: 46 }, () => ({
    ...flake(), flip: between(1, 4), drift: 14, alpha: 0.8, slim: 0.8,
    x: between(0, w), y: between(-0.1, 0.5) * h, vx: between(-20, 20), vy: 0, fall: between(60, 150) * unit,
    at: between(0, 1.2), life: between(1.2, 2.2), size: between(2.5, 6) * unit, color: pick(ASH),
  }));
}
