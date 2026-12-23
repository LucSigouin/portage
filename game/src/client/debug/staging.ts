/**
 * Staged states for `?shot=` and `?at=`. Each starts from a real game the
 * bot played to some quest (a fraction of a second, headless), then places
 * the player and the canoe by hand so the same picture comes up every time.
 *
 * This is the one place client code writes to a `GameState` directly. It is
 * a staging tool for screenshots, the same way the test helpers stage a scene.
 */
import { FALLS, fallsPoint } from '../../data/falls.ts';
import { BOT_SEED, runBot } from '../../bot/bot.ts';
import {
  ATTACHMENT_IDS, BOTTLE_IDS, ISLANDS_BY_ID, MAIN_QUESTS, NODES_BY_ISLAND, NPCS, TUNING, WEATHER, isStackable, spotPosition,
} from '../../data/index.ts';
import type { IslandId, ItemId, QuestId, WeatherKind } from '../../data/index.ts';
import { gateLanding } from '../../data/gate.ts';
import { CHARACTER_IDS } from '../../data/cast.ts';
import {
  FIXED_STEP, NEUTRAL_INPUT, nodeYaw, addPlayer, bodyBlocked, clearSpot, createGame, dispatch, drainEvents, freeSpotNear, groundHeight, landingBerth, regionAt, setConnected, step, terrainHeight,
} from '../../sim/index.ts';
import type { GameState, StepInput } from '../../sim/index.ts';
import type { OpenablePanelId } from '../intents.ts';
import type { BottleId } from '../../data/index.ts';
import { placeAt, placeLanding, placeNear } from '../../sim/country.ts';
import { parseDebugParameters } from './parameters.ts';
import { clearOfFog, offLanding, openWater } from './waters.ts';
import { stagePortage } from './portagestage.ts';
import { stageLastAct } from './lastactstage.ts';
import { ANIMALS_SHOT_HOUR, animalsShotPoint } from '../../look/animals/stage.ts';
import type { DebugParameters, ShotName } from './parameters.ts';

export interface StagedShot {
  /** The game to show, or null for the lobby. */
  state: GameState | null;
  /** A panel to open on top. */
  panel: OpenablePanelId | null;
  /** Where to put the camera. Offsets are added to the "straight behind" pose. */
  camera: { yawOffset?: number; pitch?: number; distance?: number } | null;
  /** A jar to show on its card, as it is the moment it is found (`viewmodels/notebook.ts`). */
  note?: BottleId;
}

/** A real game, played by the bot until a quest is done. Null plays nothing. */
export function gameAfterQuest(seed: number, questId: QuestId | null): GameState {
  if (questId === null) {
    const state = createGame(seed);
    drainEvents(state);
    return state;
  }
  const report = runBot({ seed, untilQuest: questId });
  drainEvents(report.state);
  return report.state;
}

/**
 * Fill a staged game up to `crew` players. The extra ones are away stand-ins
 * beside player 0: in the canoe when player 0 is aboard, standing in a row
 * next to them when they are ashore.
 *
 * Every staged game comes through here, so this is also where `&cast=` dresses it (`stageCast`): left out, the
 * address the page was opened with says who, and away from a browser nobody is changed.
 */
export function addIdleCrew(state: GameState, crew: number, cast: DebugParameters['cast'] = castOfAddress()): GameState {
  const lead = state.players[0];
  while (state.players.length < crew) {
    const extra = addPlayer(state);
    if (!extra) break;
    // Nobody plays a stand-in: they are away, so they never starve and never hold up the night.
    setConnected(state, extra.id, false, true);
    if (lead.mode !== 'foot') continue;
    // A step to the lead's right for each one. Where that is in the water or in something solid (a spot is solid
    // now: Luc, Round 4), the nearest clear ground that nobody stands on, as for a crew stepping ashore.
    const side = lead.heading + Math.PI / 2;
    const reach = 0.9 * (state.players.length - 1);
    const x = lead.position.x + Math.sin(side) * reach;
    const z = lead.position.z - Math.cos(side) * reach;
    extra.mode = 'foot';
    extra.seat = null;
    extra.islandId = lead.islandId;
    extra.heading = lead.heading;
    const spot = clearSpot(state, extra, terrainHeight(x, z) >= 0 ? { x, z } : lead.position);
    extra.position = { x: spot.x, y: groundHeight(spot.x, spot.z), z: spot.z };
    extra.regionId = regionAt(spot.x, spot.z).id;
  }
  return stageCast(state, cast);
}

/** `&cast=` of the address this page was opened with. Null where there is no address (the unit tests, the bot). */
function castOfAddress(): DebugParameters['cast'] {
  return typeof location === 'undefined' ? null : parseDebugParameters(location.search).cast;
}

/**
 * Who a staged game's players are drawn as. An id: the local player (player 0) is that one of the cast, the
 * rest as they were. `mix`: each player is the next of the four, so a crew of four is one of each. Null: nothing.
 */
export function stageCast(state: GameState, cast: DebugParameters['cast']): GameState {
  if (cast === 'mix') state.players.forEach((player, index) => { player.character = CHARACTER_IDS[index % CHARACTER_IDS.length]; });
  else if (cast !== null && state.players[0]) state.players[0].character = cast;
  return state;
}

/** The game at the start of main quest `number` (1 to 12). */
export function gameAtQuest(seed: number, number: number): GameState {
  const previous = MAIN_QUESTS.find((quest) => quest.order === number - 1);
  return gameAfterQuest(seed, previous ? previous.id : null);
}

export function teleport(state: GameState, islandId: IslandId, x: number, z: number): void {
  state.players[0].mode = 'foot';
  state.players[0].seat = null;
  state.players[0].islandId = islandId;
  state.players[0].position = { x, y: groundHeight(x, z), z };
  // A shot held still never takes a step, so the rules never look round: the region is set where the player is put
  // (a point in the Narrows said "THE SHALLOWS", the new game's).
  state.players[0].regionId = regionAt(x, z).id;
}

/** Beach the canoe on an island's landing and stand the player at its bow. */
export function beachAt(state: GameState, islandId: IslandId): void {
  const berth = landingBerth(islandId, state.canoe.hullTier);
  state.canoe.position = { x: berth.x, y: 0, z: berth.z };
  state.canoe.heading = berth.heading;
  state.canoe.speed = 0;
  state.canoe.beached = true;
  state.canoe.sailRaised = false;
  state.canoe.waterLevel = 0;
  state.canoe.lastBeached = { ...berth, islandId };
  // Ahead of the bow on the first dry ground: a lake's shore shelves more gently than an island's did, and 2.2 m
  // ahead of the berth is ankle-deep water at most landings.
  let ahead = 2.2;
  while (ahead < 14 && terrainHeight(berth.x + Math.sin(berth.heading) * ahead, berth.z - Math.cos(berth.heading) * ahead) < 0.05) ahead += 0.2;
  const bowX = berth.x + Math.sin(berth.heading) * ahead;
  const bowZ = berth.z - Math.cos(berth.heading) * ahead;
  const stand = freeSpotNear(bowX, bowZ, 3) ?? { x: bowX, z: bowZ };
  teleport(state, islandId, stand.x, stand.z);
  state.players[0].heading = berth.heading;
  if (!state.discoveredIslands.includes(islandId)) state.discoveredIslands.push(islandId);
}

/** Put the canoe afloat with the player aboard. */
export function floatAt(state: GameState, x: number, z: number, heading: number): void {
  state.players[0].mode = 'canoe';
  // The stern seat is the paddler's. Without it a staged crew would hand it to the next player.
  state.players[0].seat = 0;
  state.players[0].islandId = null;
  state.players[0].position = { x, y: 0, z };
  state.players[0].regionId = regionAt(x, z).id;
  state.players[0].heading = heading;
  state.canoe.position = { x, y: 0, z };
  state.canoe.heading = heading;
  state.canoe.speed = 0;
  state.canoe.beached = false;
}

function give(state: GameState, itemId: ItemId, count: number, container: 'backpack' | 'cargo'): void {
  if (!isStackable(itemId)) return;
  const stacks = container === 'backpack' ? state.players[0].backpack : state.canoe.cargo;
  const existing = stacks.find((stack) => stack.itemId === itemId);
  if (existing) existing.count = Math.min(TUNING.inventory.stackSize, existing.count + count);
  else stacks.push({ itemId, count });
}

export function setClock(state: GameState, hour: number): void {
  const day = Math.floor(state.time / TUNING.time.daySeconds);
  state.time = day * TUNING.time.daySeconds + hour * TUNING.time.hourSeconds;
}

export function setWeather(state: GameState, kind: WeatherKind): void {
  const weather = state.weather;
  weather.kind = kind;
  weather.secondsRemaining = 240;
  weather.nextKind = kind === 'clear' ? 'rain' : 'clear';
  weather.stormLevel = kind === 'storm' ? 1 : 0;
  weather.windSpeed = WEATHER[kind].maximumWind;
  weather.windTarget = WEATHER[kind].maximumWind;
}

/** Let the staged scene settle for a moment, then forget the events. */
function settle(state: GameState, seconds: number, input: Partial<StepInput> = {}): void {
  for (let tick = 0; tick < seconds / FIXED_STEP; tick += 1) step(state, { ...NEUTRAL_INPUT, ...input }, FIXED_STEP);
  drainEvents(state);
}

const game = (state: GameState, panel: OpenablePanelId | null = null, camera: StagedShot['camera'] = null): StagedShot => ({
  state, panel, camera,
});

/** What the two shots that take a place or a point are asked for (`?shot=place&id=`, `?shot=at&x=&z=&h=`). */
export interface ShotAsk {
  placeId?: IslandId | null;
  point?: { x: number; z: number; heading: number } | null;
}

/** What a place shot looks at: the camp's fire, or with no camp the first landmark, or the place's middle. */
export function placeSight(placeId: IslandId): { x: number; z: number } {
  const definition = ISLANDS_BY_ID[placeId];
  if (definition.camp) return spotPosition(definition, definition.camp.spot);
  if (definition.landmarks[0]) return spotPosition(definition, definition.landmarks[0].spot);
  return { x: definition.center.x, z: definition.center.z };
}

/** How far from a solid thing a staged eye keeps, metres: a spruce's boughs reach about 3 m from its trunk. */
export const EYE_CLEARANCE_METRES = 3.5;

/**
 * Which way round a figure a staged camera stands so no tree or rock is on it: the turn from straight behind
 * (radians, as `yawOffset`), the smallest of 16 either way whose eye point is `EYE_CLEARANCE_METRES` from every
 * solid thing and on dry ground or water alike, and whose line to the figure has nothing within a metre and a half
 * past the figure's own first two metres. Straight behind when nothing is clear.
 */
export function clearYaw(x: number, z: number, heading: number, distance: number, pitch: number): number {
  const flat = distance * Math.cos(pitch);
  for (let step = 0; step <= 16; step += 1) {
    for (const side of step === 0 ? [1] : [1, -1]) {
      const offset = side * step * (Math.PI / 16);
      const yaw = heading + offset;
      const at = (metres: number): { x: number; z: number } => ({ x: x - Math.sin(yaw) * metres, z: z + Math.cos(yaw) * metres });
      const eye = at(flat);
      if (bodyBlocked(eye.x, eye.z, EYE_CLEARANCE_METRES)) continue;
      let clear = true;
      for (let metres = 2; metres < flat && clear; metres += 1) {
        const point = at(metres);
        clear = !bodyBlocked(point.x, point.z, 1.5);
      }
      if (clear) return offset;
    }
  }
  return 0;
}

/** How far astern of the canoe the beacon shot's eye stands, metres. */
export const BEACON_SHOT_BACK = 13;

/** How far the beacon shot's bow is turned off the tower, radians (negative is to the left): the tower stands right of the mast. */
export const BEACON_SHOT_BOW_OFF = -0.22;

/**
 * The least distance from the beacon shot's canoe to the place's middle, metres. The Cairn (the lore's) stands by
 * the water: its nearest clear water was 45 m off, and the lamp hung over the top of the picture. Clear water ends
 * about 64 m out (the banks of fog stand past it).
 */
export const BEACON_SHOT_AWAY = 60;

/** How far below its sight a place shot's figure may stand, metres, before it is moved to the uphill side. */
export const PLACE_SHOT_STEP_UP = 1.2;

/** How far from its sight a place shot stands, metres. */
export const PLACE_SHOT_METRES = 8;

/**
 * Stand on foot at a place, as the place shot does (`?shot=place`): the canoe beached on its landing, the figure 8 m
 * from its camp's fire on the landing's side and facing it, or on a hillside on the highest clear ground round the
 * camp (`uphill`). Also the bench's `goto` (`src/bench/`), on whatever game is being played.
 */
export function standAtPlace(state: GameState, placeId: IslandId): { uphill: boolean } {
  beachAt(state, placeId);
  const sight = placeSight(placeId);
  const shore = placeLanding(placeId).shore;
  const span = Math.hypot(shore.x - sight.x, shore.z - sight.z) || 1;
  // Never past the landing's shore: a camp closer to it than 8 m is seen from the waterline.
  const back = Math.min(PLACE_SHOT_METRES, span);
  let wantX = sight.x + ((shore.x - sight.x) / span) * back;
  let wantZ = sight.z + ((shore.z - sight.z) / span) * back;
  // On a hillside the landing's side is downhill of the camp: the eye behind the figure looks into the slope and
  // the camp is cut off at the top of the picture (seen at the Beacon and Fire Tower Ridge). There the figure
  // stands on the highest clear ground 8 m round the camp, and the picture is the camp from above it.
  const sightHeight = terrainHeight(sight.x, sight.z);
  let uphill = false;
  if (sightHeight - terrainHeight(wantX, wantZ) > PLACE_SHOT_STEP_UP) {
    uphill = true;
    let top = terrainHeight(wantX, wantZ);
    for (let index = 0; index < 16; index += 1) {
      const bearing = (index / 16) * 2 * Math.PI;
      const x = sight.x + Math.sin(bearing) * PLACE_SHOT_METRES;
      const z = sight.z - Math.cos(bearing) * PLACE_SHOT_METRES;
      if (placeAt(x, z) !== placeId || bodyBlocked(x, z) || terrainHeight(x, z) <= top) continue;
      top = terrainHeight(x, z);
      wantX = x;
      wantZ = z;
    }
  }
  const stand = freeSpotNear(wantX, wantZ, 6) ?? { x: wantX, z: wantZ };
  teleport(state, placeId, stand.x, stand.z);
  state.players[0].heading = Math.atan2(sight.x - stand.x, -(sight.z - stand.z));
  return { uphill };
}

/**
 * Build the state for a named shot. The same name, seed and ask always give the same state.
 * Where each stands is found from the lake country's own rules (`waters.ts`, `sim/country.ts`): no shot names a point.
 */
export function stageShot(name: ShotName, seed: number = BOT_SEED, ask: ShotAsk = {}): StagedShot {
  switch (name) {
    case 'lobby':
      return { state: null, panel: null, camera: null };
    // The pick screen over the save slots, as a new game meets it. The session opens it (`debug/index.ts`): it has no menu line.
    case 'cast':
      return { state: null, panel: 'save_slots', camera: null };
    case 'settings':
      return { state: null, panel: 'settings', camera: null };
    case 'fishing':
    case 'bank': {
      const state = gameAfterQuest(seed, 'stop_the_leak');
      const lead = state.players[0];
      if (!state.tools.includes('fishing_rod')) state.tools.push('fishing_rod');
      lead.selectedTool = 'fishing_rod';
      lead.backpack = [];
      state.canoe.cargo = [];
      state.canoe.waterLevel = 0;
      setClock(state, 7.2);
      setWeather(state, 'clear');
      state.weather.secondsRemaining = 3600;
      if (name === 'fishing') {
        const water = offLanding(ask.placeId ?? 'home_knoll', 56, 24);
        floatAt(state, water.x, water.z, water.heading + .45);
        state.canoe.attachments.push('fishing_rig');
        dispatch(state, { type: 'fish', action: 'start' });
      } else {
        beachAt(state, 'home_knoll');
        const bank = NODES_BY_ISLAND.home_knoll.find(n => n.typeId === 'fishing_spot')!;
        const yaw = nodeYaw(bank.id);
        teleport(state, 'home_knoll', bank.position.x + 1.6 * Math.sin(yaw), bank.position.z + 1.6 * Math.cos(yaw));
        lead.heading = -yaw;
        dispatch(state, { type: 'scavenge' });
      }
      drainEvents(state);
      return game(state);
    }
    case 'play': {
      const state = gameAfterQuest(seed, 'stop_the_leak');
      // Open water of the Shallows, the home lake, bow down its longest run.
      const water = openWater('shallows');
      floatAt(state, water.x, water.z, water.heading);
      setClock(state, 10);
      setWeather(state, 'clear');
      settle(state, 4, { paddle: 1 });
      // The picture carries the bail hint, so the hint card is in it for every check that reads this shot.
      // The water is set here: how much the bot's road left aboard changes whenever the canoe's speed does.
      state.canoe.waterLevel = 42;
      return game(state);
    }
    case 'island': {
      const state = gameAfterQuest(seed, 'first_haul');
      beachAt(state, 'home_knoll');
      setClock(state, 11);
      setWeather(state, 'clear');
      const node = NODES_BY_ISLAND.home_knoll.find((definition) => definition.reach === 'foot' && !state.nodes[definition.id]);
      if (node) {
        // Beside the spot, not in it: a spot is solid now (Luc, Round 4).
        const beside = freeSpotNear(node.position.x + 1.2, node.position.z + 0.6, 4) ?? { x: node.position.x + 1.2, z: node.position.z + 0.6 };
        teleport(state, 'home_knoll', beside.x, beside.z);
      }
      settle(state, 0.2);
      // The eye stands where no tree does: straight behind the figure it stood inside a spruce's boughs, and the
      // picture was green slabs from edge to edge (seen the day `&cam=` and the staged cameras were first drawn).
      const lead = state.players[0];
      return game(state, null, { yawOffset: clearYaw(lead.position.x, lead.position.z, lead.heading, 8, 0.42), pitch: 0.42, distance: 8 });
    }
    case 'inventory': {
      const state = gameAfterQuest(seed, 'a_proper_edge');
      beachAt(state, 'home_knoll');
      give(state, 'berries', 6, 'backpack');
      give(state, 'clean_water', 2, 'backpack');
      give(state, 'driftwood', 5, 'cargo');
      return game(state, 'inventory');
    }
    case 'crafting': {
      const state = gameAfterQuest(seed, 'a_proper_edge');
      beachAt(state, 'home_knoll');
      const camp = spotPosition(ISLANDS_BY_ID.home_knoll, ISLANDS_BY_ID.home_knoll.camp!.spot);
      // The fire is solid (Luc's list, line 1): stand beside it, not in its ring.
      const byFire = freeSpotNear(camp.x + 1.5, camp.z, 3) ?? { x: camp.x + 1.5, z: camp.z };
      teleport(state, 'home_knoll', byFire.x, byFire.z);
      give(state, 'fiber', 6, 'backpack');
      give(state, 'driftwood', 6, 'backpack');
      give(state, 'dirty_water', 2, 'backpack');
      return game(state, 'crafting');
    }
    case 'builder': {
      const state = gameAfterQuest(seed, 'ribs_and_rails');
      beachAt(state, 'home_knoll');
      give(state, 'log', 2, 'cargo');
      give(state, 'plank', 4, 'cargo');
      give(state, 'rope', 2, 'cargo');
      give(state, 'nails', 4, 'cargo');
      return game(state, 'canoe_builder');
    }
    case 'quests': {
      const state = gameAfterQuest(seed, 'the_bellkeeper');
      beachAt(state, 'steeple_rock');
      return game(state, 'quest_log');
    }
    case 'map': {
      const state = gameAfterQuest(seed, 'the_bellkeeper');
      beachAt(state, 'steeple_rock');
      return game(state, 'map');
    }
    case 'dialogue': {
      const state = gameAfterQuest(seed, 'ribs_and_rails');
      beachAt(state, 'orchard_hill');
      setClock(state, 15);
      setWeather(state, 'clear');
      const odile = spotPosition(ISLANDS_BY_ID.orchard_hill, NPCS.odile.spot);
      teleport(state, 'orchard_hill', odile.x + 1.6, odile.z + 1);
      state.players[0].heading = Math.atan2(-1.6, 1);
      dispatch(state, { type: 'talk', npcId: 'odile' });
      drainEvents(state);
      return game(state, null, { pitch: 0.3, distance: 5.5 });
    }
    // Review the complete notebook in a memory-only game without touching a player's saves.
    case 'lore': {
      const state = gameAfterQuest(seed, 'something_to_eat');
      beachAt(state, 'home_knoll');
      state.bottlesFound = [...BOTTLE_IDS];
      state.keyItems.dads_tin = 1;
      state.flags.pilot_log = state.flags.pilot_tin = true;
      return game(state, 'notebook');
    }
    // The Depot, with the first four jars found.
    case 'jar': {
      const state = gameAfterQuest(seed, 'something_to_eat');
      beachAt(state, 'home_knoll');
      state.bottlesFound = ['bottle_01', 'bottle_02', 'bottle_03', 'bottle_04'];
      return { ...game(state), note: 'bottle_04' };
    }
    // The notebook: jars 1 to 11 found but the two at places still to come (6, 8), open on jar 11.
    case 'notebook': {
      const state = gameAfterQuest(seed, 'something_to_eat');
      beachAt(state, 'home_knoll');
      state.bottlesFound = ['bottle_01', 'bottle_02', 'bottle_03', 'bottle_04', 'bottle_05', 'bottle_07', 'bottle_09', 'bottle_10', 'bottle_11'];
      return game(state, 'notebook');
    }
    case 'pause': {
      const state = gameAfterQuest(seed, 'something_to_eat');
      beachAt(state, 'home_knoll');
      return game(state, 'pause');
    }
    case 'storm': {
      const state = gameAfterQuest(seed, 'catch_the_wind');
      // Open water of the Reach: the long fetch the sail is for, and room to run before the wind.
      const water = openWater('reach');
      floatAt(state, water.x, water.z, water.heading);
      state.canoe.waterLevel = 20;
      setClock(state, 16);
      setWeather(state, 'storm');
      // The wind is pinned, so the picture never follows the bot's road: it blows the way the canoe heads, a run
      // before the wind, steady.
      state.weather.windDirection = water.heading;
      state.weather.windTurn = 0;
      dispatch(state, { type: 'set_sail', raised: true });
      settle(state, 3, { paddle: 1 });
      return game(state, null, { yawOffset: 0.5, pitch: 0.3, distance: 10 });
    }
    case 'night': {
      const state = gameAfterQuest(seed, 'through_the_narrows');
      // Open water of the Narrows, the lake the quest before it opened.
      const water = openWater('narrows');
      floatAt(state, water.x, water.z, water.heading);
      setWeather(state, 'clear');
      setClock(state, 23.5);
      if (!state.canoe.lanternLit) dispatch(state, { type: 'toggle_lantern' });
      settle(state, 3, { paddle: 1 });
      return game(state, null, { yawOffset: 0.6, pitch: 0.3, distance: 9 });
    }
    case 'upgraded': {
      const state = gameAfterQuest(seed, 'the_beacon');
      state.canoe.hullTier = 3;
      for (const attachmentId of ATTACHMENT_IDS) {
        if (!state.canoe.attachments.includes(attachmentId)) state.canoe.attachments.push(attachmentId);
      }
      // Open water of the Reach by day: the whole canoe against a wide lake.
      const water = openWater('reach');
      floatAt(state, water.x, water.z, water.heading);
      state.canoe.waterLevel = 0;
      setClock(state, 12);
      setWeather(state, 'clear');
      dispatch(state, { type: 'set_sail', raised: true });
      if (!state.canoe.lanternLit) dispatch(state, { type: 'toggle_lantern' });
      settle(state, 2);
      return game(state, null, { yawOffset: 2.45, pitch: 0.34, distance: 10.5 });
    }
    case 'beacon': {
      const state = gameAfterQuest(seed, 'the_beacon');
      // Afloat on the Fog at dusk with the Beacon's tower ahead of the bow, at the nearest water to it that no bank
      // of fog covers: not the canoe, not the eye 13 m astern, not the line from the eye to the tower. (30 m off the
      // landing, where it stood first, is inside a bank 200 m long: that picture was grey from edge to edge.)
      // The bow a little left of the tower: straight at it, the canoe's own mast stands in front of the tower's.
      const water = clearOfFog('the_beacon', BEACON_SHOT_BACK, BEACON_SHOT_BOW_OFF, 12, BEACON_SHOT_AWAY) ?? offLanding('the_beacon', 30);
      floatAt(state, water.x, water.z, water.heading);
      state.canoe.waterLevel = 0;
      setClock(state, 21.2);
      setWeather(state, 'clear');
      if (!state.canoe.lanternLit) dispatch(state, { type: 'toggle_lantern' });
      settle(state, 1);
      // Low and close astern, looking up the lake: the canoe at the foot of the picture, the tower over its bow.
      return game(state, null, { pitch: 0.07, distance: BEACON_SHOT_BACK });
    }
    // A place by its id: on foot 8 m from its camp's fire, on the landing's side of it and facing it, by day, no
    // sheet. The camera stands behind the figure, so the picture is the figure with the camp beyond.
    case 'place': {
      const placeId = ask.placeId ?? 'home_knoll';
      const state = gameAfterQuest(seed, null);
      setClock(state, 11);
      setWeather(state, 'clear');
      const { uphill } = standAtPlace(state, placeId);
      settle(state, 0.2);
      // A low camera: on a tall place the camp is uphill of the figure, and a camera that looks down shows the slope and cuts the camp off.
      // From uphill the camp is below the figure and straight behind it in the picture (seen at Fire Tower Ridge:
      // the fire hidden by the figure's legs): there the eye stands off to one side and a little higher.
      return game(state, null, uphill ? { yawOffset: 0.5, pitch: 0.3, distance: 7 } : { pitch: 0.22, distance: 7 });
    }
    case 'drawfalls': case 'fishhookfalls': {
      const f = FALLS[name === 'drawfalls' ? 0 : 1];
      const state = gameAfterQuest(seed, null);
      for (const quest of MAIN_QUESTS) {
        if (quest.id === 'through_the_narrows') break;
        state.quests[quest.id].status = 'completed';
      }
      state.quests.through_the_narrows.status = 'active';
      state.players[0].trackedQuestIds = ['through_the_narrows'];
      const start = fallsPoint(f, -42);
      floatAt(state, start.x, start.z, Math.PI / 2 - f.angle);
      state.canoe.hullTier = 3;
      state.canoe.attachments = ['outrigger_port', 'outrigger_starboard', 'lantern_mast', 'canopy'];
      state.canoe.waterLevel = 0;
      setClock(state, 10);
      setWeather(state, 'clear');
      settle(state, .2);
      return game(state, null, { yawOffset: 0, pitch: .19, distance: 10 });
    }
    case 'gate': {
      const state = gameAfterQuest(seed, 'something_to_eat');
      const { approach, heading } = gateLanding(false);
      floatAt(state, approach.x, approach.z, heading);
      setClock(state, 9);
      setWeather(state, 'clear');
      settle(state, .2);
      return game(state, null, { yawOffset: -.21, pitch: .26, distance: 9 });
    }
    case 'portage':
      return stagePortage(seed, ask);
    case 'tom': case 'fire': case 'plane': case 'ending':
      return stageLastAct(name, seed);
    // The animals (look/animals): the `at` shot at first light, off Trout Dam's marsh unless a point is asked for.
    case 'animals': {
      const shot = stageShot('at', seed, { point: ask.point ?? animalsShotPoint() });
      if (shot.state) setClock(shot.state, ANIMALS_SHOT_HOUR);
      return shot;
    }
    // A chosen point of the world: afloat where it is water, on foot where it is land (the canoe stays at home).
    case 'at': {
      const state = gameAfterQuest(seed, null);
      setClock(state, 11);
      setWeather(state, 'clear');
      const point = ask.point ?? openWater('shallows');
      if (terrainHeight(point.x, point.z) < 0) {
        floatAt(state, point.x, point.z, point.heading);
        state.canoe.waterLevel = 0;
        return game(state);
      }
      beachAt(state, 'home_knoll');
      const stand = freeSpotNear(point.x, point.z, 4) ?? point;
      teleport(state, placeAt(stand.x, stand.z) ?? placeNear(stand.x, stand.z), stand.x, stand.z);
      state.players[0].heading = point.heading;
      settle(state, 0.2);
      return game(state, null, { pitch: 0.42, distance: 9 });
    }
  }
}
