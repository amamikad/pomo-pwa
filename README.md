# Pomodoro PWA

Vanilla HTML/CSS/JavaScript だけで実装した、Windows の Brave / Chrome 系で動くポモドーロ PWA です。

## 機能

- 25分作業 + 5分休憩の自動ループ（長休憩なし）
- 状態表示（作業中 / 休憩中）
- 周回表示（何周目）
- カウント表示
  - 今日: ローカル日付で毎日リセット
  - 起動: アプリ起動中のみカウント
  - 累積: localStorage に永続保存
- 設定（作業分 / 休憩分）を 1〜99 分で変更・保存
- キーボード操作
  - `Space`: 開始 / 一時停止
  - `R`: リセット
  - `S`: 設定開閉
- PWA 対応
  - manifest + service worker
  - UI/JS/CSS/アイコンをキャッシュしオフラインで最低限動作
- 切替タイミングで通知 + 短い「ピッ」音

## ローカルで確認

静的サイトなので簡易サーバで動かせます。

```bash
python3 -m http.server 8080
```

ブラウザで `http://localhost:8080` を開いて確認してください。

## GitHub Pages で配信

1. このディレクトリを GitHub リポジトリに push
2. GitHub の **Settings > Pages** を開く
3. Source を **Deploy from a branch** にして、`main`（または対象ブランチ）/`/ (root)` を選択
4. 数分後に発行される Pages URL を開く

## Brave / Chrome でインストール

1. Pages URL またはローカル URL を Brave/Chrome で開く
2. アドレスバー右側のインストールアイコン、またはメニューの「インストール」を実行
3. 独立ウィンドウとしてアプリが起動

## 通知許可について

- タイマー開始時に通知権限が未決定ならブラウザの許可ダイアログを表示します
- 許可しない場合は、アプリ内トーストで切替通知を表示します
- 音はユーザー操作後（開始ボタン等）に有効化されます

## 保存データ（localStorage）

- `pomodoroSettingsV1`
- `pomodoroCountsV1`
- `pomodoroTimerStateV1`
