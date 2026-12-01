# フォト・パズル・コレクション（仮）

パズルをクリアするたびに報酬画像が1枚もらえて、ギャラリーで閲覧できるステージクリア型パズルゲームです。
仕様は [SPEC.md](SPEC.md) を参照してください。

## 遊び方（ローカル）

ビルドは不要です。`fetch` を使うため、ファイルを直接開くのではなく簡単なサーバーで配信してください。

```bash
python3 -m http.server 8000
```

ブラウザで http://localhost:8000/ を開きます。

## GitHub Pages で公開

リポジトリの Settings → Pages で「Deploy from a branch」→ `main` / `/(root)` を選ぶだけで公開できます。

## テスト

全200ステージが生成でき、同じ番号なら同じ問題になり、どれも解けることを確認します。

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
| `js/chars.js` | 3キャラの色・アイコン |
| `js/modes/*.js` | 各モード。`generate(n)` で問題を作り、`mount(el, puzzle, api)` で盤面を表示、`check(puzzle)` でテスト用の検証 |
| `data/rewards.json` | ステージと報酬画像の対応（`image: null` なら仮画像） |
| `tools/build-rewards.js` | `rewards.json` を作り直す（設定済みの画像は残す） |

## 報酬画像の差し替え

`assets/rewards/` に画像を置き、`data/rewards.json` の該当ステージの `image` にパスを書きます。
