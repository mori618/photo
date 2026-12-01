// 画面遷移・セーブまわり
import { MODES, MAIN_MODES, getMode, globalNo } from './modes/index.js';
import * as save from './storage.js';
import { loadRewards, rewardUrl } from './rewards.js';
import { play as sound } from './sound.js';
import { el, wait, starText } from './ui.js';
import { showGallery, openViewer } from './gallery.js';

export const GAME_TITLE = 'フォト・パズル・コレクション';
const app = document.getElementById('app');
let cleanup = null;

function screen(cls, ...children) {
  if (cleanup) {
    cleanup();
    cleanup = null;
  }
  app.innerHTML = '';
  const s = el('div', { class: `screen ${cls}` }, ...children);
  app.append(s);
  window.scrollTo(0, 0);
  return s;
}

function header(title, onBack, right = null) {
  return el('header', { class: 'bar' },
    el('button', { class: 'back-btn', onclick: () => { sound('tap'); onBack(); } }, '← もどる'),
    el('h1', { class: 'bar-title', text: title }),
    el('div', { class: 'bar-right' }, right));
}

// ---- 進行状況 ----
const mainClearTotal = () => MAIN_MODES.reduce((s, m) => s + save.clearedCount(m.id, m.count), 0);

export function unlockedCount(mode) {
  if (mode.bonus) return Math.min(mode.count, Math.floor(mainClearTotal() / 9));
  let n = 1;
  while (n < mode.count && save.isCleared(mode.id, n)) n++;
  return n;
}

const isUnlocked = (mode, n) => (mode.bonus ? n <= unlockedCount(mode) : n === 1 || save.isCleared(mode.id, n - 1) || save.isCleared(mode.id, n));

export function rewardFor(mode, n) {
  const id = save.stageId(mode.id, n);
  return { id, no: globalNo(mode.id, n), url: rewardUrl(id, mode.name, globalNo(mode.id, n)) };
}

export function starsFor(moves, par) {
  if (moves <= par) return 3;
  if (moves <= Math.ceil(par * 1.5) + 1) return 2;
  return 1;
}

// ---- タイトル ----
function showTitle() {
  const total = MODES.reduce((s, m) => s + m.count, 0);
  const got = MODES.reduce((s, m) => s + save.clearedCount(m.id, m.count), 0);
  screen('title-screen',
    el('div', { class: 'title-art' },
      el('div', { class: 'title-logo' }, el('span', { text: 'フォト・パズル' }), el('span', { class: 'title-sub', text: 'コレクション' })),
      el('p', { class: 'title-count', text: `獲得した画像 ${got} / ${total}` })),
    el('nav', { class: 'title-menu' },
      el('button', { class: 'big-btn primary', onclick: () => { sound('tap'); showModes(); } }, 'はじめる'),
      el('button', { class: 'big-btn', onclick: () => { sound('tap'); showGallery({ back: showTitle }); } }, 'ギャラリー'),
      el('button', { class: 'big-btn', onclick: () => { sound('tap'); showSettings(); } }, '設定')));
}

// ---- モード選択 ----
function showModes() {
  const list = el('div', { class: 'mode-list' });
  for (const m of MODES) {
    const cleared = save.clearedCount(m.id, m.count);
    const stars = save.starTotal(m.id, m.count);
    const open = unlockedCount(m);
    const locked = m.bonus && open === 0;
    const info = [
      el('span', { class: 'mode-stat', text: `クリア ${cleared}/${m.count}` }),
      el('span', { class: 'mode-stat star', text: `★ ${stars}/${m.count * 3}` }),
    ];
    if (m.bonus) info.push(el('span', { class: 'mode-stat', text: `開放 ${open}/${m.count}` }));
    const card = el('button', { class: `mode-card mode-${m.id}${locked ? ' locked' : ''}`, onclick: () => {
      if (locked) {
        sound('fail');
        toast(`本編を合計 9 面クリアすると開きます（いま ${mainClearTotal()} 面）`);
        return;
      }
      sound('tap');
      showStages(m);
    } },
    el('div', { class: 'mode-icon', 'aria-hidden': 'true' }),
    el('div', { class: 'mode-body' },
      el('div', { class: 'mode-name' }, m.name, m.bonus ? el('span', { class: 'badge', text: 'ボーナス' }) : null),
      el('div', { class: 'mode-desc', text: m.bonus ? '本編を9面クリアするごとに1面開く' : m.desc }),
      el('div', { class: 'mode-stats' }, info)));
    list.append(card);
  }
  screen('modes-screen', header('モード選択', showTitle), el('main', { class: 'scroll' }, list));
}

// ---- ステージ選択 ----
function showStages(mode) {
  const grid = el('div', { class: 'stage-grid' });
  for (let n = 1; n <= mode.count; n++) {
    const open = isUnlocked(mode, n);
    const stars = save.getStars(mode.id, n);
    const b = el('button', { class: `stage-btn${open ? '' : ' locked'}${stars ? ' cleared' : ''}`, 'aria-label': `${n}面` },
      open ? el('span', { class: 'stage-no', text: n }) : el('span', { class: 'lock', text: '🔒' }),
      stars ? el('span', { class: 'stage-stars', text: starText(stars) }) : null);
    b.addEventListener('click', () => {
      if (!open) {
        sound('fail');
        toast(mode.bonus ? '本編をもっとクリアすると開きます' : '前の面をクリアすると開きます');
        return;
      }
      sound('tap');
      showPlay(mode, n);
    });
    grid.append(b);
  }
  const sub = mode.bonus
    ? `開放 ${unlockedCount(mode)}/${mode.count}　本編クリア合計 ${mainClearTotal()}`
    : `クリア ${save.clearedCount(mode.id, mode.count)}/${mode.count}　★ ${save.starTotal(mode.id, mode.count)}`;
  screen('stages-screen', header(mode.name, showModes), el('main', { class: 'scroll' }, el('p', { class: 'sub-info', text: sub }), grid));
}

// ---- プレイ ----
function showPlay(mode, n) {
  const puzzle = mode.generate(n);
  const reward = rewardFor(mode, n);
  let moves = 0;
  let ctrl = null;
  let finished = false;
  const movesEl = el('span', { class: 'moves', text: '0' });
  const parEl = el('div', { class: 'par-info' },
    el('span', {}, '手数 ', movesEl),
    el('span', { class: 'par', text: `★3：${puzzle.par}手以内` }));
  const note = el('div', { class: 'play-note' });
  const boardArea = el('div', { class: 'board-area' });
  const tools = el('div', { class: 'tools' });
  const resetBtn = el('button', { class: 'foot-btn', onclick: () => { sound('tap'); start(); } }, 'やり直し');
  const hintBtn = mode.hasHint ? el('button', { class: 'foot-btn', onclick: () => { sound('tap'); ctrl?.hint?.(); } }, 'ヒント') : null;
  const footer = el('footer', { class: 'play-foot' }, resetBtn, hintBtn, tools);
  const s = screen(`play-screen play-${mode.id}`,
    header(`${mode.name} ${n}`, () => showStages(mode)),
    parEl, note, boardArea, footer);

  const api = {
    rewardUrl: reward.url,
    sound,
    toast,
    move() {
      moves++;
      movesEl.textContent = moves;
    },
    setNote(t) { note.textContent = t; },
    addTool(label, cls = '') {
      const b = el('button', { class: `foot-btn ${cls}` }, label);
      tools.append(b);
      return b;
    },
    async clear() {
      if (finished) return;
      finished = true;
      const stars = starsFor(moves, puzzle.par);
      const first = save.recordClear(mode.id, n, stars);
      sound('clear');
      s.classList.add('cleared');
      await wait(250);
      await ctrl.reveal();
      showResult({ mode, n, stars, first, reward, moves, par: puzzle.par });
    },
  };

  function start() {
    ctrl?.destroy();
    boardArea.innerHTML = '';
    tools.innerHTML = '';
    note.textContent = '';
    moves = 0;
    movesEl.textContent = '0';
    finished = false;
    s.classList.remove('cleared');
    ctrl = mode.mount(boardArea, puzzle, api);
  }
  start();
  cleanup = () => ctrl?.destroy();
}

function showResult({ mode, n, stars, first, reward, moves, par }) {
  const nextN = n + 1;
  const hasNext = nextN <= mode.count && isUnlocked(mode, nextN);
  const img = el('img', { class: 'result-img', src: reward.url, alt: `報酬画像 No.${String(reward.no).padStart(3, '0')}` });
  img.addEventListener('click', () => openViewer([{ ...reward, mode, n }], 0));
  const overlay = el('div', { class: 'result-overlay' },
    el('div', { class: 'result-card' },
      el('p', { class: 'result-title', text: first ? '画像を手に入れた！' : 'クリア！' }),
      el('div', { class: 'result-stars', text: starText(stars) }),
      el('p', { class: 'result-moves', text: `${moves}手（★3は${par}手以内）` }),
      img,
      el('p', { class: 'result-no', text: `No.${String(reward.no).padStart(3, '0')}${first ? '' : '（獲得済み）'}` }),
      el('div', { class: 'result-btns' },
        hasNext ? el('button', { class: 'big-btn primary', onclick: () => { sound('tap'); showPlay(mode, nextN); } }, '次へ') : null,
        el('button', { class: 'big-btn', onclick: () => { sound('tap'); showStages(mode); } }, 'ステージ選択へ'))));
  app.querySelector('.screen').append(overlay);
  requestAnimationFrame(() => overlay.classList.add('show'));
}

// ---- 設定 ----
function showSettings() {
  const soundBtn = el('button', { class: 'toggle', role: 'switch' });
  const renderSound = () => {
    const on = !!save.getSetting('sound');
    soundBtn.textContent = on ? 'オン' : 'オフ';
    soundBtn.setAttribute('aria-checked', on);
    soundBtn.classList.toggle('on', on);
  };
  soundBtn.addEventListener('click', () => {
    save.setSetting('sound', !save.getSetting('sound'));
    renderSound();
    sound('tap');
  });
  renderSound();
  const resetBtn = el('button', { class: 'big-btn danger', onclick: async () => {
    const ok = await confirmDialog('セーブデータを消去しますか？', 'クリア状況・★・獲得した画像がすべて消えます。元に戻せません。', '消去する');
    if (ok) {
      save.resetAll();
      toast('セーブデータを消去しました');
    }
  } }, 'セーブデータ消去');
  screen('settings-screen', header('設定', showTitle),
    el('main', { class: 'scroll settings' },
      el('div', { class: 'setting-row' }, el('span', { text: '効果音' }), soundBtn),
      el('div', { class: 'setting-row column' }, resetBtn)));
}

// ---- 共通の小物 ----
export function toast(msg) {
  document.querySelector('.toast')?.remove();
  const t = el('div', { class: 'toast', role: 'status', text: msg });
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.remove(), 300);
  }, 2200);
}

function confirmDialog(title, body, okLabel) {
  return new Promise((resolve) => {
    const close = (v) => {
      d.remove();
      resolve(v);
    };
    const d = el('div', { class: 'dialog-back', role: 'dialog', 'aria-modal': 'true' },
      el('div', { class: 'dialog' },
        el('p', { class: 'dialog-title', text: title }),
        el('p', { class: 'dialog-body', text: body }),
        el('div', { class: 'dialog-btns' },
          el('button', { class: 'big-btn', onclick: () => close(false) }, 'やめる'),
          el('button', { class: 'big-btn danger', onclick: () => close(true) }, okLabel))));
    document.body.append(d);
  });
}

export { showTitle, screen, header };

loadRewards().then(showTitle);
