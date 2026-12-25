/**
 * 音まわり。
 *
 * 音源ファイルは持たず、すべて**計算で合成**する。
 *   - 読み込み待ちがない（アセットが増えない）
 *   - 単一ファイルに固めても外部リクエストが発生しない
 *   - 音色をコードで調整できる
 *
 * 効果音は鳴らすたびに WebAudio で作る。
 * 曲は起動したあとに裏で1本の波形にしておき（score.js と composer.js）、ここでは再生だけをする。
 *
 * ブラウザの自動再生規制があるので、AudioContext は
 * 最初のタップ（unlock）まで作らない。
 */

import { SONGS } from "./score.js";
import { RATE } from "./synth.js";

/** 曲作りの Worker を開く。1枚の HTML にまとめるときは、中身を埋め込んだものに置き換わる */
const openComposer = () => new Worker(new URL("./composer.js", import.meta.url), { type: "module" });

/** 曲が消えるまでの秒数 */
const FADE_OUT = 0.6;

const KEY = "autochess.sound";

/** 音の状態。all=BGM+SE / se=SEのみ / off=全部なし */
export const SoundMode = { ALL: "all", SE: "se", OFF: "off" };
const MODES = [SoundMode.ALL, SoundMode.SE, SoundMode.OFF];

const storage = {
  get(key, fallback) {
    try {
      return localStorage.getItem(key) ?? fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* 保存できない環境では諦める */
    }
  },
};

/** 半音差から周波数へ（A4 = 440Hz を基準に、A3 を 0 とする） */
const hz = (semi) => 220 * 2 ** (semi / 12);

// 音階の位置（A マイナー）。数字は A3 からの半音
const A = 0, C = 3, D = 5, E = 7, F = 8, G = 10;

export class Sound {
  constructor() {
    /** @type {AudioContext|null} */
    this.ctx = null;
    this.mode = MODES.includes(storage.get(KEY, "")) ? storage.get(KEY, "") : SoundMode.ALL;
    /** いま鳴らしたい曲。unlock 前でも受け付けて、鳴らせるようになったら再生する */
    this.track = null;
    /** できあがった曲。名前 → 波形 */
    this._songs = null;
    /** いま鳴っている曲 */
    this._playing = null;
    this._noise = null;
  }

  get muted() {
    return this.mode === SoundMode.OFF;
  }
  get bgmOn() {
    return this.mode === SoundMode.ALL;
  }
  get seOn() {
    return this.mode !== SoundMode.OFF;
  }

  /** BGM+SE → SEのみ → 消音 と切り替える */
  cycleMode() {
    this.mode = MODES[(MODES.indexOf(this.mode) + 1) % MODES.length];
    storage.set(KEY, this.mode);
    if (this.bgmOn) {
      this.prepare();
      this._startMusic();
    } else this._stopMusic();
    return this.mode;
  }

  /**
   * 最初のユーザー操作で呼ぶ。ここで初めて AudioContext を作る。
   * 2回目以降は suspend からの復帰だけ行う。
   */
  unlock() {
    const Ctor = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctor) return;
    if (!this.ctx) {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      // 音が重なっても割れないように軽く潰す
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 5;
      this.master.connect(comp).connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.5;
      this.musicGain.connect(this.master);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 1.15;
      this.sfxGain.connect(this.master);

      this._startMusic();
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
  }

  /** タブが隠れている間は止める（裏で鳴り続けないように） */
  bindVisibility() {
    document.addEventListener("visibilitychange", () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend();
      else if (!this.muted) this.ctx.resume().catch(() => {});
    });
  }

  // ------------------------------------------------------------------ 音源

  /** ホワイトノイズ（打楽器と効果音の芯に使う） */
  _noiseBuffer() {
    if (this._noise) return this._noise;
    const len = this.ctx.sampleRate * 0.6;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noise = buf;
    return buf;
  }

  /**
   * 単音。
   * @param {number} t 鳴らす時刻（ctx.currentTime 基準）
   */
  _tone(t, freq, { type = "sine", dur = 0.18, gain = 0.3, to = null, out = null, attack = 0.006 } = {}) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out ?? this.sfxGain);
    o.start(t);
    o.stop(t + dur + 0.02);
    return o;
  }

  /** ノイズ一発（打撃音・シャリ音） */
  _hit(t, { dur = 0.1, gain = 0.3, freq = 2000, type = "highpass", out = null } = {}) {
    const s = this.ctx.createBufferSource();
    s.buffer = this._noiseBuffer();
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out ?? this.sfxGain);
    s.start(t);
    s.stop(t + dur + 0.02);
  }

  // ------------------------------------------------------------------ 効果音

  /**
   * 効果音を鳴らす。名前が未知なら何もしない。
   * @param {"tap"|"buy"|"sell"|"error"|"place"|"reroll"|"levelup"|"merge"|"select"|"battleStart"|"win"|"lose"|"gameover"|"point"} name
   * @param {number} delay 何秒あとに鳴らすか（書き出しや連続再生に使う）
   */
  sfx(name, delay = 0) {
    if (!this.seOn) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.001 + delay;

    switch (name) {
      case "tap":
        this._tone(t, 900, { type: "triangle", dur: 0.05, gain: 0.16, to: 1200 });
        this._hit(t, { dur: 0.03, gain: 0.07, freq: 3500 });
        break;

      case "place":
        this._tone(t, 200, { type: "sine", dur: 0.12, gain: 0.3, to: 120 });
        this._hit(t, { dur: 0.05, gain: 0.12, freq: 1200 });
        break;

      case "buy":
        this._tone(t, hz(E + 12), { type: "square", dur: 0.07, gain: 0.16 });
        this._tone(t + 0.06, hz(A + 24), { type: "square", dur: 0.12, gain: 0.16 });
        this._tone(t + 0.06, hz(E + 24), { type: "triangle", dur: 0.14, gain: 0.1 });
        break;

      case "sell":
        this._tone(t, hz(A + 12), { type: "triangle", dur: 0.08, gain: 0.16 });
        this._tone(t + 0.07, hz(E), { type: "triangle", dur: 0.14, gain: 0.14 });
        break;

      case "error":
        this._tone(t, 150, { type: "square", dur: 0.14, gain: 0.14, to: 110 });
        break;

      case "reroll":
        this._hit(t, { dur: 0.22, gain: 0.16, freq: 900, type: "bandpass" });
        this._tone(t, 420, { type: "triangle", dur: 0.2, gain: 0.1, to: 900 });
        break;

      case "levelup":
        [A, E, A + 12, C + 12].forEach((n, i) =>
          this._tone(t + i * 0.06, hz(n + 12), { type: "triangle", dur: 0.2, gain: 0.16 }),
        );
        break;

      // ★アップ。きらきらさせて特別扱いにする
      case "merge":
        [A + 12, C + 12, E + 12, A + 24].forEach((n, i) =>
          this._tone(t + i * 0.05, hz(n + 12), { type: "sine", dur: 0.3, gain: 0.16 }),
        );
        this._hit(t + 0.1, { dur: 0.3, gain: 0.06, freq: 6000 });
        break;

      case "select":
        this._tone(t, hz(C + 12), { type: "triangle", dur: 0.1, gain: 0.16 });
        this._tone(t + 0.08, hz(G + 12), { type: "triangle", dur: 0.18, gain: 0.16 });
        break;

      case "battleStart":
        this._tone(t, 120, { type: "sawtooth", dur: 0.5, gain: 0.18, to: 480 });
        this._hit(t + 0.42, { dur: 0.3, gain: 0.3, freq: 400, type: "lowpass" });
        this._tone(t + 0.42, hz(A - 12), { type: "sine", dur: 0.4, gain: 0.4, to: 45 });
        break;

      // 勝敗の演出（ui/verdict.js）に合わせる。0.6秒後に光がはじけ、1.05秒後に文字が光る
      case "win":
        [A, C + 1, E, A + 12].forEach((n, i) =>
          this._tone(t + 0.14 + i * 0.12, hz(n + 12), { type: "triangle", dur: 0.4, gain: 0.18 }),
        );
        // はじける瞬間に、太鼓と和音
        this._tone(t + 0.6, 130, { type: "sine", dur: 0.55, gain: 0.45, to: 48 });
        this._hit(t + 0.6, { dur: 0.5, gain: 0.12, freq: 5200 });
        [A, C + 1, E, A + 12].forEach((n) =>
          this._tone(t + 0.6, hz(n + 12), { type: "triangle", dur: 1.3, gain: 0.13, attack: 0.02 }),
        );
        [E + 24, A + 36, C + 37].forEach((n, i) =>
          this._tone(t + 1.1 + i * 0.09, hz(n), { type: "sine", dur: 0.4, gain: 0.07 }),
        );
        break;

      // 0.35秒ごろに文字が落ち、0.9秒後にキングが倒れる
      case "lose":
        [E, D, C, A].forEach((n, i) =>
          this._tone(t + 0.1 + i * 0.16, hz(n), { type: "triangle", dur: 0.5, gain: 0.17 }),
        );
        this._tone(t + 0.88, 95, { type: "sine", dur: 0.7, gain: 0.5, to: 34 });
        this._hit(t + 0.88, { dur: 0.22, gain: 0.3, freq: 420, type: "lowpass" });
        [A - 12, C - 12].forEach((n) =>
          this._tone(t + 0.9, hz(n), { type: "triangle", dur: 1.2, gain: 0.12, attack: 0.03 }),
        );
        break;

      case "gameover":
        [A, F - 12, E - 12, A - 12].forEach((n, i) =>
          this._tone(t + i * 0.22, hz(n), { type: "sawtooth", dur: 0.8, gain: 0.14 }),
        );
        break;

      // ポイント獲得。上へ駆け上がる
      case "point":
        for (let i = 0; i < 6; i++) {
          this._tone(t + i * 0.05, hz(A + 12 + i * 2), {
            type: "sine",
            dur: 0.22,
            gain: 0.14,
          });
        }
        break;

      default:
        break;
    }
  }

  // -------------------------------------------------------------------- BGM

  /**
   * 曲を裏で作り始める。先に流す静かな曲から作る。
   * 曲を鳴らさない設定なら何もせず、鳴らす設定に変えたときに改めて呼ぶ。
   */
  prepare() {
    if (this._songs || !this.bgmOn) return;
    this._songs = {};
    const names = Object.keys(SONGS);
    const keep = (name, song) => {
      this._songs[name] = song;
      if (this.track === name) this._startMusic();
    };
    const missing = () => names.filter((name) => !this._songs[name]);

    try {
      const worker = openComposer();
      worker.onmessage = ({ data }) => {
        keep(data.name, data.song);
        if (missing().length === 0) worker.terminate();
      };
      // Worker を動かせない環境では、画面の合間に少しずつ作る
      worker.onerror = () => {
        worker.terminate();
        this._composeHere(missing(), keep);
      };
      for (const name of names) worker.postMessage(name);
    } catch {
      this._composeHere(names, keep);
    }
  }

  async _composeHere(names, keep) {
    for (const name of names) {
      const making = SONGS[name]();
      for (let result; !result?.done; ) {
        const until = performance.now() + 6;
        do result = making.next();
        while (!result.done && performance.now() < until);
        if (result.done) keep(name, result.value);
        else await new Promise((next) => setTimeout(next, 10));
      }
    }
  }

  /**
   * 曲を切り替える。null で停止。
   * @param {"battle"|"calm"|null} track
   */
  music(track) {
    if (this.track === track) return;
    this.track = track;
    this._stopMusic();
    this._startMusic();
  }

  /** いま流したい曲を鳴らす。曲がまだできていなければ、できたときに改めて呼ばれる */
  _startMusic() {
    const song = this._songs?.[this.track];
    if (!song || !this.ctx || !this.bgmOn || this._playing) return;
    const out = this.ctx.createGain();
    out.connect(this.musicGain);
    const sources = [];
    const play = (wave, at, offset = 0) => {
      const source = this.ctx.createBufferSource();
      source.buffer = this._waveBuffer(wave);
      source.connect(out);
      source.start(at, offset);
      sources.push(source);
      return source;
    };

    let at = this.ctx.currentTime + 0.05;
    if (song.intro) {
      play(song.intro, at);
      at += song.intro.seconds;
    } else {
      out.gain.setValueAtTime(0, at);
      out.gain.linearRampToValueAtTime(1, at + 1.2);
    }
    // 入る場所が決まっている曲は順番に、そうでない曲は前に止めたところから
    const offset = song.cues ? song.cues[0] : (song.rest ?? 0);
    song.cues?.push(song.cues.shift());
    const body = play(song.body, at, offset);
    body.loop = true;
    this._playing = { song, out, sources, at, offset, length: body.buffer.duration };
  }

  _stopMusic() {
    if (!this._playing) return;
    const { song, out, sources, at, offset, length } = this._playing;
    this._playing = null;
    const now = this.ctx.currentTime;
    song.rest = (offset + Math.max(0, now - at)) % length;
    out.gain.cancelScheduledValues(now);
    out.gain.setTargetAtTime(0, now, FADE_OUT / 5);
    for (const source of sources) source.stop(now + FADE_OUT);
    sources.at(-1).onended = () => out.disconnect();
  }

  /** 波形を再生できる形に移す。移したら元の波形は手放す */
  _waveBuffer(wave) {
    if (!wave.buffer) {
      wave.buffer = this.ctx.createBuffer(2, wave.l.length, RATE);
      wave.buffer.copyToChannel(wave.l, 0);
      wave.buffer.copyToChannel(wave.r, 1);
      wave.l = wave.r = null;
    }
    return wave.buffer;
  }
}
