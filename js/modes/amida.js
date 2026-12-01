// 4-1 あみだくじ：パネルを2枚入れ替えて、ボールを同じ色のゴールへ
import { stageRng } from '../rng.js';
import { CHARS, ballSvg } from '../chars.js';
import { el, fitBox, wait } from '../ui.js';

const COUNT = 45;
// パネルの種類：V=縦線だけ R=右へ渡る L=左へ渡る X=空白（通れない）
// 固定パネルは fixed[i] = true

function configFor(n) {
  if (n <= 10) return { cols: 3, rows: 3 + (n > 5 ? 1 : 0), balls: 1, swaps: 1 + Math.floor(n / 6), fixed: 0, blanks: 0 };
  if (n <= 25) return { cols: 4, rows: 4 + (n > 18 ? 1 : 0), balls: 2, swaps: 2 + Math.floor((n - 11) / 5), fixed: 0, blanks: 0 };
  return {
    cols: 5,
    rows: 5 + (n > 38 ? 1 : 0),
    balls: 3,
    swaps: 3 + Math.floor((n - 26) / 5),
    fixed: 2 + Math.floor((n - 26) / 6),
    blanks: n >= 30 ? 1 + (n >= 40 ? 1 : 0) : 0,
  };
}

// ボールを落としたときの道筋。返り値 { path:[[col,rowY]...], end: 列 or -1(止まる) }
// 行の中で：上端→35%の高さで横線があれば隣の列の65%へ→下端
export function trace(p, panels, startCol) {
  const { cols, rows } = p;
  let c = startCol;
  const pts = [[c, 0]];
  for (let r = 0; r < rows; r++) {
    const t = panels[r * cols + c];
    if (t === 'X') {
      pts.push([c, r + 0.3]);
      return { pts, end: -1 };
    }
    const nc = t === 'R' ? c + 1 : t === 'L' ? c - 1 : c;
    if (nc !== c && nc >= 0 && nc < cols) {
      pts.push([c, r + 0.35]);
      if (panels[r * cols + nc] === 'X') {
        pts.push([nc, r + 0.65]);
        return { pts, end: -1 };
      }
      pts.push([nc, r + 0.65]);
      c = nc;
    }
    pts.push([c, r + 1]);
  }
  return { pts, end: c };
}

export function isSolved(p, panels) {
  return p.balls.every((b) => {
    const { end } = trace(p, panels, b.col);
    return end >= 0 && p.goals[end] === b.color;
  });
}

export function generate(n) {
  const cfg = configFor(n);
  const { cols, rows } = cfg;
  const N = cols * rows;
  for (let attempt = 0; ; attempt++) {
    const rng = stageRng('amida', n, attempt);
    // 正解の盤面
    const panels = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const opts = ['V', 'V', 'V'];
        if (c < cols - 1) opts.push('R', 'R');
        if (c > 0) opts.push('L', 'L');
        panels.push(rng.pick(opts));
      }
    }
    // ボール：別々の列から落とし、色はキャラ順
    const startCols = rng.shuffle([...Array(cols).keys()]).slice(0, cfg.balls);
    const balls = startCols.map((col, k) => ({ col, color: k }));
    const p = { mode: 'amida', stage: n, cols, rows, balls, goals: new Array(cols).fill(-1) };
    const ends = balls.map((b) => trace(p, panels, b.col).end);
    if (new Set(ends).size !== ends.length) continue; // ゴールは1色1か所にする
    ends.forEach((e, k) => (p.goals[e] = balls[k].color));
    // ボールが通らないマスに空白パネルを置く
    const onPath = new Set();
    balls.forEach((b) => trace(p, panels, b.col).pts.forEach(([c, y]) => onPath.add(Math.min(rows - 1, Math.floor(y)) * cols + c)));
    const free = rng.shuffle([...Array(N).keys()].filter((i) => !onPath.has(i)));
    if (free.length < cfg.blanks) continue;
    for (let k = 0; k < cfg.blanks; k++) panels[free[k]] = 'X';
    if (!isSolved(p, panels)) continue;
    // 固定パネル
    const fixed = new Array(N).fill(false);
    rng.shuffle([...Array(N).keys()]).slice(0, cfg.fixed).forEach((i) => (fixed[i] = true));
    const movable = [...Array(N).keys()].filter((i) => !fixed[i]);
    // 崩す：違う種類のパネル同士を入れ替える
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
    const minPar = n <= 10 ? 1 : n <= 18 ? Math.min(2, cfg.swaps) : n <= 25 ? 2 : Math.min(3, cfg.swaps);
    if (par < minPar && attempt < 3000) continue;
    Object.assign(p, { panels: scrambled, fixed, solution, par });
    return p;
  }
}

// 少ない入れ替えで解けるかを調べ、パー（最少手数）を決める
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
  const N = cols * rows;
  let panels = puzzle.panels.slice();
  let selected = -1;
  let locked = false;
  let running = false;
  const wrap = el('div', { class: 'amida-wrap' });
  root.append(wrap);
  const startBtn = api.addTool('スタート', 'primary');
  startBtn.addEventListener('click', run);
  api.setNote('パネルを2枚タップして入れ替え →「スタート」');

  // 座標系：列幅 100、行高 100、上に玉の段 80、下にゴールの段 80
  const CW = 100, RH = 100, TOP = 80, BOT = 80;
  const VW = cols * CW, VH = TOP + rows * RH + BOT;
  const X = (c) => c * CW + CW / 2;
  const Y = (y) => TOP + y * RH;

  function draw(ballPos = null) {
    let s = '';
    // パネル
    for (let i = 0; i < N; i++) {
      const r = Math.floor(i / cols), c = i % cols;
      const cls = ['panel'];
      if (puzzle.fixed[i]) cls.push('fixed');
      if (i === selected) cls.push('selected');
      s += `<rect class="${cls.join(' ')}" data-i="${i}" x="${c * CW + 4}" y="${TOP + r * RH + 4}" width="${CW - 8}" height="${RH - 8}" rx="10"/>`;
    }
    // 縦線（空白パネルは描かない）
    for (let i = 0; i < N; i++) {
      const r = Math.floor(i / cols), c = i % cols;
      if (panels[i] === 'X') continue;
      s += `<line class="rail" x1="${X(c)}" y1="${Y(r)}" x2="${X(c)}" y2="${Y(r + 1)}"/>`;
    }
    // 横線（斜めに渡る）
    for (let i = 0; i < N; i++) {
      const r = Math.floor(i / cols), c = i % cols;
      const t = panels[i];
      if (t !== 'R' && t !== 'L') continue;
      const nc = t === 'R' ? c + 1 : c - 1;
      if (nc < 0 || nc >= cols) {
        // 盤の外へ向かう線は行き止まり（そのまま下へ進む）
        const ex = t === 'R' ? (c + 1) * CW - 6 : c * CW + 6;
        s += `<line class="rung dead" x1="${X(c)}" y1="${Y(r + 0.35)}" x2="${ex}" y2="${Y(r + 0.5)}"/>`;
        continue;
      }
      s += `<line class="rung" x1="${X(c)}" y1="${Y(r + 0.35)}" x2="${X(nc)}" y2="${Y(r + 0.65)}"/>`;
      const mx = (X(c) + X(nc)) / 2, my = Y(r + 0.5);
      const dir = t === 'R' ? 1 : -1;
      s += `<path class="arrow" d="M ${mx - 9 * dir} ${my - 9} L ${mx + 6 * dir} ${my + 2} L ${mx - 9 * dir} ${my + 9}" transform="rotate(${16.7 * dir} ${mx} ${my})"/>`;
    }
    for (let i = 0; i < N; i++) {
      if (panels[i] !== 'X') continue;
      const r = Math.floor(i / cols), c = i % cols;
      s += `<text class="blank-mark" x="${X(c)}" y="${Y(r + 0.5)}">×</text>`;
    }
    for (let i = 0; i < N; i++) {
      if (!puzzle.fixed[i]) continue;
      const r = Math.floor(i / cols), c = i % cols;
      s += `<text class="lock-mark" x="${c * CW + 18}" y="${TOP + r * RH + 22}">🔒</text>`;
    }
    // ゴール
    for (let c = 0; c < cols; c++) {
      const g = puzzle.goals[c];
      const color = g >= 0 ? CHARS[g].color : '#4a4f63';
      s += `<rect class="goal" x="${c * CW + 12}" y="${Y(rows) + 14}" width="${CW - 24}" height="${BOT - 28}" rx="12" fill="${color}"/>`;
      if (g >= 0) s += `<text class="goal-label" x="${X(c)}" y="${Y(rows) + BOT / 2}">${CHARS[g].key}</text>`;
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
      return;
    }
    if (selected === -1) {
      selected = i;
      api.sound('select');
    } else if (selected === i) {
      selected = -1;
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
    const traces = puzzle.balls.map((b) => trace(puzzle, panels, b.col).pts.map(([c, y]) => [X(c), Y(y)]));
    // 玉の段から盤の上端へ
    traces.forEach((t, k) => t.unshift([X(puzzle.balls[k].col), TOP / 2]));
    const results = puzzle.balls.map((b) => trace(puzzle, panels, b.col).end);
    results.forEach((e, k) => { if (e >= 0) traces[k].push([X(e), Y(rows) + BOT / 2]); });
    const speed = 0.45; // 1ms あたりの移動量
    const lens = traces.map((t) => t.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - t[i][0], p[1] - t[i][1]), 0));
    const total = Math.max(...lens) / speed;
    const t0 = performance.now();
    await new Promise((resolve) => {
      const step = (now) => {
        const d = (now - t0) * speed;
        const pos = traces.map((t) => pointAt(t, d));
        draw(pos);
        if (now - t0 < total) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
    const ok = results.every((e, k) => e >= 0 && puzzle.goals[e] === puzzle.balls[k].color);
    if (ok) {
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
  desc: 'パネルを入れ替えてボールをゴールへ',
  generate,
  check,
  mount,
};
