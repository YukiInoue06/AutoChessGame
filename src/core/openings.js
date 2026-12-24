/**
 * 作戦。
 *
 * ラン開始時と、決められたラウンドの区切りでひとつずつ選ぶ。
 * 選んだものは積み上がり、そのラン中ずっと効き続ける。
 *
 * 名前だけで効果の見当がつくようにする。
 *   「〜の援軍」 … ユニットが1体加わり、その特性も伸びる
 *   「〜の心得」 … ユニットは増えず、特性だけが伸びる
 *   それ以外     … 効果をそのまま名前にする
 *
 * mods の項目（省略したものは0扱い）:
 *   一度きり（選んだ瞬間に反映）
 *     gold        ゴールド
 *     life        ライフ
 *     level       レベル
 *   ずっと効く（選んだぶんを合算して読む）
 *     income      毎ラウンドの基本収入
 *     winIncome   勝利ボーナス
 *     xpPerRound  ラウンドごとに自動でもらえる経験値
 *     rerollCost  ショップのリロール代（1G未満にはならない）
 *     shopSlots   ショップの枠数
 *     enemyPower  相手の強さの倍率に足す値（-0.06 なら 6% 弱くなる）
 *
 * icon       … 紋章の絵の名前（ui/emblems.js）
 * color      … 紋章の地と、選んだときのカードの色
 * units      … 選んだ時点でもらえるユニット
 * traitBonus … 特性の種類数に下駄をはかせる（{ mage: 1 } なら術士を1種多く数える）
 */

/** 作戦を選べるラウンド。1 はラン開始時 */
export const OPENING_ROUNDS = [1, 6, 12, 18];
/** 1回に提示する候補の数 */
export const OPENING_CHOICES = 3;
/** ラン全体で使える引き直しの回数 */
export const OPENING_REROLLS = 2;

export const OPENINGS = [
  {
    id: "extraLives",
    icon: "heart",
    color: "#d23c50",
    name: "ライフの備え",
    en: "Extra Lives",
    desc: "多く負けられるが、実入りは細くなる。",
    mods: { life: 2, income: -1 },
    effects: ["ライフ +2", "毎ラウンドの収入 -1G"],
  },
  {
    id: "warLoan",
    icon: "coin",
    color: "#e0862a",
    name: "軍資金の前借り",
    en: "War Loan",
    desc: "先に受け取り、あとから少しずつ返す。",
    mods: { gold: 16, income: -1 },
    effects: ["ゴールド +16", "毎ラウンドの収入 -1G"],
  },
  {
    id: "mageAid",
    icon: "bishop",
    color: "#3a8af0",
    name: "術士の援軍",
    en: "Mage Backup",
    desc: "ビショップが加わる。呪文で押す編成に。",
    mods: {},
    units: ["bishop"],
    traitBonus: { mage: 1 },
    effects: ["ビショップ1体", "「術士」を1種多く数える"],
  },
  {
    id: "headStart",
    icon: "levelUp",
    color: "#2aa89a",
    name: "レベルの先取り",
    en: "Head Start",
    desc: "すぐに1体多く出せる。人数で押す。",
    mods: { level: 1, gold: -3 },
    effects: ["レベル +1（出せる人数 +1）", "ゴールド -3"],
  },
  {
    id: "cheapReroll",
    icon: "reroll",
    color: "#8d5cf2",
    name: "リロール割引",
    en: "Cheap Rerolls",
    desc: "引き直しが安くなる。勝つほど稼げる。",
    mods: { rerollCost: -1, winIncome: 2 },
    effects: ["リロール -1G", "勝利ボーナス +2G"],
  },
  {
    id: "swiftAid",
    icon: "knight",
    color: "#4f63e0",
    name: "速攻の援軍",
    en: "Swift Backup",
    desc: "ナイトが加わる。先手を取る編成に。",
    mods: { xpPerRound: 1, gold: 2 },
    units: ["knight"],
    traitBonus: { swift: 1 },
    effects: ["ナイト1体", "「速攻」を1種多く数える", "毎ラウンドの経験値 +1", "ゴールド +2"],
  },

  // ------------------------------------------------ 中盤以降でも噛み合うもの
  {
    id: "chessAid",
    icon: "pawns",
    color: "#7088ac",
    name: "チェスの援軍",
    en: "Chess Backup",
    desc: "ポーンが加わる。そろうほど硬くなる。",
    mods: {},
    units: ["pawn"],
    traitBonus: { chess: 1 },
    effects: ["ポーン1体", "「チェス」を1種多く数える"],
  },
  {
    id: "supportLore",
    icon: "cross",
    color: "#36b06c",
    name: "支援の心得",
    en: "Support Lore",
    desc: "後ろから味方を支える。稼ぎも増える。",
    mods: { income: 1 },
    traitBonus: { support: 1 },
    effects: ["「支援」を1種多く数える", "毎ラウンドの収入 +1G"],
  },
  {
    id: "heavyAid",
    icon: "rook",
    color: "#a8763e",
    name: "重装の援軍",
    en: "Heavy Backup",
    desc: "ルークが加わる。前線の壁を厚くする。",
    mods: {},
    units: ["rook"],
    traitBonus: { heavy: 1 },
    effects: ["ルーク1体", "「重装」を1種多く数える"],
  },
  {
    id: "rangerLore",
    icon: "bow",
    color: "#7aa82c",
    name: "射手の心得",
    en: "Ranger Lore",
    desc: "遠くから撃ち抜く。勝つほど稼げる。",
    mods: { winIncome: 2 },
    traitBonus: { ranger: 1 },
    effects: ["「射手」を1種多く数える", "勝利ボーナス +2G"],
  },
  {
    id: "weakenFoes",
    icon: "chain",
    color: "#94367e",
    name: "敵の弱体化",
    en: "Weaken Foes",
    desc: "このあと戦う相手が、みな少し弱くなる。",
    mods: { enemyPower: -0.06 },
    effects: ["相手の強さ -6%"],
  },
  {
    id: "biggerShop",
    icon: "stall",
    color: "#ea5596",
    name: "ショップの拡張",
    en: "Bigger Shop",
    desc: "品揃えが1つ増えて、選べる幅が広がる。",
    mods: { shopSlots: 1 },
    effects: ["ショップの枠 +1（6枠）"],
  },
];

export const OPENING_BY_ID = Object.fromEntries(OPENINGS.map((o) => [o.id, o]));

/**
 * 候補をランダムに引く。すでに選んだものは出さない。
 * @param {number} n
 * @param {{id:string}[]} taken すでに選んだ作戦
 */
export function drawOpenings(n = OPENING_CHOICES, taken = []) {
  const used = new Set(taken.map((o) => o.id));
  const pool = OPENINGS.filter((o) => !used.has(o.id));
  const out = [];
  while (out.length < n && pool.length) {
    out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  return out;
}

/** そのラウンドが作戦を選べる区切りか */
export const isOpeningRound = (round) => OPENING_ROUNDS.includes(round);
