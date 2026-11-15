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

/** A way into a region by water: a point of its water that touches another region's, and the unit step further in. */
export interface RegionDoor { x: number; z: number; inX: number; inZ: number; from: RegionId }

/** How close together the doors are looked for, metres, and how much water a door cell must have round it. */
const DOOR_STEP = 8;
const DOOR_ROOM = 10;

/**
 * Every door cell of a region: water of the region, at least 10 m from shore, whose neighbour 8 m east, west, south
 * or north is water of another region. On a lake country a region is entered through a narrows, from any side.
 */
export function regionDoors(regionId: RegionId): RegionDoor[] {
  const doors: RegionDoor[] = [];
  for (let z = COUNTRY_BOX.northZ; z <= COUNTRY_BOX.southZ; z += DOOR_STEP) {
    for (let x = COUNTRY_BOX.westX; x <= COUNTRY_BOX.eastX; x += DOOR_STEP) {
      if (-shoreGap(x, z) < DOOR_ROOM || countryRegion(x, z) !== regionId) continue;
      for (const [outX, outZ] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const from = countryRegion(x + outX * DOOR_STEP, z + outZ * DOOR_STEP);
        if (from === regionId || -shoreGap(x + outX * DOOR_STEP, z + outZ * DOOR_STEP) < DOOR_ROOM) continue;
        doors.push({ x, z, inX: -outX, inZ: -outZ, from });
        break;
      }
    }
  }
  return doors;
}

/**
 * A region's open water with the bearing of its longest clear run: of 32 bearings from `openWater`, the one with the
 * most metres ahead before the water comes within 20 m of a shore. For a test that paddles or sails a long way on a
 * set course (heading 0 is north, as the canoe's).
 */
export function longRun(regionId: RegionId): { x: number; z: number; heading: number; metres: number } {
  const from = openWater(regionId);
  let best = { heading: 0, metres: 0 };
  for (let index = 0; index < 32; index += 1) {
    const heading = (index / 32) * 2 * Math.PI - Math.PI;
    let metres = 0;
    while (metres < 2000 && -shoreGap(from.x + Math.sin(heading) * (metres + 5), from.z - Math.cos(heading) * (metres + 5)) >= 20) metres += 5;
    if (metres > best.metres) best = { heading, metres };
  }
  return { x: from.x, z: from.z, ...best };
}
