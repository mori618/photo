// クラウドセーブ API（Cloudflare Pages Functions + D1）
//   GET  /api/config        … GoogleクライアントID
//   POST /api/auth/google   … Googleの IDトークンでログインし、セッショントークンを発行
//   GET  /api/me            … ログイン中のユーザー
//   GET  /api/save          … セーブを取得
//   PUT  /api/save          … セーブを送信（サーバー側で★の多い方を残して合わせる。?mode=replace で上書き）
//   POST /api/logout        … この端末のセッションを消す
import { verifyGoogleIdToken } from '../_lib/google.js';
import { normalizeSave, mergeSaves, emptySave } from '../../js/save-merge.js';

const MAX_BODY = 64 * 1024;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function newToken() {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

async function readBody(request) {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Error('too_large');
  return text ? JSON.parse(text) : {};
}

async function currentUser(request, env) {
  const m = (request.headers.get('authorization') || '').match(/^Bearer ([0-9a-f]{64})$/);
  if (!m) return null;
  const hash = await sha256(m[1]);
  const row = await env.DB.prepare(
    'SELECT u.sub, u.name, u.picture FROM sessions s JOIN users u ON u.sub = s.sub WHERE s.token_hash = ?'
  ).bind(hash).first();
  if (!row) return null;
  await env.DB.prepare('UPDATE sessions SET last_used_at = ? WHERE token_hash = ?').bind(Date.now(), hash).run();
  return { ...row, tokenHash: hash };
}

async function loadSave(env, sub) {
  const row = await env.DB.prepare('SELECT data FROM saves WHERE sub = ?').bind(sub).first();
  if (!row) return emptySave();
  try {
    return normalizeSave(JSON.parse(row.data));
  } catch {
    return emptySave();
  }
}

async function storeSave(env, sub, save) {
  await env.DB.prepare(
    'INSERT INTO saves (sub, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(sub) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at'
  ).bind(sub, JSON.stringify(save), Date.now()).run();
}

export async function onRequest({ request, env, params }) {
  const path = '/' + [].concat(params.path || []).join('/');
  const method = request.method;
  try {
    if (path === '/config' && method === 'GET') {
      return json({ googleClientId: env.GOOGLE_CLIENT_ID || null });
    }

    if (path === '/auth/google' && method === 'POST') {
      if (!env.GOOGLE_CLIENT_ID) return json({ error: 'google_disabled' }, 501);
      const body = await readBody(request);
      const payload = await verifyGoogleIdToken(body.credential, env.GOOGLE_CLIENT_ID).catch(() => null);
      if (!payload) return json({ error: 'invalid_token' }, 401);
      const now = Date.now();
      const name = String(payload.name || payload.email || '').slice(0, 60);
      const picture = /^https:\/\//.test(payload.picture || '') ? payload.picture.slice(0, 500) : null;
      await env.DB.prepare(
        'INSERT INTO users (sub, name, picture, created_at, last_login_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(sub) DO UPDATE SET name = excluded.name, picture = excluded.picture, last_login_at = excluded.last_login_at'
      ).bind(payload.sub, name, picture, now, now).run();
      const token = newToken();
      await env.DB.prepare('INSERT INTO sessions (token_hash, sub, created_at, last_used_at) VALUES (?, ?, ?, ?)')
        .bind(await sha256(token), payload.sub, now, now).run();
      return json({ token, user: { name, picture } });
    }

    const user = await currentUser(request, env);
    if (!user) return json({ error: 'unauthorized' }, 401);

    if (path === '/me' && method === 'GET') {
      return json({ user: { name: user.name, picture: user.picture } });
    }

    if (path === '/save' && method === 'GET') {
      return json({ save: await loadSave(env, user.sub) });
    }

    if (path === '/save' && method === 'PUT') {
      const body = await readBody(request);
      const incoming = normalizeSave(body.save);
      const replace = new URL(request.url).searchParams.get('mode') === 'replace';
      const merged = replace ? incoming : mergeSaves(await loadSave(env, user.sub), incoming);
      await storeSave(env, user.sub, merged);
      return json({ save: merged });
    }

    if (path === '/logout' && method === 'POST') {
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(user.tokenHash).run();
      return json({ ok: true });
    }

    return json({ error: 'not_found' }, 404);
  } catch (e) {
    if (e instanceof SyntaxError || e.message === 'too_large') return json({ error: 'bad_request' }, 400);
    console.error(e);
    return json({ error: 'server_error' }, 500);
  }
}
