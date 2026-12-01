// 全200ステージが生成でき、どれも解けることを確認する
import { MODES } from '../js/modes/index.js';

let fail = 0;
for (const m of MODES) {
  const t0 = Date.now();
  const pars = [];
  for (let n = 1; n <= m.count; n++) {
    let p;
    try {
      p = m.generate(n);
    } catch (e) {
      console.error(`✗ ${m.id} ${n}: 生成エラー ${e.message}`);
      fail++;
      continue;
    }
    const again = m.generate(n);
    if (JSON.stringify(p) !== JSON.stringify(again)) {
      console.error(`✗ ${m.id} ${n}: 同じ番号なのに問題が変わる`);
      fail++;
    }
    const err = m.check(p);
    if (err) {
      console.error(`✗ ${m.id} ${n}: ${err}`);
      fail++;
    }
    pars.push(p.par);
  }
  console.log(`✓ ${m.name.padEnd(8, '　')} ${m.count}面  ${Date.now() - t0}ms  パー: ${pars.join(' ')}`);
}
if (fail) {
  console.error(`\n${fail} 件の問題があります`);
  process.exit(1);
}
console.log('\nすべてのステージが生成でき、解けることを確認しました');
