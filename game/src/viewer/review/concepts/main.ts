import { illustrations as art } from '../../../interface/illustrations.ts';
import { NPCS } from '../../../data/dialogue.ts';

// Short excerpts from the first meeting at Odile’s Clearing.
const { meet, welcome } = NPCS.odile.nodes;
const speech = [
  ['Odile', meet.text.split('. ').at(-1)!, 'Reply'],
  ['You', meet.options[0].text, 'Continue'],
  ['Odile', welcome.text.split('. ').slice(0, 3).join('. ') + '.', 'Replay'],
];

const scenes = [
  {
    id: 'crossing', title: 'Life aboard',
    copy: 'Fish, cook or scout for hidden camps as the shoreline changes.',
    alt: 'Two paddlers approach the marsh at Trout Dam. A moose stands in the shallows.',
    hint: 'Try Scout along the shore of Trout Dam.',
    mock: `<div class="activities paper">
      <button data-action="fish">${art.raw_fish}Fish</button>
      <button data-action="cook">${art.stew}Cook</button>
      <button data-action="scout">${art.pilot_compass}Scout</button>
    </div>
    <div class="find dark" hidden></div>`,
  },
  {
    id: 'map', title: 'Map & compass',
    copy: 'Auto-paddle stays on in map view. The compass shows crew pings and quests.',
    alt: 'The paddler holds the lake map open beside Bell Dock.',
    hint: 'Tap a compass marker to chart a course.',
    mock: `<div class="compass dark">
      <span>E</span><button data-action="side" aria-label="Nearby side quest">?</button>
      <span>S</span><button data-action="quest" aria-label="Main quest">!</button>
      <span>W</span><button data-action="crew" aria-label="Crew ping">⚑</button><span>N</span>
    </div>
    <svg class="route" viewBox="0 0 1440 960" aria-hidden="true">
      <path d="M548 343 L478 319"/>
    </svg>
    <output class="waypoint" data-at="quest" aria-label="Main quest at Bell Dock">!</output>
    <button class="pilot dark" data-action="pilot" aria-pressed="true">Auto-paddle on</button>`,
  },
  {
    id: 'build', title: 'Build to explore',
    copy: 'Find gear by icon. Fit an outrigger to cross Whitecap Lake.',
    alt: 'The paddler stands beside the beached canoe at Pointer Landing.',
    hint: 'Check More info, then fit the outrigger.',
    mock: `<div class="recipe paper">
      <h2>Port outrigger</h2>
      <div class="parts">
        <span aria-label="2 logs">${art.log}2</span><span aria-label="4 planks">${art.plank}4</span>
        <span aria-label="2 ropes">${art.rope}2</span><span aria-label="4 nails">${art.nails}4</span>
      </div>
      <div class="categories" hidden>
        <span>${art.apple}Food</span><span>${art.plank}Material</span>
        <span>${art.hammer}Tool</span><span>${art.outrigger_port}Buildable</span>
      </div>
      <button data-action="info" aria-expanded="false">More info</button>
      <button data-action="fit">Fit outrigger</button>
    </div>`,
  },
  {
    id: 'stories', title: 'Crew stories',
    copy: 'Hear stories, quests and replies together. Pause or mute just for you.',
    alt: 'Odile carries her basket of apples outside the cabin at Orchard Hill.',
    hint: 'Silent preview. Try replying to Odile.',
    mock: `<div class="audio dark"><span>Crew</span>
      <button data-action="pause" aria-label="Pause for me" aria-pressed="false">
        <svg viewBox="0 0 24 24"><path d="M8 5v14m8-14v14" stroke-width="4"/><path d="M6 4v16l13-8Z" fill="currentColor"/></svg>
      </button>
      <button data-action="mute" aria-label="Mute for me" aria-pressed="false">
        <svg viewBox="0 0 24 24"><polygon points="2,9 6,9 12,4 12,20 6,15 2,15"/><path d="M16 8q4 4 0 8m3-11q7 7 0 14"/><path d="m16 9 6 6m0-6-6 6"/></svg>
      </button>
    </div>
    <div class="dialogue dark"><div><strong>Odile</strong><span>${speech[0][1]}</span></div>
      <button data-action="reply">${speech[0][2]}</button>
    </div>`,
  },
];

const get = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const nav = get('nav');
const overlay = get('#overlay');
const note = get('#note');
const clean = get('#clean');
const action = (key: string) => get<HTMLButtonElement>(`[data-action="${key}"]`);
const press = (button: HTMLElement) => {
  const on = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(on));
  return on;
};

nav.innerHTML = scenes.map((scene, i) => `
  <button data-index="${i}" aria-controls="stage">
    <span class="painting ${scene.id}" aria-hidden="true"></span>
    <span><b>${scene.title}</b>${scene.copy}</span>
  </button>`).join('');
let current = 0;
let line = 0;

function show(index: number) {
  current = (index + scenes.length) % scenes.length;
  const scene = scenes[current];
  for (const button of nav.querySelectorAll('button')) {
    button.setAttribute('aria-current', String(Number(button.dataset.index) === current));
  }
  const picture = get('#stage .painting');
  picture.className = 'painting ' + scene.id;
  picture.setAttribute('aria-label', scene.alt);
  overlay.innerHTML = scene.mock;
  note.textContent = overlay.hidden ? scene.title : scene.hint;
  line = 0;
}

nav.querySelectorAll('button').forEach((button, i) => button.onclick = () => show(i));
get('#prev').onclick = () => show(current - 1);
get('#next').onclick = () => show(current + 1);
clean.onclick = () => {
  overlay.hidden = press(clean);
  note.textContent = overlay.hidden ? scenes[current].title : scenes[current].hint;
};
document.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const onNav = nav.contains(document.activeElement);
    show(current + (e.key === 'ArrowLeft' ? -1 : 1));
    if (onNav) get('nav [aria-current=true]').focus();
  }
});

const activities = {
  fish: ['Lake trout', 'Troll a line behind the moving canoe.'],
  cook: ['Stew brewing', 'One paddler steers while another cooks.'],
  scout: ['Moose', 'A moose in the reeds. Drift closer for a look.'],
};
const destinations = {
  quest: ['L478 319', 'Main quest at Bell Dock'],
  side: ['C550 410 442 496 534 586 Q550 678 462 736', 'Side quest at Odile’s Clearing'],
  crew: ['Q677 76 741 409', 'Crew ping in the channel'],
};

overlay.onclick = event => {
  const button = (event.target as Element).closest('button');
  const key = button?.dataset.action;
  if (!button || !key) return;
  if (key === 'fish' || key === 'cook' || key === 'scout') {
    const found = get('.find');
    found.hidden = false;
    found.dataset.at = key;
    found.textContent = activities[key][0];
    note.textContent = activities[key][1];
  } else if (key === 'quest' || key === 'side' || key === 'crew') {
    const [route, label] = destinations[key];
    document.querySelector('.route path')!.setAttribute('d', 'M548 343 ' + route);
    const pin = get('.waypoint');
    pin.dataset.at = key;
    pin.textContent = button.textContent;
    pin.setAttribute('aria-label', label);
    note.textContent = label + '.';
  } else if (key === 'pilot') {
    const on = press(button);
    button.textContent = on ? 'Auto-paddle on' : 'Auto-paddle off';
    note.textContent = on ? 'The canoe keeps moving as you read the map.' : 'Paddling stopped by hand.';
  } else if (key === 'info') {
    const open = get('.categories').hidden;
    get('.categories').hidden = !open;
    get('.parts').hidden = open;
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'Show recipe' : 'More info';
    note.textContent = open ? 'Pair each inventory icon with its category.' : 'Bring a saw and hammer to the landing.';
  } else if (key === 'fit') {
    const fitted = get('#stage .build').classList.toggle('fitted');
    get('#stage .build').setAttribute('aria-label', fitted ? 'The canoe at Pointer Landing with the port outrigger fitted.' : scenes[current].alt);
    button.textContent = fitted ? 'Remove outrigger' : 'Fit outrigger';
    note.textContent = fitted ? 'Whitecap Lake unlocked. The float steadies the canoe.' : 'Fit the outrigger to cross Whitecap Lake.';
  } else if (key === 'reply') {
    line = (line + 1) % speech.length;
    const [speaker, text, reply] = speech[line];
    get('.dialogue strong').textContent = speaker;
    get('.dialogue span').textContent = text;
    button.textContent = reply;
    note.textContent = 'Silent preview. Everyone sees the same captions.';
  } else if (key === 'mute' || key === 'pause') {
    const active = press(button);
    const verb = key === 'mute' ? (active ? 'Muted' : 'Unmuted') : (active ? 'Paused' : 'Resumed');
    note.textContent = `${verb} for you. Your crew keeps listening.`;
    action('reply').disabled = action('pause').getAttribute('aria-pressed') === 'true';
  }
};
show(0);
