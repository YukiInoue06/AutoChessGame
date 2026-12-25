/**
 * 録音した曲（assets/bgm）の、どこをどう鳴らすか。scripts/bgm/render.js が書き出すので、手では直さない。
 *
 *   start … 前奏の終わり（なければ曲の頭） / loop … くり返す範囲
 *   cues … 前奏のあとに始める場所。鳴らすたびに順に変える / resume … 止めたところから続ける（位置はどれも秒）
 */

export const RECORDINGS = {
  title: { start: 0.1, loop: [5.814286, 51.528571] },
  shop: { start: 0.1, loop: [4.544444, 40.1], resume: true },
  battle: { start: 3.343243, loop: [9.82973, 61.721622], cues: [3.343243, 42.262162, 16.316216] },
};
