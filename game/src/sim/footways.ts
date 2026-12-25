/** Shared walking lines from the beach to the fire or building apron.
 * Trail signs, the scuffed earth, the undergrowth and the animals agree
 * on the same switchbacks. */
import { walkingLine } from '../data/places.ts';
import { ISLANDS_BY_ID } from '../data/world.ts';
import type { IslandDefinition, IslandId } from '../data/types.ts';
import { placeLanding } from './country.ts';

export function footway(place: IslandDefinition) {
  const from = placeLanding(place.id).shore;
  const { end, length, dx, dz, points } = walkingLine(place, from);
  points.push({ ...end, along: length });
  let trackLength = 0;
  const legs = points.map((p, i) => {
    const a = i ? points[i - 1] : from;
    const span = Math.hypot(p.x - a.x, p.z - a.z);
    const start = trackLength;
    trackLength += span;
    return { x: a.x, z: a.z, dx: (p.x - a.x) / span, dz: (p.z - a.z) / span, span, start, until: p.along };
  });
  return {
    from, end, length, dx, dz, legs, trackLength,
    west: Math.min(from.x, ...points.map(p => p.x)), north: Math.min(from.z, ...points.map(p => p.z)),
    east: Math.max(from.x, ...points.map(p => p.x)), south: Math.max(from.z, ...points.map(p => p.z)),
  };
}

/** Position and tangent after walking this many metres from shore. */
export function onWay(path: ReturnType<typeof footway>, distance: number, side = 0) {
  const leg = path.legs.find((l) => distance <= l.start + l.span) ?? path.legs[path.legs.length - 1];
  const { dx, dz } = leg;
  const t = distance - leg.start;
  return { x: leg.x + dx * t + dz * side, z: leg.z + dz * t - dx * side, dx, dz };
}

/** Only marked paths get a clear walking lane. Wild groves, open marshes
 * and bare rocks have no painted track to keep free. */
export function hasTrail(place: IslandDefinition): boolean {
  return !!place.camp || place.landmarks.length > 0 && !place.landmarks.some(({ kind }) =>
    ['radio_tower', 'red_canoe', 'drying_rack', 'birch_grove', 'reed_bed', 'burn_snags',
      'leaning_pine', 'struck_pine'].includes(kind));
}

type Track = Pick<ReturnType<typeof footway>['legs'][number], 'x' | 'z' | 'dx' | 'dz' | 'span'>;
const tracks = new Map<IslandId, Track[]>();

// A walker can still take the old direct line up the west bank. Preserve
// its contour assist and camping clearance when moving the blazes to the
// longer trail. Both approaches meet at the same upper bend.
function walkingTracks(place: IslandDefinition): Track[] {
  if (!hasTrail(place)) return [];
  const { from, dx, dz, legs } = footway(place);
  if (place.id !== 'dads_lean_to') return legs;
  let x = from.x, z = from.z;
  const direct = [[24.75, 11.25], [27, 13.5], [30, 18], [36.75, 22.5], [49.5, 24.75]];
  const shortcut = direct.map(([along, side]) => {
    const ax = x, az = z;
    x = from.x + dx*along + dz*side;
    z = from.z + dz*along - dx*side;
    const span = Math.hypot(x-ax, z-az);
    return { x: ax, z: az, dx: (x-ax)/span, dz: (z-az)/span, span };
  });
  return [...legs, ...shortcut];
}

/** Distance to the nearest point of the walked route, including its bends.
 * Stop at the hearth so the clearing beyond it is still available to camp. */
export function trailDistance(id: IslandId, x: number, z: number): number {
  let path = tracks.get(id);
  if (path === undefined) {
    path = walkingTracks(ISLANDS_BY_ID[id]);
    tracks.set(id, path);
  }
  let nearest = Infinity;
  for (const leg of path) {
    const a = x - leg.x, b = z - leg.z;
    const t = Math.max(0, Math.min(leg.span, a * leg.dx + b * leg.dz));
    nearest = Math.min(nearest, (a - t * leg.dx) ** 2 + (b - t * leg.dz) ** 2);
  }
  return Math.sqrt(nearest);
}

// A blaze stands on the outside of a turn, looking a few paces ahead.
// The offsets leave the inside clear for a runner cutting the corner.
// [distance along the path, offset to its left, distance to aim ahead]
const POSTS: Partial<Record<IslandId, [number, number, number][]>> = {
  boom_bay: [[9, -2.45, 4.6], [41.4, 2.1, 3.7]],
  quarry_face: [[3.52, -2.22, 4], [46.5, 2.38, 4.2], [83, -2.4, 6], [122, 2.5, 5]],
  fire_tower_ridge: [[3.85, -2.38, 4.1], [33.7, 2.35, 4], [68.7, -2.25, 3.2]],
  dads_lean_to: [[7, -2.42, 4.5], [46.25, -2.5, 6]],
};

/** Local +X is the point of the arrow. The lower boards at the bends
 * are siblings of the taller sign visible from the bow. */
export function trailSigns(place: IslandDefinition) {
  const list = POSTS[place.id];
  if (!list) return [];
  const path = footway(place);
  return list.map(([at, side, lead], i) => {
    const { x, z } = onWay(path, at, side);
    const ahead = onWay(path, at + lead);
    return { x, z, at, lead, yaw: Math.atan2(z - ahead.z, ahead.x - x), scale: !i ? 1 : .82 };
  });
}
