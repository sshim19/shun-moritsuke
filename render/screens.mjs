/** DOM の画面（タイトル・ひとり・遊び方・結果・中断・通信が使えない）。文言は strings.mjs だけから。 */
import { S, verdictText } from "./strings.mjs";
import { LEVEL_IDS } from "../engine/constants.mjs";
import { drawGuideScene } from "./hand-guides.mjs";
import { loadSolo, shareMessage, sharePageUrl, tweetShareUrl, lineShareUrl } from "./share.mjs";

const SVG_X = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M3.6 3.5h4.6l4.3 5.9 5.1-5.9h2.4l-6.4 7.4 7 9.6h-4.6l-4.6-6.3-5.5 6.3H3.5l6.9-7.9-6.8-9.1z"/></svg>';
const SVG_LINE = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 3.2c-5 0-9 3.2-9 7.2 0 3.6 3.2 6.5 7.5 7.1.3.1.7.2.8.5.1.3 0 .7 0 1l-.1.9c0 .3-.2 1 .9.5s5.8-3.400 7.900-5.800c1.500-1.600 2-3.200 2-4.200 0-4-4-7.200-9-7.200z"/></svg>';

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of kids) e.append(c);
  return e;
}

export function btn(label, onClick, cls = "btn") {
  const b = el("button", { type: "button", class: cls }, label);
  b.addEventListener("click", onClick);
  return b;
}

export function buildScreens(root, handlers) {
  const $ = (id) => root.querySelector(id);
  const refs = {
    title: $("#screen-title"),
    solo: $("#screen-solo"),
    how: $("#screen-how"),
    result: $("#screen-result"),
    abort: $("#screen-abort"),
    nonet: $("#screen-nonet"),
    portrait: $("#portrait"),
    guideCanvases: [],
  };
  // タイトル
  refs.title.append(
    el("h1", {}, S.title),
    el("p", { class: "lead" }, S.lead),
    el("div", { class: "btn-row" }, btn(S.btnSolo, handlers.solo, "btn btn-primary"), btn(S.btnSplit, handlers.split, "btn"), btn(S.btnNet, handlers.net, "btn")),
    el("p", { class: "note" }, S.titleNote),
    el("div", { class: "btn-row" }, btn(S.btnHow, handlers.how, "btn btn-small")),
  );
  // ひとり
  const soloList = el("div", { class: "stack", id: "solo-levels" });
  refs.solo.append(el("h2", {}, S.soloTitle), soloList, el("div", { class: "btn-row" }, btn(S.btnBack, handlers.title, "btn btn-small")));
  refs.soloList = soloList;
  LEVEL_IDS.forEach((id) => {
    const b = el("button", { type: "button", class: "btn level-btn", "data-level": id }, el("span", {}, S.levelLabel[id]), el("small", {}, S.levelNote[id]));
    b.addEventListener("click", () => handlers.soloLevel(id));
    soloList.append(b);
  });
  refs.soloRecord = el("p", { class: "note", id: "solo-record" });
  refs.solo.insertBefore(refs.soloRecord, refs.solo.lastChild);
  // 遊び方
  const ol = el("ol", {});
  S.how.forEach((t) => ol.append(el("li", {}, t)));
  const guides = el("div", { class: "guides" });
  S.howGuide.forEach((label, i) => {
    const c = el("canvas", { width: "220", height: "124", "aria-hidden": "true" });
    refs.guideCanvases.push(c);
    guides.append(el("div", { class: "guide" }, c, el("span", {}, label)));
  });
  refs.how.append(el("h2", {}, S.howTitle), el("div", { class: "how-body" }, ol, guides), el("div", { class: "btn-row" }, btn(S.btnBack, handlers.title, "btn btn-small")));
  // 結果（中身は表示のたびに作る）
  // 通信が使えない
  refs.nonet.append(
    el("p", { class: "lead" }, S.noNet),
    el("div", { class: "btn-row" }, btn(S.noNetSplit, handlers.split, "btn btn-primary"), btn(S.noNetSolo, handlers.solo, "btn"), btn(S.btnBack, handlers.title, "btn btn-small")),
  );
  // 縦向き
  refs.portrait.append(el("h2", {}, S.portraitTitle), el("p", {}, S.portraitBody));
  return refs;
}

export function animateGuides(refs, season, now) {
  refs.guideCanvases.forEach((c, i) => {
    const ctx = c.getContext("2d");
    drawGuideScene(ctx, i, now, season);
  });
}

export function showSoloRecords(refs) {
  const lines = LEVEL_IDS.map((id) => {
    const r = loadSolo(id);
    return r.w + r.l + r.d > 0 ? `${S.levelLabel[id]} ${S.record(r.w, r.l, r.d)}` : null;
  }).filter(Boolean);
  refs.soloRecord.textContent = lines.join(" ／ ");
}

/** 結果 */
export function renderResult(refs, m, { onAgain, onQuit, onNext, nextLevel }) {
  const mode = m.mode === "split" ? "split" : "full";
  const root = refs.result;
  root.textContent = "";
  const done = m.results.filter(Boolean);
  const tm = m.totals[0];
  const to = m.totals[1];
  root.append(el("h2", {}, verdictText(mode, m.outcome)));
  root.append(el("p", { class: "lead" }, S.resultTotal(tm, to)));
  const maxScore = 20;
  const bars = el("div", { class: "bars" });
  done.forEach((r, i) => {
    const mk = (cls, v) => el("div", { class: `bar ${cls}`, style: `height:${Math.max(2, (v / maxScore) * 100)}%` }, el("span", {}, String(v)));
    bars.append(el("div", { class: "bar-col" }, el("div", { class: "bar-pair" }, mk("me", r.scores[0]), mk("them", r.scores[1])), el("div", { class: "bar-label" }, S.hudRound(i + 1).replace(" / 4", ""))));
  });
  root.append(bars);
  const names = mode === "split" ? [S.left, S.right] : [S.me, m.mode === "solo" ? S.cook : S.opponent];
  root.append(el("p", { class: "legend" }, el("span", { class: "dot me" }), names[0], el("span", { class: "dot them" }), names[1]));
  if (m.outcome === 0) root.append(el("p", { class: "note" }, S.tieNote));
  else if (mode !== "split") {
    let bi = 0;
    done.forEach((r, i) => {
      if (r.scores[0] > done[bi].scores[0]) bi = i;
    });
    root.append(el("p", { class: "note" }, S.bestRound(bi + 1, done[bi].scores[0])));
  }
  if (nextLevel) {
    const p = el("div", { class: "prompt", id: "next-prompt" }, el("span", {}, S.nextLevel(S.levelLabel[nextLevel])), btn(S.yes, () => onNext(nextLevel), "btn btn-small btn-primary"), btn(S.keep, () => p.setAttribute("hidden", ""), "btn btn-small"));
    root.append(p);
  }
  const row = el("div", { class: "btn-row" }, btn(S.again, onAgain, "btn btn-primary"), btn(S.quit, onQuit, "btn"));
  if (mode !== "split" && !m.continued) {
    const text = shareMessage({ seasonId: m.season, mine: tm, theirs: to, outcome: m.outcome });
    const url = sharePageUrl();
    const sh = el("span", { class: "share" });
    sh.append(el("a", { href: tweetShareUrl({ text, url }), target: "_blank", rel: "noopener noreferrer", "aria-label": S.shareX, html: SVG_X }));
    sh.append(el("a", { href: lineShareUrl({ text, url }), target: "_blank", rel: "noopener noreferrer", "aria-label": S.shareLine, html: SVG_LINE }));
    row.append(sh);
  }
  root.append(row);
}

/** 中断（通信） */
export function renderAbort(refs, m, reason, { onSolo, onAgain, onQuit }) {
  const root = refs.abort;
  root.textContent = "";
  const msg = {
    left: S.abortLeft,
    timeout: S.abortTimeout,
    desync: S.abortDesync,
    invalid: S.abortInvalid,
    version: S.abortVersion,
    "room-full": S.abortRoomFull,
    unavailable: S.abortUnavailable,
  }[reason] || S.abortLost;
  const done = m.results.filter(Boolean);
  const showPoints = done.length && reason !== "desync" && reason !== "version";
  root.append(el("p", { class: "lead" }, showPoints ? `${msg}${S.abortPointsNote}` : msg));
  if (showPoints) {
    root.append(el("p", { class: "lead" }, done.map((r, i) => `${S.hudRound(i + 1).replace(" / 4", "")} ${S.pointsOf(r.scores[0])}`).join("  ／  ")));
    root.append(el("p", { class: "note" }, S.abortSoloNote));
  }
  const row = el("div", { class: "btn-row" });
  if (done.length < 4) row.append(btn(S.abortSolo, onSolo, "btn btn-primary"));
  row.append(btn(S.abortAgain, onAgain, "btn"), btn(S.quit, onQuit, "btn"));
  root.append(row);
}
