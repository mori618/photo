// 写真コレクション・パズル クラウドセーブサーバー（Cloudflare Worker）
// ゲーム本体は GitHub Pages。ここは /api/* だけを受け持つ（ggdemon-online と同じ構成）
import { handleApi } from './api.js';

function allowedOrigin(request, env) {
  const origin = request.headers.get('origin');
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  return origin && allowed.includes(origin) ? origin : null;
}

function withCors(res, origin) {
  if (!origin) return res;
  const r = new Response(res.body, res);
  r.headers.set('access-control-allow-origin', origin);
  r.headers.set('vary', 'origin');
  return r;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = allowedOrigin(request, env);

    if (request.method === 'OPTIONS') {
      if (!origin) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: {
          'access-control-allow-origin': origin,
          'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
          'access-control-allow-headers': 'authorization, content-type',
          'access-control-max-age': '86400',
          vary: 'origin',
        },
      });
    }
    // 許可していないサイトからのブラウザ経由の呼び出しは断る
    if (request.headers.get('origin') && !origin) {
      return new Response(JSON.stringify({ error: 'forbidden_origin' }), { status: 403, headers: { 'content-type': 'application/json' } });
    }

    if (url.pathname === '/api/health') return withCors(new Response('ok'), origin);
    if (url.pathname.startsWith('/api/')) {
      return withCors(await handleApi(request, env, url.pathname.slice(4)), origin);
    }
    return new Response('not found', { status: 404 });
  },
};
