// 4-4 スポットライト（ライツアウト型）
import { stageRng } from '../rng.js';
import { loadImage, coverTileStyle } from '../rewards.js';
import { el, fitBox, wait } from '../ui.js';

const COUNT = 45;

function configFor(n) {
  const size = n <= 8 ? 3 : n <= 18 ? 4 : n <= 32 ? 5 : 6;
  const holes = n < 20 ? 0 : n < 32 ? 1 + (n % 3) : 2 + (n % 3);
  const diags = n < 30 ? 0 : 1 + Math.floor((n - 30) / 6);
  const taps = Math.min(3 + Math.floor(n / 4), Math.floor(size * size * 0.55));
  return { size, holes, diags, taps };
}

// セル i をタップしたときに切り替わるセルの一覧
export function affected(p, i) {
  const { size, cells } = p;
  if (cells[i] === 'hole') return [];
  const r = Math.floor(i / size), c = i % size;
  const ds = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]];
  if (cells[i] === 'diag') ds.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  const out = [];
  for (const [dr, dc] of ds) {
    const rr = r + dr, cc = c + dc;
    if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
    const j = rr * size + cc;
    if (cells[j] !== 'hole') out.push(j);
  }
  return out;
}

function applyTap(p, on, i) {
  for (const j of affected(p, i)) on[j] = !on[j];
}

function allOn(p, on) {
  return on.every((v, i) => v || p.cells[i] === 'hole');
}

// GF(2) のガウスの消去法で「全点灯」にするタップの組を求め、その中で最少のものを返す
export function solve(p, on) {
  const N = p.size * p.size;
  const vars = [];
  for (let i = 0; i < N; i++) if (p.cells[i] !== 'hole') vars.push(i);
  const V = vars.length;
  const rows = [];
  for (let j = 0; j < N; j++) {
    if (p.cells[j] === 'hole') continue;
    const row = new Array(V + 1).fill(0);
    vars.forEach((v, k) => {
      if (affected(p, v).includes(j)) row[k] = 1;
    });
    row[V] = on[j] ? 0 : 1;
    rows.push(row);
  }
  const pivotCol = [];
  let r = 0;
  for (let c = 0; c < V && r < rows.length; c++) {
    let pr = r;
    while (pr < rows.length && !rows[pr][c]) pr++;
    if (pr === rows.length) continue;
    [rows[r], rows[pr]] = [rows[pr], rows[r]];
    for (let k = 0; k < rows.length; k++) {
      if (k !== r && rows[k][c]) for (let x = c; x <= V; x++) rows[k][x] ^= rows[r][x];
    }
    pivotCol.push(c);
    r++;
  }
  for (let k = r; k < rows.length; k++) if (rows[k][V]) return null; // 解なし
  const pivots = new Set(pivotCol);
  const free = [];
  for (let c = 0; c < V; c++) if (!pivots.has(c)) free.push(c);
  let best = null;
  const limit = Math.min(free.length, 12);
  for (let mask = 0; mask < 1 << limit; mask++) {
    const x = new Array(V).fill(0);
    for (let f = 0; f < limit; f++) x[free[f]] = (mask >> f) & 1;
    for (let k = pivotCol.length - 1; k >= 0; k--) {
      const c = pivotCol[k];
      let v = rows[k][V];
      for (let y = c + 1; y < V; y++) if (rows[k][y]) v ^= x[y];
      x[c] = v;
    }
    const taps = vars.filter((_, k) => x[k]);
    if (!best || taps.length < best.length) best = taps;
  }
  return best;
}

export function generate(n) {
  const cfg = configFor(n);
  const N = cfg.size * cfg.size;
  for (let attempt = 0; ; attempt++) {
    const rng = stageRng('spotlight', n, attempt);
    const cells = new Array(N).fill('light');
    const idx = rng.shuffle([...Array(N).keys()]);
    for (let k = 0; k < cfg.holes; k++) cells[idx[k]] = 'hole';
    for (let k = 0; k < cfg.diags; k++) cells[idx[cfg.holes + k]] = 'diag';
    const p = { mode: 'spotlight', stage: n, size: cfg.size, cells };
    const on = cells.map(() => true);
    const playable = rng.shuffle([...Array(N).keys()].filter((i) => cells[i] !== 'hole'));
    for (const i of playable.slice(0, cfg.taps)) applyTap(p, on, i);
    if (allOn(p, on)) continue;
    const best = solve(p, on);
    if (!best || best.length < Math.min(2, cfg.taps)) continue;
    p.on = on;
    p.par = best.length;
    return p;
  }
}

export function check(p) {
  if (allOn(p, p.on)) return 'はじめから全点灯';
  const taps = solve(p, p.on);
  if (!taps) return '解けない';
  const on = p.on.slice();
  taps.forEach((i) => applyTap(p, on, i));
  if (!allOn(p, on)) return '解答で全点灯しない';
  if (taps.length !== p.par) return 'パーが最短手数と違う';
  return null;
}

export function mount(root, puzzle, api) {
  const { size } = puzzle;
  let on = puzzle.on.slice();
  let locked = false;
  const stage = el('div', { class: 'spot-stage' });
  const photo = el('div', { class: 'spot-photo' });
  const grid = el('div', { class: 'spot-grid' });
  grid.style.gridTemplateColumns = grid.style.gridTemplateRows = `repeat(${size}, 1fr)`;
  stage.append(photo, grid);
  root.append(stage);
  const cellEls = puzzle.cells.map((kind, i) => {
    const b = el('button', { class: `spot-cell ${kind}`, 'aria-label': `ライト${i + 1}` });
    if (kind !== 'hole') b.addEventListener('click', () => onTap(i));
    grid.append(b);
    return b;
  });

  function render() {
    cellEls.forEach((b, i) => b.classList.toggle('on', !!on[i] && puzzle.cells[i] !== 'hole'));
  }

  function onTap(i) {
    if (locked) return;
    clearHint();
    applyTap(puzzle, on, i);
    api.sound('tap');
    render();
    api.move();
    if (allOn(puzzle, on)) {
      locked = true;
      api.clear();
    }
  }

  function clearHint() {
    cellEls.forEach((b) => b.classList.remove('hint'));
  }

  let img = null;
  function layout() {
    const box = fitBox(root, 1);
    stage.style.width = stage.style.height = box.w + 'px';
    if (img) Object.assign(photo.style, coverTileStyle(img, box.w, box.w, 0, 0));
  }
  const ro = new ResizeObserver(layout);
  ro.observe(root);
  layout();
  render();
  loadImage(api.rewardUrl).then((i) => { img = i; layout(); });

  return {
    destroy() { ro.disconnect(); },
    hint() {
      if (locked) return;
      const taps = solve(puzzle, on);
      clearHint();
      if (taps && taps.length) cellEls[taps[0]].classList.add('hint');
    },
    async reveal() {
      stage.classList.add('lit');
      await wait(1400);
    },
  };
}

export default {
  id: 'spotlight',
  name: 'スポットライト',
  short: 'ライト',
  count: COUNT,
  desc: 'ライトを全部つけよう',
  generate,
  check,
  mount,
  hasHint: true,
};
