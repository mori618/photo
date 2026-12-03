# 写真の管理ページ

https://mori618.github.io/photo/admin.html

ブラウザだけで報酬写真を入れ替えられるページです。保存すると GitHub のリポジトリに直接書き込まれ、
1〜2分で GitHub Pages のゲームに反映されます。ゲームからはリンクしていません（URL を知っている人だけ開けます）。

## 最初に1回だけ：GitHub トークンを作る

1. GitHub 右上のアイコン → Settings → 左下の Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token
2. 次のように設定して作成
   - Token name：`photo admin` など自由
   - Expiration：好きな期限（切れたら作り直して入れ直す）
   - Repository access：**Only select repositories** → `mori618/photo`
   - Permissions → Repository permissions → **Contents：Read and write**（ほかは不要）
3. 表示された `github_pat_...` を管理ページの「GitHub トークン」に貼って「保存」

トークンはそのブラウザの中にだけ保存されます。共用の端末では使い終わったら「削除」を押してください。

## 使い方

| やりたいこと | 操作 |
|---|---|
| 2つの面の写真を入れ替える | 面をタップ → もう一方の面をタップ |
| 新しい写真を入れる | 「＋ 写真を追加」で選ぶ（複数可）→ 面をタップ → 下の写真をタップ |
| 面の写真を外す | 面をタップ →「外す（仮画像にする）」。外した写真は下の「割り当てていない写真」に移る |
| いらない写真を消す | 「割り当てていない写真」の × |
| 反映する | 画面下の「保存して公開」 |

- PC ではドラッグ＆ドロップもできます（ファイルを面に直接ドロップすると、追加と割り当てが一度にできます）
- 写真は自動で幅720px（一覧用は240px）の JPEG に縮小されます
- 保存するまではゲームに影響しません。「取り消し」で保存前の状態に戻せます
- 保存は 1 回の変更（コミット）にまとまります。おかしくなったら GitHub の履歴から戻せます
