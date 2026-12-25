/**
 * 音作りの係（Worker）。
 * 攻撃の音を波形にするには時間がかかるので、画面を止めないように裏で行い、できあがったものを返す。
 */

import { strikes } from "./strikes.js";

const making = strikes();
let result;
do result = making.next();
while (!result.done);
// 波形は写さずに手渡す
self.postMessage(result.value, Object.values(result.value).flat().map((wave) => wave.buffer));
