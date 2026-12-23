/**
 * Pure functions over a lake layout (`data/lakes.ts`): where the shore is, which lake a
 * point is in, how high the ground stands, and which water a canoe can reach.
 *
 * No clock, no chance: the shore wobble is a fixed noise seeded by the layout.
 */
import { DRAW_CARRY } from '../data/falls.ts';
import { sandHeight, bypasses } from '../data/river.ts';
import type { LakeLayout, LakePiece, LakePoint } from '../data/lakes.ts';
import { GATE_CARRY } from '../data/gate.ts';
import { LAKE_BOX } from '../data/lakes.ts';

const smoothstep = (value: number): number => {
  const clamped = value <= 0 ? 0 : value >= 1 ? 1 : value;
  return clamped * clamped * (3 - 2 * clamped);
};

// --- Fixed noise ------------------------------------------------------------

function hash(cellX: number, cellZ: number, seed: number): number {
  let mixed = Math.imul(cellX, 374761393) ^ Math.imul(cellZ, 668265263) ^ Math.imul(seed, 1274126177);
  mixed = Math.imul(mixed ^ (mixed >>> 13), 1103515245);
  mixed ^= mixed >>> 16;
  return (mixed >>> 0) / 4294967296;
}

/** Smooth value noise, -1 to 1, with features about `cell` metres across. */
export function lakeNoise(x: number, z: number, cell: number, seed: number): number {
  const gridX = Math.floor(x / cell);
  const gridZ = Math.floor(z / cell);
  const blendX = smoothstep(x / cell - gridX);
  const blendZ = smoothstep(z / cell - gridZ);
  const north = hash(gridX, gridZ, seed) + (hash(gridX + 1, gridZ, seed) - hash(gridX, gridZ, seed)) * blendX;
  const south = hash(gridX, gridZ + 1, seed) + (hash(gridX + 1, gridZ + 1, seed) - hash(gridX, gridZ + 1, seed)) * blendX;
  return (north + (south - north) * blendZ) * 2 - 1;
}

// --- Shores -----------------------------------------------------------------

/** How far the whole drawing is pushed about, metres: bends the pieces so no lake is a sausage. */
const WARP_METRES = 60;
const WARP_CELL = 360;
/** The coarse shore wobble: bays and points, then coves. Sums to 49 m at most. */
const WOBBLE: readonly (readonly [metres: number, cell: number])[] = [[32, 170], [17, 68]];
/** The fine wobble, the ragged edge, at this size and again at half of it: every shore takes all of it, so no arc of a small piece stays clean. */
const RAGGED_METRES = 6;
const RAGGED_CELL = 19;
/** A piece this wide or wider takes the whole coarse wobble. Thin water takes less, so narrows stay open. */
const FULL_WOBBLE_RADIUS = 110;
const LEAST_WOBBLE = 0.25;

function pieceDistance(piece: LakePiece, x: number, z: number): number {
  const [ax, az, ar, bx, bz, br] = piece;
  const alongX = bx - ax;
  const alongZ = bz - az;
  const lengthSquared = alongX * alongX + alongZ * alongZ;
  let along = lengthSquared > 0 ? ((x - ax) * alongX + (z - az) * alongZ) / lengthSquared : 0;
  along = along < 0 ? 0 : along > 1 ? 1 : along;
  const offX = ax + alongX * along - x;
  const offZ = az + alongZ * along - z;
  // A plain square root: `Math.hypot` is several times slower, and this is the innermost line of the ground's bake.
  return Math.sqrt(offX * offX + offZ * offZ) - (ar + (br - ar) * along);
}

function wobbleShare(piece: LakePiece): number {
  const share = Math.min(piece[2], piece[5]) / FULL_WOBBLE_RADIUS;
  return share < LEAST_WOBBLE ? LEAST_WOBBLE : share > 1 ? 1 : share;
}

/** Distance to a union of pieces, wobbled: negative inside. */
function unionDistance(pieces: readonly LakePiece[], x: number, z: number, wobble: number, ragged: number, best: number): number {
  let nearest = best;
  for (const piece of pieces) {
    const distance = pieceDistance(piece, x, z) + wobble * wobbleShare(piece) + ragged;
    if (distance < nearest) nearest = distance;
  }
  return nearest;
}

/**
 * A layout's pieces laid flat, eight numbers a piece: ax, az, ar, the segment's x and z, its length squared, br - ar,
 * and the piece's share of the wobble. The bake of the ground walks these millions of times.
 */
interface FlatLayout {
  /** Every water piece, lake by lake in the order of `layout.waters`, then the narrows' own pieces. */
  water: Float64Array;
  /** Where each water's pieces end in `water`, in pieces. The narrows' pieces follow the last. */
  waterEnds: Int32Array;
  island: Float64Array;
}

const FLAT = new WeakMap<LakeLayout, FlatLayout>();
const STRIDE = 8;

function flatten(pieces: readonly LakePiece[]): number[] {
  const flat: number[] = [];
  for (const piece of pieces) {
    const alongX = piece[3] - piece[0];
    const alongZ = piece[4] - piece[1];
    flat.push(piece[0], piece[1], piece[2], alongX, alongZ, alongX * alongX + alongZ * alongZ, piece[5] - piece[2], wobbleShare(piece));
  }
  return flat;
}

function flatLayout(layout: LakeLayout): FlatLayout {
  let flat = FLAT.get(layout);
  if (!flat) {
    const water: number[] = [];
    const waterEnds = new Int32Array(layout.waters.length);
    layout.waters.forEach((lake, index) => {
      water.push(...flatten(lake.pieces));
      waterEnds[index] = water.length / STRIDE;
    });
    for (const link of layout.links) if (link.kind === 'narrows') water.push(...flatten(link.pieces));
    const island: number[] = [];
    for (const isle of layout.islands) island.push(...flatten(isle.pieces));
    flat = { water: Float64Array.from(water), waterEnds, island: Float64Array.from(island) };
    FLAT.set(layout, flat);
  }
  return flat;
}

/** `pieceDistance` for the piece at `at` of a flat list: the same sums in the same order, so the same number. */
function flatDistance(flat: Float64Array, at: number, x: number, z: number): number {
  const ax = flat[at];
  const az = flat[at + 1];
  const alongX = flat[at + 3];
  const alongZ = flat[at + 4];
  const lengthSquared = flat[at + 5];
  let along = lengthSquared > 0 ? ((x - ax) * alongX + (z - az) * alongZ) / lengthSquared : 0;
  along = along < 0 ? 0 : along > 1 ? 1 : along;
  const offX = ax + alongX * along - x;
  const offZ = az + alongZ * along - z;
  return Math.sqrt(offX * offX + offZ * offZ) - (flat[at + 2] + flat[at + 6] * along);
}

function wobbleAt(seed: number, x: number, z: number): number {
  let wobble = 0;
  // The noise is pushed towards its ends, so most shores sit well in or well out: real bays, real points.
  for (let octave = 0; octave < WOBBLE.length; octave += 1) wobble += WOBBLE[octave][0] * Math.tanh(2.6 * lakeNoise(x, z, WOBBLE[octave][1], seed + 1 + octave)) / Math.tanh(2.6);
  return wobble;
}

/**
 * Metres to the nearest shore: negative in water, positive on land.
 *
 * The pieces are pushed about by a slow warp and their edges by a wobble of four octaves (58 m at most on the widest water),
 * so the number is true to within the wobble, not to the centimetre.
 */
export function shoreDistance(layout: LakeLayout, x: number, z: number): number {
  const warpedX = x + WARP_METRES * lakeNoise(x, z, WARP_CELL, layout.seed + 11);
  const warpedZ = z + WARP_METRES * lakeNoise(x, z, WARP_CELL, layout.seed + 23);
  const wobble = wobbleAt(layout.seed, x, z);
  const ragged = RAGGED_METRES * lakeNoise(x, z, RAGGED_CELL, layout.seed + 5) + RAGGED_METRES * 0.5 * lakeNoise(x, z, RAGGED_CELL * 0.5, layout.seed + 6);
  const flat = flatLayout(layout);
  let water = Infinity;
  for (let at = 0; at < flat.water.length; at += STRIDE) {
    const distance = flatDistance(flat.water, at, warpedX, warpedZ) + wobble * flat.water[at + 7] + ragged;
    if (distance < water) water = distance;
  }
  let island = Infinity;
  for (let at = 0; at < flat.island.length; at += STRIDE) {
    const distance = flatDistance(flat.island, at, warpedX, warpedZ) + -wobble * flat.island[at + 7] + -ragged;
    if (distance < island) island = distance;
  }
  return Math.max(water, -island, layout.id === 'c' ? 8 * sandHeight(x, z) : -Infinity);
}

/** The id of the water this point is in, or null on land. Water in a narrows belongs to the nearer of its two lakes. */
export function lakeAt(layout: LakeLayout, x: number, z: number): string | null {
  if (shoreDistance(layout, x, z) >= 0) return null;
  const warpedX = x + WARP_METRES * lakeNoise(x, z, WARP_CELL, layout.seed + 11);
  const warpedZ = z + WARP_METRES * lakeNoise(x, z, WARP_CELL, layout.seed + 23);
  // By the drawn pieces alone, without the wobble: a lake's own arm stays its own.
  let nearest = Infinity;
  let found: string | null = null;
  for (const lake of layout.waters) {
    const distance = unionDistance(lake.pieces, warpedX, warpedZ, 0, 0, Infinity);
    if (distance < nearest) { nearest = distance; found = lake.id; }
  }
  return found;
}

/**
 * Drawn metres (warped, not wobbled) from a point to each water of the layout, in the order of `layout.waters`:
 * negative inside. The smallest is the lake a point belongs to, afloat or ashore.
 */
export function waterDistances(layout: LakeLayout, x: number, z: number, into: number[]): void {
  const warpedX = x + WARP_METRES * lakeNoise(x, z, WARP_CELL, layout.seed + 11);
  const warpedZ = z + WARP_METRES * lakeNoise(x, z, WARP_CELL, layout.seed + 23);
  const flat = flatLayout(layout);
  let at = 0;
  for (let index = 0; index < flat.waterEnds.length; index += 1) {
    let nearest = Infinity;
    for (const end = flat.waterEnds[index] * STRIDE; at < end; at += STRIDE) {
      const distance = flatDistance(flat.water, at, warpedX, warpedZ);
      if (distance < nearest) nearest = distance;
    }
    into[index] = nearest;
  }
}

// --- Ground -----------------------------------------------------------------

/** The lake bed falls to this depth, metres. */
export const LAKE_DEPTH = 4.5;
/** The highest hills stand about this high, like today's highest island. */
export const LAKE_HILL_HEIGHT = 30;
/** Ground within this far of a portage trail is kept low: the trail runs in a valley. */
const TRAIL_VALLEY = 55;

function segmentDistance(a: LakePoint, b: LakePoint, x: number, z: number): number {
  const alongX = b.x - a.x;
  const alongZ = b.z - a.z;
  const lengthSquared = alongX * alongX + alongZ * alongZ;
  let along = lengthSquared > 0 ? ((x - a.x) * alongX + (z - a.z) * alongZ) / lengthSquared : 0;
  along = along < 0 ? 0 : along > 1 ? 1 : along;
  const offX = a.x + alongX * along - x;
  const offZ = a.z + alongZ * along - z;
  return Math.sqrt(offX * offX + offZ * offZ);
}

export function gateTrailDistance(x: number, z: number): number {
  if (x < -90 || x > 170 || z < 1050 || z > 1200) return Infinity;
  return pathDistance(GATE_CARRY.path, x, z);
}

export function drawTrailDistance(x: number, z: number): number {
  if (x < -480 || x > -250 || z < -80 || z > 85) return Infinity;
  return pathDistance(DRAW_CARRY.path, x, z);
}

function pathDistance(path: readonly LakePoint[], x: number, z: number): number {
  let nearest = Infinity;
  for (let i = 1; i < path.length; i++) nearest = Math.min(nearest, segmentDistance(path[i - 1], path[i], x, z));
  return nearest;
}

/** Metres from a point to the nearest portage trail, Infinity when the layout has none. */
export function trailDistance(layout: LakeLayout, x: number, z: number): number {
  let nearest = layout.id === 'c' ? Math.min(gateTrailDistance(x, z), drawTrailDistance(x, z)) : Infinity;
  if (layout.id === 'c' && ((z > -100 && z < -20 && x > -270 && x < -130) || (z < -740 && z > -835 && x > -90 && x < 35))) {
    for (const { path } of bypasses) {
      for (let i = 1; i < path.length; i++) nearest = Math.min(nearest, segmentDistance(path[i - 1], path[i], x, z));
    }
  }
  for (const link of layout.links) {
    if (link.kind !== 'portage') continue;
    for (let index = 1; index < link.path.length; index += 1) {
      const distance = segmentDistance(link.path[index - 1], link.path[index], x, z);
      if (distance < nearest) nearest = distance;
    }
  }
  return nearest;
}

/** Low wet ground at the shore: true where the picture draws marsh tufts and the ground stays flat. */
export function isMarsh(layout: LakeLayout, x: number, z: number): boolean {
  const shore = shoreDistance(layout, x, z);
  return shore > 0 && shore < 42 && lakeNoise(x, z, 170, layout.seed + 31) > 0.34;
}

/**
 * A first ground height, metres above the water. Lake bed below zero, a beach or marsh at
 * the shore, hills inland to about 30 m, a valley along each portage trail.
 */
export function landHeight(layout: LakeLayout, x: number, z: number): number {
  return groundFromShore(layout, x, z, shoreDistance(layout, x, z));
}

/** How fast the lake bed falls away from the waterline, metres a metre. */
export const LAKE_BED_SLOPE = 0.09;
/**
 * The bed also drops this much over the first metres off the waterline, a lip a hull floats over: the shore distance
 * is a wobbled number, not a true distance, so open water can read "2 m from a shore" far from any land. Without the
 * lip such a shoal would ground a canoe in the middle of a lake.
 */
export const LAKE_LIP_DEPTH = 0.4;
export const LAKE_LIP_METRES = 2;

/**
 * `landHeight` for a point whose shore distance is already known. The ground is continuous across the shore:
 * exactly 0 at the waterline, a beach rising on the land side, the bed falling on the water side.
 */
export function groundFromShore(layout: LakeLayout, x: number, z: number, shore: number): number {
  if (shore <= 0) return -Math.min(LAKE_DEPTH, -shore * LAKE_BED_SLOPE + LAKE_LIP_DEPTH * smoothstep(-shore / LAKE_LIP_METRES));
  const beach = Math.min(1.2, shore * 0.15);
  const swell = 0.42 + 0.58 * (0.5 + 0.5 * lakeNoise(x, z, 230, layout.seed + 41));
  const rough = 1 + 0.12 * lakeNoise(x, z, 60, layout.seed + 43);
  let height = beach + LAKE_HILL_HEIGHT * smoothstep((shore - 8) / 250) * swell * rough;
  const wet = smoothstep((lakeNoise(x, z, 170, layout.seed + 31) - 0.3) / 0.1) * (1 - smoothstep((shore - 30) / 30));
  height = height + (Math.min(height, 0.25) - height) * wet;
  // The two side lakes share a water level. The Button trail climbs the divide
  // for about 280 m, then drops more steeply to Fishhook. Blend the tread
  // into the surrounding hills, leaving both beaches and marshes alone.
  if (x > 650 && x < 885 && z < 326 && z > -83 && shore > 12) {
    const ridge = layout.links.find(link => link.id === 'c-p6');
    if (ridge?.kind === 'portage') {
      let gap = Infinity;
      for (let i = 1; i < ridge.path.length; i++) gap = Math.min(gap, segmentDistance(ridge.path[i - 1], ridge.path[i], x, z));
      if (gap < TRAIL_VALLEY) {
        const climb = z > 65 ? (326 - z) / 261 : (z + 83) / 148;
        const profile = 1.2 + 24 * smoothstep(climb);
        const blend = smoothstep((shore - 12) / 38) * (1 - smoothstep((gap - 6) / (TRAIL_VALLEY - 6)));
        return height + (profile - height) * blend;
      }
    }
  }
  // A trail's valley only ever lowers ground that stands above its floor.
  if (height <= 2.4) return height;
  const trail = trailDistance(layout, x, z);
  if (trail < TRAIL_VALLEY) {
    const floor = Math.min(height, 2.4);
    height = floor + (height - floor) * smoothstep(trail / TRAIL_VALLEY);
  }
  return height;
}

// --- The grid: what a canoe can reach -----------------------------------------

/** The world box cut into square cells, with the shore distance at each cell's middle. */
export interface LakeGrid {
  cell: number;
  columns: number;
  rows: number;
  /** Row 0 is the north edge, column 0 the west edge. */
  shore: Float32Array;
  /** Metres from each water cell to the nearest land cell, 0 on land. A true distance, unlike `shore`. */
  clearance: Float32Array;
}

export function lakeGrid(layout: LakeLayout, cell = 5): LakeGrid {
  const columns = Math.round((LAKE_BOX.eastX - LAKE_BOX.westX) / cell);
  const rows = Math.round((LAKE_BOX.southZ - LAKE_BOX.northZ) / cell);
  const shore = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      shore[row * columns + column] = shoreDistance(layout, LAKE_BOX.westX + (column + 0.5) * cell, LAKE_BOX.northZ + (row + 0.5) * cell);
    }
  }
  // Two sweeps of a chamfer distance: metres to the nearest land cell.
  const clearance = new Float32Array(columns * rows);
  const diagonal = cell * Math.SQRT2;
  const far = 1e9;
  for (let index = 0; index < clearance.length; index += 1) clearance[index] = shore[index] < 0 ? far : 0;
  const relax = (index: number, row: number, column: number, stepRow: number, stepColumn: number, cost: number): void => {
    const otherRow = row + stepRow;
    const otherColumn = column + stepColumn;
    const other = otherRow < 0 || otherRow >= rows || otherColumn < 0 || otherColumn >= columns ? 0 : clearance[otherRow * columns + otherColumn];
    if (other + cost < clearance[index]) clearance[index] = other + cost;
  };
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const index = row * columns + column;
      if (clearance[index] === 0) continue;
      relax(index, row, column, 0, -1, cell); relax(index, row, column, -1, 0, cell);
      relax(index, row, column, -1, -1, diagonal); relax(index, row, column, -1, 1, diagonal);
    }
  }
  for (let row = rows - 1; row >= 0; row -= 1) {
    for (let column = columns - 1; column >= 0; column -= 1) {
      const index = row * columns + column;
      if (clearance[index] === 0) continue;
      relax(index, row, column, 0, 1, cell); relax(index, row, column, 1, 0, cell);
      relax(index, row, column, 1, 1, diagonal); relax(index, row, column, 1, -1, diagonal);
    }
  }
  return { cell, columns, rows, shore, clearance };
}

/** The cell a point falls in, or -1 outside the box. */
export function lakeCell(grid: LakeGrid, x: number, z: number): number {
  const column = Math.floor((x - LAKE_BOX.westX) / grid.cell);
  const row = Math.floor((z - LAKE_BOX.northZ) / grid.cell);
  return column < 0 || column >= grid.columns || row < 0 || row >= grid.rows ? -1 : row * grid.columns + column;
}

/** The middle of a cell. */
export function lakeCellPoint(grid: LakeGrid, index: number): LakePoint {
  return {
    x: LAKE_BOX.westX + ((index % grid.columns) + 0.5) * grid.cell,
    z: LAKE_BOX.northZ + (Math.floor(index / grid.columns) + 0.5) * grid.cell,
  };
}

/** The nearest water cell to a point with at least `room` metres of clearance, looking `within` metres around. -1 when none. */
export function nearestWaterCell(grid: LakeGrid, x: number, z: number, room = 0, within = 60): number {
  const reach = Math.ceil(within / grid.cell);
  const column = Math.floor((x - LAKE_BOX.westX) / grid.cell);
  const row = Math.floor((z - LAKE_BOX.northZ) / grid.cell);
  let best = -1;
  let bestDistance = Infinity;
  for (let stepRow = -reach; stepRow <= reach; stepRow += 1) {
    for (let stepColumn = -reach; stepColumn <= reach; stepColumn += 1) {
      const otherRow = row + stepRow;
      const otherColumn = column + stepColumn;
      if (otherRow < 0 || otherRow >= grid.rows || otherColumn < 0 || otherColumn >= grid.columns) continue;
      const index = otherRow * grid.columns + otherColumn;
      if (grid.clearance[index] <= 0 || grid.clearance[index] < room) continue;
      const distance = stepRow * stepRow + stepColumn * stepColumn;
      if (distance < bestDistance) { bestDistance = distance; best = index; }
    }
  }
  return best;
}

/**
 * The water cells a canoe can reach from a point, as 1s in a grid-sized array.
 * `room` is the water it needs on each side, metres: 10 means only water 20 m wide or wider.
 */
export function reachableWater(grid: LakeGrid, x: number, z: number, room = 0): Uint8Array {
  const reached = new Uint8Array(grid.columns * grid.rows);
  const start = nearestWaterCell(grid, x, z, room);
  if (start < 0) return reached;
  const queue = new Int32Array(grid.columns * grid.rows);
  let head = 0;
  let tail = 0;
  queue[tail++] = start;
  reached[start] = 1;
  const passable = (index: number): boolean => grid.clearance[index] > 0 && grid.clearance[index] >= room;
  while (head < tail) {
    const index = queue[head++];
    const column = index % grid.columns;
    const row = (index - column) / grid.columns;
    for (let stepRow = -1; stepRow <= 1; stepRow += 1) {
      for (let stepColumn = -1; stepColumn <= 1; stepColumn += 1) {
        if (stepRow === 0 && stepColumn === 0) continue;
        const otherRow = row + stepRow;
        const otherColumn = column + stepColumn;
        if (otherRow < 0 || otherRow >= grid.rows || otherColumn < 0 || otherColumn >= grid.columns) continue;
        const other = otherRow * grid.columns + otherColumn;
        if (reached[other] || !passable(other)) continue;
        // No squeezing between two land cells that touch at a corner.
        if (stepRow !== 0 && stepColumn !== 0 && (!passable(row * grid.columns + otherColumn) || !passable(otherRow * grid.columns + column))) continue;
        reached[other] = 1;
        queue[tail++] = other;
      }
    }
  }
  return reached;
}

const ROUTE_STEPS: readonly (readonly [row: number, column: number])[] = [
  [0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1],
  [1, 2], [1, -2], [-1, 2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1],
];

export interface LakeRoute {
  metres: number;
  /** Cells from the start to the end. */
  cells: number[];
}

/**
 * The shortest paddle between two points over water with `room` metres on each side.
 * Sixteen headings a cell, so the length is within about 3% of the true shortest line. Null when there is no way.
 */
export function waterRoute(grid: LakeGrid, from: LakePoint, to: LakePoint, room = 0): LakeRoute | null {
  const start = nearestWaterCell(grid, from.x, from.z, room);
  const end = nearestWaterCell(grid, to.x, to.z, room);
  if (start < 0 || end < 0) return null;
  const size = grid.columns * grid.rows;
  const cost = new Float64Array(size).fill(Infinity);
  const previous = new Int32Array(size).fill(-1);
  const passable = (index: number): boolean => grid.clearance[index] > 0 && grid.clearance[index] >= room;
  // A binary heap of (cost, cell).
  const heapCost: number[] = [0];
  const heapCell: number[] = [start];
  cost[start] = 0;
  const push = (value: number, cellIndex: number): void => {
    let slot = heapCost.length;
    heapCost.push(value); heapCell.push(cellIndex);
    while (slot > 0) {
      const parent = (slot - 1) >> 1;
      if (heapCost[parent] <= value) break;
      heapCost[slot] = heapCost[parent]; heapCell[slot] = heapCell[parent];
      slot = parent;
    }
    heapCost[slot] = value; heapCell[slot] = cellIndex;
  };
  const pop = (): number => {
    const top = heapCell[0];
    const value = heapCost.pop() as number;
    const cellIndex = heapCell.pop() as number;
    const count = heapCost.length;
    if (count > 0) {
      let slot = 0;
      for (;;) {
        let child = slot * 2 + 1;
        if (child >= count) break;
        if (child + 1 < count && heapCost[child + 1] < heapCost[child]) child += 1;
        if (heapCost[child] >= value) break;
        heapCost[slot] = heapCost[child]; heapCell[slot] = heapCell[child];
        slot = child;
      }
      heapCost[slot] = value; heapCell[slot] = cellIndex;
    }
    return top;
  };
  while (heapCost.length > 0) {
    const reachedCost = heapCost[0];
    const index = pop();
    if (reachedCost > cost[index]) continue;
    if (index === end) break;
    const column = index % grid.columns;
    const row = (index - column) / grid.columns;
    for (const [stepRow, stepColumn] of ROUTE_STEPS) {
      const otherRow = row + stepRow;
      const otherColumn = column + stepColumn;
      if (otherRow < 0 || otherRow >= grid.rows || otherColumn < 0 || otherColumn >= grid.columns) continue;
      const other = otherRow * grid.columns + otherColumn;
      if (!passable(other)) continue;
      // Every cell the step brushes past must be water too.
      const nearRow = stepRow > 1 ? 1 : stepRow < -1 ? -1 : stepRow;
      const nearColumn = stepColumn > 1 ? 1 : stepColumn < -1 ? -1 : stepColumn;
      if (stepRow !== 0 && stepColumn !== 0) {
        if (!passable((row + nearRow) * grid.columns + column + (Math.abs(stepColumn) > 1 ? nearColumn : 0))) continue;
        if (!passable((row + (Math.abs(stepRow) > 1 ? nearRow : 0)) * grid.columns + column + nearColumn)) continue;
        if (!passable((row + nearRow) * grid.columns + column + nearColumn)) continue;
      }
      const next = reachedCost + Math.hypot(stepRow, stepColumn) * grid.cell;
      if (next < cost[other]) { cost[other] = next; previous[other] = index; push(next, other); }
    }
  }
  if (cost[end] === Infinity) return null;
  const cells: number[] = [];
  for (let index = end; index >= 0; index = previous[index]) cells.push(index);
  cells.reverse();
  return { metres: cost[end], cells };
}

/**
 * The narrowest water on the widest way between two points, metres across.
 * Found by asking for more and more room until there is no way through. 0 when there is no way at all.
 */
export function narrowestWidth(grid: LakeGrid, from: LakePoint, to: LakePoint): number {
  const joined = (room: number): boolean => {
    const end = nearestWaterCell(grid, to.x, to.z, room);
    return end >= 0 && reachableWater(grid, from.x, from.z, room)[end] === 1;
  };
  if (!joined(0)) return 0;
  let low = 0;
  let high = 400;
  for (let round = 0; round < 12; round += 1) {
    const middle = (low + high) / 2;
    if (joined(middle)) low = middle; else high = middle;
  }
  // Clearance is measured to the middle of the nearest land cell, half a cell past the shore.
  return Math.max(0, 2 * low - grid.cell);
}
