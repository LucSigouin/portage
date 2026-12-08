/** Helpers for the tests of camp things on the ground (wave B, `src/sim/placed.ts`). */
import { ISLANDS_BY_ID } from '../src/data/index.ts';
import type { PlaceableId } from '../src/data/index.ts';
import { placeRefusal, placedBlocked, playerOf, terrainHeight } from '../src/sim/index.ts';
import type { GameState } from '../src/sim/index.ts';
import { landingPath } from '../src/sim/country.ts';

export const HOME = 'home_knoll' as const;

/**
 * Open ground on Home Knoll where a thing of this kind may stand with the player 2 m south of it, found by search:
 * the player is put there, and the spot is returned.
 */
export function openGround(state: GameState, kind: PlaceableId = 'workbench', skip = 0, playerId = 0): { x: number; z: number } {
  const island = ISLANDS_BY_ID[HOME];
  const middle = landingPath(island, 0.5);
  let skipped = 0;
  for (let ring = 6; ring <= 70; ring += 2) {
    for (let step = 0; step < 24; step += 1) {
      const x = middle.x + Math.sin((step / 24) * Math.PI * 2) * ring;
      const z = middle.z - Math.cos((step / 24) * Math.PI * 2) * ring;
      const player = playerOf(state, playerId);
      Object.assign(player, { mode: 'foot', seat: null, islandId: HOME, position: { x, y: terrainHeight(x, z + 2), z: z + 2 } });
      if (placeRefusal(state, player, kind, x, z, 0) !== null) continue;
      if (placedBlocked(state, x, z + 2)) continue;
      if (skipped < skip) { skipped += 1; continue; }
      return { x, z };
    }
  }
  throw new Error('no open ground on Home Knoll');
}

