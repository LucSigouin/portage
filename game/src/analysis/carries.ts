/**
 * The side lakes' places (wave 7) for the solvability analysis: a place on a side lake is reached over its carry, not
 * by water from the start, so the water flood of `getIslandAccess` (`bot/navigation.ts`) never finds it.
 *
 * Since wave 8 the bot portages, and the analysis and the bot read one table: `getCarryAccess` floods the water grid
 * from the start at each level of canoe, crosses every carry whose near end it reaches onto the water at the far end,
 * and lists each place it then reaches with the least canoe that does it. The side lake's own water (its roughness,
 * the fog) is in that flood, and so is the main water up to the carry's first point: from the real geometry, not
 * from the places that happen to stand on the carry's main water (the first cut of wave 7).
 */
import type { IslandId } from '../data/types.ts';
import { getCarryAccess } from '../bot/navigation.ts';
import type { IslandAccess } from '../bot/navigation.ts';

/** The side lakes' places and the least canoe that reaches each over its carry. */
export function carryAccess(): Partial<Record<IslandId, IslandAccess>> {
  return getCarryAccess();
}
