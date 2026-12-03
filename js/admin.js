// 写真の管理ページ（admin.html）
// ブラウザだけで、報酬写真の追加・割り当て・入れ替えを行い、GitHub に直接保存する。
// 保存は GitHub API（Git Data API）で 1 回のコミットにまとめる。GitHub Pages が自動で公開する。
import { MODES } from './modes/index.js';
import { el } from './ui.js';

const OWNER = 'mori618';
const REPO = 'photo';
const BRANCH = 'main';
const GH = 'https://api.github.com';
const TOKEN_KEY = 'photoAdmin.token';
const REWARDS_PATH = 'data/rewards.json';
const IMG_W = 720;
const THUMB_W = 240;

const root = document.getElementById('admin');

let token = readToken();
let rewards = []; // [{id,no,image,thumb}]
let savedJson = ''; // 最後に読み込んだ／保存した rewards.json
let repoImages = []; // リポジトリにある assets/rewards/*.jpg
let loadedRewardsSha = null;
const pending = new Map(); // 新しく追加したファイル path -> Blob
const localUrls = new Map(); // path -> objectURL（まだ公開されていない画像を表示するため）
const deletions = new Set(); // 削除する画像 path
let tab = MODES[0].id;
let selected = null; // { kind: 'stage', id } | { kind: 'pool', path }
let busy = false;
let message = '';

function readToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
}
function writeToken(t) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {}
}

// ---------- GitHub API ----------
async function gh(path, opts = {}) {
  const res = await fetch(`${GH}${path}`, {
    ...opts,
    headers: {
      accept: opts.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'x-github-api-version': '2022-11-28',
      ...(opts.body ? { 'content-type': 'application/json' } : {}),
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`GitHub ${res.status}: ${text.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }
  return opts.raw ? res.text() : res.json();
}

async function loadFromGitHub() {
  const ref = await gh(`/repos/${OWNER}/${REPO}/git/ref/heads/${BRANCH}`);
  const commit = await gh(`/repos/${OWNER}/${REPO}/git/commits/${ref.object.sha}`);
  const tree = await gh(`/repos/${OWNER}/${REPO}/git/trees/${commit.tree.sha}?recursive=1`);
  repoImages = tree.tree.filter((t) => t.type === 'blob' && /^assets\/rewards\/[^/]+\.jpg$/.test(t.path)).map((t) => t.path);
  loadedRewardsSha = tree.tree.find((t) => t.path === REWARDS_PATH)?.sha || null;
  const json = await gh(`/repos/${OWNER}/${REPO}/contents/${REWARDS_PATH}?ref=${BRANCH}`, { raw: true });
  setRewards(JSON.parse(json));
}

async function loadReadOnly() {
  const res = await fetch(`${REWARDS_PATH}?t=${Date.now()}`);
  setRewards(await res.json());
  repoImages = [...new Set(rewards.map((r) => r.image).filter(Boolean))];
}

function setRewards(list) {
  rewards = list.map((r) => ({ id: r.id, no: r.no, image: r.image || null, thumb: r.thumb || null }));
  savedJson = serialize();
}

function serialize() {
  return '[\n' + rewards.map((r) => '  ' + JSON.stringify(r)).join(',\n') + '\n]\n';
}

const dirty = () => serialize() !== savedJson || pending.size > 0 || deletions.size > 0;
const thumbOf = (image) => image.replace('assets/rewards/', 'assets/thumbs/');
const srcOf = (path) => localUrls.get(path) || path;

// 割り当てられていない写真（＝プール）
function poolImages() {
  const used = new Set(rewards.map((r) => r.image).filter(Boolean));
  const all = [...repoImages, ...pending.keys()].filter((p) => p.startsWith('assets/rewards/'));
  return [...new Set(all)].filter((p) => !used.has(p) && !deletions.has(p));
}

// ---------- 画像の変換 ----------
async function resize(file, width, quality) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const w = Math.min(width, bmp.width);
  const h = Math.round((bmp.height * w) / bmp.width);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', quality));
}

let seq = 0;
async function addFiles(files) {
  const added = [];
  for (const f of files) {
    if (!f.type.startsWith('image/')) continue;
    try {
      const big = await resize(f, IMG_W, 0.82);
      const small = await resize(f, THUMB_W, 0.72);
      const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
      const name = `u${stamp}-${String(++seq).padStart(3, '0')}.jpg`;
      const img = `assets/rewards/${name}`;
      for (const [path, blob] of [[img, big], [thumbOf(img), small]]) {
        pending.set(path, blob);
        localUrls.set(path, URL.createObjectURL(blob));
      }
      added.push(img);
    } catch (e) {
      console.warn(e);
      toast(`${f.name} を読み込めませんでした`);
    }
  }
  return added;
}

// ---------- 操作 ----------
function assign(id, image) {
  const r = rewards.find((x) => x.id === id);
  r.image = image;
  r.thumb = image ? thumbOf(image) : null;
}

function swap(a, b) {
  const ra = rewards.find((x) => x.id === a), rb = rewards.find((x) => x.id === b);
  [ra.image, rb.image] = [rb.image, ra.image];
  [ra.thumb, rb.thumb] = [rb.thumb, ra.thumb];
}

function tapStage(id) {
  if (busy) return;
  if (selected?.kind === 'pool') {
    assign(id, selected.path);
    selected = null;
  } else if (selected?.kind === 'stage' && selected.id === id) {
    selected = null;
  } else {
    selected = { kind: 'stage', id }; // 別の面をタップしたら選び直し
  }
  render();
}

// 選んだ面の写真を、フォルダから選んだ写真に差し替える。前の写真は「割り当てていない写真」に残る
async function replaceFromFile(id, file) {
  if (!file) return;
  busy = true;
  message = '写真を読み込んでいます…';
  render();
  const [path] = await addFiles([file]);
  busy = false;
  if (path) {
    assign(id, path);
    message = `${stageName(id)} の写真を差し替えました（前の写真は「割り当てていない写真」にあります）`;
  } else {
    message = '';
  }
  render();
}

function tapPool(path) {
  if (busy) return;
  if (selected?.kind === 'stage') {
    assign(selected.id, path);
    selected = null;
  } else if (selected?.kind === 'pool' && selected.path === path) {
    selected = null;
  } else {
    selected = { kind: 'pool', path };
  }
  render();
}

function removePool(path) {
  if (pending.has(path)) {
    for (const p of [path, thumbOf(path)]) {
      pending.delete(p);
      URL.revokeObjectURL(localUrls.get(p));
      localUrls.delete(p);
    }
  } else {
    deletions.add(path);
  }
  if (selected?.path === path) selected = null;
  render();
}

// ---------- 保存（1回のコミット） ----------
async function blobToBase64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

async function save() {
  if (!token || busy || !dirty()) return;
  busy = true;
  message = '保存しています…';
  render();
  try {
    const ref = await gh(`/repos/${OWNER}/${REPO}/git/ref/heads/${BRANCH}`);
    const headSha = ref.object.sha;
    const head = await gh(`/repos/${OWNER}/${REPO}/git/commits/${headSha}`);
    const headTree = await gh(`/repos/${OWNER}/${REPO}/git/trees/${head.tree.sha}?recursive=1`);
    const currentSha = headTree.tree.find((t) => t.path === REWARDS_PATH)?.sha || null;
    if (loadedRewardsSha && currentSha !== loadedRewardsSha) {
      throw Object.assign(new Error('conflict'), { conflict: true });
    }
    const existing = new Set(headTree.tree.map((t) => t.path));
    const entries = [];
    let done = 0;
    for (const [path, blob] of pending) {
      message = `写真をアップロード中… ${++done}/${pending.size}`;
      render();
      const b = await gh(`/repos/${OWNER}/${REPO}/git/blobs`, {
        method: 'POST',
        body: JSON.stringify({ content: await blobToBase64(blob), encoding: 'base64' }),
      });
      entries.push({ path, mode: '100644', type: 'blob', sha: b.sha });
    }
    const used = new Set(rewards.map((r) => r.image).filter(Boolean));
    for (const path of deletions) {
      if (used.has(path)) continue;
      for (const p of [path, thumbOf(path)]) if (existing.has(p)) entries.push({ path: p, mode: '100644', type: 'blob', sha: null });
    }
    const json = serialize();
    entries.push({ path: REWARDS_PATH, mode: '100644', type: 'blob', content: json });
    const tree = await gh(`/repos/${OWNER}/${REPO}/git/trees`, {
      method: 'POST',
      body: JSON.stringify({ base_tree: head.tree.sha, tree: entries }),
    });
    const commit = await gh(`/repos/${OWNER}/${REPO}/git/commits`, {
      method: 'POST',
      body: JSON.stringify({ message: '写真の設定を更新（管理ページから）', tree: tree.sha, parents: [headSha] }),
    });
    await gh(`/repos/${OWNER}/${REPO}/git/refs/heads/${BRANCH}`, {
      method: 'PATCH',
      body: JSON.stringify({ sha: commit.sha }),
    });
    const newTree = await gh(`/repos/${OWNER}/${REPO}/git/trees/${tree.sha}?recursive=1`);
    loadedRewardsSha = newTree.tree.find((t) => t.path === REWARDS_PATH)?.sha || null;
    repoImages = newTree.tree.filter((t) => t.type === 'blob' && /^assets\/rewards\/[^/]+\.jpg$/.test(t.path)).map((t) => t.path);
    savedJson = json;
    pending.clear(); // localUrls は公開されるまでの表示用に残す
    deletions.clear();
    message = '保存しました。1〜2分でゲームに反映されます。';
  } catch (e) {
    console.error(e);
    if (e.conflict) message = '別の場所で写真の設定が変わっています。ページを読み込み直してからやり直してください。';
    else if (e.status === 401) message = 'トークンが正しくないか、期限切れです。';
    else if (e.status === 403 || e.status === 404) message = 'トークンにこのリポジトリへの書き込み権限がありません（Contents: Read and write が必要）。';
    else message = `保存できませんでした（${e.message}）`;
  }
  busy = false;
  render();
}

// ---------- 画面 ----------
function stageName(id) {
  const [m, n] = id.split('-');
  return `${MODES.find((x) => x.id === m)?.short || m} ${Number(n)}`;
}

function toast(msg) {
  document.querySelector('.toast')?.remove();
  const t = el('div', { class: 'toast', role: 'status', text: msg });
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.remove(), 300);
  }, 2400);
}

function dropTarget(node, onDrop) {
  node.addEventListener('dragover', (e) => {
    e.preventDefault();
    node.classList.add('drop-over');
  });
  node.addEventListener('dragleave', () => node.classList.remove('drop-over'));
  node.addEventListener('drop', async (e) => {
    e.preventDefault();
    node.classList.remove('drop-over');
    if (busy) return;
    const files = [...(e.dataTransfer.files || [])];
    if (files.length) {
      const added = await addFiles(files);
      onDrop({ files: added });
    } else {
      const data = e.dataTransfer.getData('text/plain');
      if (data) onDrop({ data });
    }
  });
}

function tokenSection() {
  const input = el('input', { type: 'password', class: 'admin-input', placeholder: 'github_pat_...', autocomplete: 'off', value: token });
  const box = el('details', { class: 'admin-card token-card', open: !token || null },
    el('summary', {}, token ? 'GitHub トークン（設定済み）' : 'GitHub トークンを設定'),
    el('p', { class: 'setting-help' },
      '保存には、このリポジトリ（', el('b', { text: `${OWNER}/${REPO}` }), '）への書き込み権限がある GitHub のトークンが必要です。作り方は docs/ADMIN.md を見てください。トークンはこの端末のブラウザにだけ保存されます。'),
    el('div', { class: 'btn-row' }, input,
      el('button', { class: 'big-btn small primary', onclick: () => {
        token = input.value.trim();
        writeToken(token);
        start();
      } }, '保存'),
      token ? el('button', { class: 'big-btn small', onclick: () => {
        token = '';
        writeToken('');
        start();
      } }, '削除') : null));
  return box;
}

function stageCard(r, mode, n) {
  const isSel = selected?.kind === 'stage' && selected.id === r.id;
  const card = el('button', {
    class: `admin-stage${isSel ? ' selected' : ''}${r.image ? '' : ' empty'}`,
    draggable: r.image ? 'true' : null,
    title: r.image || '仮画像',
    onclick: () => tapStage(r.id),
  },
  r.thumb ? el('img', { src: srcOf(r.thumb), alt: '', loading: 'lazy' }) : el('span', { class: 'empty-mark', text: '仮' }),
  el('span', { class: 'stage-label', text: `${mode.short} ${n}` }),
  el('span', { class: 'no-label', text: `No.${String(r.no).padStart(3, '0')}` }));
  card.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', `stage:${r.id}`));
  dropTarget(card, ({ files, data }) => {
    if (files?.length) assign(r.id, files[0]);
    else if (data?.startsWith('stage:')) swap(data.slice(6), r.id);
    else if (data?.startsWith('pool:')) assign(r.id, data.slice(5));
    selected = null;
    render();
  });
  return card;
}

function poolSection() {
  const pool = poolImages();
  const fileInput = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  fileInput.addEventListener('change', async () => {
    busy = true;
    message = '写真を読み込んでいます…';
    render();
    const added = await addFiles([...fileInput.files]);
    busy = false;
    message = `${added.length} 枚を「割り当てていない写真」に追加しました。`;
    render();
  });
  const grid = el('div', { class: 'pool-grid' });
  for (const path of pool) {
    const isSel = selected?.kind === 'pool' && selected.path === path;
    const item = el('div', { class: `pool-item${isSel ? ' selected' : ''}${pending.has(path) ? ' new' : ''}` },
      el('button', { class: 'pool-pick', draggable: 'true', onclick: () => tapPool(path), title: path },
        el('img', { src: srcOf(thumbOf(path)), alt: '', loading: 'lazy' })),
      el('button', { class: 'pool-del', 'aria-label': 'この写真を削除', onclick: () => removePool(path) }, '×'));
    item.querySelector('.pool-pick').addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', `pool:${path}`));
    grid.append(item);
  }
  const section = el('section', { class: 'admin-card pool-card' },
    el('div', { class: 'pool-head' },
      el('h2', { text: `割り当てていない写真（${pool.length}）` }),
      el('button', { class: 'big-btn small primary', onclick: () => fileInput.click(), disabled: busy || null }, '＋ 写真を追加'),
      fileInput),
    pool.length ? grid : el('p', { class: 'setting-help', text: '写真を追加するか、面から外した写真がここに並びます。ここにファイルをドロップしても追加できます。' }));
  dropTarget(section, () => render());
  return section;
}

function render() {
  const scrollY = window.scrollY;
  const mode = MODES.find((m) => m.id === tab);
  const list = rewards.filter((r) => r.id.startsWith(mode.id + '-'));
  const sel = selected?.kind === 'stage' ? rewards.find((r) => r.id === selected.id) : null;
  const filled = rewards.filter((r) => r.image).length;

  const tabs = el('div', { class: 'tabs admin-tabs', role: 'tablist' },
    MODES.map((m) => el('button', {
      role: 'tab',
      'aria-selected': String(m.id === tab),
      onclick: () => { tab = m.id; render(); },
    }, m.short, el('small', { text: `${rewards.filter((r) => r.id.startsWith(m.id + '-') && r.image).length}/${m.count}` }))));

  const help = selected?.kind === 'pool'
    ? '割り当てたい面をタップしてください（もう一度写真をタップで解除）'
    : sel
      ? `${stageName(sel.id)} を選択中：「フォルダから選んで差し替え」か、下の写真をタップで差し替え`
      : '差し替えたい面をタップして選んでください。PCでは面どうしのドラッグで入れ替えもできます。';

  const picker = el('input', { type: 'file', accept: 'image/*', hidden: true });
  if (sel) picker.addEventListener('change', () => replaceFromFile(sel.id, picker.files[0]));
  const actions = sel ? el('div', { class: 'sel-actions' },
    el('div', { class: 'sel-preview' },
      sel.thumb ? el('img', { src: srcOf(sel.thumb), alt: '' }) : el('span', { text: '仮' }),
      el('b', { text: stageName(sel.id) })),
    el('button', { class: 'big-btn primary pick-btn', disabled: busy || null, onclick: () => picker.click() }, '📁 フォルダから選んで差し替え'),
    picker,
    sel.image ? el('button', { class: 'big-btn small', onclick: () => window.open(srcOf(sel.image), '_blank') }, '大きく見る') : null,
    sel.image ? el('button', { class: 'big-btn small danger', onclick: () => { assign(sel.id, null); selected = null; render(); } }, '外す（仮画像にする）') : null,
    el('button', { class: 'big-btn small', onclick: () => { selected = null; render(); } }, '選択をやめる')) : null;

  const grid = el('div', { class: 'admin-grid' }, list.map((r, i) => stageCard(r, mode, i + 1)));

  const bar = el('div', { class: 'admin-bar' },
    el('div', { class: 'bar-msg', text: message || (dirty() ? '保存していない変更があります' : token ? '変更はありません' : '閲覧のみ（トークン未設定）') }),
    el('button', { class: 'big-btn small', disabled: busy || !dirty() || null, onclick: () => {
      if (confirm('保存していない変更をすべて取り消しますか？')) start();
    } }, '取り消し'),
    el('button', { class: 'big-btn small primary', disabled: busy || !dirty() || !token || null, onclick: save }, '保存して公開'));

  root.replaceChildren(
    el('header', { class: 'bar' },
      el('a', { class: 'back-btn', href: './' }, '← ゲーム'),
      el('h1', { class: 'bar-title', text: '写真の管理' }),
      el('div', { class: 'bar-right', text: `${filled}/${rewards.length}` })),
    el('main', { class: 'admin-main' },
      tokenSection(),
      tabs,
      el('p', { class: 'setting-help admin-help', text: help }),
      actions,
      grid,
      poolSection()),
    bar);
  window.scrollTo(0, scrollY);
}

async function start() {
  pending.clear();
  deletions.clear();
  selected = null;
  message = '読み込み中…';
  render();
  try {
    if (token) await loadFromGitHub();
    else await loadReadOnly();
    message = '';
  } catch (e) {
    console.error(e);
    await loadReadOnly().catch(() => {});
    message = e.status === 401 ? 'トークンが正しくないか、期限切れです（閲覧のみ）' : `GitHub から読み込めませんでした（閲覧のみ）：${e.message}`;
  }
  render();
}

window.addEventListener('beforeunload', (e) => {
  if (dirty()) {
    e.preventDefault();
    e.returnValue = '';
  }
});

start();
