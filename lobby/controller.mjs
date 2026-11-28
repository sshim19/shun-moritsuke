// つなぐ画面の流れ（DOM を知らない）。view は show(name, props) / update(name, props) だけを持つ。
// 画面: menu → host（合言葉・QR・URL）/ join（五十音パッド）→ connecting → connected → onMatchReady
//        つながらないとき: failed（もう一度 / 同じ端末で2人 / ひとりで）

import { createSession } from "../net/session.mjs";
import { sha256 } from "../net/sha256.mjs";
import { realClock } from "../net/virtual-clock.mjs";
import { createTrysteroTransport } from "../net/transport-trystero.mjs";
import { generateCode, roomName, roomUrl, parseRoomParam, createPad, CODE_LENGTH } from "../net/codes.mjs";
import { failureFor } from "./copy.mjs";

export function makeSeed() {
  const g = globalThis.crypto;
  if (g && g.getRandomValues) { const a = new Uint32Array(1); g.getRandomValues(a); return a[0]; }
  return Math.floor(Math.random() * 0x100000000);
}

export function createLobbyController(opts) {
  const { view, onMatchReady = () => {}, onFallback = () => {}, onCancel = () => {} } = opts;
  const clock = opts.clock ?? realClock;
  const createTransport = opts.createTransport ?? (() => createTrysteroTransport());
  const readyDelayMs = opts.readyDelayMs ?? 1200;
  const ver = opts.ver ?? "dev";
  const pad = createPad();
  let engine = opts.engine ?? null;
  let gen = 0;                 // 試行ごとの番号（古い試行の通知は無視する）
  let cur = null;              // { role, code, session, transport, offs, peerSeen, readyTimer }
  let last = null;             // 「もう一度」用: { role, code }
  let screen = null;

  const resolveSeason = () => (typeof opts.seasonNow === "function" ? opts.seasonNow() : opts.seasonNow ?? 0);
  const show = (name, props = {}) => {
    if (screen === name && view.update) view.update(name, props);
    else { screen = name; view.show(name, props); }
  };

  function cleanup({ leave = true } = {}) {
    gen++;
    if (cur) {
      clock.clearTimer(cur.readyTimer);
      for (const off of cur.offs) off();
      if (leave) { try { cur.session.leave(); } catch { /* 無視 */ } }
      cur = null;
    }
  }

  // エンジンの契約（engine/placements.mjs）。openLobby に渡されなければ、ここで読む。
  function withEngine(then, otherwise) {
    if (engine) { then(); return; }
    import("../engine/placements.mjs").then((m) => {
      if (m.canonicalize && m.validatePlacements) { engine = m; then(); } else otherwise();
    }, otherwise);
  }

  function fail(reason, role, peerSeen) {
    const f = failureFor(reason, { role, peerSeen });
    cleanup({ leave: false });
    show("failed", { reason, message: f.message, actions: f.actions });
  }

  function begin(role, code) {
    cleanup();
    const my = gen;
    last = { role, code };
    show(role === "host" ? "host" : "connecting", role === "host" ? hostProps(code) : { role, code });
    withEngine(() => { if (my === gen) run(my, role, code); }, () => { if (my === gen) fail("unavailable", role, false); });
  }

  function run(my, role, code) {
    const transport = createTransport();
    const state = { role, code, transport, offs: [], peerSeen: false, readyTimer: null, session: null };
    transport.onPeerJoin(() => { state.peerSeen = true; });
    const session = createSession({
      transport, role, canonicalize: engine.canonicalize, validatePlacements: engine.validatePlacements,
      hash: sha256, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer, ver, random: opts.random,
    });
    state.session = session;
    cur = state;
    state.offs.push(session.on("abort", ({ reason }) => { if (my === gen) fail(reason, role, state.peerSeen); }));
    state.offs.push(session.on("state", (s) => {
      if (my !== gen || s !== "ready" || state.readyTimer) return;
      show("connected", { role });
      state.readyTimer = clock.setTimer(() => {
        if (my !== gen || cur !== state) return;
        const handed = cur;
        for (const off of handed.offs) off(); // ここから先の通知は play.mjs（A）が受け取る
        cur = null;
        gen++;
        onMatchReady({ role, session, suggested: { seed: makeSeed(), season: resolveSeason() } });
      }, readyDelayMs);
    }));
    session.connect({ room: roomName(code), password: code, maxUsers: 2 });
  }

  const hostProps = (code) => ({ code, url: roomUrl(code, opts.baseUrl) });

  const api = {
    get screen() { return screen; },
    get pad() { return pad; },
    start() {
      const code = opts.initialRoom ? parseRoomParam(opts.initialRoom) : null;
      if (code) return begin("guest", code);
      if (opts.initialRoom) { show("join", { value: "", complete: false, invalid: true }); return undefined; }
      show("menu", {});
      return undefined;
    },
    chooseHost() { return begin("host", generateCode(opts.randomInt)); },
    chooseJoin() { cleanup(); pad.clear(); show("join", padProps()); },
    padPush(ch) { if (pad.push(ch)) show("join", padProps()); },
    padBack() { pad.back(); show("join", padProps()); },
    padClear() { pad.clear(); show("join", padProps()); },
    submitJoin() { if (pad.complete) return begin("guest", pad.value); return undefined; },
    retry() {
      if (!last) { show("menu", {}); return undefined; }
      // 部屋をつくる側は新しい合言葉に、入る側は同じ合言葉でもう一度
      return last.role === "host" ? begin("host", generateCode(opts.randomInt)) : begin("guest", last.code);
    },
    toMenu() { cleanup(); pad.clear(); show("menu", {}); },
    fallback(kind) { cleanup(); onFallback(kind === "solo" ? "solo" : "local"); },
    cancel() { cleanup(); onCancel(); },
    destroy() { cleanup(); },
  };
  const padProps = () => ({ value: pad.value, complete: pad.complete, length: CODE_LENGTH });
  return api;
}
