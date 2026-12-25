/** Everything here is paint. The same footway keeps flowers off the trail and
 * puts a scuff in the moss. It ends at the hearth when a place has one. */
import { ISLANDS, NODES_BY_ISLAND, NPCS, NPC_IDS, spotPosition } from '../../data/index.ts';
import type { IslandDefinition } from '../../data/index.ts';
import { footway, hasTrail, trailSigns } from '../../sim/footways.ts';
export { onWay } from '../../sim/footways.ts';
import { LANDMARK_CLEARANCE, LANDMARK_FOOTPRINT } from '../../sim/scatter.ts';
import { exposedRock, presetIdFor } from '../presets.ts';

type Point = { x: number; z: number };
type Gap = Point & { radius: number };

function gaps(place: IslandDefinition): Gap[] {
  const empty: Gap[] = [];
  for (const { x, z } of trailSigns(place)) empty.push({ x, z, radius: .66 });
  for (const site of place.landmarks) {
    const p = spotPosition(place, site.spot);
    empty.push({ ...p, radius: Math.max(1, LANDMARK_CLEARANCE[site.kind] * 0.78) });
    const angle = -(site.bearing + place.rotation);
    for (const [x, z, radius] of LANDMARK_FOOTPRINT[site.kind] ?? []) {
      empty.push({ x: p.x + x * Math.cos(angle) + z * Math.sin(angle), z: p.z - x * Math.sin(angle) + z * Math.cos(angle), radius });
    }
  }
  if (place.camp) empty.push({ ...spotPosition(place, place.camp.spot), radius: 4.6 });
  for (const id of NPC_IDS) {
    const npc = NPCS[id];
    if (npc.islandId === place.id) empty.push({ ...spotPosition(place, npc.spot), radius: 1.9 });
  }
  for (const node of NODES_BY_ISLAND[place.id]) {
    empty.push({ ...node.position, radius: node.typeId === 'message_bottle' ? 1.65 : 1.1 });
  }
  return empty;
}

function clearing(place: IslandDefinition) {
  const kinds = place.landmarks.map((site) => site.kind);
  const preset = presetIdFor(place);
  const habitat = exposedRock(place) ? 'bare'
    : kinds.includes('burn_snags') ? 'burn'
    : kinds.includes('birch_grove') ? 'birch'
    : kinds.includes('orchard_rows') ? 'orchard'
    : preset;
  return {
    id: place.id, ...footway(place), gaps: gaps(place), preset, habitat,
    tended: hasTrail(place),
  };
}

export type Clearing = ReturnType<typeof clearing>;
export const CLEARINGS = ISLANDS.map(clearing);

/** Progress along the shore-to-hearth bearing, independent of detours. */
export function alongWay(path: Clearing, x: number, z: number): number {
  return (x - path.from.x) * path.dx + (z - path.from.z) * path.dz;
}

export function acrossWay(path: Clearing, x: number, z: number): number {
  if (path.legs.length === 1) return (x - path.from.x) * path.dz - (z - path.from.z) * path.dx;
  // Distance to the closest leg, sign from the leg at this inland depth.
  // The nearest leg alone can flip sign across the inside of a tight bend.
  const along = alongWay(path, x, z);
  let nearest = Infinity, sign = 0;
  const last = path.legs.length - 1;
  for (let i = 0; i <= last; i++) {
    const l = path.legs[i], a = x - l.x, b = z - l.z;
    const side = a * l.dz - b * l.dx;
    if (!sign && (along <= l.until || i === last)) sign = side < 0 ? -1 : 1;
    const t = a * l.dx + b * l.dz;
    const past = i && t < 0 ? t : i < last && t > l.span ? t - l.span : 0;
    nearest = Math.min(nearest, side * side + past * past);
  }
  return sign * Math.sqrt(nearest);
}

/** Signed distances keep the paint continuous across a triangle, even
 * where the track is narrower than one ground cell. */
export function footways(positions: Float32Array, step: number): Float32Array | null {
  const size = positions.length;
  const paths = CLEARINGS.filter((p) => p.tended && p.east + 12 > positions[0] && p.south + 12 > positions[2]
    && p.west - 12 < positions[size - 3] && p.north - 12 < positions[size - 1]);
  if (!paths.length || step > 5) return null;
  const marks = new Float32Array(size);
  for (let i = 0; i < size; i += 3) {
    const x = positions[i], z = positions[i + 2];
    for (const p of paths) {
      if (x < p.west - 12 || x > p.east + 12 || z < p.north - 12 || z > p.south + 12) continue;
      const y = alongWay(p, x, z);
      const side = acrossWay(p, x, z);
      if (Math.abs(side) > 12 || y < -12 || y > p.length + 12) continue;
      marks[i] = side;
      marks[i + 1] = Math.min(y, p.length - y);
      // The sign of the coverage channel marks long switchbacks.
      // Keep its magnitude at one so a partially covered triangle
      // cannot paint a second trail beyond the edge of this strip.
      marks[i + 2] = p.trackLength > 1.22 * p.length ? -1 : 1;
    }
  }
  return marks;
}
