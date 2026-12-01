# Cloudflare での公開とクラウドセーブ

ゲーム本体は Cloudflare Pages、クラウドセーブの API は Pages Functions（`functions/api/`）、
データは D1（`photo-puzzle`）に置きます。ggdemon と同じアカウント・同じ Google クライアントIDを使います。

## 構成（作成済み）

- D1 データベース `photo-puzzle`（ID は wrangler.toml、テーブルは migrations/ で作成済み）
- Cloudflare Pages は GitHub の `mori618/photo` と連携し、`main` に push すると自動で公開される
  - ビルドコマンド: `node tools/build.js`
  - 出力ディレクトリ: `dist`
  - D1 の割り当てと GOOGLE_CLIENT_ID は wrangler.toml から読み込まれる
- 公開 URL を Google Cloud の OAuth クライアント（ggdemon と同じもの）の
  「承認済みの JavaScript 生成元」に追加する
- 閲覧者を絞る場合は Cloudflare Zero Trust → Access → アプリケーションで、この Pages の URL を
  「許可したメールアドレスのみ」に設定する（50人まで無料）

## テーブルを変えるとき

migrations/ に SQL を追加して `npm run db:migrate`。

## ローカルで API ごと動かす

```bash
npx wrangler d1 migrations apply photo-puzzle --local
npm run dev        # http://localhost:8788
```

`python3 -m http.server` で開いた場合は API が無いので、自動的にゲスト（端末内保存）だけで動きます。

## API

| メソッド | パス | 内容 |
|---|---|---|
| GET | /api/config | Google クライアントID |
| POST | /api/auth/google | Google の IDトークンを検証してセッショントークンを発行 |
| GET | /api/me | ログイン中のユーザー |
| GET / PUT | /api/save | セーブの取得 / 送信（★の多い方を残して合わせる。`?mode=replace` で上書き） |
| POST | /api/logout | この端末のセッションを削除 |
