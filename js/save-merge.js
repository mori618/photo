// セーブデータの形をそろえる・2つを合わせる処理。ブラウザとサーバー（functions/）の両方で使う。

export const MAX_STARS = 3;
const ID_RE = /^[a-z0-9]+-\d{3}$/;

export function emptySave() {
  return { cleared: {}, settings: { sound: true }, updatedAt: 0 };
}

export function normalizeSave(data) {
  const d = emptySave();
  if (!data || typeof data !== 'object') return d;
  const cleared = {};
  if (data.cleared && typeof data.cleared === 'object') {
    let count = 0;
    for (const [k, v] of Object.entries(data.cleared)) {
      if (count >= 500) break;
      const n = Math.max(0, Math.min(MAX_STARS, Math.floor(Number(v) || 0)));
      if (n > 0 && ID_RE.test(k)) {
        cleared[k] = n;
        count++;
      }
    }
  }
  const settings = { ...d.settings };
  if (data.settings && typeof data.settings === 'object' && typeof data.settings.sound === 'boolean') {
    settings.sound = data.settings.sound;
  }
  return { cleared, settings, updatedAt: Math.max(0, Number(data.updatedAt) || 0) };
}

// 各ステージは★の多い方、設定は新しい方を残す
export function mergeSaves(a, b) {
  const x = normalizeSave(a);
  const y = normalizeSave(b);
  const cleared = { ...x.cleared };
  for (const [k, v] of Object.entries(y.cleared)) cleared[k] = Math.max(cleared[k] || 0, v);
  const newer = y.updatedAt > x.updatedAt ? y : x;
  return { cleared, settings: { ...newer.settings }, updatedAt: Math.max(x.updatedAt, y.updatedAt) };
}
