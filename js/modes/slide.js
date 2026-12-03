// 4-5 スライドパズル
import { stageRng } from '../rng.js';
import { loadImage, coverTileStyle } from '../rewards.js';
import { el, fitBox, wait } from '../ui.js';

const COUNT = 45;

function sizeFor(n) {
  if (n <= 15) return 3;
  if (n <= 35) return 4;
  return 5;
}

// 空きマスと同じ行・列の pos をタップしたときの新しい盤面（動かなければ null）
export function tapSlide(arr, size, pos) {
  const blank = arr.indexOf(size * size - 1);
  const br = Math.floor(blank / size), bc = blank % size;
  const r = Math.floor(pos / size), c = pos % size;
  if (pos === blank || (r !== br && c !== bc)) return null;
  const next = arr.slice();
  const step = r === br ? (c > bc ? 1 : -1) : (r > br ? size : -size);
  let p = blank;
  while (p !== pos) {
    next[p] = next[p + step];
    p += step;
  }
  next[pos] = size * size - 1;
  return next;
}

export function isSolved(arr) {
  return arr.every((v, i) => v === i);
}

// 3×3 はタップ数で最短手数を求める（幅優先探索）
function bfsPar(arr, size) {
  const start = arr.join(',');
  const goal = [...Array(size * size).keys()].join(',');
  if (start === goal) return 0;
  const seen = new Set([start]);
  let frontier = [arr];
  for (let d = 1; d < 60; d++) {
    const nextF = [];
    for (const a of frontier) {
      for (let p = 0; p < size * size; p++) {
        const b = tapSlide(a, size, p);
        if (!b) continue;
        const k = b.join(',');
        if (k === goal) return d;
        if (!seen.has(k)) {
          seen.add(k);
          nextF.push(b);
        }
      }
    }
    frontier = nextF;
  }
  return null;
}

const mainTaps = (n, size) => (size === 3 ? 8 + Math.floor(n / 2) : size === 4 ? 16 + (n - 15) : 30 + (n - 35) * 2);

export function generate(n, id = 'slide', sizeOf = sizeFor, tapsOf = mainTaps) {
  const size = sizeOf(n);
  const N = size * size;
  for (let attempt = 0; ; attempt++) {
    const rng = stageRng(id, n, attempt);
    let arr = [...Array(N).keys()];
    const taps = tapsOf(n, size);
    const solution = [];
    let lastAxis = -1;
    for (let i = 0; i < taps; i++) {
      const blank = arr.indexOf(N - 1);
      const br = Math.floor(blank / size), bc = blank % size;
      // 直前と同じ向きの軸は避ける（まとめて1手になってしまうため）
      const axis = lastAxis === -1 ? rng.int(2) : 1 - lastAxis;
      let pos;
      do {
        const k = rng.int(size);
        pos = axis === 0 ? br * size + k : k * size + bc;
      } while (pos === blank);
      arr = tapSlide(arr, size, pos);
      solution.unshift(blank); // 元の空きマスの位置をタップすれば戻る
      lastAxis = axis;
    }
    if (isSolved(arr)) continue;
    const par = size === 3 ? bfsPar(arr, size) : taps;
    if (size === 3 && par < 6) continue;
    return { mode: id, stage: n, size, tiles: arr, par, solution };
  }
}

export function check(p) {
  if (isSolved(p.tiles)) return 'はじめから完成している';
  let a = p.tiles;
  for (const pos of p.solution) {
    a = tapSlide(a, p.size, pos);
    if (!a) return '解答手順が不正';
  }
  if (!isSolved(a)) return '解答手順で完成しない';
  if (!(p.par > 0 && p.par <= p.solution.length)) return 'パーが不正';
  return null;
}

export function mount(root, puzzle, api) {
  const size = puzzle.size;
  const N = size * size;
  let arr = puzzle.tiles.slice();
  let locked = false;
  let img = null;
  let box = { w: 0, h: 0 };
  const board = el('div', { class: 'slide-board' });
  const peek = el('div', { class: 'slide-peek' });
  board.append(peek);
  root.append(board);
  const tiles = [];
  for (let id = 0; id < N; id++) {
    const t = el('div', { class: 'slide-tile' + (id === N - 1 ? ' blank' : '') });
    t.addEventListener('click', () => onTap(id));
    tiles.push(t);
    board.append(t);
  }

  function layout() {
    if (!img) return;
    box = fitBox(root, img.w / img.h);
    board.style.width = box.w + 'px';
    board.style.height = box.h + 'px';
    Object.assign(peek.style, coverTileStyle(img, box.w, box.h, 0, 0));
    const tw = box.w / size, th = box.h / size;
    for (let id = 0; id < N; id++) {
      const t = tiles[id];
      const hr = Math.floor(id / size), hc = id % size;
      t.style.width = tw + 'px';
      t.style.height = th + 'px';
      Object.assign(t.style, coverTileStyle(img, box.w, box.h, hc * tw, hr * th));
    }
    place();
  }

  function place() {
    const tw = box.w / size, th = box.h / size;
    arr.forEach((id, pos) => {
      const r = Math.floor(pos / size), c = pos % size;
      tiles[id].style.transform = `translate(${c * tw}px, ${r * th}px)`;
    });
  }

  function onTap(id) {
    if (locked) return;
    const pos = arr.indexOf(id);
    const next = tapSlide(arr, size, pos);
    if (!next) return;
    arr = next;
    api.sound('swap');
    place();
    api.move();
    if (isSolved(arr)) {
      locked = true;
      api.clear();
    }
  }

  const ro = new ResizeObserver(layout);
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
      tiles[N - 1].classList.remove('blank');
      board.classList.add('done');
      await wait(900);
    },
  };
}

// 同じルールで別の面セットを作る（裏ステージ用）
export function createSlideSet({ id, name, short, count, desc, sizeOf, tapsOf, ura = false }) {
  return { id, name, short, count, desc, ura, generate: (n) => generate(n, id, sizeOf, tapsOf), check, mount };
}

export default {
  id: 'slide',
  name: 'スライドパズル',
  short: 'スライド',
  count: COUNT,
  desc: '写真を並べ直して完成させよう',
  generate,
  check,
  mount,
};
