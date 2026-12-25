/**
 * チュートリアルの進行。本番と同じ画面を使い、いま何をしてもらうかを案内役（ui/coach.js）に渡す。
 *
 * 手順は「何番目か」ではなく、いまの画面と持っているコマから決める。
 * 途中で負けてやり直しになっても、案内が先へ進みすぎたり止まったりしない。
 */

import { Phase } from "./core/game.js";
import { FRAGILE, FRIEND, MERGED, SHARED_TRAIT } from "./core/tutorial.js";
import { PLAYER_ROWS, SIZE } from "./core/board.js";
import { TRAITS } from "./core/traits.js";
import { UNIT_TYPES } from "./core/units.js";
import { Coach } from "./ui/coach.js";

const nameOf = (id) => `<b>${UNIT_TYPES[id].name}</b>`;
/** 見出し（ラウンド 1 や BATTLE!）が消えるまで待つ時間 */
const AFTER_TITLE = 1250;
const row = (r) => Array.from({ length: SIZE }, (_, c) => ({ c, r }));

/**
 * @param {{game:object, hud:object, stage:object, placement:object, viewOf:(typeId:string)=>object,
 *   phase:()=>string, busy:()=>boolean, onQuit:()=>void}} ctx
 */
export function startTutorial({ game, hud, stage, placement, viewOf, phase, busy, onQuit }) {
  hud.toggleTraits(false);
  const coach = new Coach({ face: hud.face("king"), onQuit });
  const $ = (q) => document.querySelector(q);
  const $$ = (q) => [...document.querySelectorAll(q)];
  let sawTraits = false;

  /**
   * そのコマを買ってもらう手順。押すのは、広い画面ならカード全体、狭い画面なら「雇う」ボタン。
   * どのコマの話か分かるように、カードはどちらでも見せておく。
   */
  const buying = (ids) => {
    const cards = () => $$("#shopSlots .card[data-slot]").filter((card) => ids().includes(card.dataset.id));
    return {
      targets: () => cards().map((card) => card.querySelector('[data-act="buy"]') ?? card),
      look: cards,
    };
  };
  const buyWord = () => (hud.isNarrow ? "「雇う」" : "カード");

  function shopStep() {
    const owned = game.roster;
    const door = () => $$('#overlayPanel [data-act="close"]');
    if (game.round === 1) {
      if (!owned.length)
        return {
          id: "hire",
          title: "コマを雇おう",
          text: `ゴールドを払って、いっしょに戦うコマを雇います。まずは${nameOf(MERGED)}の${buyWord()}を押してください。`,
          ...buying(() => [MERGED]),
        };
      if (owned.length < game.maxUnits)
        return {
          id: "hireMore",
          title: "盤に出せる数はレベルと同じ",
          text: `いまは<b>レベル${game.level}</b>なので${game.maxUnits}体まで。残りの2体も雇いましょう。`,
          ...buying(() => game.shop),
        };
      return { id: "toBoard", title: "そろいました", text: "雇ったコマを、盤に並べに行きましょう。", targets: door };
    }
    if (!owned.some((u) => u.typeId === MERGED && u.star > 1))
      return {
        id: "merge",
        title: "3体そろうと★アップ",
        text: `同じコマが3体そろうと、合体して強くなります。${nameOf(MERGED)}をあと2体、雇いましょう。`,
        ...buying(() => [MERGED]),
      };
    if (game.level < 4)
      return {
        id: "level",
        title: "レベルを上げよう",
        text: `レベルが上がると、盤に出せるコマが1体ふえます。<b>経験値を買う</b>を押しましょう。`,
        targets: () => $$('#overlayPanel [data-act="xp"]'),
      };
    if (!owned.some((u) => u.typeId === FRIEND))
      return {
        id: "friend",
        title: "仲間をそろえよう",
        text: `${nameOf(FRIEND)}は、戦士と同じ<b>${TRAITS[SHARED_TRAIT].name}</b>。仲間を盤にそろえると<b>特性</b>が発動します。`,
        ...buying(() => [FRIEND]),
      };
    return {
      id: "backToBoard",
      title: "盤へもどろう",
      text: "ほしいコマが無いときは、<b>リロール</b>で品揃えを引き直せます。",
      targets: door,
      look: () => $$('#overlayPanel [data-act="reroll"]'),
    };
  }

  function prepStep() {
    const start = () => [$("#btnStart")];
    if (game.round === 1) {
      const weak = game.squad.find((u) => u.typeId === FRAGILE);
      if (weak && weak.tile.r !== PLAYER_ROWS[0]) {
        const picked = placement.picked?.squadEntry === weak;
        return picked
          ? {
              id: "drop",
              title: "置きたいマスを押そう",
              text: "敵から遠い、<b>手前の列</b>のどこかへ下げましょう。",
              targets: () => [stage.tilesRect(row(PLAYER_ROWS[0]))],
            }
          : {
              id: "pick",
              title: "コマを並べよう",
              text: `${nameOf(FRAGILE)}は打たれ弱いのに、いちばん前にいます。押して選びましょう。`,
              targets: () => {
                const view = viewOf(FRAGILE);
                return view ? [stage.tilesRect([view.unit.tile], view.height * 0.85)] : [];
              },
              delay: AFTER_TITLE,
            };
      }
      return {
        id: "start",
        title: "バトル開始",
        text: "準備はこれだけ。コマは自分で動いて戦うので、あとは見守ります。",
        targets: start,
      };
    }
    if (!sawTraits) {
      const list = $("#traits");
      if (list.hidden)
        return {
          id: "traits",
          title: "特性を見てみよう",
          text: "<b>「特性」</b>を押すと、盤のコマで発動している特性が出ます。",
          targets: () => [$("#btnTraits")],
        };
      const { name, tiers } = TRAITS[SHARED_TRAIT];
      return {
        id: "traitList",
        title: `「${name}」が発動中`,
        text: `${tiers[0].need}種そろったので、${name}のコマは<b>${tiers[0].text}</b>。数字は「いまの種類数／次の段階」です。`,
        look: () => [list],
        next: "次へ",
        onNext: () => {
          sawTraits = true;
          hud.toggleTraits(false);
        },
      };
    }
    return {
      id: "start2",
      title: "最後のバトル",
      text: "並べかえてもかまいません。よければ<b>バトル開始</b>を押しましょう。",
      targets: start,
      free: () => [stage.tilesRect([...PLAYER_ROWS.flatMap(row), ...row(-1)], 0.6)],
    };
  }

  function resultStep() {
    const win = $("#overlayPanel .lettering")?.dataset.tone === "win";
    return win
      ? {
          id: "income",
          title: "ゴールドが入りました",
          text: "ラウンドが終わるたびに入り、勝つと多くなります。<b>ショップ</b>で仲間を強くしましょう。",
          targets: () => $$('#overlayPanel [data-act="shop"]'),
          look: () => $$("#overlayPanel .income").slice(0, 1),
        }
      : {
          id: "again",
          title: "もう一度やってみよう",
          text: "負けるとライフが1つ減り、同じラウンドをもう一度戦います。相手を少し弱くしておきました。",
          targets: () => $$('#overlayPanel [data-act="next"]'),
        };
  }

  const battleStep = () =>
    game.round === 1
      ? {
          id: "mana",
          title: "マナがたまるとスキル",
          text: "戦うほど頭の上の<b>青いバー</b>がのび、いっぱいになると<b>スキル</b>を放ちます。",
          passive: true,
          delay: AFTER_TITLE,
        }
      : {
          id: "speed",
          title: "速さも変えられます",
          text: `<b>「${$("#btnSpeed").textContent.trim()}」</b>を押すたびに、戦いの速さが変わります。`,
          targets: () => [$("#btnSpeed")],
          passive: true,
          delay: AFTER_TITLE,
        };

  /** いまの画面に合う手順。演出の途中など、案内することが無いときは null */
  function pick() {
    if (!$("#overlay").hidden) {
      if ($("#shopSlots")) return shopStep();
      if ($("#overlayPanel .income")) return resultStep();
      return null;
    }
    if (phase() === Phase.PREP && !busy()) return prepStep();
    if (phase() === Phase.BATTLE) return battleStep();
    return null;
  }

  return {
    /** 毎フレーム呼ぶ */
    update() {
      coach.show(pick());
      coach.update();
    },
    stop: () => coach.dispose(),
  };
}
