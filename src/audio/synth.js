/**
 * 楽器と響き。音源ファイルを使わず、波形を計算して作る。
 *
 * ここは WebAudio に触らない。鳴らすたびに合成すると、合奏や残響はスマホには重いので、
 * 曲を先に1本の波形へまとめておき、遊んでいる間は再生だけで済ませる（sound.js）。
 */

export const RATE = 32000;
const TAU = Math.PI * 2;

const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 音名から周波数へ。"A4" = 440Hz、"G#4" のように半音も書ける */
export function pitch(name) {
  const [, letter, sharp, octave] = /^([A-G])(#?)(\d)$/.exec(name);
  return 440 * 2 ** ((SEMITONE[letter] + (sharp ? 1 : 0) - 9) / 12 + (octave - 4));
}

/** いつ作っても同じ曲になるように、乱数は自前の列を使う */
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

/** 楽器。(周波数, 音符の長さ, 強さ 0〜1) から、左右の波形を作る */
export const INSTRUMENTS = {
  /** 弦の刻み。弓が弦をこする音を頭に少し混ぜる */
  spiccato: (freq, _dur, vel) =>
    stereo((side) => {
      const buf = section(0.3, freq, [-8 * side, 1, 7 * side]);
      addNoise(buf, (t) => 0.22 * Math.exp(-t / 0.012));
      filter(buf, "low", (t) => 900 + (1500 + 2600 * vel) * Math.exp(-t / 0.07), 0.8);
      filter(buf, "high", fixed(140));
      return shape(buf, (t) => Math.min(1, t / 0.006) * Math.exp(-t / 0.075));
    }),

  /** 弦の歌。長く伸ばす */
  strings: (freq, dur, vel) =>
    stereo((side) => {
      const buf = section(dur + 0.32, freq, [-13 * side, -4, 5, 12 * side], { vibrato: 9 });
      filter(buf, "low", fixed(1500 + 2300 * vel), 0.7);
      filter(buf, "high", fixed(170));
      return shape(buf, envelope(dur, 0.09, 0.32, 0.1));
    }),

  /** ホルン。息が入るほど明るくなる、丸い金管 */
  horn: (freq, dur, vel) =>
    stereo((side) => {
      const buf = section(dur + 0.2, freq, [-5 * side, 4 * side], { vibrato: 5, scoop: 45 });
      const bright = envelope(dur, 0.07, 0.2, 0.45);
      filter(buf, "low", (t) => freq * 1.4 + freq * (2.2 + 3.4 * vel) * bright(t), 0.9);
      shape(buf, envelope(dur, 0.035, 0.2, 0.22));
      return drive(buf, 1.5);
    }),

  /** トランペット。主題の2回目で上に重なる */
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

  /** 笛。息の音を少し混ぜる */
  flute: (freq, dur) => {
    const buf = buffer(dur + 0.25);
    const amp = envelope(dur, 0.07, 0.25, 0.1);
    const sway = (t) => 1 + 0.0045 * Math.min(1, Math.max(0, t - 0.25) / 0.4) * Math.sin(TAU * 4.9 * t);
    for (const [n, gain] of [[1, 0.8], [2, 0.16], [3, 0.07]]) addSine(buf, (t) => freq * n * sway(t), (t) => gain * amp(t));
    const breath = buffer(dur + 0.25);
    addNoise(breath, (t) => 0.5 * amp(t) * (0.4 + Math.exp(-t / 0.05)));
    filter(breath, "band", fixed(freq * 2), 2.5);
    for (let i = 0; i < buf.length; i++) buf[i] += breath[i] * 0.16;
    return mono(buf);
  },

  // ---- 打楽器。周波数は皮の大きさ ----

  /** 大太鼓。床に響く低い胴鳴りと、皮を打つ音 */
  taiko: (freq, _dur, vel) => {
    const buf = buffer(0.95);
    addSine(buf, (t) => freq * (1 + 1.1 * Math.exp(-t / 0.022)), decay(0.24));
    addSine(buf, (t) => freq * 1.58 * (1 + 0.5 * Math.exp(-t / 0.02)), (t) => 0.4 * Math.exp(-t / 0.09));
    const skin = buffer(0.95);
    addNoise(skin, (t) => Math.exp(-t / 0.028));
    filter(skin, "low", fixed(freq * 14 + 1500 * vel), 0.8);
    // 小さいスピーカーでは胴鳴りが聞こえないので、皮の音をしっかり出す
    for (let i = 0; i < buf.length; i++) buf[i] += skin[i] * (0.7 + 0.8 * vel);
    return mono(drive(buf, 1.8));
  },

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

  /** 細かく振る鳴り物 */
  shaker: (freq) =>
    stereo(() => {
      const buf = buffer(0.09);
      addNoise(buf, (t) => Math.min(1, t / 0.008) * Math.exp(-t / 0.02));
      return filter(buf, "high", fixed(freq), 0.8);
    }),

  /** シンバル。長く鳴らすほど、だんだん高い所から消える */
  cymbal: (freq) =>
    stereo(() => {
      const buf = buffer(2.6);
      addNoise(buf, (t) => 0.8 * Math.exp(-t / 0.62) + 0.5 * Math.exp(-t / 0.04));
      filter(buf, "high", fixed(freq), 0.6);
      return filter(buf, "low", (t) => 5000 + 9000 * Math.exp(-t / 0.7));
    }),

  /** シンバルを細かく打って、次の頭へ盛り上げる。dur の終わりで最も大きくなる */
  swell: (freq, dur) =>
    stereo(() => {
      const buf = buffer(dur + 0.3);
      addNoise(buf, (t) => (t < dur ? 0.8 * (t / dur) ** 2.6 : 0.8 * Math.exp(-(t - dur) / 0.07)));
      filter(buf, "high", fixed(freq), 0.6);
      return filter(buf, "low", (t) => 4500 + 7000 * Math.min(1, t / dur));
    }),
};

// ---------------------------------------------------------------- 混ぜる

/** 残響の長さ。曲の終わりにこのぶんを足して、頭へ折り返す */
const TAIL = 2.6;

export class Mixer {
  /**
   * @param {number} seconds 曲の長さ
   * @param {boolean} loop 終わりからはみ出した余韻を頭へ折り返し、つなぎ目なく繰り返せるようにする
   */
  constructor(seconds, loop) {
    this.loop = loop;
    this.length = loop ? Math.round(seconds * RATE) : samples(seconds + TAIL);
    const make = () => new Float32Array(this.length);
    this.l = make();
    this.r = make();
    /** 残響へ送るぶん */
    this.wetL = make();
    this.wetR = make();
  }

  /**
   * @param {{l:Float32Array, r:Float32Array}} sound
   * @param {number} time 秒
   * @param {{gain:number, pan:number, room:number}} at pan は -1（左）〜1（右）、room は残響の量
   */
  add({ l, r }, time, { gain, pan, room }) {
    const [gl, gr] = [gain * Math.min(1, 1 - pan), gain * Math.min(1, 1 + pan)];
    const n = this.length;
    let at = Math.round(time * RATE);
    if (this.loop) at = ((at % n) + n) % n;
    for (let i = 0; i < l.length; i++, at++) {
      if (at >= n) {
        if (!this.loop) return;
        at -= n;
      }
      if (at < 0) continue;
      const [a, b] = [l[i] * gl, r[i] * gr];
      this.l[at] += a;
      this.r[at] += b;
      this.wetL[at] += a * room;
      this.wetR[at] += b * room;
    }
  }

  /**
   * 残響を足して、音量をそろえる。
   * @param {number} level 仕上がりの音量（平均の大きさ）
   * @param {number} [gain] 省くと level に合わせる。前奏を本編と同じ音量にするときに渡す
   */
  *finish(level, gain) {
    yield* this._room(this.wetL, this.l, 0);
    yield* this._room(this.wetR, this.r, 23);
    this.wetL = this.wetR = null;
    let sum = 0;
    for (let i = 0; i < this.length; i++) sum += this.l[i] ** 2 + this.r[i] ** 2;
    yield;
    const g = gain ?? level / Math.sqrt(sum / this.length / 2);
    for (const buf of [this.l, this.r]) {
      // 大きいところだけを丸めて、割れないようにする
      for (let i = 0; i < buf.length; i++) buf[i] = Math.tanh(buf[i] * g);
      yield;
    }
    return { l: this.l, r: this.r, gain: g };
  }

  /** 石造りの広い場所の響き。長さの違うこだまを重ねて、壁の反射をまねる */
  *_room(input, out, offset) {
    const line = (n) => ({ buf: new Float32Array(Math.round((n + offset) * 0.95)), at: 0, damp: 0 });
    const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map(line);
    const blurs = [556, 441, 341, 225].map(line);
    const wait = samples(0.024);
    const total = this.loop ? this.length + samples(TAIL) : this.length;
    let low = 0;
    for (let i = 0; i < total; i++) {
      const from = i - wait;
      const x = from >= 0 && from < this.length ? input[from] : 0;
      // 低い音まで響かせると濁るので、残響からは抜く
      low += (x - low) * 0.045;
      const dry = (x - low) * 0.03;
      let y = 0;
      for (const c of combs) {
        const v = c.buf[c.at];
        y += v;
        c.damp += (v - c.damp) * 0.62;
        c.buf[c.at] = dry + c.damp * 0.865;
        if (++c.at === c.buf.length) c.at = 0;
      }
      for (const b of blurs) {
        const v = b.buf[b.at];
        const o = v - y;
        b.buf[b.at] = y + v * 0.5;
        y = o;
        if (++b.at === b.buf.length) b.at = 0;
      }
      out[i < this.length ? i : i - this.length] += y;
      if (i % 12000 === 0) yield;
    }
  }
}
