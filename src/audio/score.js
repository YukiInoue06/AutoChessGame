/**
 * 計算で作る曲の譜面。どちらもオーケストラで演奏する。
 *
 *   title  … タイトルと作戦選び。主題をホルンの独奏から始め、全員の合奏まで広げる
 *   shop   … ショップと配置。はじく弦の上で、木管が軽やかに歌う（同じ主題の明るい顔）
 *
 * 効果音と勝敗の合図がイ短調なので、曲もイ短調と、同じ音を使うハ長調で書いている。
 *
 * 戦闘の曲は、本物の楽器の録音から作ってあるので、ここにはない（scripts/bgm）。譜面の書き方は notation.js。
 */

import { CHORDS, Notation, up, VOICED } from "./notation.js";
import { ORCHESTRA, tidy } from "./orchestra.js";
import { Mixer, pitch } from "./synth.js";

// ---------------------------------------------------------------- 旋律

/** 主題 */
const THEME =
  "A3:6 E4:6 D4:2 C4:2 | C4:6 A3:6 B3:2 C4:2 | E4:6 G4:6 F4:2 E4:2 | D4:10 B3:2 C4:2 D4:2 |" +
  "E4:6 A4:6 G4:2 F4:2 | F4:6 C4:6 D4:2 E4:2 | F4:6 E4:6 D4:4 | E4:12 -:4";

/** 主題に付ける和音 */
const MARCH = ["Am", "F", "C", "G", "Am", "F", "Dm", "E"];

// ---------------------------------------------------------------- 演奏

/**
 * 楽器ごとの、音量・左右の位置・残響の量。客席から見たオーケストラの並びに合わせ、
 * 後ろに座る楽器ほど残響を多くして、奥行きを出す。
 */
const SEATS = {
  violins: { gain: 0.62, pan: -0.38, room: 0.5 },
  violas: { gain: 0.42, pan: 0.12, room: 0.5 },
  cellos: { gain: 0.66, pan: 0.35, room: 0.45 },
  basses: { gain: 0.6, pan: 0.45, room: 0.35 },
  flute: { gain: 0.5, pan: -0.12, room: 0.65 },
  oboe: { gain: 0.4, pan: 0.06, room: 0.6 },
  clarinet: { gain: 0.5, pan: -0.06, room: 0.6 },
  bassoon: { gain: 0.42, pan: 0.14, room: 0.6 },
  horns: { gain: 0.86, pan: -0.28, room: 0.75 },
  horn: { gain: 1, pan: -0.25, room: 0.85 },
  trumpets: { gain: 0.56, pan: 0.2, room: 0.65 },
  trombone: { gain: 0.44, pan: 0.32, room: 0.6 },
  choir: { gain: 0.28, pan: 0, room: 1 },
  harp: { gain: 0.62, pan: -0.42, room: 0.6 },
  glock: { gain: 0.26, pan: 0.25, room: 0.8 },
  timpani: { gain: 0.25, pan: 0.08, room: 0.6 },
  bassDrum: { gain: 0.42, pan: -0.05, room: 0.5 },
  cymbals: { gain: 0.36, pan: 0.22, room: 0.55 },
  swell: { gain: 0.3, pan: 0.1, room: 0.5 },
  triangle: { gain: 0.16, pan: 0.2, room: 0.7 },
  tambourine: { gain: 0.2, pan: 0.18, room: 0.5 },
};
/** 弾き方ごとの音量の差。短く弾く音は聞こえにくいので、少し大きくする */
const STYLES = { Pizz: 2.1 };

/** 譜面を Mixer へ書き込む */
class Player extends Notation {
  constructor(bpm, bars, loop) {
    super();
    this.step = 60 / bpm / 4;
    this.mix = new Mixer(bars * 16 * this.step, loop);
    /** 作った音。短い音は何度も出てくるので使い回し、長い音は溜め込まない */
    this.made = new Map();
    this.count = 0;
  }

  /** @param {number} at 曲の頭からの、16分音符の数 */
  note(name, at, tone, length, vel = 0.7) {
    const freq = typeof tone === "number" ? tone : pitch(tone);
    const turn = ++this.count;
    // 同じ音を続けて弾いても機械的にならないよう、2通りを交互に使う
    const key = `${name} ${freq} ${length} ${vel.toFixed(2)} ${turn % 2}`;
    let sound = this.made.get(key);
    if (!sound) {
      sound = ORCHESTRA[name](freq, length * this.step, vel);
      if (length <= 2) this.made.set(key, sound);
    }
    const [, seat, style] = /^([a-zD]+?)(Pizz)?$/.exec(name);
    // 人が弾くように、強さと時間をほんの少しだけ揺らす
    const sway = Math.sin(turn * 12.9898) * 0.5;
    const { gain, pan, room } = SEATS[seat];
    this.mix.add(sound, at * this.step + sway * 0.008, { pan, room, gain: gain * (STYLES[style] ?? 1) * (0.25 + 0.75 * vel) * (1 + sway * 0.1) });
  }

  *finish(level, gain) {
    const out = yield* this.mix.finish(level, gain);
    this.made.clear();
    return out;
  }
}

const DRUM = 46;

// ---------------------------------------------------------------- タイトル

/** タイトル。ホルンの独奏に少しずつ楽器が加わり、後半は全員で歌い上げる16小節 */
function* title() {
  const p = new Player(84, 16, true);
  const second = ["Am", "F", "C", "G", "F", "G", "Am", "E"];
  const high = "A4:6 E5:6 D5:2 C5:2 | C5:6 A4:6 B4:2 C5:2 | E5:6 G5:6 F5:2 E5:2 | D5:10 B4:2 C5:2 D5:2 | C5:6 F5:6 E5:2 F5:2 | G5:6 D5:6 E5:2 F5:2 | E5:6 C5:6 B4:2 A4:2 | B4:8 G#4:8";
  const inner = "E4:6 C5:6 B4:2 A4:2 | A4:6 F4:6 G4:2 A4:2 | C5:6 E5:6 D5:2 C5:2 | B4:10 G4:2 A4:2 B4:2 | A4:6 A4:6 G4:2 A4:2 | B4:6 B4:6 C5:2 D5:2 | C5:6 A4:6 E4:4 | G#4:8 E4:8";

  // ---- 前半: ハープと静かな弦の上で、ホルンがひとりで主題を吹く ----
  yield* p.line("horn", 0, THEME, 0.72, { span: 1 });
  yield* p.arpeggio("harp", 0, MARCH, 0.62);
  yield* p.hold("violas", 0, MARCH, 0.2, { to: 0.4, span: 1 });
  yield* p.line("violins", 0, "E5:16 | F5:8 C5:8 | G5:16 | D5:8 B4:8 | C5:8 E5:8 | C5:8 A4:8 | D5:12 F5:4 | E5:8 G#4:4 B4:4", 0.2, { to: 0.55, span: 1 });
  yield* p.line("cellos", 0, "A2:16 | F2:16 | C3:16 | G2:16 | A2:8 E3:8 | F2:8 A2:8 | D3:8 A2:8 | E2:8 G#2:8", 0.42, { to: 0.7, span: 1 });
  yield* p.line("basses", 4, "A2:16 | F2:16 | D3:16 | E2:16", 0.5, { octaves: -1, to: 0.7, span: 1 });
  yield* p.line("flute", 1, "-:8 A5:2 G5:2 F5:2 A5:2 | C6:4 G5:4 -:8 | -:4 D5:2 G5:2 B5:4 A5:2 G5:2 | E5:8 -:8", 0.6);
  yield* p.line("clarinet", 4, "C5:8 E5:6 D5:2 | C5:8 -:4 F4:2 G4:2 | A4:16 | G#4:4 B4:4 E5:8", 0.5);
  yield* p.hold("choir", 4, MARCH.slice(4), 0.35, { octaves: 1, to: 0.65 });
  yield* p.roll("timpani", 7 * 16, 16, pitch("E2"), 0.08, 0.6);
  p.note("swell", 7 * 16 + 4, 3000, 12, 0.5);
  for (const [i, tone] of ["E4", "G#4", "B4", "C5", "D5", "E5", "G#5", "B5"].entries()) p.note("harp", 7 * 16 + 12 + i / 2, tone, 2, 0.5 + i * 0.05);

  // ---- 後半: 全員の合奏。最後は静まって、頭の独奏へ戻る ----
  p.note("cymbals", 128, 2400, 1, 0.85);
  yield* p.line("violins", 8, high, 0.82, { to: 0.6, span: 1 });
  yield* p.line("violins", 8, high, 0.55, { to: 0.35, octaves: 1, span: 1 });
  yield* p.line("trumpets", 8, high.split("|").slice(0, 6).join("|"), 0.55);
  yield* p.line("horns", 8, inner, 0.7, { to: 0.45, span: 1 });
  yield* p.hold("violas", 8, second, 0.6, { to: 0.4, span: 1 });
  yield* p.arpeggio("cellos", 8, second.slice(0, 7), 0.55, { octaves: 0 });
  yield* p.line("cellos", 15, "E2:16", 0.5);
  yield* p.line("basses", 8, "A2:16 | F2:16 | C3:16 | G2:16 | F2:16 | G2:16 | A2:16 | E2:16", 0.75, { octaves: -1, to: 0.5, span: 1 });
  yield* p.line("trombone", 8, "A2+E3+C4:16 | A2+F3+C4:16 | G2+E3+C4:16 | G2+D3+B3:16 | A2+F3+C4:16 | G2+D3+B3:16 | A2+E3+C4:16", 0.5, { to: 0.4, span: 1 });
  yield* p.hold("choir", 8, second, 0.75, { octaves: 1, to: 0.4 });
  yield* p.arpeggio("harp", 8, second, 0.6);
  yield* p.line("flute", 11, "-:4 D5:2 G5:2 B5:2 D6:2 B5:2 G5:2 | A5:4 -:12 | -:4 B5:2 D6:2 G6:4 F6:2 D6:2 | E6:8 -:8", 0.65);
  for (const [bar, id] of second.entries()) yield* p.beat("timpani", 8 + bar, pitch(CHORDS[id][0]), bar < 6 ? "7.......4...5..." : "4...............");
  for (const bar of [8, 10, 12]) p.note("bassDrum", bar * 16, DRUM, 1, 0.7);
  p.note("cymbals", 12 * 16, 2700, 1, 0.6);
  p.note("swell", 11 * 16 + 4, 3000, 12, 0.5);
  yield;
  const body = yield* p.finish(0.115);
  tidy();
  return { body };
}

// ---------------------------------------------------------------- ショップ

/** ショップ。主題と同じ「上へ跳ねて、下りてくる」形を、ハ長調で軽やかに。16小節 */
function* shop() {
  const p = new Player(108, 16, true);
  // 1小節に2つ並べたものは、半分ずつ
  const chords = ["C", "Am", "F", "G", "C", "Am", "Dm G", "C", "F", "G", "Em", "Am", "F", "G", "C", "G"].map((bar) => bar.split(" "));
  const tune =
    "C5:4 G5:6 F5:2' E5:2' D5:2' | E5:4 C5:4 A4:4 C5:2' D5:2' | F5:4 A5:6 G5:2' F5:2' E5:2' | D5:8 -:2 G4:2' A4:2' B4:2' |" +
    "C5:4 G5:6 F5:2' E5:2' D5:2' | E5:4 A5:6 G5:2' F5:2' E5:2' | F5:4 D5:4 B4:4 D5:4 | C5:10 -:6";
  const middle =
    "A5:4 F5:2' G5:2' A5:4 C6:4 | B5:4 G5:2' A5:2' B5:8 | G5:4 E5:2' F5:2' G5:4 B5:4 | A5:6 G5:2 E5:8 |" +
    "F5:4 A5:4 C6:4 A5:4 | G5:4 B5:4 A5:4 G5:4 | E5:6 G5:6 F5:2' E5:2' | D5:8 G4:4' B4:4'";

  // ---- 伴奏: 低い弦と高い弦が、かわるがわるはじく ----
  for (const [bar, ids] of chords.entries()) {
    for (let beat = 0; beat < 4; beat++) {
      const id = ids[Math.floor((beat * ids.length) / 4)];
      const [root, , fifth] = CHORDS[id];
      const at = bar * 16 + beat * 4;
      if (beat % 2 === 0) {
        const tone = beat === 2 && ids.length === 1 ? (fifth > "E3" ? up(fifth, -1) : fifth) : root;
        p.note("cellosPizz", at, tone, 2, 0.75);
        p.note("bassesPizz", at, up(root, -1), 2, 0.7);
      } else {
        for (const tone of VOICED[id].split("+")) p.note("violasPizz", at, tone, 2, 0.5);
        p.note("violinsPizz", at + 2, up(VOICED[id].split("+").at(-1), 1), 2, 0.35);
      }
      yield;
    }
  }

  // ---- 前半: クラリネットの歌。後ろでファゴットが相づちを打つ ----
  yield* p.line("clarinet", 0, tune, 0.72);
  yield* p.line("oboe", 4, tune.split("|").slice(4).join("|"), 0.5);
  yield* p.line("bassoon", 0, "C4:8 B3:4 G3:4 | A3:8 E3:8 | F3:8 A3:4 C4:4 | B3:4 G3:2' A3:2' B3:2' C4:2' D4:4 | E4:8 D4:4 B3:4 | C4:8 A3:8 | A3:4 F3:4 G3:4 B3:4 | C4:4 E3:2' G3:2' C4:4 G3:4", 0.55);
  yield* p.line("flute", 3, "-:8 G5:2' B5:2' D6:4 | E6:4 -:12", 0.6);
  yield* p.line("flute", 7, "-:4 E5:2' G5:2' C6:4 E6:4", 0.6);

  // ---- 後半: フルートとグロッケンが受け取り、弦が下からふくらむ ----
  yield* p.line("flute", 8, middle, 0.75);
  yield* p.line("glock", 8, "A5:4 -:8 C6:4 | B5:4 -:4 B5:8 | G5:4 -:8 B5:4 | A5:8 E5:8 | F5:4 A5:4 C6:4 A5:4 | G5:4 B5:4 A5:4 G5:4 | E5:8 G5:8 | D5:8 -:8", 0.6);
  yield* p.line("violins", 8, "C5:16 | D5:16 | B4:16 | C5:16 | C5:8 F5:8 | D5:8 F5:8 | G5:8 E5:8 | D5:8 B4:8", 0.2, { to: 0.45, span: 1 });
  yield* p.line("cellos", 8, "A3:8 C4:8 | B3:8 D4:8 | E4:8 B3:8 | C4:8 A3:8 | A3:4 C4:4 F4:4 C4:4 | D4:8 B3:8 | C4:8 G3:4 A3:4 | B3:8 G3:8", 0.42, { to: 0.6, span: 1 });
  yield* p.arpeggio("harp", 8, chords.slice(8).map(([id]) => id), 0.5);
  yield* p.line("clarinet", 14, "C5:6 E5:6 D5:2' C5:2' | B4:8 G4:4' G4:4'", 0.6);
  yield* p.line("oboe", 11, "-:8 C6:2' B5:2' A5:2' G5:2'", 0.6);

  // ---- 打楽器は飾りだけ ----
  for (let bar = 0; bar < 16; bar++) yield* p.beat("tambourine", bar, 6800, bar < 8 ? "....5.......5..." : "..2.5.2...2.5.33");
  for (const bar of [0, 4, 8, 10, 12, 14]) p.note("triangle", bar * 16, 3100, 1, 0.6);
  yield;
  const body = yield* p.finish(0.1);
  tidy();
  // 何度も開くところなので、毎回頭からにはせず、前に止めたところから続ける
  return { body, resume: true };
}

/** 曲の名前と、少しずつ作り進めるための手順 */
export const SONGS = { title, shop };
