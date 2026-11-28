/** 料理人（AI）。見本だけで置き方を決める。あなたの皿は見ない（引数にない）。
 *  計画は tests のボットと同じ表・同じ計画器（engine/planner.mjs）。
 *  置き方は人と同じ皿の入力処理（plateTick、60Hz）と、指の速さ・接触の制約を通す。 */
import { hashSeed, rngStep } from "./rng.mjs";
import { planRound, TAP_COST, TAP_HOLD } from "./planner.mjs";
import { layoutFor, toScreen } from "./layout.mjs";
import { levelOf, minJerk } from "./levels.mjs";
import { createPlate, plateTick, plateSetActive, plateItems, plateReleaseAll } from "./plate.mjs";
import { normalizeItems } from "./placements.mjs";
import { T_PLACE } from "./constants.mjs";

export function aiStateFor(seed, level, k) {
  return hashSeed(`${seed}:ai:${level}:r${k}`);
}

/** 人と同じ入力経路での接触。つかむ半径は 22wu。離す位置は計画点からの接触ずれ（指先の幅）。 */
export const AI_TOUCH = Object.freeze({
  grabR: 22,
  dropR: 8,
});

const DT = 1 / 60;

function noise(state) {
  const s = { a: state };
  s.u = () => {
    const r = rngStep(s.a);
    s.a = r.a;
    return r.value;
  };
  s.disc = (R) => {
    const rr = Math.sqrt(s.u()) * R;
    const th = s.u() * 6.283185307;
    return { x: rr * Math.cos(th), y: rr * Math.sin(th) };
  };
  return s;
}

/** 計画を、人と同じ 60Hz のポインタ列にする。 */
function makeAiDriver({ level, plan, side, state, grabR = AI_TOUCH.grabR, dropR = AI_TOUCH.dropR }) {
  const L = levelOf(level);
  const nz = noise(state);
  const segs = [];
  for (const a of plan.actions) {
    const d0 = nz.disc(grabR);
    const start = { x: a.grabPt.x + d0.x, y: a.grabPt.y + d0.y };
    start.x = Math.min(a.chip.x + a.chip.w - 2, Math.max(a.chip.x + 2, start.x));
    start.y = Math.min(a.chip.y + a.chip.h - 2, Math.max(a.chip.y + 2, start.y));
    const drop = nz.disc(dropR);
    const end = { x: a.endPt.x + drop.x, y: a.endPt.y + drop.y };
    const id = a.finger === "L" ? 1 : 2;
    segs.push({ kind: "carry", id, start, end, t0: a.tGrab, t1: a.tGrab + a.tMove, tUp: a.tGrab + a.tMove + L.release });
    for (let i = 0; i < a.taps; i++) {
      const t0 = a.tGrab + a.tMove + L.release + (i + 1) * TAP_COST - TAP_HOLD - 0.02;
      const c = toScreen(side, a.target.x, a.target.y);
      const d = nz.disc(grabR * 0.9);
      segs.push({ kind: "tap", id, pos: { x: c.x + d.x, y: c.y + d.y }, t0, t1: t0 + TAP_HOLD });
    }
  }
  const state2 = { downDone: new Set(), upDone: new Set() };
  return {
    events(t) {
      const out = [];
      segs.forEach((s, i) => {
        if (s.kind === "carry") {
          if (t >= s.t0 && !state2.downDone.has(i)) {
            state2.downDone.add(i);
            out.push({ type: "down", id: s.id, x: s.start.x, y: s.start.y });
          } else if (state2.downDone.has(i) && !state2.upDone.has(i)) {
            if (t >= s.tUp) {
              state2.upDone.add(i);
              out.push({ type: "up", id: s.id, x: s.end.x, y: s.end.y });
            } else {
              const u = minJerk((t - s.t0) / (s.t1 - s.t0));
              const x = s.start.x + (s.end.x - s.start.x) * u;
              const y = s.start.y + (s.end.y - s.start.y) * u;
              const jit = u > 0 && u < 1 ? 1 : 0;
              out.push({ type: "move", id: s.id, x: x + jit * (nz.u() * 2 - 1), y: y + jit * (nz.u() * 2 - 1) });
            }
          }
        } else if (s.kind === "tap") {
          if (t >= s.t0 && !state2.downDone.has(i)) {
            state2.downDone.add(i);
            out.push({ type: "down", id: s.id, x: s.pos.x, y: s.pos.y });
          } else if (state2.downDone.has(i) && !state2.upDone.has(i) && t >= s.t1) {
            state2.upDone.add(i);
            out.push({ type: "up", id: s.id, x: s.pos.x, y: s.pos.y });
          }
        }
      });
      return out;
    },
  };
}

/**
 * @param {string} level "novice" | "mid" | "skilled"
 * @param {{items:object[], K:number, season:string}} mihon
 * @param {string} seed 試合のシード文字列
 * @param {number} k 皿番号
 * @returns {{t:number,x:number,y:number,a:number}[]}
 */
export function aiPlace(level, mihon, seed, k, touch = AI_TOUCH) {
  const side = layoutFor("full").sides[0];
  const plan = planRound({ level, mihon, side, split: false, state: aiStateFor(seed, level, k) });
  const plate = createPlate({ side, season: mihon.season });
  plateSetActive(plate, true);
  const drv = makeAiDriver({
    level,
    plan,
    side,
    state: aiStateFor(seed, level, k) ^ 0x9e3779b9,
    grabR: touch.grabR,
    dropR: touch.dropR,
  });
  const n = Math.round(T_PLACE / DT);
  for (let f = 0; f < n; f++) plateTick(plate, drv.events(f * DT), DT);
  plateReleaseAll(plate);
  plateSetActive(plate, false);
  return normalizeItems(mihon.season, plateItems(plate)).slice(0, 10);
}
