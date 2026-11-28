/** 指の動きの小さなアニメ（遊び方・盛る間のヒント）。 */
import { drawItem, drawPlate, roundRect } from "./plate-draw.mjs";
import { prefersReducedMotion } from "./fx.mjs";
import { getSeason } from "../engine/season.mjs";
import { S } from "./strings.mjs";

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = (u) => u * u * (3 - 2 * u);

function finger(ctx, x, y, press = 1, alpha = 0.85) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(255,226,196,0.95)";
  ctx.strokeStyle = "rgba(120,80,50,0.7)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, 11 * (0.9 + 0.1 * press), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function arrow(ctx, x0, y0, x1, y1, alpha = 0.5) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = "#7a5a3a";
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.setLineDash([]);
  const a = Math.atan2(y1 - y0, x1 - x0);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - 9 * Math.cos(a - 0.45), y1 - 9 * Math.sin(a - 0.45));
  ctx.lineTo(x1 - 9 * Math.cos(a + 0.45), y1 - 9 * Math.sin(a + 0.45));
  ctx.closePath();
  ctx.fillStyle = "#7a5a3a";
  ctx.fill();
  ctx.restore();
}

/** 盛る間のヒント: 指が、かごの食材からお皿へなぞる（薄く、くり返す）。 */
export function drawPlaceHint(ctx, side, now, alpha = 0.5) {
  const chip = side.chips[0];
  const sx = chip.x + chip.w * 0.7;
  const sy = chip.y + chip.h * 0.5;
  const ex = side.plate.cx - 30;
  const ey = side.plate.cy + 10;
  const period = 2.4;
  const u = prefersReducedMotion() ? 0.6 : ((now % period) / period) * 1.25;
  const k = ease(clamp01(u));
  ctx.save();
  arrow(ctx, sx, sy, ex, ey, alpha * 0.7);
  finger(ctx, sx + (ex - sx) * k, sy + (ey - sy) * k, 1, alpha * (u > 1.1 ? 1 - (u - 1.1) / 0.15 : 1));
  ctx.restore();
}

/** 遊び方の小さな絵。kind: 0 置く / 1 動かす / 2 ちょん */
export function drawGuideScene(ctx, kind, now, seasonId = "autumn") {
  const W = 220;
  const H = 124;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#d9c7a8";
  roundRect(ctx, 0, 0, W, H, 12);
  ctx.fill();
  drawPlate(ctx, 134, 62, 50);
  const period = 2.6;
  const u = prefersReducedMotion() ? 0.6 : (now % period) / period;
  if (kind === 0) {
    ctx.fillStyle = "#c99a62";
    roundRect(ctx, 8, 30, 40, 58, 8);
    ctx.fill();
    drawItem(ctx, seasonId, 4, 28, 58, 0, 0.8, { shadow: false });
    const k = ease(clamp01(u * 1.3));
    const x = 28 + (128 - 28) * k;
    const y = 62 + (66 - 62) * k;
    arrow(ctx, 34, 62, 118, 66, 0.35);
    drawItem(ctx, seasonId, 4, x, y - 20, 1, 0.9);
    finger(ctx, x, y, 1);
  } else if (kind === 1) {
    drawItem(ctx, seasonId, 3, 118, 70, 0, 0.9);
    const k = ease(clamp01(u * 1.3));
    const x = 118 + (154 - 118) * k;
    const y = 70 + (48 - 70) * k;
    arrow(ctx, 118, 76, 152, 54, 0.35);
    drawItem(ctx, seasonId, 3, x, y - 20 * (k > 0 && k < 1 ? 1 : 0), 0, 0.9);
    finger(ctx, x, y + 6, 1);
  } else {
    const taps = Math.floor(u * 3);
    const a = taps % 4;
    drawItem(ctx, seasonId, 1, 134, 62, a, 1.3);
    const pulse = (u * 3) % 1;
    if (pulse < 0.4) {
      finger(ctx, 134, 62, 0.85, 0.9);
      ctx.save();
      ctx.strokeStyle = "rgba(122,90,58,0.6)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(134, 62, 18 + pulse * 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}


/** 盛る間の向きのヒント: 細長い食材の上で、ちょんと触る動きをくり返す。 */
export function drawRotateHint(ctx, side, plate, season, now, alpha = 0.7) {
  const sdef = getSeason(season);
  const it = plate.items.find((p) => !p.held && sdef.items[p.t].oriented);
  if (!it) return false;
  const P = side.plate;
  const sx = P.cx + it.x * P.scale;
  const sy = P.cy + it.y * P.scale;
  const period = 1.6;
  const pulse = prefersReducedMotion() ? 0.2 : (now % period) / period;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = "rgba(122,90,58,0.75)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(sx, sy, 16 + pulse * 22, 0, Math.PI * 2);
  ctx.stroke();
  if (pulse < 0.45) finger(ctx, sx, sy + 10, 0.9, alpha);
  ctx.font = '700 13px "Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP",sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(255,248,230,0.9)";
  ctx.fillStyle = "#4a3520";
  const label = S.hintRotate;
  ctx.strokeText(label, sx, sy + 24);
  ctx.fillText(label, sx, sy + 24);
  ctx.restore();
  return true;
}
