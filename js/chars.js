// 3キャラの設定。icon が null のときは「色つきの丸＋文字」で表示する。
export const CHARS = [
  { key: 'み', name: 'みき', color: '#ff5c9a', icon: 'assets/chars/miki.jpg' },
  { key: 'の', name: 'のあ', color: '#9b6bff', icon: 'assets/chars/noa.jpg' },
  { key: 'り', name: 'りお', color: '#2f8bff', icon: 'assets/chars/rio.jpg' },
];

let uid = 0;
// SVG 内にキャラのボール（丸く切り抜いた顔）を描く
export function ballSvg(charIndex, cx, cy, r) {
  const c = CHARS[charIndex];
  if (c.icon) {
    const id = `ballclip-${++uid}`;
    return `<g class="ball"><clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
      <circle cx="${cx}" cy="${cy}" r="${r + r * 0.16}" fill="${c.color}"/>
      <image href="${c.icon}" x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" clip-path="url(#${id})" preserveAspectRatio="xMidYMid slice"/></g>`;
  }
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c.color}" stroke="#fff" stroke-width="${r * 0.12}"/>
    <text x="${cx}" y="${cy}" fill="#fff" font-size="${r * 1.1}" font-weight="bold" text-anchor="middle" dominant-baseline="central">${c.key}</text>`;
}
