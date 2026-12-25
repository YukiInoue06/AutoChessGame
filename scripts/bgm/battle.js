/**
 * 戦闘の曲。オーケストラの勇ましい戦いの音楽（148BPM、イ短調）。
 * 2小節の前奏のあと、低い弦が駆けるホルンの主題 → 全員の主題 → 弦が歌う長調の凱歌 → 金管のファンファーレ、の32小節をくり返す。
 */

import { CHORDS } from "./notation.js";

/** 楽器ごとの音量（dB） */
const MIX = {
  violins: 1,
  violas: -2,
  cellos: -1,
  basses: 0,
  flute: -5,
  oboe: -7,
  clarinet: -6,
  bassoon: -8,
  horns: 3,
  trumpets: 2,
  trombone: -4,
  tuba: -5,
  harp: -7,
  timpani: 0,
  bassDrum: 0,
  snare: 1,
  cymbals: -5,
  swell: -5,
};

/** 戦いの主題。タイトルの主題を付点のリズムで奮い立たせ、後半は1段ずつ高く上っていく */
const CHARGE =
  "A3:3> A3:1 E4:6> D4:2' C4:2' D4:2' | F4:6> C4:4 A3:2' B3:2' C4:2' | E4:3> E4:1 G4:6> F4:2' E4:2' F4:2' | D4:8> B3:2' C4:2' D4:2' E4:2' |" +
  "F4:3> F4:1 A4:6> G4:2' F4:2' G4:2' | G4:3> G4:1 B4:6> A4:2' G4:2' A4:2' | C5:4> B4:2' A4:2' E4:4 A4:4> | G#4:6> E4:2 B4:8>";
/** 1オクターブ上の主題を、すぐ下で支える声部 */
const CHARGE_UNDER =
  "E4:3> E4:1 C5:6> B4:2' A4:2' B4:2' | A4:6> A4:4 F4:2' G4:2' A4:2' | C5:3> C5:1 E5:6> D5:2' C5:2' D5:2' | B4:8> G4:2' A4:2' B4:2' C5:2' |" +
  "A4:3> A4:1 F5:6> E5:2' D5:2' E5:2' | D5:3> D5:1 D5:6> C5:2' B4:2' C5:2' | E5:4> D5:2' C5:2' C5:4 C5:4> | E5:6> B4:2 E5:8>";
/** 中間部。長調に転じて、弦とホルンが凱歌を歌い上げる */
const ANTHEM =
  "A4:4 C5:4 F5:6 E5:2 | D5:8 G5:6 F5:2 | E5:6 D5:2 C5:4 G4:4 | C5:6 B4:2 A4:8 |" +
  "A4:4 C5:4 F5:6 G5:2 | B5:4 A5:4 G5:4 D5:4 | E5:6 G5:2 C6:8 | B5:8 G#5:4 E5:4";
const ANTHEM_CELLO =
  "F3:8 A3:4 C4:4 | B3:8 B3:4 D4:4 | C4:8 E4:4 C4:4 | E4:8 C4:4 E4:4 |" +
  "F3:8 A3:4 C4:4 | D4:8 B3:4 G3:4 | G3:8 E4:8 | E4:8 B3:4 G#3:4";
/** 結び。ラッパが和音を駆け上がって呼びかけるたびに、低音も1段ずつ上る */
const FANFARE =
  "E4:2'> E4:1' E4:1' A4:4> C5:4> E5:4> | D5:8 G5:8> | G4:2'> G4:1' G4:1' C5:4> E5:4> G5:4> | F#5:8 A5:8> |" +
  "A4:2'> A4:1' A4:1' C5:4> F5:4> A5:4> | G5:8 B5:8> | A5:4> F5:4> D5:4> F5:4> | E5:4> G#5:4> B5:8>";

const CLIMB = ["Am", "F", "C", "G", "F", "G", "Am", "E"];
const TRIUMPH = ["F", "G", "C", "Am", "F", "G", "C", "E"];
const RISE = ["Am", "G", "C", "D", "F", "G", "Dm", "E"];

/** 低い弦の歩み */
const BASS =
  "A2:4 A2:2 A2:2 C3:4 B2:2 G2:2 | F2:4 F2:2 F2:2 A2:4 A2:2 B2:2 | C3:4 C3:2 C3:2 E3:4 C3:2 A2:2 | G2:4 G2:2 G2:2 B2:4 A2:2 G2:2 |" +
  "F2:4 F2:2 F2:2 C3:4 A2:2 F2:2 | G2:4 G2:2 G2:2 D3:4 B2:2 G#2:2 | A2:4 A2:2 A2:2 E3:4 C3:2 A2:2 | E2:4 E2:2 E2:2 G#2:4 B2:2 G#2:2";
/** トロンボーンの3声 */
const BLOCK = { Am: "A2+E3+C4", F: "A2+F3+C4", C: "G2+E3+C4", G: "G2+D3+B3", Dm: "A2+D3+A3", D: "A2+D3+F#3", E: "G#2+E3+B3" };
const blocks = (chords, rhythm) => chords.map((id, n) => rhythm(n).map((beat) => BLOCK[id] + beat).join(" ")).join(" ");

/** 木管の駆け上がり */
const FLUTTER = "-:6 G5:1 A5:1 B5:1 C6:1 D6:1 C6:1 B5:1 A5:1 G5:1 B5:1";
const CLIMB_UP = "-:4 E5:1 F5:1 G#5:1 A5:1 B5:1 A5:1 G#5:1 F5:1 E5:1 G#5:1 B5:1 D6:1";

/** 前奏2小節。「BATTLE!」の文字が出ている間に、金管が開戦を告げ、弦と木管が駆け上がる */
function* intro(p) {
  p.note("cymbals", 0, "C4", 1, 1);
  yield* p.line("trumpets", 0, "E4+G#4+B4:3> E4+G#4+B4:1 E4+G#4+B4:4> F4+A4+C5:4> G#4+B4+D5:4> | G#4+B4+E5:15>", 0.6, { to: 0.72 });
  yield* p.line("horns", 0, "E3+B3+E4:3> E3+B3+E4:1 E3+B3+E4:4> F3+C4+F4:4> G#3+D4+G#4:4> | E3+B3+G#4:15>", 0.6, { to: 0.72 });
  yield* p.line("trombone", 0, "E2+B2+G#3:3> E2+B2+G#3:1 E2+B2+G#3:4> F2+C3+A3:4> G#2+D3+B3:4> | E2+B2+G#3:15>", 0.65, { to: 0.75 });
  for (const [name, octaves] of [["tuba", 0], ["cellosMarc", 0], ["basses", -1]]) yield* p.line(name, 0, "E2:3> E2:1 E2:4> F2:4> G#2:4> | E2:15", 0.85, { octaves });
  yield* p.line("violinsTrem", 0, "E4+B4:8 F4+C5:4 G#4+D5:4", 0.6, { to: 0.8 });
  yield* p.line("violasTrem", 0, "G#3+E4:8 A3+F4:4 B3+G#4:4 | B3+E4:16", 0.6, { to: 0.9 });
  const scale = "E4:1 F4:1 G#4:1 A4:1 B4:1 C5:1 D5:1 E5:1 F5:1 G#5:1 A5:1 B5:1 C6:1 D6:1 E6:1 G#6:1";
  for (const [name, octaves] of [["violinsMarc", 0], ["violasMarc", -1], ["flute", 0], ["clarinet", -1]]) yield* p.line(name, 1, scale, 0.65, { to: 1, octaves });
  yield* p.beat("timpani", 0, "E2", "9..69...9...9.66");
  yield* p.beat("bassDrum", 0, "C2", "9...8...8...8...");
  yield* p.roll("timpani", 16, 16, "E2", 0.4, 1);
  yield* p.roll("snare", 16, 16, "C3", 0.2, 0.8);
  p.swell(16, 16, 0.9);
}

function* body(p) {
  // ---- 1〜8小節: 弦が低く駆け続ける上で、ホルンがそろって主題を吹き、チェロが重なる ----
  p.note("cymbals", 0, "C4", 1, 1);
  yield* p.line("horns", 0, CHARGE, 1, { to: 1, span: 0.92 });
  yield* p.line("cellos", 0, CHARGE, 0.9, { to: 1, span: 0.95 });
  yield* p.line("trombone", 0, CHARGE, 0.85, { to: 1, octaves: -1, span: 0.92 });
  yield* p.hold("violasTrem", 0, CLIMB, 0.55, { to: 0.85 });
  yield* p.run("violinsShort", 0, CLIMB, 0.4, { octaves: 2, to: 0.6 });
  yield* p.gallop("violasShort", 0, CLIMB, 0.65, { to: 0.8 });
  yield* p.line("cellosShort", 0, BASS, 0.85, { to: 0.95 });
  yield* p.line("basses", 0, BASS, 0.88, { to: 0.95, octaves: -1, span: 0.8 });
  // 後半はバイオリンの高い歌が、主題の上にかぶさる
  yield* p.line("violins", 4, "C5:8 F5:8 | D5:8 G5:8 | E5:8 C5:8 | B4:8 E5:8", 0.5, { to: 0.8, span: 1 });
  yield* p.line("tuba", 4, "F2:16 | G2:16 | A2:16 | E2:16", 0.6, { to: 0.8, octaves: -1 });
  // 主題が息をつくところに、ラッパの合図と、木管の駆け上がりを入れる
  yield* p.line("trumpets", 3, "-:8 G4:2'> G4:1' G4:1' B4:4>", 0.45);
  yield* p.line("trumpets", 7, "-:4 E4+B4:2'> E4+B4:1' E4+B4:1' G#4+B4:4> B4+E5:4>", 0.55);
  for (const [name, octaves] of [["flute", 0], ["oboe", 0], ["clarinet", -1]]) {
    yield* p.line(name, 1, "-:12 A5:1 G5:1 F5:1 E5:1 | C5:2' -:14", 0.7, { octaves });
    yield* p.line(name, 3, `${FLUTTER} | C6:2' -:14`, 0.75, { octaves });
    yield* p.line(name, 7, CLIMB_UP, 0.8, { octaves, to: 1 });
  }

  // ---- 9〜16小節: トランペットとバイオリンが1オクターブ上で受け取り、全員で鳴らす ----
  p.note("cymbals", 128, "C4", 1, 1);
  yield* p.line("trumpets", 8, CHARGE, 0.92, { to: 1, octaves: 1, span: 0.92 });
  yield* p.line("violins", 8, CHARGE, 0.95, { to: 1, octaves: 1, span: 0.97 });
  yield* p.line("horns", 8, CHARGE_UNDER, 0.55, { to: 0.75, span: 0.94 });
  yield* p.line("trombone", 8, blocks(CLIMB, () => [":3>", ":1'", ":6>", ":2'", ":2'", ":2'"]), 0.75, { to: 0.9, span: 0.85 });
  yield* p.hold("violasTrem", 8, CLIMB, 0.7, { to: 0.9 });
  yield* p.gallop("violasShort", 8, CLIMB, 0.8);
  yield* p.line("cellosMarc", 8, BASS, 0.9);
  yield* p.line("basses", 8, BASS, 0.9, { octaves: -1, span: 0.85 });
  yield* p.line("tuba", 8, BASS, 0.75, { octaves: -1, span: 0.85 });
  yield* p.line("bassoon", 8, BASS, 0.8, { span: 0.85 });
  for (const [name, octaves] of [["flute", 0], ["oboe", 0], ["clarinet", -1]]) {
    yield* p.line(name, 8, "E5:16 | F5:12 A5:1 B5:1 C6:1 D6:1 | E6:4 -:12", 0.8, { octaves });
    yield* p.line(name, 11, `${FLUTTER} | C6:8 A5:8 | D6:8 B5:8 | C6:16`, 0.85, { octaves });
    yield* p.line(name, 15, CLIMB_UP, 0.85, { octaves });
  }

  // ---- 17〜24小節: 長調に転じ、弦とホルンが大きく歌う。ハープと木管が支え、ラッパが遠くから応える ----
  p.note("cymbals", 256, "C4", 1, 0.7);
  yield* p.line("violins", 16, ANTHEM, 0.92, { to: 1, span: 1.04 });
  yield* p.line("violas", 16, ANTHEM, 0.8, { to: 0.95, octaves: -1, span: 1.04 });
  yield* p.line("horns", 16, ANTHEM, 0.5, { to: 0.9, octaves: -1, span: 1 });
  yield* p.line("cellos", 16, ANTHEM_CELLO, 0.75, { to: 0.95, span: 1.04 });
  yield* p.line("basses", 16, "F2:8 A2:8 | G2:8 B2:8 | C3:8 G2:8 | A2:8 E3:8 | F2:8 A2:8 | G2:8 B2:8 | C3:8 G2:8 | E2:8 G#2:8", 0.75, { octaves: -1, to: 0.9, span: 1 });
  yield* p.gallop("violasShort", 16, TRIUMPH, 0.5, { to: 0.75 });
  yield* p.arpeggio("harp", 16, TRIUMPH, 0.75);
  yield* p.hold("clarinet", 16, TRIUMPH, 0.55, { to: 0.8, span: 1 });
  yield* p.hold("bassoon", 16, TRIUMPH, 0.5, { to: 0.8, octaves: -1, span: 1 });
  yield* p.line("trumpets", 17, "-:8 D4+G4:2'> D4+G4:1' D4+G4:1' G4+B4:4>", 0.45);
  yield* p.line("trumpets", 19, "-:8 C4+E4:2'> C4+E4:1' C4+E4:1' E4+A4:4>", 0.45);
  yield* p.line("trumpets", 21, "-:8 D4+G4:2'> D4+G4:1' D4+G4:1' G4+B4:4>", 0.55);
  yield* p.line("trumpets", 23, "-:4 E4+B4:2'> E4+B4:1' E4+B4:1' G#4+B4:4> B4+E5:4>", 0.7);
  yield* p.line("trombone", 20, blocks(TRIUMPH.slice(4), () => [":16"]), 0.55, { to: 0.9, span: 1 });
  yield* p.line("tuba", 20, "F2:16 | G2:16 | C3:8 G2:8 | E2:16", 0.5, { to: 0.85, octaves: -1, span: 1 });
  for (const [name, octaves] of [["flute", 0], ["oboe", -1]]) {
    yield* p.line(name, 16, "C6:16 | B5:16 | G5:16", 0.6, { octaves });
    yield* p.line(name, 19, "E5:8 A5:1 B5:1 C6:1 D6:1 E6:1 D6:1 C6:1 B5:1 | A5:16 | D6:16 | E6:16", 0.7, { octaves, to: 0.85 });
    yield* p.line(name, 23, CLIMB_UP, 0.8, { octaves, to: 1 });
  }

  // ---- 25〜32小節: ラッパが和音を駆け上がり、弦と木管がさらに上へ追いかける ----
  p.note("cymbals", 384, "C4", 1, 1);
  yield* p.line("trumpets", 24, FANFARE, 0.98, { to: 1, span: 0.92 });
  yield* p.line("horns", 24, FANFARE, 0.92, { to: 1, octaves: -1, span: 0.92 });
  const chase =
    "A5:2' -:14 | G4:1 A4:1 B4:1 C5:1 D5:1 C5:1 B4:1 C5:1 D5:1 E5:1 F5:1 G5:1 A5:1 G5:1 A5:1 B5:1 | C6:2' -:14 |" +
    "A4:1 B4:1 C5:1 D5:1 E5:1 D5:1 C5:1 D5:1 E5:1 F#5:1 G5:1 A5:1 B5:1 A5:1 B5:1 C6:1 | C6:2' -:14 |" +
    "B4:1 C5:1 D5:1 E5:1 F5:1 E5:1 D5:1 E5:1 F5:1 G5:1 A5:1 B5:1 C6:1 B5:1 C6:1 D6:1";
  yield* p.line("violinsMarc", 24, chase, 0.85, { to: 1 });
  yield* p.line("violasMarc", 24, chase, 0.8, { to: 1, octaves: -1 });
  yield* p.line("flute", 24, chase, 0.85, { to: 1 });
  yield* p.line("clarinet", 24, chase, 0.8, { to: 1, octaves: -1 });
  yield* p.hold("violinsTrem", 24, RISE.slice(0, 6), 0.65, { octaves: 1, to: 0.9 });
  yield* p.line("violins", 30, "A5:4> F5:4> D5:4> F5:4> | E5:4> G#5:4> B5:8>", 1);
  yield* p.gallop("violasShort", 24, RISE, 0.75, { to: 0.95 });
  const under =
    "A2:2'> A2:1' A2:1' A2:4 A2:4 A2:4 | B2:6 B2:6 B2:4 | C3:2'> C3:1' C3:1' C3:4 C3:4 C3:4 | D3:6 D3:6 D3:4 |" +
    "F3:2'> F3:1' F3:1' F3:4 F3:4 F3:4 | G3:6 G3:6 G3:4 | D3:4 D3:4 F3:4 D3:4 | E3:4 E3:4 E2:8";
  yield* p.line("cellosMarc", 24, under, 0.9, { to: 1 });
  yield* p.line("basses", 24, under, 0.9, { octaves: -1, span: 0.9 });
  yield* p.line("tuba", 24, under, 0.8, { octaves: -1, span: 0.9 });
  yield* p.line("bassoon", 24, under, 0.8, { span: 0.9 });
  yield* p.line("trombone", 24, blocks(RISE, (n) => (n % 2 || n === 6 ? [":8", ":8>"] : [":2'>", ":1'", ":1'", ":4>", ":4>", ":4>"])), 0.7, { to: 0.9, span: 0.92 });

  // ---- 打楽器。ティンパニと大太鼓が拍を支え、小太鼓は盛り上がるところだけに入る ----
  const root = (id) => CHORDS[id][0];
  for (const [bar, id] of CLIMB.entries()) if (bar < 7) yield* p.beat("timpani", bar, root(id), "8.......5...5.5.");
  yield* p.beat("timpani", 7, "E2", "9.......");
  for (const [bar, id] of CLIMB.entries()) if (bar < 7) yield* p.beat("timpani", 8 + bar, root(id), "9..58...6...6.6.");
  yield* p.beat("timpani", 15, "E2", "9..58...");
  for (const [bar, id] of TRIUMPH.entries()) if (bar < 7) yield* p.beat("timpani", 16 + bar, root(id), "6.......4.......");
  for (const [bar, tone] of ["A2", "B2", "C3", "D3", "F2", "G2", "D3"].entries()) yield* p.beat("timpani", 24 + bar, tone, bar % 2 ? "9.......6...6.6." : "8.669...8...8...");
  yield* p.roll("timpani", 7 * 16 + 8, 8, "E2", 0.3, 0.9);
  yield* p.roll("timpani", 15 * 16 + 8, 8, "E2", 0.3, 0.8);
  yield* p.roll("timpani", 23 * 16, 16, "E2", 0.25, 1);
  yield* p.roll("timpani", 31 * 16, 16, "E2", 0.4, 1);
  for (let bar = 0; bar < 32; bar++) yield* p.beat("bassDrum", bar, "C2", bar < 8 ? "8.......4......." : bar < 16 ? "9.......7......." : bar < 24 ? "6..............." : "9.......7...6...");
  yield* p.roll("snare", 7 * 16 + 8, 8, "C3", 0.1, 0.6);
  const march = "8..34.3.7..34.33";
  const flourish = "8..34.3.5.5.5667";
  yield* p.beat("snare", 8, "C3", (march.repeat(3) + flourish).repeat(2), 0.85);
  yield* p.roll("snare", 22 * 16, 32, "C3", 0.1, 0.8);
  for (const bar of [24, 26, 28]) yield* p.beat("snare", bar, "C3", "8.558...8...8..." + march.slice(0, 8) + "7.555667");
  yield* p.beat("snare", 30, "C3", "8..38..38..38.55");
  yield* p.roll("snare", 31 * 16, 16, "C3", 0.2, 0.9);
  for (const [bar, vel] of [[4, 0.6], [12, 0.9], [20, 0.75], [26, 0.8], [28, 0.95], [30, 0.8]]) p.note("cymbals", bar * 16, "C4", 1, vel);
  for (const [bar, vel] of [[7, 0.8], [15, 0.7], [31, 0.8]]) p.swell(bar * 16 + 4, 12, vel);
  p.swell(22 * 16, 32, 0.9);
}

export const battle = {
  bpm: 148,
  bars: 32,
  mix: MIX,
  loudness: -14.5,
  intro: { bars: 2, play: intro },
  play: body,
  // 前奏の響きが消えたあとで、シンバルが鳴るところ
  seam: 4,
  // 戦闘のたびに頭を変える（ホルンの主題 → ファンファーレ → 全員の主題）
  cues: [0, 24, 8],
};
