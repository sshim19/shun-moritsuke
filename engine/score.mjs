/** 1皿の得点（§2.4）。浮動小数は + - * / と sqrt と Math.round だけ。
 *  座標は整数、和は見本の順。Math.pow / exp / sin は使わない。 */
import { SCORE_PARAMS, MARK_GREAT, MARK_OK, GRADES } from "./constants.mjs";
import { getSeason } from "./season.mjs";

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

/** 向きの一致度。4 で一回りの小さいほう。 */
export function angleMatch(a, b) {
  let d = a - b;
  if (d < 0) d = -d;
  d = d % 4;
  if (d > 2) d = 4 - d;
  return d === 0 ? 1 : d === 1 ? 0.6 : 0;
}

/** 見本 m と置いたもの p の組の点（0–1）。0 なら割り当てなし。 */
export function itemValue(sdef, m, p, params = SCORE_PARAMS) {
  let type;
  if (p.t === m.t) type = 1;
  else if (sdef.items[p.t].g === sdef.items[m.t].g) type = params.groupType;
  else return 0;
  const dx = p.x - m.x;
  const dy = p.y - m.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  const u = clamp01((params.R1 - d) / (params.R1 - params.R0));
  if (u <= 0) return 0;
  const w = params.w;
  const pos = (1 - w) * u + w * (u * u * (3 - 2 * u));
  let ang = 1;
  if (p.t === m.t && sdef.items[m.t].oriented) ang = 0.8 + 0.2 * angleMatch(p.a, m.a);
  return type * pos * ang;
}

export function gradeOf(round) {
  for (const g of GRADES) if (round >= g.min) return g.id;
  return "empty";
}

export function markOf(v) {
  if (v >= MARK_GREAT) return "great";
  if (v >= MARK_OK) return "ok";
  if (v > 0) return "tri";
  return "x";
}

/**
 * @param {{K:number, season:string, items:{t,x,y,a}[]}} mihon
 * @param {{t,x,y,a}[]} items 置いた順
 * @returns {{ round:number, grade:string, extras:number, sum:number, marks:{i:number,j:number,v:number,mark:string}[], placedMarks:string[] }}
 */
export function scoreRound(mihon, items, params = SCORE_PARAMS) {
  const sdef = getSeason(mihon.season);
  const K = mihon.items.length;
  const n = items.length;
  // 候補（点が 0 より大きい組だけ）
  const cand = [];
  for (let i = 0; i < K; i++) {
    const row = [];
    for (let j = 0; j < n; j++) {
      const v = itemValue(sdef, mihon.items[i], items[j], params);
      if (v > 0) row.push({ j, v });
    }
    cand.push(row);
  }
  let best = -1;
  let bestPick = null;
  const pick = new Array(K).fill(-1);
  const used = new Array(n).fill(false);
  // 見本の順に、置いた順番が小さいものから。同点は先に見つけたほう（厳密に大きいときだけ更新）。
  const rec = (i, sum) => {
    if (i === K) {
      if (sum > best) {
        best = sum;
        bestPick = pick.slice();
      }
      return;
    }
    const row = cand[i];
    for (let c = 0; c < row.length; c++) {
      const { j, v } = row[c];
      if (used[j]) continue;
      used[j] = true;
      pick[i] = j;
      rec(i + 1, sum + v);
      pick[i] = -1;
      used[j] = false;
    }
    rec(i + 1, sum);
  };
  rec(0, 0);
  const marks = [];
  const placedMarks = new Array(n).fill("x");
  let assigned = 0;
  let sum = 0;
  for (let i = 0; i < K; i++) {
    const j = bestPick[i];
    if (j < 0) {
      marks.push({ i, j: -1, v: 0, mark: "x" });
      continue;
    }
    const v = cand[i].find((c) => c.j === j).v;
    assigned++;
    sum += v;
    const mk = markOf(v);
    marks.push({ i, j, v, mark: mk });
    placedMarks[j] = mk;
  }
  const extras = n - assigned;
  const pen = Math.min(params.extraCap, params.extra * extras);
  let r = Math.round((20 * sum) / K - pen);
  if (r < 0) r = 0;
  if (r > 20) r = 20;
  return { round: r, grade: gradeOf(r), extras, sum, marks, placedMarks };
}

/** 試合の勝敗。同点は最終皿の点、それも同じなら引き分け。a が先なら 1、b なら -1、引き分けは 0。 */
export function outcome(totalA, totalB, lastA, lastB) {
  if (totalA !== totalB) return totalA > totalB ? 1 : -1;
  if (lastA !== lastB) return lastA > lastB ? 1 : -1;
  return 0;
}
