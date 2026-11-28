/** 試合の進行（ひとり・同じ端末・通信の 3 モード共通）。
 *
 *   const m = createMatch({ mode: "solo"|"split"|"net", seed, season, level?, role? })
 *   matchTick(m, dt, events)        // events: 画面の論理 wu のポインタ列
 *
 * 通信モードでは「皿の境目」だけ外とやりとりする（m.outbox を読んで、session に渡す）。
 *   outbox: {kind:"commit", r, items} / {kind:"digest", r, digest} / {kind:"roundDone", r}
 *   外から: matchGo(m, r) / matchResult(m, r, mine, theirs) / matchAbort(m, reason)
 */
import {
  ROUNDS,
  T_INTRO,
  T_THINK,
  T_PLACE,
  T_SHRINK,
  seedString,
} from "./constants.mjs";
import { mihonFor } from "./mihon.mjs";
import { scoreRound, outcome } from "./score.mjs";
import { layoutFor, sideAt } from "./layout.mjs";
import {
  createPlate,
  plateTick,
  plateSetActive,
  plateItems,
  plateReleaseAll,
  plateReset,
} from "./plate.mjs";
import { normalizeItems } from "./placements.mjs";
import { revealDuration } from "./timeline.mjs";
import { aiPlace } from "./ai.mjs";

export const REVEAL_STEP = 0.12; // 開くとき、1 個ずつ出す間隔

export function createMatch({ mode, seed, season, level = "mid", role = "solo", seedValue = null }) {
  const layout = layoutFor(mode === "split" ? "split" : "full");
  const seedStr = typeof seed === "number" ? seedString(seed) : seed;
  const m = {
    mode,
    role, // net: "host" | "guest"
    seed: seedStr,
    season,
    level,
    layout,
    plates: layout.sides.map((side) => createPlate({ side, season })),
    mihons: [],
    results: [], // {items:[mine, theirs], scores:[], marks:[], grade:[]}
    totals: [0, 0],
    phase: mode === "net" ? "waiting-go" : "intro",
    phaseT: 0,
    round: 0,
    landscape: true,
    outbox: [],
    events: [], // 画面・音向き（{type:"phase",...} など）。読んだら空にする
    aiItems: null,
    ended: false,
    outcome: null,
    abortReason: null,
    continued: false,
    pending: null, // net: 置き終わって相手待ち
    revealing: null,
    clock: 0,
  };
  for (let k = 0; k < ROUNDS; k++) m.mihons.push(mihonFor(seedStr, season, k));
  return m;
}

export function mihonOf(m, k = m.round) {
  return m.mihons[k];
}

function pushEvent(m, e) {
  m.events.push(e);
}

function enter(m, phase) {
  m.phase = phase;
  m.phaseT = 0;
  pushEvent(m, { type: "phase", phase, round: m.round });
}

function startThink(m) {
  for (const p of m.plates) plateReset(p);
  m.pending = null;
  m.revealing = null;
  if (m.mode === "solo") m.aiItems = null;
  enter(m, "think");
}

function startPlace(m) {
  for (const p of m.plates) plateSetActive(p, true);
  enter(m, "place");
}

function finishPlace(m) {
  for (const p of m.plates) {
    plateReleaseAll(p);
    plateSetActive(p, false);
    p.events.length = 0;
  }
  const k = m.round;
  const mine = normalizeItems(m.season, plateItems(m.plates[0]));
  if (m.mode === "net") {
    m.pending = { r: k, mine };
    m.outbox.push({ kind: "commit", r: k, items: mine });
    enter(m, "wait");
    return;
  }
  let theirs;
  if (m.mode === "split") theirs = normalizeItems(m.season, plateItems(m.plates[1]));
  else theirs = aiPlace(m.level, m.mihons[k], m.seed, k);
  revealRound(m, k, mine, theirs);
}

function revealRound(m, k, mine, theirs) {
  const mihon = m.mihons[k];
  const a = scoreRound(mihon, mine);
  const b = scoreRound(mihon, theirs);
  m.results[k] = { items: [mine, theirs], scores: [a.round, b.round], detail: [a, b], grades: [a.grade, b.grade] };
  m.totals[0] += a.round;
  m.totals[1] += b.round;
  m.round = k;
  m.pending = null;
  m.revealing = k;
  if (m.mode === "net") {
    const host = m.role === "host";
    const hs = host ? a.round : b.round;
    const gs = host ? b.round : a.round;
    m.outbox.push({ kind: "digest", r: k, digest: `${k}:${hs},${gs}` });
  }
  enter(m, "reveal");
}

function finishReveal(m) {
  const k = m.round;
  if (m.mode === "net" && !m.continued) m.outbox.push({ kind: "roundDone", r: k });
  if (k >= ROUNDS - 1) {
    m.outcome = outcome(m.totals[0], m.totals[1], m.results[k].scores[0], m.results[k].scores[1]);
    // 通信では、両側の指紋がそろう matchEnd まで結果画面に進まない
    if (m.mode === "net" && !m.continued) {
      if (m.queuedEnd) {
        m.queuedEnd = false;
        m.ended = true;
        enter(m, "result");
      } else {
        enter(m, "waiting-end");
      }
      return;
    }
    m.ended = true;
    enter(m, "result");
    return;
  }
  if (m.mode === "net" && !m.continued) {
    m.round = k;
    if (m.queuedGo === k + 1) {
      m.queuedGo = null;
      m.round = k + 1;
      startThink(m);
      return;
    }
    enter(m, "between");
    return;
  }
  m.round = k + 1;
  startThink(m);
}

function phaseDuration(m) {
  switch (m.phase) {
    case "intro":
      return T_INTRO;
    case "think":
      return T_THINK;
    case "place":
      return T_PLACE;
    case "reveal":
      return revealDuration(m.round);
    default:
      return Infinity;
  }
}

function leave(m) {
  switch (m.phase) {
    case "intro":
      m.round = 0;
      startThink(m);
      break;
    case "think":
      startPlace(m);
      break;
    case "place":
      finishPlace(m);
      break;
    case "reveal":
      finishReveal(m);
      break;
    default:
      break;
  }
}

/** 通信: 皿 r の「考える」を始める（r=0 は導入から）。 */
export function matchGo(m, r) {
  if (m.ended || m.phase === "aborted") return false;
  if (r === 0 && m.phase === "waiting-go") {
    m.round = 0;
    enter(m, "intro");
    return true;
  }
  if (m.phase === "between" && r === m.round + 1) {
    m.round = r;
    startThink(m);
    return true;
  }
  // 早く着いた go は、開くが終わるまで預かる
  if (m.mode === "net" && r === m.round + 1 && ["think", "place", "wait", "reveal"].includes(m.phase)) {
    m.queuedGo = r;
    return true;
  }
  return false;
}

/** 通信: 検証ずみの両者の置き方が届いた。 */
export function matchResult(m, r, mine, theirs) {
  if (m.phase !== "wait" || !m.pending || m.pending.r !== r) return false;
  revealRound(m, r, normalizeItems(m.season, mine), normalizeItems(m.season, theirs));
  return true;
}

export function matchAbort(m, reason) {
  if (m.phase === "aborted" || m.phase === "result") return false;
  for (const p of m.plates) {
    plateReleaseAll(p);
    plateSetActive(p, false);
  }
  m.abortReason = reason;
  m.abortedPhase = m.phase;
  enter(m, "aborted");
  return true;
}

/** 通信: session の matchEnd（4皿の指紋が一致）を受けて、結果へ進む。 */
export function matchFinish(m) {
  if (m.phase === "result" || m.phase === "aborted") return false;
  if (m.phase === "waiting-end") {
    m.ended = true;
    enter(m, "result");
    return true;
  }
  // 開くが終わる前に届いたら預かる（通常は roundDone のあとに出るので、ほぼ起きない）
  if (m.mode === "net" && m.round >= ROUNDS - 1 && m.results[ROUNDS - 1]) {
    m.queuedEnd = true;
    return true;
  }
  return false;
}

/** 中断のあと、ひとりで続ける（残りの皿を料理人と）。勝ち負けは通信の試合に数えない。 */
export function matchContinueSolo(m, level) {
  if (m.phase !== "aborted") return false;
  m.mode = "solo";
  m.continued = true;
  m.level = level;
  m.abortReason = null;
  // 結果が出ていない最初の皿から
  let k = 0;
  while (k < ROUNDS && m.results[k]) k++;
  if (k >= ROUNDS) {
    m.outcome = null;
    m.ended = true;
    enter(m, "result");
    return true;
  }
  m.round = k;
  m.pending = null;
  startThink(m);
  return true;
}

export function matchSetLandscape(m, ok) {
  if (m.landscape === ok) return;
  m.landscape = ok;
  if (!ok) for (const p of m.plates) plateReleaseAll(p);
}

/** 画面の論理 wu のポインタ列を、人（皿）に振り分ける。分割は降りた x で左右を決め、離すまで変えない。 */
function route(m, events) {
  const per = m.plates.map(() => []);
  if (!events || !events.length || !m.landscape) {
    // 縦向きのあいだは操作を受けない
    return per;
  }
  m.owner = m.owner || new Map();
  for (const ev of events) {
    if (ev.type === "down") {
      const s = sideAt(m.layout, ev.x);
      m.owner.set(ev.id, s);
      per[s].push(ev);
    } else {
      const s = m.owner.get(ev.id);
      if (s === undefined) continue;
      per[s].push(ev);
      if (ev.type === "up" || ev.type === "cancel") m.owner.delete(ev.id);
    }
  }
  return per;
}

export function matchTick(m, dt, events) {
  if (m.ended && m.phase === "result") {
    for (const p of m.plates) plateTick(p, null, dt);
    m.phaseT += dt;
    return;
  }
  const per = route(m, events);
  // 入力は、いまの局面の皿に（時刻の区切りをまたぐ細かい扱いは 1 フレーム未満の誤差）
  m.plates.forEach((p, i) => plateTick(p, per[i], dt));
  m.clock += dt;
  m.phaseT += dt;
  let guard = 0;
  while (m.phaseT >= phaseDuration(m) && guard++ < 8) {
    const d = phaseDuration(m);
    const carry = m.phaseT - d;
    leave(m);
    m.phaseT = carry;
  }
}

/** 見本が大きいか小さいか。縮む 0.35 秒の進み具合 0..1（0=大きい、1=札）。 */
export function mihonShrink(m) {
  if (m.phase === "think") return 0;
  if (m.phase === "place") return Math.min(1, m.phaseT / T_SHRINK);
  return 1;
}

export function drainEvents(m) {
  const out = m.events;
  m.events = [];
  return out;
}

/** 開く演出の進み: 見本の何個目まで見せたか。 */
export function revealCount(m) {
  if (m.phase !== "reveal") return m.phase === "result" || m.phase === "waiting-end" ? 99 : 0;
  return Math.floor(m.phaseT / REVEAL_STEP);
}

export function totalsText(m) {
  return `${m.totals[0]}対${m.totals[1]}`;
}
