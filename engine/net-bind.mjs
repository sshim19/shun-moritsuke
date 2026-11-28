/** 通信の試合を、セッション（契約: DESIGN.md §13）のイベントだけで配線する。描画も DOM も知らない。 */
import { createMatch, matchGo, matchResult, matchAbort, matchFinish } from "./match.mjs";
import { sha256 } from "../net/sha256.mjs";

/** 点の指紋の元文字列。session は生文字列を比べるので、プロトコルに通るようハッシュして渡す。 */
export function digestString(r, hostScore, guestScore) {
  return `${r}:${hostScore},${guestScore}`;
}

export function hashDigest(str, hash = sha256) {
  return hash(str);
}

/**
 * @param {object} o
 * @param {object} o.session createSession() の戻り値（または tests/fake-session.mjs）
 * @param {"host"|"guest"} o.role
 * @param {(m:object)=>void} o.onMatch 試合が始まった（start を受けた）
 * @param {(e:{type:string,[k:string]:any})=>void} [o.onInfo] lost / resumed / abort / rematch / matchEnd の通知
 */
export function bindSession({ session, role, onMatch, onInfo = () => {} }) {
  const g = { match: null, session, role, lost: false, ended: false };
  const hash = typeof session.hash === "function" ? session.hash : sha256;
  const pump = () => {
    const m = g.match;
    if (!m) return;
    while (m.outbox.length) {
      const o = m.outbox.shift();
      if (o.kind === "commit") session.commit(o.r, o.items);
      else if (o.kind === "digest") session.reportDigest(o.r, hashDigest(o.digest, hash));
      else if (o.kind === "roundDone") session.roundDone(o.r);
    }
  };
  g.pump = pump;
  session.on("start", ({ seed, season }) => {
    g.match = createMatch({ mode: "net", seed, season, role });
    onMatch(g.match);
  });
  session.on("go", ({ r }) => {
    if (g.match) matchGo(g.match, r);
    pump();
  });
  session.on("result", ({ r, mine, theirs }) => {
    if (g.match) matchResult(g.match, r, mine, theirs);
    pump();
  });
  session.on("matchEnd", ({ matchId } = {}) => {
    g.ended = true;
    if (g.match) matchFinish(g.match);
    onInfo({ type: "matchEnd", matchId });
  });
  session.on("abort", ({ reason, r }) => {
    if (g.match) matchAbort(g.match, reason);
    onInfo({ type: "abort", reason, r });
  });
  session.on("lost", ({ sinceMs }) => {
    g.lost = true;
    onInfo({ type: "lost", sinceMs });
  });
  session.on("resumed", () => {
    g.lost = false;
    onInfo({ type: "resumed" });
  });
  session.on("rematch", () => onInfo({ type: "rematch" }));
  return g;
}
