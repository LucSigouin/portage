import { mark } from './marks.ts';
import type { Mark } from './marks.ts';
import type { Asset, Kind } from './assets.ts';

export const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
}
export function button(icon: Mark, label: string, click: () => void, cls = '') {
  const b = el('button', cls);
  b.title = label;
  b.setAttribute('aria-label', label);
  b.innerHTML = mark(icon);
  b.onclick = click;
  return b;
}
export const symbols: Record<Kind, Mark> = {
  '3D model': 'cube', Drawing: 'pen', Image: 'image', Video: 'play', Font: 'font', Audio: 'audio',
};
export function picture(a: Asset, large = false) {
  const content = el('span', 'art');
  if (a.svg) {
    content.innerHTML = large ? a.svg.replaceAll('iw-hull-clip', 'preview-clip') : a.svg;
  } else if (a.kind === 'Font') {
    content.textContent = large ? 'Aa Bb Cc\nPortage\n0123456789' : 'Aa';
    content.classList.add('specimen');
    content.style.fontFamily = a.name.includes('Kalam') ? 'Kalam' : 'IM Fell English';
    if (a.name.includes('Bold')) content.style.fontWeight = '700';
    if (a.name.includes('Italic')) content.style.fontStyle = 'italic';
  } else if (a.kind === 'Audio') {
    content.innerHTML = mark(a.group === 'music' ? 'music' : a.group === 'voice' ? 'mic' : 'audio');
  } else {
    const src = a.thumb ?? a.url;
    if (src) {
      const img = el('img');
      img.alt = '';
      img.loading = large ? 'eager' : 'lazy';
      img.src = src;
      img.onerror = () => { content.textContent = 'Preview unavailable'; };
      content.append(img);
    } else content.innerHTML = mark(symbols[a.kind]);
  }
  return content;
}
