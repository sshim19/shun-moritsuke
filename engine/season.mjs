/** 季節ごとの食材表（§2.2）。t=0..5。 */

export const SEASON_IDS = ["spring", "summer", "autumn", "winter"];

// shape: 描画の種類。oriented: 向きあり（細長い）。r: 見た目の半径(wu、15–22)。g: 色グループ。
const S = (id, name, color, dark, shape, r, g, oriented = false) => ({
  id,
  name,
  color,
  dark,
  shape,
  r,
  g,
  oriented,
});

export const SEASONS = {
  spring: {
    id: "spring",
    label: "春",
    items: [
      S("sakura", "桜", "#f4a9bd", "#d9718f", "flower", 18, "sp-pink"),
      S("nanohana", "菜の花", "#f2cf3b", "#c9a21a", "flower4", 16, "sp-yellow"),
      S("takenoko", "たけのこ", "#c49a62", "#8f6a38", "cone", 20, "sp-brown", true),
      S("fuki", "ふきのとう", "#86b34c", "#587f2c", "bud", 17, "sp-green"),
      S("shirauo", "白魚", "#f3f1ea", "#b9b3a4", "capsule", 22, "sp-white", true),
      S("hamaguri", "はまぐり", "#eadfce", "#b79f80", "shell", 18, "sp-white"),
    ],
  },
  summer: {
    id: "summer",
    label: "夏",
    items: [
      S("ayu", "鮎", "#f0efe6", "#8f9a8a", "fish", 22, "su-white", true),
      S("nasu", "なす", "#6b4a8e", "#3f2a5c", "round", 18, "su-purple"),
      S("edamame", "枝豆", "#8cbc4a", "#5d8a2a", "pod", 20, "su-green", true),
      S("togan", "冬瓜", "#a6c98a", "#6f9a56", "round", 20, "su-green"),
      S("myoga", "みょうが", "#d6525a", "#9e2c36", "bud", 17, "su-red"),
      S("natsumikan", "夏みかん", "#f1a23a", "#c4741a", "round", 19, "su-orange"),
    ],
  },
  autumn: {
    id: "autumn",
    label: "秋",
    items: [
      S("kuri", "栗", "#a8703c", "#6e4420", "chestnut", 17, "au-brown"),
      S("matsutake", "松茸", "#d2b48a", "#8a6a40", "capsule", 22, "au-brown", true),
      S("ginnan", "銀杏", "#efd04a", "#b99a1e", "fan", 16, "au-yellow"),
      S("momiji", "紅葉", "#d8452f", "#9a2a1a", "maple", 19, "au-red"),
      S("kaki", "柿", "#ee8a2e", "#b8590e", "round", 19, "au-orange"),
      S("sudachi", "すだち", "#8bc34a", "#5a8a24", "round", 15, "au-green"),
    ],
  },
  winter: {
    id: "winter",
    label: "冬",
    items: [
      S("kabu", "かぶ", "#f4f1ea", "#b9b09c", "round", 18, "wi-white"),
      S("daikon", "大根", "#f6f4ee", "#b3ad9c", "capsule", 22, "wi-white", true),
      S("yuzu", "ゆず", "#f0cf3f", "#b8981a", "round", 18, "wi-yellow"),
      S("ebi", "海老", "#e8604a", "#a8362a", "shrimp", 21, "wi-red", true),
      S("shiitake", "しいたけ", "#8a6446", "#563a24", "mushroom", 19, "wi-brown"),
      S("mizuna", "水菜", "#6fae52", "#3f7d2e", "blade", 21, "wi-green", true),
    ],
  },
};

/** 季節 ID を月（1–12）から。3–5 春、6–8 夏、9–11 秋、12–2 冬。 */
export function seasonForMonth(month) {
  const m = ((Math.floor(month) - 1) % 12 + 12) % 12 + 1;
  if (m >= 3 && m <= 5) return "spring";
  if (m >= 6 && m <= 8) return "summer";
  if (m >= 9 && m <= 11) return "autumn";
  return "winter";
}

export function getSeason(id) {
  const s = SEASONS[id];
  if (!s) throw new Error("unknown season: " + id);
  return s;
}

export function itemDef(seasonId, t) {
  return getSeason(seasonId).items[t];
}

export function isOriented(seasonId, t) {
  return !!itemDef(seasonId, t)?.oriented;
}

export function sameGroup(seasonId, a, b) {
  if (a === b) return false;
  return itemDef(seasonId, a).g === itemDef(seasonId, b).g;
}
