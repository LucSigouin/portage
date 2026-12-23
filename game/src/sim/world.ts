/**
 * Pure world functions shared by the simulation and rendering, so the canoe
 * sits on the water you see and feet stand on the ground you see.
 */
import { fallsBlock } from '../data/falls.ts';
import { riverBlocked } from './river.ts';
import { damBlocks } from '../data/gate.ts';
import type { IslandId, RegionDefinition } from '../data/types.ts';
import { HULL_TIERS } from '../data/canoe.ts';
import { TUNING } from '../data/tuning.ts';
import { ISLANDS, QUARRY_BENCHES, REGIONS_BY_ID, VALLEY_HALF_WIDTH, WAVE_TABLE, spotPosition } from '../data/world.ts';
import { countryCurrent, countryHeight, countryRegion, countryRoughness, placeAt, placeLanding, placeNear, walkable } from './country.ts';
import { BRIDGE, bridgeFloor, onBridge } from '../data/road.ts';
import { deckHeight, dockOverlap, onGangway } from './dock.ts';
import type { Vector3 } from './types.ts';

const smoothstep = (value: number): number => {
  const clamped = value <= 0 ? 0 : value >= 1 ? 1 : value;
  return clamped * clamped * (3 - 2 * clamped);
};

// --- Water ------------------------------------------------------------------

/**
 * Height of the water surface above rest level, metres.
 *
 *   roughness * sum_i amplitude_i * sin(wavenumber_i * (directionX_i * x + directionZ_i * z)
 *                                       - angularFrequency_i * time + phase_i)
 *
 * with the components of `WAVE_TABLE`. A shader that evaluates the same sum
 * matches this function exactly. `roughness` comes from `waterRoughnessAt`.
 */
export function waveHeight(x: number, z: number, time: number, roughness: number): number {
  let height = 0;
  for (const component of WAVE_TABLE) {
    const phase = component.wavenumber * (component.directionX * x + component.directionZ * z)
      - component.angularFrequency * time + component.phase;
    height += component.amplitude * Math.sin(phase);
  }
  return roughness * height;
}

/** Slope of the water surface: (d height / dx, d height / dz). */
export function waveGradient(x: number, z: number, time: number, roughness: number): { x: number; z: number } {
  let gradientX = 0;
  let gradientZ = 0;
  for (const component of WAVE_TABLE) {
    const phase = component.wavenumber * (component.directionX * x + component.directionZ * z)
      - component.angularFrequency * time + component.phase;
    const slope = component.amplitude * component.wavenumber * Math.cos(phase);
    gradientX += slope * component.directionX;
    gradientZ += slope * component.directionZ;
  }
  return { x: roughness * gradientX, z: roughness * gradientZ };
}

/** Unit normal of the water surface. */
export function waveNormal(x: number, z: number, time: number, roughness: number): Vector3 {
  const gradient = waveGradient(x, z, time, roughness);
  const length = Math.hypot(gradient.x, 1, gradient.z);
  return { x: -gradient.x / length, y: 1 / length, z: -gradient.z / length };
}

// --- Regions ----------------------------------------------------------------

/** The region of the lake under a point; ashore, of the nearest water. South to north: calm, chop, fast, fog. */
export function regionAt(x: number, z: number): RegionDefinition {
  return REGIONS_BY_ID[countryRegion(x, z)];
}

/** Region roughness without weather. Ramps up along a narrows, just inside a rougher lake. */
export function baseRoughnessAt(x: number, z: number): number {
  return countryRoughness(x, z);
}

/**
 * Water roughness with weather: region roughness plus the storm bonus.
 * `stormLevel` is `state.weather.stormLevel` (0 to 1).
 */
export function waterRoughnessAt(x: number, z: number, stormLevel: number): number {
  return baseRoughnessAt(x, z) + stormLevel;
}

/** Water current at a point, metres per second: its lake's, fading out along a narrows toward another region's lake. */
export function currentAt(x: number, z: number): { x: number; z: number } {
  return countryCurrent(x, z);
}

// --- Terrain ----------------------------------------------------------------

/**
 * Half-width of the old flooded valley's floor at z. The ground no longer has a valley: this stands only for the
 * look and the chart, which still draw walls and far forest from it, until they read the lake country instead.
 */
export function valleyHalfWidth(z: number): number {
  const points = VALLEY_HALF_WIDTH;
  if (z <= points[0].z) return points[0].halfWidth;
  for (let index = 1; index < points.length; index += 1) {
    const upper = points[index];
    if (z <= upper.z) {
      const lower = points[index - 1];
      return lower.halfWidth + (upper.halfWidth - lower.halfWidth) * smoothstep((z - lower.z) / (upper.z - lower.z));
    }
  }
  return points[points.length - 1].halfWidth;
}

/**
 * Ground height at a point, metres. Negative is under water. The lake country's ground (`sim/country.ts`):
 * the lake data's shores, beaches, hills and lake beds, with a hill added under each tall place.
 */
export function terrainHeight(x: number, z: number): number {
  return countryHeight(x, z);
}

// --- Ground under feet --------------------------------------------------------

/** The quarry's benches in the world: where the cut stands, how it is turned, and each block's top. */
const QUARRY = (() => {
  const { landmark, rows, columns, front, depth, firstColumnX, columnWidth, lip } = QUARRY_BENCHES;
  for (const island of ISLANDS) {
    const placed = island.landmarks.find((candidate) => candidate.kind === landmark);
    if (!placed) continue;
    const origin = spotPosition(island, placed.spot);
    // The same turn the look gives a landmark: by its bearing and its island's.
    const turn = -(placed.bearing + island.rotation);
    const cosine = Math.cos(turn);
    const sine = Math.sin(turn);
    const tops: number[][] = [];
    for (let row = 0; row < rows; row += 1) {
      tops.push([]);
      for (let column = 0; column < columns; column += 1) {
        const x = firstColumnX + column * columnWidth;
        const z = front + (row + 1) * depth;
        tops[row].push(terrainHeight(origin.x + x * cosine + z * sine, origin.z - x * sine + z * cosine) + lip);
      }
    }
    const left = firstColumnX - columnWidth / 2;
    // No block is farther from the landmark's origin than its farthest corner.
    const reach = Math.hypot(Math.max(-left, left + columns * columnWidth), Math.max(-front, front + rows * depth));
    return { origin, cosine, sine, tops, left, reach };
  }
  return null;
})();

/** The top of the quarry bench over a point, or null when no bench is there. */
function benchTopAt(x: number, z: number): number | null {
  if (!QUARRY) return null;
  const offsetX = x - QUARRY.origin.x;
  const offsetZ = z - QUARRY.origin.z;
  if (Math.abs(offsetX) > QUARRY.reach || Math.abs(offsetZ) > QUARRY.reach) return null;
  const localX = offsetX * QUARRY.cosine - offsetZ * QUARRY.sine;
  const localZ = offsetX * QUARRY.sine + offsetZ * QUARRY.cosine;
  const column = Math.floor((localX - QUARRY.left) / QUARRY_BENCHES.columnWidth);
  const row = Math.floor((localZ - QUARRY_BENCHES.front) / QUARRY_BENCHES.depth);
  if (column < 0 || column >= QUARRY_BENCHES.columns || row < 0 || row >= QUARRY_BENCHES.rows) return null;
  return QUARRY.tops[row][column];
}

/**
 * The height feet stand at, metres: the terrain, Wren's boards or the flat top of a quarry bench where one is
 * drawn on it. `terrainHeight` stays the smooth hill the look models its ground and fits its
 * landmarks from; this is what walking, climbing and standing go by, so a bench's face is a wall
 * and its top is a floor.
 */
export function groundHeight(x: number, z: number): number {
  const height = terrainHeight(x, z);
  if (onBridge(x, z)) return Math.max(height, bridgeFloor(z));
  const bench = benchTopAt(x, z);
  return bench !== null && bench > height ? bench : deckHeight(x, z, height);
}

/** The old name of `placeAt`: the place a point is on or right beside, or null. */
export function islandAt(x: number, z: number): IslandId | null {
  return onGangway(x, z) ? 'steeple_rock' : placeAt(x, z);
}

/** The old name of `placeNear`: the place closest to a point. */
export function nearestIsland(x: number, z: number): IslandId {
  return placeNear(x, z);
}

// --- Bearings ---------------------------------------------------------------

/** Unit vector for a bearing: (sin, -cos). Bearing 0 points north (-z). */
export function bearingVector(bearing: number): { x: number; z: number } {
  return { x: Math.sin(bearing), z: -Math.cos(bearing) };
}

/** Bearing from one point to another, radians in (-PI, PI]. */
export function bearingBetween(fromX: number, fromZ: number, toX: number, toZ: number): number {
  return Math.atan2(toX - fromX, -(toZ - fromZ));
}

/** Smallest signed difference between two bearings, in (-PI, PI]. */
export function bearingDifference(target: number, current: number): number {
  let difference = (target - current) % (2 * Math.PI);
  if (difference > Math.PI) difference -= 2 * Math.PI;
  if (difference <= -Math.PI) difference += 2 * Math.PI;
  return difference;
}

// --- Landings ---------------------------------------------------------------

export interface Landing {
  /** Point on the shoreline. */
  shore: { x: number; z: number };
  /** Point in deep water straight off the beach. */
  approach: { x: number; z: number };
  /** Bearing from the approach point to the shore. */
  bearing: number;
}

/** The old name of `placeLanding`: where a canoe comes in at a place. */
export function islandLanding(islandId: IslandId): Landing {
  return placeLanding(islandId);
}

/**
 * How far the hull sits into the ground: the highest ground under the bow,
 * centre and stern plus the draft. At or below 0 the canoe floats free.
 */
export function hullGrounding(x: number, z: number, heading: number, hullTier: number): number {
  const dimensions = HULL_TIERS[hullTier].dimensions;
  const forward = bearingVector(heading);
  const reach = dimensions.length / 2 - 0.2;
  const ground = Math.max(
    terrainHeight(x + forward.x * reach, z + forward.z * reach),
    terrainHeight(x, z),
    terrainHeight(x - forward.x * reach, z - forward.z * reach),
  );
  const depth = Math.max(ground + dimensions.draft, dockOverlap(x, z, heading, dimensions.length, dimensions.beam));
  if (z < BRIDGE.north - 5 || z > BRIDGE.south + 5 || Math.abs(x - BRIDGE.x) > 8) return depth;
  // Each ramp rests on a solid timber crib. Test both sets of rectangle axes, keeping
  // the whole central opening free, including boats threading the gap diagonally.
  const dx = x - BRIDGE.x, a = Math.abs(forward.x), b = Math.abs(forward.z);
  const w = BRIDGE.halfWidth, d = BRIDGE.ramp / 2;
  const l = dimensions.length / 2, r = dimensions.beam / 2;
  const overlap = (dz: number): number => Math.min(
    w + a * l + b * r - Math.abs(dx), d + b * l + a * r - Math.abs(dz),
    l + a * w + b * d - Math.abs(dx * forward.x + dz * forward.z),
    r + b * w + a * d - Math.abs(dx * forward.z - dz * forward.x),
  );
  return Math.max(depth, overlap(z - BRIDGE.north - d), overlap(z - BRIDGE.south + d));
}

/** Where a canoe run straight up an island's landing beach comes to rest. */
export function landingBerth(islandId: IslandId, hullTier: number): { x: number; z: number; heading: number } {
  const landing = islandLanding(islandId);
  const forward = bearingVector(landing.bearing);
  const distance = Math.hypot(landing.shore.x - landing.approach.x, landing.shore.z - landing.approach.z);
  let berthX = landing.approach.x;
  let berthZ = landing.approach.z;
  for (let travelled = 0; travelled <= distance; travelled += 0.2) {
    const x = landing.approach.x + forward.x * travelled;
    const z = landing.approach.z + forward.z * travelled;
    if (hullGrounding(x, z, landing.bearing, hullTier) > 0) break;
    berthX = x;
    berthZ = z;
  }
  return { x: berthX, z: berthZ, heading: landing.bearing };
}

/**
 * Nearest spot a person can stand, searching rings around a point. Used to
 * step out of the canoe and to wake ashore. Returns null when nothing is in
 * reach. Never in the thick bush (`walkable`): where the bush comes down to the
 * water (a divide between two lakes or two places) there is nowhere to land.
 * `bush` false leaves the bush out of it, to ask whether there is ground in reach at all.
 */
export function findStandingSpot(x: number, z: number, reach: number, bush = true): { x: number; z: number } | null {
  const maximumDepth = -TUNING.foot.disembarkDepth;
  const allowed = (pointX: number, pointZ: number): boolean =>
    !riverBlocked(pointX, pointZ, TUNING.foot.bodyRadius) &&
    !fallsBlock(pointX, pointZ, TUNING.foot.bodyRadius) && !damBlocks(pointX, pointZ, TUNING.foot.bodyRadius) && (!bush || walkable(pointX, pointZ));
  if (terrainHeight(x, z) >= maximumDepth && allowed(x, z)) return { x, z };
  for (let radius = 0.5; radius <= reach + 1e-9; radius += 0.5) {
    let best: { x: number; z: number } | null = null;
    let bestHeight = maximumDepth;
    for (let step = 0; step < 16; step += 1) {
      const angle = (step / 16) * 2 * Math.PI;
      const candidateX = x + Math.sin(angle) * radius;
      const candidateZ = z - Math.cos(angle) * radius;
      const height = terrainHeight(candidateX, candidateZ);
      if (height >= bestHeight && allowed(candidateX, candidateZ)) {
        bestHeight = height;
        best = { x: candidateX, z: candidateZ };
      }
    }
    if (best) return best;
  }
  return null;
}
