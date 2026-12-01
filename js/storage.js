// localStorage へのセーブ。クリア状況・★・設定を保存する。

const KEY = 'photoPuzzle.save.v1';

function defaults() {
  return { cleared: {}, settings: { sound: true } };
}

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const data = JSON.parse(raw);
    const d = defaults();
    return {
      cleared: data.cleared && typeof data.cleared === 'object' ? data.cleared : d.cleared,
      settings: { ...d.settings, ...(data.settings || {}) },
    };
  } catch {
    return defaults();
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // 保存できない環境（プライベートモード等）では何もしない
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
  save();
  return prev === 0;
}

export function clearedCount(modeId, max) {
  let c = 0;
  for (let i = 1; i <= max; i++) if (isCleared(modeId, i)) c++;
  return c;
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
  save();
}

export function resetAll() {
  state = defaults();
  save();
}
