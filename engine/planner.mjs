/** 「人がどう盛るか」の計画。料理人（AI）とボットが共有する（§8 §11）。
 *  見るのは「見本の札」だけ（人間と同じ情報）。相手の皿は読まない。
 *  計画は、いつ・どのかごから・どこまで運び・何回ちょんと触るか、の列。入力処理はボットと料理人（AI）が通す。 */
import { rngStep, rngGauss } from "./rng.mjs";
import { GRAB_DY, PLATE_CLAMP_R, T_PLACE } from "./constants.mjs";
import { levelOf, minJerkDuration, SPLIT_MEM_MUL, SPLIT_LAND_MUL } from "./levels.mjs";
import { toScreen } from "./layout.mjs";
import { getSeason } from "./season.mjs";

export const TAP_COST = 0.2;
export const TAP_HOLD = 0.08; // 触っている時間

function stream(a) {
  const s = { a };
  s.u = () => {
    const r = rngStep(s.a);
    s.a = r.a;
    return r.value;
  };
  s.g = () => {
    const r = rngGauss(s.a);
    s.a = r.a;
    return r.value;
  };
  return s;
}

/**
 * @param {object} o
 * @param {string} o.level
 * @param {{items:{t,x,y,a}[], K:number, season:string}} o.mihon 見本（人が札から読む情報）
 * @param {object} o.side layout の side（かごと皿の画面位置）
 * @param {boolean} o.split 分割の画面か
 * @param {number} o.state 乱数の状態（uint32）
 * @returns {{ actions: object[], state: number }}
 */
export function planRound({ level, mihon, side, split, state }) {
  const L = levelOf(level);
  const r = stream(state);
  const K = mihon.items.length;
  const memSig = L.sigMem * (1 + 0.05 * (K - 3)) * (split ? SPLIT_MEM_MUL : 1);
  const landSig = (L.sigLand * (split ? SPLIT_LAND_MUL : 1)) / side.plate.scale; // 皿の wu に換算
  const sdef = getSeason(mihon.season);
  // 見る順（シャッフル）
  const order = mihon.items.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(r.u() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  // 両手を使う強さ（片手 1.0 でない）は、できるだけ左右の指を交互に使う順にする
  if (L.overlap < 1) {
    const rest = order.slice();
    const out = [];
    let last = null;
    while (rest.length) {
      let at = rest.findIndex((i) => side.fingerOf(mihon.items[i].t) !== last);
      if (at < 0) at = 0;
      const [i] = rest.splice(at, 1);
      out.push(i);
      last = side.fingerOf(mihon.items[i].t);
    }
    order.splice(0, order.length, ...out);
  }
  const actions = [];
  for (const mi of order) {
    const m = mihon.items[mi];
    // 取り違え
    let t = m.t;
    if (r.u() < L.wrongType) t = (t + 1 + Math.floor(r.u() * 5)) % 6;
    // 見本の読み取り
    const rx = m.x + r.g() * memSig;
    const ry = m.y + r.g() * memSig;
    // 着地（ポインタ位置の誤差）。中心 = ポインタの 30 画面 wu 上
    let tx = Math.round(rx + r.g() * landSig);
    let ty = Math.round(ry + r.g() * landSig);
    // 皿の中にとどめる（人は皿の外には置かない）
    const dd = Math.sqrt(tx * tx + ty * ty);
    if (dd > PLATE_CLAMP_R) {
      tx = Math.round((tx * PLATE_CLAMP_R) / dd);
      ty = Math.round((ty * PLATE_CLAMP_R) / dd);
    }
    // 向き
    let aWant = m.a;
    if (sdef.items[t].oriented) {
      if (sdef.items[m.t].oriented && r.u() < L.wrongAngle) aWant = (aWant + 1 + Math.floor(r.u() * 3)) % 4;
      else if (!sdef.items[m.t].oriented) aWant = Math.floor(r.u() * 4);
    } else aWant = 0;
    const taps = sdef.items[t].oriented ? aWant : 0;
    const finger = side.fingerOf(t);
    const chip = side.chips.find((c) => c.t === t);
    // かごのなかで、皿に近いほうをつまむ（人はそうする）
    const sc = toScreen(side, tx, ty);
    const ccx = chip.x + chip.w / 2;
    const ccy = chip.y + chip.h / 2;
    const vx = sc.x - ccx;
    const vy = sc.y - ccy;
    const vl = Math.sqrt(vx * vx + vy * vy) || 1;
    const grabPt = { x: ccx + (vx / vl) * chip.w * 0.4, y: ccy + (vy / vl) * chip.h * 0.4 };
    const endPt = { x: sc.x, y: sc.y + GRAB_DY };
    const dist = Math.sqrt((endPt.x - grabPt.x) ** 2 + (endPt.y - grabPt.y) ** 2);
    actions.push({ mi, type: t, finger, chip, grabPt, endPt, target: { x: tx, y: ty }, aWant, taps, dist });
  }
  // 時刻を割り当てる。
  //  - 反応してからつかむ。見る（札を読む）のは運びながら。運びは最小躍度で、ピーク速度は v_max 以下。
  //  - 同じ指は、離れるまで次をつかめない。もう片方の指は、前の指が運んでいる間に次をつかんでよい。
  //  - 注意（反応・見る）は 1 つずつ。両手の重なり係数 c を、直列の割合 cs = (c-0.85)/0.15 に直す（片手 1.0 → 1、0.85 → 0）。
  const cs = Math.min(1, Math.max(0, (L.overlap - 0.85) / 0.15));
  const fingerFree = { L: 0, R: 0 };
  let attFree = 0;
  for (const a of actions) {
    const grab = Math.max(attFree + L.react, fingerFree[a.finger]);
    const move = Math.max(minJerkDuration(a.dist, L.vmax), L.glance);
    const rel = grab + move + L.release;
    const tapEnd = rel + a.taps * TAP_COST;
    a.tGrab = grab;
    a.tMove = move;
    a.tRelease = grab + move;
    a.tFree = tapEnd;
    fingerFree[a.finger] = tapEnd;
    const seen = grab + L.glance;
    attFree = seen + cs * (tapEnd - seen);
  }
  return { actions: actions.filter((a) => a.tRelease + L.release <= T_PLACE), all: actions, state: r.a };
}

/** 盛る 8 秒のうちに、ちょんと触り終えられる回数。 */
export function tapsDone(action, level) {
  const L = levelOf(level);
  const start = action.tRelease + L.release;
  if (start + action.taps * TAP_COST <= T_PLACE) return action.taps;
  return Math.max(0, Math.min(action.taps, Math.floor((T_PLACE - start) / TAP_COST)));
}
