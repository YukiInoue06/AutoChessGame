/**
 * 音作りの道具と楽器。音源ファイルを使わず、波形を計算して作る（攻撃の音に使う）。
 *
 * ここは WebAudio に触らない。鳴らすたびに合成するのはスマホには重いので、
 * 先に波形にしておき、遊んでいる間は再生だけで済ませる（sound.js）。
 */

export const RATE = 32000;
const TAU = Math.PI * 2;

const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 音名から周波数へ。"A4" = 440Hz、"G#4" のように半音も書ける */
export function pitch(name) {
  const [, letter, sharp, octave] = /^([A-G])(#?)(\d)$/.exec(name);
  return 440 * 2 ** ((SEMITONE[letter] + (sharp ? 1 : 0) - 9) / 12 + (octave - 4));
}

/** いつ作っても同じ音になるように、乱数は自前の列を使う */
let seed = 20261;
export const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const spread = () => rand() * 2 - 1;

const samples = (sec) => Math.ceil(sec * RATE);
export const buffer = (sec) => new Float32Array(samples(sec));

// ---------------------------------------------------------------- 波形と加工

/** のこぎり波を足す。角を丸めて（polyBLEP）、高い音でも濁らないようにする */
function addSaw(out, freq, { gain = 1, cents = 0, vibrato = 0, scoop = 0 } = {}) {
  let p = rand();
  let dt = 0;
  const wobble = rand() * TAU;
  const speed = 5.1 + rand() * 0.7;
  for (let i = 0; i < out.length; i++) {
    if (i % 32 === 0) {
      const t = i / RATE;
      const depth = vibrato * Math.min(1, Math.max(0, (t - 0.18) / 0.35));
      const bend = cents - scoop * Math.exp(-t / 0.028) + depth * Math.sin(TAU * speed * t + wobble);
      dt = (freq * 2 ** (bend / 1200)) / RATE;
    }
    p += dt;
    if (p >= 1) p -= 1;
    let v = 2 * p - 1;
    if (p < dt) {
      const x = p / dt;
      v -= x + x - x * x - 1;
    } else if (p > 1 - dt) {
      const x = (p - 1) / dt;
      v -= x * x + x + x + 1;
    }
    out[i] += v * gain;
  }
}

export function addSine(out, freqAt, ampAt) {
  let p = 0;
  let step = 0;
  let amp = ampAt(0);
  let slope = 0;
  for (let i = 0; i < out.length; i++) {
    if (i % 16 === 0) {
      const t = i / RATE;
      step = (TAU * freqAt(t)) / RATE;
      slope = (ampAt(t + 16 / RATE) - amp) / 16;
    }
    p += step;
    amp += slope;
    out[i] += Math.sin(p) * amp;
  }
}

export function addNoise(out, ampAt) {
  let amp = 0;
  for (let i = 0; i < out.length; i++) {
    if (i % 16 === 0) amp = ampAt(i / RATE);
    out[i] += spread() * amp;
  }
}

/**
 * 絞りの動くフィルター。
 * @param {"low"|"band"|"high"} kind
 * @param {(t:number)=>number} cutoffAt
 */
export function filter(buf, kind, cutoffAt, q = 0.7) {
  let a = 0;
  let b = 0;
  let g = 0;
  let h = 0;
  const k = 1 / q;
  for (let i = 0; i < buf.length; i++) {
    if (i % 32 === 0) {
      g = Math.tan(Math.PI * Math.min(0.46, Math.max(20, cutoffAt(i / RATE)) / RATE));
      h = 1 / (1 + g * (g + k));
    }
    const v3 = buf[i] - b;
    const v1 = h * (a + g * v3);
    const v2 = b + g * v1;
    a = 2 * v1 - a;
    b = 2 * v2 - b;
    buf[i] = kind === "low" ? v2 : kind === "band" ? v1 * k : buf[i] - k * v1 - v2;
  }
  return buf;
}
const fixed = (hz) => () => hz;

function shape(buf, ampAt) {
  let amp = ampAt(0);
  let slope = 0;
  for (let i = 0; i < buf.length; i++) {
    if (i % 16 === 0) slope = (ampAt((i + 16) / RATE) - amp) / 16;
    amp += slope;
    buf[i] *= amp;
  }
  return buf;
}

/** 立ち上がり・持続・余韻。dur は音符の長さで、余韻はその後ろに付く */
const envelope = (dur, attack, release, sag = 0.25) => (t) => {
  const on = Math.min(1, t / attack) * (1 - sag * Math.min(1, Math.max(0, t - attack) / 0.5));
  return t < dur ? on : on * Math.max(0, 1 - (t - dur) / release) ** 2;
};
const decay = (sec) => (t) => Math.exp(-t / sec);

export function drive(buf, amount) {
  const norm = 1 / Math.tanh(amount);
  for (let i = 0; i < buf.length; i++) buf[i] = Math.tanh(buf[i] * amount) * norm;
  return buf;
}

/** 余韻を途中で切ると「プツッ」と鳴るので、最後の一瞬で必ず 0 まで下げる */
export function close(buf) {
  const n = Math.min(buf.length, 600);
  for (let i = 0; i < n; i++) buf[buf.length - 1 - i] *= i / n;
  return buf;
}
const stereo = (make) => ({ l: close(make(-1)), r: close(make(1)) });
const mono = (buf) => ({ l: close(buf), r: buf });

// ---------------------------------------------------------------- 楽器

/** 合奏の人数ぶん、わずかに音程をずらして重ねる。左右で別の人が弾くので、横に広がる */
function section(len, freq, cents, opts = {}) {
  const buf = buffer(len);
  for (const c of cents) addSaw(buf, freq, { ...opts, cents: c + spread() * 2, gain: 1 / cents.length });
  return buf;
}

/** 1人で鳴らす楽器。(周波数, 音符の長さ, 強さ 0〜1) から、左右の波形を作る。攻撃の音にも使う */
export const INSTRUMENTS = {
  /** ホルン。息が入るほど明るくなる、丸い金管 */
  horn: (freq, dur, vel) =>
    stereo((side) => {
      const buf = section(dur + 0.2, freq, [-5 * side, 4 * side], { vibrato: 5, scoop: 45 });
      const bright = envelope(dur, 0.07, 0.2, 0.45);
      filter(buf, "low", (t) => freq * 1.4 + freq * (2.2 + 3.4 * vel) * bright(t), 0.9);
      shape(buf, envelope(dur, 0.035, 0.2, 0.22));
      return drive(buf, 1.5);
    }),

  /** トランペット */
  trumpet: (freq, dur, vel) =>
    stereo((side) => {
      const buf = section(dur + 0.16, freq, [-4 * side, 5 * side], { vibrato: 7, scoop: 35 });
      const bright = envelope(dur, 0.04, 0.16, 0.4);
      filter(buf, "low", (t) => freq * 1.6 + freq * (3 + 4.5 * vel) * bright(t), 1);
      filter(buf, "high", fixed(260));
      shape(buf, envelope(dur, 0.022, 0.16, 0.25));
      return drive(buf, 1.7);
    }),

  /** トロンボーンとコントラバス。低い所を太く支える */
  low: (freq, dur, vel) =>
    mono(
      (() => {
        const buf = section(dur + 0.16, freq, [-5, 5], { scoop: 30 });
        const bright = envelope(dur, 0.03, 0.16, 0.55);
        filter(buf, "low", (t) => 180 + (380 + 900 * vel) * bright(t), 0.9);
        addSine(buf, fixed(freq), (t) => 0.5 * envelope(dur, 0.02, 0.16)(t));
        shape(buf, envelope(dur, 0.016, 0.16, 0.35));
        return drive(buf, 1.6);
      })(),
    ),

  /** 合唱の「アー」。口の形にあたる3つの山だけを通す */
  choir: (freq, dur) =>
    stereo((side) => {
      const raw = section(dur + 0.5, freq, [-11 * side, 2, 10 * side], { vibrato: 14 });
      const out = buffer(dur + 0.5);
      for (const [hz, gain, q] of [[720, 1, 3.5], [1120, 0.6, 5], [2500, 0.22, 6]]) {
        const part = filter(raw.slice(), "band", fixed(hz), q);
        for (let i = 0; i < out.length; i++) out[i] += part[i] * gain;
      }
      return shape(out, envelope(dur, 0.22, 0.5, 0));
    }),

  /** ハープ。弦をはじいた振動が、だんだん丸くなって消える */
  harp: (freq, _dur, vel) => {
    const buf = buffer(1.9);
    const period = RATE / freq;
    const size = Math.floor(period);
    const line = new Float32Array(size + 1);
    let last = 0;
    for (let i = 0; i <= size; i++) line[i] = last += (spread() - last) * (0.35 + 0.4 * vel);
    const loss = 0.5 ** (1 / (freq * (0.9 - Math.min(0.5, freq / 2400))));
    const frac = period - size;
    for (let i = 0, at = 0; i < buf.length; i++) {
      const next = (at + 1) % (size + 1);
      const v = line[at] * frac + line[next] * (1 - frac);
      last += (v - last) * 0.82;
      buf[i] = v;
      line[at] = last * loss;
      at = next;
    }
    filter(buf, "high", fixed(90));
    return mono(shape(buf, (t) => Math.min(1, (1.9 - t) / 0.3)));
  },

  // ---- 打楽器。周波数は皮の大きさ ----

  /** ティンパニ。音程のある太鼓 */
  timpani: (freq, _dur, vel) => {
    const buf = buffer(1.6);
    for (const [ratio, gain, sec] of [[1, 1, 0.55], [1.5, 0.55, 0.36], [1.99, 0.32, 0.26], [2.44, 0.18, 0.16]])
      addSine(buf, (t) => freq * ratio * (1 + 0.03 * Math.exp(-t / 0.03)), (t) => gain * Math.exp(-t / sec));
    addNoise(buf, (t) => 0.3 * vel * Math.exp(-t / 0.008));
    return mono(filter(buf, "low", fixed(900 + 900 * vel)));
  },

  /** 小太鼓。響き線のざらつきを左右で変える */
  snare: (freq, _dur, vel) =>
    stereo(() => {
      const buf = buffer(0.3);
      addNoise(buf, (t) => 0.75 * Math.exp(-t / (0.045 + 0.03 * vel)));
      filter(buf, "band", fixed(2300), 0.45);
      addSine(buf, (t) => freq * (1 + 0.4 * Math.exp(-t / 0.01)), (t) => 0.55 * Math.exp(-t / 0.045));
      return buf;
    }),
};
