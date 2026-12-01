# 公開とクラウドセーブ

ggdemon と同じ構成です。

| 役割 | 置き場所 |
|---|---|
| ゲーム本体 | GitHub Pages（`main` ブランチのルート） |
| クラウドセーブ API | Cloudflare Worker `photo-puzzle-api`（`server/`）<br>https://photo-puzzle-api.hatanara913.workers.dev |
| セーブデータ | Cloudflare D1 `photo-puzzle`（APAC） |
| Googleログイン | ggdemon と同じ OAuth クライアント ID |

ゲームが呼ぶ API の URL は `js/server-config.js` に書いてあります。

## GitHub Pages（初回だけ）

リポジトリの Settings → Pages → 「Deploy from a branch」→ `main` / `/(root)`。
公開 URL は https://mori618.github.io/photo/ になります。

- 非公開リポジトリで GitHub Pages を使うには GitHub の有料プラン（Pro 以上）が必要です
- Google Cloud の OAuth クライアントの「承認済みの JavaScript 生成元」に `https://mori618.github.io` が入っていること
  （ggdemon で登録済みなら追加作業なし）

## Worker の更新

```bash
npm run server:deploy      # server/ を Cloudflare にデプロイ
npm run server:migrate     # server/migrations/ に SQL を足したとき
```

API トークンには「Workers Scripts：Edit」「D1：Edit」が必要です。

## ローカルで試す

```bash
npm run server:dev         # Worker を http://localhost:8787 で起動（ローカルの D1 を使う）
npm run serve              # ゲームを http://localhost:8000 で起動
```

localhost で開くと自動でローカルの Worker を使います。Worker を立ち上げていなければゲスト（端末内保存）だけで動きます。

## API

| メソッド | パス | 内容 |
|---|---|---|
| GET | /api/config | Google クライアントID |
| POST | /api/auth/google | Google の IDトークンを検証してセッショントークンを発行 |
| GET | /api/me | ログイン中のユーザー |
| GET / PUT | /api/save | セーブの取得 / 送信（★の多い方を残して合わせる。`?mode=replace` で上書き） |
| POST | /api/logout | この端末のセッションを削除 |

`ALLOWED_ORIGINS`（server/wrangler.toml）以外のサイトからのブラウザ経由の呼び出しは断ります。
