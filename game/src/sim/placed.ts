/**
 * Camp things on the ground (wave B, Luc 2026-12-08: "i want to be able to place things down on the ground and then
 * interact with them. a true survival like game where you need to bring resources to the workbench/furnance to craft
 * things"). The firebox, the workbench, the smoker, the forge, the planter and the rain catcher (`data/stations.ts`):
 *
 * - Made by hand like any hand craft; the one made is the crew's key item (no slot, never lost) until set down.
 * - Set down (`place_thing`) on land, where the player stands, within reach. Refused on the water, on the landing,
 *   the way up from it or a carry trail, in the thick bush, inside something solid (a tree, a rock, a landmark, a
 *   scavenge spot, a survivor, the canoe, a crewmate) and too close to another camp thing: each with its own reason.
 * - Solid where it stands, by its footprint (`placedBlocked`, asked by the walker beside `bodyBlocked`).
 * - Used by walking up: the firebox, workbench, smoker and forge are their station within `USE_RANGE` of their edge
 *   (`placedStationsInReach`), the firebox warms as a camp's fire does; the planter grows and the rain catcher fills
 *   where they stand, into their own store, emptied by walking up (`empty_thing`).
 * - Taken up again whole (`pick_up_thing`): carried again, and what it held goes to the pack, the cargo in reach, and
 *   the crew's waiting rewards for the rest. Nothing is ever lost.
 * - At a placed station only what the player carries counts, and the cargo only while the canoe is beached within
 *   `CARGO_NEAR` metres of them (`cargoAtPlacedStation`).
 */
import { ITEMS } from '../data/items.ts';
import { PLACEABLES, PLACEABLE_IDS, isPlaceable, placeableFootprint, placeableReach } from '../data/stations.ts';
import { FOOTPRINT_CELL } from '../data/footprints.ts';
import type { Footprint } from '../data/footprints.ts';
import { TUNING } from '../data/tuning.ts';
import { WEATHER } from '../data/weather.ts';
import type { IslandId, ItemAmount, PlaceableId, StationId } from '../data/types.ts';
import { ISLANDS_BY_ID, spotPosition } from '../data/world.ts';
import { COUNTRY } from '../data/country.ts';
import { bushEdge, campTrailDistance, landingPath, TRAIL_HALF_WIDTH } from './country.ts';
import { trailDistance } from './lakes.ts';
import { HULL_TIERS } from '../data/canoe.ts';
import { addToStacks, emit, grantItems } from './inventory.ts';
import { bodyBlocked } from './solids.ts';
import { islandAt, terrainHeight } from './world.ts';
import type { GameState, ItemStack, PlacedThing, PlayerState, FailureReason } from './types.ts';

/** How far from the player's feet the middle of a camp thing may be set down, metres. */
export const PLACE_REACH = 4;
/** The interact key reaches a camp thing this far past its edge: as far as from a camp's bench. */
export const USE_RANGE = 2.2;
/** Clear ground kept between two camp things, edge to edge, metres: room to walk between. */
export const PLACE_GAP = 0.8;
/** The landing kept clear for the canoe and whoever steps out of it: this far round its shore point, metres. */
export const LANDING_KEEP = 6;
/** The way up from the landing (to the camp, or the middle of a place with none) is kept clear this wide each side. */
export const WAY_HALF_WIDTH = 2.5;
/** The firebox keeps the cold off within this far of its middle, as a camp's fire does within its camp. */
export const FIREBOX_WARMTH = 6;
/** At a placed station the cargo counts only while the beached canoe is this close to the player: a few steps. */
export const CARGO_NEAR = 12;
/** The most a planter holds: three mornings' crop. The rain catcher's pail holds `RAIN_PAIL` clean water. */
export const PLANTER_MORNINGS = 3;
export const RAIN_PAIL = 8;

/** The camp things on the ground, in the order they were placed. Never undefined. */
export function placedThings(state: GameState): PlacedThing[] {
  return state.placed ?? [];
}

/** The placed thing with this id, or null. */
export function placedThing(state: GameState, placedId: number): PlacedThing | null {
  return placedThings(state).find((thing) => thing.id === placedId) ?? null;
}

/** A footprint's turn, as `solids.ts` reads a landmark's: the look turns the thing by `-turn` about the up axis. */
const footprintAngle = (turn: number): number => -turn;

/** True when a world point is on a solid cell of a footprint standing at (atX, atZ) with its front to `turn`. */
function onFootprintAt(footprint: Footprint, atX: number, atZ: number, turn: number, x: number, z: number): boolean {
  const angle = footprintAngle(turn);
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const offsetX = x - atX;
  const offsetZ = z - atZ;
  const localX = offsetX * cosine - offsetZ * sine;
  const localZ = offsetX * sine + offsetZ * cosine;
  const row = Math.floor((localZ - footprint.z) / FOOTPRINT_CELL);
  if (row < 0 || row >= footprint.rows.length) return false;
  const column = Math.floor((localX - footprint.x) / FOOTPRINT_CELL);
  const line = footprint.rows[row];
  return column >= 0 && column < line.length && line.charCodeAt(column) === 35;
}

const RIM = Array.from({ length: 8 }, (_, step) => [Math.sin((step / 8) * Math.PI * 2), -Math.cos((step / 8) * Math.PI * 2)] as const);

/** True when a body `radius` wide at (x, z) would stand in a camp thing on the ground. */
export function placedBlocked(state: GameState, x: number, z: number, radius: number = TUNING.foot.bodyRadius): boolean {
  const things = state.placed;
  if (!things || things.length === 0) return false;
  for (const thing of things) {
    const reach = placeableReach(thing.kind) + radius;
    const offsetX = x - thing.x;
    const offsetZ = z - thing.z;
    if (offsetX * offsetX + offsetZ * offsetZ > reach * reach) continue;
    const footprint = placeableFootprint(thing.kind);
    if (onFootprintAt(footprint, thing.x, thing.z, thing.turn, x, z)) return true;
    for (const [rimX, rimZ] of RIM) if (onFootprintAt(footprint, thing.x, thing.z, thing.turn, x + rimX * radius, z + rimZ * radius)) return true;
  }
  return false;
}

/** Points a camp thing standing at (x, z) with its front to `turn` covers: its corners, edge middles and cell centres. */
export function footprintPoints(kind: PlaceableId, x: number, z: number, turn: number): { x: number; z: number }[] {
  const footprint = placeableFootprint(kind);
  const columns = footprint.rows[0].length;
  const rows = footprint.rows.length;
  const points: { x: number; z: number }[] = [];
  // Local to world: the inverse of `onFootprintAt`'s turn.
  const angle = footprintAngle(turn);
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const toWorld = (localX: number, localZ: number): { x: number; z: number } =>
    ({ x: x + localX * cosine + localZ * sine, z: z - localX * sine + localZ * cosine });
  for (let row = 0; row <= rows * 2; row += 1) {
    for (let column = 0; column <= columns * 2; column += 1) {
      points.push(toWorld(footprint.x + (column * FOOTPRINT_CELL) / 2, footprint.z + (row * FOOTPRINT_CELL) / 2));
    }
  }
  return points;
}

/** Metres from (x, z) to the straight line a to b. */
function segmentDistance(ax: number, az: number, bx: number, bz: number, x: number, z: number): number {
  const spanX = bx - ax;
  const spanZ = bz - az;
  const length = spanX * spanX + spanZ * spanZ;
  let along = length === 0 ? 0 : ((x - ax) * spanX + (z - az) * spanZ) / length;
  along = along < 0 ? 0 : along > 1 ? 1 : along;
  return Math.hypot(x - (ax + spanX * along), z - (az + spanZ * along));
}

/** True when a point is on ground the game keeps clear on a place: its landing, the way up, a carry or camp trail. */
export function onTheWay(islandId: IslandId, x: number, z: number): boolean {
  const island = ISLANDS_BY_ID[islandId];
  const shore = landingPath(island, 1);
  if (Math.hypot(x - shore.x, z - shore.z) < LANDING_KEEP) return true;
  const end = island.camp ? spotPosition(island, island.camp.spot) : landingPath(island, 0);
  if (segmentDistance(shore.x, shore.z, end.x, end.z, x, z) < WAY_HALF_WIDTH) return true;
  return Math.min(trailDistance(COUNTRY, x, z), campTrailDistance(x, z)) < TRAIL_HALF_WIDTH * 0.5;
}

/** Metres from (x, z) to the canoe's hull, bow to stern, less half its beam (0 on its side). */
function nearHull(state: GameState, x: number, z: number): number {
  const canoe = state.canoe;
  const hull = HULL_TIERS[Math.max(0, Math.min(HULL_TIERS.length - 1, canoe.hullTier))].dimensions;
  const forwardX = Math.sin(canoe.heading);
  const forwardZ = -Math.cos(canoe.heading);
  const half = hull.length / 2;
  return segmentDistance(canoe.position.x - forwardX * half, canoe.position.z - forwardZ * half,
    canoe.position.x + forwardX * half, canoe.position.z + forwardZ * half, x, z) - hull.beam / 2;
}

/**
 * Why a camp thing may not be set down at (x, z) with its front to `turn`, or null when it may. The ghost on the
 * screen asks this every frame, so it says why before the key is pressed.
 */
export function placeRefusal(state: GameState, player: PlayerState, kind: PlaceableId, x: number, z: number, turn: number): FailureReason | null {
  if (player.mode === 'portage') return 'hands_full';
  if (player.mode !== 'foot' || !player.islandId) return 'place_not_on_land';
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(turn)) return 'invalid_amount';
  if (Math.hypot(x - player.position.x, z - player.position.z) > PLACE_REACH) return 'place_too_far';
  const points = footprintPoints(kind, x, z, turn);
  for (const point of points) {
    if (islandAt(point.x, point.z) !== player.islandId) return 'place_not_on_land';
    if (terrainHeight(point.x, point.z) < 0.05) return 'place_on_water';
  }
  for (const point of points) if (onTheWay(player.islandId, point.x, point.z)) return 'place_on_way';
  for (const point of points) if (bushEdge(point.x, point.z) > 0) return 'place_in_bush';
  for (const point of points) if (bodyBlocked(point.x, point.z, 0.05)) return 'place_blocked';
  const reach = placeableReach(kind);
  if (nearHull(state, x, z) < reach) return 'place_blocked';
  for (const other of state.players) {
    if (other.mode === 'canoe' || other.islandId !== player.islandId) continue;
    for (const point of points) {
      if (Math.hypot(point.x - other.position.x, point.z - other.position.z) < TUNING.foot.bodyRadius) return 'place_blocked';
    }
    if (onFootprintAt(placeableFootprint(kind), x, z, turn, other.position.x, other.position.z)) return 'place_blocked';
  }
  for (const thing of placedThings(state)) {
    if (Math.hypot(thing.x - x, thing.z - z) < placeableReach(thing.kind) + reach + PLACE_GAP) return 'place_too_close';
  }
  return null;
}

/** `place_thing`: set a carried camp thing down. */
export function placeThing(state: GameState, player: PlayerState, kind: PlaceableId, x: number, z: number, turn: number): FailureReason | PlacedThing {
  if (!isPlaceable(kind)) return 'unknown_id';
  if ((state.keyItems[kind] ?? 0) < 1) return 'item_not_held';
  const refusal = placeRefusal(state, player, kind, x, z, turn);
  if (refusal) return refusal;
  const remaining = (state.keyItems[kind] ?? 0) - 1;
  if (remaining > 0) state.keyItems[kind] = remaining;
  else delete state.keyItems[kind];
  const things = (state.placed ??= []);
  const id = things.reduce((highest, thing) => Math.max(highest, thing.id), 0) + 1;
  const thing: PlacedThing = {
    id, kind, x, z, turn: Math.atan2(Math.sin(turn), Math.cos(turn)), islandId: player.islandId!, store: [], progress: 0,
  };
  things.push(thing);
  emit(state, { type: 'thing_placed', placedId: id, kind, by: player.id });
  return thing;
}

/** How far a player is from a placed thing's edge (0 inside its circle), or Infinity on another place or aboard. */
export function distanceToThing(player: PlayerState, thing: PlacedThing): number {
  if (player.mode === 'canoe' || player.islandId !== thing.islandId) return Infinity;
  return Math.max(0, Math.hypot(player.position.x - thing.x, player.position.z - thing.z) - placeableReach(thing.kind));
}

/** The placed things within the interact key's reach of a player, nearest first. */
export function thingsInReach(state: GameState, player: PlayerState): PlacedThing[] {
  return placedThings(state)
    .map((thing) => ({ thing, distance: distanceToThing(player, thing) }))
    .filter((entry) => entry.distance <= USE_RANGE)
    .sort((first, second) => first.distance - second.distance)
    .map((entry) => entry.thing);
}

/**
 * The crafting stations the placed things in reach give a player (the firebox a fire, and so on), always in the one
 * order of the camp things (fire, bench, smoker, forge), whichever stands nearer: the cards in C keep their places.
 */
export function placedStationsInReach(state: GameState, player: PlayerState): StationId[] {
  const near = new Set(thingsInReach(state, player).map((thing) => thing.kind));
  const stations: StationId[] = [];
  for (const kind of PLACEABLE_IDS) {
    const station = PLACEABLES[kind].station;
    if (near.has(kind) && station && !stations.includes(station)) stations.push(station);
  }
  return stations;
}

/** True when a placed firebox keeps the cold off this player. */
export function warmedByFirebox(state: GameState, player: PlayerState): boolean {
  return placedThings(state).some((thing) => thing.kind === 'firebox' && player.mode !== 'canoe' && player.islandId === thing.islandId
    && Math.hypot(player.position.x - thing.x, player.position.z - thing.z) <= FIREBOX_WARMTH);
}

/** True when the canoe is beached within `CARGO_NEAR` metres of the player: then its cargo counts at a placed station. */
export function cargoAtPlacedStation(state: GameState, player: PlayerState): boolean {
  if (player.mode === 'canoe') return true;
  return state.canoe.beached && state.canoe.portagedBy.length === 0
    && Math.hypot(player.position.x - state.canoe.position.x, player.position.z - state.canoe.position.z) <= CARGO_NEAR;
}

/** Put what a thing held into the player's pack (and the cargo in reach); what does not fit stays in `leftover`. */
function handOver(state: GameState, player: PlayerState, items: readonly ItemStack[]): { taken: ItemAmount[]; leftover: ItemStack[] } {
  const leftover = grantItems(state, player, items.map((stack) => ({ ...stack })));
  const taken = items
    .map(({ itemId, count }) => ({ itemId, count: count - leftover.filter((stack) => stack.itemId === itemId).reduce((sum, stack) => sum + stack.count, 0) }))
    .filter((stack) => stack.count > 0);
  return { taken, leftover };
}

/** `empty_thing`: take what a planter or rain catcher holds. What does not fit stays in it. */
export function emptyThing(state: GameState, player: PlayerState, placedId: number): FailureReason | ItemAmount[] {
  const thing = placedThing(state, placedId);
  if (!thing) return 'no_such_thing';
  if (distanceToThing(player, thing) > USE_RANGE) return 'thing_too_far';
  if (thing.store.length === 0) return 'nothing_in_it';
  const { taken, leftover } = handOver(state, player, thing.store);
  if (taken.length === 0) return 'inventory_full';
  thing.store = leftover;
  emit(state, { type: 'thing_emptied', placedId, kind: thing.kind, items: taken }, player);
  return taken;
}

/**
 * `pick_up_thing`: the thing is the crew's key item again. What it held goes to the pack and the cargo in reach;
 * the rest waits in the crew's rewards (`claim_rewards`). Nothing is lost.
 */
export function pickUpThing(state: GameState, player: PlayerState, placedId: number): FailureReason | PlacedThing {
  const thing = placedThing(state, placedId);
  if (!thing) return 'no_such_thing';
  if (player.mode !== 'foot') return 'thing_too_far';
  if (distanceToThing(player, thing) > USE_RANGE) return 'thing_too_far';
  const { leftover } = handOver(state, player, thing.store);
  if (leftover.length > 0) {
    state.pendingRewards.push(...leftover.map((stack) => ({ ...stack })));
    emit(state, { type: 'rewards_pending' });
  }
  state.placed = placedThings(state).filter((other) => other.id !== placedId);
  state.keyItems[thing.kind] = (state.keyItems[thing.kind] ?? 0) + 1;
  emit(state, { type: 'thing_picked_up', placedId, kind: thing.kind, by: player.id });
  return thing;
}

/** How many of an item a store holds. */
const held = (store: readonly ItemStack[], itemId: ItemStack['itemId']): number =>
  store.reduce((sum, stack) => sum + (stack.itemId === itemId ? stack.count : 0), 0);

/** Add to a store up to `most` of that item. */
function fill(store: ItemStack[], itemId: ItemStack['itemId'], count: number, most: number): number {
  const room = Math.max(0, most - held(store, itemId));
  const adding = Math.min(room, count);
  if (adding <= 0) return 0;
  addToStacks(store, 99, itemId, adding);
  return adding;
}

/** The planter grows at each dawn, where it stands. Called by `updatePassiveAttachments` with the dawns passed. */
export function growPlanters(state: GameState, dawns: number): void {
  if (dawns <= 0) return;
  for (const thing of placedThings(state)) {
    if (thing.kind !== 'planter') continue;
    let grown = 0;
    for (let dawn = 0; dawn < dawns; dawn += 1) {
      grown += fill(thing.store, 'berries', TUNING.canoe.planterBerries, TUNING.canoe.planterBerries * PLANTER_MORNINGS);
      grown += fill(thing.store, 'cattail_root', TUNING.canoe.planterRoots, TUNING.canoe.planterRoots * PLANTER_MORNINGS);
    }
    if (grown > 0) emit(state, { type: 'planter_harvested' });
  }
}

/** Each rain catcher fills its pail while it rains, where it stands. */
export function fillRainCatchers(state: GameState, deltaSeconds: number): void {
  if (!WEATHER[state.weather.kind].rain) return;
  for (const thing of placedThings(state)) {
    if (thing.kind !== 'rain_catcher' || held(thing.store, 'clean_water') >= RAIN_PAIL) continue;
    thing.progress = Math.min(1, thing.progress + deltaSeconds / TUNING.canoe.rainCatcherSecondsPerWater);
    if (thing.progress >= 1 && fill(thing.store, 'clean_water', 1, RAIN_PAIL) > 0) {
      thing.progress = 0;
      emit(state, { type: 'rain_collected' });
    }
  }
}

/** The stacks one thing holds, by name, for the screen: "3 berries, 2 cattail roots". */
export function storeWords(thing: PlacedThing): string {
  return thing.store.map((stack) => `${stack.count} ${ITEMS[stack.itemId].name.toLowerCase()}`).join(', ');
}
