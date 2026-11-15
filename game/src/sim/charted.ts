/**
 * Whether the crew has an island on its chart: the one rule the map, the quest marks and the names drawn over
 * the world all ask (round 7: "the moment the island becomes charted is when it's name should appear").
 *
 * An island is charted once anyone in the crew has come within `TUNING.world.discoverRange` of its shore
 * (`updateSurroundings` in `step.ts` adds it to `state.discoveredIslands`), and a map table charts them all.
 * The chart is the crew's: a guest reads it from the host's state like everything else.
 */
import type { IslandId } from '../data/types.ts';
import { hasAttachment } from './inventory.ts';
import type { GameState } from './types.ts';

export function islandCharted(state: GameState, islandId: IslandId): boolean {
  return hasAttachment(state, 'map_table') || state.discoveredIslands.includes(islandId);
}
