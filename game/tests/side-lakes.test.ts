/**
 * The side lakes (wave 7, `scratch/map/lore/BUILD.md` sections 1, 2, 5, 6, 7): five places over five carries,
 * Dad's five spots and his envelope, five keepsakes, five jars.
 *
 * - Every side quest can be finished by play: the canoe is carried over its portage by the rules (lift, walk the trail,
 *   set down in the side lake's shallows), paddled across the side lake to the place's landing, the crew steps ashore
 *   and takes the keepsake from its cache. One crew does all five in turn, so Dad's envelope is done too.
 * - The game still finishes with every side quest skipped: the main line asks for nothing a side lake holds, and the
 *   analysis without the carries (the bot's own table) completes all twelve main quests.
 * - Each new place stands on dry ground on its own side lake, its landing reached by water from its carry's far end.
 */
import { describe, expect, it } from 'vitest';
import { COUNTRY, seatSlot } from '../src/data/country.ts';
import { FALLS, fallsPoint } from '../src/data/falls.ts';
import { lakeAt } from '../src/sim/lakes.ts';
import type { LakePortage } from '../src/data/lakes.ts';
import { BOTTLES, DADS_LINE } from '../src/data/bottles.ts';
import { ISLANDS_BY_ID, ITEMS, MAIN_QUESTS, NODES_BY_ISLAND, QUESTS, SIDE_QUESTS, TUNING } from '../src/data/index.ts';
import { DADS_SPOT_QUESTS, JARS_PLACED, QUEST_CLOSING_LINES } from '../src/data/quests.ts';
import type { IslandId, ItemId, QuestId } from '../src/data/types.ts';
import {
  FIXED_STEP, NEUTRAL_INPUT, baseRoughnessAt, bearingDifference, currentAt, dispatch, drainEvents, landingBerth, selectInteractable, step,
  terrainHeight,
} from '../src/sim/index.ts';
import type { GameEvent, GameState, PlayerState } from '../src/sim/index.ts';
import { placeAt, placeLanding } from '../src/sim/country.ts';
import { findFootPath, findWaterPath, getIslandAccess, walkGoal } from '../src/bot/navigation.ts';
import { analyseReach, loadGameData } from '../src/analysis/solvability.ts';
import { ONE_TIME_ITEMS } from '../src/sim/keepsakes.ts';
import { newGame } from './support.ts';

const PORTAGES = COUNTRY.links.filter((link): link is LakePortage => link.kind === 'portage');

/** Each of Dad's spots: its quest, its place, its keepsake and the cache that holds it. */
const SPOTS: { questId: QuestId; placeId: IslandId; keepsake: ItemId; cache: string }[] = [
  { questId: 'dads_spot_1', placeId: 'heron_marsh', keepsake: 'dads_spoon', cache: 'heron_marsh.dads_spoon' },
  { questId: 'dads_spot_2', placeId: 'blue_burn', keepsake: 'berry_pail', cache: 'blue_burn.berry_pail' },
  { questId: 'dads_spot_3', placeId: 'boom_bay', keepsake: 'chain_link', cache: 'boom_bay.chain_link' },
  { questId: 'dads_spot_4', placeId: 'plane_bay', keepsake: 'pilot_compass', cache: 'plane_bay.pilot_compass' },
  { questId: 'dads_spot_5', placeId: 'leaning_pine', keepsake: 'dads_tin', cache: 'leaning_pine.dads_tin' },
];

/** The carry to a place's side lake. */
const carryTo = (placeId: IslandId): LakePortage => PORTAGES.find((link) => link.to === seatSlot(placeId).waterId)!;

/** Bearing from one point to another, radians (0 north, clockwise), as the rules measure it. */
const bearing = (from: { x: number; z: number }, to: { x: number; z: number }): number => Math.atan2(to.x - from.x, -(to.z - from.z));

/** Steps the game with the player's input; returns the events. */
function stepWith(game: GameState, input: Partial<typeof NEUTRAL_INPUT>): GameEvent[] {
  step(game, { ...NEUTRAL_INPUT, ...input }, FIXED_STEP);
  return drainEvents(game);
}

/** Walk (or carry) toward each point in turn, by the keys. Throws when stuck. */
function walkAlong(game: GameState, walker: PlayerState, points: readonly { x: number; z: number }[], within = 1.2): GameEvent[] {
  const events: GameEvent[] = [];
  for (const point of points) {
    let still = 0;
    let last = { ...walker.position };
    for (let seconds = 0; Math.hypot(point.x - walker.position.x, point.z - walker.position.z) > within; seconds += FIXED_STEP) {
      events.push(...stepWith(game, { moveY: 1, cameraYaw: bearing(walker.position, point) }));
      still = Math.hypot(walker.position.x - last.x, walker.position.z - last.z) < 1e-6 ? still + 1 : 0;
      last = { ...walker.position };
      if (still > 120) throw new Error(`stuck at ${walker.position.x.toFixed(1)}, ${walker.position.z.toFixed(1)} on the way to ${point.x.toFixed(1)}, ${point.z.toFixed(1)}`);
      if (seconds > 900) throw new Error('took too long');
    }
  }
  return events;
}

/** Paddle the canoe along a water route to within `within` metres of its end. Throws when it does not get there. */
function paddleAlong(game: GameState, route: readonly { x: number; z: number }[], within = 4): GameEvent[] {
  const events: GameEvent[] = [];
  for (const [index, point] of route.entries()) {
    const near = index === route.length - 1 ? within : 8;
    for (let seconds = 0; Math.hypot(point.x - game.canoe.position.x, point.z - game.canoe.position.z) > near; seconds += FIXED_STEP) {
      const steer = Math.max(-1, Math.min(1, 3 * bearingDifference(bearing(game.canoe.position, point), game.canoe.heading)));
      // Ease off for the last few metres so the hull does not run past its berth.
      const left = Math.hypot(point.x - game.canoe.position.x, point.z - game.canoe.position.z);
      events.push(...stepWith(game, { paddle: index === route.length - 1 && left < 15 ? 0.4 : 1, steer, bail: game.canoe.waterLevel > 30 }));
      if (seconds > 600) throw new Error(`no way to ${point.x.toFixed(1)}, ${point.z.toFixed(1)}: at ${game.canoe.position.x.toFixed(1)}, ${game.canoe.position.z.toFixed(1)}`);
    }
  }
  return events;
}

/**
 * Put the canoe on the beach at a carry's first point, bow up the trail, its crew of one beside it: the main chain's
 * paddling between the carries is the main line's, tested elsewhere. A canoe fit for every side lake once it is there
 * (the side lake's own water is its rule, not the carry's): two floats, the lamp lit, the radio. Fed, watered and
 * rested, as a crew is after a night at a camp: five carries in a row on one day's meters would end in a faint, and
 * what is tested here is the way, not the stamina.
 */
function beachAtTrailHead(game: GameState, link: LakePortage): void {
  const [first, second] = [link.path[0]!, link.path[1]!];
  const heading = bearing(first, second);
  Object.assign(game.canoe, { position: { x: first.x, y: terrainHeight(first.x, first.z), z: first.z }, heading, speed: 0, beached: true, waterLevel: 0 });
  const player = game.players[0]!;
  const x = first.x + Math.cos(heading) * 0.8;
  const z = first.z + Math.sin(heading) * 0.8;
  Object.assign(player, { mode: 'foot', seat: null, position: { x, y: terrainHeight(x, z), z }, heading, hunger: 100, thirst: 100, energy: 100 });
  drainEvents(game);
}

/** One spot by play: carry, paddle, land, walk to the cache, take what is there. Returns every event on the way. */
function visitSpot(game: GameState, spot: (typeof SPOTS)[number]): GameEvent[] {
  const link = carryTo(spot.placeId);
  beachAtTrailHead(game, link);
  const me = game.players[0]!;
  const events: GameEvent[] = [];
  // The carry: lift, walk the trail, on into the side lake's shallows, set down.
  expect(dispatch(game, { type: 'portage_lift' })).toMatchObject({ ok: true });
  expect(me.mode).toBe('portage');
  events.push(...walkAlong(game, me, link.path.slice(1)));
  const last = link.path[link.path.length - 1]!;
  const into = bearing(link.path[link.path.length - 2]!, last);
  for (let steps = 0; steps < 60 * 30 && terrainHeight(me.position.x, me.position.z) > -0.35; steps += 1) events.push(...stepWith(game, { moveY: 1, cameraYaw: into }));
  expect(dispatch(game, { type: 'portage_set_down' })).toMatchObject({ ok: true });
  events.push(...drainEvents(game));
  expect(me.mode).toBe('foot');
  expect(game.canoe.portagedBy).toEqual([]);
  // Aboard, and across the side lake to the place's berth.
  expect(dispatch(game, { type: 'board' })).toMatchObject({ ok: true });
  if (game.canoe.beached) events.push(...Array.from({ length: 90 }, () => stepWith(game, { paddle: -1 })).flat());
  const berth = landingBerth(spot.placeId, game.canoe.hullTier);
  const route = findWaterPath(game.canoe.position, berth, { stability: 3, fogGear: true });
  expect(route, `${spot.placeId}: a way by water from the carry's end`).not.toBeNull();
  events.push(...paddleAlong(game, route!));
  // Ashore at the place: the landing step.
  expect(dispatch(game, { type: 'disembark' })).toMatchObject({ ok: true });
  events.push(...drainEvents(game));
  expect(me.mode).toBe('foot');
  for (let steps = 0; steps < 30; steps += 1) events.push(...stepWith(game, {}));
  expect(me.islandId, `${spot.placeId}: stepped ashore on it`).toBe(spot.placeId);
  // Up to the cache by a walker's way, and take what it holds.
  const cache = NODES_BY_ISLAND[spot.placeId].find((node) => node.id === spot.cache)!;
  // A cache is solid where it stands: walk to the clear ground beside it a hand can reach from (the bot's own rule).
  const goal = walkGoal(cache.position, TUNING.foot.nodeRange);
  const path = findFootPath(spot.placeId, me.position, goal.target);
  expect(path, `${spot.placeId}: a walk to the ${cache.name.toLowerCase()}`).not.toBeNull();
  events.push(...walkAlong(game, me, path!, 0.5));
  expect(selectInteractable(game), `${spot.placeId}: the ${cache.name.toLowerCase()} is in reach`).toMatchObject({ kind: 'node', nodeId: cache.id });
  expect(dispatch(game, { type: 'scavenge' })).toMatchObject({ ok: true });
  for (let steps = 0; steps < 60 * 6 && (game.keyItems[spot.keepsake] ?? 0) === 0; steps += 1) events.push(...stepWith(game, {}));
  events.push(...drainEvents(game));
  return events;
}

describe('the side lakes: Dad\'s five spots, played', () => {
  it('each spot is finished over its carry, in turn, and Dad\'s envelope with them', () => {
    const game = newGame(7);
    game.canoe.hullTier = 2;
    game.canoe.attachments = ['outrigger_port', 'outrigger_starboard', 'lantern_mast', 'radio'];
    game.canoe.lanternLit = true;
    const all: GameEvent[] = [];
    for (const [index, spot] of SPOTS.entries()) {
      // Hidden and untouched until its first step is done.
      expect(game.quests[spot.questId].status, spot.questId).not.toBe('completed');
      const events = visitSpot(game, spot);
      all.push(...events);
      expect(game.keyItems[spot.keepsake], spot.keepsake).toBe(1);
      expect(game.quests[spot.questId].status, spot.questId).toBe('completed');
      expect(events.some((event) => event.type === 'quest_completed' && event.questId === spot.questId), spot.questId).toBe(true);
      // The envelope waits for the last of the five.
      expect(game.quests.dads_envelope.status === 'completed', `envelope after ${index + 1}`).toBe(index === SPOTS.length - 1);
    }
    expect(game.statistics.fails).toBe(0);
    // Its reward is smoked fish, and it closes on Dad's count of the cairn's stones.
    expect(all.some((event) => event.type === 'quest_completed' && event.questId === 'dads_envelope')).toBe(true);
    expect(QUESTS.dads_envelope.rewards.items).toEqual([{ itemId: 'smoked_fish', count: 4 }]);
    expect(QUEST_CLOSING_LINES.dads_envelope).toBe('Thirty-one stones. Thirty-two next year.');
    // The pail came with its two jars.
    expect(all.filter((event) => event.type === 'item_gained' && event.itemId === 'glass_jar').reduce((sum, event) => sum + (event.type === 'item_gained' ? event.count : 0), 0)).toBeGreaterThanOrEqual(2);
  });
});

describe('the side lakes: the game without them', () => {
  it('asks for nothing a side lake holds on the main line, and finishes all twelve without the carries', () => {
    const sidePlaces = SPOTS.map((spot) => spot.placeId);
    for (const quest of MAIN_QUESTS) {
      for (const objective of quest.objectives) {
        if (objective.type === 'land') expect(sidePlaces, quest.id).not.toContain(objective.islandId);
        if (objective.type === 'have_item') expect(SPOTS.map((spot) => spot.keepsake), quest.id).not.toContain(objective.itemId);
      }
    }
    // The table by water alone (since wave 8 the bot crosses the carries by its own carry table): no side place is in it.
    const byWater = getIslandAccess();
    for (const placeId of sidePlaces) expect(byWater[placeId], placeId).toBeUndefined();
    const reach = analyseReach({ ...loadGameData(), islandAccess: structuredClone(byWater) });
    for (const quest of MAIN_QUESTS) expect(reach.completedQuests.has(quest.id), quest.id).toBe(true);
    for (const quest of DADS_SPOT_QUESTS) expect(reach.completedQuests.has(quest.id), quest.id).toBe(false);
    // And with the carries every one of them is done.
    const carried = analyseReach(loadGameData());
    for (const quest of [...MAIN_QUESTS, ...SIDE_QUESTS, ...DADS_SPOT_QUESTS]) expect(carried.completedQuests.has(quest.id), quest.id).toBe(true);
  });
});

describe('the side lakes: the places', () => {
  it.each(SPOTS)('$placeId stands on dry ground on its side lake, its landing reached by water from its carry\'s end', ({ placeId }) => {
    const island = ISLANDS_BY_ID[placeId];
    const link = carryTo(placeId);
    expect(COUNTRY.waters.find((water) => water.id === link.to)!.kind).toBe('side');
    expect(placeAt(island.center.x, island.center.z)).toBe(placeId);
    expect(terrainHeight(island.center.x, island.center.z)).toBeGreaterThan(0.4);
    const end = link.path[link.path.length - 1]!;
    const landing = placeLanding(placeId);
    expect(findWaterPath(end, landing.approach, { stability: 3, fogGear: true }), placeId).not.toBeNull();
  });

  it('runs no current on a side lake, a dead end: Fishhook keeps the fast water\'s roughness and loses its pull', () => {
    for (const water of COUNTRY.waters.filter((each) => each.kind === 'side')) {
      for (const piece of water.pieces) {
        for (const at of [{ x: piece[0], z: piece[1] }, { x: piece[3], z: piece[4] }]) {
          // The shore warp puts the raw tip of Fishhook's outlet in the main
          // channel. Sample the actual pool above the lip at that end.
          const lake = lakeAt(COUNTRY, at.x, at.z);
          if (lake && lake !== water.id) {
            expect(water.id).toBe('c-s3');
            expect(lake).toBe('c-braid-north');
            Object.assign(at, fallsPoint(FALLS.find(f => f.carry.to === water.id)!, 24));
            expect(lakeAt(COUNTRY, at.x, at.z)).toBe(water.id);
          }
          const current = currentAt(at.x, at.z);
          expect(Math.hypot(current.x, current.z), `${water.id} at ${at.x}, ${at.z}`).toBe(0);
        }
      }
    }
    // Fishhook (c-s3) is fast water still: roughness 3, the same as the north braid it is carried from.
    const fishhook = COUNTRY.waters.find((water) => water.id === 'c-s3')!;
    expect(fishhook.regionId).toBe('narrows');
    expect(baseRoughnessAt(fishhook.pieces[0]![3], fishhook.pieces[0]![4])).toBe(3);
    // And the main chain's fast water still runs: the north braid's middle.
    const braid = COUNTRY.waters.find((water) => water.id === 'c-braid-north')!;
    expect(Math.hypot(currentAt(braid.pieces[2]![3], braid.pieces[2]![4]).x, currentAt(braid.pieces[2]![3], braid.pieces[2]![4]).z)).toBeGreaterThan(0.5);
  });

  it('places the five jars that waited, one at each of the five, so Every jar asks for all twenty-seven', () => {
    const jars: [IslandId, string][] = [['supper_rock', 'bottle_06'], ['blue_burn', 'bottle_08'], ['boom_bay', 'bottle_13'], ['plane_bay', 'bottle_18'], ['leaning_pine', 'bottle_21']];
    for (const [placeId, bottleId] of jars) {
      const jar = NODES_BY_ISLAND[placeId].find((node) => node.bottleId === bottleId);
      expect(jar, `${bottleId} at ${placeId}`).toBeDefined();
      expect(BOTTLES[jar!.bottleId!].place.replace(/’/g, '\'')).toBe(ISLANDS_BY_ID[placeId].name.replace(/’/g, '\''));
    }
    expect(JARS_PLACED).toBe(27);
    expect(QUESTS.ten_bottles.description).toBe('Tom leaves a jar at every fire. Find all twenty-seven.');
  });

  it('keeps the five keepsakes for good: one-time finds, key items, each with its words', () => {
    for (const spot of SPOTS) {
      expect(ONE_TIME_ITEMS, spot.keepsake).toContain(spot.keepsake);
      expect(ITEMS[spot.keepsake].category).toBe('quest');
    }
    expect(DADS_LINE.place).toBe(ISLANDS_BY_ID.leaning_pine.name);
  });
});
