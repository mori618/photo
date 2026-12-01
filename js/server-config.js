// クラウドセーブ API の場所（Cloudflare Worker: server/）
// 空にするとログイン機能は表示されず、ゲスト（端末内保存）だけで動く
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
// ローカルでは npm run server:dev で立ち上げた Worker（なければ自動でゲストのみ）
export const API_BASE = LOCAL ? 'http://localhost:8787/api' : 'https://photo-puzzle-api.hatanara913.workers.dev/api';
