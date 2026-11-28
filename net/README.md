# net/ と lobby/ — 通信対戦まわり（Track B）

DESIGN.md §6・§13・§14 の実装メモ。ビルド不要の ES modules。

## ファイル
| ファイル | 役割 |
|---|---|
| net/protocol.mjs | メッセージ形式・検査（`parse`/`encode`/`commitHash`）。4096 バイト以内の JSON 文字列 |
| net/session.mjs | `createSession(...)`。commit→reveal→done、再接続 25 秒、各タイムアウト、バージョン確認、3 人目の拒否 |
| net/transport-trystero.mjs | 本番の通信路。Trystero 0.27.0 + 公開 Nostr リレー（握手だけ）。データは WebRTC |
| net/transport-mock.mjs | テスト用の通信路（遅延・ゆらぎ・切断・重複・入れ替わり・3 人目） |
| net/virtual-clock.mjs | 仮想時計 |
| net/codes.mjs | 合言葉（ひらがな 24 字 ×4）、部屋 URL、入力パッド |
| net/sha256.mjs | 同期 SHA-256（`crypto.subtle` は非同期で、https 以外では使えないため自前） |
| net/qr.mjs | QR 生成（外部ライブラリなし。バイトモード・誤り訂正 M・バージョン 1〜10） |
| lobby/controller.mjs | DOM を持たないロビーの状態機械 |
| lobby/lobby.mjs | `openLobby(opts)`。DOM は createElement + textContent のみ（innerHTML なし） |
| lobby/copy.mjs | 画面の文言（§14） |
| ui/lobby.css | ロビーの見た目 |

## Trystero は CDN 固定読み込み（同梱しない）
`https://cdn.jsdelivr.net/npm/trystero@0.27.0/+esm` を、「あいてとつなぐ」を押したときにだけ動的 import する。
- 理由: 同梱すると依存の塊（Nostr 署名まわり）が数百 KB 増え、ひとりで遊ぶ人にも読み込みが発生する。固定版なので中身は変わらない。
- 読み込みに失敗しても、通信対戦だけが使えなくなる（`failureFor('unavailable')` の文言が出る）。ほかの遊び方には影響しない。
- 完全オフラインで使いたい場合は、上の URL の中身を `net/vendor/trystero.mjs` に保存し、`createTrysteroTransport({ url })` に渡せばよい。

## 結線（A 側が呼ぶもの）
```js
import { openLobby } from "./lobby/lobby.mjs";
openLobby({ root, engine, ver: BUILD_ID, seasonNow, initialRoom /* URL の ?r= */,
  onMatchReady({ role, session, suggested }) {…}, onFallback() {…}, onCancel() {…} });
```
- `onMatchReady` の時点でロビーは自分のリスナーを外す。以後 `session` は A が持つ。
- **host は 10 秒以内に `session.startMatch(suggested)` を呼ぶ**（guest が待ちきれず timeout になる）。
- 各皿の確定で `session.commit` → 全員の commit 後に自動で reveal。皿が終わるたび `roundDone(r)`、最後に `reportDigest(digest)`。
  digest は両側で同じ文字列にすること（例: 「host の点, guest の点」）。
- **`matchEnd` を待ってから結果画面へ**（4 皿の done と digest 一致が条件）。
- abort の理由: `timeout | left | desync | invalid | version | room-full | unavailable`（`unavailable` は §13 への追加）。
- season は 0〜3 の整数、または `[0-9A-Za-z_-]{1,16}` の短い文字列。
- 相手が切れている間は、待ちタイマーは止まる。25 秒戻らなければ中断。

## 挙動の判断（DESIGN との差）
- **N5**: §10.7 は「ゴミ → invalid で中断」、§6.7(8) は「壊れたものは黙って捨てる」。
  形が壊れたもの（JSON 不正・大きすぎ・未知の種類・型違い）は黙って捨てて状態も時刻も変えない。
  中身の違反（ハッシュ不一致・範囲外の置き方・commit/reveal/done の食い違い）は `invalid` で中断。
- **QR は version 4（33×33）**。部屋 URL が 48 バイトで version 2〜3 には入らない。
- ロビーの文言は §14 に加え「もどる」「つないでいます…」と共有ボタンの文を足した。

## テスト
```
node --test tests/net                 # 90 件。Node 24 では tests/net/index.js が入口になる
node --test "tests/net/*.test.mjs"    # 同じものを直接指定
```
QR は python `qrcode` と同じマスクで行列を比べ、OpenCV で読み取った fixtures（tests/net/fixtures）で確認している。

### N11（本物のリレーでの 2 者接続）
```
PW_DIR=<playwright-core のあるディレクトリ> node tests/net/n11-real-relay.mjs 5
```
Chromium を 2 ページ開き、本物の公開リレーで合言葉の部屋に入って 1 試合通す。各ページの Trystero エラーも出力する。
`--mdns` を付けると mDNS 候補を使う。ロビーの見た目確認用ページは tests/net/n11/lobby-demo.html（`?s=menu|host|join|connected|failed-timeout…`、出荷しない）。

**この箱では未確認**: 箱の Chrome は管理ポリシー `WebRtcIPHandlingUrl=disable_non_proxied_udp` で ICE 候補を 1 つも集めない。
リレー経由の相手発見と SDP の交換までは進むが、WebRTC が張れない。制限は迂回していない。
制限のない PC で上のコマンドを回すか、実機 2 台で確認すること。
