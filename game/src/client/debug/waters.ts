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
import { COUNTRY_BOX, countryCurrent, countryHeight, countryRegion, countryRoughness, placeLanding, shoreGap } from '../../sim/country.ts';
import { FOG_HEAPS, fogBanks } from '../../look/world/dressing.ts';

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

/** One soft heap of a bank of fog as the look draws it, grown by all its seeded jitter can add. */
interface FogHeap {
  x: number; y: number; z: number;
  reachX: number; reachY: number; reachZ: number;
}

const heapsFound = new Map<RegionId, FogHeap[]>();

/**
 * Every heap of a fogged region's banks, from the look's own rule (`fogBanks`), each as big as its seeded size can
 * come out (15% over the middle size) and reaching 10 m further each way on the water (a bank's seeded shift).
 * A bank is no small thing: a big one is 200 m long, 130 m across and 25 m tall, and from inside one the picture
 * is grey from edge to edge.
 */
export function fogHeaps(regionId: RegionId): FogHeap[] {
  const known = heapsFound.get(regionId);
  if (known) return known;
  const heaps: FogHeap[] = [];
  if (REGIONS_BY_ID[regionId].fogWall) {
    for (const bank of fogBanks(regionId, () => 0.5)) {
      const size = bank.scale * 1.15;
      for (const heap of FOG_HEAPS) {
        heaps.push({
          x: bank.x + heap.at[0] * bank.scale, y: bank.y + heap.at[1] * bank.scale, z: bank.z + heap.at[2] * bank.scale,
          reachX: heap.reach[0] * size + 10, reachY: heap.reach[1] * size, reachZ: heap.reach[2] * size + 10,
        });
      }
    }
  }
  heapsFound.set(regionId, heaps);
  return heaps;
}

/** Is this point inside a bank of the region's fog? `y` is metres over the water. */
export function inFog(regionId: RegionId, x: number, y: number, z: number): boolean {
  for (const heap of fogHeaps(regionId)) {
    const dx = (x - heap.x) / heap.reachX;
    const dy = (y - heap.y) / heap.reachY;
    const dz = (z - heap.z) / heap.reachZ;
    if (dx * dx + dy * dy + dz * dz < 1) return true;
  }
  return false;
}

/** How high over the water a staged shot's sight line ends on a tower, metres over the tower's ground. */
export const TOWER_SIGHT_METRES = 18;

export interface ClearWater extends StagedWater {
  /** True when the line from the eye to the tower passes through no bank; false when only the canoe is clear. */
  sightClear: boolean;
}

/**
 * Afloat on a fogged lake with a place's middle (where its tower stands) ahead of the bow, the bow turned `bowOff`
 * radians off it (to the right when positive), and no bank of fog round the canoe, round the eye `eyeBack` metres
 * astern, or on the line from the eye to the tower: of every such point
 * of the lake's water with `room` metres to a shore, the one nearest the place. Where no point has the whole line
 * clear, the nearest with the canoe and the eye clear (`sightClear` false: the tower is behind a bank). Null where
 * the lake has no water clear of its banks at all.
 */
export function clearOfFog(placeId: IslandId, eyeBack: number, bowOff = 0, room = 12, nearest = 0): ClearWater | null {
  const definition = ISLANDS_BY_ID[placeId];
  const regionId = definition.regionId;
  const towerX = definition.center.x;
  const towerZ = definition.center.z;
  const towerY = Math.max(0, countryHeight(towerX, towerZ)) + TOWER_SIGHT_METRES;
  let best: (ClearWater & { away: number }) | null = null;
  for (let z = COUNTRY_BOX.northZ; z <= COUNTRY_BOX.southZ; z += SEARCH_STEP) {
    for (let x = COUNTRY_BOX.westX; x <= COUNTRY_BOX.eastX; x += SEARCH_STEP) {
      const away = Math.hypot(towerX - x, towerZ - z);
      if (away < nearest) continue;
      if (best && best.sightClear && away >= best.away) continue;
      const here = -shoreGap(x, z);
      if (here < room || countryRegion(x, z) !== regionId) continue;
      const heading = Math.atan2(towerX - x, -(towerZ - z)) + bowOff;
      const eyeX = x - Math.sin(heading) * eyeBack;
      const eyeZ = z + Math.cos(heading) * eyeBack;
      if (shoreGap(eyeX, eyeZ) >= 0 || inFog(regionId, x, 1, z) || inFog(regionId, eyeX, 2, eyeZ)) continue;
      let sightClear = true;
      for (let along = 0; along <= away + eyeBack && sightClear; along += 4) {
        const share = along / (away + eyeBack);
        sightClear = !inFog(regionId, eyeX + (towerX - eyeX) * share, 2 + (towerY - 2) * share, eyeZ + (towerZ - eyeZ) * share);
      }
      if (best && (best.sightClear && !sightClear)) continue;
      if (best && best.sightClear === sightClear && away >= best.away) continue;
      best = { x, z, heading, room: here, sightClear, away };
    }
  }
  if (!best) return null;
  return { x: best.x, z: best.z, heading: best.heading, room: best.room, sightClear: best.sightClear };
}
