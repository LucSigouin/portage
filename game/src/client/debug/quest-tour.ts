/** Local practice page, separate from the shipped game. Its embedded
 * sandbox has an in-memory store, and each scene starts with no save slot. */
import { ATTACHMENTS, HULL_TIERS, ISLANDS_BY_ID, MAIN_QUESTS, NODE_IDS, NODES_BY_ID, PLACES, PLACES_BY_ID, spotPosition } from '../../data/index.ts';
import { BOTTLE_IDS } from '../../data/bottles.ts';
import type { QuestId } from '../../data/index.ts';
import { createGame, drainEvents, freeSpotNear, isAtPlace, selectInteractable } from '../../sim/index.ts';
import { grantItems } from '../../sim/inventory.ts';
import { updateQuests } from '../../sim/quests.ts';
import { beachAt, floatAt, teleport } from './staging.ts';
import type { App } from '../app.ts';

const frame = document.querySelector('iframe')!;
const menu = document.querySelector('select')!;
const status = document.querySelector<HTMLElement>('#status')!;
const buttons = document.querySelectorAll<HTMLButtonElement>('[data-scene]');
const choose = (scene: string) => buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scene === scene)));
for (const place of PLACES) menu.add(new Option(place.name, place.id));

function show(app: App, scene: string) {
  const { session } = app;
  const s = createGame(3);
  const hero = s.players[0];
  const place = PLACES_BY_ID[menu.value];
  const intro = scene === 'arrival';
  const radio = scene === 'radio';
  const quest: QuestId = radio
    ? 'voices'
    : scene === 'sight' || scene === 'winch'
      ? 'through_the_narrows'
      : scene === 'patch'
        ? 'stop_the_leak'
        : 'first_haul';
  for (const q of MAIN_QUESTS) {
    s.quests[q.id].status = q.id === quest ? 'active' : 'completed';
    if (q.id === quest) break;
  }
  hero.trackedQuestIds = [quest];
  s.canoe.hullTier = quest === 'voices' || quest === 'through_the_narrows' ? 3 : 0;
  s.reachedPlaces = PLACES.filter((p) => !intro || p.id !== place.id).map((p) => p.id);
  const island = intro ? place.islandId : radio ? 'scrapyard_bar' : scene === 'sight' ? 'fire_tower_ridge' : 'home_knoll';
  beachAt(s, island);
  // Some canoe berths are a walk from the named site. Start within
  // the actual discovery radius so replay still runs the real arrival event.
  if (intro && (place.kind === 'landmark' || !isAtPlace(place, hero))) {
    const land = ISLANDS_BY_ID[island];
    const mark = land.landmarks[0];
    const pos = place.points[0] ?? (mark ? spotPosition(land, mark.spot) : land.center);
    const stand = freeSpotNear(pos.x + 6, pos.z + 6, 4) ?? pos;
    teleport(s, island, stand.x, stand.z);
    hero.heading = -Math.PI / 4;
  }
  if (radio || scene === 'patch') {
    if (radio) {
      s.quests.voices.progress = [1, 1, 1, 1, 1, 1, 0];
      s.canoe.attachments = ['outrigger_port', 'mast_sail', 'rudder'];
      s.tools.push(...ATTACHMENTS.radio.tools);
    } else {
      s.quests.stop_the_leak.progress = [4, 3, 2, 0];
      s.tools.push('stone_knife');
    }
    grantItems(s, hero, radio ? ATTACHMENTS.radio.cost : HULL_TIERS[1].cost);
  } else if (scene === 'sight' || scene === 'winch') {
    s.canoe.attachments = ['outrigger_port', 'outrigger_starboard', 'mast_sail', 'rudder', 'radio', 'lantern_mast', 'winch'];
    if (scene === 'sight') {
      const pos = NODES_BY_ID[NODE_IDS.lookout].position;
      teleport(s, island, pos.x + 0.5, pos.z);
    } else {
      const pos = NODES_BY_ID['the_boathouse.wreck_buoy.1'].position;
      floatAt(s, pos.x + 3, pos.z, -Math.PI / 2);
      s.weather.windSpeed = s.weather.windTarget = 0;
    }
  } else if (scene === 'jars') {
    s.bottlesFound = BOTTLE_IDS.slice(0, 9);
    hero.trackedQuestIds = ['ten_bottles'];
  } else if (scene === 'quest') {
    s.quests.first_haul.progress = [3, 4, 0];
  }
  updateQuests(s);
  drainEvents(s);
  app.debugSource = null;
  session.adoptGame(s);
  app.arrivals.clear();
  app.toasts.clear();
  if (scene === 'quest') {
    window.setTimeout(() => {
      if (session.game !== s) return;
      s.tools.push('stone_knife');
      updateQuests(s);
    }, 1100);
  } else if (scene === 'sight' || scene === 'winch') {
    if (selectInteractable(s)?.kind === 'node') session.keyDown('KeyF');
    session.keyUp('KeyF');
  } else if (radio || scene === 'patch') {
    session.handleIntent({
      type: 'open_panel',
      panel: 'canoe_builder',
      upgrade: { id: radio ? 'radio' : 'hull-1', view: 'on' },
    });
    session.handleIntent({ type: 'prepare_build', kind: radio ? 'radio' : 'patch' });
  } else if (scene === 'jars') session.handleIntent({ type: 'open_panel', panel: 'quest_log' });
  frame.contentWindow?.focus();
  choose(scene);
  status.textContent = 'Practice trip  ·  Saves stay untouched. Choose any scene to restart it.';
}

let retry: number;
function ready() {
  window.clearTimeout(retry);
  const lake = frame.contentWindow as Window & { portage?: { app: App } };
  const app = lake.portage?.app;
  if (!app?.session.game || frame.contentDocument?.querySelector('#loading')) {
    menu.disabled = true;
    buttons.forEach((b) => (b.disabled = true));
    retry = window.setTimeout(ready, 100);
    return;
  }
  menu.disabled = false;
  menu.onchange = () => show(app, 'arrival');
  buttons.forEach((b) => {
    b.disabled = false;
    b.onclick = () => show(app, b.dataset.scene!);
  });
  show(app, location.hash === '#quest' ? 'quest' : 'arrival');
}
frame.addEventListener('load', ready);
ready();
