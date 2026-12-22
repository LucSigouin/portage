import type { GameState } from './types.ts';
import { landingBerth } from './world.ts';

/**
 * The last shore the crew stepped onto is shared by everyone in the boat.
 * A bump in passing is not a visit. Older saves only record lastBeached.
 * Use the place's safe berth for the current hull, or the actual beach on
 * unnamed shores (including the little island where the journey begins).
 */
export function washUpPoint(state: GameState): GameState['canoe']['lastBeached'] {
  const { lastLanding, lastBeached, hullTier } = state.canoe;
  const landing = lastLanding ?? lastBeached;
  return landing.islandId === null
    ? { ...landing }
    : { islandId: landing.islandId, ...landingBerth(landing.islandId, hullTier) };
}
