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

/**
 * 同梱の書体をすべて読み込む。
 * ダメージ数値は canvas に描くので、描く前に届いていないと別の書体のまま残ってしまう。
 * 読めなくても端末の書体で遊べるので、失敗や遅れで起動は止めない。
 */
export const loadFonts = () =>
  Promise.race([
    Promise.allSettled([...document.fonts].map((font) => font.load())),
    new Promise((resolve) => setTimeout(resolve, 5000)),
  ]);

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

  /** 読み込みが済んだことを伝えて、触れてもらうのを待つ。触れる前は、ブラウザが音を出させてくれない */
  touch() {
    this.el.dataset.state = "ready";
    this.label.textContent = "タップしてはじめる";
    return new Promise((resolve) => {
      this.el.addEventListener("click", resolve, { once: true });
      window.addEventListener("keydown", resolve, { once: true });
    });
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
