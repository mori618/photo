// モード一覧（表示順）。ura: true は裏ステージ（R-18・年齢確認あり）
import amida from './amida.js';
import lines from './lines.js';
import shift from './shift.js';
import spotlight from './spotlight.js';
import slide, { createSlideSet } from './slide.js';

// 裏ステージ：スライドパズル 20面 × 3セット
const ura = [
  { id: 'ura1', name: '裏スライド Ⅰ', short: '裏Ⅰ', sizeOf: (n) => (n <= 10 ? 3 : 4), tapsOf: (n, s) => (s === 3 ? 10 + Math.floor(n / 2) : 16 + n) },
  { id: 'ura2', name: '裏スライド Ⅱ', short: '裏Ⅱ', sizeOf: () => 4, tapsOf: (n) => 22 + n * 2 },
  { id: 'ura3', name: '裏スライド Ⅲ', short: '裏Ⅲ', sizeOf: (n) => (n <= 8 ? 4 : 5), tapsOf: (n, s) => (s === 4 ? 40 + n * 2 : 40 + n * 3) },
].map((u) => createSlideSet({ ...u, count: 20, desc: '写真を並べ直して完成させよう', ura: true }));

export const MODES = [amida, lines, shift, spotlight, slide, ...ura];
export const MAIN_MODES = MODES.filter((m) => !m.ura);
export const URA_MODES = MODES.filter((m) => m.ura);
export const getMode = (id) => MODES.find((m) => m.id === id);

// 通し番号：あみだ 1〜45、線 46〜90、ずらし 91〜135、ライト 136〜180、スライド 181〜225、裏 226〜285
export function globalNo(modeId, n) {
  let base = 0;
  for (const m of MODES) {
    if (m.id === modeId) return base + n;
    base += m.count;
  }
  return 0;
}
