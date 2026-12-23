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
 * - `walkable(x, z)` and `bushEdge(x, z)`: where a walker may go, and how deep in the thick bush a point lies.
 * - `bushDepth(x, z)`: the walk out of the bush, for someone put in it.
 *
 * The old names (`islandAt`, `nearestIsland`, `islandLanding` in `sim/world.ts`) are thin wrappers over this file.
 */
import { fallsBed } from '../data/falls.ts';
import { sandHeight } from '../data/river.ts';
import { gateSurface } from '../data/gate.ts';
import { ROAD, onRoad } from '../data/road.ts';
import { BUSH_PLUGS, COUNTRY, RISES, SEATS } from '../data/country.ts';
import { LAKE_BOX } from '../data/lakes.ts';
import { NODES } from '../data/nodes.ts';
import { placeShoreDistance, walkingLine } from '../data/places.ts';
import { TUNING } from '../data/tuning.ts';
import type { IslandDefinition, IslandId, LandmarkKind, RegionId } from '../data/types.ts';
import { ISLANDS, ISLANDS_BY_ID, QUARRY_BENCHES, REGIONS, REGIONS_BY_ID, spotPosition } from '../data/world.ts';
import { groundFromShore, shoreDistance, trailDistance, waterDistances } from './lakes.ts';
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
const BUSH: (Float32Array | undefined)[] = new Array(BLOCKS_X * BLOCKS_Z);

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

// --- Pads: level ground under what stands on a place -----------------------------

/**
 * A landmark is drawn and held solid as if the ground under it were level, and a camp is a place to stand. The lake
 * ground slopes everywhere, so each landmark and each camp gets a pad: a disc of level ground under it, worked into
 * the lattice as it is baked and blended out into the land round it.
 *
 * - A pad's flat disc is the landmark's own reach (`PAD_REACH`, from its outline in `data/footprints.ts`, no more than
 *   `PAD_REACH_MOST`) plus `PAD_MARGIN`: the ground is read by blend between nodes `CELL` apart, so a point is level
 *   only when the four nodes round it are.
 * - Pads that overlap, or stand closer than a walkable slope between their levels needs (`PAD_SLOPE_BETWEEN`), share
 *   one level, the ground under the biggest of them: a terrace. A camp's fire, bench and bed are one terrace.
 * - Past its flat discs a terrace blends back to the land over `blend` metres: at least `PAD_BLEND_LEAST`, and
 *   `PAD_BLEND_PER_METRE` for each metre its rim stands off the land, so the bank it leaves can be walked.
 * - Nothing changes within `RISE_SHORE_CLEAR` of a shore, and past it a pad moves the ground by no more than
 *   `PAD_SHORE_SLOPE` a metre: no waterline moves, and no bank comes down to a beach as a cliff.
 *
 * Not padded (`PAD_NONE`): what is fitted to a slope or to the water by its own drawing (the dock down its bank, the
 * quarry's cut and the reed beds), and the
 * leaning pine, rooted in the tarn's bank where it falls to the water (its pad, nearer than 6 m to the shore's
 * untouched band, could not be levelled).
 */
export const PAD_NONE: readonly LandmarkKind[] = ['dock', 'quarry_cut', 'reed_bed', 'leaning_pine'];
/**
 * Metres from a landmark's middle to the farthest corner of its outline in `data/footprints.ts`, to a tenth (held to
 * the footprints by `tests/look/solids.test.ts`). A kind not listed (a bedroll, a camp's own spot) has 2.
 */
export const PAD_REACH: Partial<Record<LandmarkKind, number>> = {
  // Let the dam's shallow pond and the lodge share a level waterline.
  beaver_dam: 10.2,
  beaver_lodge: 4.7, birch_grove: 4.9, blaze: 0.7, boathouse: 7.2, boom_logs: 15.5, burn_snags: 10.4, bush_plane: 5.7,
  cabin_roof: 6.4, campfire: 2.2, crane_arm: 10.3, drying_rack: 3, farmhouse: 6.3, fire_tower: 5.7, forge_hearth: 2.8,
  lean_to: 2.8, leaning_pine: 1.8, orchard_rows: 5.7, radio_tower: 5.4, ranger_hut: 4, red_canoe: 3.4, scrap_stack: 10.7,
  steeple: 12.5, struck_pine: 9.8, stump_bench: 2.7,
  ...(import.meta.env?.MODE === 'beta' ? { blaze: 3.2, burn_snags: 12, orchard_rows: 7.8, struck_pine: 10.1 } : {}),
};
const PAD_REACH_MOST = 8;
const PAD_MARGIN = 6;
const PAD_SLOPE_BETWEEN = 0.3;
const PAD_BLEND_LEAST = 8;
const PAD_BLEND_PER_METRE = 4;
const PAD_SHORE_SLOPE = 0.5;

/**
 * The quarry's cut is not level: its benches are cut from a face. Under `QUARRY_BENCHES` the ground is one plane in
 * the cut's own frame (x along the face, +z into the hill): it falls `QUARRY_FALL` a metre from the cut's -x end to
 * its +x end, so each block of a bench stands a step under the one before it, and rises `QUARRY_RISE` a metre from
 * the front of the benches to `QUARRY_KINK` past their back edge, so each bench stands a wall over the one in front.
 * Behind that the top is level across for `QUARRY_TOP` metres: a top to stand on. The plane hangs from the hill's
 * own ground at the high end of the top bench's back edge and the hill is cut away under it, as a quarry is: built
 * up instead (hung from the hill's highest ground there), its high end stood 4 m proud and made the flank beyond it
 * too steep to walk.
 */
const QUARRY_FALL = 0.1;
const QUARRY_RISE = 0.5;
/** The plane runs one lattice cell past the benches' back edge before it levels, so a block's top is read off the plane itself. */
const QUARRY_KINK = CELL;
const QUARRY_TOP = 10;
const QUARRY_BANK = 16;

interface Cut { x: number; z: number; cosine: number; sine: number; left: number; right: number; front: number; kink: number; back: number; high: number }
export interface Terrace { discs: { x: number; z: number; radius: number }[]; level: number; blend: number; cut?: Cut }

/** The lake data's ground with the rises on it, before any pad: worked out at the point itself, not read from the lattice. */
function rawGround(x: number, z: number): number {
  const shore = shoreDistance(COUNTRY, x, z);
  return groundFromShore(COUNTRY, x, z, shore) + riseAt(x, z, shore);
}

let terraces: Terrace[] | null = null;

/**
 * Every terrace of the country: its flat discs, its level, and the metres its bank takes to meet the land. Worked out
 * once, the first time a block is baked, from the island table alone.
 */
export function countryTerraces(): readonly Readonly<Terrace>[] {
  return terracesOf();
}

function terracesOf(): Terrace[] {
  if (terraces !== null) return terraces;
  terraces = [];
  for (const definition of ISLANDS) {
    const discs: { x: number; z: number; radius: number; ground: number; group: number }[] = [];
    const add = (spot: { along: number; across: number }, reach: number): void => {
      const { x, z } = spotPosition(definition, spot);
      discs.push({ x, z, radius: Math.min(reach, PAD_REACH_MOST) + PAD_MARGIN, ground: rawGround(x, z), group: discs.length });
    };
    for (const landmark of definition.landmarks) {
      if (!PAD_NONE.includes(landmark.kind)) add(landmark.spot, PAD_REACH[landmark.kind] ?? 2);
    }
    if (definition.camp) add(definition.camp.spot, 2);
    // Discs too close for a walkable slope between their grounds join one group, until no two groups are.
    for (let changed = true; changed;) {
      changed = false;
      for (const one of discs) {
        for (const other of discs) {
          if (one.group === other.group) continue;
          const gap = Math.hypot(one.x - other.x, one.z - other.z) - one.radius - other.radius;
          if (gap >= Math.abs(one.ground - other.ground) / PAD_SLOPE_BETWEEN && gap > 0) continue;
          const from = other.group;
          for (const disc of discs) if (disc.group === from) disc.group = one.group;
          changed = true;
        }
      }
    }
    for (const group of new Set(discs.map((disc) => disc.group))) {
      const members = discs.filter((disc) => disc.group === group);
      // The biggest thing keeps its ground and the yard round it is levelled to it (of two as big, the higher): a
      // tower's summit is built up to and never cut down, so a tall place stays tall.
      const level = members.reduce((most, disc) => (disc.radius > most.radius || (disc.radius === most.radius && disc.ground > most.ground) ? disc : most)).ground;
      // How far the terrace's rim stands off the land: the most over sixteen points round each disc that lie on the rim.
      let off = 0;
      for (const disc of members) {
        for (let step = 0; step < 16; step += 1) {
          const x = disc.x + Math.cos((step * Math.PI) / 8) * disc.radius;
          const z = disc.z + Math.sin((step * Math.PI) / 8) * disc.radius;
          if (members.some((other) => other !== disc && Math.hypot(x - other.x, z - other.z) < other.radius)) continue;
          off = Math.max(off, Math.abs(rawGround(x, z) - level));
        }
      }
      terraces.push({
        discs: members.map(({ x, z, radius }) => ({ x, z, radius })),
        level,
        blend: Math.max(PAD_BLEND_LEAST, off * PAD_BLEND_PER_METRE),
      });
    }
  }
  for (const definition of ISLANDS) {
    const placed = definition.landmarks.find((landmark) => landmark.kind === QUARRY_BENCHES.landmark);
    if (!placed) continue;
    const { rows, columns, front, depth, firstColumnX, columnWidth } = QUARRY_BENCHES;
    const origin = spotPosition(definition, placed.spot);
    // The same turn the look and `sim/world.ts` give the cut.
    const turn = -(placed.bearing + definition.rotation);
    const cosine = Math.cos(turn);
    const sine = Math.sin(turn);
    const left = firstColumnX - columnWidth / 2;
    const edge = front + rows * depth;
    const high = rawGround(origin.x + left * cosine + edge * sine, origin.z - left * sine + edge * cosine);
    terraces.push({
      discs: [], level: high, blend: QUARRY_BANK,
      cut: { x: origin.x, z: origin.z, cosine, sine, left, right: left + columns * columnWidth, front, kink: edge + QUARRY_KINK, back: edge + QUARRY_KINK + QUARRY_TOP, high: high + QUARRY_KINK * QUARRY_RISE },
    });
  }
  return terraces;
}

/** The ground at a point with the pads worked in: `ground` is the land's own there, `shore` its metres inland. */
function padded(x: number, z: number, ground: number, shore: number): number {
  if (shore <= RISE_SHORE_CLEAR) return ground;
  let most = 0;
  let weights = 0;
  let levels = 0;
  for (const terrace of terracesOf()) {
    let gap = Infinity;
    for (const disc of terrace.discs) {
      const offsetX = x - disc.x;
      const offsetZ = z - disc.z;
      // A cheap way out first: most terraces are far from most nodes.
      if (Math.abs(offsetX) > disc.radius + terrace.blend || Math.abs(offsetZ) > disc.radius + terrace.blend) continue;
      const from = Math.sqrt(offsetX * offsetX + offsetZ * offsetZ) - disc.radius;
      if (from < gap) gap = from;
    }
    let level = terrace.level;
    const cut = terrace.cut;
    if (cut) {
      const offsetX = x - cut.x;
      const offsetZ = z - cut.z;
      const localX = offsetX * cut.cosine - offsetZ * cut.sine;
      const localZ = offsetX * cut.sine + offsetZ * cut.cosine;
      // The nearest point of the cut's box, and the plane's height there.
      const nearX = localX < cut.left ? cut.left : localX > cut.right ? cut.right : localX;
      const nearZ = localZ < cut.front ? cut.front : localZ > cut.back ? cut.back : localZ;
      gap = Math.sqrt((localX - nearX) * (localX - nearX) + (localZ - nearZ) * (localZ - nearZ));
      level = cut.high - QUARRY_FALL * (nearX - cut.left) - QUARRY_RISE * Math.max(0, cut.kink - nearZ);
    }
    if (gap >= terrace.blend) continue;
    const share = 1 - smoothstep(gap / terrace.blend);
    if (share > most) most = share;
    // A terrace the point stands on outweighs every other, so its flat stays flat where another's bank reaches it.
    const weight = share / (1 - share + 1e-6);
    weights += weight;
    levels += weight * level;
  }
  if (most === 0) return ground;
  // A terrace's bank never reaches a shore as a cliff: the ground moves by no more than `PAD_SHORE_SLOPE` for each
  // metre past the band the shore keeps to itself.
  const reach = (shore - RISE_SHORE_CLEAR) * PAD_SHORE_SLOPE;
  const moved = (levels / weights - ground) * most;
  return ground + (moved > reach ? reach : moved < -reach ? -reach : moved);
}

// --- Camp trails: the walk up a hill, cut into the ground --------------------------

/**
 * A hill place's camp stands on a pad high over its beach, and the dome under it is steeper than a walker climbs
 * (review fix 11: 18 of 24 spokes round the fire tower had a metre nobody could take). Each of the lake data's camp
 * trails (`COUNTRY.trails`, a switchback from the beach up to the camp) is cut into the ground:
 *
 * - along its line the ground follows a profile that rises no steeper than `TRAIL_GRADE` a metre, pinned to the
 *   ground at its two ends (the beach, the camp's pad), and kept as near the ground as that allows: halfway between
 *   the profile cut down into the hill and the one built up from it, so neither cut nor bank is deeper than it must;
 * - the profile is level for `TRAIL_LANDING` metres each side of a turn (where two legs of a switchback meet, the
 *   ground between them blends their two heights, and a level landing keeps that blend level too), and for
 *   `TRAIL_END_LEVEL` metres before its end, so the camp's pad stays level beside it;
 * - the profile is flat across the trail for `TRAIL_FLAT` metres each side of its line (the ground is read between
 *   nodes `CELL` apart, so a point on the line is cut only when the four nodes round it are), and blends back to
 *   the land over `TRAIL_BANK` metres past that;
 * - no closer to a shore than the pads go (`RISE_SHORE_CLEAR`, `PAD_SHORE_SLOPE`): no waterline moves.
 */
const TRAIL_GRADE = 0.4;
const TRAIL_LANDING = 10;
const TRAIL_END_LEVEL = 8;
const TRAIL_FLAT = 6;
const TRAIL_BANK = 14;
/** Metres between the profile's samples along a trail. */
const TRAIL_SAMPLE = 1;

interface CutTrail {
  points: readonly { x: number; z: number }[];
  /** Metres along the trail at each point. */
  along: number[];
  /** The profile, one height every `TRAIL_SAMPLE` metres from the first point. */
  heights: Float64Array;
  westX: number; eastX: number; northZ: number; southZ: number;
}

let cutTrails: CutTrail[] | null = null;

/** The ground a camp trail is cut into: the lake ground with the rises and the pads, worked out at the point itself. */
function uncutGround(x: number, z: number): number {
  const shore = shoreDistance(COUNTRY, x, z);
  return padded(x, z, groundFromShore(COUNTRY, x, z, shore) + riseAt(x, z, shore), shore);
}

function trailsOf(): CutTrail[] {
  if (cutTrails !== null) return cutTrails;
  cutTrails = COUNTRY.trails.map((trail) => {
    const points = trail.path;
    const along = [0];
    for (let index = 1; index < points.length; index += 1) {
      along.push(along[index - 1] + Math.hypot(points[index].x - points[index - 1].x, points[index].z - points[index - 1].z));
    }
    const length = along[along.length - 1];
    const count = Math.ceil(length / TRAIL_SAMPLE) + 1;
    const step = length / (count - 1);
    const ground = new Float64Array(count);
    let leg = 1;
    for (let sample = 0; sample < count; sample += 1) {
      const at = sample * step;
      while (leg < points.length - 1 && along[leg] < at) leg += 1;
      const share = (at - along[leg - 1]) / (along[leg] - along[leg - 1] || 1);
      ground[sample] = uncutGround(points[leg - 1].x + (points[leg].x - points[leg - 1].x) * share, points[leg - 1].z + (points[leg].z - points[leg - 1].z) * share);
    }
    // The rise each sample's step may take: the grade, or nothing on a landing. `budget` is the rise allowed from the
    // first point to each sample.
    const budget = new Float64Array(count);
    for (let sample = 1; sample < count; sample += 1) {
      const at = (sample - 0.5) * step;
      const landing = along.slice(1, -1).some((turn) => Math.abs(at - turn) < TRAIL_LANDING) || at > length - TRAIL_END_LEVEL;
      budget[sample] = budget[sample - 1] + (landing ? 0 : TRAIL_GRADE * step);
    }
    const whole = budget[count - 1];
    // Held between the two cones that budget allows from each end, then cut down wherever the ground is steeper than
    // it (the least of each sample and its neighbours' heights plus the rise allowed between), and the same built up
    // (the most of them less it): each is a profile no steeper than the grade anywhere, level on the landings, that
    // meets the ground at both ends, and so is the mean of the two. (A trail too short for its rise cannot meet both
    // ends: `tests/bush.test.ts` asks that each one does.)
    const first = ground[0];
    const last = ground[count - 1];
    const heights = new Float64Array(count);
    for (let sample = 0; sample < count; sample += 1) {
      const fromStart = budget[sample];
      const fromEnd = whole - budget[sample];
      const highest = Math.min(first + fromStart, last + fromEnd);
      const lowest = Math.max(first - fromStart, last - fromEnd);
      heights[sample] = Math.min(highest, Math.max(lowest, ground[sample]));
    }
    const cut = heights.slice();
    const built = heights.slice();
    for (let sample = 1; sample < count; sample += 1) {
      const allowed = budget[sample] - budget[sample - 1];
      cut[sample] = Math.min(cut[sample], cut[sample - 1] + allowed);
      built[sample] = Math.max(built[sample], built[sample - 1] - allowed);
    }
    for (let sample = count - 2; sample >= 0; sample -= 1) {
      const allowed = budget[sample + 1] - budget[sample];
      cut[sample] = Math.min(cut[sample], cut[sample + 1] + allowed);
      built[sample] = Math.max(built[sample], built[sample + 1] - allowed);
    }
    for (let sample = 0; sample < count; sample += 1) heights[sample] = (cut[sample] + built[sample]) / 2;
    const reach = TRAIL_FLAT + TRAIL_BANK;
    return {
      points, along, heights,
      westX: Math.min(...points.map((point) => point.x)) - reach, eastX: Math.max(...points.map((point) => point.x)) + reach,
      northZ: Math.min(...points.map((point) => point.z)) - reach, southZ: Math.max(...points.map((point) => point.z)) + reach,
    };
  });
  return cutTrails;
}

/** The profile's height `at` metres along a trail, read between its samples. */
function profileAt(trail: CutTrail, at: number): number {
  const length = trail.along[trail.along.length - 1];
  const place = (Math.max(0, Math.min(length, at)) / length) * (trail.heights.length - 1);
  const below = Math.min(trail.heights.length - 2, Math.floor(place));
  return trail.heights[below] + (trail.heights[below + 1] - trail.heights[below]) * (place - below);
}

/** Metres from a point to the nearest camp trail's line (Infinity when none is near). */
function campTrailDistance(x: number, z: number): number {
  let nearest = Infinity;
  for (const trail of trailsOf()) {
    if (x < trail.westX || x > trail.eastX || z < trail.northZ || z > trail.southZ) continue;
    for (let index = 1; index < trail.points.length; index += 1) {
      const a = trail.points[index - 1];
      const b = trail.points[index];
      const spanX = b.x - a.x;
      const spanZ = b.z - a.z;
      let share = ((x - a.x) * spanX + (z - a.z) * spanZ) / (spanX * spanX + spanZ * spanZ);
      if (share < 0) share = 0; else if (share > 1) share = 1;
      const distance = Math.hypot(x - a.x - spanX * share, z - a.z - spanZ * share);
      if (distance < nearest) nearest = distance;
    }
  }
  return nearest;
}

/** The ground at a point with the camp trails cut in: `ground` is the padded ground there, `shore` its metres inland. */
function trailCut(x: number, z: number, ground: number, shore: number): number {
  if (shore <= RISE_SHORE_CLEAR) return ground;
  let most = 0;
  let weights = 0;
  let levels = 0;
  for (const trail of trailsOf()) {
    if (x < trail.westX || x > trail.eastX || z < trail.northZ || z > trail.southZ) continue;
    // Each leg pulls the ground to the profile at the nearest point of its line, the nearer leg the harder: where
    // two legs of a switchback meet, the ground blends between their two heights.
    for (let index = 1; index < trail.points.length; index += 1) {
      const a = trail.points[index - 1];
      const b = trail.points[index];
      const spanX = b.x - a.x;
      const spanZ = b.z - a.z;
      const span = trail.along[index] - trail.along[index - 1];
      let share = ((x - a.x) * spanX + (z - a.z) * spanZ) / (spanX * spanX + spanZ * spanZ);
      if (share < 0) share = 0; else if (share > 1) share = 1;
      const distance = Math.hypot(x - a.x - spanX * share, z - a.z - spanZ * share);
      if (distance >= TRAIL_FLAT + TRAIL_BANK) continue;
      const pull = 1 - smoothstep((distance - TRAIL_FLAT) / TRAIL_BANK);
      if (pull > most) most = pull;
      const weight = pull / (1 - pull + 1e-6);
      weights += weight;
      levels += weight * profileAt(trail, trail.along[index - 1] + span * share);
    }
  }
  if (most === 0) return ground;
  const reach = (shore - RISE_SHORE_CLEAR) * PAD_SHORE_SLOPE;
  const moved = (levels / weights - ground) * most;
  return ground + (moved > reach ? reach : moved < -reach ? -reach : moved);
}

const distances: number[] = COUNTRY.waters.map(() => 0);
/** Every water node's distance to each lake, for the block being baked: the bush reads between them. */
const nodeDistances = new Float64Array(WATER_NODES * WATER_NODES * COUNTRY.waters.length);

function bakeBlock(blockX: number, blockZ: number): void {
  const heights = new Float32Array(BLOCK_NODES * BLOCK_NODES);
  const shores = new Float32Array(BLOCK_NODES * BLOCK_NODES);
  const bush = new Float32Array(BLOCK_NODES * BLOCK_NODES);
  const roughness = new Float32Array(WATER_NODES * WATER_NODES);
  const currentsX = new Float32Array(WATER_NODES * WATER_NODES);
  const currentsZ = new Float32Array(WATER_NODES * WATER_NODES);
  const regions = new Uint8Array(WATER_NODES * WATER_NODES);
  const blend = TUNING.world.regionBlendMetres;
  for (let row = 0; row < WATER_NODES; row += 1) {
    const z = NORTH_Z + (blockZ * BLOCK_CELLS + (row << WATER_SHIFT)) * CELL;
    for (let column = 0; column < WATER_NODES; column += 1) {
      const x = WEST_X + (blockX * BLOCK_CELLS + (column << WATER_SHIFT)) * CELL;
      const index = row * WATER_NODES + column;
      // The lake a point belongs to, afloat or ashore: the nearest drawn water.
      waterDistances(COUNTRY, x, z, distances);
      for (let water = 0; water < distances.length; water += 1) nodeDistances[index * distances.length + water] = distances[water];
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
      // bearing one channel width beyond them), at the lake's own speed. A side lake has none: it is a dead end, off
      // its carry, and water with nowhere to go does not run (BUILD.md section 10's question, the side lakes' builder's
      // call: Fishhook keeps the fast water's roughness, its waves standing up the tail, and drops the 0.6 m/s).
      const still = COUNTRY.waters[own].kind === 'side' ? 0 : 1;
      let currentX = region.current.x * share * still;
      let currentZ = region.current.z * share * still;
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
  const waters = distances.length;
  for (let row = 0; row < BLOCK_NODES; row += 1) {
    const z = NORTH_Z + (blockZ * BLOCK_CELLS + row) * CELL;
    const waterRow = Math.min(row >> WATER_SHIFT, WATER_NODES - 2);
    const shareZ = row / (1 << WATER_SHIFT) - waterRow;
    for (let column = 0; column < BLOCK_NODES; column += 1) {
      const x = WEST_X + (blockX * BLOCK_CELLS + column) * CELL;
      const index = row * BLOCK_NODES + column;
      const shore = shoreDistance(COUNTRY, x, z);
      shores[index] = shore;
      // The bush asks how near each lake is: read between the water nodes' own numbers, 16 m apart (exact on them).
      if (shore > -BUSH_REACH_OUT) {
        const waterColumn = Math.min(column >> WATER_SHIFT, WATER_NODES - 2);
        const shareX = column / (1 << WATER_SHIFT) - waterColumn;
        const northWest = (waterRow * WATER_NODES + waterColumn) * waters;
        const southWest = northWest + WATER_NODES * waters;
        for (let water = 0; water < waters; water += 1) {
          const north = nodeDistances[northWest + water] + (nodeDistances[northWest + waters + water] - nodeDistances[northWest + water]) * shareX;
          const south = nodeDistances[southWest + water] + (nodeDistances[southWest + waters + water] - nodeDistances[southWest + water]) * shareX;
          bushDistances[water] = north + (south - north) * shareZ;
        }
      }
      bush[index] = bushAt(x, z, shore);
      const ground = trailCut(x, z, padded(x, z, groundFromShore(COUNTRY, x, z, shore) + riseAt(x, z, shore), shore), shore);
      // Keep the dam on the same lattice as the hull, feet and water shader.
      heights[index] = Math.max(ground, gateSurface(x, z), fallsBed(x, z), sandHeight(x, z));
    }
  }
  const slot = blockZ * BLOCKS_X + blockX;
  HEIGHTS[slot] = heights;
  SHORES[slot] = shores;
  BUSH[slot] = bush;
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

// --- The thick bush -------------------------------------------------------------

/**
 * Luc's ruling: the bush is thick, you walk shores, camps and trails. Dry ground is walkable within a band of a shore,
 * on a place's own ground plan, or within `TRAIL_HALF_WIDTH` of a trail. Everything else is bush: a wall to a walker
 * (`sim/foot.ts`), forest to the look.
 *
 * A shoreline is one unbroken strip round the whole chain of lakes (down each bank of each narrows), so a band of any
 * width joins every lake and every place on foot (measured: 12 m still reaches 5 places and all 5 main lakes from the
 * first camp). So the band has breaks, where the bush comes down to the water and `BUSH_REACH_OUT` metres out over it
 * (past where a walker can wade):
 *
 * - at a lake divide: where the nearest lake changes (the middle of a narrows, the neck of land between two lakes);
 * - at a place divide: where the nearest place changes (between two camps on one shore).
 *
 * The band is `BUSH_BAND` wide where the nearest lake and the nearest place are nearer than the next by
 * `2 * DIVIDE_HALF` metres or more, and thins evenly to nothing, then to bush over the shallows, at the divide.
 * `DIVIDE_HALF` is more than `BUSH_BAND + BUSH_REACH_OUT`, so the band thins gently toward a divide.
 * A trail crosses a divide (that is what a portage is); a place's own plan is walkable whatever is near it.
 */
export const BUSH_BAND = 40;
export const TRAIL_HALF_WIDTH = 5;
export const BUSH_REACH_OUT = 12;
export const DIVIDE_HALF = 60;

/** Within this many metres of a place's rim, only its own lake's shore can be walked. */
const PLACE_OWN_SHORE = 60;

const bushDistances: number[] = COUNTRY.waters.map(() => 0);

let placeWaterIndexes: number[] | null = null;
/** For each place, in the order of `ISLANDS`: the index in `COUNTRY.waters` of the lake its landing is on. */
function placeWaters(): number[] {
  if (placeWaterIndexes !== null) return placeWaterIndexes;
  const scratch: number[] = COUNTRY.waters.map(() => 0);
  placeWaterIndexes = ISLANDS.map((definition) => {
    waterDistances(COUNTRY, definition.approach.x, definition.approach.z, scratch);
    let own = 0;
    for (let water = 1; water < scratch.length; water += 1) if (scratch[water] < scratch[own]) own = water;
    return own;
  });
  return placeWaterIndexes;
}

/**
 * Each place's ground-plan ellipse with its turn worked out once: `bushAt` asks every place at every lattice node.
 * The seventh number is how far past its rim a place alone on an islet has dry ground (`Seat.alone`), or -1.
 */
let placeRimCache: Float64Array | null = null;
const RIM_STRIDE = 7;
function placeRims(): Float64Array {
  if (placeRimCache !== null) return placeRimCache;
  const rims = new Float64Array(ISLANDS.length * RIM_STRIDE);
  ISLANDS.forEach((definition, index) => {
    rims.set([definition.center.x, definition.center.z, Math.cos(definition.rotation), Math.sin(definition.rotation), definition.radiusX, definition.radiusZ, SEATS[definition.id].alone ?? -1], index * RIM_STRIDE);
  });
  placeRimCache = rims;
  return rims;
}

/** `placeShoreGap` for the place at `index` in `ISLANDS`, with the turn read from `rims` (equal to it to the last digit or so). */
function rimGap(rims: Float64Array, index: number, x: number, z: number): number {
  const at = index * RIM_STRIDE;
  const offsetX = x - rims[at];
  const offsetZ = z - rims[at + 1];
  const along = (offsetX * rims[at + 2] + offsetZ * rims[at + 3]) / rims[at + 4];
  const across = (-offsetX * rims[at + 3] + offsetZ * rims[at + 2]) / rims[at + 5];
  // `Math.sqrt` of the squares, not `Math.hypot` (which costs several times as much): the bush is its own number.
  const share = Math.sqrt(along * along + across * across);
  // Inside the rim (rare: a place's own ground) the full sum, over the place's ground plan.
  if (share <= 1) return placeShoreGap(ISLANDS[index].id, x, z);
  return -(Math.sqrt(offsetX * offsetX + offsetZ * offsetZ) * (1 - 1 / share));
}

/**
 * Metres into the bush at a point, worked out at the point itself (the lattice bakes this): the least of its metres
 * past the shore band (as wide as the divides leave it there), past the rim of the nearest place's ground plan, and
 * past a trail's edge. Below 0 on walkable ground, and on open water (the water is no bush).
 */
function bushAt(x: number, z: number, shore: number): number {
  // Open water, past any divide's reach.
  if (shore <= -BUSH_REACH_OUT) return shore - BUSH_BAND;
  // Half the metres by which the nearest lake is nearer than the next one: 0 on a lake divide. The bake has put each
  // lake's distance in `bushDistances`.
  let first = Infinity;
  let second = Infinity;
  for (const distance of bushDistances) {
    if (distance < first) { second = first; first = distance; } else if (distance < second) second = distance;
  }
  let margin = (second - first) / 2;
  // The same between the nearest place and the next, by the metres to each one's rim; and the nearest rim itself.
  // A place alone on its islet makes no divide off it: water lies between it and every other place.
  let best = -Infinity;
  let next = -Infinity;
  let nearest = 0;
  let closest = -Infinity;
  const rims = placeRims();
  for (let index = 0; index < ISLANDS.length; index += 1) {
    const gap = rimGap(rims, index, x, z);
    if (gap > closest) closest = gap;
    const alone = rims[index * RIM_STRIDE + 6];
    if (alone >= 0 && gap < -alone) continue;
    if (gap > best) { next = best; best = gap; nearest = index; } else if (gap > next) next = gap;
  }
  if ((best - next) / 2 < margin) margin = (best - next) / 2;
  // A place belongs to one lake, the one its landing is on. Round a place that stands on the neck between two lakes
  // (Steeple Rock, Fire Tower Ridge) the other lake's shore is bush to the water: its own ground is no way across.
  // Past `PLACE_OWN_SHORE` metres from its rim that lets go, a metre for each two.
  const own = bushDistances[placeWaters()[nearest]];
  if (own > first) {
    const other = (first - own) / 2 + Math.max(0, -best - PLACE_OWN_SHORE) / 2;
    if (other < margin) margin = other < 0 ? 0 : other;
  }
  const share = margin >= DIVIDE_HALF ? 1 : margin / DIVIDE_HALF;
  let into = shore - (-BUSH_REACH_OUT + (BUSH_BAND + BUSH_REACH_OUT) * share);
  if (-closest < into) into = -closest;
  const trail = Math.min(trailDistance(COUNTRY, x, z), campTrailDistance(x, z)) - TRAIL_HALF_WIDTH;
  if (trail < into) into = trail;
  // A hollow of the band that stands off its shore is filled with bush (`BUSH_PLUGS`).
  for (const plug of BUSH_PLUGS) {
    const filled = plug.radius - Math.sqrt((x - plug.x) * (x - plug.x) + (z - plug.z) * (z - plug.z));
    if (filled > into) into = filled;
  }
  // The straight way up from each place's landing water to its middle is a trail too: a place set back from the
  // water (the quarry's plan begins 58 m inland) is joined to its own beach.
  if (into > 0) {
    for (const definition of ISLANDS) {
      const spanX = definition.center.x - definition.approach.x;
      const spanZ = definition.center.z - definition.approach.z;
      const length = spanX * spanX + spanZ * spanZ;
      let along = length === 0 ? 0 : ((x - definition.approach.x) * spanX + (z - definition.approach.z) * spanZ) / length;
      if (along < 0) along = 0; else if (along > 1) along = 1;
      const offX = x - (definition.approach.x + spanX * along);
      const offZ = z - (definition.approach.z + spanZ * along);
      const way = Math.sqrt(offX * offX + offZ * offZ) - TRAIL_HALF_WIDTH;
      if (way < into) into = way;
    }
  }
  return into;
}

/**
 * Metres into the thick bush at a point: above 0 in the bush, 0 on its edge, below 0 on ground a walker may stand on
 * (and on the water). Read from the lattice by blend, so it is cheap enough to ask at every lattice node. It is the
 * shore's own measure (`shoreGap` less the band), wobble and all: right at the edge, close inland, with hollows far
 * inland. For the walk out of the bush ask `bushDepth`.
 */
export function bushEdge(x: number, z: number): number {
  if (z >= ROAD.barrier - 1 && onRoad(x, z, .64)) return -1;
  return blended(BUSH, x, z);
}

/** A walker wades no deeper than this (`TUNING.foot.wadeDepth`): ground lower than its negative is no way out of the bush. */
const WAY_OUT_DEEPEST = -TUNING.foot.wadeDepth;
/** A way out lies this many metres inside walkable ground: the ground round it is walkable too, read by blend, so a walker can arrive. */
const WAY_OUT_INSIDE = 2;
function nodeOf(layer: (Float32Array | undefined)[], nodeX: number, nodeZ: number): number {
  const slot = (nodeZ >> BLOCK_SHIFT) * BLOCKS_X + (nodeX >> BLOCK_SHIFT);
  let block = layer[slot];
  if (block === undefined) {
    bakeBlock(nodeX >> BLOCK_SHIFT, nodeZ >> BLOCK_SHIFT);
    block = layer[slot] as Float32Array;
  }
  return block[(nodeZ & BLOCK_MASK) * BLOCK_NODES + (nodeX & BLOCK_MASK)];
}

/** The lattice nodes the country's box covers: the walk out of the bush is worked out over these. */
const DEPTH_WEST = Math.floor((COUNTRY_BOX.westX - WEST_X) / CELL);
const DEPTH_NORTH = Math.floor((COUNTRY_BOX.northZ - NORTH_Z) / CELL);
const DEPTH_COLUMNS = Math.ceil((COUNTRY_BOX.eastX - WEST_X) / CELL) - DEPTH_WEST + 1;
const DEPTH_ROWS = Math.ceil((COUNTRY_BOX.southZ - NORTH_Z) / CELL) - DEPTH_NORTH + 1;
/** Ground nobody can walk out of (there is none inside the box) reads as this far in, metres. */
const DEPTH_NO_WAY = 10_000;
let bushDepths: Float32Array | null = null;

/**
 * The walk out of the bush from every lattice node of the box, metres: 0 on ground a walker can stand on outside
 * the bush, and from there outward over ground no deeper than a wade, node to node, eight ways. Worked out once, the
 * first time someone stands in the bush (it bakes the whole box: about a second), the same on every machine.
 */
function bushDepthField(): Float32Array {
  if (bushDepths !== null) return bushDepths;
  const depths = new Float32Array(DEPTH_COLUMNS * DEPTH_ROWS).fill(Infinity);
  const ground = new Uint8Array(DEPTH_COLUMNS * DEPTH_ROWS);
  for (let row = 0; row < DEPTH_ROWS; row += 1) {
    for (let column = 0; column < DEPTH_COLUMNS; column += 1) {
      const index = row * DEPTH_COLUMNS + column;
      if (nodeOf(HEIGHTS, DEPTH_WEST + column, DEPTH_NORTH + row) < WAY_OUT_DEEPEST) continue;
      ground[index] = 1;
      if (nodeOf(BUSH, DEPTH_WEST + column, DEPTH_NORTH + row) <= -WAY_OUT_INSIDE) depths[index] = 0;
    }
  }
  const straight = CELL;
  const slant = CELL * Math.SQRT2;
  // Sweeps down and back up the box until nothing changes: each carries the walk a node further round every bay.
  for (let changed = true; changed;) {
    changed = false;
    for (let turn = 0; turn < 2; turn += 1) {
      const back = turn === 1;
      for (let step = 0; step < depths.length; step += 1) {
        const index = back ? depths.length - 1 - step : step;
        if (ground[index] === 0) continue;
        const column = index % DEPTH_COLUMNS;
        const side = back ? 1 : -1;
        const row = index + side * DEPTH_COLUMNS;
        let least = depths[index];
        const beside = column + side;
        if (beside >= 0 && beside < DEPTH_COLUMNS && depths[index + side] + straight < least) least = depths[index + side] + straight;
        if (row >= 0 && row < depths.length) {
          if (depths[row] + straight < least) least = depths[row] + straight;
          if (column > 0 && depths[row - 1] + slant < least) least = depths[row - 1] + slant;
          if (column < DEPTH_COLUMNS - 1 && depths[row + 1] + slant < least) least = depths[row + 1] + slant;
        }
        // The layer holds single-precision numbers: only a change that survives the rounding is a change.
        least = Math.fround(least);
        if (least < depths[index]) {
          depths[index] = least;
          changed = true;
        }
      }
    }
  }
  // Water too deep to stand in reads a step deeper than the ground beside it, so the blend at a wade line leans ashore.
  const settled = depths.slice();
  for (let index = 0; index < depths.length; index += 1) {
    if (ground[index] === 1) {
      if (depths[index] === Infinity) settled[index] = DEPTH_NO_WAY;
      continue;
    }
    const column = index % DEPTH_COLUMNS;
    let least = DEPTH_NO_WAY;
    for (const off of [-DEPTH_COLUMNS, DEPTH_COLUMNS, -1, 1]) {
      const beside = index + off;
      if (beside < 0 || beside >= depths.length || (off === -1 && column === 0) || (off === 1 && column === DEPTH_COLUMNS - 1)) continue;
      if (ground[beside] === 1 && depths[beside] + slant < least) least = depths[beside] + slant;
    }
    settled[index] = least;
  }
  bushDepths = settled;
  return settled;
}

/**
 * The walk from a point in the bush to the nearest ground outside it that a walker can stand on, metres, round the
 * bays and never through water deeper than a wade: 0 on that ground. `bushEdge` is the shore's own measure, wobble
 * and all, and has hollows far inland, so walking down it is no sure way out; walking down this is (`bushStops` in
 * `sim/foot.ts`). Asked only for someone standing in the bush, which no walker reaches on foot.
 */
export function bushDepth(x: number, z: number): number {
  const depths = bushDepthField();
  let gridX = (x - WEST_X) / CELL - DEPTH_WEST;
  let gridZ = (z - NORTH_Z) / CELL - DEPTH_NORTH;
  // Past the box the walk is the walk back to its edge and on from there: someone out there is not shut out.
  let outside = 0;
  if (gridX < 0) { outside -= gridX; gridX = 0; } else if (gridX > DEPTH_COLUMNS - 1 - 1e-6) { outside += gridX - (DEPTH_COLUMNS - 1); gridX = DEPTH_COLUMNS - 1 - 1e-6; }
  if (gridZ < 0) { outside -= gridZ; gridZ = 0; } else if (gridZ > DEPTH_ROWS - 1 - 1e-6) { outside += gridZ - (DEPTH_ROWS - 1); gridZ = DEPTH_ROWS - 1 - 1e-6; }
  const cellX = Math.floor(gridX);
  const cellZ = Math.floor(gridZ);
  const index = cellZ * DEPTH_COLUMNS + cellX;
  const shareX = gridX - cellX;
  const north = depths[index] + (depths[index + 1] - depths[index]) * shareX;
  const south = depths[index + DEPTH_COLUMNS] + (depths[index + DEPTH_COLUMNS + 1] - depths[index + DEPTH_COLUMNS]) * shareX;
  return north + (south - north) * (gridZ - cellZ) + outside * CELL;
}

/** True where a walker may stand as far as the bush goes: a shore's band, a place's ground, a trail. The water is not bush either. */
export function walkable(x: number, z: number): boolean {
  return bushEdge(x, z) <= 0;
}

/** Water roughness at a point without weather: its lake's, ramping in along a narrows from a calmer lake. */
export function countryRoughness(x: number, z: number): number {
  return blendedWater(ROUGHNESS, x, z);
}

// Quickwater runs around Drying Rocks. The Long Narrows and the sheltered
// water behind Otter Rock and at Tower Landing stay open in both directions.
const run = REGIONS_BY_ID.narrows.current.z;
const CHUTE = { x: 0, z: -run };
const QUICKWATER = { x: -run, z: 0 };
const WIDE_SIDE = { x: 0, z: run };

// Bank-to-bank extents in world metres. The Wide Side bends around Otter Rock,
// sheltering the landing behind it and the beach at The Diggings.
const REACHES = [
  { west: 390, east: 520, north: -560, south: -145, flow: CHUTE },
  { west: 190, east: 520, north: -710, south: -505, flow: QUICKWATER },
  { west: 55, east: 225, north: -505, south: -220, flow: WIDE_SIDE },
  { west: -90, east: 140, north: -265, south: -145, flow: WIDE_SIDE },
];

/** A canoe can ferry across these reaches but cannot make headway upstream.
 * The route finder leaves room for the turn where it skirts a reach. */
export function oneWayCurrent(x: number, z: number, room = 0): Readonly<{ x: number; z: number }> | null {
  if (z > -145 + room || z < -710 - room) return null;
  for (const reach of REACHES) {
    if (x >= reach.west - room && x <= reach.east + room && z >= reach.north - room && z <= reach.south + room) return reach.flow;
  }
  return null;
}

/** Metres per second. Outside the circuit, use the lake and its connecting channels. */
export function countryCurrent(x: number, z: number): { x: number; z: number } {
  const flow = oneWayCurrent(x, z);
  if (flow) return { ...flow };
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

// A few fishing banks, wrecks and outside bends reach past both the hill
// and its straight approach. Keep their shoulders part of the same place
// so a prompt can't vanish as the walker steps around the object.
const SHOULDER = TUNING.foot.nodeRange + 3;
function outerShoulders() {
  const edge: { id: IslandId; x: number; z: number }[] = [];
  function add(id: IslandId, { x, z }: { x: number; z: number }) {
    if (placeShoreGap(id, x, z) < SHOULDER - PLACE_SKIRT_METRES) edge.push({ id, x, z });
  }
  for (const node of NODES) if (node.reach === 'foot') add(node.islandId, node.position);
  for (const island of ISLANDS) {
    for (const bend of walkingLine(island, placeLanding(island.id).shore).points) add(island.id, bend);
  }
  return edge;
}
let shoulders: ReturnType<typeof outerShoulders> | undefined;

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
  if (best === null) {
    shoulders ??= outerShoulders();
    for (const p of shoulders) {
      if ((x - p.x) ** 2 + (z - p.z) ** 2 <= SHOULDER ** 2) return p.id;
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
