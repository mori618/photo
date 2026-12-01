// 画面づくりの小さな道具

export function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}

// 親要素に収まる最大の箱（縦横比 aspect = 幅/高さ）
export function fitBox(root, aspect, pad = 0) {
  const W = Math.max(50, root.clientWidth - pad * 2);
  const H = Math.max(50, root.clientHeight - pad * 2);
  let w = W, h = W / aspect;
  if (h > H) {
    h = H;
    w = H * aspect;
  }
  return { w: Math.floor(w), h: Math.floor(h) };
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function svg(w, h, inner, attrs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" ${attrs}>${inner}</svg>`;
}

export function starText(n, max = 3) {
  return '★'.repeat(n) + '☆'.repeat(max - n);
}
