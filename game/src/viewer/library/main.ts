import { LIBRARY_FAVORITES_KEY as saveKey } from '../../storagekeys.ts';
import { FILTER_DEFINITIONS } from '../../interface/icons.ts';
import { byId, featured, groups, matching, normalize, ordered } from './assets.ts';
import type { Asset, Group } from './assets.ts';
import { mark } from './marks.ts';
import type { Mark } from './marks.ts';
import { get, el, button, picture, symbols } from './ui.ts';
import { inspect } from './preview.ts';

const sections: [string, string, Mark, Group[]][] = [
  ['all', 'All assets', 'grid', []], ['saved', 'Favorites', 'star', []],
  ['crew', 'Characters', 'people', ['crew']], ['wildlife', 'Wildlife', 'paw', ['animal']],
  ['canoes', 'Canoes & gear', 'canoe', ['hull', 'attachment']], ['camp', 'Camp gear', 'tent', ['camp']],
  ['landmarks', 'Landmarks', 'home', ['landmark']], ['islands', 'Islands', 'island', ['island']],
  ['nature', 'Trees & plants', 'tree', ['prop', 'flora']], ['resources', 'Gathering spots', 'tool', ['node']],
  ['items', 'Item icons', 'bag', ['icon']], ['interface', 'Interface & fonts', 'pen', ['interface', 'font']],
  ['maps', 'Maps & places', 'map', ['map']], ['upgrades', 'Upgrade art', 'cube', ['upgrade']],
  ['scenes', 'Images & video', 'image', ['scene']], ['voice', 'Recordings', 'mic', ['voice']],
  ['effects', 'Sound effects', 'audio', ['effects']], ['music', 'Music & ambience', 'music', ['music', 'ambience']],
];
const nav = get('categories'), results = get('results'), empty = get('empty');
const drawer = get<HTMLDialogElement>('drawer'), detail = get<HTMLDialogElement>('detail');
const query = get<HTMLInputElement>('query'), type = get<HTMLSelectElement>('type'), sort = get<HTMLSelectElement>('sort');
let saved = new Set<string>();
try {
  saved = new Set<string>(JSON.parse(localStorage.getItem(saveKey) ?? '[]'));
} catch { /* Private browsing can disable storage. Keep this session usable. */ }
let category = 'all', layout = 'grid';
let visible: Asset[] = [], current: Asset | undefined;
let dispose = () => {};
const params = () => new URLSearchParams(location.search);
const active = (button: HTMLElement, on: boolean) => button.setAttribute('aria-pressed', String(on));
document.body.insertAdjacentHTML('beforeend', FILTER_DEFINITIONS);
document.querySelectorAll<HTMLElement>('[data-mark]').forEach(node => { node.innerHTML = mark(node.dataset.mark as Mark); });
Object.keys(symbols).forEach(k => type.add(new Option(k === '3D model' ? '3D models' : k, k)));

function write(push = false) {
  const p = new URLSearchParams();
  if (category !== 'all') p.set('section', category);
  if (query.value) p.set('q', query.value);
  if (type.selectedIndex > 0) p.set('type', type.value);
  if (sort.selectedIndex > 0) p.set('sort', sort.value);
  if (layout !== 'grid') p.set('view', layout);
  if (current) p.set('asset', current.id);
  const url = location.pathname + (p.size ? '?' + p : '');
  if (push) history.pushState({ preview: !!current }, '', url);
  else history.replaceState(history.state, '', url);
}

const buttons = sections.map(([id, name, icon, include], index) => {
  if (index === 2 || index === 10 || index === 15) nav.append(el('h2', '', index === 2 ? 'World' : index === 10 ? 'Artwork' : 'Audio'));
  const b = button(icon, name, () => {
    if (drawer.open) drawer.close();
    category = id;
    if (id === 'all') { query.value = ''; type.selectedIndex = 0; }
    if (type.selectedIndex && !ordered.some(a => a.kind === type.value && include.includes(a.group))) type.selectedIndex = 0;
    refresh(true);
  });
  b.append(el('span', '', name), el('small'));
  nav.append(b);
  return b;
});
const review = el('a','review-link');
const published = import.meta.env.VITE_PORTAGE_GAME !== undefined;
review.href = published ? '/art-comparisons' : './art-review.html';
review.innerHTML = mark('pen') + (published ? 'Art comparisons' : 'Art review') + mark('right');
buttons[1].after(review);
if (published) {
  const stage = el('a', 'review-link');
  stage.href = './';
  stage.innerHTML = mark('cube') + '3D viewer' + mark('right');
  review.before(stage);
}
const narrow = matchMedia('(max-width: 820px)');
function moveNav() {
  drawer.close();
  (narrow.matches ? drawer : get('rail')).append(nav);
}
moveNav();
narrow.onchange = moveNav;
get('browse').onclick = () => drawer.showModal();
drawer.querySelector('button')!.onclick = () => drawer.close();
for (const modal of [drawer, detail]) modal.onclick = e => {
  if (e.target !== modal) return;
  const r = modal.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) modal.close();
};

function toggle(a: Asset) {
  if (saved.has(a.id)) saved.delete(a.id); else saved.add(a.id);
  try { localStorage.setItem(saveKey, JSON.stringify([...saved])); } catch { /* Session only. */ }
  const star = get('favorite-' + a.id);
  if (star) active(star, saved.has(a.id));
  if (current) active(get('save'), saved.has(a.id));
  if (category === 'saved' && !current) render();
  else counts();
}
function counts() {
  const filter = matching(query.value);
  const matches = ordered.filter(a => filter(a) && (!type.selectedIndex || a.kind === type.value));
  const sets = sections.map(([key,,, include], index) => {
    const set = matches.filter(a => key === 'all' || (key === 'saved' ? saved.has(a.id) : include.includes(a.group)));
    buttons[index].querySelector('small')!.textContent = String(set.length);
    active(buttons[index], category === key);
    return set;
  });
  return sets[sections.findIndex(s => s[0] === category)];
}

const compare = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare;
function render() {
  const set = new Set(counts());
  visible = (category === 'all' ? featured : ordered).filter(a => set.has(a));
  const term = normalize(query.value);
  if (term && sort.value === 'featured') {
    const rank = (a: Asset) => {
      const name = normalize(a.name);
      return name === term ? 0 : name.startsWith(term) ? 1 : name.includes(term) ? 2 : 3;
    };
    visible.sort((a,b) => rank(a) - rank(b));
  }
  switch (sort.value) {
    case 'az': visible.sort((a,b) => compare(a.name,b.name)); break;
    case 'za': visible.sort((a,b) => compare(b.name,a.name)); break;
    case 'group': visible.sort((a,b) => compare(groups[a.group], groups[b.group]) || compare(a.name,b.name)); break;
  }
  get('heading').textContent = sections.find(s => s[0] === category)![1];
  get('count').textContent = visible.length + (visible.length === 1 ? ' asset' : ' assets');
  get('clear').hidden = !query.value;
  query.placeholder = category === 'all' ? 'Search all assets…' : 'Search ' + get('heading').textContent!.toLowerCase() + '…';
  for (const id of ['list','grid']) active(get(id), layout === id);
  results.className = layout;
  results.replaceChildren();
  empty.hidden = visible.length > 0;
  if (!visible.length) {
    const first = category === 'saved' && !saved.size;
    empty.querySelector('h2')!.textContent = first ? 'No favorites yet' : 'No matching assets';
    empty.querySelector('p')!.textContent = first ? 'Select the star on an asset to save it here.' : 'Try another category or clear your filters.';
  }
  // Append more as the reader approaches the last row. Keep the DOM small on searches.
  appendRows();
}
const more = new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting && entry.target === results.lastElementChild) appendRows();
}, { rootMargin: '850px' });

function appendRows(through = results.childElementCount + 48) {
  more.disconnect();
  const fragment = document.createDocumentFragment();
  for (const a of visible.slice(results.childElementCount, through)) {
    const item = el('article');
    const b = el('button', 'open');
    b.setAttribute('aria-label', a.name + ', ' + groups[a.group] + ', ' + a.kind);
    b.onclick = () => show(a, true);
    const label = el('span', 'caption');
    label.append(el('span', 'name', a.name), el('small', '', groups[a.group]));
    const kind = el('span','kind');
    kind.title = a.kind;
    kind.innerHTML = mark(symbols[a.kind]);
    kind.append(el('span', '', a.kind));
    b.append(picture(a), label, kind);
    const star = button('star', 'Favorite ' + a.name, () => toggle(a), 'star');
    star.id = 'favorite-' + a.id;
    active(star, saved.has(a.id));
    item.append(b, star);
    fragment.append(item);
  }
  results.append(fragment);
  if (results.childElementCount < visible.length) more.observe(results.lastElementChild!);
}

function refresh(push = false) {
  render();
  write(push);
  window.scrollTo(0,0);
}
query.oninput = () => refresh();
get('clear').onclick = () => { query.value = ''; refresh(); query.focus(); };
type.onchange = sort.onchange = () => refresh(true);
empty.querySelector('button')!.onclick = () => buttons[0].click();
for (const id of ['list','grid']) get(id).onclick = () => { layout = id; refresh(); };

function show(a: Asset, push = false) {
  dispose();
  current = a;
  if (!detail.open) detail.showModal();
  const at = visible.indexOf(a);
  get('position').textContent = (at + 1) + ' of ' + visible.length;
  for (const id of ['prev','next']) get<HTMLButtonElement>(id).disabled = visible.length <= 1;
  active(get('save'), saved.has(a.id));
  get('save').onclick = () => toggle(a);
  dispose = inspect(a);
  write(push);
}
function step(delta: number) {
  if (!current || visible.length < 2) return;
  show(visible[(visible.indexOf(current) + visible.length + delta) % visible.length]);
}
get('prev').onclick = () => step(-1);
get('next').onclick = () => step(1);
get('close').onclick = () => detail.close();
function dismiss() {
  dispose();
  dispose = () => {};
  current = undefined;
  if (detail.open) detail.close();
  if (category === 'saved' && visible.some(a => !saved.has(a.id))) render();
}
detail.onclose = () => {
  if (!current || detail.open) return;
  if (history.state?.preview) history.back();
  else { dismiss(); write(); }
};

function restore() {
  const p = params();
  if (current) dismiss();
  const nextCategory = p.get('section') ?? '';
  category = sections.some(s => s[0] === nextCategory) ? nextCategory : 'all';
  query.value = p.get('q') ?? '';
  layout = p.get('view') === 'list' ? 'list' : 'grid';
  for (const input of [sort, type]) {
    input.value = p.get(input.id) ?? '';
    if (input.selectedIndex < 0) input.selectedIndex = 0;
  }
  render();
  const asset = byId.get(p.get('asset') ?? '');
  if (asset) {
    if (!visible.includes(asset)) {
      category = 'all'; query.value = ''; type.selectedIndex = 0;
      render();
    }
    show(asset);
  }
}
window.onpopstate = () => {
  if (current && !params().has('asset')) { dismiss(); return; }
  restore();
};
window.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || drawer.open || e.target instanceof HTMLSelectElement) return;
  if (detail.open) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); }
  } else if (e.key === '/' && e.target !== query) {
    e.preventDefault(); query.focus(); query.select();
  }
});
restore();
