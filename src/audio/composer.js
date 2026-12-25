/**
 * 曲作りの係（Worker）。
 * 曲を1本の波形にするには数秒かかるので、画面を止めないように裏で行う。
 * 曲の名前を受け取り、できあがった波形を返す。
 */

import { SONGS } from "./score.js";

self.onmessage = ({ data: name }) => {
  const making = SONGS[name]();
  let result;
  do result = making.next();
  while (!result.done);
  const song = result.value;
  const waves = [song.intro, song.body].filter(Boolean).flatMap((w) => [w.l.buffer, w.r.buffer]);
  self.postMessage({ name, song }, waves);
};
