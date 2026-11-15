/** For the swim-out tests: a place to stand in the water. */
import { openWater } from './country-support.ts';
import { ISLANDS_BY_ID } from '../src/data/index.ts';
import type { IslandId } from '../src/data/index.ts';
import { islandAt, terrainHeight } from '../src/sim/index.ts';

/** A point off an island's shore where the ground is this far under the water, found by walking out from its middle. */
export function inTheWater(islandId: IslandId, depth: number): { x: number; z: number } {
  const { center } = ISLANDS_BY_ID[islandId];
  for (let angle = 0; angle < 2 * Math.PI; angle += 0.3) {
    let wasDry = false;
    for (let out = 0; out < 400; out += 0.05) {
      const [x, z] = [center.x + Math.sin(angle) * out, center.z - Math.cos(angle) * out];
      const height = terrainHeight(x, z);
      if (height > 0.2) wasDry = true;
      if (wasDry && height <= -depth && height > -depth - 0.08 && islandAt(x, z) === islandId) return { x, z };
      if (height < -depth - 0.08) break;
    }
  }
  throw new Error(`no water ${depth} m deep off ${islandId}`);
}

/**
 * Calm open water of the Shallows, far off Home Knoll's shore: where the crewmate has taken the canoe. Asked of the
 * lake country (it was 200, 1300 in the island valley: dry land now, where the canoe sat beached and not afloat).
 */
export const OPEN_WATER: { x: number; z: number } = openWater('shallows');
