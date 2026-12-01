/**
 * For the mainland's book-keeping tests (stage 5): shores with no place near, the water a point is in, and a spot
 * to float on in each water. Everything is asked of the lake country, nothing is a typed-in coordinate.
 */
import { COUNTRY } from '../src/data/country.ts';
import { ISLANDS, TUNING } from '../src/data/index.ts';
import type { IslandId } from '../src/data/index.ts';
import { lakeAt } from '../src/sim/lakes.ts';
import { shoreSpotBeside } from '../src/sim/interact.ts';
import { hullGrounding, islandAt, islandLanding, terrainHeight } from '../src/sim/world.ts';
import { openWater } from './country-support.ts';

/** A place's landing is at least this far from a bare shore, metres. */
const BARE_METRES = 120;

export interface BareShore {
  /** Afloat, 4 m short of where the hull grounds. */
  afloat: { x: number; z: number };
  /** Where the hull grounds, paddled straight on. */
  ground: { x: number; z: number };
  heading: number;
  /** A spot on the way in where a walker stands in the water deep enough to swim out from. */
  wade: { x: number; z: number };
}

let bare: BareShore[] | null = null;

/**
 * Every shore of the Reach with no place near that a hull reaches paddling straight out from the open water, one per
 * compass point of 16, and that a walker may step out onto. Since the thick bush (map-s4rules) the bush comes down to
 * the water at each lake divide and place divide: 3 of the 9 headings found here ground on such a stretch (0, 90 and
 * 337 degrees, on c-waist), where nobody steps out by design, so those are left out. Shores like that are asked
 * about in `bushshore.test.ts`.
 */
export function bareShores(hullTier = 0): BareShore[] {
  if (bare) return bare;
  const from = openWater('reach');
  const found: BareShore[] = [];
  for (let step = 0; step < 16; step += 1) {
    const heading = (step / 16) * 2 * Math.PI;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    for (let out = 0; out < 900; out += 0.25) {
      const [x, z] = [from.x + sin * out, from.z - cos * out];
      if (hullGrounding(x, z, heading, hullTier) <= 0) continue;
      const farFromPlaces = ISLANDS.every((place) => {
        const shore = islandLanding(place.id).shore;
        return Math.hypot(shore.x - x, shore.z - z) > BARE_METRES && Math.hypot(place.center.x - x, place.center.z - z) > BARE_METRES;
      });
      if (!farFromPlaces || islandAt(x, z) !== null) break;
      // The bush comes down to the water here: no step ashore (see above). Asked where the hull first grounds and on
      // to 3 m past it, since a paddled hull slides on a little: at 90 degrees it grounds by the band's last metre.
      if ([0, 1, 2, 3].some((on) => shoreSpotBeside(x + sin * on, z - cos * on, heading) === null)) break;
      // The wading spot: on in from the hull, the first ground between the two depths.
      let wade: { x: number; z: number } | null = null;
      const depth = TUNING.foot.swimOutDepth + 0.1;
      for (let on = -8; on < 30 && !wade; on += 0.05) {
        const [wadeX, wadeZ] = [x + sin * on, z - cos * on];
        const height = terrainHeight(wadeX, wadeZ);
        if (height <= -depth && height > -depth - 0.08) wade = { x: wadeX, z: wadeZ };
      }
      if (wade) found.push({ afloat: { x: x - sin * 4, z: z + cos * 4 }, ground: { x, z }, heading, wade });
      break;
    }
  }
  if (found.length < 2) throw new Error(`only ${found.length} bare shores on the Reach`);
  bare = found;
  return found;
}

/** The two bare shores furthest apart: one to stand off, one to beach the canoe on. */
export function twoBareShores(): [BareShore, BareShore] {
  const shores = bareShores();
  let best: [BareShore, BareShore] = [shores[0], shores[1]];
  let bestGap = 0;
  for (const first of shores) {
    for (const second of shores) {
      const gap = Math.hypot(first.ground.x - second.ground.x, first.ground.z - second.ground.z);
      if (gap > bestGap) { bestGap = gap; best = [first, second]; }
    }
  }
  return best;
}

/** A point afloat in each water of the country, by the water's id: the middle of its first drawn piece that is water of its own. */
export function afloatIn(waterId: string): { x: number; z: number } {
  const water = COUNTRY.waters.find((entry) => entry.id === waterId)!;
  for (const [ax, az, , bx, bz] of water.pieces) {
    for (const share of [0.5, 0, 1, 0.25, 0.75]) {
      const [x, z] = [ax + (bx - ax) * share, az + (bz - az) * share];
      if (lakeAt(COUNTRY, x, z) === waterId && terrainHeight(x, z) < -1.5) return { x, z };
    }
  }
  throw new Error(`no deep water found in ${waterId}`);
}

/**
 * The water a beached hull lies on: the first water astern of it (a beached hull's middle may be on the bank).
 * By the lake data's own `lakeAt`, which is not what the rules' wash-up reads.
 */
export function waterAstern(x: number, z: number, heading: number): string | null {
  for (let back = 0; back <= 40; back += 1) {
    const water = lakeAt(COUNTRY, x - Math.sin(heading) * back, z + Math.cos(heading) * back);
    if (water !== null) return water;
  }
  return null;
}

/** The places whose landing water is in this lake, by `lakeAt`. */
export function placesOn(waterId: string): IslandId[] {
  return ISLANDS.filter((place) => {
    const { approach } = islandLanding(place.id);
    return lakeAt(COUNTRY, approach.x, approach.z) === waterId;
  }).map((place) => place.id);
}

/** The place whose landing is nearest a point afloat, among the places on that point's own lake, by `lakeAt`. */
export function nearestLandingOn(x: number, z: number): IslandId {
  const places = placesOn(lakeAt(COUNTRY, x, z)!);
  if (places.length === 0) throw new Error('no place on this lake');
  const away = (placeId: IslandId): number => {
    const { approach } = islandLanding(placeId);
    return Math.hypot(approach.x - x, approach.z - z);
  };
  return [...places].sort((first, second) => away(first) - away(second))[0];
}
