// data/rewards.json を作り直す（すでに入っている image の指定は残す）
// 使い方: node tools/build-rewards.js
import fs from 'node:fs';
import { MODES, globalNo } from '../js/modes/index.js';
import { stageId } from '../js/storage.js';

const path = new URL('../data/rewards.json', import.meta.url);
let old = [];
try { old = JSON.parse(fs.readFileSync(path, 'utf8')); } catch {}
const keep = new Map(old.map((r) => [r.id, r]));
const list = [];
for (const m of MODES) {
  for (let n = 1; n <= m.count; n++) {
    const id = stageId(m.id, n);
    list.push({ id, no: globalNo(m.id, n), image: keep.get(id)?.image ?? null, thumb: keep.get(id)?.thumb ?? null });
  }
}
fs.writeFileSync(path, '[\n' + list.map((r) => '  ' + JSON.stringify(r)).join(',\n') + '\n]\n');
console.log(`${list.length} 件を書き出しました（画像あり ${list.filter((r) => r.image).length} 件）`);
