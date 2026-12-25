/**
 * 曲の譜面。
 *
 * 舞台は、夕暮れの石の闘技場。戦いの曲は大太鼓と金管で勇ましく、
 * ホームと準備の曲は、同じ主題をハープと笛で静かに奏でる。
 * 効果音と勝敗の合図がイ短調なので、曲もそれに合わせている。
 *
 * 書き方: "A3:6" は「A3 を16分音符6つぶん」。"-" は休み、"|" は小節の区切り（読みやすさのためだけ）。
 */

import { INSTRUMENTS, Mixer, pitch } from "./synth.js";

/** 主題。3つ・3つ・2つに区切る拍の取り方は、太鼓とそろえている */
const THEME =
  "A3:6 E4:6 D4:2 C4:2 | C4:6 A3:6 B3:2 C4:2 | E4:6 G4:6 F4:2 E4:2 | D4:10 B3:2 C4:2 D4:2 |" +
  "E4:6 A4:6 G4:2 F4:2 | F4:6 C4:6 D4:2 E4:2 | F4:6 E4:6 D4:4 | E4:12 -:4";
/** 2回目。オクターブ上のトランペットと、それを下から支えるホルン */
const THEME_HIGH =
  "A4:6 E5:6 D5:2 C5:2 | C5:6 A4:6 B4:2 C5:2 | E5:6 G5:6 F5:2 E5:2 | D5:10 B4:2 C5:2 D5:2 |" +
  "E5:6 A5:6 G5:2 F5:2 | F5:6 C5:6 D5:2 E5:2 | F5:6 E5:6 D5:4 | E5:8 G#4:4 B4:4";
const THEME_UNDER =
  "E4:6 C5:6 B4:2 A4:2 | A4:6 F4:6 G4:2 A4:2 | C5:6 E5:6 D5:2 C5:2 | B4:10 G4:2 A4:2 B4:2 |" +
  "C5:6 E5:6 E5:2 D5:2 | C5:6 A4:6 B4:2 C5:2 | D5:6 C5:6 A4:4 | B4:8 E4:4 G#4:4";
/** 中間部。弦が歌い、だんだん高くなって主題へ戻る */
const BRIDGE =
  "A4:8 G4:4 F4:4 | G4:6 A4:2 B4:8 | C5:8 B4:4 A4:4 | G4:8 E4:4 G4:4 |" +
  "F4:8 G4:4 A4:4 | C5:6 B4:2 A4:8 | A4:4 C5:4 F5:4 E5:4 | E5:8 D5:4 B4:4";

/** 和音。低い順に 根音・3度・5度 */
const CHORDS = {
  Am: ["A2", "C3", "E3"],
  C: ["C3", "E3", "G3"],
  Dm: ["D3", "F3", "A3"],
  E: ["E2", "G#2", "B2"],
  F: ["F2", "A2", "C3"],
  G: ["G2", "B2", "D3"],
};
const MARCH = ["Am", "F", "C", "G", "Am", "F", "Dm", "E"];
const LIFT = ["F", "G", "Am", "C", "Dm", "Am", "F", "E"];

const up = (note, octaves) => note.replace(/\d/, (d) => +d + octaves);

/** 楽器ごとの、音量・左右の位置・残響の量。オーケストラの並びに合わせる */
const SEATS = {
  spiccato: { gain: 0.56, pan: -0.25, room: 0.3 },
  strings: { gain: 0.46, pan: -0.15, room: 0.55 },
  horn: { gain: 0.36, pan: -0.3, room: 0.6 },
  trumpet: { gain: 0.4, pan: 0.3, room: 0.55 },
  low: { gain: 0.28, pan: 0.15, room: 0.25 },
  choir: { gain: 0.5, pan: 0, room: 0.8 },
  harp: { gain: 0.62, pan: 0.2, room: 0.6 },
  flute: { gain: 0.22, pan: -0.15, room: 0.8 },
  taiko: { gain: 0.26, pan: 0, room: 0.4 },
  timpani: { gain: 0.24, pan: 0.2, room: 0.45 },
  snare: { gain: 0.6, pan: 0.12, room: 0.45 },
  shaker: { gain: 0.2, pan: 0.35, room: 0.15 },
  cymbal: { gain: 0.34, pan: -0.2, room: 0.4 },
  swell: { gain: 0.32, pan: 0.1, room: 0.4 },
};

/** 譜面を Mixer へ書き込む。同じ音は一度だけ作って使い回す */
class Player {
  constructor(bpm, bars, loop) {
    this.step = 60 / bpm / 4;
    this.mix = new Mixer(bars * 16 * this.step, loop);
    this.made = new Map();
    this.count = 0;
  }

  /** @param {number} at 曲の頭からの、16分音符の数 */
  note(name, at, tone, length, vel = 0.7) {
    const freq = typeof tone === "number" ? tone : pitch(tone);
    const key = `${name} ${freq} ${length} ${vel}`;
    let sound = this.made.get(key);
    if (!sound) this.made.set(key, (sound = INSTRUMENTS[name](freq, length * this.step, vel)));
    // 人が弾くように、強さと時間をほんの少しだけ揺らす
    const sway = Math.sin(++this.count * 12.9898) * 0.5;
    const seat = SEATS[name];
    this.mix.add(sound, at * this.step + sway * 0.006, { ...seat, gain: seat.gain * (0.35 + 0.65 * vel) * (1 + sway * 0.1) });
  }

  /** 旋律 */
  *line(name, bar, score, vel, octaves = 0) {
    let at = bar * 16;
    for (const word of score.split(/[\s|]+/).filter(Boolean)) {
      const [tone, len] = word.split(":");
      // 息継ぎのぶん、わずかに短く切る
      if (tone !== "-") this.note(name, at, octaves ? up(tone, octaves) : tone, +len * 0.94, vel);
      at += +len;
      yield;
    }
  }

  /** 太鼓の打ち方。1文字が16分音符で、数字は強さ（9 が最大）、"." は休み */
  *beat(name, bar, tone, pattern) {
    for (const [i, c] of [...pattern.replace(/\s/g, "")].entries()) {
      if (c !== ".") this.note(name, bar * 16 + i, tone, 1, +c / 9);
      if (i % 8 === 7) yield;
    }
  }

  /** 弦の刻み。和音の音を行き来し、3・3・2 の頭を強く弾く */
  *drive(bar, chords, vel, sparse = false) {
    for (const [i, id] of chords.entries()) {
      const [root, third, fifth] = CHORDS[id].map((n) => up(n, 1));
      const high = up(root, 1);
      const run = [root, root, fifth, root, high, fifth, high, root, fifth, root, high, fifth, high, fifth, third, fifth];
      for (let s = 0; s < 16; s += sparse ? 2 : 1) {
        const strong = s === 0 || s === 6 || s === 12;
        this.note("spiccato", (bar + i) * 16 + s, run[s], 1, strong ? vel : vel * 0.6);
        if (s % 2 === 0) this.note("spiccato", (bar + i) * 16 + s, up(root, -1), 1, strong ? vel : vel * 0.7);
      }
      yield;
    }
  }

  /** 低音。3・3・2 で踏み込む */
  *stride(bar, chords, vel) {
    for (const [i, id] of chords.entries()) {
      const [root, , fifth] = CHORDS[id];
      const base = (bar + i) * 16;
      this.note("low", base, root, 5, vel);
      this.note("low", base + 6, root, 5, vel * 0.85);
      this.note("low", base + 12, fifth, 3, vel * 0.8);
      yield;
    }
  }

  /** 和音を1小節ずつ伸ばす */
  *hold(name, bar, chords, vel, octaves) {
    for (const [i, id] of chords.entries()) {
      for (const tone of CHORDS[id]) {
        this.note(name, (bar + i) * 16, up(tone, octaves), 15.5, vel);
        yield;
      }
    }
  }
}

const TAIKO = 58;
const TAIKO_MID = 92;
const TAIKO_HIGH = 148;
const SNARE = 190;

/** 闘技場の戦い。主題 → 金管を重ねた主題 → 弦の中間部、の24小節 */
function* battle() {
  const bpm = 140;
  const p = new Player(bpm, 24, true);

  // ---- 1〜8小節: ホルンの主題 ----
  p.note("cymbal", 0, 3200, 1, 0.9);
  yield* p.line("horn", 0, THEME, 0.85);
  yield* p.drive(0, MARCH, 0.8);
  yield* p.stride(0, MARCH, 0.75);
  yield* p.hold("strings", 4, MARCH.slice(4), 0.35, 1);

  // ---- 9〜16小節: トランペットと合唱が加わる ----
  p.note("cymbal", 128, 2800, 1, 1);
  yield* p.line("trumpet", 8, THEME_HIGH, 0.85);
  yield* p.line("horn", 8, THEME_UNDER, 0.7);
  yield* p.drive(8, MARCH, 0.9);
  yield* p.stride(8, MARCH, 0.95);
  yield* p.hold("choir", 8, MARCH, 0.7, 1);

  // ---- 17〜24小節: 弦が歌い、太鼓が引いてから、また高まる ----
  p.note("cymbal", 256, 3400, 1, 0.8);
  yield* p.line("strings", 16, BRIDGE, 0.85);
  yield* p.line("strings", 16, BRIDGE, 0.5, 1);
  yield* p.hold("choir", 16, LIFT, 0.8, 1);
  yield* p.hold("low", 16, LIFT.slice(0, 4), 0.35, 0);
  yield* p.drive(16, LIFT.slice(0, 4), 0.55, true);
  yield* p.drive(20, LIFT.slice(4), 0.8);
  yield* p.stride(20, LIFT.slice(4), 0.75);
  yield* p.line("horn", 20, "A3:6 A3:6 D4:4 | C4:6 C4:6 E4:4 | C4:6 F4:6 A4:4 | G#4:6 B4:6 G#4:4", 0.6);

  // ---- 太鼓 ----
  const [step, fill] = ["9.....8.....8...", "9.....8.....9.8."];
  const [answer, roll] = ["...5....4.5...45", "...5....5.6.6789"];
  for (const bar of [0, 4, 8, 12]) {
    yield* p.beat("taiko", bar, TAIKO, step + step + step + fill);
    yield* p.beat("taiko", bar, TAIKO_MID, answer + answer + answer + roll);
  }
  yield* p.beat("taiko", 7, TAIKO_HIGH, "........5.6.7789");
  yield* p.beat("taiko", 15, TAIKO_HIGH, "........6.7.8899");
  yield* p.beat("taiko", 16, TAIKO, "9.......6......." + "8.......6......." + "8.......6......." + "8.......6.....6.");
  yield* p.beat("taiko", 20, TAIKO, step + step + fill + "9...9...9.9.9999");
  yield* p.beat("taiko", 20, TAIKO_MID, answer + answer + answer + "..5...6.6.7.8899");

  const march = "..3.8..3..3.8.33";
  yield* p.beat("snare", 4, SNARE, "....5.......5..." + "....5.......5..." + "....5.......5..." + "....5...5.5.6677");
  yield* p.beat("snare", 8, SNARE, march.repeat(7) + "..3.8..34.5.6789");
  yield* p.beat("snare", 20, SNARE, march + march + "4.4.6.4.4.4.6.44" + "3344445566778899");
  for (const bar of [0, 8, 16]) yield* p.beat("shaker", bar, 6500, "7354735473547354".repeat(8));

  // ---- ティンパニは、和音の変わり目を支える ----
  for (const [bar, id] of [...MARCH, ...MARCH, ...LIFT].entries())
    p.note("timpani", bar * 16, CHORDS[id][0], 1, bar % 8 < 7 ? 0.7 : 0.9);
  for (const bar of [15, 23]) yield* p.beat("timpani", bar, pitch("E2"), "....4.5.6677889 9");
  p.note("cymbal", 64, 4200, 1, 0.45);
  p.note("cymbal", 192, 3600, 1, 0.7);
  p.note("cymbal", 320, 4000, 1, 0.5);
  for (const bar of [7, 15, 23]) p.note("swell", bar * 16 + 4, 3000, 12, 0.7);
  yield;

  const body = yield* p.mix.finish(0.14);

  // ---- 前奏1小節。「BATTLE!」の文字が出ている間に、太鼓と金管で駆け上がる ----
  const i = new Player(bpm, 1, false);
  yield* i.line("horn", 0, "E3:6 F3:6 G#3:4", 0.9);
  yield* i.line("horn", 0, "E4:6 F4:6 G#4:4", 0.9);
  yield* i.line("trumpet", 0, "B4:6 C5:6 E5:4", 0.7);
  yield* i.line("low", 0, "E2:6 F2:6 E2:4", 0.9);
  yield* i.beat("taiko", 0, TAIKO, "9.....9.....9.99");
  yield* i.beat("taiko", 0, TAIKO_MID, "...6.....6.7.789");
  yield* i.beat("timpani", 0, pitch("E2"), "8.....8.....7788");
  i.note("swell", 0, 3000, 16, 0.9);
  const intro = yield* i.mix.finish(0, body.gain);

  return {
    intro: { ...intro, seconds: 16 * i.step },
    body,
    // 毎回同じところから始めると飽きるので、バトルごとに、ホルンの主題と合奏の主題を交互に頭にする
    cues: [0, 8].map((bar) => bar * 16 * p.step),
  };
}

/** ホームと準備の時間。主題をハープと笛で静かに */
function* calm() {
  const p = new Player(84, 12, true);
  const chords = [...MARCH, "F", "G", "C", "E"];
  for (const [bar, id] of chords.entries()) {
    const [root, third, fifth] = CHORDS[id].map((n) => up(n, 1));
    // 分散和音。上って、下りる
    const arp = [up(root, -1), fifth, up(root, 1), up(third, 1), up(fifth, 1), up(third, 1), up(root, 1), fifth];
    for (const [i, tone] of arp.entries()) p.note("harp", bar * 16 + i * 2, tone, 2, i === 0 ? 0.8 : 0.5);
    yield;
  }
  yield* p.hold("strings", 0, chords, 0.12, 1);
  yield* p.line("flute", 0, THEME, 0.7, 1);
  yield* p.line("horn", 8, "A3:8 C4:8 | B3:8 D4:8 | E4:12 D4:4 | B3:8 G#3:8", 0.2);
  for (const bar of [0, 4, 8]) p.note("taiko", bar * 16, TAIKO, 1, 0.2);
  yield;
  return { body: yield* p.mix.finish(0.09) };
}

/** 曲の名前と、少しずつ作り進めるための手順 */
export const SONGS = { calm, battle };
