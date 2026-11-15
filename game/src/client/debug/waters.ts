/**
 * Where a staged shot stands on the lake country, found from the rules and never written down as numbers: a shot
 * that wants "open water of the Reach" asks here, so it does not end up on a hillside when a lake moves (the old
 * shots named points of the valley, and four of them were dry land the day the map changed).
 *
 * The same searches as the tests' `tests/country-support.ts`, kept here because the game cannot read the tests.
 * Every answer is the same on every run.
 */
import { ISLANDS_BY_ID, REGIONS_BY_ID } from '../../data/index.ts';
import type { IslandId, RegionId } from '../../data/index.ts';
import { COUNTRY_BOX, countryCurrent, countryRegion, countryRoughness, placeLanding, shoreGap } from '../../sim/country.ts';

/** How coarse the search is, metres. */
const SEARCH_STEP = 10;

/** The water's lattice holds single-precision numbers: 0.6 reads back as 0.6000000238. */
const WHOLE = 1e-6;

export interface StagedWater {
  x: number;
  z: number;
  /** The canoe's bearing there (0 is north, as the canoe's). */
  heading: number;
  /** Metres of water to the nearest shore. */
  room: number;
}

const found = new Map<RegionId, StagedWater>();

/**
 * The point of a region's water furthest from any shore, with the region's own roughness whole (past any narrows'
 * ramp) and its own current whole, heading down its longest clear run: of 32 bearings, the one with the most metres
 * ahead before the water comes within 20 m of a shore. So a canoe staged here has room to run when the shot is live.
 */
export function openWater(regionId: RegionId): StagedWater {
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
  let run = { heading: 0, metres: 0 };
  for (let index = 0; index < 32; index += 1) {
    const heading = (index / 32) * 2 * Math.PI - Math.PI;
    let metres = 0;
    while (metres < 2000 && -shoreGap(best.x + Math.sin(heading) * (metres + 5), best.z - Math.cos(heading) * (metres + 5)) >= 20) metres += 5;
    if (metres > run.metres) run = { heading, metres };
  }
  const water = { ...best, heading: run.heading };
  found.set(regionId, water);
  return { ...water };
}

/**
 * Afloat off a place's landing, bow to the place: on the line from the place's middle out through its landing,
 * the first point at least `metres` from the landing's shore that has `room` metres of water all round. Where the
 * lake is too small for that, the roomiest point of the line. So the place is ahead of the bow, whole in the picture.
 */
export function offLanding(placeId: IslandId, metres: number, room = 12): StagedWater {
  const landing = placeLanding(placeId);
  const definition = ISLANDS_BY_ID[placeId];
  const length = Math.hypot(landing.shore.x - definition.center.x, landing.shore.z - definition.center.z) || 1;
  const outX = (landing.shore.x - definition.center.x) / length;
  const outZ = (landing.shore.z - definition.center.z) / length;
  let best: StagedWater | null = null;
  for (let out = metres; out <= metres + 120; out += 2) {
    const x = landing.shore.x + outX * out;
    const z = landing.shore.z + outZ * out;
    const here = -shoreGap(x, z);
    if (here <= 0) {
      // The far shore: the line has left this water.
      if (best) break;
      continue;
    }
    if (!best || here > best.room) best = { x, z, heading: landing.bearing, room: here };
    if (here >= room) break;
  }
  if (best) return best;
  // No water on the line that far out (a landing in a cove): the landing's own water.
  return { x: landing.approach.x, z: landing.approach.z, heading: landing.bearing, room: -shoreGap(landing.approach.x, landing.approach.z) };
}
