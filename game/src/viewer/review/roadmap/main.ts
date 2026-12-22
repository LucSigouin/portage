// The local review reads definitions only. It never boots the game or opens a save.
import { QUEST_LIST } from '../../../data/quests.ts';
import { ISLANDS } from '../../../data/world.ts';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const plan = byId('roadmap');
const log = byId('playtest');
const tabs = [...plan.querySelectorAll<HTMLButtonElement>('[role=tab]')];
const panels = [...plan.querySelectorAll<HTMLElement>('[role=tabpanel]')];
const printButton = byId('print-page');

function selectRelease(index: number) {
  tabs.forEach((tab, i) => {
    tab.setAttribute('aria-selected', String(i === index));
    tab.tabIndex = i === index ? 0 : -1;
    panels[i].hidden = i !== index;
  });
}

function chooseRelease(index: number) {
  selectRelease(index);
  history.replaceState(null, '', '#' + panels[index].id);
  const route = byId('releases-heading');
  if (panels[index].getBoundingClientRect().top > innerHeight * 0.72) route.scrollIntoView({ block: 'start' });
}

tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => chooseRelease(i));
  tab.addEventListener('keydown', event => {
    const next: Record<string, number> = {
      Home: 0, End: tabs.length - 1, ArrowRight: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, ArrowDown: i + 1,
    };
    if (!(event.key in next)) return;
    event.preventDefault();
    const index = (next[event.key] + tabs.length) % tabs.length;
    tabs[index].focus({ preventScroll: true });
    chooseRelease(index);
  });
});

interface Check { id: string; name: string; hint: string }
interface Group { id: string; name: string; instructions: string; checks: Check[] }
const quests = (kind: 'main' | 'side') => QUEST_LIST
  .filter(quest => quest.kind === kind)
  .map(quest => ({ id: 'quest-' + quest.id, name: quest.name, hint: quest.description }));

const groups: Group[] = [
  {
    id: 'opening', name: 'First 15 minutes',
    instructions: 'Start a fresh slot with someone new to Portage. Watch without coaching. Record the time and place of their first hesitation.',
    checks: [
      { id: 'bail', name: 'A leaky start', hint: 'Does the player notice the water rising and work out how to bail before the canoe fills?' },
      { id: 'land', name: 'First Fire', hint: 'Can they spot the camp across the bay, paddle there and step ashore?' },
      { id: 'jar', name: 'Tom’s first jar', hint: 'Can they find the jar and explain what Tom wants them to make?' },
      { id: 'knife', name: 'The first tool', hint: 'Watch them gather materials and craft a knife. Where do they look for the recipe?' },
      { id: 'seams', name: 'A dry canoe', hint: 'Can they identify the ingredients for pitch and see how to patch the hull? If the repair takes longer, record where they were at minute 15.' },
    ],
  },
  {
    id: 'story', name: 'Main quests', checks: quests('main'),
    instructions: 'Follow the story from start to finish. Check that each objective advances, the reward arrives and the next destination makes sense.',
  },
  {
    id: 'side', name: 'Side quests', checks: quests('side'),
    instructions: 'Check how each quest is discovered, what happens at hand-in and whether its rewards survive a reload.',
  },
  {
    id: 'landings', name: 'Landings',
    instructions: 'Approach each landing by water. Check the arrival print, walk to the landmarks, gather supplies and board again. Record any obstruction.',
    checks: ISLANDS.map(island => ({
      id: 'island-' + island.id, name: island.name,
      hint: island.id === 'quarry_face' ? 'Walk from the landing to the prospector’s hoist and collect the cable.' : island.description,
    })),
  },
  {
    id: 'systems', name: 'Game systems',
    instructions: 'Repeat the important interactions solo and with a crew. For a problem, note the location, equipment, browser and steps to reproduce it.',
    checks: [
      { id: 'camp', name: 'Shore camp', hint: 'Build, cook and craft at each station. Pack up and set up camp on a second island.' },
      { id: 'boat', name: 'Canoe Builder', hint: 'Inspect each hull tier and attachment. Check costs, completed upgrades and locked items.' },
      { id: 'carry', name: 'Portaging', hint: 'Lift the canoe, follow a portage and put in at the far end. Check the crew and cargo.' },
      { id: 'wildlife', name: 'Wildlife', hint: 'Walk past a bird, then paddle nearby. Watch for animals that stick to the player or snap back into position.' },
      { id: 'words', name: 'Notebook and dialogue', hint: 'Compare the Trip Plan with the jars. Check Odile’s account of the red canoe against the two-day timeline.' },
      { id: 'weather', name: 'Storms and warnings', hint: 'Check warning contrast in open water and dark woods. Compare gusts from shore and from the canoe.' },
      { id: 'crew', name: 'Shared canoe', hint: 'Join from a second browser, take turns steering and rejoin after a disconnect. Confirm that progress matches for both paddlers.' },
      { id: 'saves', name: 'Save continuity', hint: 'Back up an existing slot, then load it. Check inventory, crew progress, built stations and the notebook.' },
      { id: 'fps', name: 'Performance', hint: 'Compare frame rates in camp, on open water and during a storm. Record the screen size, hardware and graphics settings.' },
    ],
  },
  {
    id: 'field', name: 'New features',
    instructions: 'These changes are in local testing. Record what you notice, especially where you need help finding the next step.',
    checks: [
      {id:'gusts',name:'Reading the wind',hint:'Watch the treetops and water as a gust comes through. Can a friend on shore see it too?'},
      {id:'sit',name:'Fireside rest',hint:'Sit by the fire at a camp. Stand up, then sit again and walk away.'},
      {id:'hull-name',name:'A familiar hull',hint:'Use Paint to name your beached canoe. Look for the two fish on the hull after the Hourglass trail marker.'},
      {id:'trip',name:'Our trip',hint:'Mark a favourite camp, look for an animal in the field guide and download a postcard.'},
    ],
  },
];

const checks = groups.flatMap(group => group.checks);
const results = {todo: 'Untested', pass: 'Passed', revisit: 'Revisit'};
type Result = keyof typeof results;
interface Reading { result: Result; note: string }
const readings = new Map<string, Reading>();
const storageKey = 'roadmap:playtest:1.0.931';
let stored = true;
let initial: Record<string, Partial<Reading>> = {};
try {
  initial = JSON.parse(localStorage.getItem(storageKey) || '{}') ?? {};
} catch {
  stored = false;
}
for (const {id} of checks) {
  const entry = initial[id];
  const result = entry?.result;
  readings.set(id, {
    result: result === 'pass' || result === 'revisit' ? result : 'todo',
    note: typeof entry?.note === 'string' ? entry.note : '',
  });
}

const filter = byId<HTMLSelectElement>('filter');
const list = byId('items');
const meter = byId<HTMLProgressElement>('progress');
const links = groups.map(group => {
  const a = document.createElement('a');
  a.href = '#playtest/' + group.id;
  a.append(group.name, document.createElement('span'));
  byId('groups').append(a);
  return a;
});
let current = groups[0];

function updateCounts() {
  const tested = (items: Check[]) => items.filter(({id}) => readings.get(id)!.result !== 'todo').length;
  const count = tested(checks);
  const flagged = checks.filter(({id}) => readings.get(id)!.result === 'revisit').length;
  meter.max = checks.length;
  meter.value = count;
  byId('count').textContent = `${count} of ${checks.length} checked · ${flagged} to revisit`;
  byId('storage').textContent = stored ? 'Saved in this browser' : 'Temporary log. Save a report before leaving.';
  groups.forEach((group, i) => {
    links[i].querySelector('span')!.textContent = `${tested(group.checks)}/${group.checks.length}`;
    if (group === current) links[i].setAttribute('aria-current', 'location');
    else links[i].removeAttribute('aria-current');
  });
}

function save() {
  try {
    // Keep earlier prototype notes even though those checks are no longer active.
    localStorage.setItem(storageKey, JSON.stringify({ ...initial, ...Object.fromEntries(readings) }));
    stored = true;
  } catch {
    stored = false;
  }
  byId('export-message').textContent = '';
  updateCounts();
}

function makeItem(check: Check) {
  const row = document.createElement('div');
  row.className = 'item';
  row.innerHTML = '<div><h3></h3><p></p></div><select></select><details><summary></summary><textarea placeholder="What happened?"></textarea></details>';
  row.querySelector('h3')!.textContent = check.name;
  row.querySelector('p')!.textContent = check.hint;
  const entry = readings.get(check.id)!;
  const select = row.querySelector('select')!;
  select.setAttribute('aria-label', check.name + ' result');
  for (const [value, label] of Object.entries(results)) select.add(new Option(label, value));
  select.value = select.dataset.state = entry.result;
  const note = row.querySelector('textarea')!;
  const summary = row.querySelector('summary')!;
  const label = () => { summary.textContent = entry.note.trim() ? 'View note' : 'Add a note'; };
  label();
  note.value = entry.note;
  note.setAttribute('aria-label', 'Notes for ' + check.name);
  note.addEventListener('input', () => {
    entry.note = note.value;
    label();
    save();
  });
  select.addEventListener('change', () => {
    entry.result = select.value as Result;
    select.dataset.state = entry.result;
    save();
    if (filter.value !== 'all') {
      const next = row.nextElementSibling ?? row.previousElementSibling;
      row.remove();
      if (!list.childElementCount) showChecks();
      (next?.querySelector('select') ?? filter).focus({preventScroll:true});
    }
  });
  return row;
}

function showChecks() {
  byId('check-heading').textContent = current.name;
  byId('instructions').textContent = current.instructions;
  const visible = current.checks.filter(check => filter.value === 'all' || readings.get(check.id)!.result === filter.value);
  list.replaceChildren(...visible.map(makeItem));
  if (!visible.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    const button = document.createElement('button');
    button.textContent = 'Show all checks';
    button.onclick = () => { filter.value = 'all'; showChecks(); filter.focus(); };
    empty.append('No checks match this filter.', button);
    list.append(empty);
  }
  updateCounts();
}
filter.addEventListener('change', showChecks);

byId('export').addEventListener('click', () => {
  const lines = ['Portage · Playtest log · Local roadmap trials', new Date().toLocaleString('en-CA'), byId('count').textContent, ''];
  for (const group of groups) {
    lines.push(group.name, group.instructions, '');
    for (const check of group.checks) {
      const { result, note } = readings.get(check.id)!;
      lines.push(`[${results[result]}] ${check.name}`, check.hint);
      if (note.trim()) lines.push(note.trim());
      lines.push('');
    }
  }
  const link = document.createElement('a');
  link.download = 'Portage-playtest-' + new Date().toISOString().slice(0,10) + '.txt';
  link.href = URL.createObjectURL(new Blob([lines.join('\n')], {type:'text/plain;charset=utf-8'}));
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  byId('export-message').textContent = 'Report prepared with all sections and notes.';
});

function navigate() {
  const [page, section] = location.hash.slice(1).split('/');
  const testing = page === 'playtest';
  const switching = testing !== plan.hidden;
  plan.hidden = testing;
  log.hidden = !testing;
  byId(testing ? 'test-link' : 'plan-link').setAttribute('aria-current', 'page');
  byId(testing ? 'plan-link' : 'test-link').removeAttribute('aria-current');
  const printLabel = testing ? 'Print playtest log' : 'Print roadmap';
  printButton.title = printLabel;
  printButton.setAttribute('aria-label', printLabel);
  if (testing) {
    current = groups.find(group => group.id === section) ?? groups[0];
    showChecks();
    if (section && !switching) byId('groups').parentElement!.scrollIntoView({block:'start'});
    else window.scrollTo(0, 0);
  } else {
    const index = panels.findIndex(panel => panel.id === page);
    selectRelease(Math.max(index, 0));
    if (page === 'later' || page === 'v2-0') byId('later').scrollIntoView();
    else if (index >= 0) byId('releases-heading').scrollIntoView();
    else window.scrollTo(0, 0);
  }
}
window.addEventListener('hashchange', navigate);
navigate();

// Print every proposed release, or the entire log irrespective of the on-screen filter.
let folded: HTMLDetailsElement[] = [];
window.addEventListener('beforeprint', () => {
  if (log.hidden) {
    folded = [...plan.querySelectorAll<HTMLDetailsElement>('details:not([open])')];
    folded.forEach(detail => { detail.open = true; });
  } else {
    list.replaceChildren();
    for (const group of groups) {
      const heading = document.createElement('h2');
      heading.textContent = group.name;
      list.append(heading);
      for (const check of group.checks) {
        const row = makeItem(check);
        const note = document.createElement('p');
        note.className = 'printed-note';
        note.textContent = readings.get(check.id)!.note;
        if (note.textContent) row.append(note);
        list.append(row);
      }
    }
  }
});
window.addEventListener('afterprint', () => {
  folded.forEach(detail => { detail.open = false; });
  folded = [];
  if (!log.hidden) showChecks();
});
printButton.addEventListener('click', () => window.print());
