// 報酬画像。data/rewards.json の image が null なら仮画像（コードで描いたダミー絵）を使う。

let table = new Map();
const placeholderCache = new Map();
const sizeCache = new Map();

export async function loadRewards() {
  try {
    const res = await fetch('data/rewards.json', { cache: 'no-cache' });
    const list = await res.json();
    table = new Map(list.map((r) => [r.id, r]));
  } catch (e) {
    console.warn('rewards.json を読み込めませんでした。仮画像を使います。', e);
  }
}

// 通し番号（No.001〜225）
export function rewardNo(id) {
  return table.get(id)?.no ?? null;
}

export function hasRealImage(id) {
  return !!table.get(id)?.image;
}

// 一覧用の小さい画像（なければ本画像か仮画像）
export function rewardThumb(id, modeName, no) {
  const r = table.get(id);
  if (r && r.thumb) return r.thumb;
  return rewardUrl(id, modeName, no);
}

export function rewardUrl(id, modeName, no) {
  const r = table.get(id);
  if (r && r.image) return r.image;
  return placeholder(id, modeName, no ?? r?.no ?? 0);
}

// 仮画像：グラデーション背景に大きな番号とモード名（縦長 9:16）
function placeholder(id, modeName, no) {
  if (placeholderCache.has(id)) return placeholderCache.get(id);
  const W = 540, H = 960;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const hue = (no * 47) % 360;
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, `hsl(${hue}, 70%, 62%)`);
  grad.addColorStop(1, `hsl(${(hue + 60) % 360}, 65%, 32%)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // 模様
  g.globalAlpha = 0.15;
  g.fillStyle = '#fff';
  for (let i = 0; i < 9; i++) {
    const r = 40 + ((no * 13 + i * 71) % 160);
    g.beginPath();
    g.arc((no * 37 + i * 113) % W, (no * 53 + i * 197) % H, r, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 64px sans-serif';
  g.fillText('No.', W / 2, H / 2 - 120);
  g.font = 'bold 180px sans-serif';
  g.fillText(String(no).padStart(3, '0'), W / 2, H / 2 + 10);
  g.font = 'bold 48px sans-serif';
  g.fillText(modeName, W / 2, H / 2 + 160);
  g.font = '28px sans-serif';
  g.fillStyle = 'rgba(255,255,255,0.7)';
  g.fillText('仮画像', W / 2, H - 60);
  const url = c.toDataURL('image/jpeg', 0.85);
  placeholderCache.set(id, url);
  sizeCache.set(url, { w: W, h: H });
  return url;
}

// 画像を読み込んで実寸を返す
export function loadImage(url) {
  if (sizeCache.has(url)) return Promise.resolve({ url, ...sizeCache.get(url) });
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      sizeCache.set(url, { w: img.naturalWidth, h: img.naturalHeight });
      resolve({ url, w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => resolve({ url, w: 9, h: 16 });
    img.src = url;
  });
}

// 枠 W×H に cover で敷いた画像のうち、(x,y,w,h) の部分を背景として切り出す CSS
export function coverTileStyle(img, W, H, x, y) {
  const s = Math.max(W / img.w, H / img.h);
  const dw = img.w * s, dh = img.h * s;
  const ox = (W - dw) / 2, oy = (H - dh) / 2;
  return {
    backgroundImage: `url("${img.url}")`,
    backgroundSize: `${dw}px ${dh}px`,
    backgroundPosition: `${ox - x}px ${oy - y}px`,
    backgroundRepeat: 'no-repeat',
  };
}
