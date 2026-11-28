/** 画面の配置（§5.1 フル、§7 分割）。論理 wu、Y は下向き。U1 のテストはここの矩形を検査する。 */
import { VIEW_W, VIEW_H, PLATE_R } from "./constants.mjs";

const R = (x, y, w, h) => ({ x, y, w, h });

function fullSide() {
  const cx = 422;
  const cy = 222;
  const chips = [];
  [56, 154, 252].forEach((y, i) => chips.push({ t: i, ...R(12, y, 96, 94) }));
  [56, 154, 252].forEach((y, i) => chips.push({ t: 3 + i, ...R(736, y, 96, 94) }));
  return {
    id: 0,
    x0: 0,
    w: VIEW_W,
    plate: { cx, cy, r: PLATE_R, drawR: 126, scale: 1 },
    chips,
    mihonCard: { ...R(108, 44, 186, 186), cx: 201, cy: 137, scale: 90 / PLATE_R },
    scoreCard: R(552, 60, 168, 168),
    caption: R(124, 352, 596, 38),
    fingerOf: (t) => (t < 3 ? "L" : "R"),
  };
}

function splitSide(id) {
  const x0 = id === 0 ? 0 : 426;
  const chips = [];
  for (let t = 0; t < 6; t++) chips.push({ t, ...R(x0 + 2 + t * 70, 302, 64, 86) });
  return {
    id,
    x0,
    w: 418,
    plate: { cx: x0 + 209, cy: 186, r: 108, drawR: 112, scale: 0.9 },
    chips,
    mihonCard: { ...R(x0 + 2, 44, 91, 91), cx: x0 + 47.5, cy: 89.5, scale: 43 / PLATE_R },
    scoreCard: R(x0 + 326, 48, 88, 88),
    caption: null,
    fingerOf: (t) => (t < 3 ? "L" : "R"),
  };
}

const FULL = Object.freeze({
  mode: "full",
  hud: R(0, 0, VIEW_W, 44),
  bar: R(0, 40, VIEW_W, 4),
  mute: R(792, 0, 44, 44),
  sides: [fullSide()],
});

const SPLIT = Object.freeze({
  mode: "split",
  hud: R(0, 0, VIEW_W, 44),
  bar: R(0, 40, VIEW_W, 4),
  mute: R(400, 0, 44, 44),
  divider: R(418, 44, 8, VIEW_H - 44),
  sides: [splitSide(0), splitSide(1)],
});

export function layoutFor(mode) {
  return mode === "split" ? SPLIT : FULL;
}

export const SPLIT_X = 422;

export function inRect(r, x, y) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/** 分割: 降りた x で左右を決める。フルは常に 0。 */
export function sideAt(layout, x) {
  if (layout.mode !== "split") return 0;
  return x < SPLIT_X ? 0 : 1;
}

export function chipAt(side, x, y) {
  for (const c of side.chips) if (inRect(c, x, y)) return c.t;
  return -1;
}

export function toPlate(side, sx, sy) {
  const p = side.plate;
  return { x: (sx - p.cx) / p.scale, y: (sy - p.cy) / p.scale };
}

export function toScreen(side, px, py) {
  const p = side.plate;
  return { x: p.cx + px * p.scale, y: p.cy + py * p.scale };
}

/** U1 用: 要素ごとの矩形一覧（HUD にかぶってはいけないもの、44×44 以上のもの、など）。 */
export function elementsOf(layout) {
  const out = [];
  out.push({ name: "mute", ...layout.mute, button: true, hud: true });
  for (const s of layout.sides) {
    for (const c of s.chips) out.push({ name: `chip${s.id}-${c.t}`, x: c.x, y: c.y, w: c.w, h: c.h, button: true });
    out.push({ name: `mihon${s.id}`, ...s.mihonCard, x: s.mihonCard.x, y: s.mihonCard.y, w: s.mihonCard.w, h: s.mihonCard.h });
    out.push({ name: `score${s.id}`, ...s.scoreCard });
    if (s.caption) out.push({ name: `caption${s.id}`, ...s.caption });
  }
  return out;
}
