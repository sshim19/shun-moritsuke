/** 食材・皿・かご・見本の描画。座標は画面の論理 wu。 */
import { getSeason } from "../engine/season.mjs";

const TAU = Math.PI * 2;

function grad(ctx, x, y, r, c1, c2) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.05);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  return g;
}

function lighten(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + k);
  const g = Math.min(255, ((n >> 8) & 255) + k);
  const b = Math.min(255, (n & 255) + k);
  return `rgb(${r},${g},${b})`;
}

function capsulePath(ctx, len, wid) {
  const r = wid / 2;
  ctx.beginPath();
  ctx.moveTo(-len + r, -r);
  ctx.lineTo(len - r, -r);
  ctx.arc(len - r, 0, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(-len + r, r);
  ctx.arc(-len + r, 0, r, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.closePath();
}

/** 形ごとの描画。原点中心、半径 r、横向き（向きありは x 軸方向が長い）。 */
const SHAPES = {
  round(ctx, d, r) {
    ctx.fillStyle = grad(ctx, 0, 0, r, lighten(d.color, 40), d.color);
    ctx.strokeStyle = d.dark;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.beginPath();
    ctx.ellipse(-r * 0.3, -r * 0.35, r * 0.28, r * 0.16, -0.6, 0, TAU);
    ctx.fill();
    if (d.id === "nasu" || d.id === "kaki" || d.id === "sudachi") {
      ctx.fillStyle = "#4f7a35";
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.92, r * 0.34, r * 0.18, 0, 0, TAU);
      ctx.fill();
    }
    if (d.id === "kabu") {
      ctx.strokeStyle = "#7fae5a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(0, -r - 4);
      ctx.stroke();
    }
  },
  flower(ctx, d, r) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - Math.PI / 2;
      ctx.fillStyle = grad(ctx, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.5, lighten(d.color, 30), d.color);
      ctx.strokeStyle = d.dark;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.5, r * 0.36, a, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = "#f6d46a";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.2, 0, TAU);
    ctx.fill();
  },
  flower4(ctx, d, r) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      ctx.fillStyle = d.color;
      ctx.strokeStyle = d.dark;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, r * 0.42, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = "#6b9a3a";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.2, 0, TAU);
    ctx.fill();
  },
  cone(ctx, d, r) {
    ctx.fillStyle = grad(ctx, 0, 0, r, lighten(d.color, 30), d.color);
    ctx.strokeStyle = d.dark;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.quadraticCurveTo(-r * 0.2, -r * 0.8, -r, -r * 0.55);
    ctx.lineTo(-r, r * 0.55);
    ctx.quadraticCurveTo(-r * 0.2, r * 0.8, r, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = d.dark;
    ctx.lineWidth = 1.5;
    for (const x of [-0.5, 0, 0.45]) {
      ctx.beginPath();
      ctx.moveTo(r * x, -r * 0.45);
      ctx.quadraticCurveTo(r * x - 3, 0, r * x, r * 0.45);
      ctx.stroke();
    }
  },
  bud(ctx, d, r) {
    ctx.fillStyle = grad(ctx, 0, 0, r, lighten(d.color, 35), d.color);
    ctx.strokeStyle = d.dark;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.bezierCurveTo(r * 0.9, -r * 0.5, r * 0.8, r * 0.9, 0, r * 0.95);
    ctx.bezierCurveTo(-r * 0.8, r * 0.9, -r * 0.9, -r * 0.5, 0, -r);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.7);
    ctx.quadraticCurveTo(r * 0.3, 0, 0, r * 0.7);
    ctx.moveTo(0, -r * 0.7);
    ctx.quadraticCurveTo(-r * 0.3, 0, 0, r * 0.7);
    ctx.stroke();
  },
  capsule(ctx, d, r) {
    const wid = d.id === "shirauo" ? r * 0.55 : d.id === "daikon" ? r * 0.8 : r * 0.9;
    capsulePath(ctx, r, wid);
    ctx.fillStyle = grad(ctx, 0, 0, r, lighten(d.color, 22), d.color);
    ctx.strokeStyle = d.dark;
    ctx.fill();
    ctx.stroke();
    if (d.id === "matsutake") {
      ctx.fillStyle = "#8a6240";
      ctx.beginPath();
      ctx.ellipse(r * 0.55, 0, r * 0.45, wid * 0.62, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
    } else if (d.id === "shirauo") {
      ctx.fillStyle = "#333";
      ctx.beginPath();
      ctx.arc(r * 0.62, -wid * 0.1, 1.8, 0, TAU);
      ctx.fill();
    } else if (d.id === "daikon") {
      ctx.fillStyle = "#6fae52";
      ctx.beginPath();
      ctx.ellipse(-r * 0.95, 0, r * 0.22, wid * 0.38, 0, 0, TAU);
      ctx.fill();
    }
  },
  shell(ctx, d, r) {
    ctx.fillStyle = grad(ctx, 0, 0, r, lighten(d.color, 22), d.color);
    ctx.strokeStyle = d.dark;
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, r * 0.6);
    ctx.quadraticCurveTo(-r * 1.1, -r * 0.9, 0, -r * 0.9);
    ctx.quadraticCurveTo(r * 1.1, -r * 0.9, r * 0.9, r * 0.6);
    ctx.quadraticCurveTo(0, r * 0.95, -r * 0.9, r * 0.6);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 1.2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * r * 0.18, r * 0.55);
      ctx.lineTo(i * r * 0.36, -r * 0.75);
      ctx.stroke();
    }
  },
  fish(ctx, d, r) {
    ctx.fillStyle = grad(ctx, 0, 0, r, lighten(d.color, 18), d.color);
    ctx.strokeStyle = d.dark;
    ctx.beginPath();
    ctx.ellipse(r * 0.1, 0, r * 0.78, r * 0.34, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, 0);
    ctx.lineTo(-r, -r * 0.35);
    ctx.lineTo(-r, r * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f2c94c";
    ctx.beginPath();
    ctx.ellipse(-r * 0.05, -r * 0.05, r * 0.18, r * 0.07, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#222";
    ctx.beginPath();
    ctx.arc(r * 0.6, -r * 0.08, 2, 0, TAU);
    ctx.fill();
  },
  pod(ctx, d, r) {
    ctx.fillStyle = grad(ctx, 0, 0, r, lighten(d.color, 25), d.color);
    ctx.strokeStyle = d.dark;
    ctx.beginPath();
    ctx.moveTo(-r, r * 0.1);
    for (let i = 0; i < 3; i++) {
      const x0 = -r + (i * 2 * r) / 3;
      ctx.quadraticCurveTo(x0 + r / 3, -r * 0.62, x0 + (2 * r) / 3, -r * 0.1);
    }
    ctx.lineTo(r, 0);
    for (let i = 2; i >= 0; i--) {
      const x0 = -r + (i * 2 * r) / 3;
      ctx.quadraticCurveTo(x0 + r / 3, r * 0.7, x0, r * 0.1);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  },
  chestnut(ctx, d, r) {
    ctx.fillStyle = grad(ctx, 0, 0, r, lighten(d.color, 30), d.color);
    ctx.strokeStyle = d.dark;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.bezierCurveTo(r * 1.05, -r * 0.2, r * 0.9, r * 0.9, 0, r * 0.9);
    ctx.bezierCurveTo(-r * 0.9, r * 0.9, -r * 1.05, -r * 0.2, 0, -r);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#e0c08a";
    ctx.beginPath();
    ctx.ellipse(0, r * 0.75, r * 0.5, r * 0.18, 0, 0, TAU);
    ctx.fill();
  },
  fan(ctx, d, r) {
    ctx.fillStyle = grad(ctx, 0, 0, r, lighten(d.color, 25), d.color);
    ctx.strokeStyle = d.dark;
    ctx.beginPath();
    ctx.moveTo(0, r * 0.9);
    ctx.lineTo(-r, -r * 0.2);
    ctx.quadraticCurveTo(0, -r * 1.25, r, -r * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  },
  maple(ctx, d, r) {
    ctx.fillStyle = grad(ctx, 0, 0, r, lighten(d.color, 30), d.color);
    ctx.strokeStyle = d.dark;
    ctx.beginPath();
    const pts = 10;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * TAU - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * 0.5;
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  },
  shrimp(ctx, d, r) {
    ctx.fillStyle = grad(ctx, 0, 0, r, lighten(d.color, 25), d.color);
    ctx.strokeStyle = d.dark;
    ctx.beginPath();
    ctx.moveTo(r, -r * 0.15);
    ctx.quadraticCurveTo(r * 0.2, -r * 0.7, -r * 0.55, -r * 0.2);
    ctx.lineTo(-r, r * 0.2);
    ctx.lineTo(-r * 0.7, r * 0.35);
    ctx.lineTo(-r * 0.95, r * 0.55);
    ctx.quadraticCurveTo(-r * 0.2, r * 0.5, r * 0.35, r * 0.25);
    ctx.quadraticCurveTo(r * 0.9, r * 0.1, r, -r * 0.15);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 1;
    for (const x of [-0.2, 0.15, 0.5]) {
      ctx.beginPath();
      ctx.moveTo(r * x, -r * 0.5 + Math.abs(x) * 4);
      ctx.lineTo(r * x - 2, r * 0.38);
      ctx.stroke();
    }
  },
  mushroom(ctx, d, r) {
    ctx.fillStyle = "#efe4d0";
    ctx.strokeStyle = "#a8967a";
    ctx.fillRect(-r * 0.2, 0, r * 0.4, r * 0.85);
    ctx.fillStyle = grad(ctx, 0, -r * 0.2, r, lighten(d.color, 25), d.color);
    ctx.strokeStyle = d.dark;
    ctx.beginPath();
    ctx.moveTo(-r, r * 0.1);
    ctx.bezierCurveTo(-r, -r * 1.1, r, -r * 1.1, r, r * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, -r * 0.5);
    ctx.lineTo(0, -r * 0.2);
    ctx.lineTo(r * 0.4, -r * 0.5);
    ctx.stroke();
  },
  blade(ctx, d, r) {
    ctx.fillStyle = grad(ctx, 0, 0, r, lighten(d.color, 25), d.color);
    ctx.strokeStyle = d.dark;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-r, s * r * 0.08);
      ctx.quadraticCurveTo(0, s * r * 0.6, r, s * r * 0.05);
      ctx.quadraticCurveTo(0, s * r * 0.1, -r, s * r * 0.08);
      ctx.fill();
      ctx.stroke();
    }
  },
};

/** 向きの角度（0=横、1=右下がり 45°、2=縦、3=右上がり 135°） */
export function angleOf(a) {
  return (a * Math.PI) / 4;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} seasonId
 * @param {number} t 食材 0..5
 * @param {number} x,y 画面の中心
 * @param {number} a 向き 0..3
 * @param {number} s 倍率（皿の縮尺 × 弾み）
 */
export function drawItem(ctx, seasonId, t, x, y, a, s = 1, { alpha = 1, shadow = true } = {}) {
  const d = getSeason(seasonId).items[t];
  const r = d.r * s;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= alpha;
  if (shadow) {
    ctx.save();
    ctx.fillStyle = "rgba(60,40,20,0.18)";
    ctx.beginPath();
    ctx.ellipse(1.5 * s, r * 0.55 + 2 * s, r * (d.oriented ? 0.95 : 0.8), r * 0.3, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  if (d.oriented) ctx.rotate(angleOf(a));
  ctx.lineWidth = Math.max(1, 1.3 * s);
  ctx.lineJoin = "round";
  SHAPES[d.shape](ctx, d, r);
  ctx.restore();
}

/** 皿（漆の縁と白い面） */
export function drawPlate(ctx, cx, cy, r, { dim = false } = {}) {
  ctx.save();
  ctx.fillStyle = "rgba(60,40,20,0.22)";
  ctx.beginPath();
  ctx.ellipse(cx + 2, cy + 6, r + 4, r + 2, 0, 0, TAU);
  ctx.fill();
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
  g.addColorStop(0, "#fffaf0");
  g.addColorStop(1, "#ece1cc");
  ctx.fillStyle = "#2d2723";
  ctx.beginPath();
  ctx.arc(cx, cy, r + 1, 0, TAU);
  ctx.fill();
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 4, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(160,130,90,0.35)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 12, 0, TAU);
  ctx.stroke();
  if (dim) {
    ctx.fillStyle = "rgba(30,20,10,0.12)";
    ctx.beginPath();
    ctx.arc(cx, cy, r - 4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** かごのチップ。active でなければ暗い。 */
export function drawChip(ctx, seasonId, chip, { active, pressed = false, full = false }) {
  const d = getSeason(seasonId).items[chip.t];
  ctx.save();
  ctx.translate(chip.x, chip.y);
  const w = chip.w;
  const h = chip.h;
  ctx.fillStyle = active && !full ? "#c99a62" : "#8c7457";
  roundRect(ctx, 0, 0, w, h, 10);
  ctx.fill();
  ctx.fillStyle = active && !full ? "#e8c590" : "#a8957a";
  roundRect(ctx, 3, 3, w - 6, h - 8, 8);
  ctx.fill();
  ctx.strokeStyle = "rgba(90,60,30,0.35)";
  ctx.lineWidth = 1;
  roundRect(ctx, 3, 3, w - 6, h - 8, 8);
  ctx.stroke();
  drawItem(ctx, seasonId, chip.t, w / 2, h / 2 - 6, d.oriented ? 0 : 0, Math.min(1.15, (w - 18) / (d.r * 2.2)), { alpha: active && !full ? 1 : 0.55, shadow: false });
  ctx.fillStyle = active && !full ? "#4a3520" : "rgba(60,45,30,0.7)";
  ctx.font = `700 ${w < 80 ? 11 : 13}px "Hiragino Sans","Noto Sans JP",sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(d.name, w / 2, h - 12);
  if (pressed) {
    ctx.fillStyle = "rgba(255,255,255,0.15)";
    roundRect(ctx, 0, 0, w, h, 10);
    ctx.fill();
  }
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** 見本の薄い輪（開くとき）と、食材のしるし */
export function drawMarkBadge(ctx, mark, x, y, s = 1) {
  const sym = { great: "◎", ok: "○", tri: "△", x: "×" }[mark] || "×";
  const col = { great: "#c0392b", ok: "#c27a0a", tri: "#1f6fb0", x: "#5c5c5c" }[mark] || "#5c5c5c";
  ctx.save();
  ctx.fillStyle = "rgba(255,252,240,0.92)";
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, 11 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.font = `700 ${Math.round(16 * s)}px "Hiragino Sans","Noto Sans JP",sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = col;
  ctx.fillText(sym, x, y + 0.5);
  ctx.restore();
}
