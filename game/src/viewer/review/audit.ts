// Local review only. The game's entry point and both public builds stay independent.
import '../../interface/fonts.css';
import '../../interface/theme.css';
import { originalPlaceInk } from '../../interface/place-ink.ts';
import { arrivalView } from '../../interface/arrival.ts';
import '../../interface/notebook.css';
import { arrivalWords } from '../../client/viewmodels/arrival.ts';
import { reconcile } from '../../interface/dom.ts';
import { FILTER_DEFINITIONS } from '../../interface/icons.ts';
import { paperTexture } from '../../interface/paper.ts';
import { refinements, studies } from './notes.ts';
import { redrawPrint } from './prints.ts';

const get = (id: string) => document.getElementById(id)!;
// Use only the drawings and their notes. Loading the entire catalogue here
// would also fetch module references for the library's sound and video files.
const prints = [
  ...studies.map(([id, , change]) => ({ id, change })),
  ...Object.entries(refinements).map(([id, change]) => ({ id, change })),
].filter(entry => entry.id.startsWith('map/')).map(entry => ({
  ...entry, words: arrivalWords(entry.id.slice(4))!, after: redrawPrint(entry.id),
}));
const picker = get('places') as HTMLSelectElement;
const details = [...document.querySelectorAll('details')];
const allOpen = () => details.every(row => row.open);
get('expand').onclick = () => {
  const open = !allOpen();
  details.forEach(row => { row.open = open; });
};
details.forEach(row => row.ontoggle = () => {
  get('expand').textContent = allOpen() ? 'Hide all details' : 'Show all details';
});

document.body.insertAdjacentHTML('beforeend', FILTER_DEFINITIONS);
const samples = get('samples');
samples.style.setProperty('--iw-tex', 'url(' + paperTexture() + ')');
let current = 0;
let notebook = true;
const buttons = prints.map((entry, index) => {
  const button = document.createElement('button');
  button.title = entry.words.title;
  button.setAttribute('aria-label', entry.words.title);
  button.innerHTML = entry.after;
  button.onclick = () => choose(index);
  get('gallery').append(button);
  picker.add(new Option(entry.words.title, entry.id));
  return button;
});

function draw() {
  const entry = prints[current];
  const words = entry.words;
  picker.value = entry.id;
  get('progress').textContent = (current + 1) + ' / ' + prints.length;
  buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(current === i)));
  get('notebook').setAttribute('aria-pressed', String(notebook));
  get('arrival').setAttribute('aria-pressed', String(!notebook));
  samples.classList.toggle('wide', !notebook);
  for (const side of ['original', 'proposed']) {
    const target = get(side);
    target.replaceChildren();
    target.className = notebook ? 'iw-place-page' : 'iw-arrival';
    reconcile(target, [], arrivalView({ ...words, phase: 'holding', motion: 'still', ink: 1, lift: 0, seal: 1 }));
    target.querySelector('.iw-arrival-art')!.innerHTML = side === 'proposed' ? entry.after : originalPlaceInk(words.placeId);
  }
  get('caption').textContent = entry.change;
}
function route() {
  const [tab, id] = location.hash.slice(1).split('=');
  const art = tab === 'prints';
  get('site').hidden = art;
  get('prints').hidden = !art;
  for (const name of ['site', 'prints']) {
    get(name + '-tab').setAttribute('aria-current', name === (art ? 'prints' : 'site') ? 'page' : 'false');
  }
  if (art) {
    if (id) current = Math.max(0, prints.findIndex(entry => entry.id === id));
    draw();
  }
  window.scrollTo(0, 0);
}
function choose(index: number) {
  current = (index + prints.length) % prints.length;
  history.replaceState(null, '', '#prints=' + prints[current].id);
  draw();
}
picker.onchange = () => choose(picker.selectedIndex);
get('prev').onclick = () => choose(current - 1);
get('next').onclick = () => choose(current + 1);
get('arrival').onclick = () => { notebook = false; draw(); };
get('notebook').onclick = () => { notebook = true; draw(); };
window.addEventListener('keydown', e => {
  if (get('prints').hidden || e.target === picker || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    choose(current + (e.key === 'ArrowLeft' ? -1 : 1));
  }
});
window.addEventListener('hashchange', route);
route();
