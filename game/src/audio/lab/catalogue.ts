/**
 * Everything the lab page can play: one entry per one-shot (through a real
 * game event wherever one exists), the world presets, and the self-test rows.
 */
import { NODES, REGIONS_BY_ID } from '../../data/index.ts';
import type { NodeTypeId, RegionId } from '../../data/index.ts';
import type { GameEvent } from '../../sim/index.ts';
import type { SoundEvent } from '../engine.ts';
import { CALL_CARRY, QUIET_COUNTRY } from '../country.ts';
import { CUES, resolveEventCue, scavengeRequest } from '../cues.ts';
import type { CueRequest } from '../cues.ts';
import { createSeededRandom } from '../graph.ts';
import { LOBBY_INPUTS } from '../layers.ts';
import type { LayerInputs } from '../layers.ts';
import type { VoiceBuilder } from '../voices.ts';

/** Id of the first placed node of a type. */
export function nodeOfType(typeId: NodeTypeId): string {
  const node = NODES.find((candidate) => candidate.typeId === typeId);
  if (!node) throw new Error(`No node of type ${typeId} is placed`);
  return node.id;
}

export interface LabSound {
  group: string;
  label: string;
  /** The game event that triggers it, when there is one. */
  event: GameEvent | null;
  /** What the event resolves to, or the cue played directly. */
  request: CueRequest;
}

/** The distances at which a walker normally flushes each animal. */
export const BRUSH_EXAMPLES = [
  { label: 'Snowshoe hare', event: { type: 'brush_rustle', animal: 'hare', playerId: 0, distance: 6, pan: -.65 } },
  { label: 'Red squirrel', event: { type: 'brush_rustle', animal: 'squirrel', playerId: 0, distance: 4.8, pan: .65 } },
] as const satisfies readonly { label: string; event: SoundEvent }[];

const NO_MISSING = { items: [], tools: [], station: null, hullTier: null, attachments: [], flag: null };

function fromEvent(group: string, label: string, event: GameEvent): LabSound {
  const request = resolveEventCue(event, { state: null });
  if (!request) throw new Error(`${event.type} is silent: it cannot be a lab sound`);
  return { group, label, event, request };
}

function direct(group: string, label: string, request: CueRequest | null): LabSound {
  if (!request) throw new Error(`No cue for ${label}`);
  return { group, label, event: null, request };
}

const harvest = (label: string, typeId: NodeTypeId): LabSound =>
  fromEvent('Scavenging', label, { type: 'harvest_started', nodeId: nodeOfType(typeId) });

/** The regions by their names in the game (`data/world.ts`): kinds of water. */
const REGION_NAMES: Record<RegionId, string> = {
  shallows: REGIONS_BY_ID.shallows.name, reach: REGIONS_BY_ID.reach.name, narrows: REGIONS_BY_ID.narrows.name,
  fog: REGIONS_BY_ID.fog.name,
};

export const LAB_SOUNDS: LabSound[] = [
  fromEvent('Items', 'Item gained', { type: 'item_gained', itemId: 'driftwood', count: 1, container: 'backpack' }),
  fromEvent('Items', 'Tool or key item gained', { type: 'item_gained', itemId: 'hatchet', count: 1, container: 'belt' }),
  fromEvent('Items', 'Item lost', { type: 'item_lost', itemId: 'driftwood', count: 1 }),
  fromEvent('Items', 'Left behind, no room', {
    type: 'item_left_behind', nodeId: nodeOfType('driftwood_pile'), itemId: 'driftwood', count: 1,
  }),

  direct('Scavenging', 'Chop: spruce with the hatchet', scavengeRequest(nodeOfType('spruce'), 1)),
  harvest('Chop: stone outcrop', 'stone_outcrop'),
  harvest('Pry: crate', 'crate'),
  harvest('Pry: machinery', 'machinery'),
  harvest('Pry: birch bark', 'birch'),
  harvest('Rummage: driftwood', 'driftwood_pile'),
  harvest('Rummage: junk heap', 'junk_heap'),
  harvest('Rummage: clay bank', 'clay_bank'),
  harvest('Pick: berries', 'berry_bush'),
  harvest('Pick: spruce gum', 'spruce'),
  harvest('Splash: fishing spot', 'fishing_spot'),
  fromEvent('Scavenging', 'Blocked, tool missing', {
    type: 'harvest_blocked', nodeId: nodeOfType('crate'), missing: NO_MISSING,
  }),
  fromEvent('Scavenging', 'Node depleted', { type: 'node_depleted', nodeId: nodeOfType('berry_bush') }),

  fromEvent('Crafting', 'Craft by hand', { type: 'crafted', recipeId: 'rope', count: 1 }),
  fromEvent('Crafting', 'Craft at the fire', { type: 'crafted', recipeId: 'pitch', count: 1 }),
  fromEvent('Crafting', 'Craft at the bench', { type: 'crafted', recipeId: 'plank', count: 1 }),
  fromEvent('Crafting', 'Craft in the smoker', { type: 'crafted', recipeId: 'smoked_fish', count: 1 }),
  fromEvent('Crafting', 'Craft at the forge', { type: 'crafted', recipeId: 'hardware', count: 1 }),

  fromEvent('Survival', 'Pull the bell rope', { type: 'bell_rung' }),
  fromEvent('Survival', 'Eat', { type: 'ate', itemId: 'berries' }),
  fromEvent('Survival', 'Drink', { type: 'drank', itemId: 'clean_water' }),
  direct('Survival', 'Bail, one scoop', { cue: 'bail' }),
  fromEvent('Survival', 'Hunger low', { type: 'meter_low', meter: 'hunger' }),
  fromEvent('Survival', 'Thirst low', { type: 'meter_low', meter: 'thirst' }),
  fromEvent('Survival', 'Energy low', { type: 'meter_low', meter: 'energy' }),

  fromEvent('Building', 'Attachment built', { type: 'attachment_built', attachmentId: 'outrigger_port' }),
  fromEvent('Building', 'Hull upgraded', { type: 'hull_upgraded', tier: 2 }),

  fromEvent('Quests', 'Quest started', { type: 'quest_started', questId: 'first_haul' }),
  fromEvent('Quests', 'Quest advanced', {
    type: 'quest_advanced', questId: 'first_haul', objectiveIndex: 0, progress: 1, required: 3,
  }),
  fromEvent('Quests', 'Quest ready to turn in', { type: 'quest_ready', questId: 'odile_windfall' }),
  fromEvent('Quests', 'Quest completed', { type: 'quest_completed', questId: 'first_haul' }),

  fromEvent('Finds', 'Jar opened', { type: 'bottle_found', bottleId: 'bottle_01' }),
  fromEvent('Finds', 'Sunk load hauled', { type: 'cache_hauled', nodeId: nodeOfType('wreck_buoy') }),
  fromEvent('Finds', 'Fish caught', { type: 'fish_caught' }),
  fromEvent('Finds', 'Rain collected', { type: 'rain_collected' }),
  fromEvent('Finds', 'Planter harvested', { type: 'planter_harvested' }),

  fromEvent('Weather and water', 'Storm warning', { type: 'storm_warning', secondsUntilStorm: 90 }),
  fromEvent('Weather and water', 'Rough water', { type: 'rough_water', roughness: 2, stability: 1 }),
  fromEvent('Weather and water', 'Swamping warning', { type: 'swamping_warning', waterLevel: 70 }),

  fromEvent('Failing', 'Capsized', { type: 'capsized' }),
  fromEvent('Failing', 'Exhausted', { type: 'exhausted' }),
  fromEvent('Failing', 'Washed ashore', { type: 'washed_ashore', cause: 'capsized', islandId: 'home_knoll', lost: [] }),

  fromEvent('Canoe and shore', 'Beached', { type: 'canoe_beached', islandId: 'home_knoll' }),
  fromEvent('Canoe and shore', 'Launched', { type: 'canoe_launched' }),
  fromEvent('Canoe and shore', 'Boarded', { type: 'boarded' }),
  fromEvent('Canoe and shore', 'Landed', { type: 'landed', islandId: 'home_knoll' }),
  fromEvent('Canoe and shore', 'Slept', { type: 'slept', hours: 8, islandId: 'home_knoll' }),
  fromEvent('Canoe and shore', 'Lantern lit', { type: 'lantern_toggled', lit: true }),
  fromEvent('Canoe and shore', 'Lantern out', { type: 'lantern_toggled', lit: false }),
  fromEvent('Canoe and shore', 'Sail raised', { type: 'sail_changed', raised: true }),
  fromEvent('Canoe and shore', 'Sail lowered', { type: 'sail_changed', raised: false }),

  fromEvent('The portage', 'Canoe lifted', { type: 'portage_lifted' }),
  fromEvent('The portage', 'Took hold beside a crewmate', { type: 'portage_held' }),
  fromEvent('The portage', 'Let go', { type: 'portage_let_go' }),
  fromEvent('The portage', 'Set down on the ground', { type: 'portage_set_down', afloat: false }),
  fromEvent('The portage', 'Set down on the water', { type: 'portage_set_down', afloat: true }),

  ...(Object.keys(REGION_NAMES) as RegionId[]).map((regionId) =>
    fromEvent('Places', `Entered ${REGION_NAMES[regionId]}`, { type: 'region_entered', regionId })),
  fromEvent('Places', 'Place sighted', { type: 'island_discovered', islandId: 'steeple_rock' }),
  fromEvent('Places', 'Turned back by the fog', { type: 'fog_turned_back' }),

  fromEvent('Talking', 'Dialogue opened', { type: 'dialogue_opened', npcId: 'wren' }),
  fromEvent('Talking', 'Dialogue closed', { type: 'dialogue_closed', npcId: 'wren' }),

  // The country, as heard close to: in the game each plays from the clock and the place, quieter and darker with
  // the distance (`country.ts`).
  direct('The country', 'Wren\'s bell at Bell Dock (07:00, 21:00)', { cue: 'country_bell', distance: 20 }),
  direct('The country', 'Wren\'s bell from across the lake', { cue: 'country_bell', distance: 700 }),
  direct('The country', 'Three clicks on the radio (dusk)', { cue: 'country_clicks' }),
  direct('The country', 'Wolves across the water (night)', { cue: 'country_wolves', distance: 300 }),
  direct('The country', 'Raven', { cue: 'country_raven', distance: 60 }),
  direct('The country', 'Whisky jack', { cue: 'country_jay', distance: 15 }),
  direct('The country', 'Gulls on Gull Rock', { cue: 'country_gulls', distance: 30 }),
  direct('The country', 'Beaver\'s tail slap', { cue: 'country_beaver', distance: 25 }),

  // The last act: the tom part fires `plane_passed` and `tom_met` (wave 7 seams; until that merge the lab plays
  // their cues by name).
  direct('The last act', 'Finding Tom', { cue: 'tom_met' }),
  fromEvent('The last act', 'Dad\'s fire catching (cue and finale)', { type: 'game_completed' }),
  direct('The last act', 'The plane answering', { cue: 'plane_passed' }),
];

/** Seconds from the start of a cue to the end of its last partial, reverb not counted. */
export function cueSeconds(request: CueRequest): number {
  let end = 0;
  const span = (options: { at?: number; attack?: number; hold?: number; decay: number }): void => {
    end = Math.max(end, (options.at ?? 0) + (options.attack ?? 0.004) + (options.hold ?? 0) + options.decay);
  };
  const recorder: VoiceBuilder = {
    start: 0, random: createSeededRandom(1), tone: span, noise: span, bell: span, length: () => end,
  };
  CUES[request.cue].play(recorder, request);
  return end;
}

// --- World presets ---------------------------------------------------------------

export interface WorldPreset {
  label: string;
  inputs: LayerInputs;
}

const BASE: LayerInputs = { ...LOBBY_INPUTS, hour: 10, windSpeed: 3, openWater: 0.3 };

export const WORLD_PRESETS: WorldPreset[] = [
  { label: 'Calm morning', inputs: { ...BASE, hour: 7, windSpeed: 2.5, openWater: 0.1 } },
  {
    label: 'Paddling open water',
    inputs: {
      ...BASE, regionId: 'reach', roughness: 2, windSpeed: 4, canoeSpeed: 2.2, paddling: 'paddle', openWater: 0.9,
      hour: 14, hullWater: 0.15,
    },
  },
  {
    label: 'Storm on fast water',
    inputs: {
      ...BASE, regionId: 'narrows', weatherKind: 'storm', roughness: 4, windSpeed: 11, rain: 1, stormLevel: 1,
      canoeSpeed: 3, paddling: 'power', openWater: 0.8, hour: 16, hullWater: 0.6,
    },
  },
  {
    label: 'Night by the fire',
    inputs: {
      ...BASE, hour: 23.5, windSpeed: 1.5, aboard: false, onFoot: true, nearFire: true, openWater: 0,
      heightAboveWater: 2, nearCanoe: false,
    },
  },
  {
    label: 'Fog at dawn',
    inputs: { ...BASE, regionId: 'fog', weatherKind: 'fog', fog: 1, hour: 6, windSpeed: 1, roughness: 3, openWater: 1 },
  },
  { label: 'Dusk on open water', inputs: { ...BASE, regionId: 'reach', roughness: 2, hour: 20.5, windSpeed: 2, openWater: 1 } },
  {
    label: 'Night at Wolf Sand',
    inputs: {
      ...BASE, regionId: 'fog', hour: 23, windSpeed: 1, aboard: false, onFoot: true, nearFire: true, openWater: 0,
      heightAboveWater: 1.5, nearCanoe: false, country: { ...QUIET_COUNTRY, wolves: 0, camp: 0 },
    },
  },
  {
    label: 'Ashore on Gull Rock',
    inputs: {
      ...BASE, hour: 13, windSpeed: 4, aboard: false, onFoot: true, openWater: 0, heightAboveWater: 1,
      nearCanoe: true, country: { ...QUIET_COUNTRY, gulls: 0 },
    },
  },
  {
    label: 'Dusk at Trout Dam',
    inputs: {
      ...BASE, hour: 20, windSpeed: 1, openWater: 0.2, country: { ...QUIET_COUNTRY, beaver: 60, camp: 40 },
    },
  },
  {
    label: 'Morning at a camp',
    inputs: {
      ...BASE, hour: 8, windSpeed: 2, aboard: false, onFoot: true, openWater: 0, heightAboveWater: 2, nearCanoe: false,
      country: { ...QUIET_COUNTRY, camp: 0 },
    },
  },
  {
    label: 'Walking in the rain',
    inputs: {
      ...BASE, weatherKind: 'rain', rain: 0.65, windSpeed: 5, aboard: false, onFoot: true, footSpeed: 2.6, openWater: 0,
      heightAboveWater: 3, nearCanoe: false, hour: 15,
    },
  },
];

/**
 * As quiet as the world gets: ashore, high up, no wind, far from the trees.
 * Self-test rows add one thing to it. A trace of the water bed and the odd
 * distant bird remain, which is why those rows are judged on their RMS.
 */
const STILL: LayerInputs = {
  ...BASE, roughness: 0, windSpeed: 0, aboard: false, onFoot: true, nearCanoe: false, heightAboveWater: 30,
  openWater: 1, hour: 12,
};
const AFLOAT: LayerInputs = { ...STILL, aboard: true, onFoot: false, nearCanoe: true, heightAboveWater: 0 };

export interface LayerRow {
  label: string;
  inputs: LayerInputs;
  seconds: number;
}

/** Each continuous layer on its own, then the presets, for the self-test. */
export const LAYER_ROWS: LayerRow[] = [
  { label: 'Water lapping, roughness 1', inputs: { ...AFLOAT, roughness: 1 }, seconds: 16 },
  { label: 'Water lapping, roughness 4', inputs: { ...AFLOAT, roughness: 4 }, seconds: 16 },
  { label: 'Wind, 4 m/s', inputs: { ...STILL, windSpeed: 4 }, seconds: 16 },
  { label: 'Wind, 12 m/s', inputs: { ...STILL, windSpeed: 12 }, seconds: 16 },
  { label: 'Wind in the pines, 8 m/s near land', inputs: { ...STILL, windSpeed: 8, openWater: 0 }, seconds: 16 },
  { label: 'Rain, steady', inputs: { ...STILL, rain: 0.65, weatherKind: 'rain' }, seconds: 16 },
  { label: 'Storm bed and thunder', inputs: { ...STILL, stormLevel: 1, weatherKind: 'storm' }, seconds: 30 },
  { label: 'Hull wash and paddle strokes, 2.2 m/s', inputs: { ...AFLOAT, canoeSpeed: 2.2, paddling: 'paddle' }, seconds: 16 },
  { label: 'Hull wash and power strokes, 3.2 m/s', inputs: { ...AFLOAT, canoeSpeed: 3.2, paddling: 'power' }, seconds: 16 },
  { label: 'Slosh, hull 90% full', inputs: { ...AFLOAT, hullWater: 0.9 }, seconds: 16 },
  { label: 'Bailing', inputs: { ...AFLOAT, hullWater: 0.5, bailing: true }, seconds: 12 },
  { label: 'Fire in reach', inputs: { ...STILL, nearFire: true }, seconds: 16 },
  { label: 'Crickets, night at a camp', inputs: { ...STILL, hour: 1, openWater: 0, country: { ...QUIET_COUNTRY, camp: 0 } }, seconds: 16 },
  { label: 'Crickets, night away from any camp', inputs: { ...STILL, hour: 1, openWater: 0 }, seconds: 16 },
  {
    label: 'Wolves, night at Wolf Sand', seconds: 90,
    inputs: { ...STILL, hour: 1, openWater: 0, country: { ...QUIET_COUNTRY, wolves: 0 } },
  },
  {
    label: 'Raven and whisky jack, day at a camp', seconds: 60,
    inputs: { ...STILL, hour: 11, openWater: 0, country: { ...QUIET_COUNTRY, camp: 0 } },
  },
  {
    label: 'Gulls, ashore on Gull Rock', seconds: 30,
    inputs: { ...STILL, hour: 13, openWater: 0, country: { ...QUIET_COUNTRY, gulls: 0 } },
  },
  {
    label: 'Beaver, dusk by the lodge', seconds: 90,
    inputs: { ...STILL, hour: 20, openWater: 0, country: { ...QUIET_COUNTRY, beaver: CALL_CARRY.beaver.reference } },
  },
  { label: 'Day birds, dawn', inputs: { ...STILL, hour: 6.5, openWater: 0 }, seconds: 30 },
  { label: 'Loons, night on open water', inputs: { ...AFLOAT, hour: 1, openWater: 1 }, seconds: 45 },
  { label: 'Fog hush', inputs: { ...STILL, fog: 1, weatherKind: 'fog' }, seconds: 16 },
  { label: 'Footsteps, walking', inputs: { ...STILL, footSpeed: 2.6 }, seconds: 10 },
  { label: 'Footsteps, running', inputs: { ...STILL, footSpeed: 4.4 }, seconds: 10 },
  { label: 'Footsteps, wading', inputs: { ...STILL, footSpeed: 2.6, wading: true, heightAboveWater: 0 }, seconds: 10 },
  ...WORLD_PRESETS.map((preset) => ({ label: `Scene: ${preset.label}`, inputs: preset.inputs, seconds: 30 })),
];

export interface MusicRow {
  label: string;
  scene: 'lobby' | 'game' | 'credits';
  inputs: LayerInputs | null;
  finale: boolean;
  seconds: number;
}

export const MUSIC_ROWS: MusicRow[] = [
  { label: 'Lobby theme', scene: 'lobby', inputs: null, finale: false, seconds: 60 },
  { label: 'Calm water, day, clear', scene: 'game', inputs: { ...BASE, regionId: 'shallows', hour: 12 }, finale: false, seconds: 60 },
  {
    label: 'Open water, dusk, rain', scene: 'game', finale: false, seconds: 60,
    inputs: { ...BASE, regionId: 'reach', hour: 20, weatherKind: 'rain' },
  },
  { label: 'Fast water, night, clear', scene: 'game', inputs: { ...BASE, regionId: 'narrows', hour: 1 }, finale: false, seconds: 60 },
  {
    label: 'Fog, dawn, fog', scene: 'game', finale: false, seconds: 60,
    inputs: { ...BASE, regionId: 'fog', hour: 6, weatherKind: 'fog', fog: 1 },
  },
  {
    label: 'Open water, day, storm (thinned)', scene: 'game', finale: false, seconds: 60,
    inputs: { ...BASE, regionId: 'reach', hour: 12, weatherKind: 'storm', stormLevel: 1 },
  },
  { label: 'Credits', scene: 'credits', inputs: null, finale: false, seconds: 60 },
  { label: 'Finale (Dad\'s fire)', scene: 'game', inputs: { ...BASE, regionId: 'fog', hour: 21 }, finale: true, seconds: 30 },
];
