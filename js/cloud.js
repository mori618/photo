// Googleログインとクラウドセーブ（Cloudflare Worker + D1。API は server/）
// ログインしていない間は何もしない＝ゲストは端末内保存だけで遊べる。
import * as save from './storage.js';
import { API_BASE } from './server-config.js';

const API = API_BASE;
const TOKEN_KEY = 'photoPuzzle.cloud.v1';
const GSI_SRC = 'https://accounts.google.com/gsi/client';

export let cloudEnabled = false;
let clientId = null;
let session = null; // { token, user: { name, picture } }
let status = 'guest'; // guest | syncing | synced | error
const listeners = new Set();
let pushTimer = null;
let gsiReady = null;

export function onCloudChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const emit = () => listeners.forEach((fn) => fn({ user: getUser(), status }));
const setStatus = (s) => {
  status = s;
  emit();
};

export const getUser = () => session?.user || null;
export const getStatus = () => status;

function readSession() {
  try {
    const s = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null');
    return s && typeof s.token === 'string' ? s : null;
  } catch {
    return null;
  }
}
function writeSession(s) {
  try {
    if (s) localStorage.setItem(TOKEN_KEY, JSON.stringify(s));
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // 保存できない環境では、このページを開いている間だけログイン状態を持つ
  }
}

async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (session) headers.authorization = `Bearer ${session.token}`;
  const res = await fetch(`${API}/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401 && session) {
    // セッション切れ。ゲストに戻す（端末のデータはそのまま）
    session = null;
    writeSession(null);
    setStatus('guest');
  }
  if (!res.ok) throw new Error(`api ${path} ${res.status}`);
  return res.json();
}

export async function initCloud() {
  if (!API) {
    emit();
    return;
  }
  try {
    const cfg = await api('config');
    clientId = cfg.googleClientId;
    cloudEnabled = !!clientId;
  } catch {
    cloudEnabled = false; // API がない環境（ローカルの静的サーバーなど）ではゲストのみ
  }
  if (!cloudEnabled) {
    emit();
    return;
  }
  save.subscribe((reason) => {
    if (!session || reason === 'cloud') return;
    if (reason === 'reset') return; // 消去は overwriteCloud が担当
    schedulePush(reason === 'clear' ? 300 : 1500);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && pushTimer) {
      clearTimeout(pushTimer);
      pushTimer = null;
      push();
    }
  });
  session = readSession();
  emit();
  if (session) await sync();
}

// クラウドのデータと端末のデータを合わせる（サーバー側でも★の多い方を残す）
async function sync() {
  setStatus('syncing');
  try {
    const { save: merged } = await api('save', { method: 'PUT', body: { save: save.snapshot() } });
    save.mergeIn(merged, 'cloud');
    setStatus('synced');
  } catch (e) {
    console.warn('クラウドと同期できませんでした', e);
    if (session) setStatus('error');
  }
}

function schedulePush(delay) {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    push();
  }, delay);
}

async function push() {
  if (!session) return;
  setStatus('syncing');
  try {
    await api('save', { method: 'PUT', body: { save: save.snapshot() } });
    setStatus('synced');
  } catch (e) {
    console.warn('クラウドに保存できませんでした', e);
    if (session) setStatus('error');
  }
}

function loadGsi() {
  if (!gsiReady) {
    gsiReady = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = GSI_SRC;
      s.async = true;
      s.onload = () => resolve(window.google.accounts.id);
      s.onerror = () => {
        gsiReady = null;
        reject(new Error('gsi_load_failed'));
      };
      document.head.append(s);
    });
  }
  return gsiReady;
}

// 設定画面に「Googleでログイン」ボタンを描く
export async function renderSignInButton(container, onError) {
  if (!cloudEnabled) return;
  try {
    const gsi = await loadGsi();
    gsi.initialize({
      client_id: clientId,
      callback: async ({ credential }) => {
        try {
          setStatus('syncing');
          const res = await api('auth/google', { method: 'POST', body: { credential } });
          session = { token: res.token, user: res.user };
          writeSession(session);
          await sync();
        } catch (e) {
          console.warn(e);
          session = null;
          setStatus('guest');
          onError?.();
        }
      },
    });
    container.innerHTML = '';
    gsi.renderButton(container, { theme: 'filled_blue', size: 'large', shape: 'pill', text: 'signin_with', locale: 'ja', width: Math.min(320, container.clientWidth || 320) });
  } catch (e) {
    console.warn(e);
    onError?.();
  }
}

export async function signOut() {
  if (!session) return;
  clearTimeout(pushTimer);
  if (pushTimer) await push();
  pushTimer = null;
  try {
    await api('logout', { method: 'POST' });
  } catch {
    // サーバーに届かなくても端末側はログアウトする
  }
  session = null;
  writeSession(null);
  try {
    window.google?.accounts.id.disableAutoSelect();
  } catch {}
  setStatus('guest');
}

// セーブ消去のときはクラウド側も空で上書きする（合わせると元に戻ってしまうため）
export async function overwriteCloud() {
  if (!session) return;
  try {
    await api('save?mode=replace', { method: 'PUT', body: { save: save.snapshot() } });
  } catch (e) {
    console.warn(e);
  }
}
