/**
 * 譜面の書き方。曲を鳴らす側（score.js の Player、scripts/bgm の Band）は、note() だけを用意すればよい。
 *
 * "A3:6" は「A3 を16分音符6つぶん」。"-" は休み、"+" は和音、"|" は小節の区切り（読みやすさのためだけ）。
 * 長さのあとに "'" を付けると短く切り、">" を付けると強く弾く。
 */

/** 和音。根音（A2〜G#3）・3度・5度と、上を走る音階で上げておく音 */
export const CHORDS = {
  Am: ["A2", "C3", "E3"],
  C: ["C3", "E3", "G3"],
  Dm: ["D3", "F3", "A3"],
  D: ["D3", "F#3", "A3", "F"],
  E: ["E2", "G#2", "B2", "G"],
  Em: ["E3", "G3", "B3"],
  F: ["F2", "A2", "C3"],
  G: ["G2", "B2", "D3"],
};
/**
 * 伸ばす和音の並べ方。どの声部も、次の和音へなるべく近い音で動く。
 * Dm の3度は旋律が E を歌うときにぶつかるので、旋律にまかせて抜いてある。
 */
export const VOICED = { Am: "A3+C4+E4", C: "G3+C4+E4", Dm: "A3+D4", D: "A3+D4+F#4", E: "G#3+B3+E4", Em: "G3+B3+E4", F: "A3+C4+F4", G: "G3+B3+D4" };

export const up = (note, octaves) => note.replace(/\d/g, (d) => +d + octaves);
const LETTERS = "CDEFGAB";
/** 音階の上で n 段動かす。sharp の音名は半音上げる（和音が E なら G は G#） */
function climb(note, n, sharp) {
  const at = LETTERS.indexOf(note[0]) + 7 * +note.at(-1) + n;
  const letter = LETTERS[at % 7];
  return `${letter}${letter === sharp ? "#" : ""}${Math.floor(at / 7)}`;
}

/** 譜面を読んで、1音ずつ note() を呼ぶ。少しずつ進められるように、どれもジェネレーターになっている */
export class Notation {
  /**
   * 旋律や、書き出した伴奏。
   * @param {number} vel 強さ
   * @param {object} [how]
   * @param {number} [how.to] 終わりの強さ。だんだん強く（弱く）する
   * @param {number} [how.octaves] ずらすオクターブ
   * @param {number} [how.span] 音符の長さのうち、鳴らす割合
   */
  *line(name, bar, score, vel, { to = vel, octaves = 0, span = 0.97 } = {}) {
    const words = score.split(/[\s|]+/).filter(Boolean).map((word) => /^([^:]+):(\d+)(['>]*)$/.exec(word));
    const total = words.reduce((sum, [, , len]) => sum + +len, 0);
    let at = 0;
    for (const [, tones, len, mark] of words) {
      if (tones !== "-") {
        // 小節の頭を少し強く、短い音を少し弱く弾くと、歌のまとまりが出る
        const lean = at % 16 === 0 ? 0.05 : +len <= 2 ? -0.05 : 0;
        const force = Math.max(0.05, Math.min(1, vel + (to - vel) * (at / total) + lean + (mark.includes(">") ? 0.15 : 0)));
        for (const tone of tones.split("+")) {
          this.note(name, bar * 16 + at, octaves ? up(tone, octaves) : tone, +len * (mark.includes("'") ? 0.45 : span), force);
          yield;
        }
      }
      at += +len;
    }
  }

  /** 打楽器の打ち方。1文字が16分音符で、数字は強さ（9 が最大）、"." は休み */
  *beat(name, bar, tone, pattern, gain = 1) {
    for (const [i, c] of [...pattern.replace(/\s/g, "")].entries()) {
      if (c !== ".") this.note(name, bar * 16 + i, tone, 1, (+c / 9) * gain);
      if (i % 8 === 7) yield;
    }
  }

  /** 細かく打ち続けて、だんだん強く（弱く）する */
  *roll(name, at, length, tone, from, to) {
    for (let i = 0; i < length * 2; i++) {
      // 右手と左手で、わずかに強さが違う
      this.note(name, at + i / 2, tone, 1, Math.round((from + (to - from) * (i / (length * 2))) * (i % 2 ? 11 : 12)) / 12);
      if (i % 8 === 7) yield;
    }
  }

  /** 弦の駆け足。和音の音から音階を上り下りする */
  *run(name, bar, chords, vel, { octaves = 1, every = 1, to = vel } = {}) {
    const shape = [0, 1, 2, 1, 0, -3, 0, 1, 2, 1, 2, 3, 4, 3, 2, 1];
    for (const [i, id] of chords.entries()) {
      const [root, , , sharp] = CHORDS[id];
      const force = vel + (to - vel) * (i / chords.length);
      for (let s = 0; s < 16; s += every) {
        const lean = s % 8 === 0 ? 0.22 : s % 4 === 0 ? 0.1 : 0;
        this.note(name, (bar + i) * 16 + s, climb(up(root, octaves), shape[s], sharp), 1, Math.min(1, force + lean));
      }
      yield;
    }
  }

  /** 分散和音。上って、下りる */
  *arpeggio(name, bar, chords, vel, { octaves = 1, length = 2 } = {}) {
    for (const [i, id] of chords.entries()) {
      const [root, third, fifth] = CHORDS[id].map((n) => up(n, octaves));
      const tones = [up(root, -1), fifth, up(root, 1), up(third, 1), up(fifth, 1), up(third, 1), up(root, 1), fifth];
      for (const [s, tone] of tones.entries()) this.note(name, (bar + i) * 16 + s * 2, tone, length, s === 0 ? vel + 0.2 : vel);
      yield;
    }
  }

  /** 和音を1小節ずつ伸ばす */
  hold(name, bar, chords, vel, how) {
    return this.line(name, bar, chords.map((id) => `${VOICED[id]}:16`).join(" "), vel, how);
  }
}
