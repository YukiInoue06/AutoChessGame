/**
 * 音まわり。
 *
 * 曲は、本物の楽器の録音から作った音源ファイル（assets/bgm）を読み込む。
 * それ以外は音源ファイルを持たず、**計算で合成**する。
 *
 * ボタンや購入などの効果音は、鳴らすたびに WebAudio で作る。
 * 攻撃の音（strikes.js）は、起動したあとに裏で波形にしておき（composer.js）、ここでは再生だけをする。
 *
 * ブラウザの自動再生規制があるので、AudioContext は
 * 最初に触れてもらう（unlock）まで作らない。タイトルから曲を鳴らせるように、
 * まだ触れていなければ、読み込みの終わりに一度触れてもらう（ready）。
 */

import { RECORDINGS } from "./recordings.js";
import { strikeKey, strikes } from "./strikes.js";
import { RATE } from "./synth.js";

/** 音作りの Worker を開く。1枚の HTML にまとめるときは、中身を埋め込んだものに置き換わる */
const openComposer = () => new Worker(new URL("./composer.js", import.meta.url), { type: "module" });

/** 録音した曲を読み込む。1枚の HTML にまとめるときは、中身を埋め込んだものに置き換わる */
const openRecording = (name) => fetch(new URL(`../../assets/bgm/${name}.mp3`, import.meta.url));

/** 曲が消えるまでの秒数と、途中から続けるときに現れるまでの秒数 */
const FADE_OUT = 0.6;
const FADE_IN = 0.5;
/** 録音の離れた場所どうしを、重ねてつなぐ秒数 */
const JOIN = 0.04;

/** 戦闘の音を同時に鳴らす数の上限。混み合ったら、上限の小さいものから省く */
const VOICES = { swing: 7, poof: 7, hit: 11, drop: 13, cast: 14, heal: 14, fall: 16, skill: 18 };
/** 同じ音を続けて鳴らすときに空ける秒数 */
const SAME_GAP = 0.05;
/** 戦闘の音の大きさ。曲と同じか、少し前に出るくらい */
const STRIKE_GAIN = 0.45;
/** 低く鳴らすときの速さ。ちょうど4度下がり、BGM（イ短調）の音階から外れない */
const LOW_RATE = 0.75;
/** 混み合っていても聞き分けたいもの */
const VITAL = ["skill", "fall", "heal"];
/** 重なるほど1つずつを小さくして、大勢の戦いや早送りでも、うるさくならないようにする */
const crowded = (voices, part) => 1 / Math.sqrt(1 + voices / (VITAL.includes(part) ? 6 : 2));

const KEY = "autochess.sound";

/** つまみがいっぱいのときの大きさ */
const FULL = { bgm: 0.5, se: 1.15 };
/** つまみの位置（0〜100）から大きさへ。耳には、半分の位置でだいたい半分に聞こえる */
const loud = (value) => (value / 100) ** 2;

/** 保存した音量を読む。"BGM,SE" の形。音のボタンで3段階に切り替えていたころの記録も引き継ぐ */
function savedVolume() {
  const saved = storage.get(KEY, "");
  const [, bgm, se] = /^(\d+),(\d+)$/.exec({ se: "0,100", off: "0,0" }[saved] ?? saved) ?? [, 100, 100];
  return { bgm: Math.min(100, +bgm), se: Math.min(100, +se) };
}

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
    /** 音量（0〜100）。0 なら鳴らさない。変えるときは setVolume() */
    this.volume = savedVolume();
    /** いま鳴らしたい曲。unlock 前でも受け付けて、鳴らせるようになったら再生する */
    this.track = null;
    /** 用意できた曲。名前 → 波形と、鳴らし方（recordings.js） */
    this._songs = {};
    /** 裏で作った攻撃の音。strikes.js の名前 → 波形の組 */
    this._strikes = null;
    /** もう用意し始めたもの */
    this._asked = new Set();
    /** いま鳴っている曲 */
    this._playing = null;
    /** 鳴っている最中の、戦闘の音の数 */
    this._voices = 0;
    /** 戦闘の音を最後に鳴らした時刻と回数 */
    this._last = new Map();
    this._noise = null;
  }

  get bgmOn() {
    return this.volume.bgm > 0;
  }
  get seOn() {
    return this.volume.se > 0;
  }

  /** 曲をすぐに鳴らせるか。まだ画面に触れていなければ鳴らせない。曲を切っているなら待つ必要もない */
  get ready() {
    return !this.bgmOn || this.ctx?.state === "running" || !(window.AudioContext ?? window.webkitAudioContext);
  }

  /**
   * 音量を変えて、保存する。鳴っている曲にもすぐ効く。
   * @param {"bgm"|"se"} kind
   * @param {number} value 0〜100
   */
  setVolume(kind, value) {
    const wasOff = this.volume[kind] === 0;
    this.volume[kind] = value;
    storage.set(KEY, `${this.volume.bgm},${this.volume.se}`);
    // 急に変えると雑音になるので、わずかに時間をかける
    if (this.ctx) this._gains[kind].gain.setTargetAtTime(FULL[kind] * loud(value), this.ctx.currentTime, 0.02);
    if (!wasOff || value === 0) return;
    // 切っていたあいだに用意しなかったものを用意する。いま流したい曲が先
    if (this.track && this.bgmOn) this._loadSong(this.track);
    this.prepare();
    this._startMusic();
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
      this.musicGain.connect(this.master);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.connect(this.master);
      this._gains = { bgm: this.musicGain, se: this.sfxGain };
      for (const [kind, { gain }] of Object.entries(this._gains)) gain.value = FULL[kind] * loud(this.volume[kind]);

      this._startMusic();
    }
    // iOS では、電話などで止められると "interrupted" になる
    if (this.ctx.state !== "running") this.ctx.resume().catch(() => {});
  }

  /** 画面のどこに触れても、音を出せるようにする。指のタップでは、離したときにやっと許される端末がある */
  bindUnlock() {
    for (const type of ["pointerdown", "pointerup", "click", "keydown"])
      window.addEventListener(type, () => this.unlock(), { capture: true });
  }

  /** タブが隠れている間は止める（裏で鳴り続けないように） */
  bindVisibility() {
    document.addEventListener("visibilitychange", () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend();
      else this.ctx.resume().catch(() => {});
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

  /**
   * 戦闘の音。ユニットごとに別の音が鳴る。part の種類は strikes.js の先頭にある。
   * @param {string} typeId
   * @param {keyof typeof VOICES} part その音を持たないユニットなら、何も鳴らさない
   * @param {object} [how]
   * @param {number} [how.pan] 鳴る場所。-1（左）〜1（右）
   * @param {boolean} [how.low] 低く鳴らす
   */
  strike(typeId, part, { pan = 0, low = false } = {}) {
    const made = this._strikes;
    if (!made || !this.seOn || this.ctx?.state !== "running") return;
    const key = strikeKey(made, typeId, part);
    if (!key) return;
    const waves = made[key];
    const now = this.ctx.currentTime;
    // 高さがちがえば別の音とみなす
    const slot = low ? `${key}.low` : key;
    const last = this._last.get(slot) ?? { at: -1, turn: 0 };
    if (this._voices >= VOICES[part] || now - last.at < SAME_GAP) return;
    this._last.set(slot, { at: now, turn: last.turn + 1 });

    const i = last.turn % waves.length;
    waves[i] = this._toBuffer(waves[i]);
    const source = this.ctx.createBufferSource();
    source.buffer = waves[i];
    // 毎回まったく同じだと機械のように聞こえるので、高さを少し揺らす。音程のある音は大きく動かさない
    source.playbackRate.value = (low ? LOW_RATE : 1) * (1 + (Math.random() - 0.5) * (waves.length > 1 ? 0.004 : part === "skill" ? 0.02 : 0.07));
    const gain = this.ctx.createGain();
    gain.gain.value = STRIKE_GAIN * (0.9 + Math.random() * 0.2) * crowded(this._voices, part);
    source.connect(gain);
    let out = gain;
    if (this.ctx.createStereoPanner) {
      out = this.ctx.createStereoPanner();
      out.pan.value = Math.max(-1, Math.min(1, pan)) * 0.55;
      gain.connect(out);
    }
    out.connect(this.sfxGain);
    this._voices++;
    source.onended = () => {
      this._voices--;
      out.disconnect();
    };
    source.start(now);
  }

  // ------------------------------------------------------------------ 用意

  /** 曲と攻撃の音を用意し始める。鳴らさない設定のものは用意せず、設定を変えたときに改めて呼ぶ */
  prepare() {
    if (this.bgmOn) this._loadSongs();
    if (this.seOn) this._makeStrikes();
  }

  /** 曲を、使う順（タイトル → ショップ → 戦闘）に1つずつ読み込む */
  async _loadSongs() {
    for (const name of Object.keys(RECORDINGS)) await this._loadSong(name);
  }

  /** 失敗したら、次にその曲を鳴らすときか、prepare() が呼ばれたときにやり直す */
  async _loadSong(name) {
    if (this._asked.has(name)) return;
    this._asked.add(name);
    try {
      const response = await openRecording(name);
      if (!response.ok) throw new Error(`${response.status}`);
      const bytes = await response.arrayBuffer();
      // AudioContext は触れてもらうまで作れないので、書き出し用のほうで波形に戻す
      const Decoder = window.OfflineAudioContext ?? window.webkitOfflineAudioContext;
      const wave = await new Promise((done, fail) => new Decoder(2, 1, 44100).decodeAudioData(bytes, done, fail)?.catch?.(fail));
      this._songs[name] = { ...RECORDINGS[name], wave };
      if (this.track === name) this._startMusic();
    } catch (error) {
      this._asked.delete(name);
      console.warn(`曲を読み込めませんでした: ${name}`, error);
    }
  }

  /** 攻撃の音を裏で作る */
  _makeStrikes() {
    if (this._asked.has("strikes")) return;
    this._asked.add("strikes");
    try {
      const worker = openComposer();
      worker.onmessage = ({ data }) => {
        this._strikes = data;
        worker.terminate();
      };
      // Worker を動かせない環境では、画面の合間に少しずつ作る
      worker.onerror = () => {
        worker.terminate();
        this._makeStrikesHere();
      };
    } catch {
      this._makeStrikesHere();
    }
  }

  async _makeStrikesHere() {
    const making = strikes();
    for (let result; !result?.done; ) {
      const until = performance.now() + 6;
      do result = making.next();
      while (!result.done && performance.now() < until);
      if (result.done) this._strikes = result.value;
      else await new Promise((next) => setTimeout(next, 10));
    }
  }

  // -------------------------------------------------------------------- BGM

  /**
   * 曲を切り替える。null で停止。
   * @param {"title"|"shop"|"battle"|null} track
   */
  music(track) {
    if (this.track === track) return;
    this.track = track;
    this._stopMusic();
    this._startMusic();
    // まだ順番が来ていないか、読み込みに失敗していた曲なら、先に読み込む
    if (track && this.bgmOn) this._loadSong(track);
  }

  /** いま流したい曲を鳴らす。曲がまだ用意できていなければ、できたときに改めて呼ばれる */
  _startMusic() {
    const song = this._songs[this.track];
    if (!song || !this.ctx || !this.bgmOn || this._playing) return;
    const { start, loop, cues, rest } = song;
    const at = this.ctx.currentTime + 0.03;
    const out = this.ctx.createGain();
    out.connect(this.musicGain);
    const play = () => {
      const source = this.ctx.createBufferSource();
      const fade = this.ctx.createGain();
      source.buffer = song.wave;
      source.connect(fade).connect(out);
      return { source, volume: fade.gain };
    };
    const body = play();
    body.source.loop = true;
    [body.source.loopStart, body.source.loopEnd] = loop;
    const sources = [body.source];
    this._playing = { song, out, sources, at, from: rest ?? 0 };

    const [cue] = cues ?? [start];
    if (cues) song.cues = [...cues.slice(1), cue];
    if (rest) {
      // 前に止めたところから、ふわっと続ける
      body.volume.setValueAtTime(0, at);
      body.volume.linearRampToValueAtTime(1, at + FADE_IN);
      body.source.start(at, rest);
    } else if (cue === start) {
      body.source.start(at);
    } else {
      // 前奏のあと、離れた場所へ移る
      const turn = at + start - JOIN;
      const intro = play();
      sources.unshift(intro.source);
      intro.source.start(at, 0, start);
      intro.volume.setValueAtTime(1, turn);
      intro.volume.linearRampToValueAtTime(0, turn + JOIN);
      body.volume.setValueAtTime(0, turn);
      body.volume.linearRampToValueAtTime(1, turn + JOIN);
      body.source.start(turn, cue - JOIN);
    }
  }

  _stopMusic() {
    if (!this._playing) return;
    const { song, out, sources, at, from } = this._playing;
    this._playing = null;
    const now = this.ctx.currentTime;
    if (song.resume) {
      const [first, last] = song.loop;
      const place = from + Math.max(0, now - at);
      song.rest = place < last ? place : first + ((place - first) % (last - first));
    }
    out.gain.setTargetAtTime(0, now, FADE_OUT / 5);
    for (const source of sources) source.stop(now + FADE_OUT);
    sources.at(-1).onended = () => out.disconnect();
  }

  /** 波形を再生できる形に移す。もう移してあれば、そのまま返す */
  _toBuffer(wave) {
    if (!(wave instanceof Float32Array)) return wave;
    const buffer = this.ctx.createBuffer(1, wave.length, RATE);
    buffer.copyToChannel(wave, 0);
    return buffer;
  }
}
