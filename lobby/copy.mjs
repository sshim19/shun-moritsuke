// つなぐ画面の文言（DESIGN §14）。プレイヤーに見せる文字はここに集める。
// 画面に出さない語（内部用語）と、使ってはいけない語は tests/net/lobby-copy.test.mjs が走査して確かめる。

export const COPY = Object.freeze({
  title: "あいてとつなぐ",
  makeRoom: "部屋をつくる",
  joinRoom: "部屋に入る",
  back: "もどる",

  hostHeading: "合言葉を伝えてください",
  codeLabel: "合言葉",
  qrLabel: "QRで入る",
  share: "URLを送る",
  copy: "URLをコピー",
  copied: "コピーしました",
  waiting: "相手を待っています…",

  joinHeading: "相手の合言葉を入れてください",
  enter: "入る",
  clear: "けす",
  undo: "もどす",
  connecting: "つないでいます…",

  connected: "つながりました。まもなくはじまります。",

  notConnected: "うまくつながりませんでした。回線によっては、離れた相手とはつながりにくいことがあります。同じWi-Fiにつなぐか、同じ端末で遊んでみてください。",
  roomMissing: "その合言葉の部屋は見つからないか、もう2人そろっています。",
  versionMismatch: "バージョンが合いません。ページを読み込み直してください。",
  unavailable: "この回線では通信が使えません。同じ端末か、ひとりで遊べます。",
  retry: "もう一度",
  local: "ふたりで（同じ端末）",
  solo: "ひとりで",

  // 共有（navigator.share に渡す文）
  shareTitle: "旬の盛り付け",
  shareText: "いっしょに旬の盛り付けをしましょう。",

  // 読み上げ
  ariaCode: "合言葉",
  ariaQr: "部屋に入るためのQRコード",
  ariaSlot: "文字",
});

/** 中断・失敗の理由 → 見せる文言とボタン。 */
export function failureFor(reason, { role, peerSeen }) {
  switch (reason) {
    case "room-full":
      return { message: COPY.roomMissing, actions: ["retry", "local", "solo"] };
    case "version":
      return { message: COPY.versionMismatch, actions: ["local", "solo"] };
    case "unavailable":
      return { message: COPY.unavailable, actions: ["local", "solo"] };
    case "timeout":
      // 合言葉を入れた側で、一度も相手が見えなかったときは、合言葉違いの可能性が高い
      if (role === "guest" && !peerSeen) return { message: COPY.roomMissing, actions: ["retry", "local", "solo"] };
      return { message: COPY.notConnected, actions: ["retry", "local", "solo"] };
    default:
      return { message: COPY.notConnected, actions: ["retry", "local", "solo"] };
  }
}

export const ACTION_LABEL = Object.freeze({ retry: COPY.retry, local: COPY.local, solo: COPY.solo });
