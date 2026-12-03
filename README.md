# フォト・パズル・コレクション（仮）

パズルをクリアするたびに報酬画像が1枚もらえて、ギャラリーで閲覧できるステージクリア型パズルゲームです。
仕様は [SPEC.md](SPEC.md) を参照してください。

## 遊び方（ローカル）

ビルドは不要です。`fetch` を使うため、ファイルを直接開くのではなく簡単なサーバーで配信してください。

```bash
python3 -m http.server 8000
```

ブラウザで http://localhost:8000/ を開きます。

## 公開

ゲームは GitHub Pages、クラウドセーブ API は Cloudflare Worker（`server/`）です。手順は [docs/CLOUDFLARE.md](docs/CLOUDFLARE.md)。

## セーブデータ

- 基本はゲスト（端末内の localStorage に保存。ブラウザに「消さないで」と依頼もしています）
- 設定画面の「引き継ぎコード」で、ログインなしでもバックアップ・別端末への移行ができます
- Googleでログインすると、Cloudflare（Worker + D1）にも保存され、別の端末でも同じデータで遊べます（ステージごとに★の多い方を残して合わせます）
- 公開・API の詳細は [docs/CLOUDFLARE.md](docs/CLOUDFLARE.md)

## テスト

全225ステージが生成でき、同じ番号なら同じ問題になり、どれも解けることを確認します。

```bash
node tests/verify-all.js
```

## 構成

| パス | 内容 |
|---|---|
| `index.html` / `css/style.css` | 画面 |
| `js/main.js` | 画面遷移・クリア処理 |
| `js/storage.js` | セーブ（localStorage） |
| `js/rng.js` | シード付き乱数 |
| `js/rewards.js` | 報酬画像（仮画像の生成を含む） |
| `js/gallery.js` | ギャラリーと全画面ビューア |
| `js/chars.js` | 3キャラ（みき・のあ・りお）の色・アイコン |
| `js/cloud.js` / `js/save-merge.js` | Googleログインとクラウドセーブ（端末側）、セーブの合成 |
| `server/` | クラウドセーブ API（Cloudflare Worker）と D1 のテーブル |
| `js/server-config.js` | API の URL |
| `js/decor.js` | 画面の飾りに使う写真 |
| `admin.html` / `js/admin.js` | 写真の管理ページ |
| `js/modes/*.js` | 各モード。`generate(n)` で問題を作り、`mount(el, puzzle, api)` で盤面を表示、`check(puzzle)` でテスト用の検証 |
| `data/rewards.json` | ステージと報酬画像の対応（`image: null` なら仮画像） |
| `tools/build-rewards.js` | `rewards.json` を作り直す（設定済みの画像は残す） |

## 報酬画像の差し替え

ブラウザの管理ページ（https://mori618.github.io/photo/admin.html）で、追加・入れ替え・保存までできます。使い方は [docs/ADMIN.md](docs/ADMIN.md)。

手作業で行う場合：
`assets/rewards/` に幅720pxのJPEG、`assets/thumbs/` に幅240pxのJPEGを置き、`data/rewards.json` の該当ステージの `image` と `thumb` にパスを書きます。`image` が `null` のステージは仮画像になります。
