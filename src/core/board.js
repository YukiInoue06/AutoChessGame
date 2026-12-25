/**
 * 8x8 のチェス盤ロジック。
 *
 * 座標系: col = 0..7 (左→右 / +X), row = 0..7 (手前→奥 / +Z)
 *  - プレイヤー陣地: row 0,1,2  （カメラ手前）
 *  - 敵陣地:         row 5,6,7
 *  - プレイヤーの「前方」は +row、敵の「前方」は -row
 */

import { MoveKind } from "./units.js";

export const SIZE = 8;
export const PLAYER_ROWS = [0, 1, 2];
export const ENEMY_ROWS = [5, 6, 7];

/**
 * ベンチ（控え）の行。盤の外側（手前）にぶら下がる仮想の1列で、
 * ここに居るユニットは戦闘に参加しない。
 * 盤内判定 inBounds は r >= 0 なので、経路探索がここへ入ってくることはない。
 */
export const BENCH_ROW = -1;
export const BENCH_SIZE = SIZE;
export const BENCH_TILES = Array.from({ length: BENCH_SIZE }, (_, c) => ({
  c,
  r: BENCH_ROW,
}));

export const isBenchTile = (tile) => tile?.r === BENCH_ROW;

export const inBounds = (c, r) => c >= 0 && c < SIZE && r >= 0 && r < SIZE;
export const key = (c, r) => r * SIZE + c;
export const fromKey = (k) => ({ c: k % SIZE, r: Math.floor(k / SIZE) });

/*
 * コマの占める範囲。普通のコマは1マスで {c, r}、ボスのような大きなコマは
 * {c, r, size} と書き、(c, r) から +c・+r の向きへ size×size マスを占める。
 */

/** その範囲が (c, r) のマスを占めているか */
export const covers = (area, c, r) => {
  const n = area.size ?? 1;
  return c >= area.c && c < area.c + n && r >= area.r && r < area.r + n;
};

/** 範囲が占めるマスの一覧 */
export const cellsOf = ({ c, r, size = 1 }) =>
  Array.from({ length: size * size }, (_, i) => ({ c: c + (i % size), r: r + Math.floor(i / size) }));

/** 1つの軸で見た、2つの範囲のあいだ。重なっていれば 0、b が先なら正 */
const gap = (a, an, b, bn) => (b >= a + an ? b - (a + an - 1) : a >= b + bn ? b + bn - 1 - a : 0);

/** a から見た b の向き。各軸 -1 / 0 / 1 */
export const dirTo = (a, b) => ({
  dc: Math.sign(gap(a.c, a.size ?? 1, b.c, b.size ?? 1)),
  dr: Math.sign(gap(a.r, a.size ?? 1, b.r, b.size ?? 1)),
});

/**
 * キング距離（斜めも1として数える）。射程判定に使う。
 * 大きなコマは、占めるマスのうち相手にいちばん近いマスから測る。
 * なので、どのマスに隣り合っても攻撃が届き、向こうもどのマスからでも攻撃できる。
 */
export const chebyshev = (a, b) =>
  Math.max(
    Math.abs(gap(a.c, a.size ?? 1, b.c, b.size ?? 1)),
    Math.abs(gap(a.r, a.size ?? 1, b.r, b.size ?? 1)),
  );

/** マス名（a1 〜 h8）。ログ表示用 */
export const tileName = (t) =>
  isBenchTile(t) ? `控え${t.c + 1}` : "abcdefgh"[t.c] + (t.r + 1);

/** 自陣（配置可能エリア）判定 */
export const isDeployZone = (team, r) =>
  team === "player" ? PLAYER_ROWS.includes(r) : ENEMY_ROWS.includes(r);

/**
 * 1手で到達できるマスを列挙する。
 * @param {{c:number,r:number}} from
 * @param {object} move ユニット定義の move
 * @param {(c:number,r:number)=>boolean} isBlocked 他コマが居るか
 * @param {number} forward +1 / -1
 * @returns {{c:number,r:number}[]}
 */
export function movesFrom(from, move, isBlocked, forward = 1) {
  const out = [];

  if (move.kind === MoveKind.SLIDE) {
    for (const [dc, dr] of move.dirs) {
      for (let step = 1; step <= move.distance; step++) {
        const c = from.c + dc * step;
        const r = from.r + dr * step;
        if (!inBounds(c, r)) break;
        if (isBlocked(c, r)) break; // 味方・敵どちらでも滑走は止まる
        out.push({ c, r });
      }
    }
    return out;
  }

  // STEP / JUMP は 1 オフセットぶん
  for (const [dc, drRaw] of move.dirs) {
    // forwardBias が有効なコマ（ポーン）は自陣の向きに合わせて前後を反転する
    const dr = move.forwardBias ? drRaw * forward : drRaw;
    const c = from.c + dc;
    const r = from.r + dr;
    if (!inBounds(c, r)) continue;
    if (isBlocked(c, r)) continue;
    if (move.kind === MoveKind.STEP && !isStraightPathClear(from, { c, r }, isBlocked)) continue;
    out.push({ c, r });
  }
  return out;
}

/** STEP は距離1なので実質チェック不要だが、将来 distance>1 の STEP に備える */
function isStraightPathClear(from, to, isBlocked) {
  const dc = Math.sign(to.c - from.c);
  const dr = Math.sign(to.r - from.r);
  const steps = Math.max(Math.abs(to.c - from.c), Math.abs(to.r - from.r));
  for (let i = 1; i < steps; i++) {
    if (isBlocked(from.c + dc * i, from.r + dr * i)) return false;
  }
  return true;
}

/**
 * いちばん少ない手数で、どれかの敵を「射程内」に入れる道を探し、最初の1手を返す。
 * どの敵にも届かないなら、いちばん近づける1手を返す（それも無ければ step は null）。
 *
 * 手数の合計が1手ごとに必ず減るので、盤面が変わらないかぎり、同じところを往復することはない。
 *
 * @param {{c:number,r:number,size?:number}} start 大きなコマは、体ごと入れる場所だけを通る
 * @param {{c:number,r:number,size?:number}[]} goals 敵ユニットのいる範囲
 * @param {number} range 攻撃射程（Chebyshev）
 * @param {{move:object, cost:number}[]} moves 使える動き方と、それを何手と数えるか
 * @param {(c:number,r:number)=>boolean} occupied 盤面の占有判定（start は false 扱いで渡すこと）
 * @param {number} forward
 * @returns {{step: {c:number,r:number}|null, arrives: boolean}} arrives … その道で射程内に入れるか
 */
export function stepToward(start, goals, range, moves, occupied, forward = 1) {
  const size = start.size ?? 1;
  const isBlocked =
    size === 1
      ? occupied
      : (c, r) => cellsOf({ c, r, size }).some((t) => !inBounds(t.c, t.r) || occupied(t.c, t.r));
  const distance = ({ c, r }) => Math.min(...goals.map((goal) => chebyshev({ c, r, size }, goal)));

  let best = null;
  let bestDist = distance(start);
  const done = new Set();
  /** 手数 -> その手数で着けるマスと、そこへ向かう最初の1手 */
  const reached = [[{ at: start, step: null }]];

  for (let cost = 0; cost < reached.length; cost++) {
    for (const { at, step } of reached[cost] ?? []) {
      const k = key(at.c, at.r);
      if (done.has(k)) continue;
      done.add(k);

      if (step) {
        const d = distance(at);
        if (d <= range) return { step, arrives: true };
        if (d < bestDist) {
          bestDist = d;
          best = step;
        }
      }
      for (const way of moves) {
        for (const next of movesFrom(at, way.move, isBlocked, forward)) {
          if (!done.has(key(next.c, next.r))) (reached[cost + way.cost] ??= []).push({ at: next, step: step ?? next });
        }
      }
    }
  }
  return { step: best, arrives: false };
}

/** 盤面のマス一覧 */
export function allTiles() {
  const tiles = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) tiles.push({ c, r });
  return tiles;
}

/** 盤の色（true = 明るいマス）。チェス標準では a1 が暗いマス */
export const isLightTile = (c, r) => (c + r) % 2 === 1;
