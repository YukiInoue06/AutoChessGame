/**
 * 音作りの係（Worker）。
 * 曲と攻撃の音を波形にするには数秒かかるので、画面を止めないように裏で行う。
 * 名前（works.js）を受け取り、できあがったものを返す。
 */

import { WORKS, wavesOf } from "./works.js";

self.onmessage = ({ data: name }) => {
  const making = WORKS[name]();
  let result;
  do result = making.next();
  while (!result.done);
  self.postMessage({ name, made: result.value }, wavesOf(result.value));
};
