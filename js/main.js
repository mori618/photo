// 画面遷移・セーブまわり
import { MODES, MAIN_MODES, URA_MODES, globalNo } from './modes/index.js';
import * as save from './storage.js';
import { loadRewards, rewardUrl, rewardThumb } from './rewards.js';
import { play as sound } from './sound.js';
import { el, wait, starText } from './ui.js';
import { showGallery, openViewer } from './gallery.js';
import * as cloud from './cloud.js';
import { TITLE_SLIDES, TITLE_POLAROIDS, MODE_COVER } from './decor.js';

export const GAME_TITLE = 'フォト・パズル・コレクション';
const app = document.getElementById('app');
let cleanup = null;
let current = null; // 再描画用：いま表示している画面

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

const pad3 = (n) => String(n).padStart(3, '0');
// CSS 変数に入れる画像は絶対URLにする（相対だと css/ からの位置になってしまう）
const abs = (u) => new URL(u, document.baseURI).href;

// ---- 進行状況 ----
export function unlockedCount(mode) {
  let n = 1;
  while (n < mode.count && save.isCleared(mode.id, n)) n++;
  return n;
}

const isUnlocked = (mode, n) => n === 1 || save.isCleared(mode.id, n - 1) || save.isCleared(mode.id, n);

export function rewardFor(mode, n) {
  const id = save.stageId(mode.id, n);
  const no = globalNo(mode.id, n);
  return { id, no, url: rewardUrl(id, mode.name, no), thumb: rewardThumb(id, mode.name, no) };
}

export function starsFor(moves, par) {
  if (moves <= par) return 3;
  if (moves <= Math.ceil(par * 1.5) + 1) return 2;
  return 1;
}

// ---- アカウント表示 ----
function accountChip() {
  if (!cloud.cloudEnabled) return el('div', { class: 'account-chip guest' }, el('span', { class: 'dot' }), 'ゲストでプレイ中');
  const u = cloud.getUser();
  if (!u) {
    return el('button', { class: 'account-chip guest', onclick: () => { sound('tap'); showSettings(); } },
      el('span', { class: 'dot' }), 'ゲスト', el('span', { class: 'chip-action', text: 'Googleでログイン' }));
  }
  const st = cloud.getStatus();
  const label = st === 'syncing' ? '同期中…' : st === 'error' ? '同期エラー' : 'クラウド保存中';
  return el('button', { class: `account-chip signed ${st}`, onclick: () => { sound('tap'); showSettings(); } },
    u.picture ? el('img', { class: 'avatar', src: u.picture, alt: '', referrerpolicy: 'no-referrer' }) : el('span', { class: 'dot' }),
    el('span', { class: 'chip-name', text: u.name || 'ログイン中' }),
    el('span', { class: 'chip-action', text: label }));
}

// ---- タイトル ----
function showTitle() {
  current = showTitle;
  const total = MAIN_MODES.reduce((s, m) => s + m.count, 0);
  const got = MAIN_MODES.reduce((s, m) => s + save.clearedCount(m.id, m.count), 0);
  const slides = el('div', { class: 'title-slides', 'aria-hidden': 'true' },
    TITLE_SLIDES.map((src, i) => el('div', { class: 'slide-bg', style: `background-image:url("${src}");animation-delay:${i * 5}s` })));
  slides.style.setProperty('--n', TITLE_SLIDES.length);
  const polaroids = el('div', { class: 'polaroids', 'aria-hidden': 'true' },
    TITLE_POLAROIDS.map((src, i) => el('div', { class: `polaroid p${i}` }, el('img', { src, alt: '' }))));
  screen('title-screen',
    slides,
    el('div', { class: 'title-top' }, accountChip()),
    el('div', { class: 'title-art' },
      polaroids,
      el('div', { class: 'title-logo' },
        el('span', { class: 'logo-main', text: 'フォト・パズル' }),
        el('span', { class: 'title-sub', text: 'コレクション' })),
      el('div', { class: 'title-progress' },
        el('div', { class: 'progress-bar' }, el('i', { style: `width:${(got / total) * 100}%` })),
        el('p', { class: 'title-count' }, '獲得した写真 ', el('b', { text: got }), ` / ${total}`))),
    el('nav', { class: 'title-menu' },
      el('button', { class: 'big-btn primary', onclick: () => { sound('tap'); showModes(); } }, 'はじめる'),
      el('div', { class: 'menu-row' },
        el('button', { class: 'big-btn', onclick: () => { sound('tap'); showGallery({ back: showTitle, modes: MAIN_MODES }); } }, 'ギャラリー'),
        el('button', { class: 'big-btn', onclick: () => { sound('tap'); showSettings(); } }, '設定'))));
}

// ---- モード選択 ----
function showModes() {
  current = showModes;
  const list = el('div', { class: 'mode-list' });
  for (const m of MAIN_MODES) {
    const cleared = save.clearedCount(m.id, m.count);
    const stars = save.starTotal(m.id, m.count);
    const info = [
      el('span', { class: 'mode-stat', text: `クリア ${cleared}/${m.count}` }),
      el('span', { class: 'mode-stat star', text: `★ ${stars}/${m.count * 3}` }),
    ];
    const card = el('button', { class: `mode-card mode-${m.id}`, style: `--cover:url("${abs(MODE_COVER[m.id])}")`, onclick: () => {
      sound('tap');
      showStages(m);
    } },
    el('div', { class: 'mode-icon', 'aria-hidden': 'true' }),
    el('div', { class: 'mode-body' },
      el('div', { class: 'mode-name' }, m.name),
      el('div', { class: 'mode-desc', text: m.desc }),
      el('div', { class: 'mode-stats' }, info),
      el('div', { class: 'mode-progress' }, el('i', { style: `width:${(cleared / m.count) * 100}%` }))),
  );
    list.append(card);
  }
  const uraCleared = URA_MODES.reduce((s, m) => s + save.clearedCount(m.id, m.count), 0);
  const uraTotal = URA_MODES.reduce((s, m) => s + m.count, 0);
  list.append(el('button', { class: 'mode-card ura-card', onclick: () => { sound('tap'); enterUra(); } },
    el('div', { class: 'ura-badge', text: 'R-18' }),
    el('div', { class: 'mode-body' },
      el('div', { class: 'mode-name' }, '裏ステージ'),
      el('div', { class: 'mode-desc', text: '18歳以上の方向け・スライドパズル 20面×3' }),
      el('div', { class: 'mode-stats' }, el('span', { class: 'mode-stat', text: `クリア ${uraCleared}/${uraTotal}` })),
      el('div', { class: 'mode-progress' }, el('i', { style: `width:${(uraCleared / uraTotal) * 100}%` })))));
  screen('modes-screen', header('モード選択', showTitle), el('main', { class: 'scroll' }, list));
}

// ---- 裏ステージ（R-18） ----
let uraConfirmed = false; // このページを開いている間は1回確認すればよい

async function enterUra() {
  if (!uraConfirmed) {
    const ok = await confirmDialog(
      '🔞 ここから先は R-18 です',
      'この先には18歳未満の方に適さない表現を含む写真があります。\nあなたは18歳以上ですか？',
      '18歳以上なので進む',
      { cancelLabel: '18歳未満・戻る', okClass: 'ura-ok' });
    if (!ok) return;
    uraConfirmed = true;
  }
  showUra();
}

function showUra() {
  current = showUra;
  const list = el('div', { class: 'mode-list' });
  for (const m of URA_MODES) {
    const cleared = save.clearedCount(m.id, m.count);
    const stars = save.starTotal(m.id, m.count);
    list.append(el('button', { class: `mode-card ura-set mode-${m.id}`, onclick: () => { sound('tap'); showStages(m); } },
      el('div', { class: 'ura-badge small', text: 'R-18' }),
      el('div', { class: 'mode-body' },
        el('div', { class: 'mode-name' }, m.name),
        el('div', { class: 'mode-desc', text: m.desc }),
        el('div', { class: 'mode-stats' },
          el('span', { class: 'mode-stat', text: `クリア ${cleared}/${m.count}` }),
          el('span', { class: 'mode-stat star', text: `★ ${stars}/${m.count * 3}` })),
        el('div', { class: 'mode-progress' }, el('i', { style: `width:${(cleared / m.count) * 100}%` })))));
  }
  list.append(el('button', { class: 'big-btn', onclick: () => { sound('tap'); showGallery({ back: showUra, modes: URA_MODES, title: '裏ギャラリー' }); } }, '裏ギャラリー'));
  screen('modes-screen ura-screen', header('裏ステージ R-18', showModes),
    el('main', { class: 'scroll' }, el('p', { class: 'ura-note', text: '18歳以上の方向けのステージです。人前で開かないようご注意ください。' }), list));
}

// ---- ステージ選択 ----
function showStages(mode) {
  current = () => showStages(mode);
  const grid = el('div', { class: 'stage-grid' });
  for (let n = 1; n <= mode.count; n++) {
    const open = isUnlocked(mode, n);
    const stars = save.getStars(mode.id, n);
    const style = stars ? `--thumb:url("${abs(rewardFor(mode, n).thumb)}")` : null;
    const b = el('button', { class: `stage-btn${open ? '' : ' locked'}${stars ? ' cleared' : ''}`, style, 'aria-label': `${n}面` },
      open ? el('span', { class: 'stage-no', text: n }) : el('span', { class: 'lock', text: '🔒' }),
      stars ? el('span', { class: 'stage-stars', text: starText(stars) }) : null);
    b.addEventListener('click', () => {
      if (!open) {
        sound('fail');
        toast('前の面をクリアすると開きます');
        return;
      }
      sound('tap');
      showPlay(mode, n);
    });
    grid.append(b);
  }
  const sub = `クリア ${save.clearedCount(mode.id, mode.count)}/${mode.count}　★ ${save.starTotal(mode.id, mode.count)}`;
  const hero = el('div', { class: `stage-hero${MODE_COVER[mode.id] ? '' : ' no-cover'}`, style: MODE_COVER[mode.id] ? `--cover:url("${abs(MODE_COVER[mode.id])}")` : null },
    el('div', { class: 'hero-name', text: mode.name }),
    el('div', { class: 'hero-sub', text: sub }));
  screen(`stages-screen mode-${mode.id}${mode.ura ? ' ura-screen' : ''}`, header(mode.name, mode.ura ? showUra : showModes), el('main', { class: 'scroll' }, hero, grid));
}

// ---- プレイ ----
function showPlay(mode, n) {
  current = null;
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
    el('div', { class: 'play-bg', style: `background-image:url("${MODE_COVER[mode.id] || reward.url}")`, 'aria-hidden': 'true' }),
    header(`${mode.name} ${n}`, () => showStages(mode)),
    parEl, note, boardArea, footer);

  const api = {
    rewardUrl: reward.url,
    sound,
    toast,
    move() {
      moves++;
      movesEl.textContent = moves;
      movesEl.classList.remove('bump');
      void movesEl.offsetWidth;
      movesEl.classList.add('bump');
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

function confetti(host) {
  const colors = ['#ff6f9f', '#ffd34d', '#7cc4ff', '#9b6bff', '#7dffb5'];
  const box = el('div', { class: 'confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < 40; i++) {
    const p = el('i');
    p.style.left = `${Math.random() * 100}%`;
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = `${Math.random() * 0.6}s`;
    p.style.animationDuration = `${1.6 + Math.random() * 1.4}s`;
    p.style.setProperty('--dx', `${(Math.random() - 0.5) * 120}px`);
    p.style.setProperty('--r', `${Math.random() * 720}deg`);
    box.append(p);
  }
  host.append(box);
  setTimeout(() => box.remove(), 3600);
}

function showResult({ mode, n, stars, first, reward, moves, par }) {
  const nextN = n + 1;
  const hasNext = nextN <= mode.count && isUnlocked(mode, nextN);
  const img = el('img', { class: 'result-img', src: reward.url, alt: `報酬画像 No.${pad3(reward.no)}` });
  const frame = el('button', { class: 'result-photo', 'aria-label': '大きく表示', onclick: () => openViewer([{ ...reward, mode, n }], 0) },
    img, el('span', { class: 'photo-cap', text: `No.${pad3(reward.no)}` }), first ? el('span', { class: 'new-badge', text: 'NEW' }) : null);
  const starsEl = el('div', { class: 'result-stars' },
    [0, 1, 2].map((i) => el('span', { class: i < stars ? 'on' : '', style: `animation-delay:${0.25 + i * 0.18}s`, text: '★' })));
  const overlay = el('div', { class: 'result-overlay' },
    el('div', { class: 'result-card' },
      el('p', { class: 'result-title', text: first ? '写真を手に入れた！' : 'クリア！' }),
      starsEl,
      el('p', { class: 'result-moves', text: `${moves}手（★3は${par}手以内）` }),
      frame,
      first ? null : el('p', { class: 'result-no', text: '（獲得済み）' }),
      el('div', { class: 'result-btns' },
        hasNext ? el('button', { class: 'big-btn primary', onclick: () => { sound('tap'); showPlay(mode, nextN); } }, '次へ') : null,
        el('button', { class: 'big-btn', onclick: () => { sound('tap'); showStages(mode); } }, 'ステージ選択へ'))));
  const host = app.querySelector('.screen');
  host.append(overlay);
  if (first) confetti(host);
  requestAnimationFrame(() => overlay.classList.add('show'));
}

// ---- 設定 ----
function showSettings() {
  current = showSettings;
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
    const msg = cloud.getUser()
      ? 'この端末とクラウドのクリア状況・★・獲得した写真がすべて消えます。元に戻せません。'
      : 'クリア状況・★・獲得した写真がすべて消えます。元に戻せません。';
    const ok = await confirmDialog('セーブデータを消去しますか？', msg, '消去する');
    if (ok) {
      save.resetAll();
      await cloud.overwriteCloud();
      toast('セーブデータを消去しました');
    }
  } }, 'セーブデータ消去');

  screen('settings-screen', header('設定', showTitle),
    el('main', { class: 'scroll settings' },
      accountSection(),
      el('div', { class: 'setting-row' }, el('span', { text: '効果音' }), soundBtn),
      backupSection(),
      el('div', { class: 'setting-row column' }, resetBtn)));
}

function accountSection() {
  const box = el('section', { class: 'setting-card' }, el('h2', { text: 'セーブデータの保存先' }));
  if (!cloud.cloudEnabled) {
    box.append(el('p', { class: 'setting-help', text: 'いまはこの端末の中に保存しています（Googleログインはサーバーに公開したときだけ使えます）。' }));
    return box;
  }
  const u = cloud.getUser();
  if (!u) {
    const holder = el('div', { class: 'gsi-holder' }, el('span', { class: 'setting-help', text: 'ログインボタンを読み込み中…' }));
    box.append(
      el('p', { class: 'setting-help', text: 'ゲストのままでも遊べます（この端末に保存）。Googleでログインすると、クラウドにも保存されて別の端末でも同じデータで遊べます。いまの進み具合はそのまま引き継がれます。' }),
      holder);
    requestAnimationFrame(() => cloud.renderSignInButton(holder, () => toast('ログインできませんでした')));
  } else {
    const st = cloud.getStatus();
    box.append(
      el('div', { class: 'account-row' },
        u.picture ? el('img', { class: 'avatar big', src: u.picture, alt: '', referrerpolicy: 'no-referrer' }) : null,
        el('div', {},
          el('div', { class: 'account-name', text: u.name || 'ログイン中' }),
          el('div', { class: `sync-state ${st}`, text: st === 'syncing' ? '同期中…' : st === 'error' ? '同期できませんでした（通信を確認してください）' : 'クラウドに保存済み' }))),
      el('button', { class: 'big-btn', onclick: async () => {
        sound('tap');
        await cloud.signOut();
        toast('ログアウトしました（この端末のデータは残ります）');
      } }, 'ログアウト'));
  }
  return box;
}

function backupSection() {
  const out = el('textarea', { class: 'code-box', readonly: true, rows: 3, hidden: true, 'aria-label': '引き継ぎコード' });
  const input = el('textarea', { class: 'code-box', rows: 3, hidden: true, placeholder: 'ここに引き継ぎコードを貼り付け', 'aria-label': '引き継ぎコードを入力' });
  let applyBtn = null;
  return el('section', { class: 'setting-card' },
    el('h2', { text: '引き継ぎコード' }),
    el('p', { class: 'setting-help', text: 'ログインしなくても、コードを控えておけば別の端末やブラウザにクリア状況を移せます。' }),
    el('div', { class: 'btn-row' },
      el('button', { class: 'big-btn small', onclick: async () => {
        out.value = save.exportCode();
        out.hidden = false;
        out.select();
        try {
          await navigator.clipboard.writeText(out.value);
          toast('コードをコピーしました');
        } catch {
          toast('コードを表示しました。長押しでコピーしてください');
        }
      } }, 'コードを発行'),
      el('button', { class: 'big-btn small', onclick: () => {
        input.hidden = !input.hidden;
        applyBtn.hidden = input.hidden;
      } }, 'コードを入力')),
    out,
    input,
    (applyBtn = el('button', { class: 'big-btn primary small', hidden: true, onclick: () => {
      if (save.importCode(input.value)) {
        toast('引き継ぎました');
        input.value = '';
      } else {
        toast('コードが正しくありません');
      }
    } }, '引き継ぐ')));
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
  }, 2400);
}

function confirmDialog(title, body, okLabel, { cancelLabel = 'やめる', okClass = 'danger' } = {}) {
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
          el('button', { class: 'big-btn', onclick: () => close(false) }, cancelLabel),
          el('button', { class: `big-btn ${okClass}`, onclick: () => close(true) }, okLabel))));
    document.body.append(d);
  });
}

export { showTitle, screen, header };

// ログイン状態やクラウドから届いたデータが変わったら、メニュー系の画面を描き直す（プレイ中は触らない）
cloud.onCloudChange(() => current?.());
save.subscribe((reason) => {
  if (reason === 'cloud' || reason === 'import') current?.();
});

loadRewards().then(() => {
  showTitle();
  save.requestPersist();
  cloud.initCloud();
});
