/** 見本の生成。mihonFor(seed, season, k) だけで作る（通信なし）。
 *  乱数は rngStep の状態を引き回す。三角関数は文字どおりの表（trig-table.mjs）だけ。 */
import { hashSeed, rngStep } from "./rng.mjs";
import { KS, MIHON_R, MIHON_MIN_DIST } from "./constants.mjs";
import { getSeason } from "./season.mjs";
import { cosDeg, sinDeg } from "./trig-table.mjs";

function mk(seedStr) {
  let a = hashSeed(seedStr);
  const next = () => {
    const s = rngStep(a);
    a = s.a;
    return s.value;
  };
  return next;
}

const rot = (p, deg) => {
  const c = cosDeg(deg);
  const s = sinDeg(deg);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
};

function ringPoints(K, R, withCenter) {
  const pts = [];
  const n = withCenter ? K - 1 : K;
  for (let j = 0; j < n; j++) {
    const deg = Math.floor((360 * j) / n);
    pts.push({ x: R * cosDeg(deg), y: R * sinDeg(deg) });
  }
  if (withCenter) pts.push({ x: 0, y: 0 });
  return pts;
}

function zigzagPoints(K) {
  const step = K >= 6 ? 28 : 38;
  const off = 24;
  const pts = [];
  for (let i = 0; i < K; i++) {
    pts.push({ x: (i - (K - 1) / 2) * step, y: i % 2 ? off : -off });
  }
  return pts;
}

function clusterPoints(K) {
  const a = Math.ceil(K / 2);
  const b = K - a;
  const cl = (n, cx) => {
    const out = [];
    if (n === 1) return [{ x: cx, y: 0 }];
    if (n === 2) return [{ x: cx, y: -24 }, { x: cx, y: 24 }];
    const R = n === 3 ? 30 : 34;
    for (let j = 0; j < n; j++) {
      const deg = Math.floor((360 * j) / n) + (n === 4 ? 45 : 90);
      out.push({ x: cx + R * cosDeg(deg), y: R * sinDeg(deg) });
    }
    return out;
  };
  return [...cl(a, -60), ...cl(b, 60)];
}

function trianglePoints(K) {
  const rows = [];
  let left = K;
  let n = 1;
  while (left > 0) {
    const take = Math.min(n, left);
    rows.push(take);
    left -= take;
    n++;
  }
  // 7 個のとき 1,2,3,1 になる。見た目のため最後の行を 1 個にそろえる。
  const pts = [];
  rows.forEach((cnt, ri) => {
    for (let c = 0; c < cnt; c++) {
      pts.push({ x: (c - (cnt - 1) / 2) * 56, y: ri * 48 });
    }
  });
  return pts;
}

function fanPoints(K) {
  const n1 = Math.floor(K / 2);
  const n2 = K - n1;
  const arc = (n, R) => {
    const out = [];
    for (let j = 0; j < n; j++) {
      const deg = n === 1 ? 0 : -60 + Math.floor((120 * j) / (n - 1));
      out.push({ x: R * cosDeg(deg), y: R * sinDeg(deg) });
    }
    return out;
  };
  return [...arc(n1, 46), ...arc(n2, 96)];
}

const PATTERNS = [
  (K, r) => ringPoints(K, 62 + Math.floor(r() * 20), K >= 5 && r() < 0.5),
  (K) => zigzagPoints(K),
  (K) => clusterPoints(K),
  (K) => trianglePoints(K),
  (K) => fanPoints(K),
];
export const PATTERN_NAMES = ["ring", "flow", "clusters", "triangle", "fan"];

function centered(pts) {
  let sx = 0;
  let sy = 0;
  for (const p of pts) {
    sx += p.x;
    sy += p.y;
  }
  const cx = sx / pts.length;
  const cy = sy / pts.length;
  return pts.map((p) => ({ x: p.x - cx, y: p.y - cy }));
}

function valid(pts) {
  for (let i = 0; i < pts.length; i++) {
    const d = Math.sqrt(pts[i].x * pts[i].x + pts[i].y * pts[i].y);
    if (d > MIHON_R) return false;
    for (let j = i + 1; j < pts.length; j++) {
      const dx = pts[i].x - pts[j].x;
      const dy = pts[i].y - pts[j].y;
      if (Math.sqrt(dx * dx + dy * dy) < MIHON_MIN_DIST) return false;
    }
  }
  return true;
}

function positions(K, r) {
  // 型の選び方に重み（中央に点が寄る「流れ」「三角」は少なめ）
  const pick = Math.floor(r() * 12);
  const first = pick < 3 ? 0 : pick < 6 ? 2 : pick < 9 ? 4 : pick < 10 ? 1 : 3;
  for (let tries = 0; tries < PATTERNS.length; tries++) {
    const pi = (first + tries) % PATTERNS.length;
    let pts = centered(PATTERNS[pi](K, r));
    const rotDeg = 15 * Math.floor(r() * 24);
    pts = pts.map((p) => rot(p, rotDeg));
    const flip = r() < 0.5;
    if (flip) pts = pts.map((p) => ({ x: -p.x, y: p.y }));
    pts = pts.map((p) => ({
      x: Math.round(p.x + (r() * 2 - 1) * 6),
      y: Math.round(p.y + (r() * 2 - 1) * 6),
    }));
    if (valid(pts)) return { pts, pattern: PATTERN_NAMES[pi] };
  }
  const pts = ringPoints(K, 72, K >= 7).map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
  return { pts, pattern: "ring" };
}

/**
 * @param {string} seed 例 "shun-moritsuke:0a1b2c3d"
 * @param {string} season "spring" など
 * @param {number} k 皿番号 0..3
 * @returns {{ K: number, season: string, k: number, pattern: string, items: {t:number,x:number,y:number,a:number}[] }}
 */
export function mihonFor(seed, season, k) {
  const sdef = getSeason(season);
  const K = KS[k];
  const r = mk(`${seed}:r${k}`);
  const { pts, pattern } = positions(K, r);
  // 食材: 6 種をシャッフル。K=7 のときは 1 種類だけ重ねる。
  const types = [0, 1, 2, 3, 4, 5];
  for (let i = 5; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [types[i], types[j]] = [types[j], types[i]];
  }
  const picked = types.slice(0, Math.min(K, 6));
  if (K > 6) picked.push(picked[Math.floor(r() * 6)]);
  const items = pts.map((p, i) => {
    const t = picked[i];
    const oriented = sdef.items[t].oriented;
    const a = oriented ? Math.floor(r() * 4) : 0;
    return { t, x: p.x, y: p.y, a };
  });
  return { K, season, k, pattern, items };
}
