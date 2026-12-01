// 4-2 線つなぎ：ブロックを入れ替え（後半は回転も）て一本の線にする
import { stageRng } from '../rng.js';
import { loadImage, coverTileStyle } from '../rewards.js';
import { el, fitBox, wait } from '../ui.js';

const COUNT = 45;
// 方向ビット：上=1 右=2 下=4 左=8
const DIRS = [
  { bit: 1, dr: -1, dc: 0, opp: 4 },
  { bit: 2, dr: 0, dc: 1, opp: 8 },
  { bit: 4, dr: 1, dc: 0, opp: 1 },
  { bit: 8, dr: 0, dc: -1, opp: 2 },
];

function configFor(n) {
  const [cols, rows] = n <= 10 ? [3, 3] : n <= 20 ? [3, 4] : n <= 32 ? [4, 5] : [4, 6];
  const rotate = n >= 26;
  const swaps = Math.min(cols * rows - 1, 2 + Math.floor(n / 4));
  const rotations = rotate ? Math.min(cols * rows, 2 + Math.floor((n - 26) / 3)) : 0;
  return { cols, rows, rotate, swaps, rotations };
}

// 時計回りに90°回転
export function rot(m) {
  return ((m << 1) | (m >> 3)) & 15;
}

// すべてのマスを通る一本道を探す（ランダムな深さ優先＋Warnsdorff）
function hamiltonPath(cols, rows, rng) {
  const N = cols * rows;
  const nb = (i) => {
    const r = Math.floor(i / cols), c = i % cols;
    return DIRS.map((d) => [r + d.dr, c + d.dc])
      .filter(([rr, cc]) => rr >= 0 && cc >= 0 && rr < rows && cc < cols)
      .map(([rr, cc]) => rr * cols + cc);
  };
  for (let tries = 0; tries < 200; tries++) {
    const path = [rng.int(N)];
    const used = new Set(path);
    let budget = 5000;
    const dfs = () => {
      if (path.length === N) return true;
      if (--budget < 0) return false;
      const cur = path[path.length - 1];
      const cand = rng.shuffle(nb(cur).filter((j) => !used.has(j)));
      cand.sort((a, b) => nb(a).filter((j) => !used.has(j)).length - nb(b).filter((j) => !used.has(j)).length);
      for (const j of cand) {
        path.push(j);
        used.add(j);
        if (dfs()) return true;
        path.pop();
        used.delete(j);
      }
      return false;
    };
    if (dfs()) return path;
  }
  throw new Error('一本道が作れませんでした');
}

// 盤面が一本のつながった線になっているか
export function isConnected(cols, rows, masks) {
  const N = cols * rows;
  let edges = 0;
  for (let i = 0; i < N; i++) {
    const r = Math.floor(i / cols), c = i % cols;
    for (const d of DIRS) {
      if (!(masks[i] & d.bit)) continue;
      const rr = r + d.dr, cc = c + d.dc;
      if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) return false;
      if (!(masks[rr * cols + cc] & d.opp)) return false;
      edges++;
    }
  }
  if (edges / 2 !== N - 1) return false;
  // つながっているか
  const seen = new Set([0]);
  const stack = [0];
  while (stack.length) {
    const i = stack.pop();
    const r = Math.floor(i / cols), c = i % cols;
    for (const d of DIRS) {
      if (!(masks[i] & d.bit)) continue;
      const j = (r + d.dr) * cols + (c + d.dc);
      if (!seen.has(j)) {
        seen.add(j);
        stack.push(j);
      }
    }
  }
  return seen.size === N;
}

export function generate(n) {
  const cfg = configFor(n);
  const { cols, rows } = cfg;
  const N = cols * rows;
  for (let attempt = 0; ; attempt++) {
    const rng = stageRng('lines', n, attempt);
    const path = hamiltonPath(cols, rows, rng);
    const solved = new Array(N).fill(0);
    for (let k = 0; k + 1 < path.length; k++) {
      const a = path[k], b = path[k + 1];
      const diff = b - a;
      const d = DIRS.find((x) => x.dr * cols + x.dc === diff && (x.dr !== 0 || Math.floor(a / cols) === Math.floor(b / cols)));
      solved[a] |= d.bit;
      solved[b] |= d.opp;
    }
    // 崩す：入れ替え
    const order = [...Array(N).keys()]; // order[位置] = 正解の位置番号
    const pos = rng.shuffle([...Array(N).keys()]);
    for (let k = 0; k < cfg.swaps; k++) {
      const a = pos[k % N], b = pos[(k + 1 + rng.int(N - 1)) % N];
      if (a === b) continue;
      [order[a], order[b]] = [order[b], order[a]];
    }
    const masks = order.map((o) => solved[o]);
    // 崩す：回転
    if (cfg.rotate) {
      const rpos = rng.shuffle([...Array(N).keys()]).filter((i) => rot(masks[i]) !== masks[i]);
      for (const i of rpos.slice(0, cfg.rotations)) {
        const times = 1 + rng.int(3);
        for (let t = 0; t < times; t++) masks[i] = rot(masks[i]);
      }
    }
    if (isConnected(cols, rows, masks)) continue;
    const par = estimatePar(order, masks, solved);
    if (par < 2) continue;
    return { mode: 'lines', stage: n, cols, rows, rotate: cfg.rotate, masks, solved, order, par };
  }
}

// 入れ替え回数（置換のサイクル）＋回転回数で手数の目安を出す
function estimatePar(order, masks, solved) {
  const N = order.length;
  const seen = new Array(N).fill(false);
  let swaps = 0;
  for (let i = 0; i < N; i++) {
    if (seen[i]) continue;
    let len = 0;
    for (let j = i; !seen[j]; j = order[j]) {
      seen[j] = true;
      len++;
    }
    swaps += len - 1;
  }
  let rots = 0;
  for (let i = 0; i < N; i++) {
    let m = masks[i];
    let t = 0;
    while (m !== solved[order[i]] && t < 4) {
      m = rot(m);
      t++;
    }
    rots += t;
  }
  return swaps + rots;
}

export function check(p) {
  if (!isConnected(p.cols, p.rows, p.solved)) return '正解が一本の線になっていない';
  if (isConnected(p.cols, p.rows, p.masks)) return 'はじめから完成している';
  // 崩した盤面の各ブロックは、正解のブロックを回転したものであること（＝必ず戻せる）
  const N = p.cols * p.rows;
  const used = new Set(p.order);
  if (used.size !== N) return '並びが不正';
  for (let i = 0; i < N; i++) {
    let m = p.masks[i], ok = false;
    for (let t = 0; t < 4; t++) {
      if (m === p.solved[p.order[i]]) ok = true;
      m = rot(m);
    }
    if (!ok) return 'ブロックの形が正解と合わない';
    if (!p.rotate && p.masks[i] !== p.solved[p.order[i]]) return '回転なしのステージで回転している';
  }
  return null;
}

function tileSvg(mask) {
  const c = 50;
  const pts = { 1: [50, 0], 2: [100, 50], 4: [50, 100], 8: [0, 50] };
  let lines = '';
  let deg = 0;
  for (const b of [1, 2, 4, 8]) {
    if (mask & b) {
      lines += `<line x1="${c}" y1="${c}" x2="${pts[b][0]}" y2="${pts[b][1]}"/>`;
      deg++;
    }
  }
  const dot = deg === 1 ? `<circle cx="50" cy="50" r="15" class="end"/>` : `<circle cx="50" cy="50" r="7.5" class="joint"/>`;
  return `<svg viewBox="0 0 100 100" class="line-svg"><g class="glow">${lines}</g><g class="core">${lines}</g>${dot}</svg>`;
}

export function mount(root, puzzle, api) {
  const { cols, rows } = puzzle;
  const N = cols * rows;
  let masks = puzzle.masks.slice();
  let selected = -1;
  let locked = false;
  let img = null;
  const board = el('div', { class: 'lines-board' });
  board.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  board.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
  root.append(board);
  const cards = [];
  for (let i = 0; i < N; i++) {
    const front = el('div', { class: 'face front' });
    const back = el('div', { class: 'face back' });
    const card = el('button', { class: 'line-card', 'aria-label': `ブロック${i + 1}` }, el('div', { class: 'flip' }, front, back));
    board.append(card);
    cards.push({ card, front, back });
  }
  if (puzzle.rotate) api.setNote('タップで回転・ドラッグで入れ替え');
  else api.setNote('2つのブロックをタップ（またはドラッグ）して入れ替え');

  function render() {
    cards.forEach(({ card, front }, i) => {
      front.innerHTML = tileSvg(masks[i]);
      card.classList.toggle('selected', i === selected);
    });
  }

  function swap(a, b) {
    [masks[a], masks[b]] = [masks[b], masks[a]];
    selected = -1;
    api.sound('swap');
    api.move();
    after();
  }

  function onTap(i) {
    if (locked) return;
    if (puzzle.rotate) {
      // 回転ありの面：タップで90°回転
      masks[i] = rot(masks[i]);
      selected = -1;
      api.sound('rotate');
      api.move();
    } else if (selected === -1) {
      selected = i;
      api.sound('select');
    } else if (selected === i) {
      selected = -1;
    } else {
      swap(selected, i);
      return;
    }
    after();
  }

  function after() {
    render();
    if (isConnected(cols, rows, masks)) {
      locked = true;
      selected = -1;
      render();
      board.classList.add('connected');
      api.clear();
    }
  }

  // ドラッグで入れ替え。つかんだ位置のまま指に付いてくる
  let drag = null;
  board.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.line-card');
    if (!card || locked || drag) return;
    const i = cards.findIndex((c) => c.card === card);
    drag = { i, card, x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
    card.setPointerCapture(e.pointerId);
  });
  board.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 8) {
      drag.moved = true;
      drag.card.classList.add('dragging');
      selected = -1;
      render();
    }
    if (drag.moved) drag.card.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const endDrag = (e, cancel) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    d.card.classList.remove('dragging');
    d.card.style.transform = '';
    if (cancel) return;
    if (!d.moved) {
      onTap(d.i);
      return;
    }
    const under = document.elementFromPoint(e.clientX, e.clientY)?.closest('.line-card');
    const j = cards.findIndex((c) => c.card === under);
    if (j >= 0 && j !== d.i && !locked) swap(d.i, j);
  };
  board.addEventListener('pointerup', (e) => endDrag(e, false));
  board.addEventListener('pointercancel', (e) => endDrag(e, true));
  // キーボード操作（Enter / Space）
  board.addEventListener('click', (e) => {
    if (e.detail !== 0) return;
    const card = e.target.closest('.line-card');
    if (card) onTap(cards.findIndex((c) => c.card === card));
  });

  function layout() {
    const box = fitBox(root, cols / rows);
    board.style.width = box.w + 'px';
    board.style.height = box.h + 'px';
    if (img) {
      const tw = box.w / cols, th = box.h / rows;
      cards.forEach(({ back }, i) => {
        const r = Math.floor(i / cols), c = i % cols;
        Object.assign(back.style, coverTileStyle(img, box.w, box.h, c * tw, r * th));
      });
    }
  }
  const ro = new ResizeObserver(layout);
  ro.observe(root);
  render();
  layout();
  loadImage(api.rewardUrl).then((i) => { img = i; layout(); });

  return {
    destroy() { ro.disconnect(); },
    async reveal() {
      await wait(500);
      // 1枚ずつ裏返る（線の順番で）
      const order = [...Array(N).keys()].sort((a, b) => (Math.floor(a / cols) + (a % cols)) - (Math.floor(b / cols) + (b % cols)));
      for (const i of order) {
        cards[i].card.classList.add('flipped');
        await wait(Math.max(40, 420 / N * 3));
      }
      await wait(700);
      board.classList.add('done');
      await wait(400);
    },
  };
}

export default {
  id: 'lines',
  name: '線つなぎ',
  short: '線',
  count: COUNT,
  desc: 'ブロックを並べて一本の線に',
  generate,
  check,
  mount,
};
