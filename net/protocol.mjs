// 通信メッセージの形（DESIGN §6.3）。JSON 文字列で送る。ここは「形」の検査だけを受け持つ。
// 置き方の中身の検査（範囲・件数）は engine の validatePlacements、ハッシュの照合は session が行う。
//
// 受け取った文字列が壊れている・大きすぎる・種類が未知・項目の型が違う → parse は { ok:false } を返す
// （呼び出し側は黙って捨てる。状態は変えない）。未知の項目は取り除く。

export const PROTO_V = 1;
export const MAX_MSG_BYTES = 4096;
export const ROUNDS = 4;

/** 時間の決まり（ms）。DESIGN §6.6。 */
export const TIMEOUTS = Object.freeze({
  JOIN: 30000,          // T_JOIN: 相手が部屋に来るまで
  HELLO: 10000,         // T_HELLO: 入室から hello / start / ack がそろうまで
  HEARTBEAT: 2000,      // T_HEARTBEAT: ping の間隔
  SILENCE: 6000,        // 3回ぶん音沙汰なしで「切れた」と見なす
  COMMIT_WAIT: 15000,   // T_COMMIT_WAIT: 自分が盛り終わってから相手の commit/reveal まで
  RESUME: 25000,        // T_RESUME: 切れたあと戻ってくるのを待つ
});

export const KINDS = Object.freeze([
  "hello", "start", "ack", "go", "commit", "reveal", "done", "ready", "ping", "pong", "sync", "rematch", "bye",
]);

export const BYE_REASONS = Object.freeze(["left", "desync", "invalid", "version", "timeout"]);

export function byteLength(str) {
  // UTF-8 のバイト数（TextEncoder がなくても数えられる）
  let n = 0;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c < 0xdc00) { n += 4; i++; }
    else n += 3;
  }
  return n;
}

const isInt = (x, lo, hi) => typeof x === "number" && Number.isInteger(x) && x >= lo && x <= hi;
const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const MATCH_ID = /^\d{8}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const NONCE = /^[0-9a-f]{16,64}$/;
const DIGEST = /^[0-9A-Za-z:_-]{1,128}$/;
const VER = /^[0-9A-Za-z._+:-]{1,64}$/;
const SEASON_STR = /^[0-9A-Za-z_-]{1,16}$/;

function parseHave(h) {
  if (!isObj(h)) return null;
  if (!(h.st === 0 || h.st === 1)) return null;
  if (!isInt(h.g, -1, ROUNDS - 1)) return null;
  if (h.re !== undefined && h.re !== 0 && h.re !== 1) return null;
  if (!Array.isArray(h.r) || h.r.length > ROUNDS) return null;
  const r = [];
  for (const row of h.r) {
    if (!Array.isArray(row) || row.length !== 4) return null;
    for (const f of row) if (f !== 0 && f !== 1) return null;
    r.push([row[0], row[1], row[2], row[3]]);
  }
  return { st: h.st, g: h.g, r, re: h.re === 1 ? 1 : 0 };
}

// 各種類の検査。戻り値は「取り出した項目」か null。m の扱いは needsM で決める。
const SCHEMAS = {
  hello: { m: "opt", f: (o) => (typeof o.ver === "string" && VER.test(o.ver) ? { ver: o.ver } : null) },
  start: {
    m: "req",
    f: (o) => {
      if (!isInt(o.seed, 0, 0xffffffff)) return null;
      const s = o.season;
      if (!(isInt(s, 0, 3) || (typeof s === "string" && SEASON_STR.test(s)))) return null;
      return { seed: o.seed, season: s };
    },
  },
  ack: { m: "req", f: () => ({}) },
  go: { m: "req", f: (o) => (isInt(o.r, 0, ROUNDS - 1) ? { r: o.r } : null) },
  commit: { m: "req", f: (o) => (isInt(o.r, 0, ROUNDS - 1) && typeof o.h === "string" && HEX64.test(o.h) ? { r: o.r, h: o.h } : null) },
  reveal: {
    m: "req",
    f: (o) => {
      if (!isInt(o.r, 0, ROUNDS - 1)) return null;
      if (typeof o.nonce !== "string" || !NONCE.test(o.nonce)) return null;
      if (!Array.isArray(o.items) || o.items.length > 64) return null;
      const items = [];
      for (const it of o.items) {
        if (!isObj(it)) return null;
        items.push({ t: it.t, x: it.x, y: it.y, a: it.a });
      }
      return { r: o.r, nonce: o.nonce, items };
    },
  },
  done: { m: "req", f: (o) => (isInt(o.r, 0, ROUNDS - 1) && typeof o.d === "string" && DIGEST.test(o.d) ? { r: o.r, d: o.d } : null) },
  ready: { m: "req", f: (o) => (isInt(o.r, 0, ROUNDS - 1) ? { r: o.r } : null) },
  ping: { m: "opt", f: (o) => (isInt(o.n, 0, 0x7fffffff) ? { n: o.n } : null) },
  pong: { m: "opt", f: (o) => (isInt(o.n, 0, 0x7fffffff) ? { n: o.n } : null) },
  sync: { m: "opt", f: (o) => { const h = parseHave(o.have); return h ? { have: h } : null; } },
  rematch: { m: "req", f: (o) => (typeof o.want === "boolean" ? { want: o.want } : null) },
  bye: { m: "opt", f: (o) => (BYE_REASONS.includes(o.why) ? { why: o.why } : null) },
};

/** 受信した文字列を検査する。{ ok:true, msg } か { ok:false, why }。例外は投げない。 */
export function parse(raw) {
  try {
    if (typeof raw !== "string") return { ok: false, why: "type" };
    if (raw.length > MAX_MSG_BYTES || byteLength(raw) > MAX_MSG_BYTES) return { ok: false, why: "size" };
    let o;
    try { o = JSON.parse(raw); } catch { return { ok: false, why: "json" }; }
    if (!isObj(o)) return { ok: false, why: "shape" };
    const k = o.k;
    if (typeof k !== "string" || !Object.prototype.hasOwnProperty.call(SCHEMAS, k)) return { ok: false, why: "kind" };
    // hello だけは v が違っても読む（バージョン違いを知らせるため）。ほかは v が合わなければ捨てる。
    if (k === "hello") {
      if (!isInt(o.v, 0, 9999)) return { ok: false, why: "v" };
    } else if (o.v !== PROTO_V) return { ok: false, why: "v" };
    const sc = SCHEMAS[k];
    let m = "";
    if (o.m === undefined || o.m === "") {
      if (sc.m === "req") return { ok: false, why: "m" };
    } else if (typeof o.m === "string" && MATCH_ID.test(o.m)) m = o.m;
    else return { ok: false, why: "m" };
    const body = sc.f(o);
    if (!body) return { ok: false, why: "fields" };
    return { ok: true, msg: { v: o.v, k, m, ...body } };
  } catch {
    return { ok: false, why: "error" };
  }
}

/** 送る文字列を作る。 */
export function encode(k, m, body = {}) {
  const o = { v: PROTO_V, k };
  if (m) o.m = m;
  return JSON.stringify({ ...o, ...body });
}

/** commit のハッシュ: SHA-256(canonical(r, items) + "|" + nonce)。 */
export function commitHash(hash, canonicalize, r, items, nonce) {
  return hash(canonicalize(r, items) + "|" + nonce);
}
