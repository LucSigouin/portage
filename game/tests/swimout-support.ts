/** For the swim-out tests: a place to stand in the water. */
import { openWater } from './country-support.ts';
import { ISLANDS_BY_ID, TUNING } from '../src/data/index.ts';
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

/**
 * A spot in the shallows of the same shore as `from`, 40 to 80 m off, where a hull would lie beached, with the
 * straight way to it never deeper than a walker wades (looked at every half metre: finer than the rule's own 2 m).
 */
export function wadeableBeach(from: { x: number; z: number }): { x: number; z: number } {
  for (let away = 40; away <= 80; away += 2) {
    for (let angle = 0; angle < 2 * Math.PI; angle += 0.05) {
      const [x, z] = [from.x + Math.sin(angle) * away, from.z - Math.cos(angle) * away];
      const height = terrainHeight(x, z);
      if (height > -0.1 || height < -0.4) continue;
      let wadeable = true;
      for (let along = 0; along <= away && wadeable; along += 0.5) {
        wadeable = terrainHeight(from.x + Math.sin(angle) * along, from.z - Math.cos(angle) * along) >= -TUNING.foot.wadeDepth;
      }
      if (wadeable) return { x, z };
    }
  }
  throw new Error('no beach to wade to along this shore');
}
