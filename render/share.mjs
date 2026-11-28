/** 共有文と記録（localStorage）。文字だけ。見本や seed は出さない。 */
import { S } from "./strings.mjs";
import { STORAGE_MUTED, STORAGE_AI_LEVEL, STORAGE_SOLO_PREFIX } from "../engine/constants.mjs";

export function getJstDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric" }).formatToParts(now);
  const pick = (t) => Number(parts.find((p) => p.type === t)?.value);
  const month = pick("month");
  const day = pick("day");
  return { year: pick("year"), month, day, label: `${month}月${day}日` };
}

export function shareMessage({ seasonId, mine, theirs, outcome, date = getJstDate() }) {
  const verdict = outcome > 0 ? S.shareWin : outcome < 0 ? S.shareLose : S.shareDraw;
  return S.shareText(date.label, S.seasonTitle[seasonId], mine, theirs, verdict);
}

export function sharePageUrl(loc = globalThis.location) {
  if (!loc || loc.protocol === "file:" || !loc.origin || loc.origin === "null") return "";
  let path = String(loc.pathname || "/").replace(/\/index\.html$/i, "/");
  if (!path) path = "/";
  return `${loc.origin}${path}`;
}

export function tweetShareUrl({ text, url = "" }) {
  const p = new URLSearchParams();
  if (text) p.set("text", text);
  if (url) p.set("url", url);
  return `https://twitter.com/intent/tweet?${p.toString()}`;
}

export function lineShareUrl({ text, url = "" }) {
  return `https://line.me/R/share?text=${encodeURIComponent([text, url].filter(Boolean).join("\n"))}`;
}

function safe(fn, fallback) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export function loadMuted(storage = globalThis.localStorage) {
  return safe(() => storage.getItem(STORAGE_MUTED) === "1", false);
}
export function saveMuted(v, storage = globalThis.localStorage) {
  safe(() => storage.setItem(STORAGE_MUTED, v ? "1" : "0"));
}
export function loadAiLevel(storage = globalThis.localStorage) {
  const v = safe(() => storage.getItem(STORAGE_AI_LEVEL), null);
  return v === "novice" || v === "mid" || v === "skilled" ? v : "mid";
}
export function saveAiLevel(v, storage = globalThis.localStorage) {
  safe(() => storage.setItem(STORAGE_AI_LEVEL, v));
}
export function loadSolo(level, storage = globalThis.localStorage) {
  const raw = safe(() => storage.getItem(STORAGE_SOLO_PREFIX + level), null);
  const d = safe(() => JSON.parse(raw), null);
  if (!d || typeof d !== "object") return { w: 0, l: 0, d: 0, best: 0 };
  const n = (x) => (Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
  return { w: n(d.w), l: n(d.l), d: n(d.d), best: n(d.best) };
}
/** outcome: 1 勝ち / -1 負け / 0 引き分け。total は自分の合計。 */
export function saveSolo(level, outcome, total, storage = globalThis.localStorage) {
  const cur = loadSolo(level, storage);
  if (outcome > 0) cur.w++;
  else if (outcome < 0) cur.l++;
  else cur.d++;
  cur.best = Math.max(cur.best, total);
  safe(() => storage.setItem(STORAGE_SOLO_PREFIX + level, JSON.stringify(cur)));
  return cur;
}
