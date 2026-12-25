/**
 * 攻撃とスキルの音。
 *
 * 衣装や武器に合わせて、ユニットごとに別の音を持つ。
 *   swing … 武器を振る・弾を撃つ   hit … 当たる
 *   cast  … スキルの構え（ためのあるものだけ）   skill … スキルが炸裂する
 *   fall  … やられて崩れる   drop … 体が床に着く   poof … 煙になって消える   heal … 回復した
 *
 * 倒れる音は、鎧やローブなど体つきごと（BODY）に、獣・魔族・石像はそれぞれに持つ。
 *
 * 戦闘中は1秒に何十回も鳴るので、曲と同じように先に波形にしておき、鳴らすときは再生だけで済ませる。
 * 音程のある音は、BGM（イ短調）とぶつからない A・C・D・E・G でそろえている。
 */

import { INSTRUMENTS, RATE, addNoise, addSine, buffer, close, drive, filter, pitch, rand } from "./synth.js";

const spread = () => rand() * 2 - 1;
const decay = (sec) => (t) => Math.exp(-t / sec);
const at = (hz) => () => hz;

// ---------------------------------------------------------------- 重ねる

/** 一番大きいところを 1 にそろえる。混ぜる割合を決めやすくするため */
function even(buf) {
  let peak = 0;
  for (const v of buf) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < buf.length; i++) buf[i] /= peak;
  return buf;
}

/** 音を重ねる。[波形, 大きさ, 始まる秒] を並べる */
function mix(...layers) {
  const out = new Float32Array(Math.max(...layers.map(([b, , from = 0]) => Math.round(from * RATE) + b.length)));
  for (const [b, gain = 1, from = 0] of layers) {
    const start = Math.round(from * RATE);
    for (let i = 0; i < b.length; i++) out[start + i] += b[i] * gain;
  }
  return out;
}

/** 細かい音を、sec のあいだにばらまく。あとのものほど小さくする */
function scatter(n, sec, make) {
  return even(mix(...Array.from({ length: n }, (_, i) => {
    const k = (i + rand() * 0.8) / n;
    return [make(k), (1 - k) * (0.5 + 0.5 * rand()) + 0.12, k * sec];
  })));
}

const cut = (buf, sec) => close(buf.slice(0, Math.min(buf.length, Math.round(sec * RATE))));

// ---------------------------------------------------------------- 素材

/** 風切り。速く振るほど高く鳴るので、振りの途中で高さが山になる */
function air(sec, low, high, { q = 1.5, peak = 0.5 } = {}) {
  const arc = (t) => {
    const k = Math.min(1, t / sec);
    return k < peak ? (k / peak) ** 2 : (1 - (k - peak) / (1 - peak)) ** 1.6;
  };
  const buf = buffer(sec);
  addNoise(buf, arc);
  return even(filter(buf, "band", (t) => low + (high - low) * arc(t), q));
}

/** 金属。打つと、割り切れない高さの音がいくつも同時に鳴る */
function metal(freq, sec, { bright = 0.75, tick = 0.5 } = {}) {
  const buf = buffer(sec * 2.6);
  [1, 1.47, 2.09, 2.56, 3.39, 4.07, 5.2].forEach((ratio, i) => {
    const hz = freq * ratio * (1 + spread() * 0.012);
    if (hz < 13000) addSine(buf, at(hz), (t) => bright ** i * Math.exp((-t * (1 + i * 0.4)) / sec));
  });
  addNoise(buf, (t) => tick * 2 * Math.exp(-t / 0.003));
  return even(close(buf));
}

/** 抜き身の刃が鳴る「シャキン」 */
function blade(freq, sec) {
  const scrape = buffer(sec);
  addNoise(scrape, (t) => Math.min(1, t / 0.03) * Math.exp(-t / (sec * 0.25)));
  filter(scrape, "band", (t) => freq * (1.4 + (1.6 * t) / sec), 5);
  return mix([even(scrape), 0.7], [metal(freq, sec * 0.5, { bright: 0.9, tick: 0 }), 0.6, 0.02]);
}

/** 重いものがぶつかる。胴の低い響きと、表面を打つ音 */
function thud(freq, sec, { skin = 0.6, drop = 1.3 } = {}) {
  const buf = buffer(sec);
  addSine(buf, (t) => freq * (1 + drop * Math.exp(-t / 0.018)), decay(sec / 4));
  const top = buffer(sec);
  addNoise(top, decay(0.016 + sec * 0.03));
  filter(top, "low", at(freq * 9 + 500), 0.8);
  return even(drive(close(mix([even(buf), 1], [even(top), skin])), 1.8));
}

/** 切り裂く。高いところから一気に下がる、ざらついた音 */
function slash(sec, high, low, { q = 0.9 } = {}) {
  const buf = buffer(sec);
  addNoise(buf, (t) => Math.min(1, t / 0.002) * Math.exp(-t / (sec * 0.24)));
  return even(close(filter(buf, "band", (t) => low + (high - low) * Math.exp((-t * 4) / sec), q)));
}

/** 3本の爪が続けて引っかく */
const claws = (sec, high, low) => {
  const one = () => slash(sec, high * (0.9 + rand() * 0.2), low, { q: 1.6 });
  return even(mix([one(), 0.8], [one(), 1, 0.028], [one(), 0.8, 0.056]));
};

/** 砕けた石が転がる */
const rubble = (n, sec, freq = 170) =>
  scatter(n, sec, () => thud(freq * (0.6 + rand() * 1.3), 0.07 + rand() * 0.06, { skin: 1.4 }));

/** 石がこすれて動く */
function grind(sec, freq) {
  const buf = buffer(sec);
  let grit = 0;
  addNoise(buf, (t) => Math.sin((Math.PI * t) / sec) * (0.35 + 0.65 * (grit = rand() < 0.3 ? rand() : grit)));
  return even(filter(buf, "low", at(freq), 1.4));
}

/** 鐘・鈴。澄んだ音 */
function bell(note, sec, { bright = 0.5 } = {}) {
  const freq = typeof note === "string" ? pitch(note) : note;
  const buf = buffer(sec);
  [1, 2, 3.01, 4.2, 5.43].forEach((ratio, i) => {
    if (freq * ratio < 13000) addSine(buf, at(freq * ratio), (t) => Math.min(1, t / 0.002) * bright ** i * Math.exp((-t * (1 + i * 0.7)) / (sec * 0.28)));
  });
  return even(close(buf));
}

/** 音を順に鳴らす。notes は "A5 C6 E6" のように書く */
const run = (notes, gap, make) => even(mix(...notes.split(" ").map((note, i) => [make(note), 1, i * gap])));

/** 割れた氷やガラスのかけら */
const glass = (n, sec, low = 2200, high = 6500) =>
  scatter(n, sec, () => metal(low + rand() * (high - low), 0.035 + rand() * 0.05, { bright: 0.6, tick: 0.3 }));

/** 炎。大きさが不規則に揺れ、ときどき爆ぜる */
function flame(sec, { high = 2600, low = 420, attack = 0.03, fade = 0.4 } = {}) {
  const buf = buffer(sec);
  let flicker = 1;
  addNoise(buf, (t) => {
    if (rand() < 0.02) flicker = 0.5 + rand() * 0.5;
    return Math.min(1, t / attack) * Math.exp(-t / (sec * fade)) * flicker;
  });
  filter(buf, "low", (t) => low + (high - low) * Math.min(1, t / attack) * Math.exp((-t * 2.2) / sec), 0.8);
  const pops = scatter(Math.ceil(sec * 16), sec * 0.8, () => slash(0.02, 5200, 2600));
  return even(close(mix([even(buf), 1], [pops, 0.22])));
}

/** 爆発 */
const blast = (sec, freq) => even(drive(mix([thud(freq, sec, { skin: 1.2, drop: 2 }), 1], [flame(sec, { high: 5200, low: 200, attack: 0.004, fade: 0.26 }), 0.9]), 1.7));

/** 高さがすべる、混じりけのない音 */
function slide(from, to, sec, { sway = 0, peak = 0.25 } = {}) {
  const buf = buffer(sec);
  addSine(
    buf,
    (t) => from * (to / from) ** (t / sec) * (1 + sway * Math.sin(t * 38)),
    (t) => Math.min(1, t / (sec * peak)) * Math.max(0, 1 - Math.max(0, t / sec - peak) / (1 - peak)) ** 1.4,
  );
  return even(close(buf));
}

/** のどを鳴らす声。freqAt で抑揚、rough でがらつき、mouth で口の開き（響く高さ）を決める */
function voice(sec, freqAt, { rough = 0.6, mouth = [500, 1300], attack = 0.03, fade = 0.5 } = {}) {
  const raw = buffer(sec);
  let phase = 0;
  let grit = 1;
  for (let i = 0; i < raw.length; i++) {
    const t = i / RATE;
    phase += freqAt(t / sec) / RATE;
    if (phase >= 1) {
      phase -= 1;
      grit = 1 - rough * rand(); // 声帯のひと震えごとに、大きさをばらつかせる
    }
    raw[i] = (2 * phase - 1) * grit + spread() * rough * 0.25;
  }
  const out = mix(...mouth.map((hz, i) => [filter(raw.slice(), "band", at(hz), 2.2), i ? 0.6 : 1]));
  for (let i = 0; i < out.length; i++) {
    const k = i / out.length;
    out[i] *= Math.min(1, i / (attack * RATE)) * (k < fade ? 1 : (1 - (k - fade) / (1 - fade)) ** 1.5);
  }
  return even(drive(even(close(out)), 1 + rough * 2));
}
/** 上がって下がる抑揚 */
const bend = (from, top, to, peak = 0.3) => (k) => (k < peak ? from + ((top - from) * k) / peak : top + ((to - top) * (k - peak)) / (1 - peak));

/** 銃声 */
function shot(sec, freq) {
  const buf = buffer(sec);
  addNoise(buf, (t) => Math.exp(-t / 0.011) + 0.3 * Math.exp(-t / (sec * 0.2)));
  filter(buf, "low", (t) => 700 + 9000 * Math.exp(-t / 0.05), 0.7);
  return even(drive(mix([even(buf), 1], [thud(freq, sec * 0.6), 0.7]), 2.4));
}

/** 弓の弦・リュートの弦 */
const string = (note, sec, vel = 0.7) => even(cut(INSTRUMENTS.harp(typeof note === "string" ? pitch(note) : note, 1, vel).l, sec));
/** 合奏の楽器をひと吹き */
const tone = (name, note, sec, vel = 0.8) => even(INSTRUMENTS[name](pitch(note), sec, vel).l.slice());
const chord = (name, notes, sec, vel) => even(mix(...notes.split(" ").map((note) => [tone(name, note, sec, vel)])));

/** 闘技場の石壁からの、短い跳ね返り */
function echo(buf, amount) {
  const back = filter(buf.slice(), "low", at(2600), 0.7);
  return mix([buf, 1], [back, amount, 0.037], [back, amount * 0.75, 0.061], [back, amount * 0.55, 0.094], [back, amount * 0.35, 0.137]);
}

// ---------------------------------------------------------------- ユニットごとの音

/** 値を配列にすると、鳴らすたびに順に変わる */
const RECIPES = {
  // ---- チェスのコマ
  /** 短い槍 */
  pawn: {
    swing: () => air(0.13, 1500, 4200, { q: 2.2 }),
    hit: () => mix([metal(1750, 0.05), 0.55], [thud(210, 0.12), 0.8]),
    /** 昇格。小さなファンファーレ */
    cast: () => mix([tone("trumpet", "E5", 0.1), 0.7], [tone("trumpet", "A5", 0.34), 0.9, 0.12], [tone("horn", "C5", 0.34), 0.6, 0.12], [run("A6 C7 E7", 0.05, (n) => bell(n, 0.5)), 0.35, 0.16]),
  },
  /** 騎士の剣 */
  knight: {
    swing: () => air(0.17, 900, 3100),
    hit: () => mix([slash(0.14, 6200, 1500), 0.8], [metal(1180, 0.09), 0.55], [thud(170, 0.12), 0.5]),
    cast: () => mix([thud(330, 0.06, { skin: 1.5 }), 0.7], [thud(290, 0.06, { skin: 1.5 }), 0.8, 0.07], [air(0.22, 500, 2000), 0.7, 0.08]),
    skill: () => mix([thud(88, 0.42), 1], [slash(0.2, 7000, 1100), 0.8], [metal(820, 0.2), 0.7], [rubble(5, 0.18), 0.35, 0.05]),
  },
  /** 聖なる光の弾 */
  bishop: {
    swing: () => mix([bell("E6", 0.3), 0.7], [air(0.2, 1800, 4200, { peak: 0.3 }), 0.35]),
    hit: () => mix([bell("A6", 0.32, { bright: 0.6 }), 0.7], [bell("E7", 0.25), 0.4, 0.03], [slash(0.09, 5200, 2200), 0.4]),
    skill: () => mix([chord("choir", "A4 C5 E5", 0.45), 0.9], [run("A5 E6 A6 E7", 0.045, (n) => bell(n, 0.8, { bright: 0.6 })), 0.6], [air(0.55, 1200, 5200, { peak: 0.2 }), 0.35], [thud(110, 0.3), 0.45]),
  },
  /** 城壁の拳槌 */
  rook: {
    swing: () => air(0.24, 260, 1000, { q: 1.1 }),
    hit: () => mix([thud(92, 0.26, { skin: 1 }), 1], [rubble(4, 0.12, 260), 0.5, 0.02]),
    skill: () => mix([thud(62, 0.55, { skin: 1 }), 1], [grind(0.45, 620), 0.6], [rubble(10, 0.4), 0.6, 0.08], [tone("low", "A2", 0.4), 0.45]),
  },
  /** 星の魔法 */
  queen: {
    swing: () => run("E6 A6", 0.045, (n) => bell(n, 0.24, { bright: 0.35 })),
    hit: () => mix([run("C7 G6", 0.03, (n) => bell(n, 0.24, { bright: 0.45 })), 0.7], [slash(0.08, 7200, 3000), 0.35], [thud(300, 0.09), 0.4]),
    skill: () => mix([chord("trumpet", "A4 C5 E5", 0.3), 0.6], [run("A5 C6 E6 A6 C7 E7", 0.04, (n) => bell(n, 0.6)), 0.7], [blast(0.45, 95), 0.55], [glass(7, 0.35, 3000, 7000), 0.25, 0.12]),
  },
  /** 王笏 */
  king: {
    swing: () => air(0.22, 380, 1500, { q: 1.2 }),
    hit: () => mix([metal(440, 0.16, { bright: 0.65 }), 0.75], [thud(125, 0.22), 0.8]),
    skill: () => mix([tone("horn", "A3", 0.2, 1), 0.8], [chord("horn", "E4 A4 C5", 0.45, 1), 1, 0.2], [tone("timpani", "A2", 0.3, 1), 0.6], [tone("timpani", "A2", 0.3, 1), 0.7, 0.2]),
  },

  // ---- ジョブ
  /** 幅広の剣 */
  warrior: {
    swing: () => air(0.2, 600, 2300),
    hit: () => mix([slash(0.17, 4600, 900), 0.9], [metal(760, 0.12), 0.55], [thud(135, 0.18), 0.7]),
    skill: () => mix([air(0.3, 500, 2700, { peak: 0.35 }), 0.9], [air(0.26, 700, 3300, { peak: 0.4 }), 0.7, 0.13], [slash(0.24, 5200, 800), 0.8, 0.04], [metal(640, 0.22), 0.45, 0.06], [thud(105, 0.3), 0.6, 0.04]),
  },
  /** 盾と剣。鈍く重い音に、かすかな鐘 */
  paladin: {
    swing: () => mix([air(0.21, 480, 1700), 1], [metal(930, 0.07, { bright: 0.85 }), 0.3, 0.02]),
    hit: () => mix([metal(560, 0.2, { bright: 0.8 }), 0.8], [thud(150, 0.18), 0.6], [bell("E6", 0.25), 0.22, 0.02]),
    skill: () => mix([bell("A3", 1.1, { bright: 0.8 }), 0.9], [bell("E5", 0.8), 0.4, 0.06], [chord("choir", "A3 E4 A4", 0.4), 0.7], [thud(98, 0.3), 0.4]),
  },
  /** 弓。三連射も1本ずつこの音で鳴る */
  archer: {
    swing: () => mix([string(196, 0.16, 1), 0.8], [slash(0.03, 3800, 1600), 0.5], [air(0.16, 2600, 5200, { q: 3, peak: 0.25 }), 0.45, 0.02]),
    hit: () => mix([thud(260, 0.09, { skin: 1.6 }), 1], [slash(0.05, 4200, 1300), 0.5]),
    cast: () => mix([slide(180, 330, 0.14, { sway: 0.05, peak: 0.8 }), 0.35], [grind(0.14, 1500), 0.4]),
  },
  /** 祈りの光 */
  cleric: {
    swing: () => mix([bell("A5", 0.34, { bright: 0.3 }), 0.8], [air(0.18, 1500, 3200, { peak: 0.3 }), 0.25]),
    hit: () => mix([bell("D6", 0.26, { bright: 0.35 }), 0.7], [thud(320, 0.08), 0.45]),
    skill: () => mix([run("A4 C5 E5 A5 C6 E6", 0.055, (n) => string(n, 0.7, 0.6)), 0.8], [bell("A6", 0.8, { bright: 0.35 }), 0.5, 0.3], [chord("choir", "A4 E5", 0.35), 0.35, 0.1]),
  },
  /** 火の玉と隕石 */
  wizard: {
    swing: () => mix([flame(0.26, { high: 3000, attack: 0.05 }), 0.9], [slide(240, 520, 0.18), 0.3]),
    hit: () => mix([flame(0.3, { high: 4200, attack: 0.004, fade: 0.25 }), 0.9], [thud(140, 0.2), 0.8]),
    /** 落ちてくる */
    cast: () => mix([slide(1500, 330, 0.36, { peak: 0.8 }), 0.4], [air(0.4, 300, 1700, { peak: 0.85 }), 0.9], [flame(0.38, { attack: 0.3, fade: 1 }), 0.6]),
    skill: () => mix([blast(1, 58), 1], [rubble(12, 0.6), 0.45, 0.1], [flame(0.9, { high: 2200, attack: 0.1 }), 0.4, 0.12]),
  },
  /** 両手の短剣。「シュシュッ」と2回 */
  thief: {
    swing: () => mix([air(0.08, 2600, 6200, { q: 2 }), 0.8], [air(0.08, 3000, 6900, { q: 2 }), 1, 0.055]),
    hit: () => mix([slash(0.07, 8000, 2900), 0.8], [metal(2500, 0.035), 0.4], [slash(0.07, 8600, 3200), 0.9, 0.05], [thud(290, 0.07), 0.45]),
    skill: () => mix([blade(2300, 0.32), 0.8], [slash(0.12, 9000, 2000), 1], [slash(0.12, 9600, 2300), 0.9, 0.08], [thud(180, 0.16), 0.7, 0.08]),
  },
  /** 竜の槍 */
  dragoon: {
    swing: () => mix([air(0.18, 1000, 3700, { q: 2.6, peak: 0.6 }), 1], [slide(700, 1250, 0.12), 0.12]),
    hit: () => mix([metal(1420, 0.12, { bright: 0.85 }), 0.65], [thud(175, 0.14), 0.7], [slash(0.08, 5600, 2000), 0.5]),
    /** 高く跳んで、突き刺さるまで */
    cast: () => mix([air(0.2, 500, 2600, { peak: 0.3 }), 0.9], [slide(1900, 700, 0.18, { peak: 0.6 }), 0.25, 0.18]),
    skill: () => mix([thud(74, 0.5, { skin: 1 }), 1], [metal(980, 0.34, { bright: 0.85 }), 0.7], [slash(0.22, 7000, 900), 0.6], [rubble(8, 0.3), 0.45, 0.05]),
  },
  /** 居合 */
  ninja: {
    swing: () => mix([blade(3100, 0.16), 0.7], [air(0.09, 3200, 7600, { q: 2 }), 0.8, 0.02]),
    hit: () => mix([slash(0.1, 9500, 3400, { q: 1.6 }), 1], [metal(3300, 0.06, { bright: 0.8, tick: 0.2 }), 0.35], [thud(240, 0.07), 0.35]),
    skill: () => mix([blade(2700, 0.4), 0.7], [slash(0.14, 9500, 2400), 0.9, 0.02], [slash(0.14, 9500, 2100), 0.9, 0.1], [slide(420, 110, 0.4, { sway: 0.04, peak: 0.15 }), 0.55, 0.1], [air(0.35, 400, 1500), 0.4, 0.1]),
  },
  /** 大斧 */
  berserker: {
    swing: () => mix([air(0.24, 340, 1500, { q: 1.1 }), 1], [voice(0.16, bend(120, 150, 100), { rough: 0.7, mouth: [600, 1100] }), 0.35]),
    hit: () => mix([slash(0.1, 3400, 700), 0.9], [thud(115, 0.24, { skin: 1.5 }), 1], [metal(520, 0.09), 0.35]),
    /** 雄たけび */
    skill: () => mix([voice(0.75, bend(125, 215, 120, 0.25), { rough: 0.8, mouth: [720, 1250, 2500], fade: 0.55 }), 1], [flame(0.6, { attack: 0.08 }), 0.5], [thud(85, 0.35), 0.5]),
  },
  /** 長銃 */
  sniper: {
    swing: () => shot(0.32, 120),
    hit: () => mix([metal(2100, 0.05, { tick: 1 }), 0.6], [slide(3400, 1500, 0.14, { peak: 0.05 }), 0.3, 0.01], [thud(230, 0.08), 0.6]),
    /** 狙いを定めて */
    cast: () => mix([bell("A6", 0.07, { bright: 0.2 }), 0.7], [bell("A6", 0.07, { bright: 0.2 }), 0.8, 0.09], [metal(1300, 0.03, { tick: 1 }), 0.6, 0.17]),
    skill: () => mix([shot(0.7, 72), 1], [metal(1500, 0.14, { tick: 1 }), 0.4, 0.04], [slide(3800, 900, 0.35, { peak: 0.04 }), 0.25, 0.05]),
  },
  /** 霊を飛ばす */
  summoner: {
    swing: () => mix([slide(330, 620, 0.26, { sway: 0.05 }), 0.7], [air(0.26, 500, 1500, { q: 4 }), 0.6]),
    hit: () => mix([slide(560, 190, 0.24, { sway: 0.06, peak: 0.08 }), 0.7], [air(0.18, 400, 1200, { q: 2.5, peak: 0.1 }), 0.6], [thud(150, 0.12), 0.5]),
    skill: () => mix([thud(80, 0.4), 0.8], [slide(82, 165, 0.7, { sway: 0.03, peak: 0.15 }), 0.6], [air(0.6, 250, 1700, { q: 3, peak: 0.12 }), 0.8], [chord("choir", "A3 C4", 0.4), 0.5], [voice(0.35, bend(90, 130, 80), { mouth: [450, 1000] }), 0.55, 0.14]),
  },
  /** リュート。弾くたびに音が変わる */
  bard: {
    swing: ["A4", "E5", "C5", "G4", "D5"].map((n) => () => mix([string(n, 0.5, 0.9), 1], [slash(0.012, 3000, 1500), 0.25])),
    hit: ["A5", "E6", "C6", "G5", "D6"].map((n) => () => mix([bell(n, 0.22, { bright: 0.3 }), 0.6], [thud(270, 0.09), 0.6])),
    skill: () => mix([run("A3 E4 A4 C5 E5 A5", 0.022, (n) => string(n, 0.9, 1)), 1], [run("E5 G5 A5", 0.11, (n) => string(n, 0.6, 0.9)), 0.8, 0.26], [tone("snare", "A3", 0.2, 0.5), 0.2, 0.26]),
  },
  /** 氷の矢 */
  icemage: {
    swing: () => mix([air(0.2, 2400, 5600, { q: 3 }), 0.7], [bell("G6", 0.2, { bright: 0.65 }), 0.35]),
    hit: () => mix([glass(5, 0.11), 0.9], [slash(0.06, 7600, 3800), 0.6], [thud(260, 0.08), 0.35]),
    /** 凍りついて、砕ける */
    skill: () => mix([glass(14, 0.3, 1500, 4200), 0.6], [air(0.4, 1500, 5200, { peak: 0.75 }), 0.5], [thud(115, 0.24), 0.6], [glass(16, 0.4, 2400, 7600), 1, 0.52], [slash(0.22, 7600, 2200), 0.7, 0.52]),
  },
  /** 長い大槍 */
  guardian: {
    swing: () => mix([air(0.24, 480, 2000, { q: 2, peak: 0.65 }), 1], [metal(310, 0.06), 0.2]),
    hit: () => mix([metal(690, 0.13), 0.7], [thud(120, 0.2), 0.9]),
    skill: () => mix([air(0.26, 700, 4200, { q: 2.4, peak: 0.3 }), 0.9], [metal(620, 0.3, { bright: 0.85 }), 0.8, 0.05], [thud(82, 0.38), 0.9, 0.05], [slash(0.2, 5200, 800), 0.6, 0.05]),
  },

  // ---- 獣
  wolf: {
    swing: () => voice(0.15, bend(150, 210, 130), { rough: 0.75, mouth: [700, 1700] }),
    hit: () => mix([slash(0.03, 5200, 2600), 0.9], [thud(330, 0.06, { skin: 1.5 }), 0.6], [claws(0.09, 6000, 2000), 0.7, 0.02]),
    skill: () => mix([voice(0.34, bend(170, 290, 150), { rough: 0.7, mouth: [800, 1900] }), 0.8], [claws(0.13, 7200, 1700), 1], [claws(0.13, 7800, 1900), 1, 0.16], [thud(190, 0.14), 0.6, 0.16]),
    /** キャンと鳴く */
    fall: () => voice(0.34, bend(430, 780, 300, 0.15), { rough: 0.35, mouth: [900, 2100], fade: 0.35 }),
    drop: () => mix([thud(150, 0.2, { skin: 1.5 }), 1], [air(0.16, 500, 1500, { peak: 0.2 }), 0.5]),
  },
  bear: {
    swing: () => mix([voice(0.24, bend(78, 104, 66), { rough: 0.85, mouth: [380, 850] }), 1], [air(0.24, 280, 1000), 0.5]),
    hit: () => mix([thud(98, 0.26, { skin: 1.2 }), 1], [claws(0.14, 3600, 900), 0.8]),
    skill: () => mix([voice(0.7, bend(82, 138, 70, 0.2), { rough: 0.9, mouth: [480, 1000, 2100], fade: 0.5 }), 1], [thud(60, 0.55, { skin: 1 }), 1, 0.02], [claws(0.24, 4600, 700), 0.8, 0.02], [rubble(8, 0.34), 0.45, 0.08]),
    fall: () => voice(0.62, bend(122, 104, 48, 0.1), { rough: 0.85, mouth: [430, 920], fade: 0.3 }),
    drop: () => mix([thud(62, 0.45, { skin: 0.9 }), 1], [air(0.24, 200, 700, { peak: 0.15 }), 0.35]),
  },
  /** 羽ばたきと、猛禽の爪 */
  griffon: {
    swing: () => mix([air(0.13, 260, 1100, { q: 1, peak: 0.35 }), 0.9], [air(0.13, 300, 1300, { q: 1, peak: 0.35 }), 1, 0.1]),
    hit: () => mix([claws(0.1, 6600, 2300), 0.9], [thud(200, 0.13), 0.7]),
    /** 鳴いて、舞い降りる */
    cast: () => mix([voice(0.38, bend(1150, 1750, 820, 0.2), { rough: 0.35, mouth: [1800, 3300], fade: 0.4 }), 0.7], [air(0.4, 300, 1300, { peak: 0.8 }), 0.5]),
    skill: () => mix([air(0.5, 350, 2800, { q: 0.9, peak: 0.12 }), 1], [claws(0.2, 6600, 1400), 0.8], [thud(92, 0.35), 0.9]),
    fall: () => voice(0.42, bend(1500, 1320, 540, 0.1), { rough: 0.4, mouth: [1700, 3000], fade: 0.3 }),
    drop: () => mix([thud(108, 0.3), 1], [air(0.14, 260, 1100, { q: 1, peak: 0.3 }), 0.5, 0.03], [air(0.14, 260, 900, { q: 1, peak: 0.3 }), 0.35, 0.15]),
  },

  // ---- 魔族
  /** いたずらっぽい声と、小さな火 */
  imp: {
    swing: () => mix([voice(0.12, bend(420, 760, 520, 0.6), { rough: 0.45, mouth: [1200, 2600] }), 0.55], [flame(0.2, { high: 3600 }), 0.8]),
    hit: () => mix([flame(0.2, { high: 5000, attack: 0.003, fade: 0.22 }), 1], [thud(210, 0.12), 0.7]),
    skill: () => mix([blast(0.6, 92), 1], [flame(0.55, { high: 3400, attack: 0.04 }), 0.6, 0.04], [voice(0.3, bend(520, 900, 480, 0.4), { rough: 0.5, mouth: [1300, 2700] }), 0.3, 0.1]),
    fall: () => voice(0.3, bend(900, 1120, 380, 0.15), { rough: 0.5, mouth: [1300, 2700], fade: 0.35 }),
    drop: () => mix([thud(230, 0.12), 1], [flame(0.3, { high: 3000, attack: 0.02 }), 0.4]),
  },
  /** 甘い、すべる音 */
  succubus: {
    swing: () => mix([slide(660, 1320, 0.16, { peak: 0.5 }), 0.7], [air(0.18, 1600, 3800, { q: 2 }), 0.3]),
    hit: () => mix([slide(1500, 760, 0.1, { peak: 0.05 }), 0.6], [bell("C6", 0.24, { bright: 0.25 }), 0.6, 0.02], [thud(280, 0.09), 0.4]),
    skill: () => mix([run("E6 C6 A5 G5 E5 C5", 0.05, (n) => string(n, 0.6, 0.5)), 0.7], [chord("choir", "A4 C5", 0.4), 0.6], [slide(440, 880, 0.5, { sway: 0.03, peak: 0.6 }), 0.4], [bell("E6", 0.6, { bright: 0.3 }), 0.4, 0.3]),
  },
  /** 禍々しい大剣 */
  demonlord: {
    swing: () => mix([air(0.28, 280, 1600, { q: 1 }), 1], [slide(130, 75, 0.26), 0.45], [flame(0.24, { high: 1600 }), 0.35]),
    hit: () => mix([slash(0.22, 3800, 500), 0.9], [thud(84, 0.32, { skin: 1 }), 1], [metal(380, 0.16, { bright: 0.7 }), 0.4]),
    skill: () => mix([chord("choir", "A2 C3 E3", 0.7), 0.7], [blast(0.8, 52), 1], [slash(0.34, 6200, 500), 0.6], [rubble(9, 0.35, 240), 0.45, 0.04], [flame(0.8, { high: 1900, attack: 0.12 }), 0.45, 0.1]),
    fall: () => mix([voice(0.7, bend(190, 250, 66, 0.12), { rough: 0.7, mouth: [760, 1650, 2700], fade: 0.3 }), 1], [chord("choir", "A3 C4 E4", 0.35), 0.6], [slide(659, 110, 0.7, { sway: 0.04, peak: 0.06 }), 0.4]),
    drop: () => mix([thud(54, 0.6, { skin: 1 }), 1], [metal(330, 0.2), 0.35, 0.02], [flame(0.7, { high: 1500, attack: 0.05 }), 0.45, 0.05]),
  },

  // ---- 召喚された石像とボス
  golem: {
    swing: () => grind(0.2, 700),
    hit: () => mix([thud(105, 0.22, { skin: 1.1 }), 1], [rubble(3, 0.1, 300), 0.6, 0.015]),
    fall: () => mix([thud(120, 0.18, { skin: 1.2 }), 0.8], [grind(0.28, 950), 0.7, 0.03]),
    drop: () => mix([thud(78, 0.4, { skin: 1 }), 1], [rubble(12, 0.45, 210), 0.75, 0.01]),
  },
  bossGolem: {
    swing: () => mix([grind(0.4, 480), 1], [air(0.36, 140, 700, { q: 1 }), 0.6]),
    hit: () => mix([thud(48, 0.6, { skin: 1.2 }), 1], [thud(96, 0.3, { skin: 1 }), 0.6], [rubble(9, 0.35, 190), 0.6, 0.03]),
    cast: () => grind(0.35, 900),
    /** 大地割り */
    skill: () => mix([blast(1.3, 40), 1], [thud(66, 0.7, { skin: 1.4 }), 0.8], [rubble(24, 1, 150), 0.8, 0.05], [grind(1.1, 420), 0.6]),
    fall: () => mix([thud(60, 0.5, { skin: 1.2 }), 0.8], [grind(0.8, 700), 0.9], [rubble(10, 0.7, 210), 0.6, 0.06]),
    drop: () => mix([blast(1.4, 36), 1], [rubble(30, 1.2, 145), 0.9, 0.04], [grind(0.9, 380), 0.5]),
  },
  bossDragon: {
    swing: () => mix([voice(0.4, bend(58, 82, 48), { rough: 0.9, mouth: [320, 780, 1500] }), 1], [air(0.36, 160, 900, { q: 1 }), 0.6]),
    hit: () => mix([thud(56, 0.5, { skin: 1.1 }), 1], [claws(0.26, 4200, 600), 0.9]),
    /** 咆哮 */
    cast: () => voice(0.9, bend(64, 132, 56, 0.35), { rough: 0.9, mouth: [420, 950, 2200], attack: 0.08, fade: 0.55 }),
    /** 炎のブレス */
    skill: () => mix([flame(1.7, { high: 3800, low: 500, attack: 0.09, fade: 0.55 }), 1], [flame(1.6, { high: 900, low: 160, attack: 0.05, fade: 0.6 }), 0.8], [blast(0.8, 46), 0.5, 0.05]),
    fall: () => voice(1.15, bend(118, 104, 36, 0.12), { rough: 0.9, mouth: [420, 950, 2200], attack: 0.04, fade: 0.3 }),
    drop: () => mix([thud(40, 0.95, { skin: 1 }), 1], [thud(82, 0.4), 0.6, 0.09], [rubble(12, 0.6, 170), 0.45, 0.06], [air(0.5, 150, 700, { q: 1, peak: 0.15 }), 0.5]),
  },

  // ---- 倒れる音。体つきごと
  /** 鎧がガシャンと鳴る */
  armor: {
    fall: () => mix([metal(540, 0.14, { bright: 0.8 }), 0.55], [slash(0.1, 3600, 700), 0.5], [thud(130, 0.16), 0.6], [slide(523, 175, 0.32, { peak: 0.05 }), 0.45]),
    drop: () => mix([thud(95, 0.3, { skin: 1 }), 1], [scatter(7, 0.26, () => metal(700 + rand() * 1500, 0.05, { bright: 0.8 })), 0.6, 0.01]),
  },
  /** 大柄な体と、重い得物 */
  heavy: {
    fall: () => mix([thud(92, 0.28, { skin: 1.3 }), 0.8], [metal(440, 0.16, { bright: 0.8 }), 0.5], [slide(440, 110, 0.42, { peak: 0.05 }), 0.5]),
    drop: () => mix([thud(58, 0.5, { skin: 1 }), 1], [metal(360, 0.16), 0.4, 0.05], [rubble(6, 0.24, 210), 0.45, 0.02]),
  },
  /** 身軽な服。得物が手から落ちる */
  light: {
    fall: () => mix([slash(0.09, 4200, 1200), 0.55], [thud(210, 0.1), 0.6], [slide(659, 220, 0.27, { peak: 0.06 }), 0.5]),
    drop: () => mix([thud(140, 0.22, { skin: 1.5 }), 1], [thud(430, 0.05, { skin: 1.5 }), 0.4, 0.07], [thud(520, 0.05, { skin: 1.5 }), 0.25, 0.14]),
  },
  /** ローブ。魔力が抜け、杖が転がる */
  robe: {
    fall: () => mix([slide(880, 330, 0.36, { sway: 0.03, peak: 0.06 }), 0.6], [air(0.3, 700, 2400, { peak: 0.15 }), 0.4], [bell("E5", 0.4, { bright: 0.35 }), 0.4], [thud(230, 0.09), 0.4]),
    drop: () => mix([thud(125, 0.22), 0.8], [air(0.22, 500, 1700, { peak: 0.2 }), 0.45], [thud(560, 0.05, { skin: 1.5 }), 0.4, 0.05], [thud(610, 0.05, { skin: 1.5 }), 0.28, 0.12], [thud(640, 0.05, { skin: 1.5 }), 0.18, 0.17]),
  },

  // ---- 全員共通
  all: {
    /** 煙と小さな星になって消える */
    poof: () => mix([air(0.24, 350, 1700, { q: 0.8, peak: 0.12 }), 1], [run("A6 E7", 0.05, (n) => bell(n, 0.25, { bright: 0.3 })), 0.25, 0.03]),
    /** 体力が戻る。上へのぼる、やわらかい鈴 */
    heal: ["A5 E6 A6", "C6 E6 C7", "G5 D6 G6"].map((notes) => () => mix([run(notes, 0.06, (n) => bell(n, 0.45, { bright: 0.28 })), 1], [slide(440, 880, 0.3, { peak: 0.5 }), 0.22], [air(0.35, 2400, 5600, { q: 2, peak: 0.4 }), 0.12])),
  },
};

/** 倒れる音を体つきでそろえるもの */
const BODY = {
  ...Object.fromEntries(["pawn", "knight", "warrior", "paladin", "dragoon", "guardian"].map((id) => [id, "armor"])),
  ...Object.fromEntries(["rook", "king", "berserker"].map((id) => [id, "heavy"])),
  ...Object.fromEntries(["archer", "thief", "ninja", "sniper", "bard"].map((id) => [id, "light"])),
  ...Object.fromEntries(["bishop", "queen", "cleric", "wizard", "summoner", "icemage", "succubus"].map((id) => [id, "robe"])),
};

/**
 * 鳴らす音の名前。ユニット自身の音 → 体つきの音 → 全員共通の音、の順に探す
 * @param {object} made strikes() の結果
 */
export const strikeKey = (made, typeId, part) => [typeId, BODY[typeId], "all"].map((owner) => `${owner}.${part}`).find((key) => made[key]);

// ---------------------------------------------------------------- 仕上げ

/** 役割ごとの大きさ。振る音は控えめに、当たる音とスキルを立てる */
const LOUD = { swing: 0.075, hit: 0.15, cast: 0.13, skill: 0.24, fall: 0.17, drop: 0.13, poof: 0.05, heal: 0.11 };
const BOSS = 1.3;
/** 撃つ音のほうが主役になるもの */
const LEAD = { "sniper.swing": 1.9, "bard.swing": 1.5, "archer.swing": 1.4 };

/**
 * 聞こえる大きさをそろえる。
 * 一番大きい 40ms を、スマホのスピーカーで鳴る高さ（250Hz から上）で測る。
 */
function level(buf, loud) {
  const heard = filter(buf.slice(), "high", at(250));
  const win = Math.round(RATE * 0.04);
  let most = 0;
  for (let i = 0; i < heard.length; i += win / 2) {
    let sum = 0;
    for (let k = i; k < Math.min(i + win, heard.length); k++) sum += heard[k] ** 2;
    most = Math.max(most, sum / win);
  }
  // 低い音ばかりのものは、いくら上げても聞こえない。割れないところで止める
  const gain = Math.min(loud / Math.sqrt(most), 1.4);
  for (let i = 0; i < buf.length; i++) buf[i] = Math.tanh(buf[i] * gain);
  return close(buf);
}

/**
 * すべての音を作る。
 * @returns {Generator<void, Record<string, Float32Array[]>>} "pawn.hit" → 波形（鳴らすたびに順に使う）
 */
export function* strikes() {
  const out = {};
  for (const [typeId, parts] of Object.entries(RECIPES)) {
    for (const [part, recipe] of Object.entries(parts)) {
      const key = `${typeId}.${part}`;
      const loud = LOUD[part] * (typeId.startsWith("boss") ? BOSS : 1) * (LEAD[key] ?? 1);
      out[key] = [];
      for (const make of [recipe].flat()) {
        out[key].push(level(echo(even(make()), part === "swing" ? 0.08 : 0.2), loud));
        yield;
      }
    }
  }
  return out;
}
