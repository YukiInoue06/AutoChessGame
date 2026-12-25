/**
 * オーケストラ。譜面の1音ごとに、音源集（VSCO 2: Community Edition）から近い録音を選んで Hall に置く。
 *
 * 録音は音の高さ・強さ・弾き方ごとに分かれている。人数の多い楽器は、別々の音を録ったものを
 * 同じ高さにそろえ、時間と高さをわずかにずらして重ね、何人もで弾いているように聞かせる。
 */

import { readdirSync } from "node:fs";
import { join } from "node:path";

import { dice, fft, RATE, readWav } from "./hall.js";
import { CHORDS, Notation, up } from "./notation.js";

const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 音名 → 半音で数えた高さ（中央のドが 60） */
export const midi = (name) => STEPS[name[0]] + (name[1] === "#" ? 1 : 0) + 12 * (+name.at(-1) + 1);

/** そろえるときの、録音1つの大きさ */
const LEVEL = 0.1;
/** これより短い音は、短く弾いた録音だけで鳴らす（秒） */
const BRIEF = 0.19;

/**
 * 楽器。long は伸ばした録音、short は短く弾いた録音の置き場所。players は重ねる人数（組）、
 * gain は音量（dB）、pan は左右、far はホールの奥行き（0 が手前、1 がいちばん奥）、spread は重ねたときの左右の幅。
 */
const SEATS = {
  violins: { long: "Strings/Violin Section/susVib", short: "Strings/Violin Section/Spic", trem: "Strings/Violin Section/Trem", pizz: "Strings/Violin Section/Pizz", players: 3, gain: 0, pan: -0.42, far: 0.3, spread: 0.3 },
  violas: { long: "Strings/Viola Section/susvib", short: "Strings/Viola Section/spic", trem: "Strings/Viola Section/trem", pizz: "Strings/Viola Section/pizz", players: 2, gain: 0, pan: 0.14, far: 0.4, spread: 0.24 },
  cellos: { long: "Strings/Cello Section/susvib", short: "Strings/Cello Section/spic", trem: "Strings/Cello Section/trem", pizz: "Strings/Cello Section/pizzT", players: 2, gain: 0, pan: 0.34, far: 0.35, spread: 0.2 },
  basses: { long: "Strings/Solo Contrabass/SusVib", short: "Strings/Solo Contrabass/Spic", pizz: "Strings/Solo Contrabass/Pizz", players: 3, gain: 0, pan: 0.46, far: 0.45, spread: 0.16 },
  flute: { long: "Woodwinds/Flute/susvib", short: "Woodwinds/Flute/stac", players: 2, gain: 0, pan: -0.14, far: 0.55, spread: 0.1 },
  oboe: { long: "Woodwinds/Oboe/Vib", short: "Woodwinds/Oboe/Stacc", players: 1, gain: 0, pan: 0.05, far: 0.55, spread: 0 },
  clarinet: { long: "Woodwinds/Clarinet/susLong", short: "Woodwinds/Clarinet/stac", players: 2, gain: 0, pan: -0.06, far: 0.6, spread: 0.1 },
  bassoon: { long: "Woodwinds/Bassoon/vib", short: "Woodwinds/Bassoon/stac", players: 2, gain: 0, pan: 0.14, far: 0.6, spread: 0.1 },
  horns: { long: "Brass/F Horn/sus", short: "Brass/F Horn/stac", players: 4, gain: 0, pan: -0.3, far: 0.8, spread: 0.26 },
  /** ホルンの独奏 */
  horn: { long: "Brass/F Horn/sus", short: "Brass/F Horn/stac", players: 1, gain: 0, pan: -0.22, far: 0.7, spread: 0 },
  trumpets: { long: "Brass/Trumpet/sus", short: "Brass/Trumpet/stac", players: 3, gain: 0, pan: 0.18, far: 0.75, spread: 0.2 },
  trombone: { long: "Brass/Tenor Trombone/sus", short: "Brass/Tenor Trombone/stac", players: 2, gain: 0, pan: 0.34, far: 0.75, spread: 0.14 },
  tuba: { long: "Brass/Tuba/sus", short: "Brass/Tuba/stac", players: 1, gain: 0, pan: 0.42, far: 0.75, spread: 0 },
  harp: { long: "Strings/Harp", pizz: "Strings/Harp", players: 1, gain: 0, pan: -0.5, far: 0.45, spread: 0 },
  glock: { pizz: "Percussion/Glock", players: 1, gain: 0, pan: 0.25, far: 0.6, spread: 0 },
};
/** 打楽器。どれも、強さの順に並べた録音の組。大きさは録音どおりの差を残さず、譜面の強さで決める */
const DRUMS = {
  timpani: { gain: 0, pan: 0.06, far: 0.85 },
  bassDrum: { gain: 0, pan: -0.08, far: 0.8 },
  snare: { gain: 0, pan: 0.14, far: 0.85 },
  cymbals: { gain: 0, pan: 0.24, far: 0.8 },
  swell: { gain: 0, pan: -0.2, far: 0.8 },
  tambourine: { gain: 0, pan: 0.2, far: 0.7 },
  triangle: { gain: 0, pan: -0.16, far: 0.7 },
};
/** ティンパニ5台の音の高さ。録音の名前には書かれていないので、測ったもの */
const KETTLES = [41.45, 46.83, 49.55, 52.48, 54.6];
const KETTLE_ROLLS = [41.95, 47.64, 50, 52.55, 54.2];

// ---------------------------------------------------------------- 録音の下調べ

const mean = (sound, from, to) => {
  const a = Math.max(0, Math.round(from * RATE));
  const b = Math.min(sound.l.length, Math.round(to * RATE));
  let sum = 0;
  for (let i = a; i < b; i++) sum += (sound.l[i] ** 2 + sound.r[i] ** 2) / 2;
  return b > a ? Math.sqrt(sum / (b - a)) : 0;
};

/** 録音の大きさと、立ち上がるまでの秒数。伸ばす音は使う部分の平均、短い音と打楽器はいちばん大きいところで測る */
function measure(sound, held) {
  const seconds = sound.l.length / RATE;
  const hop = 0.005;
  const steps = Array.from({ length: Math.floor(Math.min(seconds, held ? 1.6 : 0.9) / hop) }, (_, i) => mean(sound, i * hop, i * hop + 0.025));
  const top = held ? mean(sound, 0.25, 1.5) : Math.max(...steps);
  return { level: top, rise: Math.max(0, steps.findIndex((s) => s > top * (held ? 0.55 : 0.6))) * hop };
}

/** 伸ばした録音の、ゆっくり膨らむところや揺れを半分ほどならして、旋律の音の粒をそろえる */
function steady(sound) {
  const hop = Math.round(RATE * 0.02);
  const count = Math.ceil(sound.l.length / hop);
  const gains = Array.from({ length: count }, (_, i) => (sound.level / Math.max(sound.level * 0.3, mean(sound, i * 0.02 - 0.06, i * 0.02 + 0.08))) ** 0.7);
  for (let i = 0; i < sound.l.length; i++) {
    const k = Math.floor(i / hop);
    const t = i / hop - k;
    const gain = Math.min(2, gains[k] * (1 - t) + (gains[k + 1] ?? gains[k]) * t);
    sound.l[i] *= gain;
    sound.r[i] *= gain;
  }
  Object.assign(sound, measure(sound, true));
}

/**
 * 名前の高さから何半音ずれているか。前後1.2半音の範囲で、倍音まで含めてよく合う高さを探す。
 * @param {number} partials 見る倍音の数。金属の板は倍音がきれいに並ばないので、いちばん下だけを見る
 */
function detune(sound, note, held, partials) {
  const size = 65536;
  // 短い音は消えぎわに高さが動くので、はっきり聞こえる頭のところだけで測る。低い音は、波が10回入る長さをとる
  const from = Math.round((held ? sound.rise + 0.05 : Math.max(0, sound.rise - 0.01)) * RATE);
  const span = Math.min(Math.round(RATE * (held ? 0.5 : Math.max(0.15, 10 / (440 * 2 ** ((note - 69) / 12))))), sound.l.length - from);
  if (span < RATE * 0.08) return 0;
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  for (let i = 0; i < span; i++) re[i] = (sound.l[from + i] + sound.r[from + i]) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / span));
  fft(re, im);
  let best = -Infinity;
  let shift = 0;
  for (let d = -1.2; d <= 1.2; d += 0.02) {
    const f = 440 * 2 ** ((note + d - 69) / 12);
    let score = -0.05 * Math.abs(d);
    for (let h = 1; h <= partials && f * h < RATE / 2; h++) {
      const at = (f * h * size) / RATE;
      const k = Math.floor(at);
      const near = Math.hypot(re[k], im[k]) * (1 - at + k) + Math.hypot(re[k + 1], im[k + 1]) * (at - k);
      score += Math.log(1e-9 + near) / h;
    }
    if (score > best) [best, shift] = [score, d];
  }
  return shift;
}

/** 音源集から録音を探して読む。同じものは一度しか読まない */
class Library {
  constructor(root) {
    this.root = root;
    this.lists = new Map();
    this.sounds = new Map();
  }

  /** 置き場所にある録音の一覧。名前から、高さ・強さ・何度目かを読み取る */
  list(folder) {
    if (!this.lists.has(folder)) {
      const found = [];
      for (const file of readdirSync(join(this.root, folder)).filter((f) => f.endsWith(".wav")).sort()) {
        const name = /_([A-G]#?\d)(?:_v(\d))?/.exec(file);
        if (!name) continue;
        // 名前の付け方が、ハープだけ1オクターブ違う
        found.push({ path: `${folder}/${file}`, note: midi(name[1]) + (folder.endsWith("Harp") ? 0 : 12), hard: +(name[2] ?? 1), turn: +(/_rr?(\d)/i.exec(file)?.[1] ?? /_(\d)\.wav$/.exec(file)?.[1] ?? 1) });
      }
      this.lists.set(folder, found);
    }
    return this.lists.get(folder);
  }

  load(path, { held = false, note = null } = {}) {
    if (!this.sounds.has(path)) {
      const sound = readWav(join(this.root, path));
      Object.assign(sound, measure(sound, held));
      if (held && note !== null) steady(sound);
      sound.shift = note === null ? 0 : detune(sound, note, held, path.includes("Glock") ? 1 : 8);
      this.sounds.set(path, sound);
    }
    return this.sounds.get(path);
  }
}

// ---------------------------------------------------------------- 演奏

export class Band extends Notation {
  /**
   * @param {string} root 音源集の場所
   * @param {Hall} hall
   * @param {object} how
   * @param {number} how.bpm
   * @param {Record<string, number>} how.mix この曲での、楽器ごとの音量（dB）
   */
  constructor(root, hall, { bpm, lead = 0, mix = {}, only = null }) {
    super();
    this.library = new Library(root);
    this.hall = hall;
    this.step = 60 / bpm / 4;
    this.lead = lead;
    this.mix = mix;
    this.only = only;
    /** 曲の頭からずらす、16分音符の数 */
    this.shift = 0;
    /** これより後ろの音は鳴らさない（曲のくり返しを途中まで書くとき） */
    this.until = Infinity;
  }

  time(at) {
    return this.lead + (this.shift + at) * this.step;
  }

  skip(seat, at) {
    return at >= this.until || (this.only && !this.only.includes(seat));
  }

  seat(name) {
    const seat = SEATS[name] ?? DRUMS[name];
    // 奥に座る楽器ほど、直接の音は小さく遅く、響きは多くなる
    return { ...seat, gain: 10 ** ((this.mix[name] ?? 0) / 20), wet: 0.2 + 0.55 * seat.far, late: 0.012 * seat.far };
  }

  /**
   * 楽器の名前のあとに、弾き方を付けられる。
   *   Short … 短く弾く / Marc … 強く刻む / Trem … 細かく震わせる / Pizz … はじいて、響くままにする / Soft … 頭を立てずに、なめらかにつなぐ
   * @param {number} at 曲の頭からの、16分音符の数
   */
  note(name, at, tone, length, vel = 0.7) {
    const [, id, style] = /^([a-zD]+?)(Short|Marc|Trem|Pizz|Soft)?$/.exec(name);
    const drum = DRUMS[id];
    if (this.skip(id, at)) return;
    if (drum) return this.strike(id, at, tone, length, vel);
    const seat = this.seat(id);
    const note = midi(tone);
    const seconds = length * this.step;
    const force = seat.gain * (0.22 + 0.78 * vel ** 1.4);
    if (style === "Trem") return this.play(seat, seat.trem, { at, note, seconds, vel, gain: force * 0.4, held: true });
    if (style === "Pizz") return this.play(seat, seat.pizz, { at, note, seconds: Math.max(seconds, id === "harp" || id === "glock" ? 1.1 : 0.7), vel, gain: force, held: false });
    const brief = seat.short && (style === "Short" || seconds < BRIEF);
    // 長い音の頭に短く弾いた音を重ねて、弓や舌の当たりをはっきりさせる
    if (seat.short) this.play(seat, seat.short, { at, note, seconds: Math.max(seconds, 0.12), vel, gain: force * (brief ? 1 : style === "Marc" ? 0.85 : (0.25 + 0.45 * vel) * (style === "Soft" ? 0.4 : 1)), held: false });
    if (!brief) this.play(seat, seat.long, { at, note, seconds, vel, gain: force * (style === "Marc" ? 0.6 : 0.8), held: true, quick: style === "Marc" || seconds < (style === "Soft" ? 0.3 : 0.5) });
  }

  /** 同じ高さの音を、人数ぶん重ねる */
  play(seat, folder, { at, note, seconds, vel, gain, held, quick = false }) {
    const list = this.library.list(folder);
    const notes = [...new Set(list.map((s) => s.note))].sort((a, b) => Math.abs(a - note) - Math.abs(b - note) || a - b);
    const close = notes.filter((n) => Math.abs(n - note) <= Math.max(3, Math.abs(notes[0] - note)));
    const turn = turnOf(at);
    // 揺らぎは曲の中の位置だけで決める。くり返しの頭と終わりが、まったく同じ演奏になってつながる
    const random = dice(Math.round(at * 8) * 7919 + note * 104729 + (held ? 1 : 0));
    for (let k = 0; k < seat.players; k++) {
      const root = close[k % close.length];
      const takes = list.filter((s) => s.note === root);
      const hards = [...new Set(takes.map((s) => s.hard))].sort();
      // 強さは、近い2つの録音を混ぜて間を埋める。短い音は近いほう1つで足りる
      const want = Math.min(1, vel * 1.05) * (hards.length - 1);
      const under = Math.min(hards.length - 1, held ? Math.floor(want) : Math.round(want));
      const blend = held ? want - under : 0;
      for (const [hard, part] of [[hards[under], Math.cos((blend * Math.PI) / 2)], [hards[under + 1], Math.sin((blend * Math.PI) / 2)]]) {
        if (hard === undefined || part < 0.08) continue;
        const same = takes.filter((s) => s.hard === hard);
        const take = same[(turn + k) % same.length];
        const sound = this.library.load(take.path, { held, note: take.note });
        const cents = (random() - 0.5) * (seat.players > 1 ? 0.1 : 0.03);
        const speed = 2 ** ((note - take.note - sound.shift + cents) / 12);
        // 録音の立ち上がりを待たずに、拍の上で鳴るようにする。伸ばす音はゆっくり始まるので、頭を少し飛ばす
        const lead = held ? (quick ? 0.03 : 0.07) : Math.min(sound.rise / speed, 0.07);
        const from = Math.max(0, sound.rise - lead * speed);
        const late = (random() - 0.35) * (seat.players > 1 ? 0.016 : 0.006);
        this.hall.place(sound, {
          at: this.time(at) - lead + late + seat.late,
          from,
          speed,
          length: seconds + lead,
          fadeIn: held ? lead : 0.003,
          fadeOut: held ? (quick ? 0.11 : 0.17) : 0.2,
          gain: (gain * part * LEVEL * (0.94 + random() * 0.12)) / sound.level / Math.sqrt(seat.players),
          pan: seat.pan + (seat.players > 1 ? (k / (seat.players - 1) - 0.5) * 2 * seat.spread : 0),
          wet: seat.wet,
          delay: 0.018,
        });
      }
    }
  }

  // ---------------------------------------------------------------- 打楽器

  strike(name, at, tone, length, vel) {
    const turn = turnOf(at) % 2;
    const pick = (files) => files[Math.min(files.length - 1, Math.floor(vel * files.length))];
    if (name === "timpani") {
      const { kettle, speed } = tune(KETTLES, midi(tone));
      const hard = vel > 0.72 && kettle > 0 ? 4 : vel > 0.3 ? 3 : 1;
      return this.hit(name, `Percussion/Timpani/Timpani${kettle + 1}_Hit_v${hard}_rr${turn + 1}_Sum.wav`, at, vel, { speed, length: 1.4, fadeOut: 0.8 });
    }
    if (name === "bassDrum") return this.hit(name, `Percussion/BDrumNewhit_v${pick([2, 3, 4, 5, 6, 7])}_rr${turn + 1}_Sum.wav`, at, vel, { length: 2, fadeOut: 0.8 });
    if (name === "snare") return this.hit(name, `Percussion/Snare2-HitSN_v${pick([3, 5, 7, 7, 9])}_rr${turn + 1}_Sum.wav`, at, vel, { length: 0.4, fadeOut: 0.3 });
    if (name === "cymbals") return this.hit(name, `VSCO 1 Percussion/varMetal/Cymbals/clash/crash_hit_${pick(["mp_loose", "ff_loose", vel > 0.9 ? "fff_loose" : "fff_loose_2"])}.wav`, at, vel, { length: 3.2, fadeOut: 2 });
    if (name === "tambourine") return this.hit(name, `Percussion/Tamb1-Hit_v${pick([1, 2])}_rr${turn + 1}_Sum.wav`, at, vel, { length: 0.4, fadeOut: 0.3 });
    if (name === "triangle") return this.hit(name, `VSCO 1 Percussion/varMetal/triangle/3/triangle3_hit_${pick(["mp", "mf"])}.wav`, at, vel, { length: 1.6, fadeOut: 2 });
    throw new Error(`打ち方のわからない楽器です: ${name}`);
  }

  hit(name, path, at, vel, { speed = 1, length, fadeOut }) {
    const seat = this.seat(name);
    const sound = this.library.load(path);
    const lead = Math.min(sound.rise, 0.012);
    this.hall.place(sound, { at: this.time(at) - lead + seat.late, from: sound.rise - lead, speed, length, fadeOut, gain: (seat.gain * (0.08 + 0.92 * vel ** 1.6) * LEVEL * 2) / sound.level, pan: seat.pan, wet: seat.wet, delay: 0.018 });
  }

  /** 打ち続ける音は、打ち続けた録音を使い、音量だけを from から to へ動かす */
  *roll(name, at, length, tone, from, to) {
    if (this.skip(name, at)) return;
    const seat = this.seat(name);
    const { kettle, speed } = name === "timpani" ? tune(KETTLE_ROLLS, midi(tone)) : { speed: 1 };
    const files = name === "timpani" ? [`Percussion/Timpani/Rolls/Timpani${kettle + 1}_Roll_v3_rr1_Sum.wav`, `Percussion/Timpani/Rolls/Timpani${kettle + 1}_Roll_v${kettle === 4 ? 4 : 5}_rr1_Sum.wav`] : ["Percussion/Snare2-rollSN_v3_rr1_Sum.wav", "Percussion/Snare2-rollSN_v5_rr1_Sum.wav"];
    for (const [i, file] of files.entries()) {
      const sound = this.library.load(file, { held: true });
      this.hall.place(sound, {
        at: this.time(at) + seat.late,
        from: 0.3,
        speed,
        length: length * this.step,
        fadeIn: 0.03,
        fadeOut: 0.14,
        gain: (seat.gain * LEVEL) / sound.level,
        pan: seat.pan,
        wet: seat.wet,
        delay: 0.018,
        // 弱い録音から強い録音へ移りながら、大きくしていく
        shape: (t) => {
          const v = from + (to - from) * t;
          return v ** 1.5 * (i === 0 ? Math.cos((v * Math.PI) / 2) : Math.sin((v * Math.PI) / 2));
        },
      });
    }
    yield;
  }

  /** シンバルを細かく打って、at + length で頂点に届くようにふくらませる */
  swell(at, length, vel) {
    if (this.skip("swell", at)) return;
    const seat = this.seat("swell");
    const sound = this.library.load("VSCO 1 Percussion/varMetal/Cymbals/susp/susp_hit_softmall_roll3_ff.wav", { held: true });
    sound.top ??= Array.from({ length: Math.floor((sound.l.length / RATE - 0.1) / 0.05) }, (_, i) => mean(sound, i * 0.05, i * 0.05 + 0.1)).reduce((best, v, i) => (v > best.v ? { v, at: i * 0.05 + 0.05 } : best), { v: 0, at: 0 });
    const seconds = length * this.step;
    this.hall.place(sound, { at: this.time(at), from: sound.top.at - seconds, length: seconds, fadeIn: seconds * 0.5, fadeOut: 0.9, gain: (seat.gain * vel * LEVEL) / sound.top.v, pan: seat.pan, wet: seat.wet, shape: (t) => t ** 1.5 });
  }

  // ---------------------------------------------------------------- 弾き方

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
}

/** 同じ高さの録音が何度分かあるとき、どれを使うか。2・4・8つおきに弾いても、同じものばかりにならない */
const turnOf = (at) => [0, 1, 2, 3].reduce((sum, k) => sum + (Math.round(at) >> k), 0);

/** いちばん近い高さのティンパニと、その音にするための速さ */
function tune(kettles, note) {
  const kettle = kettles.reduce((best, k, i) => (Math.abs(k - note) < Math.abs(kettles[best] - note) ? i : best), 0);
  return { kettle, speed: 2 ** ((note - kettles[kettle]) / 12) };
}
