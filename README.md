# 旬の盛り付け

静的な HTML5 canvas のゲーム。ビルドなし、ES modules。

## 遊ぶ
    python3 -m http.server 18431   # このフォルダで
    # http://localhost:18431/  （844×390 の横向きが基準）

## 試す
    node --test                       # 全部（結合の契約テストを含む）
    GATE_N=2000 node --test tests/gates.test.mjs   # 既定は 2000 試合

## 構成
- `engine/` 決定的な中身。`rng`, `season`, `mihon`（見本）, `score`（得点式）, `placements`, `layout`,
  `plate`（入力処理）, `timeline`（70.0 秒）, `match`（状態機械）, `planner`+`levels`+`ai`（料理人とボット）, `net-bind`（通信の配線）。
- `render/` 描画と文言。`strings.mjs` に画面の文言が全部ある（§14）。
- `play.mjs` 入力・ループ・画面の切り替え。ロビーは `import("./lobby/lobby.mjs")` で読む（失敗してもほかの遊び方は動く）。
- `lobby/` つなぐ画面。`net/` 通信（Trystero は固定版 CDN）。
- `tests/` 検証。ボット（`bots.mjs`）は本物の入力処理（`plateTick`）に指を流す。結合は `tests/contract.test.mjs`。
- 出荷するファイルは `SHIP.txt`（tests/ と design-check/ は含まない）。

## 調整してよい所
得点式の係数は `engine/constants.mjs` の `SCORE_PARAMS`（R1, w, extra）だけ。いまは R1=57, w=0.2, extra=1.0。
ボットは変えない。シミュレーション側（`engine/planner.mjs`）の時間モデルを変えたときは、ゲートを測り直す。

## 点（§2.4）
d=距離、u=clamp((R1-d)/(R1-R0))、位置=(1-w)u+w·smoothstep(u)。食材が同じ=1、同じ色グループ=0.4。
向きありは 0.8+0.2A。割り当ては総当たり。一皿=clamp(round(20·合計/K − min(4, 余り·extra)), 0, 20)。
+ − × ÷ sqrt round だけを使うので、どの端末でも同じ点になる。

## 通信との境目
`engine/net-bind.mjs` の `bindSession({session, role, onMatch, onInfo})` が、セッションの
`start/go/result/abort/matchEnd` と試合を結ぶ。DOM には触れない。指紋の元は
`${r}:${ホストの点},${ゲストの点}` で、配線側が SHA-256 してから `reportDigest` に渡す
（プロトコルがコンマを許さないため）。結果画面は `matchEnd` のあとだけ出す。
host はつながったあと 10 秒以内に `session.startMatch(suggested)` を呼ぶ。版は `BUILD_ID`。
通信の詳細は `net/README.md`。
