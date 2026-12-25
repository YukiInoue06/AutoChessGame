/**
 * タイトルと作戦選びの曲（84BPM、イ短調）。
 * ハープと静かな弦の上で、ホルンがひとりで主題を吹き始め、後半は全員で歌い上げる16小節。最後は静まって、頭の独奏へ戻る。
 */

import { CHORDS } from "./notation.js";

/** 楽器ごとの音量（dB） */
const MIX = {
  violins: 0,
  violas: -3,
  cellos: -1,
  basses: 0,
  flute: -4,
  oboe: -7,
  clarinet: -5,
  bassoon: -8,
  horn: 3,
  horns: 0,
  trumpets: -1,
  trombone: -4,
  harp: -4,
  timpani: 0,
  bassDrum: 1,
  cymbals: -5,
  swell: -8,
};

/** 主題 */
const THEME =
  "A3:6 E4:6 D4:2 C4:2 | C4:6 A3:6 B3:2 C4:2 | E4:6 G4:6 F4:2 E4:2 | D4:10 B3:2 C4:2 D4:2 |" +
  "E4:6 A4:6 G4:2 F4:2 | F4:6 C4:6 D4:2 E4:2 | F4:6 E4:6 D4:4 | E4:12 -:4";
/** 1オクターブ上へ広げた主題と、すぐ下で支える声部 */
const THEME_HIGH =
  "A4:6 E5:6 D5:2 C5:2 | C5:6 A4:6 B4:2 C5:2 | E5:6 G5:6 F5:2 E5:2 | D5:10 B4:2 C5:2 D5:2 |" +
  "C5:6 F5:6 E5:2 F5:2 | G5:6 D5:6 E5:2 F5:2 | E5:6 C5:6 B4:2 A4:2 | B4:8 G#4:8";
const THEME_UNDER =
  "E4:6 C5:6 B4:2 A4:2 | A4:6 F4:6 G4:2 A4:2 | C5:6 E5:6 D5:2 C5:2 | B4:10 G4:2 A4:2 B4:2 |" +
  "A4:6 A4:6 G4:2 A4:2 | B4:6 B4:6 C5:2 D5:2 | C5:6 A4:6 E4:4 | G#4:8 E4:8";

const FIRST = ["Am", "F", "C", "G", "Am", "F", "Dm", "E"];
const SECOND = ["Am", "F", "C", "G", "F", "G", "Am", "E"];

function* play(p) {
  // ---- 1〜8小節: ハープと静かな弦の上で、ホルンがひとりで主題を吹く ----
  yield* p.line("hornSoft", 0, THEME, 0.72, { span: 1.02 });
  yield* p.arpeggio("harpPizz", 0, FIRST, 0.6);
  yield* p.hold("violasSoft", 0, FIRST, 0.2, { to: 0.45, span: 1.02 });
  yield* p.line("violinsSoft", 0, "E5:16 | F5:8 C5:8 | G5:16 | D5:8 B4:8 | C5:8 E5:8 | C5:8 A4:8 | D5:12 F5:4 | E5:8 G#4:4 B4:4", 0.2, { to: 0.6, span: 1.02 });
  yield* p.line("cellosSoft", 0, "A2:16 | F2:16 | C3:16 | G2:16 | A2:8 E3:8 | F2:8 A2:8 | D3:8 A2:8 | E2:8 G#2:8", 0.42, { to: 0.7, span: 1.02 });
  yield* p.line("bassesSoft", 4, "A2:16 | F2:16 | D3:16 | E2:16", 0.5, { octaves: -1, to: 0.7, span: 1.02 });
  yield* p.line("fluteSoft", 1, "-:8 A5:2 G5:2 F5:2 A5:2 | C6:4 G5:4 -:8 | -:4 D5:2 G5:2 B5:4 A5:2 G5:2 | E5:8 -:8", 0.55);
  yield* p.line("clarinetSoft", 4, "C5:8 E5:6 D5:2 | C5:8 -:4 F4:2 G4:2 | A4:16 | G#4:4 B4:4 E5:8", 0.5);
  // だんだん震えを増して、後半の合奏へふくらませる
  yield* p.hold("violinsTrem", 4, FIRST.slice(4), 0.3, { octaves: 1, to: 0.8 });
  yield* p.line("horns", 7, "E3+B3:16", 0.35);
  yield* p.roll("timpani", 7 * 16, 16, "E2", 0.08, 0.7);
  p.swell(7 * 16 + 4, 12, 0.7);
  for (const [i, tone] of ["E4", "G#4", "B4", "C5", "D5", "E5", "G#5", "B5"].entries()) p.note("harpPizz", 7 * 16 + 12 + i / 2, tone, 2, 0.5 + i * 0.05);

  // ---- 9〜16小節: 全員の合奏。最後は静まって、頭の独奏へ戻る ----
  p.note("cymbals", 128, "C4", 1, 0.8);
  yield* p.line("violinsSoft", 8, THEME_HIGH, 0.95, { to: 0.6, span: 1.02 });
  yield* p.line("violinsSoft", 8, THEME_HIGH, 0.7, { to: 0.35, octaves: 1, span: 1.02 });
  yield* p.line("trumpets", 8, THEME_HIGH.split("|").slice(0, 6).join("|"), 0.6, { span: 0.98 });
  yield* p.line("horns", 8, THEME_UNDER, 0.75, { to: 0.45, span: 1 });
  yield* p.hold("violasSoft", 8, SECOND, 0.7, { to: 0.4, span: 1.02 });
  yield* p.hold("violasTrem", 8, SECOND.slice(0, 6), 0.7, { octaves: 1, to: 0.5 });
  yield* p.arpeggio("cellosSoft", 8, SECOND.slice(0, 7), 0.65, { octaves: 0 });
  yield* p.line("cellosSoft", 15, "E2:16", 0.5);
  yield* p.line("bassesSoft", 8, "A2:16 | F2:16 | C3:16 | G2:16 | F2:16 | G2:16 | A2:16 | E2:16", 0.8, { octaves: -1, to: 0.5, span: 1.02 });
  yield* p.line("trombone", 8, "A2+E3+C4:16 | A2+F3+C4:16 | G2+E3+C4:16 | G2+D3+B3:16 | A2+F3+C4:16 | G2+D3+B3:16 | A2+E3+C4:16", 0.55, { to: 0.4, span: 1 });
  // 木管の和音が、弦のすき間を埋める
  yield* p.hold("clarinetSoft", 8, SECOND, 0.65, { to: 0.4, span: 1.02 });
  yield* p.hold("bassoonSoft", 8, SECOND, 0.55, { octaves: -1, to: 0.35, span: 1.02 });
  yield* p.line("oboeSoft", 8, THEME_HIGH.split("|").slice(0, 7).join("|"), 0.7, { to: 0.5, span: 1 });
  yield* p.arpeggio("harpPizz", 8, SECOND, 0.75);
  yield* p.line("fluteSoft", 11, "-:4 D5:2 G5:2 B5:2 D6:2 B5:2 G5:2 | A5:4 -:12 | -:4 B5:2 D6:2 G6:4 F6:2 D6:2 | E6:8 -:8", 0.7);
  for (const [bar, id] of SECOND.entries()) yield* p.beat("timpani", 8 + bar, CHORDS[id][0], bar < 6 ? "7.......4...5..." : "4...............");
  for (const bar of [8, 10, 12]) p.note("bassDrum", bar * 16, "C2", 1, 0.7);
  p.note("cymbals", 12 * 16, "C4", 1, 0.6);
  p.swell(11 * 16 + 4, 12, 0.6);
}

export const title = { bpm: 84, bars: 16, mix: MIX, loudness: -16, play, seam: 2 };
