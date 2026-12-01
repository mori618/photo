// 4-1 あみだくじ：「H（横線あり）」と「II（横線なし）」のパネルを入れ替えて、ボールを同じ色のゴールへ
//
// 盤面：縦線が cols 本。隣り合う縦線のあいだ（cols-1 か所）× rows 段にパネルが並ぶ。
// パネルは 'H'（横線あり）か 'I'（横線なし）。横線は左右どちらにも渡れる普通のあみだくじ。
// 同じ段で隣り合う横線がぶつからないよう、偶数番目のすき間は段の上寄り、奇数番目は下寄りに横線を引く。
// 特殊パネルは「固定（動かせない）」のみ。
import { stageRng } from '../rng.js';
import { CHARS, ballSvg } from '../chars.js';
import { el, fitBox, wait } from '../ui.js';

const COUNT = 45;

function configFor(n) {
  if (n <= 10) return { cols: 3, rows: n <= 5 ? 3 : 4, balls: 1, swaps: 1 + Math.floor(n / 6), fixed: 0 };
  if (n <= 25) return { cols: 4, rows: n <= 18 ? 4 : 5, balls: 2, swaps: 2 + Math.floor((n - 11) / 5), fixed: n >= 20 ? 1 : 0 };
  return {
    cols: 5,
    rows: n <= 38 ? 5 : 6,
    balls: 3,
    swaps: 3 + Math.floor((n - 26) / 5),
    fixed: 2 + Math.floor((n - 26) / 6),
  };
}

const gaps = (p) => p.cols - 1;
// 段 r・すき間 g の横線の高さ（段の中での位置 0〜1）
export const rungAt = (g) => (g % 2 === 0 ? 0.35 : 0.65);

// ボールの道筋。pts は [縦線の番号, 段の位置(0〜rows)] の列、end はたどり着いた縦線
export function trace(p, panels, startCol) {
  const G = gaps(p);
  let c = startCol;
  const pts = [[c, 0]];
  for (let r = 0; r < p.rows; r++) {
    // 上寄りの横線（偶数のすき間）→ 下寄りの横線（奇数のすき間）の順に見る
    for (const parity of [0, 1]) {
      for (const g of [c - 1, c]) {
        if (g < 0 || g >= G || g % 2 !== parity) continue;
        if (panels[r * G + g] !== 'H') continue;
        const y = r + rungAt(g);
        const nc = g === c ? c + 1 : c - 1;
        pts.push([c, y], [nc, y]);
        c = nc;
        break;
      }
    }
  }
  pts.push([c, p.rows]);
  return { pts, end: c };
}

export function isSolved(p, panels) {
  return p.balls.every((b) => p.goals[trace(p, panels, b.col).end] === b.color);
}

export function generate(n) {
  const cfg = configFor(n);
  const { cols, rows } = cfg;
  const G = cols - 1;
  const N = rows * G;
  for (let attempt = 0; ; attempt++) {
    const rng = stageRng('amida', n, attempt);
    // 正解の盤面（横線は 4 割くらい）
    const panels = [];
    for (let i = 0; i < N; i++) panels.push(rng.chance(0.42) ? 'H' : 'I');
    const hCount = panels.filter((t) => t === 'H').length;
    if (hCount < 2 || hCount > N - 2) continue;
    const startCols = rng.shuffle([...Array(cols).keys()]).slice(0, cfg.balls);
    const balls = startCols.map((col, k) => ({ col, color: k }));
    const p = { mode: 'amida', stage: n, cols, rows, balls, goals: new Array(cols).fill(-1) };
    // あみだくじは必ず別々の縦線にたどり着くので、ゴールは1色1か所になる
    balls.forEach((b) => (p.goals[trace(p, panels, b.col).end] = b.color));
    // 固定パネル
    const fixed = new Array(N).fill(false);
    rng.shuffle([...Array(N).keys()]).slice(0, cfg.fixed).forEach((i) => (fixed[i] = true));
    const movable = [...Array(N).keys()].filter((i) => !fixed[i]);
    // 崩す：H と II を入れ替える
    const scrambled = panels.slice();
    const solution = [];
    let guard = 0;
    while (solution.length < cfg.swaps && guard++ < 500) {
      const a = rng.pick(movable), b = rng.pick(movable);
      if (a === b || scrambled[a] === scrambled[b]) continue;
      [scrambled[a], scrambled[b]] = [scrambled[b], scrambled[a]];
      solution.unshift([a, b]);
    }
    if (isSolved(p, scrambled)) continue;
    const par = minSwaps(p, scrambled, fixed, solution.length);
    // 後半ほど「少ない入れ替えでは解けない」面にする
    const minPar = n <= 10 ? 1 : n <= 25 ? Math.min(2, cfg.swaps) : Math.min(3, cfg.swaps);
    if (par < minPar && attempt < 3000) continue;
    Object.assign(p, { panels: scrambled, fixed, solution, par });
    return p;
  }
}

// 少ない入れ替えで解けるかを調べ、パー（最少手数）を決める（2手まで探索、それ以上は崩した手数）
function minSwaps(p, panels, fixed, upper) {
  const N = panels.length;
  const movable = [...Array(N).keys()].filter((i) => !fixed[i]);
  const pairs = [];
  for (let x = 0; x < movable.length; x++)
    for (let y = x + 1; y < movable.length; y++) pairs.push([movable[x], movable[y]]);
  const search = (cur, depth) => {
    if (isSolved(p, cur)) return true;
    if (depth === 0) return false;
    for (const [a, b] of pairs) {
      if (cur[a] === cur[b]) continue;
      [cur[a], cur[b]] = [cur[b], cur[a]];
      const ok = search(cur, depth - 1);
      [cur[a], cur[b]] = [cur[b], cur[a]];
      if (ok) return true;
    }
    return false;
  };
  for (let d = 1; d <= Math.min(upper - 1, 2); d++) {
    if (search(panels.slice(), d)) return d;
  }
  return upper;
}

export function check(p) {
  if (isSolved(p, p.panels)) return 'はじめから正解';
  if (!p.panels.every((t) => t === 'H' || t === 'I')) return 'パネルの種類が不正';
  const cur = p.panels.slice();
  for (const [a, b] of p.solution) {
    if (p.fixed[a] || p.fixed[b]) return '固定パネルを動かす解答';
    [cur[a], cur[b]] = [cur[b], cur[a]];
  }
  if (!isSolved(p, cur)) return '解答手順で正解にならない';
  if (!(p.par >= 1 && p.par <= p.solution.length)) return 'パーが不正';
  return null;
}

export function mount(root, puzzle, api) {
  const { cols, rows } = puzzle;
  const G = cols - 1;
  const N = rows * G;
  let panels = puzzle.panels.slice();
  let selected = -1;
  let locked = false;
  let running = false;
  const wrap = el('div', { class: 'amida-wrap' });
  root.append(wrap);
  const startBtn = api.addTool('スタート', 'primary');
  startBtn.addEventListener('click', run);
  api.setNote('横線ありと横線なしのパネルを入れ替え →「スタート」');

  // 座標系：縦線の間隔 100、段の高さ 100、上に玉の段 80、下にゴールの段 80
  const CW = 100, RH = 100, TOP = 80, BOT = 80, PAD = 40;
  const VW = PAD * 2 + (cols - 1) * CW, VH = TOP + rows * RH + BOT;
  const X = (c) => PAD + c * CW;
  const Y = (y) => TOP + y * RH;

  function draw(ballPos = null) {
    let s = '';
    // パネル（縦線のあいだのマス）
    for (let i = 0; i < N; i++) {
      const r = Math.floor(i / G), g = i % G;
      const cls = ['panel'];
      if (puzzle.fixed[i]) cls.push('fixed');
      if (i === selected) cls.push('selected');
      s += `<rect class="${cls.join(' ')}" data-i="${i}" x="${X(g) + 8}" y="${Y(r) + 5}" width="${CW - 16}" height="${RH - 10}" rx="10"/>`;
    }
    // 縦線
    for (let c = 0; c < cols; c++) s += `<line class="rail" x1="${X(c)}" y1="${Y(0)}" x2="${X(c)}" y2="${Y(rows)}"/>`;
    // 横線
    for (let i = 0; i < N; i++) {
      if (panels[i] !== 'H') continue;
      const r = Math.floor(i / G), g = i % G;
      const y = Y(r + rungAt(g));
      s += `<line class="rung${puzzle.fixed[i] ? ' fixed' : ''}" x1="${X(g)}" y1="${y}" x2="${X(g + 1)}" y2="${y}"/>`;
    }
    // 固定パネルの印
    for (let i = 0; i < N; i++) {
      if (!puzzle.fixed[i]) continue;
      const r = Math.floor(i / G), g = i % G;
      s += `<text class="lock-mark" x="${X(g) + CW / 2}" y="${Y(r + (rungAt(g) < 0.5 ? 0.75 : 0.25))}">🔒</text>`;
    }
    // ゴール
    for (let c = 0; c < cols; c++) {
      const gl = puzzle.goals[c];
      const color = gl >= 0 ? CHARS[gl].color : '#4a4f63';
      s += `<rect class="goal" x="${X(c) - 34}" y="${Y(rows) + 14}" width="68" height="${BOT - 28}" rx="12" fill="${color}"/>`;
      if (gl >= 0) s += `<g class="goal-icon">${ballSvg(gl, X(c), Y(rows) + BOT / 2, 19)}</g>`;
    }
    // ボール
    puzzle.balls.forEach((b, k) => {
      const [x, y] = ballPos ? ballPos[k] : [X(b.col), TOP / 2];
      s += ballSvg(b.color, x, y, 26);
    });
    wrap.innerHTML = `<svg class="amida-svg" viewBox="0 0 ${VW} ${VH}">${s}</svg>`;
  }

  wrap.addEventListener('click', (e) => {
    const t = e.target.closest('[data-i]');
    if (!t || locked || running) return;
    const i = +t.dataset.i;
    if (puzzle.fixed[i]) {
      api.sound('fail');
      api.toast('🔒 のパネルは動かせません');
      return;
    }
    if (selected === -1) {
      selected = i;
      api.sound('select');
    } else if (selected === i) {
      selected = -1;
    } else if (panels[selected] === panels[i]) {
      // 同じ種類どうしは入れ替えても変わらないので、選び直しにする
      selected = i;
      api.sound('select');
    } else {
      [panels[selected], panels[i]] = [panels[i], panels[selected]];
      selected = -1;
      api.sound('swap');
      api.move();
    }
    draw();
  });

  async function run() {
    if (locked || running) return;
    running = true;
    selected = -1;
    startBtn.disabled = true;
    const results = puzzle.balls.map((b) => trace(puzzle, panels, b.col));
    const traces = results.map((r, k) => [
      [X(puzzle.balls[k].col), TOP / 2],
      ...r.pts.map(([c, y]) => [X(c), Y(y)]),
      [X(r.end), Y(rows) + BOT / 2],
    ]);
    const speed = 0.45; // 1ms あたりの移動量
    const lens = traces.map((t) => t.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - t[i][0], q[1] - t[i][1]), 0));
    const total = Math.max(...lens) / speed;
    const t0 = performance.now();
    await new Promise((resolve) => {
      const step = (now) => {
        draw(traces.map((t) => pointAt(t, (now - t0) * speed)));
        if (now - t0 < total) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
    if (results.every((r, k) => puzzle.goals[r.end] === puzzle.balls[k].color)) {
      locked = true;
      api.clear();
      return;
    }
    api.sound('fail');
    api.toast('ざんねん！ パネルを入れ替えてもう一度');
    await wait(900);
    draw();
    running = false;
    startBtn.disabled = false;
  }

  function pointAt(t, d) {
    for (let i = 1; i < t.length; i++) {
      const seg = Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1]);
      if (d <= seg) {
        const k = seg ? d / seg : 1;
        return [t[i - 1][0] + (t[i][0] - t[i - 1][0]) * k, t[i - 1][1] + (t[i][1] - t[i - 1][1]) * k];
      }
      d -= seg;
    }
    return t[t.length - 1];
  }

  function layout() {
    const box = fitBox(root, VW / VH);
    wrap.style.width = box.w + 'px';
    wrap.style.height = box.h + 'px';
  }
  const ro = new ResizeObserver(layout);
  ro.observe(root);
  layout();
  draw();

  return {
    destroy() { ro.disconnect(); },
    async reveal() {
      wrap.classList.add('done');
      await wait(600);
    },
  };
}

export default {
  id: 'amida',
  name: 'あみだくじ',
  short: 'あみだ',
  count: COUNT,
  desc: '横線のパネルを入れ替えてボールをゴールへ',
  generate,
  check,
  mount,
};
