/** Web Audio の合成音。落ち着いた和の食卓の音。大きなファンファーレはなし。 */
let ctx = null;
let master = null;
let muted = false;

function ensure() {
  if (muted) return null;
  if (!ctx) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
      return null;
    }
  }
  if (ctx.state === "suspended") ctx.resume?.().catch(() => {});
  return ctx;
}

export function unlock() {
  ensure();
}

export function setMuted(v) {
  muted = !!v;
}

function tone({ f = 440, type = "sine", dur = 0.12, gain = 0.2, attack = 0.004, slide = 0, delay = 0 }) {
  const c = ensure();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noise({ dur = 0.15, gain = 0.1, freq = 1200, delay = 0, q = 0.8 }) {
  const c = ensure();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = c.createBufferSource();
  s.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.value = gain;
  s.connect(f);
  f.connect(g);
  g.connect(master);
  s.start(t0);
}

export const sfx = {
  pick: () => tone({ f: 520, type: "triangle", dur: 0.06, gain: 0.12, slide: -120 }),
  place: () => {
    tone({ f: 190, type: "sine", dur: 0.12, gain: 0.3, slide: -60 });
    noise({ dur: 0.05, gain: 0.08, freq: 900 });
  },
  rotate: () => tone({ f: 1100, type: "square", dur: 0.025, gain: 0.05 }),
  remove: () => tone({ f: 380, type: "triangle", dur: 0.08, gain: 0.1, slide: -140 }),
  full: () => tone({ f: 220, type: "triangle", dur: 0.12, gain: 0.12 }),
  beat: () => tone({ f: 660, type: "sine", dur: 0.07, gain: 0.1 }),
  lid: () => noise({ dur: 0.28, gain: 0.07, freq: 2400, q: 0.5 }),
  mark: (kind) => {
    const f = { great: 988, ok: 784, tri: 622, x: 392 }[kind] || 440;
    tone({ f, type: "sine", dur: 0.16, gain: kind === "x" ? 0.05 : 0.1 });
  },
  start: () => tone({ f: 523, type: "sine", dur: 0.2, gain: 0.1 }),
  win: () => {
    [659, 784, 988].forEach((f, i) => tone({ f, type: "sine", dur: 0.5, gain: 0.1, delay: i * 0.14 }));
  },
  lose: () => {
    [440, 392].forEach((f, i) => tone({ f, type: "sine", dur: 0.45, gain: 0.08, delay: i * 0.18 }));
  },
};
