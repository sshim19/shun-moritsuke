/** 置き方の標準形と検証（契約。DESIGN.md §13）。 */
import { MAX_ITEMS, PLATE_R } from "./constants.mjs";
import { getSeason } from "./season.mjs";
import { scoreRound } from "./score.mjs";

export const LIMITS = Object.freeze({
  maxItems: MAX_ITEMS,
  plateR: PLATE_R,
  types: 6,
  orients: 4,
});

/** 例: "3|2,-31,40,0;0,12,-8,2"。置いた順に t,x,y,a を ; でつなぎ、皿番号を前に付ける。 */
export function canonicalize(r, items) {
  const body = (items || []).map((it) => `${it.t},${it.x},${it.y},${it.a}`).join(";");
  return `${r}|${body}`;
}

const KEYS = ["t", "x", "y", "a"];

/** @returns {{ok:true}|{ok:false, reason:string}} */
export function validatePlacements(season, items) {
  if (!Array.isArray(items)) return { ok: false, reason: "not-array" };
  if (items.length > LIMITS.maxItems) return { ok: false, reason: "too-many" };
  let sdef;
  try {
    sdef = getSeason(season);
  } catch {
    return { ok: false, reason: "season" };
  }
  for (const it of items) {
    if (it === null || typeof it !== "object" || Array.isArray(it)) return { ok: false, reason: "item-type" };
    const keys = Object.keys(it);
    if (keys.length !== 4 || !KEYS.every((k) => keys.includes(k))) return { ok: false, reason: "item-keys" };
    for (const k of KEYS) if (!Number.isInteger(it[k])) return { ok: false, reason: "not-integer" };
    if (it.t < 0 || it.t >= LIMITS.types) return { ok: false, reason: "type-range" };
    if (it.a < 0 || it.a >= LIMITS.orients) return { ok: false, reason: "angle-range" };
    if (Math.abs(it.x) > LIMITS.plateR || Math.abs(it.y) > LIMITS.plateR) return { ok: false, reason: "out-of-plate" };
    if (Math.sqrt(it.x * it.x + it.y * it.y) > LIMITS.plateR) return { ok: false, reason: "out-of-plate" };
    if (!sdef.items[it.t].oriented && it.a !== 0) return { ok: false, reason: "angle-unoriented" };
  }
  return { ok: true };
}

/** 向きなしの a を 0 に直し、整数にそろえた写し。 */
export function normalizeItems(season, items) {
  const sdef = getSeason(season);
  return items.map((it) => ({
    t: it.t,
    x: Math.round(it.x),
    y: Math.round(it.y),
    a: sdef.items[it.t].oriented ? ((Math.round(it.a) % 4) + 4) % 4 : 0,
  }));
}

export { scoreRound };
