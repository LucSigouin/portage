import { CAMP_COSTS, CAMP_NAMES, CAMP_PACK_RANGE, CAMP_RADIUS, CAMP_STATIONS, CAMP_USE_RANGE, isCampStation } from '../data/camp.ts';
import type { CampStation } from '../data/camp.ts';
import { HULL_TIERS } from '../data/canoe.ts';
import { ITEMS, STATIONS } from '../data/items.ts';
import { NODES_BY_ISLAND } from '../data/nodes.ts';
import { TUNING } from '../data/tuning.ts';
import type { IslandId, ItemAmount } from '../data/types.ts';
import { placeLanding, walkable } from './country.ts';
import { onBoardwalk } from './dock.ts';
import { inTroutPond } from './marsh.ts';
import { accessibleStations, failure, success } from './crafting.ts';
import { airborne, canWalk } from './foot.ts';
import { trailDistance } from './footways.ts';
import { distanceToHull } from './interact.ts';
import { emit, emptyMissing, itemsShort, playerOf, portableInReach, spendItems } from './inventory.ts';
import { updateQuests } from './quests.ts';
import { bodyBlocked, campBlocks } from './solids.ts';
import type { CampPiece, CommandResult, GameState, Missing, PlayerId, PlayerState } from './types.ts';
import { bearingDifference, bearingVector, groundHeight, islandAt, nearestIsland } from './world.ts';

type Point = { x: number; z: number };
export interface CampPlacement extends CampPiece {
  position: Point;
  islandId: IslandId;
}

export interface CampOption {
  station: CampStation;
  name: string;
  cost: ItemAmount[];
  piece: CampPiece | null;
  distance: number | null;
  /** Any source of this station, including a crewmate's camp. */
  inReach: boolean;
  packable: boolean;
  missing: Missing;
  blocked: string | null;
  preview: CampPlacement | null;
}

export interface CampView {
  options: CampOption[];
  packed: number;
  placed: number;
  packable: number;
  packBlocked: string | null;
  unpackBlocked: string | null;
  /** Placing a station requires a named place. Retrieving one only requires reach. */
  needsLanding: boolean;
  /** Empty if the entire packed camp cannot be set down. */
  preview: CampPlacement[];
  /** The clearing fits the kit only with previously different fronts aligned. */
  facingsAdjusted: boolean;
}

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
const SPACING = 2.35;
const RIM = Array.from({ length: 8 }, (_, step) => bearingVector(step * Math.PI / 4));

// Start in a shallow arc. Search small gaps between trees only if those first spots are taken.
const SITES = [
  [-1.55, 3.9], [1.55, 3.9], [3.65, 2.5], [-3.65, 2.5],
  [0, 2.4], [-2.45, 2.15], [2.45, 2.15], [0, 4.85], [-2.45, 4.6], [2.45, 4.6],
  ...[2.1, 3.6, 5.55].flatMap((radius) => [0, -15, 15, -30, 30, -45, 45, -60, 60, -75, 75].map((angle) => {
    const direction = bearingVector(angle * Math.PI / 180);
    return [direction.x * radius, -direction.z * radius];
  })),
  // Fill the gaps between the arcs on narrow beaches. Try these last
  // so an open site still gets the original arrangement.
  [-1.1, 2.5], [1.1, 2.5], [-2.3, .55], [2.3, .55],
  [-.1, 5.6], [.1, 5.6], [-5.6, 1], [5.6, 1],
];

function clearSite(state: GameState, player: PlayerState, islandId: IslandId, position: Point): boolean {
  const { x, z } = position;
  const reach = distance(position, player.position);
  if (reach > CAMP_USE_RANGE || reach < 1.6 || islandAt(x, z) !== islandId) return false;
  if (onBoardwalk(x, z, CAMP_RADIUS + .55) || inTroutPond(x, z, CAMP_RADIUS + .15)) return false;
  // Keep the walking line through camp open in both directions. The pad
  // and another walker must both fit, even on a switchback.
  if (trailDistance(islandId, x, z) < CAMP_RADIUS + .65) return false;
  if (state.camp.some((piece) => piece.position && distance(piece.position, position) < SPACING)) return false;
  if (state.players.some((other) => distance(position, other.position) < CAMP_RADIUS + 0.55)) return false;
  const canoe = state.canoe;
  const hullExtra = HULL_TIERS[canoe.hullTier].dimensions.length / 2 - 2.4;
  const width = canoe.attachments.some((id) => id === 'outrigger_port' || id === 'outrigger_starboard') ? 2.2 : 0.65;
  if (distanceToHull(state, x, z) < CAMP_RADIUS + width + hullExtra) return false;
  if (bodyBlocked(x, z, CAMP_RADIUS + 0.2) || !walkable(x, z)) return false;
  // Soft gathering spots, too. A player must still be able to see and gather what grows there.
  if (NODES_BY_ISLAND[islandId].some((node) => node.reach === 'foot' && distance(node.position, position) < CAMP_RADIUS + 0.65)) return false;
  const height = groundHeight(x, z);
  if (height < 0.06) return false;
  for (const rim of RIM) {
    const px = x + rim.x * CAMP_RADIUS;
    const pz = z + rim.z * CAMP_RADIUS;
    const edge = groundHeight(px, pz);
    if (edge < 0.015 || Math.abs(edge - height) > 0.24 || !walkable(px, pz) || bodyBlocked(px, pz, 0.23)) return false;
  }
  // A level patch on another terrace can be close on the map but out
  // of reach. Require a dry approach the walker can climb both ways.
  const steps = Math.ceil(reach / .35);
  const climb = TUNING.foot.slopeLimit * reach / steps;
  let previous = groundHeight(player.position.x, player.position.z);
  for (let i = 1; i < steps; i++) {
    const px = player.position.x + (x - player.position.x) * i / steps;
    const pz = player.position.z + (z - player.position.z) * i / steps;
    if (bodyBlocked(px, pz, .18) || !walkable(px, pz)) return false;
    const ground = groundHeight(px, pz);
    if (ground <= 0 || Math.abs(ground - previous) > climb) return false;
    previous = ground;
  }
  return Math.abs(height - previous) <= climb;
}

/** Search once per preview. Every station has the same footprint, so they share a list of sites. */
function plan(state: GameState, player: PlayerState, islandId: IslandId, packed: CampPiece[], needBuild: boolean) {
  const forward = bearingVector(player.heading);
  const choices: Point[] = [];
  const first = packed[0];
  const turn = first ? player.heading - first.heading : 0;
  const cosine = Math.cos(turn);
  const sine = Math.sin(turn);
  const layout: CampPlacement[] = [];
  for (const [right, ahead] of SITES) {
    const anchor = {
      x: player.position.x + forward.x * ahead - forward.z * right,
      z: player.position.z + forward.z * ahead + forward.x * right,
    };
    if (!clearSite(state, player, islandId, anchor)) continue;
    choices.push(anchor);
    if (!first) break;
    // Keep the old shape and relative headings wherever the clearing allows it.
    for (const piece of packed) {
      const x = (piece.offset?.x ?? 0) - (first.offset?.x ?? 0);
      const z = (piece.offset?.z ?? 0) - (first.offset?.z ?? 0);
      const position = { x: anchor.x + x * cosine - z * sine, z: anchor.z + x * sine + z * cosine };
      if (layout.some((other) => distance(other.position, position) < SPACING)) break;
      if ((position.x - player.position.x) * forward.x + (position.z - player.position.z) * forward.z < 0.5) break;
      if (piece !== first && !clearSite(state, player, islandId, position)) break;
      layout.push({ station: piece.station, owner: player.id, position, islandId, heading: bearingDifference(piece.heading + turn, 0) });
    }
    if (layout.length === packed.length) break;
    layout.length = 0;
  }
  let facingsAdjusted = false;
  if (first && !layout.length) {
    // In a tighter clearing, try alternate groups. Never commit a partial unpack.
    const fit = (start: number): boolean => {
      if (layout.length === packed.length) return true;
      for (let index = start; index <= choices.length - (packed.length - layout.length); index += 1) {
        const position = choices[index];
        if (layout.some((other) => distance(other.position, position) < SPACING)) continue;
        layout.push({ station: packed[layout.length].station, owner: player.id, position, islandId, heading: player.heading });
        if (fit(index + 1)) return true;
        layout.pop();
      }
      return false;
    };
    if (fit(0)) facingsAdjusted = packed.some(piece => Math.abs(bearingDifference(piece.heading, first.heading)) > 1e-6);
  }
  const site = needBuild && choices.length ? { owner: player.id, position: choices[0], islandId, heading: player.heading } : null;
  return { site, preview: layout, facingsAdjusted };
}

function actionBlocked(player: PlayerState): string | null {
  if (!player.connected) return 'Rejoin the crew first.';
  if (player.dialogue) return 'Finish talking first.';
  if (player.mode === 'portage') return 'Set the canoe down first.';
  if (player.mode !== 'foot') return 'Step ashore first.';
  if (airborne(player.leap)) return 'Wait until you land.';
  return null;
}

type LandingSite = Point & Pick<CampPlacement, 'station' | 'heading'>;

/** A suggestion from the water, tested as if the player were standing
 * just up the beach, facing inland. Like unpacking, there is no partial
 * result. The actual foot position always takes over after landing. */
export function landingSites(state: GameState, player: PlayerState, islandId: IslandId): LandingSite[] {
  const own = state.camp.filter((piece) => piece.owner === player.id);
  const packed = own.filter((piece) => !piece.position);
  const bench = own.find((piece) => piece.station === 'bench');
  if (bench?.position || state.camp.some((p) => p.islandId === islandId && p.position && p.station === 'bench')) return [];
  const { shore, bearing } = placeLanding(islandId);
  const f = bearingVector(bearing);
  for (const along of [2, 4, 7]) {
    for (const side of [0, -4, 4]) {
      const x = shore.x + f.x * along - f.z * side;
      const z = shore.z + f.z * along + f.x * side;
      const y = groundHeight(x, z);
      if (y <= .08 || !walkable(x, z) || bodyBlocked(x, z) || islandAt(x, z) !== islandId) continue;
      const ashore: PlayerState = { ...player, mode: 'foot', position: { x, y, z }, heading: bearing, islandId };
      const { site, preview } = plan(state, ashore, islandId, packed, !bench);
      if (packed.length && preview.length === packed.length) {
        return preview.map(({ position, station, heading }) => ({ ...position, station, heading }));
      }
      if (!packed.length && site) return [{ ...site.position, station: 'bench', heading: site.heading }];
    }
  }
  return [];
}

/** The panel and dispatch use the same plan. A stale preview never spends materials or moves a piece. */
export function selectCamp(state: GameState, playerId: PlayerId = 0): CampView {
  const player = playerOf(state, playerId);
  const own = state.camp.filter((piece) => piece.owner === player.id);
  const packed = own.filter((piece) => !piece.position);
  const stations = accessibleStations(state, player);
  const { x, z } = player.position;
  const islandId = player.mode === 'foot' ? islandAt(x, z) : null;
  const blocked = actionBlocked(player);
  const needsLanding = !blocked && (!islandId || islandId !== player.islandId);
  const ground = blocked ?? (needsLanding ? 'Camp needs a named landing.'
    : groundHeight(x, z) <= 0 || !walkable(x, z) ? 'Stand on dry, open ground.' : null);
  const needBuild = own.length < CAMP_STATIONS.length;
  const { site, preview, facingsAdjusted } = !ground && islandId && (needBuild || packed.length)
    ? plan(state, player, islandId, packed, needBuild) : { site: null, preview: [], facingsAdjusted: false };
  const options: CampOption[] = CAMP_STATIONS.map((station) => {
    const piece = own.find((candidate) => candidate.station === station) ?? null;
    const cost = CAMP_COSTS[station];
    const missing = emptyMissing();
    if (!piece) missing.items = itemsShort(state, player, cost);
    const metres = piece?.position ? distance(player.position, piece.position) : null;
    const packable = !blocked && metres !== null && metres <= CAMP_PACK_RANGE;
    const reason = piece ? (piece.position ? 'Already set up.' : 'Already in your backpack.')
      : ground ?? (!site ? 'Face a clear, level patch of dry ground.'
      : missing.items.length ? 'Need ' + missing.items.map(({ itemId, count }) => count + ' ' + ITEMS[itemId].name.toLowerCase()).join(', ') : null);
    return {
      station, name: station === 'bed' ? CAMP_NAMES.bed : STATIONS[station].name, cost, piece, distance: metres,
      inReach: station === 'bed' ? state.camp.some(p => p.station === 'bed' && portableInReach(player, p)) : stations.includes(station),
      packable, missing, blocked: reason, preview: site && !piece ? { ...site, station } : null,
    };
  });
  const packable = options.filter((option) => option.packable).length;
  const placed = own.length - packed.length;
  return {
    options, packed: packed.length, placed, packable, preview, facingsAdjusted, needsLanding,
    packBlocked: blocked ?? (!placed ? 'No stations set up.' : !packable ? 'Move within ' + CAMP_PACK_RANGE + ' m of your stations.' : null),
    unpackBlocked: !packed.length ? 'No stations in your backpack.' : ground ?? (!preview.length ? 'Face a larger, level clearing on dry ground.' : null),
  };
}

/** Only the open camp page asks for directions, and only if a packed
 * layout does not fit. Test a short walk on compass bearings so the
 * player can follow the advice without guessing a turn at the end. */
export function unpackStep(state: GameState, player: PlayerState): { heading: number; metres: number } | null {
  if (actionBlocked(player)) return null;
  const packed = state.camp.filter(p => p.owner === player.id && !p.position);
  if (!packed.length) return null;
  const { x, z } = player.position;
  // Just outside the clearing, look for a short walk back onto valid ground.
  const id = player.islandId ?? nearestIsland(x, z);
  const eighth = Math.PI / 4;
  const facing = Math.round(player.heading / eighth);
  const fits = (x: number, z: number, heading: number): boolean => {
    const y = groundHeight(x, z);
    if (y <= .05 || islandAt(x, z) !== id || !walkable(x, z)) return false;
    const walker = { ...player, position: { x, y, z }, heading, islandId: id };
    return plan(state, walker, id, packed, false).preview.length > 0;
  };
  // Follow the current bearing first, stopping at walls and deep water.
  for (const turn of [0, -1, 1, -2, 2, -3, 3, 4]) {
    const heading = (facing + turn) * eighth;
    const forward = bearingVector(heading);
    let prevX = x, prevZ = z;
    for (let step = 1; step <= 40; step++) {
      const metres = step / 4;
      const a = x + forward.x * metres, b = z + forward.z * metres;
      if (bodyBlocked(a, b) || campBlocks(state, a, b) || !canWalk(prevX, prevZ, a, b)) break;
      prevX = a;
      prevZ = b;
      if (step % 4 || !fits(a, b, heading)) continue;
      // A walker turning onto this bearing can arrive a little to either
      // side. Leave room for that turn and a short or long final step.
      if (fits(a + .5, b, heading) && fits(a - .5, b, heading)
        && fits(a, b + .5, heading) && fits(a, b - .5, heading)) return { heading, metres };
    }
  }
  return null;
}

/** The camera also appends plain points of interest to its copy of this list. */
export type CampFootprint = Point & { station?: CampStation | 'site'; heading?: number };

/** Keep the planner's actual turn, including a refit of a mixed-heading pack.
 * An undecided Build spot can belong to several different buttons. */
export function plannedSites(plan: CampView): CampFootprint[] {
  if (plan.packed) return plan.preview.map(p => ({ ...p.position, station: p.station, heading: p.heading }));
  const choices = plan.options.filter(o => o.preview);
  const next = choices[0]?.preview;
  if (!next) return [];
  const ready = choices.filter(o => !o.blocked);
  const station = choices.length === 1 ? next.station : ready.length === 1 ? ready[0].station : 'site';
  return [{ ...next.position, station, heading: next.heading }];
}

export function buildCamp(state: GameState, player: PlayerState, station: CampStation): CommandResult {
  if (!isCampStation(station)) return failure('unknown_id');
  const option = selectCamp(state, player.id).options.find((entry) => entry.station === station)!;
  if (option.piece) return failure('already_built');
  if (!option.preview) return failure('no_shore_in_reach');
  if (option.missing.items.length) return failure('missing_requirements', option.missing);
  spendItems(state, player, option.cost);
  state.camp.push(option.preview);
  emit(state, { type: 'camp_changed', action: 'build', stations: [station] }, player);
  updateQuests(state, player);
  return success([], option.cost);
}

export type CampTarget = Point & { heading: number };

/** Validate the very spot shown on the field plan. Never search for alternatives. */
export function campTargetClear(state: GameState, player: PlayerState, target: CampTarget): boolean {
  const { x, z, heading } = target;
  const id = player.islandId;
  return !!id && !actionBlocked(player) && [x, z, heading].every(Number.isFinite) && Math.abs(heading) <= Math.PI * 2
    && islandAt(player.position.x, player.position.z) === id && groundHeight(player.position.x, player.position.z) > 0
    && walkable(player.position.x, player.position.z) && clearSite(state, player, id, target);
}

/** A stale build cannot unpack a station, and an unpack can never spend supplies. */
export function placeCamp(state: GameState, player: PlayerState, target: CampTarget & { station: CampStation; build: boolean }): CommandResult {
  const { station, build, x, z, heading } = target;
  if (!isCampStation(station)) return failure('unknown_id');
  const piece = state.camp.find(p => p.owner === player.id && p.station === station);
  if (piece && (build || piece.position)) return failure('already_built');
  if (!piece && !build) return failure('item_not_held');
  if (!campTargetClear(state, player, target)) return failure('no_shore_in_reach');
  const cost = build ? CAMP_COSTS[station] : [];
  if (build) {
    const missing = emptyMissing();
    missing.items = itemsShort(state, player, cost);
    if (missing.items.length) return failure('missing_requirements', missing);
    spendItems(state, player, cost);
  }
  const placement = { station, owner: player.id, islandId: player.islandId, position: { x, z }, heading };
  if (piece) {
    Object.assign(piece, placement);
    delete piece.offset;
  } else state.camp.push(placement);
  emit(state, { type: 'camp_changed', action: build ? 'build' : 'unpack', stations: [station] }, player);
  if (build) updateQuests(state, player);
  return success([], cost);
}

export function packCamp(state: GameState, player: PlayerState, station?: CampStation): CommandResult {
  const { options } = selectCamp(state, player.id);
  const pieces = state.camp.filter((piece) => (!station || piece.station === station)
    && options.some((option) => option.packable && option.piece === piece));
  if (!pieces.length) return failure('nothing_in_reach');
  const first = pieces[0].position!;
  for (const piece of pieces) {
    piece.offset = { x: piece.position!.x - first.x, z: piece.position!.z - first.z };
    piece.position = null;
    piece.islandId = null;
  }
  emit(state, { type: 'camp_changed', action: 'pack', stations: pieces.map((piece) => piece.station) }, player);
  return success();
}

export function unpackCamp(state: GameState, player: PlayerState): CommandResult {
  const { packed, preview } = selectCamp(state, player.id);
  if (!packed) return failure('item_not_held');
  if (!preview.length) return failure('no_shore_in_reach');
  for (const placement of preview) {
    const piece = state.camp.find((piece) => piece.owner === player.id && piece.station === placement.station)!;
    Object.assign(piece, placement);
    delete piece.offset;
  }
  emit(state, { type: 'camp_changed', action: 'unpack', stations: preview.map((piece) => piece.station) }, player);
  return success();
}

/** A permanently removed player's stations stay with the crew. Reclaim the materials if everyone owns one. */
export function leaveCamp(state: GameState, owner: PlayerId, others: PlayerState[]): void {
  state.camp = state.camp.filter((piece) => {
    if (piece.owner !== owner) return true;
    const heir = others.find((other) => !state.camp.some((held) => held.owner === other.id && held.station === piece.station));
    if (heir) {
      piece.owner = heir.id;
      return true;
    }
    state.pendingRewards.push(...CAMP_COSTS[piece.station].map((stack) => ({ ...stack })));
    emit(state, { type: 'rewards_pending' });
    return false;
  });
}
