/** 置いたときの小さなはね。prefers-reduced-motion のときは出さない。 */
export function prefersReducedMotion() {
  try {
    return !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function createFx() {
  return { puffs: [], pops: [] };
}

/** 画面座標 (x,y) に輪を出す。 */
export function spawnPuff(fx, x, y, color = "#fff8e8") {
  if (prefersReducedMotion()) return;
  fx.puffs.push({ x, y, t: 0, color });
}

export function spawnPop(fx, id) {
  if (prefersReducedMotion()) return;
  fx.pops.push({ id, t: 0 });
}

export function popScale(fx, id) {
  const p = fx.pops.find((q) => q.id === id);
  if (!p) return 1;
  const u = Math.min(1, p.t / 0.18);
  return 1 + 0.18 * Math.sin(u * Math.PI);
}

export function stepFx(fx, dt) {
  fx.puffs.forEach((p) => (p.t += dt));
  fx.pops.forEach((p) => (p.t += dt));
  fx.puffs = fx.puffs.filter((p) => p.t < 0.4);
  fx.pops = fx.pops.filter((p) => p.t < 0.2);
}

export function drawFx(ctx, fx) {
  for (const p of fx.puffs) {
    const u = p.t / 0.4;
    ctx.save();
    ctx.globalAlpha = 0.5 * (1 - u);
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3 * (1 - u) + 0.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 10 + 24 * u, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}
