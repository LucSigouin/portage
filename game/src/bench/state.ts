/**
 * The bench's `state()`: the moment as text an agent can read. One `summary` line says where you are and what is
 * going on; the fields under it hold the detail. Everything is read from the session, the rules' selectors and the
 * interface model the screen was last drawn from: nothing is worked out a second way.
 */
import { ATTACHMENTS, HULL_TIERS, ISLANDS, ISLANDS_BY_ID, ITEMS, NODES, NPCS, NPC_IDS, QUESTS, REGIONS_BY_ID, spotPosition } from '../data/index.ts';
import type { QuestId } from '../data/index.ts';
import { COUNTRY } from '../data/country.ts';
import { lakeAt } from '../sim/lakes.ts';
import { placeAt } from '../sim/country.ts';
import { wildIndex } from '../sim/gathering.ts';
import { questWords, selectDialogue, selectMeters, selectTimeOfDay, selectWeather } from '../sim/index.ts';
import type { GameState } from '../sim/index.ts';
import { objectiveRequired } from '../sim/quests.ts';
import type { App } from '../client/app.ts';
import { questStep } from './play.ts';

/** What is within this many metres goes into `near`. */
export const NEAR_METRES = 40;

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** A bearing in radians (0 north, pi/2 east) as a compass word. */
export function compass(bearing: number): string {
  const turned = ((bearing % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return COMPASS[Math.round(turned / (Math.PI / 4)) % 8];
}

/** Where a bearing falls from someone facing `heading`: ahead, ahead-right, right, behind-right, behind, and so on. */
export function sideOf(bearing: number, heading: number): string {
  let turn = bearing - heading;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  const words = ['ahead', 'ahead-right', 'right', 'behind-right', 'behind', 'behind-left', 'left', 'ahead-left'];
  const index = Math.round((((turn % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 4)) % 8;
  return words[index];
}

export interface NearThing {
  kind: string;
  id: string;
  name: string;
  metres: number;
  compass: string;
  side: string;
  note?: string;
}

export interface AnimalSeen { id: string; kind: string; x: number; z: number }

export interface StateExtras {
  /** The game's notes the bench has heard, oldest first. */
  messages: readonly { clock: string; text: string; tone: string }[];
  errors: readonly string[];
  animals: readonly AnimalSeen[];
  hudShown: boolean;
  held: boolean;
  camera: { mode: string; position: { x: number; y: number; z: number } | null; target: { x: number; y: number; z: number } | null };
  seed: number;
  lastJump: string[] | null;
}

const round = (value: number, places = 1): number => Math.round(value * 10 ** places) / 10 ** places;

/** Everything within `NEAR_METRES` of a point, nearest first. */
export function nearThings(state: GameState, x: number, z: number, heading: number, animals: readonly AnimalSeen[]): NearThing[] {
  const found: NearThing[] = [];
  const add = (kind: string, id: string, name: string, at: { x: number; z: number }, note?: string): void => {
    const metres = Math.hypot(at.x - x, at.z - z);
    if (metres > NEAR_METRES) return;
    const bearing = Math.atan2(at.x - x, -(at.z - z));
    found.push({ kind, id, name, metres: round(metres), compass: compass(bearing), side: sideOf(bearing, heading), ...(note ? { note } : {}) });
  };
  for (const node of NODES) {
    const used = state.nodes[node.id]?.readyAt.every((at) => at === null || at > state.time) ?? false;
    add(node.bottleId ? 'jar' : 'node', node.id, node.name, node.position, used ? 'used up for now' : undefined);
  }
  for (const npcId of NPC_IDS) {
    const npc = NPCS[npcId];
    add('survivor', npcId, npc.name, spotPosition(ISLANDS_BY_ID[npc.islandId], npc.spot));
  }
  for (const island of ISLANDS) {
    for (const landmark of island.landmarks) add('landmark', `${island.id}:${landmark.kind}`, landmark.kind.replace(/_/g, ' '), spotPosition(island, landmark.spot));
  }
  let trees = 0;
  let nearestWild: { name: string; at: { x: number; z: number } } | null = null;
  for (const wild of wildIndex().nodes) {
    const at = wild.definition.position;
    const metres = Math.hypot(at.x - x, at.z - z);
    if (metres > NEAR_METRES) continue;
    trees += 1;
    if (!nearestWild || metres < Math.hypot(nearestWild.at.x - x, nearestWild.at.z - z)) nearestWild = { name: wild.definition.name, at };
  }
  if (nearestWild) add('wild', 'nearest', nearestWild.name, nearestWild.at, `${trees} wild trees and stones within ${NEAR_METRES} m`);
  const lead = state.players[0];
  if (lead.mode !== 'canoe') add('canoe', 'canoe', state.canoe.beached ? 'the canoe, beached' : 'the canoe, afloat', state.canoe.position);
  for (const player of state.players.slice(1)) add('player', String(player.id), player.name || `player ${player.id + 1}`, player.position, player.connected ? undefined : 'away');
  for (const animal of animals) add('animal', animal.id, animal.kind, animal);
  return found.sort((first, second) => first.metres - second.metres);
}

function questLines(state: GameState): { id: QuestId; name: string; kind: string; status: string; step: number; of: number; next: string | null }[] {
  const lines = [];
  for (const [questId, quest] of Object.entries(state.quests) as [QuestId, GameState['quests'][QuestId]][]) {
    if (quest.status !== 'active' && quest.status !== 'ready') continue;
    const definition = QUESTS[questId];
    const words = questWords(state, questId);
    const nextIndex = definition.objectives.findIndex((objective, index) => quest.progress[index] < objectiveRequired(objective));
    lines.push({
      id: questId, name: definition.name, kind: definition.kind, status: quest.status, step: questStep(state, questId), of: definition.objectives.length,
      next: nextIndex < 0 ? (quest.status === 'ready' ? `hand in to ${definition.giver ? NPCS[definition.giver].name : 'nobody'}` : null)
        : `${words.objectives[nextIndex]} (${quest.progress[nextIndex]}/${objectiveRequired(definition.objectives[nextIndex])})`,
    });
  }
  return lines.sort((first, second) => (first.kind === second.kind ? 0 : first.kind === 'main' ? -1 : 1));
}

/** How far the canoe is from someone ashore, and which way. */
function canoeFrom(x: number, z: number, heading: number, at: { x: number; z: number }): { metres: number; compass: string; side: string } {
  const bearing = Math.atan2(at.x - x, -(at.z - z));
  return { metres: round(Math.hypot(at.x - x, at.z - z)), compass: compass(bearing), side: sideOf(bearing, heading) };
}

const stacks = (list: readonly { itemId: string; count: number }[]): string[] => list.map((stack) => `${stack.itemId} x${stack.count}`);

/** The moment, as JSON with a one-line summary on top. */
export function readState(app: App, extras: StateExtras): Record<string, unknown> {
  const session = app.session;
  const model = app.lastModel;
  const screen = {
    screen: session.screen,
    panels: [...session.panels.stack],
    top: session.panels.stack.at(-1) ?? null,
    settingsTab: session.isOpen('settings') ? session.panels.settingsTab : undefined,
    notebook: session.isOpen('notebook') ? session.panels.notebook ?? 'newest' : undefined,
    pickScreen: session.cast ? session.cast.marked : undefined,
    tripPlan: session.tripPlan || undefined,
    arrival: model?.arrival ? `${model.arrival.kicker}: ${model.arrival.title}` : undefined,
    builtView: session.builtView ? session.builtView.piece : undefined,
    vote: model?.vote ? 'the crew vote card' : undefined,
    confirm: session.panels.confirm?.type,
    hudShown: extras.hudShown,
    hud: model?.hud ? {
      place: model.hud.placeText, clock: model.hud.clockText, weather: model.hud.weatherText,
      prompt: model.hud.prompt ? `${model.hud.prompt.keyLabel} ${model.hud.prompt.text}` : null,
      quests: model.hud.trackers.map((tracker) => tracker.name), hint: model.hud.hint, canoe: model.hud.canoeLines.map((entry) => entry.text),
    } : null,
  };
  const game = session.game;
  const base = {
    screen, messages: extras.messages.slice(-20), errors: extras.errors.slice(-20), camera: extras.camera,
    sim: { paused: session.paused, held: extras.held, speed: session.timeScale, seed: extras.seed, tick: game?.tick ?? null, playedMinutes: game ? round(game.playedSeconds / 60) : null },
    lastJump: extras.lastJump,
  };
  if (!game) {
    return { summary: `In the lobby${screen.top ? `, ${screen.top} open` : ''}. No game is being played.`, ...base };
  }
  const lead = game.players[0];
  const x = lead.position.x;
  const z = lead.position.z;
  const island = lead.islandId ?? placeAt(x, z);
  const water = lakeAt(COUNTRY, x, z);
  const region = REGIONS_BY_ID[lead.regionId];
  const time = selectTimeOfDay(game);
  const weather = selectWeather(game);
  const meters = selectMeters(game);
  const quests = questLines(game);
  const near = nearThings(game, x, z, lead.heading, extras.animals);
  const dialogue = selectDialogue(game);
  const canoe = game.canoe;
  const placeName = island ? ISLANDS_BY_ID[island].name : null;
  const mode = lead.mode === 'canoe' ? 'Afloat' : lead.mode === 'portage' ? 'Carrying the canoe' : 'On foot';
  const ground = lead.mode === 'canoe' ? 'on open water' : 'in the bush, at no place';
  const where = `${mode} ${placeName ? `at ${placeName}` : ground}${water ? ` (water ${water}, ${region?.name ?? lead.regionId})` : ` (${region?.name ?? lead.regionId})`}`;
  const main = quests.find((quest) => quest.kind === 'main');
  const open = screen.top ?? screen.arrival ?? (screen.tripPlan ? 'trip plan' : null) ?? (screen.builtView ? 'built view' : null);
  const summary = [
    `${where}, facing ${compass(lead.heading)}`,
    `day ${time.day} ${time.clock}${time.isNight ? ' (night)' : ''}, ${weather.name.toLowerCase()}${game.weather.stormLevel > 0 ? ` (storm ${round(game.weather.stormLevel, 2)})` : ''}`,
    main ? `quest ${QUESTS[main.id].order} ${main.name}: step ${main.step} of ${main.of}${main.next ? `, next ${main.next}` : ''}` : game.flags.beacon_lit ? 'the main line is done (the fire is lit)' : 'no main quest open',
    `hunger ${Math.round(meters.hunger)}, thirst ${Math.round(meters.thirst)}, energy ${Math.round(meters.energy)}`,
    `canoe ${HULL_TIERS[canoe.hullTier].name}${canoe.beached ? ' beached' : ' afloat'}, water ${Math.round(canoe.waterLevel)}`,
    open ? `open: ${open}` : 'nothing open',
    near[0] ? `nearest: ${near[0].name} ${near[0].metres} m ${near[0].side}` : 'nothing within 40 m',
    extras.held ? 'held still by the bench' : session.paused ? 'paused while the screen is open' : `running x${session.timeScale}`,
  ].join('; ');
  return {
    summary,
    where: {
      x: round(x), y: round(lead.position.y, 2), z: round(z), mode: lead.mode, place: island, placeName, water, region: lead.regionId, regionName: region?.name,
      facing: compass(lead.heading), heading: round(lead.heading, 3), hudPlace: model?.hud?.placeText,
    },
    time: { day: time.day, clock: time.clock, hour: round(time.hour, 2), night: time.isNight },
    weather: { kind: weather.kind, next: weather.nextKind, minutesToChange: round(weather.secondsUntilChange / 60), wind: round(weather.windSpeed), storm: round(weather.stormLevel, 2) },
    meters: { hunger: round(meters.hunger), thirst: round(meters.thirst), energy: round(meters.energy), energyCap: meters.energyCap, sheltered: meters.sheltered },
    pack: {
      backpack: stacks(lead.backpack), cargo: stacks(canoe.cargo), tools: [...game.tools], selectedTool: lead.selectedTool,
      keyItems: Object.entries(game.keyItems).map(([itemId, count]) => `${ITEMS[itemId as keyof typeof ITEMS]?.name ?? itemId} x${count}`),
    },
    canoe: {
      hull: HULL_TIERS[canoe.hullTier].id, tier: canoe.hullTier, parts: canoe.attachments.map((id) => ATTACHMENTS[id].name), beached: canoe.beached,
      water: round(canoe.waterLevel), sail: canoe.sailRaised, lantern: canoe.lanternLit, x: round(canoe.position.x), z: round(canoe.position.z),
      ...(lead.mode === 'canoe' ? { aboard: true } : canoeFrom(x, z, lead.heading, canoe.position)),
      carriedBy: canoe.portagedBy.length > 0 ? canoe.portagedBy : undefined,
    },
    quests,
    questsDone: Object.values(game.quests).filter((quest) => quest.status === 'completed').length,
    jars: game.bottlesFound.length,
    placesReached: game.reachedPlaces?.length ?? 0,
    character: lead.character ?? null,
    crew: game.players.length,
    dialogue: dialogue ? { with: dialogue.name, says: dialogue.text, options: dialogue.options.map((option) => option.text) } : null,
    near,
    ...base,
  };
}
