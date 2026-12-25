/**
 * チュートリアルの案内役。
 *
 * 押してほしいところだけを明るく残して、ほかを暗い幕で覆う。幕は指も通さないので、
 * 案内と違うところを押して迷うことがない。幕の穴は毎フレーム測り直すので、
 * 画面が動いたり向きが変わったりしても、押すところについていく。
 *
 * 何をいつ見せるかは src/tutorial.js が決める。
 */

/** 穴と吹き出し、吹き出しと画面の端のあいだ */
const GAP = 32;
const EDGE = 10;
/** 穴を、押すところより少し広げるぶん */
const PAD = 5;

/** 下を指す金のしるし */
const POINTER = `<svg class="coach__pointer" viewBox="-20 -22 40 44" aria-hidden="true"><path d="M-9-18H9V-1H18L0 18-18-1H-9z"/></svg>`;

const pathOf = ({ x, y, w, h }) => `M${x} ${y}h${w}v${h}h${-w}z`;
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** 重なった穴は、両方を囲む1つの穴にまとめる。重ねたまま抜くと、重なったところが塗られてしまう */
function united(rects) {
  const out = [];
  for (let r of rects) {
    for (let i; (i = out.findIndex((o) => overlap(o, r))) >= 0; ) {
      const [o] = out.splice(i, 1);
      const [x, y] = [Math.min(o.x, r.x), Math.min(o.y, r.y)];
      r = { x, y, w: Math.max(o.x + o.w, r.x + r.w) - x, h: Math.max(o.y + o.h, r.y + r.h) - y };
    }
    out.push(r);
  }
  return out;
}
/** 画面全体から穴を抜いた形。穴どうしは重なっていないこと */
const cutOut = ({ w, h }, holes) => `path(evenodd, "M0 0H${w}V${h}H0z${holes.map(pathOf).join("")}")`;

export class Coach {
  /** @param {{face:string, onQuit:()=>void}} opts face は案内役の顔の HTML */
  constructor({ face, onQuit }) {
    const el = document.createElement("div");
    el.className = "coach";
    el.innerHTML = `
      <div class="coach__veil"></div>
      <div class="coach__block"></div>
      <div class="coach__rings"></div>
      <section class="coach__panel" role="status">
        <div class="coach__face">${face}</div>
        <div class="coach__words">
          <b class="coach__title"></b>
          <p class="coach__text"></p>
        </div>
        <div class="coach__foot">
          <button type="button" class="coach__quit" data-act="quit">やめる</button>
          <button type="button" class="btn btn--gold coach__next" data-act="next">次へ</button>
        </div>
      </section>`;
    document.body.append(el);
    document.documentElement.dataset.coach = "guiding";
    const at = (name) => el.querySelector(`.coach__${name}`);
    this.el = { root: el, veil: at("veil"), block: at("block"), rings: at("rings"), panel: at("panel"), title: at("title"), text: at("text"), next: at("next") };
    /** いま見せている手順 */
    this.step = null;
    at("quit").addEventListener("click", onQuit);
    this.el.next.addEventListener("click", () => this.step?.onNext?.());

    // 幕は指しか止められないので、キーボードからの操作もここで止める
    this._onKey = (e) => {
      if (!this.step || this.step.passive || el.contains(document.activeElement)) return;
      if (["Space", "Enter", "Tab"].includes(e.code)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener("keydown", this._onKey, { capture: true });
  }

  dispose() {
    window.removeEventListener("keydown", this._onKey, { capture: true });
    this.el.root.remove();
    delete document.documentElement.dataset.coach;
    this.step = null;
  }

  /**
   * @param {null|{
   *   id:string, title:string, text:string,
   *   targets?:()=>object[], free?:()=>object[], look?:()=>object[],
   *   passive?:boolean, delay?:number, next?:string, onNext?:()=>void,
   * }} step
   *   targets … 押してほしいところ。光る枠が付く
   *   free    … 押してもかまわないところ
   *   look    … 見てほしいだけのところ。明るいが、押せない
   *     どれも要素か {x, y, w, h} を並べて返す
   *   passive … 幕をかけない。戦いを見ながら読む案内
   *   delay   … 見出しの演出が終わるまで、出すのを待つミリ秒。待つ間も操作は止める
   *   next    … 押すところが無いときの「次へ」の文字
   */
  show(step) {
    if (this.step?.id === step?.id) return;
    this.step = step;
    const { root, panel, title, text, next } = this.el;
    root.dataset.on = step ? "true" : "false";
    document.documentElement.dataset.coach = step?.passive ? "watching" : "guiding";
    if (!step) return;
    this.since = performance.now();
    root.dataset.passive = step.passive ? "true" : "false";
    title.textContent = step.title;
    text.innerHTML = step.text;
    next.hidden = !step.next;
    if (step.next) next.textContent = step.next;
    // 同じ吹き出しを使い回すので、中身が変わったことが分かるように出し直す
    panel.style.animation = "none";
    void panel.offsetWidth;
    panel.style.animation = "";
    this.update();
  }

  /** 毎フレーム呼ぶ。押すところを測り直して、幕の穴・枠・吹き出しを合わせる */
  update() {
    const { step } = this;
    if (!step) return;
    const waiting = performance.now() - this.since < (step.delay ?? 0);
    this.el.root.dataset.waiting = waiting ? "true" : "false";
    const rects = (list) => (waiting ? [] : (list?.() ?? []).map(toRect).filter(Boolean));
    let targets = rects(step.targets);
    if (!targets.length && !waiting) {
      // 押すところがスクロールで隠れたら、見えるところへ戻す
      const lost = step.targets?.()[0];
      if (lost instanceof Element) lost.scrollIntoView({ block: "nearest" });
      targets = rects(step.targets);
    }
    const open = [...targets, ...rects(step.free)];
    const holes = [...open, ...rects(step.look)];
    const { root, next, panel } = this.el;
    const screen = { w: root.clientWidth, h: root.clientHeight };
    const shape = JSON.stringify([targets, open, holes, screen, waiting, step.id, panel.offsetHeight, next.hidden]);
    if (shape === this._shape) return;
    this._shape = shape;
    this.el.veil.style.clipPath = cutOut(screen, united(holes));
    this.el.block.style.clipPath = cutOut(screen, united(open));
    this._drawRings(targets);
    this._place(screen, targets, holes);
  }

  _drawRings(targets) {
    const box = this.el.rings;
    while (box.children.length > targets.length) box.lastChild.remove();
    while (box.children.length < targets.length) {
      const ring = document.createElement("div");
      ring.className = "coach__ring";
      box.append(ring);
    }
    targets.forEach(({ x, y, w, h }, i) => {
      const ring = box.children[i];
      Object.assign(ring.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
      // 指すしるしは1つだけ。いくつも出すと、どれから押すのか迷う
      if (i === 0 && !ring.firstChild) ring.innerHTML = POINTER;
    });
  }

  /** 吹き出しを、押すところを隠さない、いちばん近いすき間に置く */
  _place(screen, targets, holes) {
    const { panel, rings } = this.el;
    const { offsetWidth: w, offsetHeight: h } = panel;
    const low = screen.h - EDGE - h;
    const mid = targets[0] ?? holes[0];
    let top = low;
    if (mid && !this.step.passive) {
      // 押すところを避けた、縦のすき間を並べる
      const spans = holes.map((r) => [r.y - GAP, r.y + r.h + GAP]).sort((a, b) => a[0] - b[0]);
      const gaps = [];
      let from = EDGE;
      for (const [a, b] of [...spans, [screen.h - EDGE, Infinity]]) {
        if (a - from >= h) gaps.push([from, a]);
        from = Math.max(from, b);
      }
      const center = mid.y + mid.h / 2;
      const spots = gaps.map(([a, b]) => Math.max(a, Math.min(b - h, center < a ? a : b - h)));
      top = spots.sort((a, b) => Math.abs(a + h / 2 - center) - Math.abs(b + h / 2 - center))[0] ?? (center > screen.h / 2 ? EDGE : low);
    }
    const x = mid && !this.step.passive ? mid.x + mid.w / 2 : screen.w / 2;
    panel.style.left = `${Math.round(Math.max(EDGE, Math.min(screen.w - EDGE - w, x - w / 2)))}px`;
    panel.style.top = `${Math.round(top)}px`;
    // 吹き出しのある側から指す
    rings.dataset.from = mid && top > mid.y ? "below" : "above";
  }
}

/** 要素か {x,y,w,h} を、少し広げた四角にそろえる。スクロールで大半が隠れているものは無いことにする */
function toRect(it) {
  if (!(it instanceof Element)) return it;
  if (!it.isConnected) return null;
  const r = it.getBoundingClientRect();
  let [top, bottom] = [r.top - PAD, r.bottom + PAD];
  const box = it.closest(".overlay__panel")?.getBoundingClientRect();
  if (box) [top, bottom] = [Math.max(top, box.top), Math.min(bottom, box.bottom)];
  if (!r.height || bottom - top < r.height * 0.7) return null;
  return { x: Math.round(r.left - PAD), y: Math.round(top), w: Math.round(r.width + PAD * 2), h: Math.round(bottom - top) };
}
