/** 強さ 3 段階（§11 の表）。料理人（AI）と、tests のボットが同じ表を使う。
 *  ここは「人の腕前」の仕様で、得点式の調整では動かさない。 */

export const LEVELS = {
  novice: {
    id: "novice",
    label: "見習い",
    note: "ゆっくり盛り付けます",
    sigMem: 18, // 見本の読み取り誤差（フル、K=3）
    sigLand: 11, // 着地誤差（フル）
    vmax: 520, // 最高速度 wu/s
    react: 0.45,
    glance: 0.6,
    release: 0.15,
    overlap: 1.0, // 両手の重なり（時間の係数）
    wrongType: 0.06,
    wrongAngle: 0.35,
  },
  mid: {
    id: "mid",
    label: "一人前",
    note: "ふつうの速さです",
    sigMem: 13,
    sigLand: 8,
    vmax: 700,
    react: 0.35,
    glance: 0.4,
    release: 0.1,
    overlap: 0.9,
    wrongType: 0.02,
    wrongAngle: 0.15,
  },
  skilled: {
    id: "skilled",
    label: "名人",
    note: "速くて正確です",
    sigMem: 10,
    sigLand: 6,
    vmax: 900,
    react: 0.3,
    glance: 0.25,
    release: 0.08,
    overlap: 0.85,
    wrongType: 0.005,
    wrongAngle: 0.05,
  },
};

/** 分割の画面（札が 1/3 倍で小さい、皿が 0.9 倍）。 */
export const SPLIT_MEM_MUL = 1.5;
export const SPLIT_LAND_MUL = 1.11;

export function levelOf(id) {
  const l = LEVELS[id];
  if (!l) throw new Error("unknown level: " + id);
  return l;
}

/** 最小躍度の軌跡の所要時間。ピーク速度が vmax を超えないようにする（ピーク = 1.875 d / T）。 */
export function minJerkDuration(dist, vmax) {
  return Math.max(0.1, (1.875 * dist) / vmax);
}

/** 最小躍度の補間 0..1 */
export function minJerk(u) {
  const x = u < 0 ? 0 : u > 1 ? 1 : u;
  return x * x * x * (10 - 15 * x + 6 * x * x);
}
