/** ホール。録音を読み込み、座る位置に置いて響かせ、音量をそろえて書き出すまでの道具。 */

import { readFileSync, writeFileSync } from "node:fs";

export const RATE = 44100;

// ---------------------------------------------------------------- WAV

/** WAV（16/24ビット）を読む。1チャンネルなら左右に同じものを返す */
export function readWav(path) {
  const b = readFileSync(path);
  let form, data;
  for (let i = 12; i + 8 <= b.length; ) {
    const id = b.toString("latin1", i, i + 4);
    const size = b.readUInt32LE(i + 4);
    if (id === "fmt ") form = { channels: b.readUInt16LE(i + 10), rate: b.readUInt32LE(i + 12), bytes: b.readUInt16LE(i + 22) / 8 };
    if (id === "data") data = b.subarray(i + 8, i + 8 + size);
    i += 8 + size + (size & 1);
  }
  const { channels, rate, bytes } = form;
  if (rate !== RATE || (bytes !== 2 && bytes !== 3)) throw new Error(`読めない形式の WAV です: ${path}`);
  const frames = Math.floor(data.length / channels / bytes);
  const full = 2 ** (bytes * 8 - 1);
  const [l, r] = [0, channels - 1].map((channel) => {
    const out = new Float32Array(frames);
    for (let i = 0; i < frames; i++) out[i] = data.readIntLE((i * channels + channel) * bytes, bytes) / full;
    return out;
  });
  return { l, r };
}

/** 左右の波形を16ビットの WAV にする */
export function writeWav(path, l, r) {
  const b = Buffer.alloc(44 + l.length * 4);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + l.length * 4, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(l.length * 4, 40);
  for (let i = 0; i < l.length; i++) {
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, l[i])) * 32767), 44 + i * 4);
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, r[i])) * 32767), 46 + i * 4);
  }
  writeFileSync(path, b);
}

// ---------------------------------------------------------------- FFT

/** その場で書き換える FFT。長さは2のべき乗 */
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = -Math.sin((2 * Math.PI * i) / n);
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const hop = n / size;
    for (let from = 0; from < n; from += size) {
      for (let k = 0; k < half; k++) {
        const a = from + k;
        const b = a + half;
        const wr = cos[k * hop];
        const wi = sin[k * hop];
        const xr = re[b] * wr - im[b] * wi;
        const xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
      }
    }
  }
}

/** 左右それぞれに、左右それぞれの響きを畳み込む */
function convolve(l, r, roomL, roomR) {
  let n = 1;
  while (n < l.length + roomL.length) n *= 2;
  // 実数の波形2本を、複素数1本に詰めて一度に変換する
  const pack = (a, b) => {
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    re.set(a);
    im.set(b);
    fft(re, im);
    return [re, im];
  };
  const [xr, xi] = pack(l, r);
  const [hr, hi] = pack(roomL, roomR);
  const yr = new Float64Array(n);
  const yi = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const m = (n - k) % n;
    // 詰めた2本をほどく
    const lr = (xr[k] + xr[m]) / 2, li = (xi[k] - xi[m]) / 2, rr = (xi[k] + xi[m]) / 2, ri = (xr[m] - xr[k]) / 2;
    const pr = (hr[k] + hr[m]) / 2, pi = (hi[k] - hi[m]) / 2, qr = (hi[k] + hi[m]) / 2, qi = (hr[m] - hr[k]) / 2;
    const ar = lr * pr - li * pi, ai = lr * pi + li * pr, br = rr * qr - ri * qi, bi = rr * qi + ri * qr;
    // 逆変換を順変換で済ませるため、共役にしておく
    yr[k] = ar - bi;
    yi[k] = -(ai + br);
  }
  fft(yr, yi);
  for (let k = 0; k < n; k++) {
    yr[k] /= n;
    yi[k] /= -n;
  }
  return [yr, yi];
}

// ---------------------------------------------------------------- 響き

/** いつ作っても同じになる乱数 */
export function dice(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 高さごとの、響きが消えるまでの秒数。低い音ほど長く残り、高い音は空気と客席に吸われる */
const DECAY = [
  { below: 180, seconds: 2.1 },
  { below: 700, seconds: 2.1 },
  { below: 2500, seconds: 1.8 },
  { below: 6500, seconds: 1.2 },
  { below: Infinity, seconds: 0.7 },
];

/** ホールの響き。壁からの早い反射と、そのあとに広がって消えていく残響 */
function room(seed) {
  const random = dice(seed);
  const out = new Float32Array(Math.round(RATE * 2.6));
  for (const [i, { below, seconds }] of DECAY.entries()) {
    const above = DECAY[i - 1]?.below;
    const low = { a: 0, b: 0, k: below < RATE / 2 ? 1 - Math.exp((-2 * Math.PI * below) / RATE) : 1 };
    const cut = { a: 0, b: 0, k: above ? 1 - Math.exp((-2 * Math.PI * above) / RATE) : 0 };
    const fall = Math.log(1000) / (seconds * RATE);
    for (let n = 0; n < out.length; n++) {
      let x = random() * 2 - 1;
      low.a += (x - low.a) * low.k;
      low.b += (low.a - low.b) * low.k;
      x = low.b;
      cut.a += (x - cut.a) * cut.k;
      x -= cut.a;
      cut.b += (x - cut.b) * cut.k;
      x -= cut.b;
      // 残響は 50ms ほどかけて満ちていく
      out[n] += x * Math.exp(-n * fall) * Math.min(1, n / (RATE * 0.05)) * 0.02;
    }
  }
  for (let k = 0; k < 14; k++) {
    const at = Math.round(RATE * (0.007 + 0.075 * ((k + random()) / 14)));
    out[at] += (random() < 0.5 ? -1 : 1) * 0.32 * Math.exp((-at / RATE) * 22);
  }
  return out;
}

// ---------------------------------------------------------------- 録音台

/** 音を重ねていく、左右2本の長い波形。響かせる分は別に溜めて、最後にまとめて響かせる */
export class Hall {
  constructor(seconds) {
    this.length = Math.ceil(seconds * RATE);
    [this.l, this.r, this.wetL, this.wetR] = Array.from({ length: 4 }, () => new Float32Array(this.length));
  }

  /**
   * 録音を1つ置く。
   * @param {{l: Float32Array, r: Float32Array}} sound
   * @param {object} how
   * @param {number} how.at 鳴らす時刻（秒）
   * @param {number} [how.from] 録音のどこから使うか（秒）
   * @param {number} [how.speed] 速さ。音の高さも同じだけ変わる
   * @param {number} how.length 鳴らす長さ（秒）
   * @param {number} [how.fadeIn] 立ち上がりにかける秒数
   * @param {number} [how.fadeOut] 鳴らし終えてから消えるまでの秒数
   * @param {(t: number) => number} [how.shape] 時刻（0〜1）ごとの音量
   */
  place(sound, { at, from = 0, speed = 1, length, fadeIn = 0.003, fadeOut = 0.1, gain = 1, pan = 0, wet = 0.3, delay = 0, shape = null }) {
    const start = Math.round(at * RATE);
    const end = Math.min(this.length, start + Math.round((length + fadeOut) * RATE));
    const inn = Math.max(1, fadeIn * RATE);
    const out = Math.max(1, fadeOut * RATE);
    const hold = length * RATE;
    // もとの録音の左右の広がりを残したまま、位置のほうへ寄せる
    const angle = ((pan + 1) * Math.PI) / 4;
    const [near, far] = [Math.cos(angle) * Math.SQRT2 * gain, Math.sin(angle) * Math.SQRT2 * gain];
    const lag = Math.round(delay * RATE);
    const { l, r } = sound;
    for (let i = Math.max(start, 0), n = i - start; i < end; i++, n++) {
      const x = from * RATE + n * speed;
      const k = Math.floor(x);
      if (k + 2 >= l.length) break;
      let force = n < inn ? 0.5 - 0.5 * Math.cos((Math.PI * n) / inn) : 1;
      if (n > hold) force *= 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, (n - hold) / out));
      if (shape) force *= shape(Math.min(1, n / hold));
      const t = x - k;
      const a = cubic(l, k, t) * force * near;
      const b = cubic(r, k, t) * force * far;
      this.l[i] += a;
      this.r[i] += b;
      if (i + lag < this.length) {
        // 響きのほうは左右を少し混ぜて、ホール全体に広げる
        this.wetL[i + lag] += (a * 0.8 + b * 0.35) * wet;
        this.wetR[i + lag] += (b * 0.8 + a * 0.35) * wet;
      }
    }
  }

  /**
   * 響かせて、混ぜる。
   * @param {number} [width] 左右の広がり。広すぎると、スピーカーが1つのスマホで音が痩せる
   */
  ring(amount = 1, width = 1) {
    const [l, r] = convolve(this.wetL, this.wetR, room(11), room(29));
    for (let i = 0; i < this.length; i++) {
      const [a, b] = [this.l[i] + l[i] * amount, this.r[i] + r[i] * amount];
      const [mid, side] = [(a + b) / 2, ((a - b) / 2) * width];
      this.l[i] = mid + side;
      this.r[i] = mid - side;
    }
    this.wetL = this.wetR = null;
  }
}

/** 4点から滑らかにつないだ、点と点の間の値 */
function cubic(wave, k, t) {
  const a = k > 0 ? wave[k - 1] : 0, b = wave[k], c = wave[k + 1], d = wave[k + 2];
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

// ---------------------------------------------------------------- 仕上げ

/** 低すぎて鳴らせない揺れを取り除く */
export function rumble(wave, hz = 28) {
  const k = Math.exp((-2 * Math.PI * hz) / RATE);
  let x1 = 0, y1 = 0;
  for (let i = 0; i < wave.length; i++) {
    const x = wave[i];
    y1 = k * (y1 + x - x1);
    x1 = x;
    wave[i] = y1;
  }
}

/** 音量を上げ、はみ出す山だけを、手前からなめらかに抑える */
export function limit(l, r, gain, ceiling) {
  const ahead = Math.round(RATE * 0.004);
  const back = Math.exp(-1 / (RATE * 0.12));
  const need = new Float32Array(l.length);
  for (let i = 0; i < l.length; i++) need[i] = Math.min(1, ceiling / Math.max(1e-9, Math.abs(l[i] * gain), Math.abs(r[i] * gain)));
  // ahead ぶん先までの、いちばん小さい値
  const line = [];
  let head = 0;
  let level = 1;
  let deepest = 1;
  const soft = new Float32Array(l.length);
  for (let i = 0, j = 0; i < l.length; i++) {
    for (; j < l.length && j <= i + ahead; j++) {
      while (line.length > head && need[line.at(-1)] >= need[j]) line.pop();
      line.push(j);
    }
    while (line[head] < i) head++;
    const goal = need[line[head]];
    level = goal < level ? level + (goal - level) * (5 / ahead) : 1 - (1 - level) * back;
    soft[i] = Math.min(level, 1);
    deepest = Math.min(deepest, soft[i]);
  }
  for (let i = 0; i < l.length; i++) {
    const g = gain * soft[i];
    l[i] = Math.max(-ceiling, Math.min(ceiling, l[i] * g));
    r[i] = Math.max(-ceiling, Math.min(ceiling, r[i] * g));
  }
  return deepest;
}

/** 耳で感じる音量（LUFS）。ITU-R BS.1770 */
export function loudness(l, r) {
  const block = Math.round(RATE * 0.4);
  const hop = Math.round(RATE * 0.1);
  const sums = [l, r].map((wave) => {
    // 44.1kHz 用の K 特性（高音の持ち上げと、低音の切り落とし）
    const stages = [
      { b: [1.5308412300498355, -2.6509799951536985, 1.1690790799210682], a: [-1.6636551132560204, 0.7125954280732254] },
      { b: [1, -2, 1], a: [-1.9891696736297957, 0.9891990357870394] },
    ].map((s) => ({ ...s, x1: 0, x2: 0, y1: 0, y2: 0 }));
    const out = new Float64Array(wave.length + 1);
    for (let i = 0; i < wave.length; i++) {
      let x = wave[i];
      for (const s of stages) {
        const y = s.b[0] * x + s.b[1] * s.x1 + s.b[2] * s.x2 - s.a[0] * s.y1 - s.a[1] * s.y2;
        s.x2 = s.x1;
        s.x1 = x;
        s.y2 = s.y1;
        s.y1 = y;
        x = y;
      }
      out[i + 1] = out[i] + x * x;
    }
    return out;
  });
  const powers = [];
  for (let i = 0; i + block <= l.length; i += hop) powers.push(sums.reduce((sum, s) => sum + (s[i + block] - s[i]) / block, 0));
  const lufs = (list) => -0.691 + 10 * Math.log10(list.reduce((a, b) => a + b, 0) / Math.max(1, list.length) + 1e-12);
  const heard = powers.filter((p) => lufs([p]) > -70);
  const gate = lufs(heard) - 10;
  return lufs(heard.filter((p) => lufs([p]) > gate));
}
