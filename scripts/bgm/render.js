/**
 * BGM を、本物の楽器の録音から作り直す。
 *
 *   1. 音源集を取り込む（CC0。大きいので、時間がかかる）
 *        git clone --depth 1 https://github.com/sgossner/VSCO-2-CE
 *   2. ffmpeg を入れて、次を実行する。曲の名前（title / shop / battle）を省くと、3曲とも作る
 *        node scripts/bgm/render.js <VSCO-2-CE の場所> [曲の名前]
 *
 * できるのは assets/bgm/ の mp3 と src/audio/recordings.js（くり返しの位置など）。
 * 譜面は title.js・shop.js・battle.js、書き方は notation.js、楽器の並びと弾き方は band.js、響きは hall.js。
 * 途中を確かめるときは、曲を1つ選んで、--wav <書き出し先> で圧縮前の波形を、--only horns,violins で一部の楽器だけを書き出せる。
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { Band } from "./band.js";
import { battle } from "./battle.js";
import { Hall, limit, loudness, RATE, rumble, writeWav } from "./hall.js";
import { shop } from "./shop.js";
import { title } from "./title.js";

/**
 * 曲。どれも、頭から bars 小節をくり返す。
 *   mix      … 楽器ごとの音量（dB） / loudness … 仕上がりの音量（LUFS）
 *   intro    … 一度だけ鳴らす前奏 / cues … 前奏のあとに始める小節
 *   seam     … くり返しの継ぎ目を置く小節。前の音の響きが消えたあとにする
 *   resume   … 止めたところから続けるか
 */
const SONGS = { title, shop, battle };

const OUT = fileURLToPath(new URL("../../assets/bgm/", import.meta.url));
const NOTES = fileURLToPath(new URL("../../src/audio/recordings.js", import.meta.url));
/** 頭の音が欠けないように空けておく秒数 */
const LEAD = 0.1;
/** はみ出してはいけない高さ */
const CEILING = 0.84;

const { values, positionals } = parseArgs({ allowPositionals: true, options: { wav: { type: "string" }, only: { type: "string" } } });
const [root, chosen] = positionals;
if (!root || (chosen && !SONGS[chosen])) throw new Error("使い方: node scripts/bgm/render.js <VSCO-2-CE の場所> [title|shop|battle]");

/** 1小節の秒数と、前奏の終わり（くり返す部分の頭） */
const layout = ({ bpm, intro }) => ({ bar: 240 / bpm, start: LEAD + ((intro?.bars ?? 0) * 240) / bpm });

function perform(song) {
  const { bar, start } = layout(song);
  const hall = new Hall(start + (song.bars + song.seam) * bar + 0.5);
  const band = new Band(root, hall, { bpm: song.bpm, lead: LEAD, mix: song.mix, only: values.only?.split(",") });
  const play = (part, from, until = Infinity) => {
    band.shift = from * 16;
    band.until = until * 16;
    for (const _ of part(band));
  };
  const lead = song.intro?.bars ?? 0;
  if (song.intro) play(song.intro.play, 0);
  play(song.play, lead);
  // 終わりから頭へ戻るところを、響きごとつなげて書いておく
  play(song.play, lead + song.bars, song.seam + 0.5);

  // 左右に広げすぎると、スピーカーが1つのスマホで音が痩せる
  hall.ring(1, 0.75);
  rumble(hall.l);
  rumble(hall.r);
  return hall;
}

/** 音量を合わせる。はみ出す山を抑えた分だけ小さくなるので、合うまで少しずつ上げる */
function master({ l, r }, goal) {
  const raw = [l.slice(), r.slice()];
  let gain = 10 ** ((goal - loudness(l, r)) / 20);
  let deepest, now;
  for (let turn = 0; turn < 3; turn++) {
    l.set(raw[0]);
    r.set(raw[1]);
    deepest = limit(l, r, gain, CEILING);
    now = loudness(l, r);
    gain *= 10 ** ((goal - now) / 20);
  }
  return `${now.toFixed(1)} LUFS、いちばん抑えたところ ${(20 * Math.log10(deepest)).toFixed(1)} dB`;
}

for (const name of chosen ? [chosen] : Object.keys(SONGS)) {
  const hall = perform(SONGS[name]);
  const report = values.only ? "音量はそのまま" : master(hall, SONGS[name].loudness);
  const wav = values.wav ?? `${OUT}${name}.wav`;
  mkdirSync(OUT, { recursive: true });
  writeWav(wav, hall.l, hall.r);
  if (values.wav) continue;
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", wav, "-codec:a", "libmp3lame", "-b:a", "160k", "-map_metadata", "-1", `${OUT}${name}.mp3`]);
  rmSync(wav);
  console.log(`${name}.mp3 ${(hall.length / RATE).toFixed(1)} 秒、${(statSync(`${OUT}${name}.mp3`).size / 1024).toFixed(0)} KB、${report}`);
}

if (!values.wav) {
  const round = (x) => +x.toFixed(6);
  const lines = Object.entries(SONGS).map(([name, song]) => {
    const { bar, start } = layout(song);
    const notes = [`start: ${round(start)}`, `loop: [${round(start + song.seam * bar)}, ${round(start + (song.seam + song.bars) * bar)}]`];
    if (song.cues) notes.push(`cues: [${song.cues.map((n) => round(start + n * bar)).join(", ")}]`);
    if (song.resume) notes.push("resume: true");
    return `  ${name}: { ${notes.join(", ")} },`;
  });
  writeFileSync(
    NOTES,
    `/**
 * 録音した曲（assets/bgm）の、どこをどう鳴らすか。scripts/bgm/render.js が書き出すので、手では直さない。
 *
 *   start … 前奏の終わり（なければ曲の頭） / loop … くり返す範囲
 *   cues … 前奏のあとに始める場所。鳴らすたびに順に変える / resume … 止めたところから続ける（位置はどれも秒）
 */

export const RECORDINGS = {
${lines.join("\n")}
};
`,
  );
}
