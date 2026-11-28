/** 画面の描画。engine の match だけを読む（エンジンは描画を知らない）。 */
import { VIEW_W, VIEW_H, T_THINK, T_PLACE, T_SHRINK, ROUNDS, SCORE_PARAMS } from "../engine/constants.mjs";
import { getSeason } from "../engine/season.mjs";
import { gradeOf } from "../engine/score.mjs";
import { mihonShrink, revealCount, REVEAL_STEP } from "../engine/match.mjs";
import { drawItem, drawPlate, drawChip, drawMarkBadge, roundRect } from "./plate-draw.mjs";
import { drawPlaceHint, drawRotateHint } from "./hand-guides.mjs";
import { popScale, drawFx } from "./fx.mjs";
import { S, gradeText, verdictText } from "./strings.mjs";

const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP",sans-serif';
const TAU = Math.PI * 2;

function text(ctx, str, x, y, { size = 16, weight = 700, color = "#3a2a1a", align = "left", base = "alphabetic", stroke = null } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = base;
  if (stroke) {
    ctx.lineWidth = 4;
    ctx.strokeStyle = stroke;
    ctx.lineJoin = "round";
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

function backdrop(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, "#d8c4a2");
  g.addColorStop(1, "#c4ab84");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // 木目
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.strokeStyle = "#6a4a28";
  for (let y = 18; y < VIEW_H; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(200, y - 5, 500, y + 6, VIEW_W, y - 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHud(ctx, m, ui) {
  ctx.save();
  ctx.fillStyle = "rgba(58,40,24,0.86)";
  ctx.fillRect(0, 0, VIEW_W, 44);
  const k = Math.min(ROUNDS - 1, Math.max(0, m.round));
  if (m.phase !== "intro" && m.phase !== "waiting-go") {
    text(ctx, S.hudRound(k + 1), 14, 29, { size: 17, color: "#f6ead2" });
  }
  let center = "";
  let left = null;
  if (m.phase === "think") left = T_THINK - m.phaseT;
  else if (m.phase === "place") left = T_PLACE - m.phaseT;
  if (left !== null) center = S.hudTime(Math.max(0, Math.ceil(left - 1e-6)));
  else if (m.phase === "reveal") center = S.reveal;
  else if (m.phase === "wait") center = ui.slowWait ? S.waitingSlow : S.waiting;
  if (center) {
    if (m.layout.mode === "split") {
      text(ctx, center, 209, 29, { size: 17, color: "#fff7e4", align: "center" });
      text(ctx, center, 633, 29, { size: 17, color: "#fff7e4", align: "center" });
    } else text(ctx, center, VIEW_W / 2, 29, { size: 18, color: "#fff7e4", align: "center" });
  }
  // 帯
  let frac = 0;
  let col = "#e8c46a";
  if (m.phase === "think") {
    frac = 1 - m.phaseT / T_THINK;
    col = "#a9c27a";
  } else if (m.phase === "place") {
    frac = 1 - m.phaseT / T_PLACE;
    if (T_PLACE - m.phaseT <= 3) col = "#d9533d";
  }
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fillRect(0, 40, VIEW_W, 4);
  ctx.fillStyle = col;
  ctx.fillRect(0, 40, VIEW_W * Math.max(0, Math.min(1, frac)), 4);
  if (ui.reconnecting) text(ctx, S.reconnecting, 86, 29, { size: 12, color: "#f0c8a0" });
  ctx.restore();
}

function dimOutside(ctx, cx, cy, r, alpha, x0, w) {
  ctx.save();
  ctx.fillStyle = `rgba(30,18,6,${alpha})`;
  ctx.beginPath();
  ctx.rect(x0, 44, w, VIEW_H - 44);
  ctx.arc(cx, cy, r, 0, TAU, true);
  ctx.fill("evenodd");
  ctx.restore();
}

function nameTag(ctx, name, x, y, scale = 1) {
  ctx.save();
  ctx.font = `700 ${Math.round(11 * scale + 1)}px ${FONT}`;
  const w = ctx.measureText(name).width + 10;
  ctx.fillStyle = "rgba(255,248,230,0.92)";
  ctx.strokeStyle = "rgba(120,90,50,0.5)";
  roundRect(ctx, x - w / 2, y - 8, w, 16, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#4a3520";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name, x, y + 0.5);
  ctx.restore();
}

/** 見本を、皿の座標 → 画面（中心 (cx,cy)、倍率 s）に描く。 */
function drawMihon(ctx, m, mihon, cx, cy, s, { alpha = 1, names = false } = {}) {
  const sdef = getSeason(mihon.season);
  for (const it of mihon.items) {
    drawItem(ctx, mihon.season, it.t, cx + it.x * s, cy + it.y * s, it.a, s, { alpha });
  }
  if (names) {
    for (const it of mihon.items) {
      nameTag(ctx, sdef.items[it.t].name, cx + it.x * s, cy + it.y * s + sdef.items[it.t].r * s + 11, 1);
    }
  }
}

function lerp(a, b, u) {
  return a + (b - a) * u;
}

function drawSide(ctx, m, side, plate, ui, opts = {}) {
  const P = side.plate;
  const mihon = m.mihons[Math.min(ROUNDS - 1, m.round)];
  const playing = m.phase === "place" || m.phase === "think";
  drawPlate(ctx, P.cx, P.cy, P.drawR);
  if (m.phase === "place") dimOutside(ctx, P.cx, P.cy, P.drawR, 0.1, side.x0, side.w);
  // かご
  for (const c of side.chips) {
    const pressed = [...plate.pointers.values()].some((p) => p.item && p.item.t === c.t && p.kind === "new");
    drawChip(ctx, m.season, c, { active: plate.active, pressed, full: plate.active && plate.items.length >= 10 });
  }
  // 見本（考える: 皿の上に大きく、盛る: 札に縮む）
  const shrink = mihonShrink(m);
  if (playing || m.phase === "wait" || m.phase === "between") {
    const card = side.mihonCard;
    if (shrink > 0 || m.phase === "wait") {
      ctx.save();
      ctx.fillStyle = "rgba(255,250,236,0.94)";
      ctx.strokeStyle = "rgba(100,70,40,0.55)";
      roundRect(ctx, card.x, card.y, card.w, card.h, 10);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    if (m.phase === "think") {
      drawMihon(ctx, m, mihon, P.cx, P.cy, P.scale, { names: true });
    } else if (m.phase === "place") {
      const u = shrink < 1 ? ease(shrink) : 1;
      const cx = lerp(P.cx, card.cx, u);
      const cy = lerp(P.cy, card.cy, u);
      const s = lerp(P.scale, card.scale, u);
      if (u < 1) {
        ctx.save();
        ctx.globalAlpha = 1 - 0.0;
        drawMihon(ctx, m, mihon, cx, cy, s, {});
        ctx.restore();
      } else drawMihon(ctx, m, mihon, card.cx, card.cy, card.scale, { names: m.layout.mode !== "split" });
    }
  }
  // 置いたもの
  const lifted = [];
  for (const it of plate.items) {
    const sx = P.cx + it.x * P.scale;
    const sy = P.cy + it.y * P.scale;
    if (it.held) lifted.push({ it, sx, sy });
    else drawItem(ctx, m.season, it.t, sx, sy, it.a, P.scale * popScale(ui.fx, it.id));
  }
  for (const { it, sx, sy } of lifted) {
    ctx.save();
    ctx.fillStyle = "rgba(40,20,0,0.18)";
    ctx.beginPath();
    ctx.ellipse(sx, sy + 26, 14, 5, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    drawItem(ctx, m.season, it.t, sx, sy, it.a, P.scale * 1.12, { shadow: false });
  }
  // 点の札（伏せたまま）
  const sc = side.scoreCard;
  ctx.save();
  ctx.fillStyle = "rgba(255,250,236,0.9)";
  ctx.strokeStyle = "rgba(100,70,40,0.5)";
  roundRect(ctx, sc.x, sc.y, sc.w, sc.h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  const idx = side.id;
  const done = m.results.filter(Boolean);
  const total = done.reduce((a, r) => a + r.scores[idx], 0);
  const big = side.plate.scale < 1 ? 20 : 30;
  text(ctx, opts.label || "", sc.x + sc.w / 2, sc.y + (big < 24 ? 18 : 28), { size: big < 24 ? 12 : 15, color: "#6a5238", align: "center" });
  text(ctx, S.totalOf(total), sc.x + sc.w / 2, sc.y + sc.h / 2 + (big < 24 ? 10 : 14), { size: big < 24 ? 13 : 17, color: "#3a2a1a", align: "center" });
  if (!(side.plate.scale < 1)) {
    done.forEach((r, i) => text(ctx, `${i + 1}皿目 ${r.scores[idx]}点`, sc.x + sc.w / 2, sc.y + sc.h / 2 + 38 + i * 17, { size: 12, color: "#6a5238", align: "center" }));
  }
  // ひとこと欄
  if (side.caption) {
    let msg = "";
    if (m.phase === "think") msg = S.think;
    else if (m.phase === "place") msg = ui.fullFlash > 0 ? S.full : S.place;
    if (msg) text(ctx, msg, side.caption.x + side.caption.w / 2, side.caption.y + 22, { size: 17, color: "#4a3520", align: "center", stroke: "rgba(255,248,230,0.8)" });
  } else if (m.phase === "place" && ui.fullFlash > 0) {
    text(ctx, S.full, P.cx, P.cy + P.drawR + 18, { size: 12, color: "#4a3520", align: "center" });
  }
  // 蓋（通信: 置き終わって相手待ち）
  if (m.phase === "wait") drawLid(ctx, P.cx, P.cy, P.drawR, 1);
  // 操作ヒント（なぞる → 置いたあとは向き）
  if (m.phase === "place" && ui.hintLevel > 0) {
    if (m.phaseT < 3.8 && plate.stats.placed < 1) drawPlaceHint(ctx, side, ui.now, 0.6);
    if (m.phaseT < 6.8 && (plate.stats.placed >= 1 || m.phaseT > 2.0)) {
      drawRotateHint(ctx, side, plate, m.season, ui.now, 0.75);
    }
  }
}

function ease(u) {
  return u * u * (3 - 2 * u);
}

function drawLid(ctx, cx, cy, r, lift) {
  // lift: 0=かぶっている / 1=あいている
  if (lift >= 1) return;
  ctx.save();
  ctx.globalAlpha = 1 - lift;
  const dy = -lift * 40;
  const g = ctx.createRadialGradient(cx - r * 0.3, cy + dy - r * 0.35, r * 0.1, cx, cy + dy, r);
  g.addColorStop(0, "#5a3a2a");
  g.addColorStop(1, "#2b1a12");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy + dy, r, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "#c9a45a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy + dy, r - 10, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = "#c9a45a";
  ctx.beginPath();
  ctx.arc(cx, cy + dy, 8, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** 開く: 自分の皿と相手の皿が並ぶ。フルは左右に 2 枚、分割は各半分のまま。 */
function drawReveal(ctx, m, ui) {
  const k = Math.min(ROUNDS - 1, m.round);
  const res = m.results[k];
  const mihon = m.mihons[k];
  if (!res) return;
  const split = m.layout.mode === "split";
  const cnt = revealCount(m);
  const t0 = split ? 0.1 : 0.5; // フルは蓋が上がるまで
  const plates = split
    ? m.layout.sides.map((s) => ({ cx: s.plate.cx, cy: s.plate.cy, s: s.plate.scale, r: s.plate.drawR }))
    : [
        { cx: 212, cy: 214, s: 0.9, r: 112 },
        { cx: 632, cy: 214, s: 0.9, r: 112 },
      ];
  const labels = split ? [S.left, S.right] : [S.me, m.mode === "solo" ? S.cook : S.opponent];
  plates.forEach((p, i) => {
    drawPlate(ctx, p.cx, p.cy, p.r);
    // 見本の薄い輪
    for (const it of mihon.items) {
      const x = p.cx + it.x * p.s;
      const y = p.cy + it.y * p.s;
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.strokeStyle = "#6a4a28";
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, getSeason(m.season).items[it.t].r * p.s + 3, 0, TAU);
      ctx.stroke();
      ctx.restore();
      drawItem(ctx, m.season, it.t, x, y, it.a, p.s, { alpha: 0.2, shadow: false });
    }
    const items = res.items[i];
    const shown = m.phase === "result" || m.phase === "waiting-end" ? 99 : Math.max(0, Math.floor((m.phaseT - t0) / REVEAL_STEP));
    items.forEach((it, j) => {
      // 自分の皿と同じ端末の皿は、最初から見える。相手の皿は、ふたが上がってから 1 個ずつ。
      if (!split && i === 1 && j >= shown) return;
      drawItem(ctx, m.season, it.t, p.cx + it.x * p.s, p.cy + it.y * p.s, it.a, p.s);
    });
    items.forEach((it, j) => {
      if (j >= shown) return;
      drawMarkBadge(ctx, res.detail[i].placedMarks[j], p.cx + it.x * p.s + 12 * p.s, p.cy + it.y * p.s - 14 * p.s, 1);
    });
    if (!split && i === 1 && m.phase === "reveal") drawLid(ctx, p.cx, p.cy, p.r, Math.min(1, Math.max(0, (m.phaseT - 0.15) / 0.35)));
    text(ctx, labels[i], p.cx, p.cy - p.r - 8, { size: 14, color: "#4a3520", align: "center" });
  });
  // 中央: 点
  const allShown = Math.max(res.items[0].length, res.items[1].length) * REVEAL_STEP + t0 + 0.2;
  const cx = split ? 422 : 422;
  if (m.phaseT >= allShown || m.phase === "result") {
    const cy = split ? 120 : 150;
    const g0 = res.grades[0];
    const g1 = res.grades[1];
    ctx.save();
    ctx.fillStyle = "rgba(255,250,236,0.94)";
    ctx.strokeStyle = "rgba(100,70,40,0.5)";
    const w = split ? 132 : 176;
    roundRect(ctx, cx - w / 2, cy - 42, w, split ? 168 : 188, 12);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    text(ctx, S.pointsOf(res.scores[0]), cx - (split ? 28 : 38), cy + 4, { size: split ? 26 : 32, color: "#2e5a8a", align: "center" });
    text(ctx, S.pointsOf(res.scores[1]), cx + (split ? 28 : 38), cy + 4, { size: split ? 26 : 32, color: "#8a3a2e", align: "center" });
    if (!split) {
      text(ctx, gradeText(g0), cx - 38, cy + 30, { size: 12, color: "#2e5a8a", align: "center" });
      text(ctx, gradeText(g1), cx + 38, cy + 30, { size: 12, color: "#8a3a2e", align: "center" });
    }
    const diff = m.totals[0] - m.totals[1];
    const done = m.results.filter(Boolean);
    const t0s = done.reduce((a, r) => a + r.scores[0], 0);
    const t1s = done.reduce((a, r) => a + r.scores[1], 0);
    text(ctx, `${t0s} - ${t1s}`, cx, cy + (split ? 50 : 62), { size: 18, color: "#4a3520", align: "center" });
    text(ctx, S.totalOf(t0s) + "", cx, cy + (split ? 70 : 84), { size: 11, color: "#6a5238", align: "center" });
    const line = (detail, x, y) => {
      const c = { great: 0, ok: 0, tri: 0 };
      for (const mk of detail.placedMarks) if (c[mk] !== undefined) c[mk]++;
      const pen = Math.min(SCORE_PARAMS.extraCap, SCORE_PARAMS.extra * detail.extras);
      let s = S.breakMarks(c.great, c.ok, c.tri);
      if (pen > 0) s += "  " + S.breakExtra(Math.round(pen));
      text(ctx, s, x, y, { size: split ? 9 : 11, color: "#6a5238", align: "center" });
    };
    line(res.detail[0], cx - (split ? 28 : 38), cy + (split ? 88 : 108));
    line(res.detail[1], cx + (split ? 28 : 38), cy + (split ? 88 : 108));
    void diff;
  }
}

function drawIntro(ctx, m, ui) {
  backdrop(ctx);
  const u = Math.min(1, m.phaseT / 0.5);
  ctx.save();
  ctx.globalAlpha = u;
  text(ctx, S.seasonTitle[m.season], VIEW_W / 2, 180, { size: 56, color: "#3a2a1a", align: "center" });
  text(ctx, S.introSub, VIEW_W / 2, 224, { size: 18, color: "#5a4328", align: "center" });
  const sub = m.mode === "split" ? S.versusSplit : m.mode === "net" ? S.versusNet : S.versus(S.levelLabel[m.level]);
  text(ctx, sub, VIEW_W / 2, 262, { size: 16, color: "#6a5238", align: "center" });
  ctx.restore();
}

/** 全体の描画 */
export function drawFrame(ctx, m, ui) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (!m) {
    backdrop(ctx);
    return;
  }
  if (m.phase === "intro" || m.phase === "waiting-go") {
    drawIntro(ctx, m, ui);
    if (m.phase === "waiting-go") text(ctx, S.waiting, VIEW_W / 2, 300, { size: 16, color: "#6a5238", align: "center" });
    return;
  }
  backdrop(ctx);
  if (m.phase === "reveal" || m.phase === "result" || m.phase === "waiting-end") {
    drawReveal(ctx, m, ui);
  } else if (m.phase === "aborted") {
    if (m.results.length) {
      const last = m.results.length - 1;
      const keep = m.round;
      m.round = last;
      drawReveal(ctx, m, ui);
      m.round = keep;
    }
  } else {
    m.layout.sides.forEach((side, i) => drawSide(ctx, m, side, m.plates[i], ui, { label: m.layout.mode === "split" ? (i === 0 ? S.left : S.right) : S.me }));
    if (m.layout.mode === "split") {
      ctx.fillStyle = "rgba(60,40,20,0.55)";
      ctx.fillRect(418, 44, 8, VIEW_H - 44);
    }
  }
  if (m.layout.mode === "split" && (m.phase === "reveal" || m.phase === "result" || m.phase === "waiting-end")) {
    ctx.fillStyle = "rgba(60,40,20,0.55)";
    ctx.fillRect(418, 44, 8, VIEW_H - 44);
  }
  drawHud(ctx, m, ui);
  drawFx(ctx, ui.fx);
}

export { gradeOf, verdictText };
