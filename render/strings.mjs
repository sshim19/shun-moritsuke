/** プレイヤーに見せる文言（DESIGN.md §14）。画面の文字はここだけに置く。tests/copy.test.mjs が禁止語を走査する。 */

export const S = {
  title: "旬の盛り付け",
  lead: "見本をおぼえて、お皿に旬の食材を盛り付けます。見本に近いほうが勝ちです。",
  btnSolo: "ひとりで",
  btnSplit: "ふたりで（同じ端末）",
  btnNet: "あいてとつなぐ",
  titleNote: "4皿分。見本は5秒、盛り付けは8秒。1試合はおよそ70秒です。",
  btnHow: "遊び方",
  btnBack: "もどる",

  howTitle: "遊び方",
  how: [
    "見本は、はじめの5秒だけ大きく出ます。食材の場所と向きをおぼえましょう。",
    "8秒のあいだに、左右のかごから食材をお皿までなぞって、離すと置けます。",
    "置いたものは、なぞると動かせます。かごのほうへ出すと下げられます。",
    "細長い食材は、ちょんと触ると向きが変わります。",
    "左右の親指を交互に使うと、速く置けます。",
    "見本に近い食材・場所・向きほど高い点です。色が近い食材は、少しだけ点になります。余計に置くと点が下がります。",
    "4皿分の合計で勝負します。",
  ],
  howGuide: ["かごからお皿へ", "なぞって動かす", "ちょんと触る"],

  soloTitle: "相手の料理人を選んでください",
  levelNote: { novice: "ゆっくり盛り付けます", mid: "ふつうの速さです", skilled: "速くて正確です" },
  levelLabel: { novice: "見習い", mid: "一人前", skilled: "名人" },
  record: (w, l, d) => `これまで ${w}勝 ${l}敗 ${d}分`,
  nextLevel: (label) => `次は${label}に挑戦しますか？`,
  yes: "はい",
  keep: "このまま",

  introSub: "4皿、先に見本をおぼえます。",
  seasonTitle: { spring: "春の膳", summer: "夏の膳", autumn: "秋の膳", winter: "冬の膳" },
  versus: (label) => `相手は${label}の料理人`,
  versusSplit: "左と右、同時に盛り付けます",
  versusNet: "相手とつないだ試合です",
  hudRound: (k) => `${k}皿目 / 4`,
  hudTime: (s) => `残り ${s}秒`,
  think: "見本をおぼえましょう",
  place: "盛り付けましょう",
  full: "お皿がいっぱいです",
  waiting: "相手の皿を待っています…",
  waitingSlow: "通信が遅れています",
  reconnecting: "つなぎ直しています",
  reveal: "見本と見くらべます",
  pointsOf: (n) => `${n}点`,
  breakMarks: (g, o, t) => `◎${g}  ○${o}  △${t}`,
  breakExtra: (n) => `余計 −${n}`,
  totalOf: (n) => `合計 ${n}点`,
  grade: { exact: "見事な盛り付け", good: "よい盛り付け", close: "おしい", loose: "ばらばら", empty: "うまくいきませんでした" },
  markLabel: { great: "◎", ok: "○", tri: "△", x: "×" },
  hintFirst: "かごの食材から、お皿までなぞってください。",
  hintMove: "なぞると動かせます。ちょんと触ると向きが変わります。",
  hintRotate: "ちょんと触ると向きが変わる",
  hintHands: "左右の親指を交互に使うと速く置けます。",
  me: "あなた",
  opponent: "相手",
  left: "左",
  right: "右",
  cook: "料理人",

  win: "あなたの勝ち",
  lose: "あなたの負け",
  draw: "引き分け",
  winLeft: "左の勝ち",
  winRight: "右の勝ち",
  resultTotal: (a, b) => `4皿の合計 ${a}対${b}`,
  bestRound: (k, n) => `いちばんよかった皿: ${k}皿目 ${n}点`,
  tieNote: "同点でした。4皿目の点も同じです。",
  again: "もう一度",
  quit: "やめる",
  share: "共有",
  shareX: "Xで共有",
  shareLine: "LINEで共有",
  shareText: (date, season, a, b, verdict) => `旬の盛り付け\n${date}\n${season} ${a}対${b} ${verdict}`,
  shareWin: "勝ち",
  shareLose: "負け",
  shareDraw: "引き分け",

  abortLost: "相手との接続が切れました。",
  abortLeft: "相手がやめました。",
  abortTimeout: "相手の反応がありません。",
  abortDesync: "結果が合いませんでした。",
  abortInvalid: "相手の盛り付けが正しく届きませんでした。",
  abortVersion: "バージョンが合いません。ページを読み込み直してください。",
  abortRoomFull: "その合言葉の部屋は見つからないか、もう2人そろっています。",
  abortUnavailable: "この回線では通信が使えません。同じ端末か、ひとりで遊べます。",
  abortPointsNote: "ここまでの点です。",
  abortSoloNote: "ひとりで続けると、残りは料理人と盛り付けます。つながって遊んだ記録には残りません。",
  abortSolo: "ひとりで続ける",
  abortAgain: "もう一度つなぐ",
  noNet: "この回線では通信が使えません。同じ端末か、ひとりで遊べます。",
  noNetSplit: "ふたりで（同じ端末）",
  noNetSolo: "ひとりで",

  portraitTitle: "横向きにしてね",
  portraitBody: "このゲームは横向きで遊びます。",

  mute: "消音",
  unmute: "音を出す",
  canvasLabel: "旬の盛り付けの画面です。お皿に食材を置いて遊びます。",
  pageTitle: "旬の盛り付け",
};

/** 試合結果の勝敗の文（モードごと）。 */
export function verdictText(mode, outcome) {
  if (mode === "split") return outcome > 0 ? S.winLeft : outcome < 0 ? S.winRight : S.draw;
  return outcome > 0 ? S.win : outcome < 0 ? S.lose : S.draw;
}

/** 内部の等級 ID → 画面の一言 */
export function gradeText(g) {
  return S.grade[g] || S.grade.empty;
}

/** 走査用: 文言の文字列をすべて集める。 */
export function allStrings(obj = S, out = []) {
  for (const v of Object.values(obj)) {
    if (typeof v === "string") out.push(v);
    else if (Array.isArray(v)) v.forEach((x) => (typeof x === "string" ? out.push(x) : allStrings(x, out)));
    else if (typeof v === "function") {
      try {
        out.push(String(v(1, 2, 3, 4, 5)));
      } catch {
        /* ignore */
      }
    } else if (v && typeof v === "object") allStrings(v, out);
  }
  return out;
}
