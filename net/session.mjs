// セッション（DESIGN §6, §13 の契約）。1つの対戦相手との試合の進行を受け持つ。
// エンジンには依存しない: canonicalize / validatePlacements / hash / 時計は引数で受け取る。
//
//   const s = createSession({ transport, role: "host"|"guest", canonicalize, validatePlacements, hash,
//                             now, setTimer, clearTimer, ver, random, timeouts });
//
// 流れ（DESIGN §6.4）: start → ack → go(0) → 各自で考える・盛る → commit 交換 → reveal 交換 → result
//   → done（指紋）→ 開くが終わったら roundDone → guest が ready → host が go(r+1)。
// ホストが決めるのは進行と設定（seed・季節・go・再戦・中止）だけ。点数と勝敗はどちらも決めない。

import { PROTO_V, ROUNDS, TIMEOUTS, parse, encode, commitHash } from "./protocol.mjs";

const STATES = ["connecting", "waiting", "ready", "playing", "lost", "closed"];

function defaultRandom() {
  const g = globalThis.crypto;
  if (g && g.getRandomValues) {
    const a = new Uint32Array(1);
    g.getRandomValues(a);
    return a[0] / 0x100000000;
  }
  return Math.random();
}

const hex8 = (rnd) => Math.floor(rnd() * 0x100000000).toString(16).padStart(8, "0");
const copyItems = (items) => items.map((it) => ({ t: it.t, x: it.x, y: it.y, a: it.a }));
const sameItems = (a, b) =>
  a.length === b.length && a.every((it, i) => it.t === b[i].t && it.x === b[i].x && it.y === b[i].y && it.a === b[i].a);

export function createSession(opts) {
  const { transport, role, canonicalize, validatePlacements, hash, now, setTimer, clearTimer } = opts;
  if (role !== "host" && role !== "guest") throw new Error("role must be host or guest");
  const isHost = role === "host";
  const ver = opts.ver ?? "dev";
  const random = opts.random ?? defaultRandom;
  const T = { ...TIMEOUTS, ...(opts.timeouts || {}) };

  // ---- 小さなイベント発信 ----
  const handlers = {};
  const handlerErrors = [];
  const on = (ev, fn) => {
    (handlers[ev] ||= new Set()).add(fn);
    return () => handlers[ev].delete(fn);
  };
  const emit = (ev, payload) => {
    for (const fn of [...(handlers[ev] || [])]) {
      try { fn(payload); } catch (e) { handlerErrors.push(e); }
    }
  };

  // ---- 状態 ----
  let state = isHost ? "waiting" : "connecting";
  let closed = false;
  let peerId = null;            // 結びついた相手（hello を受けた peerId）
  const knownPeers = new Set(); // 輸送路が知らせた在室者
  const helloSentTo = new Set();
  let lastHeard = now();
  let silent = false;           // 音沙汰なしで「切れた」扱い
  let linkGone = false;         // 輸送路が相手の退室を知らせた
  let needSync = false;
  let pingN = 0;

  let matchId = null;
  let seed = 0;
  let season = 0;
  let ackReceived = false;      // host: guest の ack を受けた
  let cur = -1;                 // 始まった最新の皿
  let ended = false;
  let myRematch = false;
  let theirRematch = false;
  let rounds = [];

  const newRound = () => ({
    go: false,
    myItems: null, myNonce: null, myHash: null, myRevealSent: false,
    theirHash: null, pendingReveal: null, theirItems: null, theirNonce: null,
    resultEmitted: false,
    myDigest: null, theirDigest: null, digestOk: false,
    roundDoneCalled: false, theirReady: false,
  });
  const resetMatch = () => {
    matchId = null; seed = 0; season = 0; ackReceived = false; cur = -1; ended = false;
    myRematch = false; theirRematch = false;
    rounds = Array.from({ length: ROUNDS }, newRound);
    cancelWaits();
  };
  rounds = Array.from({ length: ROUNDS }, newRound);

  // ---- タイマー ----
  const timers = new Map();   // name → id
  const waits = new Map();    // 輸送路が切れている間は止める待ち: name → { ms, fn }
  const arm = (name, ms, fn) => {
    disarm(name);
    timers.set(name, setTimer(() => { timers.delete(name); if (!closed) fn(); }, ms));
  };
  const disarm = (name) => {
    if (timers.has(name)) { clearTimer(timers.get(name)); timers.delete(name); }
  };
  const armWait = (name, ms, fn) => {
    waits.set(name, { ms, fn });
    if (!linkGone) arm(name, ms, () => { waits.delete(name); fn(); });
  };
  const disarmWait = (name) => { waits.delete(name); disarm(name); };
  const cancelWaits = () => { for (const n of [...waits.keys()]) disarmWait(n); };
  const suspendWaits = () => { for (const n of waits.keys()) disarm(n); };
  const resumeWaits = () => {
    for (const [n, w] of waits) arm(n, w.ms, () => { waits.delete(n); w.fn(); });
  };

  // ---- 送信 ----
  const sendRaw = (str) => {
    if (closed) return;
    try { transport.send(str); } catch { /* 送れなくても進行は止めない（再接続で再送する） */ }
  };
  const send = (k, body, withM = true) => {
    if (peerId === null && k !== "hello") return;
    sendRaw(encode(k, withM ? matchId : "", body));
  };
  const sendHello = () => {
    sendRaw(JSON.stringify({ v: PROTO_V, k: "hello", ver, ...(matchId ? { m: matchId } : {}) }));
  };

  // ---- 状態の切り替え ----
  const setState = (s) => {
    if (state === s) return;
    state = s;
    emit("state", s);
  };
  const idleState = () => (closed ? "closed" : matchId && !ended ? "playing" : "ready");

  function finish(reason, r, { notify } = {}) {
    if (closed) return;
    if (notify && peerId !== null) {
      try { transport.send(encode("bye", "", { why: notify })); } catch { /* 無視 */ }
    }
    closed = true;
    for (const id of timers.values()) clearTimer(id);
    timers.clear();
    waits.clear();
    state = "closed";
    emit("state", "closed");
    if (reason) emit("abort", { reason, r: r ?? cur, ended });
    try { transport.close(); } catch { /* 無視 */ }
  }
  const abort = (reason, r) => finish(reason, r, { notify: reason === "left" ? undefined : reason });

  // ---- 相手との結びつき ----
  function connected() {
    // hello を受けて相手に結びついた直後
    disarm("join");
    disarm("hello");
    const resumed = linkGone || silent || state === "lost";
    linkGone = false;
    silent = false;
    disarm("resume");
    if (matchId) {
      needSync = true;
      sendSync();
      resumeWaits();
      if (resumed) { setState(idleState()); emit("resumed"); }
      else setState(idleState());
    } else {
      setState("ready");
      if (!isHost) {
        armWait("await-start", T.HELLO, () => abort("timeout"));
        send("sync", { have: buildHave() }, false); // まだ試合を持っていないと知らせる（start が届かなかったとき用）
      }
    }
  }

  function enterLost(sinceMs, byLeave) {
    if (closed) return;
    if (byLeave) { linkGone = true; suspendWaits(); }
    if (state !== "lost") {
      if (matchId || state === "ready") {
        setState("lost");
        emit("lost", { sinceMs });
      }
    }
    arm("resume", Math.max(0, T.RESUME - sinceMs), () => abort("timeout"));
  }

  function onPeerJoin(pid) {
    knownPeers.add(pid);
    helloSentTo.add(pid);
    sendHello();
    if (peerId === null && !matchId) arm("hello", T.HELLO, () => abort("timeout"));
  }

  function onPeerLeave(pid) {
    knownPeers.delete(pid);
    helloSentTo.delete(pid);
    if (pid !== peerId) return;
    peerId = null;
    if (closed) return;
    if (matchId) {
      enterLost(0, true);
    } else {
      silent = false;
      disarmWait("await-start");
      disarm("hello");
      setState(isHost ? "waiting" : "connecting");
      arm("join", T.JOIN, () => abort("timeout"));
    }
  }

  function handleHello(pid, msg) {
    if (closed) return;
    if (peerId !== null && pid !== peerId) {
      // 切れたと見なしている間だけ、同じ試合の相手が入り直したと考える
      if (!(silent && matchId && msg.m === matchId)) return;
    }
    if (peerId === null && matchId && msg.m !== matchId) {
      // まだ ack を受けていないホストは、start が届かなかったゲスト（m なしの hello）も受け入れる
      if (!(isHost && !ackReceived && msg.m === "")) return;
    }
    if (msg.v !== PROTO_V || msg.ver !== ver) { abort("version"); return; }
    const first = peerId !== pid;
    peerId = pid;
    lastHeard = now();
    if (!helloSentTo.has(pid)) { helloSentTo.add(pid); sendHello(); }
    if (first) connected();
    else if (silent) recovered();
  }

  function recovered() {
    silent = false;
    disarm("resume");
    if (state === "lost") { setState(idleState()); emit("resumed"); }
  }

  function onMessage(raw, pid) {
    if (closed) return;
    const p = parse(raw);
    if (!p.ok) return; // 壊れた・大きい・未知は黙って捨てる
    const msg = p.msg;
    if (msg.k === "hello") { handleHello(pid, msg); return; }
    if (pid !== peerId || peerId === null) return; // 3人目・未確認の相手は無視
    lastHeard = now();
    if (silent) recovered();
    dispatch(msg);
  }

  function dispatch(msg) {
    switch (msg.k) {
      case "ping": send("pong", { n: msg.n }, false); return;
      case "pong": return;
      case "bye": finish(msg.why === "left" ? "left" : msg.why, cur, {}); return;
      case "start": return onStart(msg);
      default: break;
    }
    if (msg.k === "sync") return onSync(msg);
    if (!matchId || msg.m !== matchId) return; // 別の試合・まだ始まっていない
    switch (msg.k) {
      case "ack": return onAck();
      case "go": return onGo(msg);
      case "commit": return onTheirCommit(msg);
      case "reveal": return onTheirReveal(msg);
      case "done": return onTheirDone(msg);
      case "ready": return onReady(msg);
      case "rematch": return onRematchMsg(msg);
      default: return;
    }
  }

  // ---- 試合の開始 ----
  function startMatch(cfg) {
    if (!isHost || closed || state !== "ready" || matchId) return false;
    const sd = cfg && cfg.seed, sn = cfg && cfg.season;
    if (!Number.isInteger(sd) || sd < 0 || sd > 0xffffffff) throw new Error("seed must be uint32");
    if (!(Number.isInteger(sn) && sn >= 0 && sn <= 3) && !(typeof sn === "string" && /^[0-9A-Za-z_-]{1,16}$/.test(sn))) {
      throw new Error("season must be 0-3 or a short string");
    }
    resetMatch();
    matchId = String(Math.floor(random() * 1e8)).padStart(8, "0");
    seed = sd; season = sn;
    setState("playing");
    emit("start", { matchId, seed, season });
    send("start", { seed, season });
    armWait("start-ack", T.HELLO, () => abort("timeout"));
    return true;
  }

  function onStart(msg) {
    if (isHost) return;
    if (matchId && msg.m === matchId) { send("ack", {}); return; } // 重複: ack だけ返す
    if (matchId && !ended) return;                                  // 試合の最中に別の start は受けない
    resetMatch();
    matchId = msg.m; seed = msg.seed; season = msg.season;
    disarmWait("await-start");
    setState("playing");
    emit("start", { matchId, seed, season });
    send("ack", {});
  }

  function onAck() {
    if (!isHost || ackReceived) return;
    ackReceived = true;
    disarmWait("start-ack");
    doGo(0);
  }

  function doGo(r) {
    const rd = rounds[r];
    if (rd.go) return;
    rd.go = true; cur = r;
    send("go", { r });
    emit("go", { r });
  }

  function onGo(msg) {
    if (isHost) return;
    const r = msg.r;
    if (rounds[r].go || r !== cur + 1) return;
    disarmWait("adv");
    rounds[r].go = true; cur = r;
    emit("go", { r });
  }

  // ---- 皿ごとの交換（commit → reveal） ----
  function commit(r, items) {
    if (closed || !matchId || ended || !Number.isInteger(r) || r < 0 || r >= ROUNDS) return false;
    const rd = rounds[r];
    if (r !== cur || rd.myHash) return false;
    let mine, h, nonce;
    try {
      if (!Array.isArray(items)) throw new Error("items");
      mine = copyItems(items);
      const v = validatePlacements(season, mine);
      if (!v || v.ok !== true) throw new Error("invalid");
      nonce = hex8(random) + hex8(random) + hex8(random);
      h = commitHash(hash, canonicalize, r, mine, nonce);
    } catch {
      abort("invalid", r);
      return false;
    }
    rd.myItems = mine; rd.myNonce = nonce; rd.myHash = h;
    send("commit", { r, h });
    if (!rd.theirItems) armWait("commit:" + r, T.COMMIT_WAIT, () => abort("timeout", r));
    if (rd.theirHash) sendReveal(r);
    if (rd.pendingReveal) processReveal(r);
    maybeResult(r);
    return true;
  }

  function sendReveal(r) {
    const rd = rounds[r];
    if (rd.myRevealSent || !rd.myHash || !rd.theirHash) return;
    rd.myRevealSent = true;
    send("reveal", { r, items: rd.myItems, nonce: rd.myNonce });
  }

  function onTheirCommit(msg) {
    const rd = rounds[msg.r];
    if (rd.theirHash) {
      if (rd.theirHash !== msg.h) abort("invalid", msg.r); // 同じ皿に別の約束
      return;
    }
    rd.theirHash = msg.h;
    if (rd.myHash) sendReveal(msg.r);
    if (rd.pendingReveal) processReveal(msg.r);
  }

  function onTheirReveal(msg) {
    const rd = rounds[msg.r];
    if (rd.theirItems) {
      // 重複は無視。中身が違えば不正。
      if (rd.theirNonce !== msg.nonce || !sameItems(rd.theirItems, msg.items)) abort("invalid", msg.r);
      return;
    }
    rd.pendingReveal = msg; // commit より先に届いても、保留して正しく処理する
    if (rd.theirHash) processReveal(msg.r);
  }

  function processReveal(r) {
    const rd = rounds[r];
    const msg = rd.pendingReveal;
    if (!msg || !rd.theirHash || rd.theirItems) return;
    rd.pendingReveal = null;
    let ok = false;
    try {
      const v = validatePlacements(season, msg.items);
      ok = !!v && v.ok === true && commitHash(hash, canonicalize, r, msg.items, msg.nonce) === rd.theirHash;
    } catch { ok = false; }
    if (!ok) { abort("invalid", r); return; }
    rd.theirItems = copyItems(msg.items);
    rd.theirNonce = msg.nonce;
    maybeResult(r);
  }

  function maybeResult(r) {
    const rd = rounds[r];
    if (rd.resultEmitted || !rd.myHash || !rd.theirItems) return;
    rd.resultEmitted = true;
    disarmWait("commit:" + r);
    emit("result", { r, mine: copyItems(rd.myItems), theirs: copyItems(rd.theirItems) });
  }

  // ---- 結果の指紋（done） ----
  function reportDigest(r, digest) {
    if (closed || !matchId || !Number.isInteger(r) || r < 0 || r >= ROUNDS) return false;
    const rd = rounds[r];
    if (!rd.resultEmitted || rd.myDigest !== null || typeof digest !== "string") return false;
    rd.myDigest = digest;
    send("done", { r, d: digest });
    checkDigest(r);
    return true;
  }

  function onTheirDone(msg) {
    const rd = rounds[msg.r];
    if (rd.theirDigest !== null) {
      if (rd.theirDigest !== msg.d) abort("invalid", msg.r);
      return;
    }
    rd.theirDigest = msg.d;
    checkDigest(msg.r);
  }

  function checkDigest(r) {
    const rd = rounds[r];
    if (rd.digestOk || rd.myDigest === null || rd.theirDigest === null) return;
    if (rd.myDigest !== rd.theirDigest) { abort("desync", r); return; }
    rd.digestOk = true;
    checkMatchEnd();
  }

  // ---- 皿の終わり（roundDone → ready → go） ----
  function roundDone(r) {
    if (closed || !matchId || ended || !Number.isInteger(r) || r < 0 || r >= ROUNDS) return false;
    const rd = rounds[r];
    if (!rd.resultEmitted || rd.roundDoneCalled) return false;
    rd.roundDoneCalled = true;
    if (r === ROUNDS - 1) {
      if (!checkMatchEnd()) armWait("digest", T.COMMIT_WAIT, () => abort("timeout", r));
      return true;
    }
    if (isHost) {
      if (!tryAdvance(r)) armWait("adv", T.COMMIT_WAIT, () => abort("timeout", r));
    } else {
      send("ready", { r });
      armWait("adv", T.COMMIT_WAIT, () => abort("timeout", r));
    }
    return true;
  }

  function onReady(msg) {
    if (!isHost) return;
    rounds[msg.r].theirReady = true;
    tryAdvance(msg.r);
  }

  function tryAdvance(r) {
    const rd = rounds[r];
    if (!isHost || r >= ROUNDS - 1 || !rd.roundDoneCalled || !rd.theirReady || rounds[r + 1].go) return false;
    disarmWait("adv");
    doGo(r + 1);
    return true;
  }

  function checkMatchEnd() {
    if (ended || !matchId) return false;
    if (!rounds[ROUNDS - 1].roundDoneCalled || !rounds.every((x) => x.digestOk)) return false;
    ended = true;
    disarmWait("digest");
    setState("ready");
    emit("matchEnd", { matchId });
    return true;
  }

  // ---- もう一度 ----
  function rematch() {
    if (closed || !matchId || !ended || myRematch) return false;
    myRematch = true;
    send("rematch", { want: true });
    maybeRematch();
    return true;
  }
  function onRematchMsg(msg) {
    if (msg.want === false) { finish("left", cur, {}); return; }
    theirRematch = true; // こちらの結果画面より先に届くこともあるので、覚えておく
    maybeRematch();
  }
  function maybeRematch() {
    if (!ended || !myRematch || !theirRematch) return;
    resetMatch();
    setState("ready");
    emit("rematch");
    if (!isHost) armWait("await-start", T.HELLO, () => abort("timeout"));
  }

  // ---- つなぎ直し（sync） ----
  function buildHave(re = 0) {
    return {
      re,
      st: isHost ? (ackReceived ? 1 : 0) : (matchId ? 1 : 0),
      g: cur,
      r: rounds.map((rd) => [rd.theirHash ? 1 : 0, rd.theirItems ? 1 : 0, rd.theirDigest !== null ? 1 : 0, rd.theirReady ? 1 : 0]),
    };
  }
  function sendSync(re = 0) { if (matchId && peerId !== null) send("sync", { have: buildHave(re) }); }

  function onSync(msg) {
    if (!matchId || (msg.m !== "" && msg.m !== matchId)) return;
    if (msg.m !== "") needSync = false;
    const have = msg.have;
    if (!have.re && msg.m !== "") sendSync(1); // 返事（相手の sync が先に届かなかったときの取りこぼしを防ぐ）
    if (myRematch) send("rematch", { want: true });
    if (isHost) {
      if (!have.st) send("start", { seed, season });
      for (let r = have.g + 1; r <= cur; r++) send("go", { r });
    } else if (!have.st) {
      send("ack", {});
    }
    for (let r = 0; r < ROUNDS; r++) {
      const rd = rounds[r];
      const h = have.r[r] || [0, 0, 0, 0];
      if (rd.myHash && !h[0]) send("commit", { r, h: rd.myHash });
      if (rd.myRevealSent && !h[1]) send("reveal", { r, items: rd.myItems, nonce: rd.myNonce });
      if (rd.myDigest !== null && !h[2]) send("done", { r, d: rd.myDigest });
      if (!isHost && rd.roundDoneCalled && r < ROUNDS - 1 && !h[3]) send("ready", { r });
    }
  }

  // ---- 心拍 ----
  function tick() {
    if (closed) return;
    arm("heartbeat", T.HEARTBEAT, tick);
    if (peerId !== null) {
      send("ping", { n: pingN++ & 0x7fffffff }, false);
      if (needSync) sendSync();
      if (!silent && now() - lastHeard >= T.SILENCE && !linkGone) {
        silent = true;
        enterLost(now() - lastHeard, false);
      }
    } else if (knownPeers.size > 0) {
      sendHello(); // 入室が済んでいるのに握手が進まないときは、もう一度あいさつする
    }
  }

  // ---- 外へ出すもの ----
  function leave() {
    if (closed) return;
    finish(null, cur, { notify: "left" });
  }

  function connect(params) {
    // 便利関数: 輸送路をつなぐ。読み込めないなどの失敗は abort("unavailable") にして false を返す。
    let p;
    try { p = Promise.resolve(transport.connect(params)); } catch (e) { p = Promise.reject(e); }
    return p.then(() => true, () => { finish("unavailable", cur, {}); return false; });
  }

  transport.onPeerJoin((pid) => onPeerJoin(pid));
  transport.onPeerLeave((pid) => onPeerLeave(pid));
  transport.onMessage((raw, pid) => onMessage(raw, pid));
  if (transport.onError) {
    transport.onError((err) => {
      const code = err && err.code;
      if (code === "room-full") finish("room-full", cur, {});
      else if (code === "unavailable") finish("unavailable", cur, {});
    });
  }
  arm("join", T.JOIN, () => abort("timeout"));
  arm("heartbeat", T.HEARTBEAT, tick);

  return {
    on, startMatch, commit, roundDone, reportDigest, rematch, leave, connect,
    get state() { return state; },
    get role() { return role; },
    get matchId() { return matchId; },
    get seed() { return seed; },
    get season() { return season; },
    get round() { return cur; },
    get ended() { return ended; },
    get handlerErrors() { return handlerErrors; },
    /** 中断のときにも使える、ここまでに両者の置き方がそろった皿。 */
    completedRounds() {
      const out = [];
      rounds.forEach((rd, r) => {
        if (rd.resultEmitted) out.push({ r, mine: copyItems(rd.myItems), theirs: copyItems(rd.theirItems) });
      });
      return out;
    },
    STATES,
  };
}
