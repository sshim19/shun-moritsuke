/** 旬の盛り付け: 定数。座標は論理 wu（844×390、Y は下向き）。皿の座標は中心が原点。 */

export const VIEW_W = 844;
export const VIEW_H = 390;

export const SEED_PREFIX = "shun-moritsuke:";

/** 通信の版。ホストとゲストが同じであること。 */
export const BUILD_ID = "1";

/** 1試合 = 4皿。食材の数 K。 */
export const ROUNDS = 4;
export const KS = [3, 4, 5, 7];

/** 時刻表（秒）。T1: 2 + 4×13 + 3×3.5 + 5.5 = 70.0 */
export const T_INTRO = 2.0;
export const T_THINK = 5.0;
export const T_PLACE = 8.0;
export const T_REVEAL = 3.5;
export const T_REVEAL_LAST = 5.5;
export const T_SHRINK = 0.35;

/** 皿 */
export const PLATE_R = 120; // 置ける範囲（食材の中心）
export const PLATE_CLAMP_R = 112; // これを超えた分は寄せる
export const MAX_ITEMS = 10;
export const MIHON_R = 100; // 見本の点は中心から 100wu 以内
export const MIHON_MIN_DIST = 44;
export const GRAB_DY = 30; // 取った食材の中心はポインタの 30wu 上

/** 入力 */
export const TAP_MOVE = 10; // ちょん: 移動 10wu 未満
export const TAP_MS = 300; // ちょん: 300ms 未満
export const MAX_POINTERS = 2; // 1人につき 2本

/** 得点式の係数（§2.4）。調整してよいのはここだけ（R1 56–72、w 0–0.5、extra 0.75–1.25）。 */
export const SCORE_PARAMS = Object.freeze({
  R0: 8,
  R1: 57,
  w: 0.2,
  extra: 1.0,
  extraCap: 4,
  groupType: 0.4,
});

export const MARK_GREAT = 0.85;
export const MARK_OK = 0.55;

/** 等級 */
export const GRADES = [
  { id: "exact", min: 18 },
  { id: "good", min: 14 },
  { id: "close", min: 9 },
  { id: "loose", min: 4 },
  { id: "empty", min: 0 },
];

/** 合言葉・通信と共通の保存キー */
export const STORAGE_MUTED = "shun-moritsuke:muted";
export const STORAGE_AI_LEVEL = "shun-moritsuke:aiLevel";
export const STORAGE_SOLO_PREFIX = "shun-moritsuke:solo:";

export const LEVEL_IDS = ["novice", "mid", "skilled"];

export function seedString(matchSeed) {
  return SEED_PREFIX + (matchSeed >>> 0).toString(16).padStart(8, "0");
}
