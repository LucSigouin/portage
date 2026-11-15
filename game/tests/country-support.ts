/**
 * Where things are on the lake country, found from the rules and never written down as numbers: a test that needs
 * "open water of the Reach" asks here, so it does not move when a lake does. Every answer is the same on every run.
 */
import type { RegionId } from '../src/data/index.ts';
import { REGIONS_BY_ID } from '../src/data/index.ts';
import { COUNTRY_BOX, countryCurrent, countryRegion, countryRoughness, shoreGap } from '../src/sim/country.ts';

/** How coarse the search is, metres. */
const SEARCH_STEP = 10;

/** The water's lattice holds single-precision numbers: 0.6 reads back as 0.6000000238. */
const WHOLE = 1e-6;

const found = new Map<RegionId, { x: number; z: number; room: number }>();

/**
 * The point of a region's water furthest from any shore, with the region's own roughness whole (past any narrows'
 * ramp) and, where the region has a current, its own current whole. `room` is its metres of water to the nearest shore.
 */
export function openWater(regionId: RegionId): { x: number; z: number; room: number } {
  const known = found.get(regionId);
  if (known) return { ...known };
  const region = REGIONS_BY_ID[regionId];
  const flow = Math.hypot(region.current.x, region.current.z);
  let best: { x: number; z: number; room: number } | null = null;
  for (let z = COUNTRY_BOX.northZ; z <= COUNTRY_BOX.southZ; z += SEARCH_STEP) {
    for (let x = COUNTRY_BOX.westX; x <= COUNTRY_BOX.eastX; x += SEARCH_STEP) {
      const room = -shoreGap(x, z);
      if (room <= 0 || (best && room <= best.room)) continue;
      if (countryRegion(x, z) !== regionId) continue;
      if (Math.abs(countryRoughness(x, z) - region.roughness) > WHOLE) continue;
      if (flow > 0) {
        const current = countryCurrent(x, z);
        if (Math.abs(current.x - region.current.x) > WHOLE || Math.abs(current.z - region.current.z) > WHOLE) continue;
      }
      best = { x, z, room };
    }
  }
  if (!best) throw new Error(`No open water found in ${regionId}`);
  found.set(regionId, best);
  return { ...best };
}
