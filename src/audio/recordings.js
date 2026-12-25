/**
 * 録音した曲（assets/bgm）の、どこをどう鳴らすか。scripts/bgm/render.js が書き出すので、手では直さない。
 *
 *   intro … 前奏の終わり / loop … くり返す範囲 / cues … 前奏のあとに始める場所。鳴らすたびに順に変える（どれも秒）
 */

export const RECORDINGS = {
  battle: { intro: 3.343243, loop: [9.82973, 61.721622], cues: [3.343243, 42.262162, 16.316216] },
};
