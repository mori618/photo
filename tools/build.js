// 公開するファイルだけを dist/ にコピーする（Cloudflare Pages 用）
import fs from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const out = root + 'dist';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
for (const p of ['index.html', 'css', 'js', 'data', 'assets']) {
  fs.cpSync(root + p, `${out}/${p}`, { recursive: true });
}
// 静的ファイルのキャッシュ設定。画像は長め、HTML/JS/JSON は毎回確認
fs.writeFileSync(`${out}/_headers`, `/assets/*
  Cache-Control: public, max-age=604800
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
`);
console.log('dist/ を作りました');
