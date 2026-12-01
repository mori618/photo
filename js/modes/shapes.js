// 4-3 正方形＋三角：パーツを置いて回転させ、お手本と同じ形を作る
import { stageRng } from '../rng.js';
import { loadImage, coverTileStyle } from '../rewards.js';
import { el, fitBox, wait } from '../ui.js';

const COUNT = 45;
// 三角の向き（直角の角の位置）：0=左下 1=左上 2=右上 3=右下。タップで時計回りに +1
// 各パーツの「辺がまるごと埋まっている向き」（上=1 右=2 下=4 左=8）
const TRI_EDGES = [12, 9, 3, 6];
const DIRS = [
  { bit: 1, dr: -1, dc: 0, opp: 4 },
  { bit: 2, dr: 0, dc: 1, opp: 8 },
  { bit: 4, dr: 1, dc: 0, opp: 1 },
  { bit: 8, dr: 0, dc: -1, opp: 2 },
];

function configFor(n) {
  if (n <= 8) return { size: 3, pieces: 2 + Math.floor(n / 4), tris: 1 };
  if (n <= 20) return { size: 4, pieces: 4 + Math.floor((n - 9) / 4), tris: 2 + Math.floor((n - 9) / 6) };
  if (n <= 34) return { size: 5, pieces: 6 + Math.floor((n - 21) / 5), tris: 3 + Math.floor((n - 21) / 5) };
  return { size: 5, pieces: 8 + Math.floor((n - 35) / 4), tris: 5 + Math.floor((n - 35) / 4) };
}

const edgesOf = (piece) => (piece.t === 'S' ? 15 : TRI_EDGES[piece.o]);
const codeOf = (piece) => (piece.t === 'S' ? 'S' : 'T' + piece.o);

// 出来上がった形を、位置をそろえた文字列にする（平行移動しても同じ形なら同じ文字列）
export function shapeKey(size, cells) {
  const occ = [];
  cells.forEach((p, i) => p && occ.push([Math.floor(i / size), i % size, codeOf(p)]));
  if (!occ.length) return '';
  const r0 = Math.min(...occ.map((o) => o[0])), c0 = Math.min(...occ.map((o) => o[1]));
  return occ.map(([r, c, k]) => `${r - r0},${c - c0},${k}`).sort().join(';');
}

export function generate(n) {
  const cfg = configFor(n);
  const { size } = cfg;
  const N = size * size;
  for (let attempt = 0; ; attempt++) {
    const rng = stageRng('shapes', n, attempt);
    const cells = new Array(N).fill(null);
    const kinds = rng.shuffle([...Array(cfg.pieces).keys()].map((k) => (k < cfg.tris ? 'T' : 'S')));
    // 最初のパーツ
    const first = rng.int(N);
    cells[first] = kinds[0] === 'S' ? { t: 'S' } : { t: 'T', o: rng.int(4) };
    let ok = true;
    for (let k = 1; k < kinds.length; k++) {
      // 埋まった辺の先にある空きマスへつなげる
      const front = [];
      cells.forEach((p, i) => {
        if (!p) return;
        const r = Math.floor(i / size), c = i % size;
        for (const d of DIRS) {
          if (!(edgesOf(p) & d.bit)) continue;
          const rr = r + d.dr, cc = c + d.dc;
          if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
          if (!cells[rr * size + cc]) front.push([rr * size + cc, d.opp]);
        }
      });
      if (!front.length) { ok = false; break; }
      const [j, need] = rng.pick(front);
      if (kinds[k] === 'S') cells[j] = { t: 'S' };
      else {
        const os = [0, 1, 2, 3].filter((o) => TRI_EDGES[o] & need);
        cells[j] = { t: 'T', o: rng.pick(os) };
      }
    }
    if (!ok) continue;
    const squares = cells.filter((p) => p && p.t === 'S').length;
    const tris = cells.filter((p) => p && p.t === 'T').length;
    const par = cells.reduce((s, p) => s + (!p ? 0 : p.t === 'S' ? 1 : 1 + p.o), 0);
    return { mode: 'shapes', stage: n, size, target: cells, squares, tris, par };
  }
}

export function check(p) {
  const key = shapeKey(p.size, p.target);
  if (!key) return 'お手本が空';
  const s = p.target.filter((x) => x && x.t === 'S').length;
  const t = p.target.filter((x) => x && x.t === 'T').length;
  if (s !== p.squares || t !== p.tris) return 'パーツ数が合わない';
  // お手本をそのまま置けば完成する（＝必ず作れる）
  if (shapeKey(p.size, p.target.map((x) => x && { ...x })) !== key) return '判定が不正';
  if (!(p.par >= p.squares + p.tris)) return 'パーが不正';
  return null;
}

function piecePoly(piece, x, y, s) {
  if (piece.t === 'S') return `<rect x="${x}" y="${y}" width="${s}" height="${s}"/>`;
  const P = [
    [[0, 0], [0, 1], [1, 1]],
    [[0, 0], [1, 0], [0, 1]],
    [[0, 0], [1, 0], [1, 1]],
    [[1, 0], [1, 1], [0, 1]],
  ][piece.o];
  return `<polygon points="${P.map(([a, b]) => `${x + a * s},${y + b * s}`).join(' ')}"/>`;
}

function targetSvg(p) {
  const occ = [];
  p.target.forEach((x, i) => x && occ.push([Math.floor(i / p.size), i % p.size, x]));
  const r0 = Math.min(...occ.map((o) => o[0])), c0 = Math.min(...occ.map((o) => o[1]));
  const r1 = Math.max(...occ.map((o) => o[0])), c1 = Math.max(...occ.map((o) => o[1]));
  const w = c1 - c0 + 1, h = r1 - r0 + 1;
  const S = 40;
  const body = occ.map(([r, c, x]) => piecePoly(x, (c - c0) * S, (r - r0) * S, S + 0.6)).join('');
  return `<svg viewBox="-4 -4 ${w * S + 8} ${h * S + 8}" class="shape-target-svg"><g class="silhouette">${body}</g></svg>`;
}

export function mount(root, puzzle, api) {
  const { size } = puzzle;
  const N = size * size;
  let cells = new Array(N).fill(null);
  let tool = 'S';
  let locked = false;
  let img = null;
  const wrap = el('div', { class: 'shapes-wrap' });
  const target = el('div', { class: 'shape-target' }, el('div', { class: 'shape-target-label', text: 'お手本' }));
  target.insertAdjacentHTML('beforeend', targetSvg(puzzle));
  const boardHolder = el('div', { class: 'shape-board-holder' });
  const board = el('div', { class: 'shape-board' });
  const photo = el('div', { class: 'shape-photo' });
  board.append(photo);
  boardHolder.append(board);
  const tray = el('div', { class: 'shape-tray' });
  wrap.append(target, boardHolder, tray);
  root.append(wrap);
  api.setNote('パーツを選んでマスをタップ。三角はタップで回転');

  const used = () => ({
    S: cells.filter((c) => c && c.t === 'S').length,
    T: cells.filter((c) => c && c.t === 'T').length,
  });

  const toolBtns = {
    S: el('button', { class: 'tool-btn', onclick: () => setTool('S') }),
    T: el('button', { class: 'tool-btn', onclick: () => setTool('T') }),
    E: el('button', { class: 'tool-btn', onclick: () => setTool('E') }, el('span', { class: 'tool-icon erase', text: '×' }), el('span', { text: '外す' })),
  };
  tray.append(toolBtns.S, toolBtns.T, toolBtns.E);

  function setTool(t) {
    tool = t;
    api.sound('select');
    render();
  }

  function render() {
    const u = used();
    toolBtns.S.innerHTML = `<svg viewBox="0 0 10 10" class="tool-icon"><rect class="sq" x="1" y="1" width="8" height="8"/></svg><span>正方形 ${puzzle.squares - u.S}</span>`;
    toolBtns.T.innerHTML = `<svg viewBox="0 0 10 10" class="tool-icon"><polygon class="tri" points="1,1 1,9 9,9"/></svg><span>三角 ${puzzle.tris - u.T}</span>`;
    for (const k of ['S', 'T', 'E']) toolBtns[k].classList.toggle('active', tool === k);
    let s = '';
    for (let i = 0; i < N; i++) {
      const r = Math.floor(i / size), c = i % size;
      s += `<rect class="cell" data-i="${i}" x="${c * 100}" y="${r * 100}" width="100" height="100"/>`;
    }
    cells.forEach((p, i) => {
      if (!p) return;
      const r = Math.floor(i / size), c = i % size;
      s += `<g class="${p.t === 'S' ? 'sq' : 'tri'}">${piecePoly(p, c * 100 + 3, r * 100 + 3, 94)}</g>`;
    });
    board.querySelector('svg')?.remove();
    board.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 ${size * 100} ${size * 100}" class="shape-svg">${s}</svg>`);
  }

  board.addEventListener('click', (e) => {
    if (locked) return;
    const svgEl = board.querySelector('svg');
    const rect = svgEl.getBoundingClientRect();
    const c = Math.floor(((e.clientX - rect.left) / rect.width) * size);
    const r = Math.floor(((e.clientY - rect.top) / rect.height) * size);
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    const i = r * size + c;
    const cur = cells[i];
    const u = used();
    let changed = false;
    if (tool === 'E') {
      if (cur) { cells[i] = null; changed = true; }
    } else if (cur && cur.t === 'T' && tool === 'T') {
      cells[i] = { t: 'T', o: (cur.o + 1) % 4 };
      api.sound('rotate');
      changed = true;
    } else if (cur && cur.t === 'S' && tool === 'S') {
      cells[i] = null;
      changed = true;
    } else if (tool === 'S' && u.S < puzzle.squares) {
      cells[i] = { t: 'S' };
      changed = true;
    } else if (tool === 'T' && u.T < puzzle.tris) {
      cells[i] = { t: 'T', o: 0 };
      changed = true;
    } else if (cur && cur.t === 'T' && tool === 'S') {
      // 正方形が残っていないときは三角を回す
      cells[i] = { t: 'T', o: (cur.o + 1) % 4 };
      changed = true;
    } else {
      api.toast(tool === 'S' ? '正方形はもうありません' : '三角はもうありません');
    }
    if (!changed) return;
    if (tool !== 'T' || !cur) api.sound('tap');
    api.move();
    render();
    if (shapeKey(size, cells) === shapeKey(size, puzzle.target)) {
      locked = true;
      board.classList.add('connected');
      api.clear();
    }
  });

  function layout() {
    const box = fitBox(boardHolder, 1);
    board.style.width = board.style.height = box.w + 'px';
    if (img) Object.assign(photo.style, coverTileStyle(img, box.w, box.w, 0, 0));
  }
  const ro = new ResizeObserver(layout);
  ro.observe(boardHolder);
  render();
  requestAnimationFrame(layout);
  loadImage(api.rewardUrl).then((i) => { img = i; layout(); });

  return {
    destroy() { ro.disconnect(); },
    async reveal() {
      await wait(300);
      board.classList.add('done');
      await wait(1100);
    },
  };
}

export default {
  id: 'shapes',
  name: '正方形＋三角',
  short: '図形',
  count: COUNT,
  desc: 'お手本と同じ形を作ろう',
  generate,
  check,
  mount,
};
