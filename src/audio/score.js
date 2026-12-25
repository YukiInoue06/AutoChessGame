/**
 * 曲の譜面。すべてオーケストラで演奏する。
 *
 *   title  … タイトルと作戦選び。主題をホルンの独奏から始め、全員の合奏まで広げる
 *   shop   … ショップと配置。はじく弦の上で、木管が軽やかに歌う（同じ主題の明るい顔）
 *   battle … バトル。馬が駆けるような弦と小太鼓の上で、金管が主題を高らかに吹く
 *
 * 効果音と勝敗の合図がイ短調なので、曲もイ短調と、同じ音を使うハ長調で書いている。
 *
 * 書き方: "A3:6" は「A3 を16分音符6つぶん」。"-" は休み、"+" は和音、"|" は小節の区切り（読みやすさのためだけ）。
 * 長さのあとに "'" を付けると短く切り、">" を付けると強く弾く。
 */

import { ORCHESTRA, tidy } from "./orchestra.js";
import { Mixer, pitch } from "./synth.js";

// ---------------------------------------------------------------- 旋律

/** 主題 */
const THEME =
  "A3:6 E4:6 D4:2 C4:2 | C4:6 A3:6 B3:2 C4:2 | E4:6 G4:6 F4:2 E4:2 | D4:10 B3:2 C4:2 D4:2 |" +
  "E4:6 A4:6 G4:2 F4:2 | F4:6 C4:6 D4:2 E4:2 | F4:6 E4:6 D4:4 | E4:12 -:4";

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

// ---------------------------------------------------------------- 和音

/** 和音。根音（A2〜G#3）・3度・5度と、上を走る音階で上げておく音 */
const CHORDS = {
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
const VOICED = { Am: "A3+C4+E4", C: "G3+C4+E4", Dm: "A3+D4", D: "A3+D4+F#4", E: "G#3+B3+E4", Em: "G3+B3+E4", F: "A3+C4+F4", G: "G3+B3+D4" };

const MARCH = ["Am", "F", "C", "G", "Am", "F", "Dm", "E"];
const CLIMB = ["Am", "F", "C", "G", "F", "G", "Am", "E"];
const TRIUMPH = ["F", "G", "C", "Am", "F", "G", "C", "E"];
const RISE = ["Am", "G", "C", "D", "F", "G", "Dm", "E"];

const up = (note, octaves) => note.replace(/\d/g, (d) => +d + octaves);
const LETTERS = "CDEFGAB";
/** 音階の上で n 段動かす。sharp の音名は半音上げる（和音が E なら G は G#） */
function climb(note, n, sharp) {
  const at = LETTERS.indexOf(note[0]) + 7 * +note.at(-1) + n;
  const letter = LETTERS[at % 7];
  return `${letter}${letter === sharp ? "#" : ""}${Math.floor(at / 7)}`;
}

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
  tuba: { gain: 0.46, pan: 0.38, room: 0.5 },
  choir: { gain: 0.28, pan: 0, room: 1 },
  harp: { gain: 0.62, pan: -0.42, room: 0.6 },
  glock: { gain: 0.26, pan: 0.25, room: 0.8 },
  timpani: { gain: 0.25, pan: 0.08, room: 0.6 },
  bassDrum: { gain: 0.42, pan: -0.05, room: 0.5 },
  snare: { gain: 0.58, pan: 0.16, room: 0.65 },
  cymbals: { gain: 0.36, pan: 0.22, room: 0.55 },
  swell: { gain: 0.3, pan: 0.1, room: 0.5 },
  triangle: { gain: 0.16, pan: 0.2, room: 0.7 },
  tambourine: { gain: 0.2, pan: 0.18, room: 0.5 },
};
/** 弾き方ごとの音量の差。短く弾く音は聞こえにくいので、少し大きくする */
const STYLES = { Short: 1.9, Marc: 1.05, Pizz: 2.1 };

/** 譜面を Mixer へ書き込む */
class Player {
  /** @param {Record<string, number>} [front] この曲で前に出す（引っ込める）楽器と、その倍率 */
  constructor(bpm, bars, loop, front = {}) {
    this.front = front;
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
    const [, seat, style] = /^([a-zD]+?)(Short|Marc|Pizz)?$/.exec(name);
    // 人が弾くように、強さと時間をほんの少しだけ揺らす
    const sway = Math.sin(turn * 12.9898) * 0.5;
    const { gain, pan, room } = SEATS[seat];
    this.mix.add(sound, at * this.step + sway * 0.008, { pan, room, gain: gain * (this.front[seat] ?? 1) * (STYLES[style] ?? 1) * (0.25 + 0.75 * vel) * (1 + sway * 0.1) });
  }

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

  /** 馬の駆け足。「タン・タタ」と、拍の頭を強く刻む */
  *gallop(name, bar, chords, vel, { octaves = 1, to = vel } = {}) {
    for (const [i, id] of chords.entries()) {
      const [root, , fifth] = CHORDS[id].map((n) => up(n, octaves));
      const force = vel + (to - vel) * (i / chords.length);
      for (let beat = 0; beat < 4; beat++) {
        const at = (bar + i) * 16 + beat * 4;
        this.note(name, at, root, 1, Math.min(1, force + (beat % 2 ? 0.1 : 0.2)));
        this.note(name, at + 2, beat % 2 ? fifth : root, 1, force * 0.8);
        this.note(name, at + 3, beat % 2 ? fifth : root, 1, force * 0.9);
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

  *finish(level, gain) {
    const out = yield* this.mix.finish(level, gain);
    this.made.clear();
    return out;
  }
}

const DRUM = 46;
const SNARE = 185;

// ---------------------------------------------------------------- 戦闘

/** 闘技場の戦い。金管の主題 → 全員の主題 → 弦とホルンの凱歌 → 上りつめるファンファーレ、の32小節 */
function* battle() {
  const bpm = 148;
  const front = { trumpets: 1.35, trombone: 1.25, horns: 1.1, snare: 2.1, violas: 1.5, cellos: 1.15, timpani: 1.15, choir: 0.8 };
  const p = new Player(bpm, 32, true, front);
  const BASS =
    "A2:4 A2:2 A2:2 C3:4 B2:2 G2:2 | F2:4 F2:2 F2:2 A2:4 A2:2 B2:2 | C3:4 C3:2 C3:2 E3:4 C3:2 A2:2 | G2:4 G2:2 G2:2 B2:4 A2:2 G2:2 |" +
    "F2:4 F2:2 F2:2 C3:4 A2:2 F2:2 | G2:4 G2:2 G2:2 D3:4 B2:2 G#2:2 | A2:4 A2:2 A2:2 E3:4 C3:2 A2:2 | E2:4 E2:2 E2:2 G#2:4 B2:2 G#2:2";
  /** トロンボーンの3声 */
  const BLOCK = { Am: "A2+E3+C4", F: "A2+F3+C4", C: "G2+E3+C4", G: "G2+D3+B3", Dm: "A2+D3+A3", D: "A2+D3+F#3", E: "G#2+E3+B3" };

  // ---- 1〜8小節: ホルンとトロンボーンが、力強くそろって主題を吹く ----
  p.note("cymbals", 0, 2400, 1, 1);
  yield* p.line("horns", 0, CHARGE, 0.98, { to: 1, span: 0.86 });
  yield* p.line("trombone", 0, CHARGE, 0.92, { to: 1, span: 0.86 });
  yield* p.line("trumpets", 4, CHARGE.split("|").slice(4, 7).join("|"), 0.6, { to: 0.8 });
  yield* p.run("violinsShort", 0, CLIMB, 0.45, { octaves: 2, to: 0.6 });
  yield* p.gallop("violasShort", 0, CLIMB, 0.6);
  yield* p.line("cellosMarc", 0, BASS, 0.8);
  yield* p.line("basses", 0, BASS, 0.75, { octaves: -1, span: 0.8 });
  yield* p.line("violins", 4, "C5:8 F5:8 | D5:8 G5:8 | E5:8 C5:8 | B4:8 E5:8", 0.55, { to: 0.85 });
  // 主題が息をつくところに、ラッパの合図と、木管の駆け上がりを入れる
  yield* p.line("trumpets", 3, "-:8 G4:2'> G4:1' G4:1' B4:4>", 0.75);
  yield* p.line("trumpets", 7, "-:4 E4+B4:2'> E4+B4:1' E4+B4:1' G#4+B4:4> B4+E5:4>", 0.8);
  const flutter = "-:6 G5:1 A5:1 B5:1 C6:1 D6:1 C6:1 B5:1 A5:1 G5:1 B5:1";
  const climbUp = "-:4 E5:1 F5:1 G#5:1 A5:1 B5:1 A5:1 G#5:1 F5:1 E5:1 G#5:1 B5:1 D6:1";
  for (const [name, octaves] of [["flute", 0], ["oboe", 0], ["clarinet", -1]]) {
    yield* p.line(name, 1, "-:12 A5:1 G5:1 F5:1 E5:1 | C5:2' -:14", 0.7, { octaves });
    yield* p.line(name, 3, `${flutter} | C6:2' -:14`, 0.75, { octaves });
    yield* p.line(name, 7, climbUp, 0.8, { octaves, to: 1 });
  }

  // ---- 9〜16小節: トランペットとバイオリンが1オクターブ上で受け取り、全員で鳴らす ----
  p.note("cymbals", 128, 2200, 1, 1);
  yield* p.line("trumpets", 8, CHARGE, 0.95, { to: 1, octaves: 1, span: 0.88 });
  yield* p.line("violins", 8, CHARGE, 0.9, { to: 1, octaves: 1 });
  yield* p.line("horns", 8, CHARGE_UNDER, 0.55, { to: 0.7 });
  yield* p.line("trombone", 8, CLIMB.map((id) => `${BLOCK[id]}:3> ${BLOCK[id]}:1' ${BLOCK[id]}:6> ${BLOCK[id]}:2' ${BLOCK[id]}:2' ${BLOCK[id]}:2'`).join(" "), 0.75, { to: 0.9, span: 0.7 });
  yield* p.run("violinsShort", 8, CLIMB, 0.5, { octaves: 2, every: 2 });
  yield* p.gallop("violasShort", 8, CLIMB, 0.8);
  yield* p.line("cellosMarc", 8, BASS, 0.9);
  yield* p.line("basses", 8, BASS, 0.85, { octaves: -1, span: 0.8 });
  yield* p.line("tuba", 8, BASS, 0.75, { octaves: -1, span: 0.8 });
  yield* p.hold("choir", 8, CLIMB, 0.55, { octaves: 1, to: 0.8 });
  for (const name of ["flute", "clarinet"]) {
    yield* p.line(name, 9, "-:12 A5:1 B5:1 C6:1 D6:1 | E6:4 -:12", 0.8);
    yield* p.line(name, 11, `${flutter} | C6:4 -:12`, 0.85);
    yield* p.line(name, 15, climbUp, 0.85);
  }

  // ---- 17〜24小節: 長調の凱歌。歩みは止めずに、ラッパが遠くから応える ----
  p.note("cymbals", 256, 2800, 1, 0.75);
  yield* p.line("violins", 16, ANTHEM, 0.8, { to: 1, span: 1 });
  yield* p.line("violas", 16, ANTHEM, 0.8, { to: 0.95, octaves: -1, span: 1 });
  yield* p.line("horns", 16, ANTHEM, 0.65, { to: 0.95, octaves: -1, span: 1 });
  yield* p.line("cellos", 16, ANTHEM_CELLO, 0.75, { to: 0.95, span: 1 });
  yield* p.line("basses", 16, "F2:8 A2:8 | G2:8 B2:8 | C3:8 G2:8 | A2:8 E3:8 | F2:8 A2:8 | G2:8 B2:8 | C3:8 G2:8 | E2:8 G#2:8", 0.75, { octaves: -1, to: 0.9 });
  yield* p.gallop("violinsShort", 16, TRIUMPH, 0.4, { octaves: 2, to: 0.65 });
  yield* p.arpeggio("harp", 16, TRIUMPH, 0.6);
  yield* p.line("trumpets", 17, "-:8 D4+G4:2'> D4+G4:1' D4+G4:1' G4+B4:4>", 0.65);
  yield* p.line("trumpets", 19, "-:8 C4+E4:2'> C4+E4:1' C4+E4:1' E4+A4:4>", 0.65);
  yield* p.line("trumpets", 21, "-:8 D4+G4:2'> D4+G4:1' D4+G4:1' G4+B4:4>", 0.75);
  yield* p.line("trumpets", 23, "-:4 E4+B4:2'> E4+B4:1' E4+B4:1' G#4+B4:4> B4+E5:4>", 0.85);
  yield* p.hold("choir", 20, TRIUMPH.slice(4), 0.6, { octaves: 1, to: 0.95 });
  yield* p.line("trombone", 20, "A2+F3+C4:16 | G2+D3+B3:16 | G2+E3+C4:16 | G#2+E3+B3:16", 0.55, { to: 0.9, span: 1 });
  for (const [name, octaves] of [["flute", 0], ["clarinet", -1]]) {
    yield* p.line(name, 19, "-:8 A5:1 B5:1 C6:1 D6:1 E6:1 D6:1 C6:1 B5:1 | A5:2' -:14", 0.75, { octaves });
    yield* p.line(name, 23, climbUp, 0.8, { octaves, to: 1 });
  }

  // ---- 25〜32小節: ラッパが和音を駆け上がり、弦と木管がさらに上へ追いかける ----
  p.note("cymbals", 384, 2200, 1, 1);
  yield* p.line("trumpets", 24, FANFARE, 0.9, { to: 1, span: 0.86 });
  yield* p.line("horns", 24, FANFARE, 0.9, { to: 1, octaves: -1, span: 0.86 });
  const chase =
    "A5:2' -:14 | G4:1 A4:1 B4:1 C5:1 D5:1 C5:1 B4:1 C5:1 D5:1 E5:1 F5:1 G5:1 A5:1 G5:1 A5:1 B5:1 | C6:2' -:14 |" +
    "A4:1 B4:1 C5:1 D5:1 E5:1 D5:1 C5:1 D5:1 E5:1 F#5:1 G5:1 A5:1 B5:1 A5:1 B5:1 C6:1 | C6:2' -:14 |" +
    "B4:1 C5:1 D5:1 E5:1 F5:1 E5:1 D5:1 E5:1 F5:1 G5:1 A5:1 B5:1 C6:1 B5:1 C6:1 D6:1";
  yield* p.line("violinsMarc", 24, chase, 0.8, { to: 1 });
  yield* p.line("violasMarc", 24, chase, 0.75, { to: 0.95, octaves: -1 });
  yield* p.line("flute", 24, chase, 0.85, { to: 1 });
  yield* p.line("clarinet", 24, chase, 0.8, { to: 1, octaves: -1 });
  yield* p.line("violins", 30, "A5:4> F5:4> D5:4> F5:4> | E5:4> G#5:4> B5:8>", 1);
  yield* p.gallop("violasShort", 24, RISE, 0.75, { to: 0.9 });
  const under =
    "A2:2'> A2:1' A2:1' A2:4 A2:4 A2:4 | B2:6 B2:6 B2:4 | C3:2'> C3:1' C3:1' C3:4 C3:4 C3:4 | D3:6 D3:6 D3:4 |" +
    "F3:2'> F3:1' F3:1' F3:4 F3:4 F3:4 | G3:6 G3:6 G3:4 | D3:4 D3:4 F3:4 D3:4 | E3:4 E3:4 E2:8";
  yield* p.line("cellosMarc", 24, under, 0.9, { to: 1 });
  yield* p.line("basses", 24, under, 0.85, { octaves: -1, span: 0.85 });
  yield* p.line("tuba", 24, under, 0.75, { octaves: -1, span: 0.85 });
  yield* p.line("trombone", 24, RISE.map((id, n) => (n % 2 || n === 6 ? `${BLOCK[id]}:8 ${BLOCK[id]}:8>` : `${BLOCK[id]}:2'> ${BLOCK[id]}:1' ${BLOCK[id]}:1' ${BLOCK[id]}:4> ${BLOCK[id]}:4> ${BLOCK[id]}:4>`)).join(" "), 0.75, { to: 0.95, span: 0.9 });
  yield* p.hold("choir", 24, RISE, 0.7, { octaves: 1, to: 1 });

  // ---- 打楽器。行進の小太鼓が、最初から最後まで先頭に立つ ----
  const root = (id) => pitch(CHORDS[id][0]);
  for (const [bar, id] of [...CLIMB, ...CLIMB].entries()) yield* p.beat("timpani", bar, root(id), bar < 8 ? "8.......5...5.5." : "9..58...6...6.6.");
  for (const [bar, id] of TRIUMPH.entries()) yield* p.beat("timpani", 16 + bar, root(id), "6.......4.......");
  for (const [bar, tone] of ["A2", "B2", "C3", "D3", "F2", "G2", "D3"].entries()) yield* p.beat("timpani", 24 + bar, pitch(tone), bar % 2 ? "9.......6...6.6." : "8.669...8...8...");
  yield* p.roll("timpani", 7 * 16 + 8, 8, pitch("E2"), 0.3, 0.9);
  yield* p.roll("timpani", 15 * 16 + 8, 8, pitch("E2"), 0.3, 0.8);
  yield* p.roll("timpani", 23 * 16, 16, pitch("E2"), 0.25, 1);
  yield* p.roll("timpani", 31 * 16, 16, pitch("E2"), 0.35, 1);
  for (let bar = 0; bar < 32; bar++) yield* p.beat("bassDrum", bar, DRUM, bar < 8 ? "8.......4......." : bar < 16 ? "9.......7......." : bar < 24 ? "6.......3......." : "9.......7...6...");
  const march = "8..34.3.7..34.33";
  const flourish = "8..34.3.5.5.5667";
  yield* p.beat("snare", 0, SNARE, march.repeat(3) + flourish + march.repeat(3) + flourish, 0.85);
  yield* p.beat("snare", 8, SNARE, march.repeat(3) + flourish + march.repeat(3) + flourish);
  yield* p.beat("snare", 16, SNARE, march.repeat(3) + flourish + march.repeat(2), 0.6);
  yield* p.roll("snare", 22 * 16, 32, SNARE, 0.1, 0.8);
  for (const bar of [24, 26, 28]) yield* p.beat("snare", bar, SNARE, "8.558...8...8..." + "8..34.3.7.555667");
  yield* p.beat("snare", 30, SNARE, "8..38..38..38.55");
  yield* p.roll("snare", 31 * 16, 16, SNARE, 0.2, 0.9);
  for (const [bar, vel] of [[4, 0.7], [12, 0.9], [20, 0.7], [26, 0.8], [28, 0.9], [30, 0.8]]) {
    p.note("cymbals", bar * 16, 2700, 1, vel);
    yield;
  }
  for (const bar of [7, 15, 31]) {
    p.note("swell", bar * 16 + 4, 3000, 12, 0.8);
    yield;
  }
  p.note("swell", 22 * 16, 3000, 32, 0.8);
  yield;

  const body = yield* p.finish(0.135);

  // ---- 前奏2小節。「BATTLE!」の文字が出ている間に、金管が開戦を告げ、弦と木管が駆け上がる ----
  const i = new Player(bpm, 2, false, front);
  i.note("cymbals", 0, 2200, 1, 1);
  yield* i.line("trumpets", 0, "E4+G#4+B4:3> E4+G#4+B4:1 E4+G#4+B4:4> F4+A4+C5:4> G#4+B4+D5:4> | G#4+B4+E5:15>", 0.85, { to: 0.95 });
  yield* i.line("horns", 0, "E3+B3+E4:3> E3+B3+E4:1 E3+B3+E4:4> F3+C4+F4:4> G#3+D4+G#4:4> | E3+B3+G#4:15>", 0.8);
  yield* i.line("trombone", 0, "E2+B2+G#3:3> E2+B2+G#3:1 E2+B2+G#3:4> F2+C3+A3:4> G#2+D3+B3:4> | E2+B2+G#3:15>", 0.85);
  for (const name of ["tuba", "basses"]) yield* i.line(name, 0, "E2:3> E2:1 E2:4> F2:4> G#2:4> | E2:15", 0.8, { octaves: name === "tuba" ? 0 : -1 });
  const scale = "E4:1 F4:1 G#4:1 A4:1 B4:1 C5:1 D5:1 E5:1 F5:1 G#5:1 A5:1 B5:1 C6:1 D6:1 E6:1 G#6:1";
  yield* i.line("violinsMarc", 1, scale, 0.65, { to: 1 });
  yield* i.line("violasMarc", 1, scale, 0.65, { to: 1, octaves: -1 });
  yield* i.line("flute", 1, scale, 0.65, { to: 1 });
  yield* i.line("clarinet", 1, scale, 0.65, { to: 1, octaves: -1 });
  yield* i.beat("timpani", 0, pitch("E2"), "9..69...9...9.66");
  yield* i.beat("bassDrum", 0, DRUM, "9...8...8...8...");
  yield* i.beat("snare", 0, SNARE, "8..58...8...8.66");
  yield* i.roll("timpani", 16, 16, pitch("E2"), 0.4, 1);
  yield* i.roll("snare", 16, 16, SNARE, 0.2, 0.9);
  i.note("swell", 16, 3000, 16, 0.9);
  const intro = yield* i.finish(0, body.gain);

  tidy();
  return {
    intro: { ...intro, seconds: 32 * i.step },
    body,
    // 毎回同じところから始めると飽きるので、バトルごとに頭を変える（金管の主題 → ファンファーレ → 全員の主題）
    cues: [0, 24, 8].map((bar) => bar * 16 * p.step),
  };
}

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
export const SONGS = { title, shop, battle };
