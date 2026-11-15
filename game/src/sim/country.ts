/**
 * The country: everything the rules know about shores and about places, behind one door.
 *
 * Today the country is 15 round islands in a valley, and every answer here is worked out from an island's ellipse.
 * When the ground becomes a mainland with a chain of lakes, the bodies in this file change and their callers do not:
 * nothing outside this file (and `sim/world.ts`, the ground itself) should read a place's radii, its centre or its
 * unit landing to learn where a shore is.
 *
 * - `shoreGap(x, z)`: metres to the nearest shore, above 0 ashore, below 0 afloat.
 * - `placeShoreGap(placeId, x, z)`: the same, to one place's own shore.
 * - `placeAt(x, z)`: the place whose ground a point is on, or null.
 * - `placeNear(x, z)`: the place closest to a point.
 * - `placeLanding(placeId)`: where a canoe comes in.
 * - `placeGround(placeId)`: the box a place's content lies in.
 * - `landingPath(definition, share)`: the way up from the landing toward the middle of a place.
 * - `COUNTRY_BOX`: the edges of the whole country.
 *
 * The old names (`islandAt`, `nearestIsland`, `islandLanding` in `sim/world.ts`, `shoreDistance` in
 * `data/places.ts`) still stand and give the same answers: `tests/country.test.ts` holds the two together.
 */
import { placeShoreDistance } from '../data/places.ts';
import { TUNING } from '../data/tuning.ts';
import type { IslandDefinition, IslandId } from '../data/types.ts';
import { ISLANDS, ISLANDS_BY_ID, spotPosition } from '../data/world.ts';
import { islandAt, islandLanding, nearestIsland } from './world.ts';
import type { Landing } from './world.ts';

/** The edges of the country, world metres. Everything the rules search (the bot's water grid) lies inside it. */
export const COUNTRY_BOX = {
  westX: -TUNING.world.halfExtent,
  eastX: TUNING.world.halfExtent,
  northZ: -TUNING.world.halfExtent,
  southZ: TUNING.world.halfExtent,
} as const;

/** The box a place's content lies in, and the sizes the rules take from it. */
export interface PlaceGround {
  /** Its middle, world metres. */
  x: number;
  z: number;
  /** Everything of the place is within this many metres of its middle. */
  reach: number;
  /** Half its size along and across its own axes, metres (a spot's `along` and `across` are shares of these). */
  halfAlong: number;
  halfAcross: number;
  /** How far its own axes are turned, radians. */
  rotation: number;
  /** Its dry land, hectares (close enough for a density). */
  hectares: number;
  /** The length of its shoreline, metres. */
  shoreMetres: number;
}

/** The ground of a place given by its row of the world table (the viewer stages rows that are not in the table). */
export function groundOf(definition: IslandDefinition): PlaceGround {
  const { radiusX, radiusZ } = definition;
  return {
    x: definition.center.x,
    z: definition.center.z,
    reach: Math.max(radiusX, radiusZ),
    halfAlong: radiusX,
    halfAcross: radiusZ,
    rotation: definition.rotation,
    hectares: (Math.PI * radiusX * radiusZ) / 10_000,
    // Ramanujan's ellipse.
    shoreMetres: Math.PI * (3 * (radiusX + radiusZ) - Math.sqrt((3 * radiusX + radiusZ) * (radiusX + 3 * radiusZ))),
  };
}

const GROUNDS = Object.fromEntries(ISLANDS.map((definition) => [definition.id, groundOf(definition)])) as Record<IslandId, PlaceGround>;

/** The box a place's content lies in. One object per place, shared: do not change it. */
export function placeGround(placeId: IslandId): Readonly<PlaceGround> {
  return GROUNDS[placeId];
}

/** The place whose ground a point is on or right beside, or null: out on the water, or ashore between places. */
export function placeAt(x: number, z: number): IslandId | null {
  return islandAt(x, z);
}

/** The place whose shore is closest to a point. */
export function placeNear(x: number, z: number): IslandId {
  return nearestIsland(x, z);
}

/** Where a canoe comes in at a place: the spot on its shore, the deep water straight off it, the bearing between. */
export function placeLanding(placeId: IslandId): Landing {
  return islandLanding(placeId);
}

/**
 * A point on the straight way between a place's middle (share 0) and its landing on the shore (share 1).
 * Past 1 it runs on out over the water: 1.5 is the landing's deep water.
 */
export function landingPath(definition: IslandDefinition, share: number): { x: number; z: number } {
  return spotPosition(definition, { along: definition.landing.along * share, across: definition.landing.across * share });
}

/**
 * Metres from a point to one place's own shore, along the line to the place's middle:
 * above 0 on its ground, below 0 off it.
 */
export function placeShoreGap(placeId: IslandId, x: number, z: number): number {
  const definition = ISLANDS_BY_ID[placeId];
  const outside = placeShoreDistance(definition, x, z);
  if (outside > 0) return -outside;
  const ground = GROUNDS[placeId];
  const offsetX = x - ground.x;
  const offsetZ = z - ground.z;
  const cosine = Math.cos(ground.rotation);
  const sine = Math.sin(ground.rotation);
  const share = Math.hypot((offsetX * cosine + offsetZ * sine) / ground.halfAlong, (-offsetX * sine + offsetZ * cosine) / ground.halfAcross);
  // At the very middle every line out is as good as another: take the short way.
  if (share === 0) return Math.min(ground.halfAlong, ground.halfAcross);
  return Math.hypot(offsetX, offsetZ) * (1 / share - 1);
}

/**
 * Metres from a point to the nearest shore: above 0 ashore, below 0 afloat.
 * Today the only shores it knows are the places' own (the valley's walls are no place to land).
 */
export function shoreGap(x: number, z: number): number {
  let gap = -Infinity;
  for (const definition of ISLANDS) gap = Math.max(gap, placeShoreGap(definition.id, x, z));
  return gap;
}
