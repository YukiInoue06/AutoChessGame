/**
 * 戦闘の曲を、本物の楽器の録音から作り直す。
 *
 *   1. 音源集を取り込む（CC0。大きいので、時間がかかる）
 *        git clone --depth 1 https://github.com/sgossner/VSCO-2-CE
 *   2. ffmpeg を入れて、次を実行する
 *        node scripts/bgm/render.js <VSCO-2-CE の場所>
 *
 * できるのは assets/bgm/battle.mp3 と src/audio/recordings.js（くり返しの位置など）。
 *曲は battle.js、楽器の並びと弾き方は band.js、響きは hall.js。
 * 途中を確かめるときは、--wav <書き出し先> で圧縮前の波形を、--only horns,violins で一部の楽器だけを書き出せる。
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { Band } from "./band.js";
import { BARS, body, BPM, CUES, intro, INTRO_BARS, MIX } from "./battle.js";
import { Hall, limit, loudness, RATE, rumble, writeWav } from "./hall.js";

const OUT = fileURLToPath(new URL("../../assets/bgm/", import.meta.url));
const NOTES = fileURLToPath(new URL("../../src/audio/recordings.js", import.meta.url));
/** 頭の音が欠けないように空けておく秒数 */
const LEAD = 0.1;
/** くり返しの継ぎ目を置く小節。前奏の響きが消えたあとで、シンバルが鳴るところにする */
const SEAM = 4;
/** 仕上がりの音量（LUFS）と、はみ出してはいけない高さ */
const LOUDNESS = -14.5;
const CEILING = 0.84;

const { values, positionals } = parseArgs({ allowPositionals: true, options: { wav: { type: "string" }, only: { type: "string" } } });
const [root] = positionals;
if (!root) throw new Error("使い方: node scripts/bgm/render.js <VSCO-2-CE の場所>");

const bar = (60 / BPM) * 4;
const start = LEAD + INTRO_BARS * bar;
const hall = new Hall(start + (BARS + SEAM) * bar + 0.5);
const band = new Band(root, hall, { bpm: BPM, lead: LEAD, mix: MIX, only: values.only?.split(",") });
const play = (part, from, until = Infinity) => {
  band.shift = from * 16;
  band.until = until * 16;
  for (const _ of part(band));
};
play(intro, 0);
play(body, INTRO_BARS);
// 終わりから頭へ戻るところを、響きごとつなげて書いておく
play(body, INTRO_BARS + BARS, SEAM + 0.5);

hall.ring(1, 0.75);
rumble(hall.l);
rumble(hall.r);
const { l, r } = hall;
if (!values.only) {
  // 抑えた分だけ小さくなるので、合うまで少しずつ上げる
  const raw = [l.slice(), r.slice()];
  let gain = 10 ** ((LOUDNESS - loudness(l, r)) / 20);
  for (let turn = 0; turn < 3; turn++) {
    l.set(raw[0]);
    r.set(raw[1]);
    const deepest = limit(l, r, gain, CEILING);
    const now = loudness(l, r);
    console.log(`音量 ${now.toFixed(2)} LUFS、いちばん抑えたところ ${(20 * Math.log10(deepest)).toFixed(1)} dB`);
    gain *= 10 ** ((LOUDNESS - now) / 20);
  }
}

if (values.wav) writeWav(values.wav, l, r);
else {
  mkdirSync(OUT, { recursive: true });
  const wav = `${OUT}battle.wav`;
  writeWav(wav, l, r);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", wav, "-codec:a", "libmp3lame", "-b:a", "160k", "-map_metadata", "-1", `${OUT}battle.mp3`]);
  rmSync(wav);
  const round = (x) => +x.toFixed(6);
  writeFileSync(
    NOTES,
    `/**
 * 録音した曲（assets/bgm）の、どこをどう鳴らすか。scripts/bgm/render.js が書き出すので、手では直さない。
 *
 *   intro … 前奏の終わり / loop … くり返す範囲 / cues … 前奏のあとに始める場所。鳴らすたびに順に変える（どれも秒）
 */

export const RECORDINGS = {
  battle: { intro: ${round(start)}, loop: [${round(start + SEAM * bar)}, ${round(start + (SEAM + BARS) * bar)}], cues: [${CUES.map((n) => round(start + n * bar)).join(", ")}] },
};
`,
  );
  console.log(`battle.mp3 ${(statSync(`${OUT}battle.mp3`).size / 1024).toFixed(0)} KB、${(l.length / RATE).toFixed(1)} 秒`);
}
