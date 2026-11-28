/** 入力・描画・モード・画面遷移の配線。エンジンは engine/、描画は render/。通信は lobby/（あれば）。 */
import { VIEW_W, VIEW_H, T_PLACE, seedString, LEVEL_IDS, BUILD_ID } from "./engine/constants.mjs";
import * as placements from "./engine/placements.mjs";
import { seasonForMonth } from "./engine/season.mjs";
import { createMatch, matchTick, matchSetLandscape, matchContinueSolo, matchAbort, drainEvents } from "./engine/match.mjs";
import { bindSession } from "./engine/net-bind.mjs";
import { plateTick } from "./engine/plate.mjs";
import { drawFrame } from "./render/draw.mjs";
import { S } from "./render/strings.mjs";
import { buildScreens, animateGuides, showSoloRecords, renderResult, renderAbort } from "./render/screens.mjs";
import { createFx, spawnPuff, spawnPop, stepFx } from "./render/fx.mjs";
import { sfx, setMuted, unlock } from "./render/sound.mjs";
import { getJstDate, loadMuted, saveMuted, loadAiLevel, saveAiLevel, saveSolo } from "./render/share.mjs";

const $ = (id) => document.getElementById(id);
const canvas = $("game");
const ctx = canvas.getContext("2d");
const view = $("view");
const btnMute = $("btn-mute");

const ui = { now: 0, fx: createFx(), fullFlash: 0, hintLevel: 1, reconnecting: false, slowWait: false };
const refs = buildScreens(document, {
  solo: () => showSoloSelect(),
  split: () => startSplit(),
  net: () => startNet(),
  how: () => showScreen("how"),
  title: () => showScreen("title"),
  soloLevel: (id) => startSolo(id),
});

let match = null;
let net = null; // { game, lobby, abortReason, role }
let lobbyExtras = {}; // テスト用: createTransport / clock / readyDelayMs など
let screen = "title";
let lastPhase = null;
let muted = loadMuted();
let lastBeat = -1;
let inbox = [];
let resultShown = false;
let abortShown = false;
let lastSoloLevel = loadAiLevel();

function newSeedValue() {
  const a = new Uint32Array(1);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(a);
  else a[0] = Math.floor(Math.random() * 4294967296);
  return a[0] >>> 0;
}

function seasonNow() {
  return seasonForMonth(getJstDate().month);
}

/* ---------- 画面 ---------- */

const PANELS = ["title", "solo", "how", "result", "abort", "nonet"];

function showScreen(name) {
  screen = name;
  PANELS.forEach((p) => {
    refs[p].hidden = p !== name;
  });
  view.classList.toggle("on-panel", name !== null && PANELS.includes(name));
  view.classList.toggle("is-playing", name === "play");
  if (name === "title" || name === "solo" || name === "how" || name === "nonet") view.classList.remove("mode-split");
  if (name === "solo") showSoloRecords(refs);
  if (name !== "play") ui.reconnecting = false;
}

function hideAllPanels() {
  showScreen("play");
}

function showSoloSelect() {
  showScreen("solo");
  const lv = refs.soloList.querySelector(`[data-level="${lastSoloLevel}"]`);
  lv?.focus?.({ preventScroll: true });
}

/* ---------- 試合の開始 ---------- */

function setMatch(m) {
  match = m;
  lastPhase = null;
  resultShown = false;
  abortShown = false;
  inbox = [];
  lastBeat = -1;
  ui.fullFlash = 0;
  ui.slowWait = false;
  view.classList.toggle("mode-split", m.mode === "split");
  matchSetLandscape(m, !isPortrait());
  hideAllPanels();
  sfx.start();
}

function startSolo(level) {
  disposeNet();
  unlock();
  lastSoloLevel = level;
  saveAiLevel(level);
  setMatch(createMatch({ mode: "solo", seed: seedString(newSeedValue()), season: seasonNow(), level }));
}

function startSplit() {
  disposeNet();
  unlock();
  setMatch(createMatch({ mode: "split", seed: seedString(newSeedValue()), season: seasonNow() }));
}

function closeLobbyUi() {
  const root = $("lobby");
  if (!root) return;
  try {
    net?.lobby?.close?.();
  } catch {
    /* 引き渡し後は session を触らない。失敗しても画面だけ閉じる */
  }
  root.textContent = "";
  root.hidden = true;
}

function disposeNet() {
  if (net) {
    try {
      net.game?.session?.leave?.();
    } catch {
      /* ignore */
    }
    try {
      net.lobby?.close?.();
    } catch {
      /* ignore */
    }
  }
  net = null;
  const root = $("lobby");
  if (root) {
    root.textContent = "";
    root.hidden = true;
  }
}

function onNetInfo(e) {
  if (e.type === "lost") ui.reconnecting = true;
  if (e.type === "resumed") ui.reconnecting = false;
  if (e.type === "abort") {
    net.abortReason = e.reason;
    if (!match) queueAbort(e.reason);
  }
}

function queueAbort(reason) {
  // 試合が始まる前の中断（version / timeout / room-full / unavailable など）
  abortShown = false;
  const m = createMatch({ mode: "net", seed: seedString(0), season: seasonNow(), role: net?.role || "guest" });
  matchAbort(m, reason);
  match = m;
}

async function startNet(initialRoom = null) {
  unlock();
  disposeNet();
  hideAllPanels();
  match = null;
  resultShown = false;
  abortShown = false;
  let mod;
  try {
    mod = await import("./lobby/lobby.mjs");
  } catch {
    showScreen("nonet");
    return;
  }
  const root = $("lobby");
  root.hidden = false;
  net = { game: null, lobby: null, role: null };
  net.lobby = mod.openLobby({
    root,
    engine: placements,
    ver: BUILD_ID,
    seasonNow,
    initialRoom,
    ...lobbyExtras,
    onMatchReady({ role, session, suggested }) {
      closeLobbyUi();
      net.role = role;
      net.game = bindSession({
        session,
        role,
        onMatch: (m) => setMatch(m),
        onInfo: onNetInfo,
      });
      // host は 10 秒以内に startMatch(suggested) を呼ぶ
      if (role === "host") session.startMatch(suggested);
    },
    onFallback(kind) {
      closeLobbyUi();
      if (kind === "local") startSplit();
      else showSoloSelect();
    },
    onCancel() {
      closeLobbyUi();
      disposeNet();
      showScreen("title");
    },
  });
}

function quitToTitle() {
  disposeNet();
  match = null;
  $("lobby").textContent = "";
  showScreen("title");
}

/* ---------- 入力 ---------- */

function toLogical(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: ((ev.clientX - r.left) * VIEW_W) / r.width, y: ((ev.clientY - r.top) * VIEW_H) / r.height };
}

canvas.addEventListener("pointerdown", (ev) => {
  if (screen !== "play") return;
  ev.preventDefault();
  unlock();
  const p = toLogical(ev);
  inbox.push({ type: "down", id: ev.pointerId, x: p.x, y: p.y });
});
window.addEventListener("pointermove", (ev) => {
  if (screen !== "play") return;
  const p = toLogical(ev);
  inbox.push({ type: "move", id: ev.pointerId, x: p.x, y: p.y });
});
for (const t of ["pointerup", "pointercancel"]) {
  window.addEventListener(t, (ev) => {
    if (screen !== "play") return;
    const p = toLogical(ev);
    inbox.push({ type: t === "pointerup" ? "up" : "cancel", id: ev.pointerId, x: p.x, y: p.y });
  });
}
for (const t of ["touchstart", "touchmove"]) canvas.addEventListener(t, (e) => e.preventDefault(), { passive: false });
document.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("gesturestart", (e) => e.preventDefault());

btnMute.addEventListener("click", () => {
  muted = !muted;
  applyMute();
  saveMuted(muted);
});

function applyMute() {
  setMuted(muted);
  btnMute.setAttribute("aria-pressed", muted ? "true" : "false");
  btnMute.setAttribute("aria-label", muted ? S.unmute : S.mute);
}

/* ---------- 縦向き ---------- */

function isPortrait() {
  return window.innerHeight > window.innerWidth;
}

function applyOrientation() {
  const p = isPortrait();
  refs.portrait.hidden = !p;
  if (match) matchSetLandscape(match, !p);
  if (p) inbox = [];
}
window.addEventListener("resize", () => {
  applyOrientation();
  fitView();
});
window.addEventListener("orientationchange", applyOrientation);

function fitView() {
  const w = view.getBoundingClientRect().width;
  view.style.setProperty("--u", `${w / VIEW_W}px`);
}

/* ---------- ループ ---------- */

function stepOnce(dt, events) {
  if (!match) return;
  const prevPhase = match.phase;
  matchTick(match, dt, events);
  for (const plate of match.plates) {
    for (const e of plate.events) handlePlateEvent(plate, e);
  }
  for (const e of drainEvents(match)) handleMatchEvent(e);
  if (net?.game) net.game.pump();
  if (match.phase === "place") {
    const left = T_PLACE - match.phaseT;
    const sec = Math.ceil(left);
    if (left <= 3 && sec !== lastBeat && sec >= 1) {
      lastBeat = sec;
      sfx.beat();
    }
  }
  if (prevPhase !== match.phase) lastBeat = -1;
}

function handlePlateEvent(plate, e) {
  const P = plate.side.plate;
  if (e.type === "pick") sfx.pick();
  else if (e.type === "place") {
    sfx.place();
    spawnPuff(ui.fx, P.cx + e.x * P.scale, P.cy + e.y * P.scale);
    spawnPop(ui.fx, e.id);
  } else if (e.type === "rotate") sfx.rotate();
  else if (e.type === "remove") sfx.remove();
  else if (e.type === "full") {
    sfx.full();
    ui.fullFlash = 1.4;
  }
}

function handleMatchEvent(e) {
  if (e.type !== "phase") return;
  if (e.phase === "reveal") sfx.lid();
  if (e.phase === "result") {
    const o = match.outcome;
    if (match.mode === "split") sfx.win();
    else if (o > 0) sfx.win();
    else if (o < 0) sfx.lose();
  }
}

function afterTick() {
  if (!match) return;
  if (match.phase === "result" && !resultShown) {
    resultShown = true;
    let next = null;
    if (match.mode === "solo" && !match.continued) {
      saveSolo(match.level, match.outcome, match.totals[0]);
      if (match.outcome > 0) {
        const i = LEVEL_IDS.indexOf(match.level);
        if (i >= 0 && i < LEVEL_IDS.length - 1) next = LEVEL_IDS[i + 1];
      }
    }
    renderResult(refs, match, {
      onAgain: () => again(),
      onQuit: quitToTitle,
      onNext: (lv) => startSolo(lv),
      nextLevel: next,
    });
  }
  if (match.phase === "result" && resultShown && screen === "play" && match.phaseT > 0.7) showScreen("result");
  if (match.phase === "aborted" && !abortShown) {
    abortShown = true;
    const reason = match.abortReason || net?.abortReason || "lost";
    renderAbort(refs, match, reason, {
      onSolo: () => {
        const hasEngine = match && typeof match.plates !== "undefined";
        if (hasEngine) {
          matchContinueSolo(match, lastSoloLevel);
          abortShown = false;
          hideAllPanels();
        } else {
          startSolo(lastSoloLevel);
        }
      },
      onAgain: () => {
        disposeNet();
        startNet();
      },
      onQuit: quitToTitle,
    });
    showScreen("abort");
  }
  ui.slowWait = match.phase === "wait" && match.phaseT > 6;
}

function again() {
  if (!match) return;
  if (match.mode === "solo") startSolo(match.level);
  else if (match.mode === "split") startSplit();
  else startNet();
}

let last = performance.now();
let paused = false;
function frame(ts) {
  const real = Math.min(2, Math.max(0, (ts - last) / 1000));
  last = ts;
  if (real > 0 && !paused) advance(real);
  requestAnimationFrame(frame);
}

function advance(sec) {
  let rem = sec;
  let first = true;
  while (rem > 1e-9) {
    const step = Math.min(rem, 1 / 30);
    stepOnce(step, first ? inbox : null);
    if (first) inbox = [];
    first = false;
    rem -= step;
    ui.now += step;
    ui.fullFlash = Math.max(0, ui.fullFlash - step);
    stepFx(ui.fx, step);
  }
  afterTick();
  if (screen === "how") animateGuides(refs, "autumn", ui.now);
  draw();
}

function draw() {
  if (screen === "play" || screen === "result" || screen === "abort") drawFrame(ctx, match, ui);
  else drawFrame(ctx, null, ui);
}

/* ---------- 起動 ---------- */

function boot() {
  document.documentElement.lang = "ja";
  canvas.setAttribute("aria-label", S.canvasLabel);
  applyMute();
  fitView();
  applyOrientation();
  showScreen("title");
  const q = new URLSearchParams(location.search).get("r");
  if (q) startNet(q);
  draw();
  requestAnimationFrame((t) => {
    last = t;
    requestAnimationFrame(frame);
  });
}

/** テスト・確認用（出荷するページでは window に載せない）。 */
export function getPlayApi() {
  return {
    get match() {
      return match;
    },
    get screen() {
      return screen;
    },
    get net() {
      return net;
    },
    advance,
    pause(v = true) {
      paused = !!v;
    },
    startSolo,
    startSplit,
    startNet,
    showScreen,
  };
}

/**
 * テスト用の起動。lobby に createTransport / clock / readyDelayMs などを渡せる。
 * 出荷する index.html は下の自動起動を使う。
 */
export function bootPlay(opts = {}) {
  if (opts.lobby) lobbyExtras = { ...opts.lobby };
  boot();
  return getPlayApi();
}

if (!globalThis.__SHUN_NO_BOOT__) boot();
