/**
 * オーケストラの楽器。
 *
 * 弦や管の音色は、胴や管がどの高さの音をよく響かせるかで決まる。倍音ごとの強さをそこから求めて
 * 1周期ぶんの波形を作り、奏者の人数ぶん、音程・ビブラート・弾き始めを少しずつずらして重ねる。
 * 強く弾くほど高い倍音が増えるので、弱い音と強い音の波形を用意し、強さに合わせて混ぜる。
 */

import { INSTRUMENTS, RATE, addNoise, addSine, buffer, close, filter, rand } from "./synth.js";

const TAU = Math.PI * 2;
const spread = () => rand() * 2 - 1;

// ---------------------------------------------------------------- 音色

/** 1周期の細かさ。2 の累乗にしておく */
const SIZE = 2048;
const SINE = Float32Array.from({ length: SIZE }, (_, i) => Math.sin((TAU * i) / SIZE));

/**
 * 音色の決め手。
 * @typedef {object} Tone
 * @property {[number, number, number][]} body よく響く高さ。[Hz, 強さ, 幅（オクターブ）]
 * @property {number} base それ以外の高さの響き
 * @property {[number, number]} tilt 倍音が上へ行くほど弱まる度合い。[弱い音, 強い音]
 * @property {[number, number]} cut これより上の倍音は出ない。[弱い音, 強い音]
 * @property {number} [even] 偶数倍音の強さ（クラリネットは偶数がほとんど出ない）
 */

/** @type {Record<string, Tone>} */
const TONES = {
  violin: { body: [[285, 0.5, 0.35], [480, 0.8, 0.45], [1100, 0.5, 0.5], [2600, 0.9, 0.6]], base: 0.35, tilt: [1.35, 1], cut: [3000, 6200] },
  viola: { body: [[225, 0.6, 0.35], [400, 0.8, 0.45], [850, 0.6, 0.5], [2000, 0.6, 0.6]], base: 0.35, tilt: [1.35, 1.02], cut: [2400, 5000] },
  cello: { body: [[120, 0.4, 0.4], [230, 0.8, 0.45], [450, 0.8, 0.5], [1500, 0.7, 0.7]], base: 0.35, tilt: [1.3, 1], cut: [1900, 4200] },
  bass: { body: [[75, 0.4, 0.5], [160, 0.8, 0.5], [420, 0.7, 0.6], [1000, 0.5, 0.6]], base: 0.35, tilt: [1.25, 0.95], cut: [1100, 2600] },
  flute: { body: [[800, 0.6, 1.2]], base: 0.5, tilt: [2.3, 1.7], cut: [3500, 6000] },
  oboe: { body: [[1050, 1.5, 0.45], [2900, 1, 0.4]], base: 0.22, tilt: [0.85, 0.6], cut: [3400, 5600] },
  clarinet: { body: [[500, 0.5, 0.8], [1600, 0.6, 0.6]], base: 0.45, tilt: [1.5, 1.05], cut: [2200, 4400], even: 0.12 },
  bassoon: { body: [[480, 1.5, 0.4], [1200, 0.6, 0.45]], base: 0.25, tilt: [0.95, 0.7], cut: [1500, 3000] },
  horn: { body: [[360, 1, 0.8], [750, 0.6, 0.5]], base: 0.2, tilt: [1.5, 0.75], cut: [800, 2900] },
  trumpet: { body: [[1250, 1.2, 0.7], [2400, 0.5, 0.5]], base: 0.4, tilt: [1.15, 0.45], cut: [1900, 6000] },
  trombone: { body: [[560, 1.1, 0.7], [1500, 0.5, 0.6]], base: 0.35, tilt: [1.2, 0.6], cut: [1100, 4000] },
  tuba: { body: [[230, 1, 0.8], [500, 0.4, 0.5]], base: 0.3, tilt: [1.4, 0.95], cut: [600, 1500] },
  voice: { body: [[720, 1.5, 0.35], [1150, 0.9, 0.28], [2700, 0.45, 0.25]], base: 0.1, tilt: [0.9, 0.75], cut: [3000, 4500] },
};

const waves = new Map();
/** その音色・高さ・強さの、1周期ぶんの波形。どの高さでも同じ大きさにそろえる */
function wave(name, freq, loud) {
  const id = `${name} ${freq} ${loud}`;
  let out = waves.get(id);
  if (out) return out;
  const { body, base, tilt, cut, even = 1 } = TONES[name];
  out = new Float32Array(SIZE + 1);
  const top = Math.max(1, Math.min(70, Math.floor((RATE * 0.45) / freq)));
  for (let n = 1; n <= top; n++) {
    const hz = freq * n;
    let amp = base;
    for (const [at, gain, width] of body) amp += gain * Math.exp(-((Math.log2(hz / at) / width) ** 2));
    amp *= (n % 2 ? 1 : even) / (n ** tilt[loud] * (1 + (hz / cut[loud]) ** 3));
    // 倍音の山がそろうと耳ざわりに尖るので、始まる位置を散らす
    const from = Math.floor(((n * n * 0.381966) % 1) * SIZE);
    for (let i = 0; i < SIZE; i++) out[i] += SINE[(from + n * i) & (SIZE - 1)] * amp;
  }
  let sum = 0;
  for (let i = 0; i < SIZE; i++) sum += out[i] ** 2;
  const level = 0.3 / Math.sqrt(sum / SIZE);
  for (let i = 0; i < SIZE; i++) out[i] *= level;
  out[SIZE] = out[0];
  waves.set(id, out);
  return out;
}

const beds = new Map();
/** 弓が弦をこする音や、息の音。2秒ぶんを作り置きして、毎回ちがう場所から使う */
function bed(hz) {
  let out = beds.get(hz);
  if (!out) beds.set(hz, (out = filter(noise(2), "band", () => hz, 0.8)));
  return out;
}
function noise(sec) {
  const out = buffer(sec);
  addNoise(out, () => 1);
  return out;
}

// ---------------------------------------------------------------- 奏者

const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** 強さと明るさを変える細かさ（サンプル数） */
const BLOCK = 32;

/**
 * 同じ楽器の奏者が、1つの音をいっしょに鳴らす。
 * @param {string} name 音色
 * @param {object} how
 * @param {number} how.players 人数
 * @param {number} how.width 並ぶ幅。左右に広がって座っている
 * @param {number} how.cents 奏者ごとの音程のずれ
 * @param {number} how.late 弾き始めのずれ（秒）
 * @param {number} [how.vibrato] ビブラートの深さ（セント）
 * @param {number} [how.scoop] 下からすくい上げる深さ（セント）
 * @param {number} how.tail 音符が終わってからの余韻（秒）
 * @param {(t:number, dur:number)=>number} how.amp 音量の動き
 * @param {(t:number)=>number} how.bright 明るさの動き（強さに掛ける）
 * @param {[number, number, number]} [how.breath] 弓や息の音。[高さ, 弾き始めの強さ, 続く強さ]
 */
function play(name, freq, dur, vel, how) {
  const { players, width, cents, late, vibrato = 0, scoop = 0, tail, amp, bright, breath } = how;
  const [soft, loud] = [wave(name, freq, 0), wave(name, freq, 1)];
  const length = Math.ceil((dur + tail + late) * RATE);
  const l = new Float32Array(length);
  const r = new Float32Array(length);
  const each = 1 / Math.sqrt(players);

  for (let k = 0; k < players; k++) {
    const seat = players > 1 ? ((k / (players - 1)) * 2 - 1) * width : 0;
    const [gl, gr] = [each * Math.sqrt(1 - seat), each * Math.sqrt(1 + seat)];
    const start = k ? Math.floor(rand() * late * RATE) : 0;
    const tune = players > 1 ? ((spread() + spread()) * cents) / 1.4 : 0;
    const speed = 5.2 + rand() * 1.1;
    const depth = vibrato * (0.7 + rand() * 0.6);
    const [swing, drift] = [rand() * TAU, rand() * TAU];
    let p = rand() * SIZE;
    let a = 0;
    for (let from = start; from < length; from += BLOCK) {
      const t = (from - start) / RATE;
      const to = Math.min(length, from + BLOCK);
      const slope = (amp(t + BLOCK / RATE, dur) - a) / BLOCK;
      const mix = Math.min(1, vel * bright(t));
      const bend =
        tune -
        scoop * Math.exp(-t / 0.03) +
        depth * ease((t - 0.12) / 0.35) * Math.sin(TAU * speed * t + swing) +
        cents * 0.35 * Math.sin(TAU * 0.9 * t + drift);
      const step = (freq * 2 ** (bend / 1200) * SIZE) / RATE;
      for (let i = from; i < to; i++) {
        const at = p | 0;
        const f = p - at;
        const s = soft[at] + (soft[at + 1] - soft[at]) * f;
        const v = (s + (loud[at] + (loud[at + 1] - loud[at]) * f - s) * mix) * a;
        l[i] += v * gl;
        r[i] += v * gr;
        a += slope;
        p += step;
        if (p >= SIZE) p -= SIZE;
      }
    }
  }

  if (breath) {
    const [hz, bite, hiss] = breath;
    const grain = bed(hz);
    let [i, j] = [Math.floor(rand() * grain.length), Math.floor(rand() * grain.length)];
    for (let from = 0; from < length; from += BLOCK) {
      const t = from / RATE;
      const level = amp(t, dur) * hiss + bite * vel * Math.min(1, t / 0.004) * Math.exp(-t / 0.018);
      for (let n = from; n < Math.min(length, from + BLOCK); n++) {
        l[n] += grain[i] * level;
        r[n] += grain[j] * level;
        if (++i === grain.length) i = 0;
        if (++j === grain.length) j = 0;
      }
    }
  }
  return { l: close(l), r: close(r) };
}

// ---------------------------------------------------------------- 弾き方

/** 音符の長さだけ保って、終わりは静かに消える */
const sustain = (attack, release, sag = 0.12) => ({
  tail: release,
  amp: (t, dur) => ease(t / attack) * (1 - sag * (1 - Math.exp(-t / 0.35))) * (t < dur ? 1 : Math.max(0, 1 - (t - dur) / release) ** 2),
});
/** 弾いたあとは勝手に消える */
const strike = (attack, decay) => ({ tail: decay * 5, amp: (t) => Math.min(1, t / attack) * Math.exp(-t / decay) });

/** 弦の合奏。なめらか・刻み・指ではじく、の3通りの弾き方を作る */
function bowed(tone, name, players, width, hz) {
  const group = { players, width, breath: [hz, 0.12, 0.02] };
  return {
    // 人数が多いほど、弾き始めも音程もばらけて、柔らかくひとかたまりに聞こえる
    [name]: (freq, dur, vel) =>
      play(tone, freq, dur, vel, { ...group, cents: 9, late: 0.03, vibrato: 11, ...sustain(0.085, 0.24), bright: (t) => 0.75 + 0.25 * ease(t / 0.25) }),
    [`${name}Short`]: (freq, _dur, vel) =>
      play(tone, freq, 0, vel, { ...group, players: players - 1, cents: 9, late: 0.012, ...strike(0.01, 0.085), bright: (t) => 0.55 + 0.6 * Math.exp(-t / 0.05), breath: [hz, 0.3, 0.02] }),
    [`${name}Marc`]: (freq, dur, vel) =>
      play(tone, freq, dur * 0.7, vel, { ...group, players: players - 1, cents: 8, late: 0.012, ...sustain(0.016, 0.14, 0.45), bright: (t) => 0.7 + 0.5 * Math.exp(-t / 0.08), breath: [hz, 0.3, 0.02] }),
    [`${name}Pizz`]: (freq, _dur, vel) =>
      play(tone, freq, 0, vel, { ...group, players: players - 1, cents: 6, late: 0.01, ...strike(0.003, 0.11 + 14 / freq), bright: (t) => 0.9 * Math.exp(-t / 0.045), breath: [900, 0.25, 0] }),
  };
}

/** 金管。吹き始めは明るく鋭く、すぐに落ち着く */
const brass = (tone, players, width, attack) => (freq, dur, vel) =>
  play(tone, freq, dur, vel, {
    players,
    width,
    cents: 5,
    late: 0.012,
    vibrato: 4,
    scoop: 22,
    ...sustain(attack, 0.16, 0.2),
    bright: (t) => (0.72 + 0.45 * Math.exp(-t / 0.14)) * ease((t + 0.02) / (attack + 0.02)),
    breath: [1400, 0.05, 0.004],
  });

/** 木管。1人か2人で、歌うように吹く */
const wind = (tone, players, vibrato, breath) => (freq, dur, vel) =>
  play(tone, freq, dur, vel, { players, width: 0.15, cents: 4, late: 0.008, vibrato, scoop: 8, ...sustain(0.032, 0.12, 0.08), bright: () => 0.85, breath });

const pair = (make) => ({ l: close(make()), r: close(make()) });

// ---------------------------------------------------------------- 編成

/** 楽器。(周波数, 音符の長さ, 強さ 0〜1) から、左右の波形を作る */
export const ORCHESTRA = {
  ...bowed("violin", "violins", 7, 0.35, 3800),
  ...bowed("viola", "violas", 5, 0.3, 3000),
  ...bowed("cello", "cellos", 5, 0.3, 2200),
  ...bowed("bass", "basses", 3, 0.2, 1200),

  flute: wind("flute", 1, 9, [2600, 0.05, 0.045]),
  oboe: wind("oboe", 1, 7, [3000, 0.02, 0.004]),
  clarinet: wind("clarinet", 1, 2, [2000, 0.02, 0.008]),
  bassoon: wind("bassoon", 1, 4, [1200, 0.03, 0.006]),

  horns: brass("horn", 4, 0.3, 0.05),
  horn: brass("horn", 1, 0, 0.055),
  trumpets: brass("trumpet", 3, 0.25, 0.026),
  trombone: brass("trombone", 2, 0.2, 0.034),
  tuba: brass("tuba", 1, 0, 0.04),

  /** 合唱の「アー」 */
  choir: (freq, dur, vel) =>
    play("voice", freq, dur, vel, { players: 7, width: 0.6, cents: 13, late: 0.06, vibrato: 16, ...sustain(0.2, 0.42, 0), bright: () => 0.9, breath: [2600, 0, 0.012] }),

  harp: INSTRUMENTS.harp,

  /** グロッケン。金属の板を打つ、澄んだ音 */
  glock: (freq, _dur, vel) => {
    const buf = buffer(1.5);
    for (const [ratio, gain, sec] of [[1, 0.6, 0.45], [2.76, 0.24 * vel, 0.16], [5.4, 0.1 * vel, 0.06]])
      if (freq * ratio < RATE * 0.45) addSine(buf, () => freq * ratio, (t) => gain * Math.min(1, t / 0.002) * Math.exp(-t / sec));
    return { l: close(buf), r: buf };
  },

  // ---- 打楽器 ----

  timpani: INSTRUMENTS.timpani,

  /** 大太鼓。遠くで床が揺れるように、丸く長く響く */
  bassDrum: (freq, _dur, vel) => {
    const buf = buffer(1.3);
    addSine(buf, (t) => freq * (1 + 0.5 * Math.exp(-t / 0.03)), (t) => 0.9 * Math.exp(-t / 0.34));
    addSine(buf, (t) => freq * 1.72 * (1 + 0.3 * Math.exp(-t / 0.03)), (t) => 0.4 * Math.exp(-t / 0.16));
    const skin = noise(1.3);
    filter(skin, "low", () => 420 + 900 * vel, 0.7);
    for (let i = 0; i < buf.length; i++) buf[i] += skin[i] * 0.8 * Math.exp(-i / RATE / 0.045);
    return { l: close(buf), r: buf };
  },

  snare: INSTRUMENTS.snare,

  /** 合わせシンバル。ざらついた音の中に、金属の響きがいくつも混じる */
  cymbals: (freq, _dur, vel) =>
    pair(() => {
      const buf = buffer(2.8);
      addNoise(buf, (t) => 0.7 * Math.exp(-t / 0.7) + 0.5 * Math.exp(-t / 0.05));
      filter(buf, "high", () => freq, 0.6);
      for (let n = 0; n < 9; n++) {
        const hz = freq * (0.55 + rand() * 2.4);
        const sec = 0.35 + rand() * 0.6;
        addSine(buf, () => hz, (t) => 0.05 * Math.exp(-t / sec));
      }
      return filter(buf, "low", (t) => 4500 + (4000 + 6000 * vel) * Math.exp(-t / 0.8));
    }),

  swell: INSTRUMENTS.swell,

  triangle: (freq) => {
    const buf = buffer(1.1);
    for (const [ratio, gain, sec] of [[1, 0.3, 0.4], [1.51, 0.22, 0.3], [2.13, 0.2, 0.22], [2.87, 0.14, 0.14]])
      if (freq * ratio < RATE * 0.45) addSine(buf, () => freq * ratio, (t) => gain * Math.exp(-t / sec));
    return { l: close(buf), r: buf };
  },

  tambourine: (freq, _dur, vel) =>
    pair(() => {
      const buf = buffer(0.22);
      addNoise(buf, (t) => Math.min(1, t / 0.003) * (Math.exp(-t / 0.018) + 0.3 * vel * Math.exp(-t / 0.06)));
      return filter(buf, "high", () => freq, 0.9);
    }),
};

/** 1曲を書き終えたら、作り置きの波形を手放す */
export function tidy() {
  waves.clear();
  beds.clear();
}
