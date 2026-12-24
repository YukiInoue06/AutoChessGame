/**
 * 起動時のローディング画面。
 *
 * 見た目は index.html と styles.css だけで完結していて、JS の読み込み中から出ている。
 * ここでは進み具合の更新と、終わったときの片付けだけを受け持つ。
 */

/** 画面が一度描き直されるまで待つ。裏のタブでは rAF が来ないので、時間でも進める */
const nextPaint = () =>
  new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve));
    setTimeout(resolve, 120);
  });

export class Loading {
  constructor(el) {
    this.el = el;
    this.bar = el.querySelector(".loading__bar");
    this.fill = el.querySelector(".loading__fill");
    this.label = el.querySelector(".loading__label");
  }

  /**
   * 進み具合（0〜1）と、これから始める作業を出す。
   * 続く重い処理で画面が固まる前に表示が変わるよう、描き直しを待ってから戻る。
   */
  report(ratio, text) {
    this.fill.style.transform = `scaleX(${ratio})`;
    this.bar.setAttribute("aria-valuenow", Math.round(ratio * 100));
    this.label.textContent = text;
    return nextPaint();
  }

  /** 薄れて消える。消えるのを待たずに下の画面を操作できる */
  finish() {
    this.fill.style.transform = "scaleX(1)";
    this.el.dataset.state = "done";
    setTimeout(() => this.el.remove(), 600);
  }

  fail() {
    this.el.dataset.state = "error";
  }
}
