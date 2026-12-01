/**
 * Where a capsize washes a canoe ashore (stage 5 of the lake country).
 *
 * The nearest landing on the lake the canoe went under on, never across land to another lake:
 *
 * - A landing is a place's own (`placeLanding`). A lake with no place (the five side lakes, today) has the ends of
 *   its portage trails for landings (the lake data's portage links): a spot a walker can leave on foot, by the
 *   trail. Where a lake has both, a place wins however near the trail's end is: a place has a camp and a name.
 * - "On the lake" is the water a point belongs to by the drawn pieces (`waterDistances`), afloat or ashore: a canoe
 *   in a narrows belongs to the nearer of its two lakes. It is the reading `countryWayOut` takes.
 * - A lake with no landing of its own sends the canoe on by water: to the nearest landing of the lakes one narrows
 *   away, then two, and so on. A portage is never crossed. With nothing reachable by water at all, the canoe goes
 *   back where it was last beached.
 *
 * Nearest is the straight line from the canoe to the landing's water.
 */
import { HULL_TIERS } from '../data/canoe.ts';
import { COUNTRY } from '../data/country.ts';
import type { IslandId } from '../data/types.ts';
import { ISLANDS } from '../data/world.ts';
import { countryHeight, placeLanding } from './country.ts';
import { waterDistances } from './lakes.ts';
import type { GameState } from './types.ts';
import { hullGrounding, landingBerth } from './world.ts';

/** A spot a canoe can be run ashore at. */
export interface WashLanding {
  /** The place it is the landing of, or null for a portage's end. */
  placeId: IslandId | null;
  /** The index in `COUNTRY.waters` of the lake it is on. */
  water: number;
  /** Deep water straight off it. */
  approach: { x: number; z: number };
  /** The spot on the shore. */
  shore: { x: number; z: number };
  /** Bearing from the approach to the shore. */
  bearing: number;
}

const scratch: number[] = [];

/** The index in `COUNTRY.waters` of the water a point belongs to, afloat or ashore: the nearest by the drawn pieces. */
export function waterIndexAt(x: number, z: number): number {
  waterDistances(COUNTRY, x, z, scratch);
  let own = 0;
  for (let water = 1; water < COUNTRY.waters.length; water += 1) if (scratch[water] < scratch[own]) own = water;
  return own;
}

/** A hull floats free over ground this far under the surface, metres: deeper than any hull's draft. */
const FLOATING_DEPTH = 1;

/** The nearest water deep enough to float in round a point on a shore, within 60 m, or null. */
function waterOff(x: number, z: number): { x: number; z: number } | null {
  for (let ring = 2; ring <= 60; ring += 2) {
    for (let step = 0; step < 24; step += 1) {
      const angle = (step / 24) * 2 * Math.PI;
      const [nearX, nearZ] = [x + Math.sin(angle) * ring, z - Math.cos(angle) * ring];
      if (countryHeight(nearX, nearZ) <= -FLOATING_DEPTH) return { x: nearX, z: nearZ };
    }
  }
  return null;
}

let landings: WashLanding[] | null = null;

/** Every landing of the country: each place's, then both ends of each portage trail. */
export function washLandings(): readonly WashLanding[] {
  if (landings) return landings;
  const found: WashLanding[] = [];
  for (const place of ISLANDS) {
    const { approach, shore, bearing } = placeLanding(place.id);
    found.push({ placeId: place.id, water: waterIndexAt(approach.x, approach.z), approach, shore, bearing });
  }
  for (const link of COUNTRY.links) {
    if (link.kind !== 'portage' || link.path.length === 0) continue;
    for (const end of [link.path[0], link.path[link.path.length - 1]]) {
      const approach = waterOff(end.x, end.z);
      if (!approach) continue;
      found.push({
        placeId: null, water: waterIndexAt(approach.x, approach.z), approach, shore: { x: end.x, z: end.z },
        bearing: Math.atan2(end.x - approach.x, -(end.z - approach.z)),
      });
    }
  }
  landings = found;
  return found;
}

/** The lakes one narrows away from each lake, by index. A portage joins no water. */
function neighboursByWater(): number[][] {
  const index = new Map(COUNTRY.waters.map((water, at) => [water.id, at]));
  const neighbours: number[][] = COUNTRY.waters.map(() => []);
  for (const link of COUNTRY.links) {
    if (link.kind !== 'narrows') continue;
    const [from, to] = [index.get(link.from), index.get(link.to)];
    if (from === undefined || to === undefined) continue;
    neighbours[from].push(to);
    neighbours[to].push(from);
  }
  return neighbours;
}

/** The landing a canoe that goes under at this point washes up on, or null when no landing can be reached by water. */
export function washLandingFor(x: number, z: number): WashLanding | null {
  const all = washLandings();
  const neighbours = neighboursByWater();
  const seen = new Set<number>([waterIndexAt(x, z)]);
  let ring = [...seen];
  while (ring.length > 0) {
    for (const wanted of ['place', 'trail'] as const) {
      let best: WashLanding | null = null;
      let bestAway = Infinity;
      for (const landing of all) {
        if (!ring.includes(landing.water) || (landing.placeId !== null) !== (wanted === 'place')) continue;
        const away = Math.hypot(landing.approach.x - x, landing.approach.z - z);
        if (away < bestAway) { bestAway = away; best = landing; }
      }
      if (best) return best;
    }
    const next: number[] = [];
    for (const water of ring) {
      for (const other of neighbours[water]) {
        if (!seen.has(other)) { seen.add(other); next.push(other); }
      }
    }
    ring = next;
  }
  return null;
}

/** Where a hull run straight in at a landing comes to rest: `landingBerth` for a place, the same walk in for a portage's end. */
function berthAt(landing: WashLanding, hullTier: number): { x: number; z: number; heading: number } {
  if (landing.placeId !== null) return landingBerth(landing.placeId, hullTier);
  const [forwardX, forwardZ] = [Math.sin(landing.bearing), -Math.cos(landing.bearing)];
  // On past the mark by a hull's length: the trail's end may stand a step back from the waterline.
  const distance = Math.hypot(landing.shore.x - landing.approach.x, landing.shore.z - landing.approach.z)
    + HULL_TIERS[hullTier].dimensions.length;
  let berth = { x: landing.approach.x, z: landing.approach.z };
  for (let travelled = 0; travelled <= distance; travelled += 0.2) {
    const [x, z] = [landing.approach.x + forwardX * travelled, landing.approach.z + forwardZ * travelled];
    if (hullGrounding(x, z, landing.bearing, hullTier) > 0) break;
    berth = { x, z };
  }
  return { ...berth, heading: landing.bearing };
}

/**
 * Where this canoe washes up if it goes under where it floats now: the berth, and the place it is the landing of
 * (null at a portage's end, or back on a beach with no name).
 */
export function washUpPoint(state: GameState): { islandId: IslandId | null; x: number; z: number; heading: number } {
  const canoe = state.canoe;
  const landing = washLandingFor(canoe.position.x, canoe.position.z);
  if (!landing) {
    const { x, z, heading, islandId } = canoe.lastBeached;
    return { islandId, x, z, heading };
  }
  return { islandId: landing.placeId, ...berthAt(landing, canoe.hullTier) };
}
