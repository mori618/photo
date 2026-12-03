// ギャラリー（閲覧画面）
import { MODES } from './modes/index.js';
import * as save from './storage.js';
import { screen, header, rewardFor } from './main.js';
import { play as sound } from './sound.js';
import { el } from './ui.js';

let currentTab = 'all';

function allItems(modes) {
  const items = [];
  for (const m of modes) {
    for (let n = 1; n <= m.count; n++) {
      const got = save.isCleared(m.id, n);
      items.push({ mode: m, n, got, ...(got ? rewardFor(m, n) : { id: save.stageId(m.id, n), no: null }) });
    }
  }
  return items;
}

export function showGallery({ back, modes = MODES, title = 'ギャラリー' }) {
  if (!modes.some((m) => m.id === currentTab)) currentTab = 'all';
  const items = allItems(modes);
  const gotCount = items.filter((i) => i.got).length;
  const tabs = el('div', { class: 'tabs', role: 'tablist' });
  const grid = el('div', { class: 'gallery-grid' });
  const tabDefs = [{ id: 'all', label: 'すべて' }, ...modes.map((m) => ({ id: m.id, label: m.short }))];
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const img = e.target;
      img.src = img.dataset.src;
      io.unobserve(img);
    }
  }, { rootMargin: '200px' });

  function renderGrid() {
    grid.innerHTML = '';
    const list = items.filter((i) => currentTab === 'all' || i.mode.id === currentTab);
    const owned = list.filter((i) => i.got);
    list.forEach((it, idx) => {
      if (!it.got) {
        grid.append(el('div', { class: 'thumb unknown', 'aria-label': '未獲得' }, el('span', { text: '？' })));
        return;
      }
      const img = el('img', { alt: `No.${String(it.no).padStart(3, '0')}`, 'data-src': it.thumb || it.url });
      const b = el('button', { class: 'thumb', onclick: () => { sound('tap'); openViewer(owned, owned.indexOf(it)); } }, img,
        el('span', { class: 'thumb-no', text: String(it.no).padStart(3, '0') }));
      grid.append(b);
      io.observe(img);
    });
    tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', b.dataset.id === currentTab));
  }

  for (const t of tabDefs) {
    const count = t.id === 'all' ? `${gotCount}` : `${items.filter((i) => i.mode.id === t.id && i.got).length}`;
    tabs.append(el('button', { role: 'tab', 'data-id': t.id, onclick: () => { currentTab = t.id; sound('tap'); renderGrid(); } }, t.label, el('small', { text: count })));
  }
  screen('gallery-screen',
    header(title, () => { io.disconnect(); back(); }, el('span', { class: 'got-count', text: `${gotCount}/${items.length}` })),
    tabs,
    el('main', { class: 'scroll' }, grid));
  renderGrid();
}

// 全画面表示。左右スワイプ・前後ボタン・閉じるボタン
export function openViewer(list, index, onClose = () => {}) {
  if (!list.length) return;
  let i = index;
  const img = el('img', { class: 'viewer-img', alt: '' });
  const cap = el('div', { class: 'viewer-cap' });
  const prev = el('button', { class: 'viewer-nav prev', 'aria-label': '前の画像', onclick: (e) => { e.stopPropagation(); go(-1); } }, '‹');
  const next = el('button', { class: 'viewer-nav next', 'aria-label': '次の画像', onclick: (e) => { e.stopPropagation(); go(1); } }, '›');
  const close = el('button', { class: 'viewer-close', 'aria-label': '閉じる', onclick: () => done() }, '×');
  const v = el('div', { class: 'viewer', role: 'dialog', 'aria-modal': 'true' }, img, cap, prev, next, close);

  function render() {
    const it = list[i];
    img.src = it.url;
    img.alt = `No.${String(it.no).padStart(3, '0')}`;
    cap.textContent = `No.${String(it.no).padStart(3, '0')}　${it.mode ? `${it.mode.name} ${it.n}` : ''}　(${i + 1}/${list.length})`;
    prev.disabled = i === 0;
    next.disabled = i === list.length - 1;
    prev.hidden = next.hidden = list.length < 2;
  }
  function go(d) {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    i = j;
    sound('tap');
    render();
  }
  function done() {
    document.removeEventListener('keydown', onKey);
    v.remove();
    onClose();
  }
  function onKey(e) {
    if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'Escape') done();
  }
  // スワイプ
  let sx = null, sy = 0;
  v.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; });
  v.addEventListener('pointerup', (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
  });
  document.addEventListener('keydown', onKey);
  document.body.append(v);
  render();
}
