/** 1人ぶんの皿と入力処理。エンジンは生のポインタ列だけを見る（描画は知らない）。
 *
 *   const plate = createPlate({ side, season });
 *   plateTick(plate, events, dt)    // events: [{type:"down"|"move"|"up"|"cancel", id, x, y}]  座標は画面の論理 wu
 *
 * 取る: かごのチップの上で押す → 中心はポインタの 30wu 上。
 * 離す: 中心が皿の中心から 120wu 以内なら置く（112wu 超は寄せる）。外なら、新しい食材は消え、置いてあったものは下がる。
 * ちょん: 10wu 未満・300ms 未満の接触。向きあり食材の上なら 1 段階回す。
 */
import {
  PLATE_R,
  PLATE_CLAMP_R,
  MAX_ITEMS,
  GRAB_DY,
  TAP_MOVE,
  TAP_MS,
  MAX_POINTERS,
} from "./constants.mjs";
import { getSeason } from "./season.mjs";
import { chipAt, toPlate } from "./layout.mjs";

export const HIT_MIN_R = 22; // 画面 wu。指の半径

export function createPlate({ side, season }) {
  return {
    side,
    season,
    sdef: getSeason(season),
    active: false, // かごから取れる（盛る 8 秒のあいだだけ）
    clock: 0,
    items: [], // {id,t,x,y,a,held}
    nextId: 1,
    pointers: new Map(), // id -> {kind:"new"|"pending"|"drag", item, downX, downY, downAt}
    events: [],
    stats: { placed: 0, removed: 0, rotated: 0 },
  };
}

export function plateSetActive(plate, on) {
  plate.active = !!on;
}

/** 皿に置いたもの（置いた順、整数座標）。つかんでいるものは含めない。 */
export function plateItems(plate) {
  return plate.items.filter((it) => !it.held).map((it) => ({ t: it.t, x: it.x, y: it.y, a: it.a }));
}

export function plateCount(plate) {
  return plate.items.length;
}

export function plateFull(plate) {
  return plate.items.length >= MAX_ITEMS;
}

export function plateReset(plate) {
  plate.items = [];
  plate.pointers.clear();
  plate.events.length = 0;
  plate.active = false;
  plate.clock = 0;
}

function holdAt(plate, item, sx, sy) {
  const p = toPlate(plate.side, sx, sy - GRAB_DY);
  item.x = p.x;
  item.y = p.y;
}

function dropItem(plate, item) {
  item.held = false;
  const d = Math.sqrt(item.x * item.x + item.y * item.y);
  if (d > PLATE_R) {
    const i = plate.items.indexOf(item);
    if (i >= 0) plate.items.splice(i, 1);
    plate.stats.removed++;
    plate.events.push({ type: "remove", t: item.t, x: item.x, y: item.y });
    return false;
  }
  if (d > PLATE_CLAMP_R) {
    const k = PLATE_CLAMP_R / d;
    item.x *= k;
    item.y *= k;
  }
  item.x = Math.round(item.x);
  item.y = Math.round(item.y);
  plate.stats.placed++;
  plate.events.push({ type: "place", t: item.t, x: item.x, y: item.y, id: item.id });
  return true;
}

function hitItem(plate, sx, sy) {
  const s = plate.side.plate.scale;
  let best = null;
  for (let i = plate.items.length - 1; i >= 0; i--) {
    const it = plate.items[i];
    if (it.held) continue;
    const cx = plate.side.plate.cx + it.x * s;
    const cy = plate.side.plate.cy + it.y * s;
    const r = Math.max(plate.sdef.items[it.t].r * s, HIT_MIN_R);
    const dx = sx - cx;
    const dy = sy - cy;
    if (dx * dx + dy * dy <= r * r) {
      best = it;
      break; // あとから置いたほう
    }
  }
  return best;
}

function release(plate, ptr, canTap, sx, sy) {
  if (ptr.kind === "new" || ptr.kind === "drag") {
    dropItem(plate, ptr.item);
  } else if (ptr.kind === "pending" && canTap) {
    const dx = sx - ptr.downX;
    const dy = sy - ptr.downY;
    const dt = plate.clock - ptr.downAt;
    if (dx * dx + dy * dy < TAP_MOVE * TAP_MOVE && dt < TAP_MS / 1000 && plate.sdef.items[ptr.item.t].oriented) {
      ptr.item.a = (ptr.item.a + 1) % 4;
      plate.stats.rotated++;
      plate.events.push({ type: "rotate", t: ptr.item.t, id: ptr.item.id });
    }
  }
}

export function plateEvent(plate, ev) {
  const { type, id } = ev;
  const sx = ev.x;
  const sy = ev.y;
  if (type === "down") {
    if (!plate.active) return;
    if (plate.pointers.has(id) || plate.pointers.size >= MAX_POINTERS) return;
    const chip = chipAt(plate.side, sx, sy);
    if (chip >= 0) {
      if (plateFull(plate)) {
        plate.events.push({ type: "full" });
        return;
      }
      const item = { id: plate.nextId++, t: chip, x: 0, y: 0, a: 0, held: true };
      holdAt(plate, item, sx, sy);
      plate.items.push(item);
      plate.pointers.set(id, { kind: "new", item, downX: sx, downY: sy, downAt: plate.clock });
      plate.events.push({ type: "pick", t: chip });
      return;
    }
    const hit = hitItem(plate, sx, sy);
    if (hit) plate.pointers.set(id, { kind: "pending", item: hit, downX: sx, downY: sy, downAt: plate.clock });
    return;
  }
  const ptr = plate.pointers.get(id);
  if (!ptr) return;
  if (type === "move") {
    if (ptr.kind === "pending") {
      const dx = sx - ptr.downX;
      const dy = sy - ptr.downY;
      if (dx * dx + dy * dy >= TAP_MOVE * TAP_MOVE) {
        ptr.kind = "drag";
        ptr.item.held = true;
        plate.events.push({ type: "pick", t: ptr.item.t });
      }
    }
    if (ptr.kind === "new" || ptr.kind === "drag") holdAt(plate, ptr.item, sx, sy);
    return;
  }
  if (type === "up" || type === "cancel") {
    // pointercancel は離したのと同じ扱い（ちょんは数えない）
    release(plate, ptr, type === "up", sx, sy);
    plate.pointers.delete(id);
  }
}

/** 全ポインタを離したのと同じに扱う（時間切れ、縦向きになったとき）。 */
export function plateReleaseAll(plate) {
  for (const [id, ptr] of plate.pointers) {
    release(plate, ptr, false, ptr.downX, ptr.downY);
    plate.pointers.delete(id);
  }
}

export function plateTick(plate, events, dt) {
  plate.events.length = 0;
  if (events) for (const ev of events) plateEvent(plate, ev);
  plate.clock += dt;
}
