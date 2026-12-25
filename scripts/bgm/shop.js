/**
 * ショップと配置の曲（108BPM、ハ長調）。
 * 主題と同じ「上へ跳ねて、下りてくる」形を、はじく弦の上で木管が軽やかに歌う16小節。
 */

import { CHORDS, up, VOICED } from "./notation.js";

/** 楽器ごとの音量（dB） */
const MIX = {
  violins: -2,
  violas: 0,
  cellos: -1,
  basses: 2,
  flute: 0,
  oboe: -4,
  clarinet: 0,
  bassoon: -5,
  harp: -7,
  glock: -8,
  tambourine: -13,
  triangle: -18,
};

/** 小節ごとの和音。1小節に2つ並べたものは、半分ずつ */
const HARMONY = ["C", "Am", "F", "G", "C", "Am", "Dm G", "C", "F", "G", "Em", "Am", "F", "G", "C", "G"].map((bar) => bar.split(" "));
const TUNE =
  "C5:4 G5:6 F5:2' E5:2' D5:2' | E5:4 C5:4 A4:4 C5:2' D5:2' | F5:4 A5:6 G5:2' F5:2' E5:2' | D5:8 -:2 G4:2' A4:2' B4:2' |" +
  "C5:4 G5:6 F5:2' E5:2' D5:2' | E5:4 A5:6 G5:2' F5:2' E5:2' | F5:4 D5:4 B4:4 D5:4 | C5:10 -:6";
const MIDDLE =
  "A5:4 F5:2' G5:2' A5:4 C6:4 | B5:4 G5:2' A5:2' B5:8 | G5:4 E5:2' F5:2' G5:4 B5:4 | A5:6 G5:2 E5:8 |" +
  "F5:4 A5:4 C6:4 A5:4 | G5:4 B5:4 A5:4 G5:4 | E5:6 G5:6 F5:2' E5:2' | D5:8 G4:4' B4:4'";

function* play(p) {
  // ---- 伴奏: 低い弦と高い弦が、かわるがわるはじく ----
  for (const [bar, ids] of HARMONY.entries()) {
    for (let beat = 0; beat < 4; beat++) {
      const id = ids[Math.floor((beat * ids.length) / 4)];
      const [root, , fifth] = CHORDS[id];
      const at = bar * 16 + beat * 4;
      if (beat % 2 === 0) {
        const tone = beat === 2 && ids.length === 1 ? (fifth > "E3" ? up(fifth, -1) : fifth) : root;
        p.note("cellosPizz", at, tone, 2, 0.95);
        p.note("bassesPizz", at, up(root, -1), 2, 0.7);
      } else {
        for (const tone of VOICED[id].split("+")) p.note("violasPizz", at, tone, 2, 0.5);
        p.note("violinsPizz", at + 2, up(VOICED[id].split("+").at(-1), 1), 2, 0.6);
      }
    }
  }

  // ---- 前半: クラリネットの歌。後ろでファゴットが相づちを打つ ----
  yield* p.line("clarinet", 0, TUNE, 0.72);
  yield* p.line("oboe", 4, TUNE.split("|").slice(4).join("|"), 0.5);
  yield* p.line("bassoon", 0, "C4:8 B3:4 G3:4 | A3:8 E3:8 | F3:8 A3:4 C4:4 | B3:4 G3:2' A3:2' B3:2' C4:2' D4:4 | E4:8 D4:4 B3:4 | C4:8 A3:8 | A3:4 F3:4 G3:4 B3:4 | C4:4 E3:2' G3:2' C4:4 G3:4", 0.55);
  yield* p.line("flute", 3, "-:8 G5:2' B5:2' D6:4 | E6:4 -:12", 0.6);
  yield* p.line("flute", 7, "-:4 E5:2' G5:2' C6:4 E6:4", 0.6);

  // ---- 後半: フルートとグロッケンが受け取り、弦が下からふくらむ ----
  yield* p.line("flute", 8, MIDDLE, 0.75);
  yield* p.line("glockPizz", 8, "A5:4 -:8 C6:4 | B5:4 -:4 B5:8 | G5:4 -:8 B5:4 | A5:8 E5:8 | F5:4 A5:4 C6:4 A5:4 | G5:4 B5:4 A5:4 G5:4 | E5:8 G5:8 | D5:8 -:8", 0.6);
  yield* p.line("violinsSoft", 8, "C5:16 | D5:16 | B4:16 | C5:16 | C5:8 F5:8 | D5:8 F5:8 | G5:8 E5:8 | D5:8 B4:8", 0.2, { to: 0.45, span: 1.02 });
  yield* p.line("cellosSoft", 8, "A3:8 C4:8 | B3:8 D4:8 | E4:8 B3:8 | C4:8 A3:8 | A3:4 C4:4 F4:4 C4:4 | D4:8 B3:8 | C4:8 G3:4 A3:4 | B3:8 G3:8", 0.42, { to: 0.6, span: 1.02 });
  yield* p.arpeggio("harpPizz", 8, HARMONY.slice(8).map(([id]) => id), 0.5);
  yield* p.line("clarinet", 14, "C5:6 E5:6 D5:2' C5:2' | B4:8 G4:4' G4:4'", 0.6);
  yield* p.line("oboe", 11, "-:8 C6:2' B5:2' A5:2' G5:2'", 0.6);

  // ---- 打楽器は飾りだけ ----
  for (let bar = 0; bar < 16; bar++) yield* p.beat("tambourine", bar, "C4", bar < 8 ? "....5.......5..." : "..2.5.2...2.5.33");
  for (const bar of [0, 4, 8, 10, 12, 14]) p.note("triangle", bar * 16, "C4", 1, 0.6);
}

// 何度も開くところなので、毎回頭からにはせず、前に止めたところから続ける
export const shop = { bpm: 108, bars: 16, mix: MIX, loudness: -17.3, play, seam: 2, resume: true };
