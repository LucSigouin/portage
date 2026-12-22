/** Hints for the travelling workbench. The permanent bench, a crewmate's
 * station and the canoe's own workshop all remain valid ways to progress. */
import { HULL_TIERS, ISLANDS_BY_ID, ITEMS } from '../data/index.ts';
import { CAMP_COSTS, CAMP_PACK_RANGE, CAMP_USE_RANGE } from '../data/camp.ts';
import type { ItemAmount } from '../data/index.ts';
import type { KeyBindings, Settings } from '../settings/index.ts';
import { accessibleStations } from '../sim/crafting.ts';
import { atCanoe, countAccessible, hasTool, itemsShort } from '../sim/inventory.ts';
import { islandLanding, playerOf, selectCamp } from '../sim/index.ts';
import type { GameEvent, GameState, PlayerId, PlayerState } from '../sim/index.ts';
import { primaryKey } from './viewmodels/format.ts';

type Point = { x: number; z: number };
const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
const supplies = (list: ItemAmount[]): string => list.map(({ itemId, count }) => count + ' ' + ITEMS[itemId].name.toLowerCase()).join(' and ');
const benchCost = supplies(CAMP_COSTS.bench);
const hull = HULL_TIERS[2].cost;
const ownBench = (state: GameState, player: PlayerState) =>
  state.camp.find((p) => p.owner === player.id && p.station === 'bench');

/**
 * A single preview after gathering the materials at First Fire. The knife
 * still comes first, so don't tell the player to spend them on the bench.
 */
export class CampPreviewHint {
  private until: number | null = null;

  update(state: GameState, player: PlayerState, settings: Settings, events: readonly GameEvent[], campOpen: boolean): string | null {
    if (campOpen) this.until = 0;
    if (this.until !== null && state.playedSeconds >= this.until) return null;
    const keys = settings.controls.keyBindings;
    if (!settings.gameplay.hints || !keys.canoeBuilder.length || player.mode !== 'foot'
      || player.islandId !== 'home_knoll' || state.quests.first_haul.status !== 'active') return null;
    if (this.until === null && !events.some(event => event.type === 'item_gained' && event.playerId === player.id
      && (event.itemId === 'driftwood' || event.itemId === 'fiber'))) return null;
    if (state.camp.some(piece => piece.owner === player.id) || itemsShort(state, player, CAMP_COSTS.bench).length) return null;
    this.until ??= state.playedSeconds + 8;
    return `Shore camp (${primaryKey(keys, 'canoeBuilder')}) · Preview a workbench.`;
  }
}

/** The depot quest can still guide experienced players on landing, but its
 * text and chalk marks share the same timeout and pack-up dismissal. */
export class UnpackReminder {
  private until = 0;
  private learned = false;

  update(events: readonly GameEvent[], playerId: PlayerId, state: GameState): boolean {
    for (const event of events) {
      if (event.playerId !== playerId) continue;
      if (event.type === 'landed') this.until = state.playedSeconds + 15;
      if (event.type === 'camp_changed' && event.action !== 'build') {
        this.until = 0;
        if (event.action === 'unpack') this.learned = true;
      }
    }
    return state.playedSeconds < this.until && (!this.learned || benchStep(state, playerOf(state, playerId)) === 'unpack');
  }
}

export function unpackHint(state: GameState, player: PlayerState, keys: KeyBindings): string | null {
  if (!player.islandId || player.running || player.leap || player.asleep || player.dialogue) return null;
  // Disembarking can leave the last step on the previous island in the gait.
  const gait = player.gait;
  if (gait?.speed && gait.x === player.position.x && gait.z === player.position.z) return null;
  const carried = state.camp.filter((piece) => piece.owner === player.id && !piece.position);
  if (!carried.length) return null;
  const waiting = state.quests.a_proper_edge.status === 'active' || state.quests.ribs_and_rails.status === 'active';
  if (waiting && carried.some((piece) => piece.station === 'bench')) return null;
  // The entire packed layout must fit, just as it must in the Shore camp panel.
  if (selectCamp(state, player.id).unpackBlocked) return null;
  return `Open Shore camp (${primaryKey(keys, 'canoeBuilder')}) to unpack here.`;
}

export function approachingDepot(state: GameState, player: PlayerState): boolean {
  if (player.mode !== 'canoe' || state.canoe.hullTier !== 1 || state.quests.ribs_and_rails.status !== 'active'
    || distance(state.canoe.position, islandLanding('the_boathouse').shore) >= 85) return false;
  const step = depotStep(state, player);
  return step === 'build' || step === 'unpack';
}

/** The same choice drives the tip, the first tab of B and the site sketch. */
export function benchStep(state: GameState, player: PlayerState) {
  if (player.mode !== 'foot' || player.asleep || player.dialogue || state.canoe.hullTier !== 1) return null;
  const home = player.islandId === 'home_knoll' && state.quests.something_to_eat.status === 'completed'
    && state.quests.a_proper_edge.status === 'active';
  const depot = player.islandId === 'the_boathouse' && state.quests.ribs_and_rails.status === 'active';
  if (!home && !depot) return null;
  if (home) {
    const bench = ownBench(state, player);
    if (!bench && !state.discoveredIslands.includes('cabin_roofs')) return 'offer';
    if (bench?.position && bench.islandId === player.islandId && distance(bench.position, player.position) <= CAMP_PACK_RANGE) return 'pack';
    return null;
  }
  return depotStep(state, player);
}

function depotStep(state: GameState, player: PlayerState) {
  if (hasTool(state, 'saw') && hasTool(state, 'hammer')) {
    const short = itemsShort(state, player, hull);
    if (!short.length) return 'fit';
    if (!short.some((item) => item.itemId === 'plank')) return 'finish';
  }
  const nearby = state.camp.some((p) => p.station === 'bench' && p.position && p.islandId === 'the_boathouse');
  if (nearby) {
    if (!hasTool(state, 'saw') && !countAccessible(state, player, 'saw_blade')) return 'find';
    if (accessibleStations(state, player).includes('bench')) return 'craft';
    return 'nearby';
  }
  const bench = ownBench(state, player);
  if (bench?.position) return 'away';
  return bench ? 'unpack' : 'build';
}

export const opensCamp = (step: ReturnType<typeof benchStep>): boolean =>
  step === 'offer' || step === 'pack' || step === 'unpack' || step === 'build';

export function benchHint(state: GameState, player: PlayerState, keys: KeyBindings, offerUnpack = false): string | null {
  const b = primaryKey(keys, 'canoeBuilder');
  const c = primaryKey(keys, 'craft');
  switch (benchStep(state, player)) {
    case 'offer': return `First Fire has a stump bench. For the trip, build a travelling workbench in Shore camp (${b}) with ${benchCost}.`;
    case 'pack': return `Shore camp (${b}) · Pack your workbench and your other stations within ${CAMP_PACK_RANGE} m.`;
    case 'unpack': return offerUnpack ? `Face open ground and unpack your workbench in Shore camp (${b}).` : null;
    case 'build': {
      const missing = itemsShort(state, player, CAMP_COSTS.bench);
      return missing.length ? `Gather ${supplies(missing)} for a workbench here. Shore camp (${b}).`
        : `You have enough to build a workbench here. Shore camp (${b}).`;
    }
    case 'nearby': return `Stand within ${CAMP_USE_RANGE} m of the crew’s workbench to craft (${c}).`;
    case 'away': {
      const island = ownBench(state, player)?.islandId;
      return island ? `Workbench at ${ISLANDS_BY_ID[island].name} · Map (${primaryKey(keys, 'map')})`
        : 'Use the stump bench at First Fire.';
    }
    case 'find': return hasTool(state, 'pry_bar') ? 'Pry open the tool chest for the saw blade.' : 'Find the pry bar on the shed wall, then open the tool chest.';
    case 'craft': {
      const planks = itemsShort(state, player, hull).find((item) => item.itemId === 'plank')?.count ?? 0;
      const next = !hasTool(state, 'saw') ? 'make the saw' : !hasTool(state, 'hammer') ? 'make the hammer' : `cut ${planks} more plank${planks === 1 ? '' : 's'} for the hull`;
      return `Craft (${c}) · Choose Workbench to ${next}.`;
    }
    case 'finish': return 'For the ribs, gather ' + supplies(itemsShort(state, player, hull)) + '.';
    case 'fit': return state.canoe.beached && atCanoe(state, player) ? `Canoe builder (${b}) · Fit the ribs.` : 'Return to the beached canoe to fit the ribs.';
    case null: return null;
  }
}
