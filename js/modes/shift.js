// 4-3 列ずらし：写真をマス目に分け、行（横）か列（縦）を丸ごとスワイプしてずらし、元の写真に戻す
// ずらした列は反対側から出てくる（ぐるっと一周する）。指の位置と列の位置はずらさない。
import { stageRng } from '../rng.js';
import { loadImage, coverTileStyle } from '../rewards.js';
import { el, fitBox, wait } from '../ui.js';

const COUNT = 45;

function configFor(n) {
  if (n <= 10) return { cols: 3, rows: 4, moves: 2 + Math.floor((n - 1) / 4) }; // 2〜4
  if (n <= 25) return { cols: 4, rows: 5, moves: 4 + Math.floor((n - 11) / 4) }; // 4〜7
  if (n <= 38) return { cols: 4, rows: 6, moves: 7 + Math.floor((n - 26) / 4) }; // 7〜10
  return { cols: 5, rows: 7, moves: 10 + Math.floor((n - 39) / 3) }; // 10〜12
}

// arr[位置] = タイル番号。axis 'r' は行 i を k 個右へ、'c' は列 i を k 個下へ（ぐるっと回る）
export function shift(arr, cols, rows, axis, i, k) {
  const next = arr.slice();
  if (axis === 'r') {
    for (let c = 0; c < cols; c++) next[i * cols + (((c + k) % cols) + cols) % cols] = arr[i * cols + c];
  } else {
    for (let r = 0; r < rows; r++) next[((((r + k) % rows) + rows) % rows) * cols + i] = arr[r * cols + i];
  }
  return next;
}

export const isSolved = (arr) => arr.every((v, i) => v === i);

export function generate(n) {
  const cfg = configFor(n);
  const { cols, rows } = cfg;
  for (let attempt = 0; ; attempt++) {
    const rng = stageRng('shift', n, attempt);
    let arr = [...Array(cols * rows).keys()];
    const solution = [];
    let last = null;
    for (let m = 0; m < cfg.moves; m++) {
      // 直前と同じ行・列は続けて動かさない（1手にまとまってしまうため）
      let axis, i;
      do {
        axis = rng.chance(0.5) ? 'r' : 'c';
        i = rng.int(axis === 'r' ? rows : cols);
      } while (last && last.axis === axis && last.i === i);
      const len = axis === 'r' ? cols : rows;
      const k = 1 + rng.int(len - 1);
      arr = shift(arr, cols, rows, axis, i, k);
      solution.unshift({ axis, i, k: len - k }); // 戻す手順
      last = { axis, i };
    }
    if (isSolved(arr)) continue;
    // 最初からそろっている行・列が多すぎない
    return { mode: 'shift', stage: n, cols, rows, tiles: arr, solution, par: cfg.moves };
  }
}

export function check(p) {
  if (isSolved(p.tiles)) return 'はじめから完成している';
  let a = p.tiles;
  for (const m of p.solution) a = shift(a, p.cols, p.rows, m.axis, m.i, m.k);
  if (!isSolved(a)) return '解答手順で完成しない';
  if (p.par !== p.solution.length) return 'パーが不正';
  return null;
}

export function mount(root, puzzle, api) {
  const { cols, rows } = puzzle;
  const N = cols * rows;
  let arr = puzzle.tiles.slice();
  let locked = false;
  let img = null;
  let W = 0, H = 0, tw = 0, th = 0;

  const board = el('div', { class: 'shift-board' });
  const peek = el('div', { class: 'slide-peek' });
  root.append(board);
  const tiles = [];
  for (let id = 0; id < N; id++) {
    const t = el('div', { class: 'shift-tile' });
    tiles.push(t);
    board.append(t);
  }
  board.append(peek);
  api.setNote('行は横に、列は縦にスワイプしてずらそう');

  function layout() {
    if (!img) return;
    // 写真の縦横比に近く、画面に収まる大きさ
    const box = fitBox(root, img.w / img.h);
    W = box.w;
    H = box.h;
    tw = W / cols;
    th = H / rows;
    board.style.width = W + 'px';
    board.style.height = H + 'px';
    Object.assign(peek.style, coverTileStyle(img, W, H, 0, 0));
    for (let id = 0; id < N; id++) {
      const hr = Math.floor(id / cols), hc = id % cols;
      tiles[id].style.width = tw + 'px';
      tiles[id].style.height = th + 'px';
      Object.assign(tiles[id].style, coverTileStyle(img, W, H, hc * tw, hr * th));
    }
    place();
  }

  function place() {
    arr.forEach((id, pos) => {
      const r = Math.floor(pos / cols), c = pos % cols;
      tiles[id].style.transform = `translate(${c * tw}px, ${r * th}px)`;
    });
  }

  // ---- スワイプ ----
  let drag = null;

  function startLane(axis, i) {
    const lane = el('div', { class: 'shift-lane' });
    const inner = el('div', { class: 'shift-lane-inner' });
    lane.append(inner);
    const len = axis === 'r' ? cols : rows;
    const moved = [];
    for (let j = 0; j < len; j++) {
      const pos = axis === 'r' ? i * cols + j : j * cols + i;
      const t = tiles[arr[pos]];
      moved.push(t);
      // 指の動きに合わせて一周して見えるよう、前後にもコピーを並べる
      for (const copy of [-1, 0, 1]) {
        const cl = t.cloneNode();
        const off = (copy * len + j);
        cl.style.transform = axis === 'r' ? `translate(${off * tw}px, 0)` : `translate(0, ${off * th}px)`;
        inner.append(cl);
      }
    }
    if (axis === 'r') Object.assign(lane.style, { left: '0px', top: i * th + 'px', width: W + 'px', height: th + 'px' });
    else Object.assign(lane.style, { left: i * tw + 'px', top: '0px', width: tw + 'px', height: H + 'px' });
    board.append(lane);
    moved.forEach((t) => (t.style.visibility = 'hidden'));
    return { lane, inner, moved, len };
  }

  board.addEventListener('pointerdown', (e) => {
    if (locked || drag || !img) return;
    const rect = board.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, r: Math.floor(y / th), c: Math.floor(x / tw), axis: null };
    board.setPointerCapture(e.pointerId);
  });

  board.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || drag.done) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.axis) {
      if (Math.hypot(dx, dy) < 8) return;
      drag.axis = Math.abs(dx) >= Math.abs(dy) ? 'r' : 'c';
      drag.i = drag.axis === 'r' ? drag.r : drag.c;
      Object.assign(drag, startLane(drag.axis, drag.i));
    }
    const size = drag.axis === 'r' ? W : H;
    drag.d = Math.max(-size, Math.min(size, drag.axis === 'r' ? dx : dy));
    drag.inner.style.transform = drag.axis === 'r' ? `translateX(${drag.d}px)` : `translateY(${drag.d}px)`;
  });

  const endDrag = async (e) => {
    if (!drag || e.pointerId !== drag.id || drag.done) return;
    const d = drag;
    d.done = true;
    if (!d.axis) {
      drag = null;
      return;
    }
    const step = d.axis === 'r' ? tw : th;
    const k = Math.round((d.d || 0) / step);
    // 近いマスにぴったり合わせる
    d.inner.style.transition = 'transform .12s ease-out';
    d.inner.style.transform = d.axis === 'r' ? `translateX(${k * step}px)` : `translateY(${k * step}px)`;
    await wait(130);
    const kk = ((k % d.len) + d.len) % d.len;
    if (kk) arr = shift(arr, cols, rows, d.axis, d.i, kk);
    place();
    d.moved.forEach((t) => (t.style.visibility = ''));
    d.lane.remove();
    drag = null;
    if (!kk) return;
    api.sound('swap');
    api.move();
    if (isSolved(arr)) {
      locked = true;
      api.clear();
    }
  };
  board.addEventListener('pointerup', endDrag);
  board.addEventListener('pointercancel', endDrag);

  const ro = new ResizeObserver(() => {
    if (!drag) layout();
  });
  loadImage(api.rewardUrl).then((i) => {
    img = i;
    layout();
    ro.observe(root);
  });

  // 「長押しで見本」
  const peekBtn = api.addTool('長押しで見本');
  const showPeek = (on) => peek.classList.toggle('show', on);
  peekBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); showPeek(true); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => peekBtn.addEventListener(ev, () => showPeek(false)));
  peekBtn.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    destroy() { ro.disconnect(); },
    async reveal() {
      board.classList.add('done');
      await wait(900);
    },
  };
}

export default {
  id: 'shift',
  name: '列ずらし',
  short: 'ずらし',
  count: COUNT,
  desc: '行と列をずらして写真を元に戻そう',
  generate,
  check,
  mount,
};
