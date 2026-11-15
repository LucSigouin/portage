/**
 * The country: everything the rules know about the ground, the shores and the places, behind one door.
 *
 * The country is a mainland with a chain of lakes cut into it (`COUNTRY` in `data/country.ts`, read with the pure
 * functions of `sim/lakes.ts`). Walking the lake outlines is far too slow for a ground that is read every step and
 * every frame, so the answers are worked out once into a lattice and read from it by blend:
 *
 * - one node every `CELL` metres, baked block by block the first time a block is touched;
 * - a node holds the ground's height, the metres to the nearest shore, the water's roughness and the current's share;
 * - a node's numbers depend on its own x and z alone, so the lattice is the same on every machine, whatever was read first.
 *
 * What it gives:
 *
 * - `countryHeight(x, z)`: the ground. `terrainHeight` in `sim/world.ts` is this.
 * - `shoreGap(x, z)`: metres to the nearest shore, above 0 ashore, below 0 afloat.
 * - `countryRegion`, `countryRoughness`, `countryCurrent`: the lake a point belongs to, and its water.
 * - `countryWayOut(x, z)`: the bearing toward the nearest way out of a point's lake by water.
 * - `placeShoreGap(placeId, x, z)`: metres to the rim of one place's own ground plan.
 * - `placeAt(x, z)`: the place whose ground a point is on or right beside, or null.
 * - `placeNear(x, z)`: the place closest to a point.
 * - `placeLanding(placeId)`: where a canoe comes in.
 * - `placeGround(placeId)`: the box a place's content lies in.
 * - `landingPath(definition, share)`: the way up from the landing toward the middle of a place.
 * - `COUNTRY_BOX`: the edges of the whole country.
 *
 * The old names (`islandAt`, `nearestIsland`, `islandLanding` in `sim/world.ts`) are thin wrappers over this file.
 */
import { COUNTRY, RISES } from '../data/country.ts';
import { LAKE_BOX } from '../data/lakes.ts';
import { placeShoreDistance } from '../data/places.ts';
import { TUNING } from '../data/tuning.ts';
import type { IslandDefinition, IslandId, RegionId } from '../data/types.ts';
import { ISLANDS, ISLANDS_BY_ID, REGIONS, spotPosition } from '../data/world.ts';
import { groundFromShore, shoreDistance, waterDistances } from './lakes.ts';
import type { Landing } from './world.ts';

/** The edges of the country, world metres: the lake data's box. Everything the rules search (the bot's water grid) lies inside it. */
export const COUNTRY_BOX = LAKE_BOX;

const smoothstep = (value: number): number => {
  const clamped = value <= 0 ? 0 : value >= 1 ? 1 : value;
  return clamped * clamped * (3 - 2 * clamped);
};

// --- The lattice ----------------------------------------------------------------

/** Metres between two nodes. The look's far tiles (12 m) and its shore map (4 m) fall on nodes. */
export const COUNTRY_CELL = 4;
const CELL = COUNTRY_CELL;
/** The water's layers (roughness, the current's share, the region) change slowly: they keep a node every 4 cells, 16 m. */
const WATER_SHIFT = 2;
/** A block is 32 cells a side: 128 m. */
const BLOCK_SHIFT = 5;
const BLOCK_CELLS = 1 << BLOCK_SHIFT;
const BLOCK_MASK = BLOCK_CELLS - 1;
const BLOCK_NODES = BLOCK_CELLS + 1;
const WATER_NODES = (BLOCK_CELLS >> WATER_SHIFT) + 1;
/** The lattice reaches past the box on every side: the look draws hills beyond it. Outside the lattice the edge repeats. */
const BLOCKS_X = 26;
const BLOCKS_Z = 32;
const WEST_X = -(BLOCKS_X * BLOCK_CELLS * CELL) / 2;
const NORTH_Z = -(BLOCKS_Z * BLOCK_CELLS * CELL) / 2;
const LAST_X = BLOCKS_X * BLOCK_CELLS - 1e-6;
const LAST_Z = BLOCKS_Z * BLOCK_CELLS - 1e-6;

const HEIGHTS: (Float32Array | undefined)[] = new Array(BLOCKS_X * BLOCKS_Z);
const SHORES: (Float32Array | undefined)[] = new Array(BLOCKS_X * BLOCKS_Z);
const ROUGHNESS: (Float32Array | undefined)[] = new Array(BLOCKS_X * BLOCKS_Z);
const CURRENTS_X: (Float32Array | undefined)[] = new Array(BLOCKS_X * BLOCKS_Z);
const CURRENTS_Z: (Float32Array | undefined)[] = new Array(BLOCKS_X * BLOCKS_Z);
const REGION_INDEXES: (Uint8Array | undefined)[] = new Array(BLOCKS_X * BLOCKS_Z);

/** Each water's region, as an index into `REGIONS`, and the waters a canoe can paddle to from it through a narrows. */
const WATER_REGION: number[] = COUNTRY.waters.map((water) => Math.max(0, REGIONS.findIndex((region) => region.id === water.regionId)));
const WATER_NEIGHBOURS: number[][] = COUNTRY.waters.map((water) => {
  const neighbours: number[] = [];
  for (const link of COUNTRY.links) {
    if (link.kind !== 'narrows') continue;
    const other = link.from === water.id ? link.to : link.to === water.id ? link.from : null;
    if (other === null) continue;
    const index = COUNTRY.waters.findIndex((candidate) => candidate.id === other);
    if (index >= 0) neighbours.push(index);
  }
  return neighbours;
});

/**
 * The channels a lake's current runs along: each piece of each narrows link that touches the lake, as its middle line
 * and the unit bearing of the flow on it. The flow keeps the lake's own sense (a current that runs south runs toward
 * the channel's southern end), so water comes in by one narrows and leaves by the other.
 */
interface Channel { ax: number; az: number; ar: number; bx: number; bz: number; br: number; flowX: number; flowZ: number }
const WATER_CHANNELS: Channel[][] = COUNTRY.waters.map((water, index) => {
  const current = REGIONS[WATER_REGION[index]].current;
  const channels: Channel[] = [];
  if (current.x === 0 && current.z === 0) return channels;
  for (const link of COUNTRY.links) {
    if (link.kind !== 'narrows' || (link.from !== water.id && link.to !== water.id)) continue;
    for (const [ax, az, ar, bx, bz, br] of link.pieces) {
      const length = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az));
      if (length === 0) continue;
      const sense = (bx - ax) * current.x + (bz - az) * current.z >= 0 ? 1 : -1;
      channels.push({ ax, az, ar, bx, bz, br, flowX: (sense * (bx - ax)) / length, flowZ: (sense * (bz - az)) / length });
    }
  }
  return channels;
});

/** The ground stays the lake data's own this close to a shore, metres: a rise never moves a waterline. */
const RISE_SHORE_CLEAR = 6;
/** A rise grows from there to its whole height at its own middle, over at least this many metres, so its flank can be walked. */
const RISE_LEAST_RAMP = 30;
/** Each rise with the metres of shore distance it grows over: whole where the ground is as far inland as its middle is. */
const HILLS = RISES.map((hill) => ({
  ...hill,
  ramp: Math.max(RISE_LEAST_RAMP, shoreDistance(COUNTRY, hill.x, hill.z) - RISE_SHORE_CLEAR),
}));

/** The hills of the tall places over a point `shore` metres inland. */
function riseAt(x: number, z: number, shore: number): number {
  if (shore <= RISE_SHORE_CLEAR) return 0;
  let rise = 0;
  for (const hill of HILLS) {
    const offsetX = x - hill.x;
    const offsetZ = z - hill.z;
    const share = (offsetX * offsetX + offsetZ * offsetZ) / (hill.radius * hill.radius);
    if (share >= 1) continue;
    rise += hill.height * (1 - share) * (1 - share) * smoothstep((shore - RISE_SHORE_CLEAR) / hill.ramp);
  }
  return rise;
}

const distances: number[] = COUNTRY.waters.map(() => 0);

function bakeBlock(blockX: number, blockZ: number): void {
  const heights = new Float32Array(BLOCK_NODES * BLOCK_NODES);
  const shores = new Float32Array(BLOCK_NODES * BLOCK_NODES);
  const roughness = new Float32Array(WATER_NODES * WATER_NODES);
  const currentsX = new Float32Array(WATER_NODES * WATER_NODES);
  const currentsZ = new Float32Array(WATER_NODES * WATER_NODES);
  const regions = new Uint8Array(WATER_NODES * WATER_NODES);
  const blend = TUNING.world.regionBlendMetres;
  for (let row = 0; row < BLOCK_NODES; row += 1) {
    const z = NORTH_Z + (blockZ * BLOCK_CELLS + row) * CELL;
    for (let column = 0; column < BLOCK_NODES; column += 1) {
      const x = WEST_X + (blockX * BLOCK_CELLS + column) * CELL;
      const index = row * BLOCK_NODES + column;
      const shore = shoreDistance(COUNTRY, x, z);
      shores[index] = shore;
      heights[index] = groundFromShore(COUNTRY, x, z, shore) + riseAt(x, z, shore);
    }
  }
  for (let row = 0; row < WATER_NODES; row += 1) {
    const z = NORTH_Z + (blockZ * BLOCK_CELLS + (row << WATER_SHIFT)) * CELL;
    for (let column = 0; column < WATER_NODES; column += 1) {
      const x = WEST_X + (blockX * BLOCK_CELLS + (column << WATER_SHIFT)) * CELL;
      const index = row * WATER_NODES + column;
      // The lake a point belongs to, afloat or ashore: the nearest drawn water.
      waterDistances(COUNTRY, x, z, distances);
      let own = 0;
      for (let water = 1; water < distances.length; water += 1) if (distances[water] < distances[own]) own = water;
      const region = REGIONS[WATER_REGION[own]];
      regions[index] = WATER_REGION[own];
      // Rougher water ramps in along the narrows from a calmer lake: at the middle of the narrows it is the calmer
      // lake's, `blend` metres farther in it is its own. A calmer lake is never rougher than its own number.
      let rough = region.roughness;
      let share = 1;
      for (const neighbour of WATER_NEIGHBOURS[own]) {
        if (WATER_REGION[neighbour] === WATER_REGION[own]) continue;
        const into = smoothstep((distances[neighbour] - distances[own]) / 2 / blend);
        if (into < share) share = into;
        const calmer = REGIONS[WATER_REGION[neighbour]].roughness;
        if (calmer < region.roughness) rough = Math.min(rough, calmer + (region.roughness - calmer) * into);
      }
      roughness[index] = rough;
      // The current: the lake's own, fading out along a narrows toward another region's lake. Inside a narrows
      // channel it runs along the channel (whole on its middle line and to its banks, back to the lake's own
      // bearing one channel width beyond them), at the lake's own speed.
      let currentX = region.current.x * share;
      let currentZ = region.current.z * share;
      if (currentX !== 0 || currentZ !== 0) {
        const speed = Math.sqrt(region.current.x * region.current.x + region.current.z * region.current.z) * share;
        for (const channel of WATER_CHANNELS[own]) {
          const spanX = channel.bx - channel.ax;
          const spanZ = channel.bz - channel.az;
          let along = ((x - channel.ax) * spanX + (z - channel.az) * spanZ) / (spanX * spanX + spanZ * spanZ);
          if (along < 0) along = 0; else if (along > 1) along = 1;
          const offX = x - (channel.ax + spanX * along);
          const offZ = z - (channel.az + spanZ * along);
          const radius = channel.ar + (channel.br - channel.ar) * along;
          const inside = 1 - smoothstep((Math.sqrt(offX * offX + offZ * offZ) - radius) / radius);
          if (inside <= 0) continue;
          currentX += (channel.flowX * speed - currentX) * inside;
          currentZ += (channel.flowZ * speed - currentZ) * inside;
        }
      }
      currentsX[index] = currentX;
      currentsZ[index] = currentZ;
    }
  }
  const slot = blockZ * BLOCKS_X + blockX;
  HEIGHTS[slot] = heights;
  SHORES[slot] = shores;
  ROUGHNESS[slot] = roughness;
  CURRENTS_X[slot] = currentsX;
  CURRENTS_Z[slot] = currentsZ;
  REGION_INDEXES[slot] = regions;
}

/** One of the water's layers read at a point by blend between its four nodes, 16 m apart. */
function blendedWater(layer: (Float32Array | undefined)[], x: number, z: number): number {
  let gridX = (x - WEST_X) / CELL;
  let gridZ = (z - NORTH_Z) / CELL;
  if (gridX < 0) gridX = 0; else if (gridX > LAST_X) gridX = LAST_X;
  if (gridZ < 0) gridZ = 0; else if (gridZ > LAST_Z) gridZ = LAST_Z;
  const blockX = Math.floor(gridX) >> BLOCK_SHIFT;
  const blockZ = Math.floor(gridZ) >> BLOCK_SHIFT;
  const slot = blockZ * BLOCKS_X + blockX;
  let block = layer[slot];
  if (block === undefined) {
    bakeBlock(blockX, blockZ);
    block = layer[slot] as Float32Array;
  }
  const waterX = (gridX - blockX * BLOCK_CELLS) / (1 << WATER_SHIFT);
  const waterZ = (gridZ - blockZ * BLOCK_CELLS) / (1 << WATER_SHIFT);
  const cellX = Math.floor(waterX);
  const cellZ = Math.floor(waterZ);
  const index = cellZ * WATER_NODES + cellX;
  const shareX = waterX - cellX;
  const north = block[index] + (block[index + 1] - block[index]) * shareX;
  const south = block[index + WATER_NODES] + (block[index + WATER_NODES + 1] - block[index + WATER_NODES]) * shareX;
  return north + (south - north) * (waterZ - cellZ);
}

/** One layer of the lattice read at a point by blend between its four nodes. */
function blended(layer: (Float32Array | undefined)[], x: number, z: number): number {
  let gridX = (x - WEST_X) / CELL;
  let gridZ = (z - NORTH_Z) / CELL;
  if (gridX < 0) gridX = 0; else if (gridX > LAST_X) gridX = LAST_X;
  if (gridZ < 0) gridZ = 0; else if (gridZ > LAST_Z) gridZ = LAST_Z;
  const cellX = Math.floor(gridX);
  const cellZ = Math.floor(gridZ);
  const slot = (cellZ >> BLOCK_SHIFT) * BLOCKS_X + (cellX >> BLOCK_SHIFT);
  let block = layer[slot];
  if (block === undefined) {
    bakeBlock(cellX >> BLOCK_SHIFT, cellZ >> BLOCK_SHIFT);
    block = layer[slot] as Float32Array;
  }
  const index = (cellZ & BLOCK_MASK) * BLOCK_NODES + (cellX & BLOCK_MASK);
  const shareX = gridX - cellX;
  const north = block[index] + (block[index + 1] - block[index]) * shareX;
  const south = block[index + BLOCK_NODES] + (block[index + BLOCK_NODES + 1] - block[index + BLOCK_NODES]) * shareX;
  return north + (south - north) * (gridZ - cellZ);
}

/** Ground height at a point, metres above the water. Negative is lake bed. */
export function countryHeight(x: number, z: number): number {
  return blended(HEIGHTS, x, z);
}

/** Metres from a point to the nearest shore: above 0 ashore, below 0 afloat. True to within the lattice's blend. */
export function shoreGap(x: number, z: number): number {
  return blended(SHORES, x, z);
}

/** Water roughness at a point without weather: its lake's, ramping in along a narrows from a calmer lake. */
export function countryRoughness(x: number, z: number): number {
  return blendedWater(ROUGHNESS, x, z);
}

/**
 * The current at a point, metres a second: its lake's own, fading out along a narrows toward another region's lake,
 * and turned to run along a narrows' channel where the point is in one.
 */
export function countryCurrent(x: number, z: number): { x: number; z: number } {
  return { x: blendedWater(CURRENTS_X, x, z), z: blendedWater(CURRENTS_Z, x, z) };
}

/** The region of the lake under a point; ashore, of the nearest water. Read at the nearest of the water's nodes (16 m). */
export function countryRegion(x: number, z: number): RegionId {
  let gridX = (x - WEST_X) / CELL;
  let gridZ = (z - NORTH_Z) / CELL;
  if (gridX < 0) gridX = 0; else if (gridX > LAST_X) gridX = LAST_X;
  if (gridZ < 0) gridZ = 0; else if (gridZ > LAST_Z) gridZ = LAST_Z;
  const blockX = Math.floor(gridX) >> BLOCK_SHIFT;
  const blockZ = Math.floor(gridZ) >> BLOCK_SHIFT;
  const slot = blockZ * BLOCKS_X + blockX;
  let block = REGION_INDEXES[slot];
  if (block === undefined) {
    bakeBlock(blockX, blockZ);
    block = REGION_INDEXES[slot] as Uint8Array;
  }
  const nodeX = Math.round((gridX - blockX * BLOCK_CELLS) / (1 << WATER_SHIFT));
  const nodeZ = Math.round((gridZ - blockZ * BLOCK_CELLS) / (1 << WATER_SHIFT));
  return REGIONS[block[nodeZ * WATER_NODES + nodeX]].id;
}

// --- The way out of a lake ------------------------------------------------------

/** A way out of a lake by water: the middle line of a narrows link, from the lake's own end to the far lake's, as x, z pairs. */
const WAYS_OUT: (number[][] | undefined)[] = new Array(COUNTRY.waters.length);
/** The bearing aims this far down the channel from the nearest point of its middle line, metres: a canoe off to one side is drawn to the middle as it leaves. */
const WAY_OUT_LEAD = 40;

function waysOut(own: number): number[][] {
  const known = WAYS_OUT[own];
  if (known) return known;
  const ways: number[][] = [];
  const water = COUNTRY.waters[own];
  const scratch: number[] = COUNTRY.waters.map(() => 0);
  for (const link of COUNTRY.links) {
    if (link.kind !== 'narrows' || link.pieces.length === 0 || (link.from !== water.id && link.to !== water.id)) continue;
    const other = COUNTRY.waters.find((candidate) => candidate.id === (link.from === water.id ? link.to : link.from));
    if (!other || other.regionId === water.regionId) continue;
    const line: number[] = [link.pieces[0][0], link.pieces[0][1]];
    for (const piece of link.pieces) line.push(piece[3], piece[4]);
    // The line runs from the end nearer this lake to the end further from it.
    waterDistances(COUNTRY, line[0], line[1], scratch);
    const first = scratch[own];
    waterDistances(COUNTRY, line[line.length - 2], line[line.length - 1], scratch);
    if (scratch[own] < first) {
      const turned: number[] = [];
      for (let index = line.length - 2; index >= 0; index -= 2) turned.push(line[index], line[index + 1]);
      ways.push(turned);
    } else ways.push(line);
  }
  WAYS_OUT[own] = ways;
  return ways;
}

/**
 * The bearing (0 is north, as a canoe's heading) from a point toward the nearest way out of its lake by water: down
 * the middle line of the nearest narrows that leads to a lake of another region, aimed 40 m further out than the
 * line's nearest point. A canoe that holds this bearing leaves by the channel it came in by, whichever way that
 * channel lies on the map. Null where the lake has no such narrows (a side lake reached over a portage).
 *
 * Deep inside a lake the bearing is a straight line to the channel's mouth: it does not steer round a headland.
 */
export function countryWayOut(x: number, z: number): number | null {
  waterDistances(COUNTRY, x, z, distances);
  let own = 0;
  for (let water = 1; water < distances.length; water += 1) if (distances[water] < distances[own]) own = water;
  let nearest = Infinity;
  let targetX = 0;
  let targetZ = 0;
  for (const line of waysOut(own)) {
    for (let index = 0; index + 3 < line.length; index += 2) {
      const alongX = line[index + 2] - line[index];
      const alongZ = line[index + 3] - line[index + 1];
      const length = Math.sqrt(alongX * alongX + alongZ * alongZ);
      if (length === 0) continue;
      let along = ((x - line[index]) * alongX + (z - line[index + 1]) * alongZ) / length;
      along = along < 0 ? 0 : along > length ? length : along;
      const offX = line[index] + (alongX / length) * along - x;
      const offZ = line[index + 1] + (alongZ / length) * along - z;
      const distance = Math.sqrt(offX * offX + offZ * offZ);
      if (distance >= nearest) continue;
      nearest = distance;
      // Walk the lead on down the line, over its bends, to the far end at most.
      let lead = along + WAY_OUT_LEAD;
      let segment = index;
      let segmentLength = length;
      while (lead > segmentLength && segment + 5 < line.length) {
        lead -= segmentLength;
        segment += 2;
        segmentLength = Math.sqrt((line[segment + 2] - line[segment]) ** 2 + (line[segment + 3] - line[segment + 1]) ** 2);
      }
      const share = segmentLength === 0 ? 0 : Math.min(1, lead / segmentLength);
      targetX = line[segment] + (line[segment + 2] - line[segment]) * share;
      targetZ = line[segment + 1] + (line[segment + 3] - line[segment + 1]) * share;
    }
  }
  if (nearest === Infinity || (targetX === x && targetZ === z)) return null;
  return Math.atan2(targetX - x, -(targetZ - z));
}

// --- Places ---------------------------------------------------------------------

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

/**
 * Metres from a point to the rim of one place's own ground plan, along the line to the place's middle:
 * above 0 on its ground, below 0 off it. (A place's ground plan is an ellipse on the mainland or on an island
 * of a lake: its rim is not a shore. `shoreGap` knows the shores.)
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

/** A point this close to a place's rim is still at the place, metres: its beach lies between its ground and the water. */
export const PLACE_SKIRT_METRES = 18;

/** The place whose ground a point is on or right beside, or null: out on the water, or ashore between places. */
export function placeAt(x: number, z: number): IslandId | null {
  let best: IslandId | null = null;
  let bestGap = -PLACE_SKIRT_METRES;
  for (const definition of ISLANDS) {
    const ground = GROUNDS[definition.id];
    const far = ground.reach + PLACE_SKIRT_METRES;
    if (Math.abs(x - ground.x) > far || Math.abs(z - ground.z) > far) continue;
    const gap = placeShoreGap(definition.id, x, z);
    if (gap > bestGap) {
      bestGap = gap;
      best = definition.id;
    }
  }
  if (best !== null) return best;
  // Not on any plan: the way up from a landing is its place's too. A place set back from the water (the three tall
  // ones, and a seat whose slot has little room) has its beach farther from its plan than the skirt, and stepping
  // ashore there must still be landing on it: a quest's "land" step reads the place under the feet.
  let bestWay = PLACE_SKIRT_METRES * PLACE_SKIRT_METRES;
  for (const definition of ISLANDS) {
    const shore = placeLanding(definition.id).shore;
    const spanX = definition.center.x - shore.x;
    const spanZ = definition.center.z - shore.z;
    const length = spanX * spanX + spanZ * spanZ;
    let along = length === 0 ? 0 : ((x - shore.x) * spanX + (z - shore.z) * spanZ) / length;
    if (along < 0) along = 0; else if (along > 1) along = 1;
    const offX = x - (shore.x + spanX * along);
    const offZ = z - (shore.z + spanZ * along);
    const way = offX * offX + offZ * offZ;
    if (way < bestWay) {
      bestWay = way;
      best = definition.id;
    }
  }
  return best;
}

/** The place whose ground is closest to a point. */
export function placeNear(x: number, z: number): IslandId {
  let best = ISLANDS[0].id;
  let bestGap = -Infinity;
  for (const definition of ISLANDS) {
    const gap = placeShoreGap(definition.id, x, z);
    if (gap > bestGap) {
      bestGap = gap;
      best = definition.id;
    }
  }
  return best;
}

const LANDINGS: Partial<Record<IslandId, Landing>> = {};

/**
 * Where a canoe comes in at a place: the spot on the shore, the water straight off it, the bearing between.
 * The water is the landing point of the place's seat in the lake data; the shore is where the straight line from
 * there to the place's middle leaves the water.
 */
export function placeLanding(placeId: IslandId): Landing {
  const known = LANDINGS[placeId];
  if (known) return known;
  const definition = ISLANDS_BY_ID[placeId];
  const approach = { x: definition.approach.x, z: definition.approach.z };
  const length = Math.hypot(definition.center.x - approach.x, definition.center.z - approach.z) || 1;
  const stepX = (definition.center.x - approach.x) / length;
  const stepZ = (definition.center.z - approach.z) / length;
  // Walk in from the water to the first dry step, then halve down to the waterline: the ground's own, where its height is 0.
  let wet = 0;
  let dry = length;
  for (let travelled = 0; travelled <= length; travelled += 1) {
    if (countryHeight(approach.x + stepX * travelled, approach.z + stepZ * travelled) > 0) { dry = travelled; break; }
    wet = travelled;
  }
  for (let round = 0; round < 20; round += 1) {
    const middle = (wet + dry) / 2;
    if (countryHeight(approach.x + stepX * middle, approach.z + stepZ * middle) > 0) dry = middle; else wet = middle;
  }
  const landing: Landing = {
    shore: { x: approach.x + stepX * dry, z: approach.z + stepZ * dry },
    approach,
    bearing: Math.atan2(stepX, -stepZ),
  };
  LANDINGS[placeId] = landing;
  return landing;
}

/**
 * A point on the straight way between a place's middle (share 0) and its landing on the shore (share 1).
 * Past 1 it runs on out over the water: 1.5 is the landing's water.
 */
export function landingPath(definition: IslandDefinition, share: number): { x: number; z: number } {
  // A row that is not in the world table (the viewer stages its own) has only its ground plan to go by.
  if (ISLANDS_BY_ID[definition.id] !== definition) {
    return spotPosition(definition, { along: definition.landing.along * share, across: definition.landing.across * share });
  }
  const landing = placeLanding(definition.id);
  // Blended so that each end is the very point: share 0 the middle, 1 the shore, 1.5 the landing's water.
  if (share <= 1) {
    return {
      x: definition.center.x * (1 - share) + landing.shore.x * share,
      z: definition.center.z * (1 - share) + landing.shore.z * share,
    };
  }
  const out = (share - 1) / 0.5;
  return {
    x: landing.shore.x * (1 - out) + landing.approach.x * out,
    z: landing.shore.z * (1 - out) + landing.approach.z * out,
  };
}
