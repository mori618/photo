// 3キャラの設定。icon が null の間は「色つきの丸＋文字」の仮素材で表示する。
export const CHARS = [
  { key: 'A', name: 'キャラA', color: '#ff4f7b', icon: null },
  { key: 'B', name: 'キャラB', color: '#3d8bff', icon: null },
  { key: 'C', name: 'キャラC', color: '#ffb52e', icon: null },
];

// SVG 内にキャラのボールを描く
export function ballSvg(charIndex, cx, cy, r) {
  const c = CHARS[charIndex];
  if (c.icon) {
    const id = `clip-${charIndex}-${Math.random().toString(36).slice(2, 8)}`;
    return `<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
      <image href="${c.icon}" x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" clip-path="url(#${id})" preserveAspectRatio="xMidYMid slice"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${c.color}" stroke-width="${r * 0.18}"/>`;
  }
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c.color}" stroke="#fff" stroke-width="${r * 0.12}"/>
    <text x="${cx}" y="${cy}" fill="#fff" font-size="${r * 1.1}" font-weight="bold" text-anchor="middle" dominant-baseline="central">${c.key}</text>`;
}
