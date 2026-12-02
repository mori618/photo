// モード一覧（表示順）
import amida from './amida.js';
import lines from './lines.js';
import shapes from './shapes.js';
import spotlight from './spotlight.js';
import slide from './slide.js';

export const MODES = [amida, lines, shapes, spotlight, slide];
export const getMode = (id) => MODES.find((m) => m.id === id);

// 通し番号：あみだ 1〜45、線 46〜90、図形 91〜135、ライト 136〜180、スライド 181〜225
export function globalNo(modeId, n) {
  let base = 0;
  for (const m of MODES) {
    if (m.id === modeId) return base + n;
    base += m.count;
  }
  return 0;
}
