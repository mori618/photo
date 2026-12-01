// セーブ。基本は端末内（localStorage）に保存し、Googleログイン中はクラウドにも同期する（cloud.js）。

const KEY = 'photoPuzzle.save.v1';

function defaults() {
  return { cleared: {}, settings: { sound: true }, updatedAt: 0 };
}

let state = load();
const listeners = new Set();

function normalize(data) {
  const d = defaults();
  if (!data || typeof data !== 'object') return d;
  const cleared = {};
  if (data.cleared && typeof data.cleared === 'object') {
    for (const [k, v] of Object.entries(data.cleared)) {
      const n = Math.max(0, Math.min(3, Math.floor(Number(v) || 0)));
      if (n > 0 && /^[a-z]+-\d{3}$/.test(k)) cleared[k] = n;
    }
  }
  return {
    cleared,
    settings: { ...d.settings, ...(data.settings || {}) },
    updatedAt: Number(data.updatedAt) || 0,
  };
}

function load() {
  try {
    return normalize(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return defaults();
  }
}

function save(reason = 'change') {
  state.updatedAt = Date.now();
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // 保存できない環境（プライベートモード等）では何もしない
  }
  for (const fn of listeners) fn(reason, state);
}

// 変更を受け取る（クラウド同期用）
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function snapshot() {
  return JSON.parse(JSON.stringify(state));
}

// 別のセーブ（クラウドや引き継ぎコード）と合わせる。各ステージは★の多い方を残す
export function mergeIn(other, reason = 'merge') {
  const o = normalize(other);
  let changed = false;
  for (const [k, v] of Object.entries(o.cleared)) {
    if ((state.cleared[k] || 0) < v) {
      state.cleared[k] = v;
      changed = true;
    }
  }
  if (o.updatedAt > state.updatedAt) {
    state.settings = { ...state.settings, ...o.settings };
    changed = true;
  }
  if (changed) save(reason);
  return changed;
}

// ブラウザに「このデータは消さないで」とお願いする（対応ブラウザのみ）
export async function requestPersist() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // 非対応なら何もしない
  }
}

// 引き継ぎコード（ログインしない人向けのバックアップ）
export function exportCode() {
  const json = JSON.stringify({ v: 1, c: state.cleared });
  return 'PPC1-' + btoa(unescape(encodeURIComponent(json)));
}

export function importCode(code) {
  const m = String(code).trim().match(/^PPC1-([A-Za-z0-9+/=]+)$/);
  if (!m) return false;
  try {
    const data = JSON.parse(decodeURIComponent(escape(atob(m[1]))));
    mergeIn({ cleared: data.c }, 'import');
    return true;
  } catch {
    return false;
  }
}

export function stageId(modeId, n) {
  return `${modeId}-${String(n).padStart(3, '0')}`;
}

export function getStars(modeId, n) {
  return state.cleared[stageId(modeId, n)] || 0;
}

export function isCleared(modeId, n) {
  return getStars(modeId, n) > 0;
}

// クリアを記録。初クリアなら true を返す。
export function recordClear(modeId, n, stars) {
  const id = stageId(modeId, n);
  const prev = state.cleared[id] || 0;
  state.cleared[id] = Math.max(prev, stars);
  save('clear');
  return prev === 0;
}

export function clearedCount(modeId, max) {
  let c = 0;
  for (let i = 1; i <= max; i++) if (isCleared(modeId, i)) c++;
  return c;
}

export function totalCleared() {
  return Object.keys(state.cleared).length;
}

export function starTotal(modeId, max) {
  let s = 0;
  for (let i = 1; i <= max; i++) s += getStars(modeId, i);
  return s;
}

export function getSetting(name) {
  return state.settings[name];
}

export function setSetting(name, value) {
  state.settings[name] = value;
  save('setting');
}

export function resetAll() {
  state = defaults();
  save('reset');
}
