/**
 * Whether a place's name is on the crew's map: the one rule the map, the quest marks and the names drawn over
 * the world all ask (round 7: "the moment the island becomes charted is when it's name should appear").
 *
 * Luc's ruling on the paper map (2026-11-15): the whole country is on the map from the start, with no names; a
 * place's name is written on it when the crew gets there. With a map table aboard, it is written when the crew
 * paddles within sight of the place; without the table, only when someone lands there. Never all at once.
 * Landings write it before the autosave. Walking and paddling update it on the surroundings check.
 * The map is the crew's: a guest reads it from the host's state like everything else.
 */
import type { IslandId } from '../data/types.ts';
import { TUNING } from '../data/tuning.ts';
import { ISLANDS } from '../data/world.ts';
import { placeGround } from './country.ts';
import { emit, hasAttachment } from './inventory.ts';
import type { GameState, PlayerState } from './types.ts';

export function islandCharted(state: GameState, islandId: IslandId): boolean {
  return state.discoveredIslands.includes(islandId);
}

const PLACE_IDS = ISLANDS.map((island) => island.id);

/** The caller has just updated the player's island, including the Bell Dock gangway. */
export function updateChart(state: GameState, player: PlayerState): void {
  if (!player.connected || state.discoveredIslands.length >= PLACE_IDS.length) return;
  for (const islandId of placesNamedNow(state, player, PLACE_IDS)) {
    state.discoveredIslands.push(islandId);
    emit(state, { type: 'island_discovered', islandId });
  }
}

/**
 * Where the three clicks come from: Tom, keying his hand radio on Whistle Rock (the lore's ending A). The radio aboard
 * hears them and marks that one place, named or not; it marks nothing else (BUILD.md section 10: it used to mark the
 * Beacon and every quest's place).
 */
export const CLICKS_FROM: IslandId = 'whistle_rock';

/** True when the radio aboard marks this place: the one the clicks come from. */
export function radioMarks(state: GameState, islandId: IslandId): boolean {
  return islandId === CLICKS_FROM && hasAttachment(state, 'radio');
}

/** True when a point is within sight of a place: `TUNING.world.discoverRange` metres of its ground. */
export function placeInSight(islandId: IslandId, x: number, z: number): boolean {
  const ground = placeGround(islandId);
  return Math.hypot(ground.x - x, ground.z - z) <= TUNING.world.discoverRange + ground.reach;
}

/**
 * The places whose names this player writes on the map right now, none already written. Ashore: the place they
 * stand on. Aboard the canoe with the map table: every place in sight. Aboard without it: none.
 */
export function placesNamedNow(state: GameState, player: PlayerState, places: readonly IslandId[]): IslandId[] {
  const unwritten = (islandId: IslandId): boolean => !state.discoveredIslands.includes(islandId);
  if (player.mode === 'foot') {
    const here = player.islandId;
    return here !== null && unwritten(here) ? [here] : [];
  }
  if (!hasAttachment(state, 'map_table')) return [];
  return places.filter((islandId) => unwritten(islandId) && placeInSight(islandId, player.position.x, player.position.z));
}
