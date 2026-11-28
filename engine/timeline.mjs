/** 時刻表（通信の待ちなし）。T1: 70.0 秒。 */
import { ROUNDS, T_INTRO, T_THINK, T_PLACE, T_REVEAL, T_REVEAL_LAST } from "./constants.mjs";

export function revealDuration(k) {
  return k === ROUNDS - 1 ? T_REVEAL_LAST : T_REVEAL;
}

export function roundStart(k) {
  let t = T_INTRO;
  for (let i = 0; i < k; i++) t += T_THINK + T_PLACE + revealDuration(i);
  return t;
}

export function totalDuration() {
  return roundStart(ROUNDS - 1) + T_THINK + T_PLACE + revealDuration(ROUNDS - 1);
}

/** 時刻 t（秒）の局面。 */
export function phaseAt(t) {
  if (t < T_INTRO) return { phase: "intro", k: -1, t };
  for (let k = 0; k < ROUNDS; k++) {
    const s = roundStart(k);
    if (t < s + T_THINK) return { phase: "think", k, t: t - s };
    if (t < s + T_THINK + T_PLACE) return { phase: "place", k, t: t - s - T_THINK };
    if (t < s + T_THINK + T_PLACE + revealDuration(k)) return { phase: "reveal", k, t: t - s - T_THINK - T_PLACE };
  }
  return { phase: "result", k: ROUNDS - 1, t: t - totalDuration() };
}
