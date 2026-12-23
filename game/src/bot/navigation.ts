/**
 * Route finding for the headless bot and the solvability analysis: a coarse
 * grid over the water for the canoe, and a fine grid over one island for
 * walking. Both read the same terrain and region functions the game uses.
 */
import { riverBlocked } from '../sim/river.ts';
import type { IslandId } from '../data/types.ts';
import { NODES_BY_ISLAND } from '../data/nodes.ts';
import { TUNING } from '../data/tuning.ts';
import { ISLANDS, REGIONS, START } from '../data/world.ts';
import { approachTo, bodyBlocked, freeSpotNear, groundHeight, regionAt, terrainHeight } from '../sim/index.ts';
import { COUNTRY_BOX, bushEdge, oneWayCurrent, placeGround, placeLanding } from '../sim/country.ts';
import { bushStops } from '../sim/foot.ts';
import { MAIN_CARRIES } from '../data/falls.ts';
import { COUNTRY } from '../data/country.ts';
import type { LakePortage } from '../data/lakes.ts';

export interface Point {
  x: number;
  z: number;
}

/** Smallest-first queue of (priority, value) pairs. */
class MinimumQueue {
  private readonly priorities: number[] = [];
  private readonly values: number[] = [];

  get size(): number {
    return this.values.length;
  }

  push(priority: number, value: number): void {
    let index = this.values.length;
    this.priorities.push(priority);
    this.values.push(value);
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (this.priorities[parent] <= priority) break;
      this.priorities[index] = this.priorities[parent];
      this.values[index] = this.values[parent];
      index = parent;
    }
    this.priorities[index] = priority;
    this.values[index] = value;
  }

  pop(): number {
    const top = this.values[0];
    const priority = this.priorities.pop()!;
    const value = this.values.pop()!;
    const length = this.values.length;
    if (length > 0) {
      let index = 0;
      for (;;) {
        let child = index * 2 + 1;
        if (child >= length) break;
        if (child + 1 < length && this.priorities[child + 1] < this.priorities[child]) child += 1;
        if (this.priorities[child] >= priority) break;
        this.priorities[index] = this.priorities[child];
        this.values[index] = this.values[child];
        index = child;
      }
      this.priorities[index] = priority;
      this.values[index] = value;
    }
    return top;
  }
}

const NEIGHBOURS = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
] as const;

/**
 * A* over a grid. `canStep(from, to)` says whether a move between two
 * neighbouring cells is allowed. Returns cell indexes from start to goal.
 */
function searchGrid(
  width: number,
  height: number,
  start: number,
  goal: number,
  canStep: (from: number, to: number) => boolean,
): number[] | null {
  const cost = new Float64Array(width * height).fill(Infinity);
  const cameFrom = new Int32Array(width * height).fill(-1);
  const queue = new MinimumQueue();
  const goalColumn = goal % width;
  const goalRow = Math.floor(goal / width);
  cost[start] = 0;
  queue.push(0, start);
  while (queue.size > 0) {
    const current = queue.pop();
    if (current === goal) {
      const path = [goal];
      let cell = goal;
      while (cameFrom[cell] !== -1) {
        cell = cameFrom[cell];
        path.push(cell);
      }
      return path.reverse();
    }
    const column = current % width;
    const row = Math.floor(current / width);
    for (const [stepColumn, stepRow] of NEIGHBOURS) {
      const nextColumn = column + stepColumn;
      const nextRow = row + stepRow;
      if (nextColumn < 0 || nextRow < 0 || nextColumn >= width || nextRow >= height) continue;
      const next = nextRow * width + nextColumn;
      if (!canStep(current, next)) continue;
      // No cutting corners: a diagonal needs both of its sides open.
      if (stepColumn !== 0 && stepRow !== 0
        && (!canStep(current, row * width + nextColumn) || !canStep(current, nextRow * width + column))) continue;
      const nextCost = cost[current] + (stepColumn !== 0 && stepRow !== 0 ? Math.SQRT2 : 1);
      if (nextCost >= cost[next]) continue;
      cost[next] = nextCost;
      cameFrom[next] = current;
      queue.push(nextCost + Math.hypot(nextColumn - goalColumn, nextRow - goalRow), next);
    }
  }
  return null;
}

// --- Water ------------------------------------------------------------------

const WATER_CELL = 12.5;
/** The grid covers the country's box: so many cells west to east, so many north to south. */
const WATER_COLUMNS = Math.round((COUNTRY_BOX.eastX - COUNTRY_BOX.westX) / WATER_CELL);
const WATER_ROWS = Math.round((COUNTRY_BOX.southZ - COUNTRY_BOX.northZ) / WATER_CELL);
const WATER_CLEARANCE = 12;

interface WaterGrid {
  /** 1 where the canoe can float with room to spare. */
  open: Uint8Array;
  /** Region roughness of each cell. */
  roughness: Uint8Array;
  /** 1 where the fog wall applies. */
  fog: Uint8Array;
}

let waterGrid: WaterGrid | null = null;

const waterCellCentre = (index: number): Point => ({
  x: COUNTRY_BOX.westX + ((index % WATER_COLUMNS) + 0.5) * WATER_CELL,
  z: COUNTRY_BOX.northZ + (Math.floor(index / WATER_COLUMNS) + 0.5) * WATER_CELL,
});

function waterCellAt(point: Point): number {
  const column = Math.max(0, Math.min(WATER_COLUMNS - 1, Math.floor((point.x - COUNTRY_BOX.westX) / WATER_CELL)));
  const row = Math.max(0, Math.min(WATER_ROWS - 1, Math.floor((point.z - COUNTRY_BOX.northZ) / WATER_CELL)));
  return row * WATER_COLUMNS + column;
}

function buildWaterGrid(): WaterGrid {
  const count = WATER_COLUMNS * WATER_ROWS;
  const grid: WaterGrid = { open: new Uint8Array(count), roughness: new Uint8Array(count), fog: new Uint8Array(count) };
  for (let index = 0; index < count; index += 1) {
    const centre = waterCellCentre(index);
    const region = regionAt(centre.x, centre.z);
    grid.roughness[index] = region.roughness;
    grid.fog[index] = region.fogWall ? 1 : 0;
    let open = !riverBlocked(centre.x, centre.z, 3.2) && terrainHeight(centre.x, centre.z) < -1.5;
    for (let step = 0; open && step < 8; step += 1) {
      const angle = (step / 8) * 2 * Math.PI;
      open = terrainHeight(centre.x + Math.sin(angle) * WATER_CLEARANCE, centre.z - Math.cos(angle) * WATER_CLEARANCE) < -0.8;
    }
    grid.open[index] = open ? 1 : 0;
  }
  return grid;
}

function getWaterGrid(): WaterGrid {
  waterGrid ??= buildWaterGrid();
  return waterGrid;
}

/** What a canoe can cross: its stability and whether it can pass the fog wall. */
export interface Seaworthiness {
  stability: number;
  fogGear: boolean;
}

function cellAllowed(grid: WaterGrid, index: number, limits: Seaworthiness): boolean {
  return grid.open[index] === 1 && grid.roughness[index] <= limits.stability && (grid.fog[index] === 0 || limits.fogGear);
}

function withCurrent(x: number, z: number, dx: number, dz: number): boolean {
  const flow = oneWayCurrent(x, z, ROUTE_ROOM);
  return !flow || dx * flow.x + dz * flow.z >= 0;
}

function waterStep(grid: WaterGrid, from: number, to: number, limits: Seaworthiness): boolean {
  if (!cellAllowed(grid, to, limits)) return false;
  const a = waterCellCentre(from);
  const b = waterCellCentre(to);
  return withCurrent(a.x, a.z, b.x - a.x, b.z - a.z) && withCurrent(b.x, b.z, b.x - a.x, b.z - a.z);
}

/** Marks in `reached` every cell joined to `from` by the four ways through cells `limits` allows. -1 or a marked cell: nothing. */
function floodWater(grid: WaterGrid, limits: Seaworthiness, reached: Uint8Array, from: number): void {
  if (from === -1 || reached[from] === 1) return;
  reached[from] = 1;
  const stack = [from];
  while (stack.length > 0) {
    const current = stack.pop()!;
    const column = current % WATER_COLUMNS;
    const row = Math.floor(current / WATER_COLUMNS);
    for (const [stepColumn, stepRow] of NEIGHBOURS.slice(0, 4)) {
      const nextColumn = column + stepColumn;
      const nextRow = row + stepRow;
      if (nextColumn < 0 || nextRow < 0 || nextColumn >= WATER_COLUMNS || nextRow >= WATER_ROWS) continue;
      const next = nextRow * WATER_COLUMNS + nextColumn;
      if (reached[next] === 1 || !waterStep(grid, current, next, limits)) continue;
      reached[next] = 1;
      stack.push(next);
    }
  }
}

/** Nearest open, allowed water cell to a point, or -1. */
function nearestWaterCell(grid: WaterGrid, point: Point, limits: Seaworthiness, end?: 'start' | 'goal'): number {
  // A cell centre just upstream can be unreachable even from inside its own cell.
  const flow = end && oneWayCurrent(point.x, point.z);
  const usable = (index: number): boolean => {
    if (!cellAllowed(grid, index, limits)) return false;
    if (!flow) return true;
    const centre = waterCellCentre(index);
    const along = (centre.x - point.x) * flow.x + (centre.z - point.z) * flow.z;
    return end === 'start' ? along >= 0 : along <= 0;
  };
  const origin = waterCellAt(point);
  if (usable(origin)) return origin;
  const column = origin % WATER_COLUMNS;
  const row = Math.floor(origin / WATER_COLUMNS);
  let best = -1;
  let bestDistance = Infinity;
  for (let ring = 1; ring <= 6 && best === -1; ring += 1) {
    for (let stepRow = -ring; stepRow <= ring; stepRow += 1) {
      for (let stepColumn = -ring; stepColumn <= ring; stepColumn += 1) {
        if (Math.max(Math.abs(stepRow), Math.abs(stepColumn)) !== ring) continue;
        const nextColumn = column + stepColumn;
        const nextRow = row + stepRow;
        if (nextColumn < 0 || nextRow < 0 || nextColumn >= WATER_COLUMNS || nextRow >= WATER_ROWS) continue;
        const index = nextRow * WATER_COLUMNS + nextColumn;
        if (!usable(index)) continue;
        const centre = waterCellCentre(index);
        const distance = Math.hypot(centre.x - point.x, centre.z - point.z);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = index;
        }
      }
    }
  }
  return best;
}

/**
 * Metres of water a pulled-tight leg keeps on each side. A mainland's shore has headlands, and a straight run that
 * only just clears one puts a canoe that drifts or cuts its corner onto the point (seed 7 sat on the head at
 * 341, -526 on its way to Fire Tower Ridge). The islands were round and far apart, and never asked for this.
 */
const ROUTE_ROOM = 8;

/**
 * True when a straight run between two points stays in deep, allowed water. With `room`, the water that many metres
 * to each side of the run is deep enough to float in too.
 */
export function clearWater(from: Point, to: Point, limits: Seaworthiness, room = 0): boolean {
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(distance / 6));
  const sideX = distance > 1e-6 ? (-(to.z - from.z) / distance) * room : 0;
  const sideZ = distance > 1e-6 ? ((to.x - from.x) / distance) * room : 0;
  for (let step = 0; step <= steps; step += 1) {
    const x = from.x + ((to.x - from.x) * step) / steps;
    const z = from.z + ((to.z - from.z) * step) / steps;
    if (!withCurrent(x, z, to.x - from.x, to.z - from.z) || riverBlocked(x, z, Math.max(3.2, room)) || terrainHeight(x, z) > -1.2) return false;
    if (room > 0 && (terrainHeight(x + sideX, z + sideZ) > -0.8 || terrainHeight(x - sideX, z - sideZ) > -0.8)) return false;
    const region = regionAt(x, z);
    if (region.roughness > limits.stability || (region.fogWall && !limits.fogGear)) return false;
  }
  return true;
}

/**
 * A canoe route between two points through water the canoe can handle, as a
 * short list of waypoints ending at `to`. null when there is no way through.
 */
export function findWaterPath(from: Point, to: Point, limits: Seaworthiness): Point[] | null {
  const grid = getWaterGrid();
  const start = nearestWaterCell(grid, from, limits, 'start');
  const goal = nearestWaterCell(grid, to, limits, 'goal');
  if (start === -1 || goal === -1) return null;
  const cells = searchGrid(WATER_COLUMNS, WATER_ROWS, start, goal, (from, next) => waterStep(grid, from, next, limits));
  if (!cells) return null;
  const points = [...cells.map(waterCellCentre), to];
  // Pull the route tight: skip every waypoint that can be bypassed in a straight run.
  // The first cell centre stays, so a canoe leaving a beach heads for open water first.
  const route: Point[] = [points[0]];
  let anchor = points[0];
  let index = 1;
  while (index < points.length) {
    let furthest = index;
    for (let candidate = points.length - 1; candidate > index; candidate -= 1) {
      if (clearWater(anchor, points[candidate], limits, ROUTE_ROOM)) {
        furthest = candidate;
        break;
      }
    }
    route.push(points[furthest]);
    anchor = points[furthest];
    index = furthest + 1;
  }
  return route;
}

/** Length of a route starting at `from`, metres. */
export function routeLength(from: Point, route: Point[]): number {
  let length = 0;
  let previous = from;
  for (const point of route) {
    length += Math.hypot(point.x - previous.x, point.z - previous.z);
    previous = point;
  }
  return length;
}

export interface IslandAccess {
  /** Lowest stability that reaches the island's landing from the start. */
  stability: number;
  /** True when the only way there crosses the fog wall. */
  fogGear: boolean;
}

let islandAccess: Record<IslandId, IslandAccess> | null = null;

/**
 * For every island: the least seaworthy canoe that can still reach its
 * landing from where the game starts afloat. Worked out from the real terrain and each lake's region
 * by flooding the water grid at each stability level, including the main carries at The Gate and Draw Falls.
 */
export function getIslandAccess(): Record<IslandId, IslandAccess> {
  if (islandAccess) return islandAccess;
  const grid = getWaterGrid();
  const result = {} as Record<IslandId, IslandAccess>;
  const maximumRoughness = Math.max(...REGIONS.map((region) => region.roughness));
  const levels: Seaworthiness[] = [];
  for (let stability = 1; stability <= maximumRoughness; stability += 1) levels.push({ stability, fogGear: false });
  for (let stability = 1; stability <= maximumRoughness; stability += 1) levels.push({ stability, fogGear: true });
  levels.sort((first, second) => Number(first.fogGear) - Number(second.fogGear) || first.stability - second.stability);
  // From where the canoe really starts: the game opens afloat, 230 m from Home Knoll's landing.
  const home = START.canoe;
  for (const limits of levels) {
    const start = nearestWaterCell(grid, home, limits);
    if (start === -1) continue;
    const reached = new Uint8Array(WATER_COLUMNS * WATER_ROWS);
    floodWater(grid, limits, reached, start);
    for (const { path } of MAIN_CARRIES) {
      const near = nearestWaterCell(grid, path[0], limits);
      if (reached[near]) floodWater(grid, limits, reached, nearestWaterCell(grid, path[path.length - 1], limits));
    }
    for (const definition of ISLANDS) {
      if (result[definition.id]) continue;
      const approach = placeLanding(definition.id).approach;
      const region = regionAt(approach.x, approach.z);
      if (region.roughness > limits.stability || (region.fogWall && !limits.fogGear)) continue;
      const cell = nearestWaterCell(grid, approach, limits);
      if (cell !== -1 && reached[cell] === 1) result[definition.id] = { ...limits };
    }
  }
  islandAccess = result;
  return result;
}

/** True when a canoe with these limits can reach an island's landing. */
export function canReachIsland(islandId: IslandId, limits: Seaworthiness): boolean {
  const access = getIslandAccess()[islandId];
  return access !== undefined && access.stability <= limits.stability && (!access.fogGear || limits.fogGear);
}

// --- Land -------------------------------------------------------------------

/** Metres per cell of the walking grid: fine enough to find a door a body fits through with its berth. */
const LAND_CELL = 0.5;
const LAND_STANDING_DEPTH = -0.45;
const slopeLimit = TUNING.foot.slopeLimit * 0.92;
/** How wide a berth the bot gives trees, rocks and landmarks: a walker's body and a little spare. */
export const SOLID_CLEARANCE = TUNING.foot.bodyRadius + 0.15;
/** Through a gap with no berth to spare: the body and a hair. A door a metre wide lets this through. */
const SQUEEZE_CLEARANCE = TUNING.foot.bodyRadius + 0.02;
/** And a finer grid for it: such a gap is narrower than the half-metre cells. */
const SQUEEZE_CELL = 0.2;
/** Leaving a spot that is closer to a solid than the berth, this much of the way needs only room for the body. */
const LEAVING = 1.2;
/** Metres between the points a straight line is tried against solids at. */
const SOLID_SAMPLE = 0.2;

/**
 * Deeper than the bot likes to stand, but a step no deeper than the last and within wading depth: someone standing
 * in the shallows (an old save, a landing in a swell) wades out toward the shore. Cells of half a metre are finer
 * than the strip of shallows, so without this they would never get out.
 */
function wadingOut(fromHeight: number, toHeight: number): boolean {
  return toHeight >= -TUNING.foot.wadeDepth && toHeight >= fromHeight - 1e-9;
}

/** Ground this far out of the thick bush, metres (`bushEdge` below it), cannot reach the bush within half a step of 0.5 m. */
const BUSH_NEAR = -0.5;
/** Steps a half-metre step is cut into where the bush's edge is near: finer than a walker's step in one tick. */
const BUSH_FINE_STEPS = 25;

/**
 * True when the bush stops a walker somewhere on a step of up to half a metre. Far from the bush's edge the two ends
 * say it all; near it the step is walked at 2 cm, as a walker walks it. Sampled at the half metre alone, a line along
 * a trail's edge could clip a sliver of bush 10 cm wide that the walker then wedged on (the careless bot, seed 2, at
 * The Diggings: lore fix 1, scratch/map/lore-build/fix1/NOTES.md).
 */
function bushCrossed(fromX: number, fromZ: number, toX: number, toZ: number): boolean {
  if (bushEdge(fromX, fromZ) < BUSH_NEAR && bushEdge(toX, toZ) < BUSH_NEAR) return false;
  let previousX = fromX;
  let previousZ = fromZ;
  for (let step = 1; step <= BUSH_FINE_STEPS; step += 1) {
    const x = fromX + ((toX - fromX) * step) / BUSH_FINE_STEPS;
    const z = fromZ + ((toZ - fromZ) * step) / BUSH_FINE_STEPS;
    if (bushStops(previousX, previousZ, x, z)) return true;
    previousX = x;
    previousZ = z;
  }
  return false;
}

/** True when a walker can go straight from one point to another: ground to stand on, no climb too steep, nothing solid. */
export function clearGround(from: Point, to: Point, clearance: number = SOLID_CLEARANCE): boolean {
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(distance / 0.5));
  let previousHeight = groundHeight(from.x, from.z);
  let previousX = from.x;
  let previousZ = from.z;
  const stepLength = distance / steps;
  for (let step = 1; step <= steps; step += 1) {
    const x = from.x + ((to.x - from.x) * step) / steps;
    const z = from.z + ((to.z - from.z) * step) / steps;
    const height = groundHeight(x, z);
    if (height < LAND_STANDING_DEPTH && !wadingOut(previousHeight, height)) return false;
    if (stepLength > 1e-6 && (height - previousHeight) / stepLength > slopeLimit) return false;
    // The thick bush, as the walking rule has it (`bushStops`): no step into it, and out of it only the way out.
    if (bushCrossed(previousX, previousZ, x, z)) return false;
    previousHeight = height;
    previousX = x;
    previousZ = z;
  }
  // Solids, finer than the ground: a wall's corner is narrower than half a metre.
  const tight = bodyBlocked(from.x, from.z, clearance);
  const solidSteps = Math.max(1, Math.ceil(distance / SOLID_SAMPLE));
  for (let step = 1; step <= solidSteps; step += 1) {
    const x = from.x + ((to.x - from.x) * step) / solidSteps;
    const z = from.z + ((to.z - from.z) * step) / solidSteps;
    // Near a start that is already tight, only the spare berth is let off: never the body itself.
    if (bodyBlocked(x, z, clearance) && !(tight && (distance * step) / solidSteps <= LEAVING && !bodyBlocked(x, z))) return false;
  }
  return true;
}

/**
 * A walking route across one island, as waypoints ending at `to`. Tries the
 * straight line first, then searches a half-metre grid over the island.
 */
/**
 * Where a walker heads to use something at `goal`, and how close it must get. Something inside a landmark (an attic,
 * the lamp at the tower's foot, a bed in its lean-to) is walked up to from the landmark's edge, where the rules let it
 * be used. A goal tight against a tree or a rock, or in the fire: the clear ground beside it.
 */
export function walkGoal(goal: Point, reach: number): { target: Point; range: number } {
  const approach = approachTo(goal.x, goal.z);
  if (approach.depth > 0) return { target: approach, range: Math.min(reach, 0.6) };
  const beside = bodyBlocked(goal.x, goal.z, SOLID_CLEARANCE) ? freeSpotNear(goal.x, goal.z, 3, SOLID_CLEARANCE) : null;
  return beside ? { target: beside, range: Math.min(reach, 0.6) } : { target: goal, range: reach };
}

interface LandGrid {
  originX: number;
  originZ: number;
  size: number;
  /** Metres a cell spans. */
  cell: number;
  /** The ground at each cell's middle, measured the first time the search reaches it (NaN until then). */
  heightAt(index: number): number;
  /** True where a walker with the bot's berth would touch a tree, a rock or a landmark. */
  solidAt(index: number): boolean;
  /** True where the thick bush stops the step from one cell's middle to the next's (`bushStops`). */
  bushAt(current: number, next: number): boolean;
}

/** An island's ground and solids never change, so each island's grid is kept, and filled in as searches reach it. */
const landGrids = new Map<string, LandGrid>();

function landGrid(islandId: IslandId, clearance: number, cell: number): LandGrid {
  const key = `${islandId} ${clearance} ${cell}`;
  const known = landGrids.get(key);
  if (known) return known;
  const ground = placeGround(islandId);
  // The place ellipse covers the buildings. The true shore can extend
  // well past it. Clamping both ends of a beach walk to the same grid
  // cell makes the route cut straight through the fishing rack.
  const extent = (p: Point) => Math.max(Math.abs(p.x - ground.x), Math.abs(p.z - ground.z));
  const base = ground.reach * 1.2 + 6;
  let edge = extent(placeLanding(islandId).shore);
  for (const node of NODES_BY_ISLAND[islandId]) {
    if (node.reach === 'foot') edge = Math.max(edge, extent(node.position));
  }
  // Grow in whole metres to keep both cell sizes aligned on old routes.
  const reach = base + Math.max(0, Math.ceil(edge + 6 - base));
  const originX = ground.x - reach;
  const originZ = ground.z - reach;
  const size = Math.ceil((reach * 2) / cell);
  const heights = new Float64Array(size * size).fill(Number.NaN);
  // 0 not yet asked, 1 open, 2 solid.
  const solids = new Uint8Array(size * size);
  const middleX = (index: number): number => originX + ((index % size) + 0.5) * cell;
  const middleZ = (index: number): number => originZ + (Math.floor(index / size) + 0.5) * cell;
  const heightAt = (index: number): number => {
    let height = heights[index];
    if (Number.isNaN(height)) {
      height = groundHeight(middleX(index), middleZ(index));
      heights[index] = height;
    }
    return height;
  };
  const solidAt = (index: number): boolean => {
    if (solids[index] === 0) solids[index] = bodyBlocked(middleX(index), middleZ(index), clearance) ? 2 : 1;
    return solids[index] === 2;
  };
  // The thick bush between two cells' middles, as the walking rule has it.
  const bushAt = (current: number, next: number): boolean => bushStops(middleX(current), middleZ(current), middleX(next), middleZ(next));
  const grid = { originX, originZ, size, cell, heightAt, solidAt, bushAt };
  landGrids.set(key, grid);
  return grid;
}

/** Each island's ground a walker reaches from its landing, with room round every solid: one flood, kept. */
const reachedFromLanding = new Map<IslandId, Uint8Array>();

/**
 * True when a walker who stepped ashore at the island's landing can get to `to` (or right beside it, as the last
 * step of a route may slide along a solid): the same steps a route takes, with room to spare round every solid.
 * For the wild trees and stones the bot may gather from: hundreds an island, so one flood per island, not a search each.
 */
export function footReachable(islandId: IslandId, to: Point): boolean {
  const { originX, originZ, size, cell, heightAt, solidAt, bushAt } = landGrid(islandId, SOLID_CLEARANCE, LAND_CELL);
  const cellAt = (point: Point): number => {
    const column = Math.max(0, Math.min(size - 1, Math.floor((point.x - originX) / cell)));
    const row = Math.max(0, Math.min(size - 1, Math.floor((point.z - originZ) / cell)));
    return row * size + column;
  };
  let reached = reachedFromLanding.get(islandId);
  if (!reached) {
    reached = new Uint8Array(size * size);
    const start = cellAt(placeLanding(islandId).shore);
    const stack = [start];
    reached[start] = 1;
    const canStep = (current: number, next: number): boolean => {
      const height = heightAt(next);
      if (height < LAND_STANDING_DEPTH && !wadingOut(heightAt(current), height)) return false;
      if (solidAt(next)) return false;
      if (bushAt(current, next)) return false;
      const diagonal = current % size !== next % size && Math.floor(current / size) !== Math.floor(next / size);
      return (height - heightAt(current)) / (diagonal ? cell * Math.SQRT2 : cell) <= slopeLimit;
    };
    while (stack.length > 0) {
      const current = stack.pop()!;
      const column = current % size;
      const row = Math.floor(current / size);
      for (const [stepColumn, stepRow] of NEIGHBOURS) {
        const nextColumn = column + stepColumn;
        const nextRow = row + stepRow;
        if (nextColumn < 0 || nextRow < 0 || nextColumn >= size || nextRow >= size) continue;
        const next = nextRow * size + nextColumn;
        if (reached[next] === 1 || !canStep(current, next)) continue;
        if (stepColumn !== 0 && stepRow !== 0
          && (!canStep(current, row * size + nextColumn) || !canStep(current, nextRow * size + column))) continue;
        reached[next] = 1;
        stack.push(next);
      }
    }
    reachedFromLanding.set(islandId, reached);
  }
  const goal = cellAt(to);
  if (reached[goal] === 1) return true;
  const column = goal % size;
  const row = Math.floor(goal / size);
  return NEIGHBOURS.some(([stepColumn, stepRow]) => {
    const nextColumn = column + stepColumn;
    const nextRow = row + stepRow;
    return nextColumn >= 0 && nextRow >= 0 && nextColumn < size && nextRow < size && reached[nextRow * size + nextColumn] === 1;
  });
}

export function findFootPath(islandId: IslandId, from: Point, to: Point): Point[] | null {
  // With room to spare round every solid; failing that, through any gap a body fits (a cottage's door).
  return footPathWith(islandId, from, to, SOLID_CLEARANCE, LAND_CELL) ?? footPathWith(islandId, from, to, SQUEEZE_CLEARANCE, SQUEEZE_CELL);
}

function footPathWith(islandId: IslandId, from: Point, to: Point, clearance: number, cellSize: number): Point[] | null {
  if (clearGround(from, to, clearance)) return [to];
  const { originX, originZ, size, cell, heightAt, solidAt, bushAt } = landGrid(islandId, clearance, cellSize);
  const centre = (index: number): Point => ({
    x: originX + ((index % size) + 0.5) * cell,
    z: originZ + (Math.floor(index / size) + 0.5) * cell,
  });
  const cellAt = (point: Point): number => {
    const column = Math.max(0, Math.min(size - 1, Math.floor((point.x - originX) / cell)));
    const row = Math.max(0, Math.min(size - 1, Math.floor((point.z - originZ) / cell)));
    return row * size + column;
  };
  const goal = cellAt(to);
  const canStep = (current: number, next: number): boolean => {
    const height = heightAt(next);
    // The goal may stand in a wade: a long hull's berth puts its highest boarding point 0.46 m down at Birch Point.
    const wadeToGoal = next === goal && height >= -TUNING.foot.wadeDepth;
    if (height < LAND_STANDING_DEPTH && !wadeToGoal && !wadingOut(heightAt(current), height)) return false;
    // Round trees, rocks and landmarks. The goal itself is let through: the last step to it slides along whatever is there.
    if (next !== goal && solidAt(next)) return false;
    if (bushAt(current, next)) return false;
    const diagonal = current % size !== next % size && Math.floor(current / size) !== Math.floor(next / size);
    const run = diagonal ? cell * Math.SQRT2 : cell;
    return (height - heightAt(current)) / run <= slopeLimit;
  };
  const cells = searchGrid(size, size, cellAt(from), goal, canStep);
  if (!cells) return null;
  const points = [...cells.slice(1).map(centre), to];
  const route: Point[] = [];
  let anchor = from;
  let index = 0;
  while (index < points.length) {
    let furthest = index;
    for (let candidate = points.length - 1; candidate > index; candidate -= 1) {
      if (clearGround(anchor, points[candidate], clearance)) {
        furthest = candidate;
        break;
      }
    }
    route.push(points[furthest]);
    anchor = points[furthest];
    index = furthest + 1;
  }
  return route;
}

// --- Carries ----------------------------------------------------------------

/**
 * The portages (wave 6): trails over land from a main water to a side lake, the canoe carried. No water joins a side
 * lake to the chain, so a flood of the water grid from the start never finds one; over its carry it does. The bot
 * crosses them by the portage's own rules (`sim/portage.ts`): beach at the trail's end, lift, walk the trail, set
 * down in the next lake's shallows, board.
 */
export const CARRIES: readonly LakePortage[] = COUNTRY.links.filter((link): link is LakePortage => link.kind === 'portage');

/** Any canoe at all: the roughest water and the fog. For telling waters apart, not for whether a canoe may go. */
const ANY_CANOE = (): Seaworthiness => ({ stability: Math.max(...REGIONS.map((region) => region.roughness)), fogGear: true });

let waterParts: Int32Array | null = null;

/** Each open water cell's piece of water: cells joined by water share a number. Land and closed cells are -1. */
function getWaterParts(): Int32Array {
  if (waterParts) return waterParts;
  const grid = getWaterGrid();
  const limits = ANY_CANOE();
  const parts = new Int32Array(WATER_COLUMNS * WATER_ROWS).fill(-1);
  let next = 0;
  for (let seed = 0; seed < parts.length; seed += 1) {
    if (parts[seed] !== -1 || !cellAllowed(grid, seed, limits)) continue;
    const stack = [seed];
    parts[seed] = next;
    while (stack.length > 0) {
      const current = stack.pop()!;
      const column = current % WATER_COLUMNS;
      const row = Math.floor(current / WATER_COLUMNS);
      for (const [stepColumn, stepRow] of NEIGHBOURS.slice(0, 4)) {
        const nextColumn = column + stepColumn;
        const nextRow = row + stepRow;
        if (nextColumn < 0 || nextRow < 0 || nextColumn >= WATER_COLUMNS || nextRow >= WATER_ROWS) continue;
        const index = nextRow * WATER_COLUMNS + nextColumn;
        if (parts[index] !== -1 || !cellAllowed(grid, index, limits)) continue;
        parts[index] = next;
        stack.push(index);
      }
    }
    next += 1;
  }
  waterParts = parts;
  return parts;
}

/**
 * The piece of water a point is on or beside (a beached canoe, a landing, a trail's end): the nearest open water's.
 * -1 when no open water is near. Two points with the same number are joined by water.
 */
export function waterPartAt(point: Point): number {
  const cell = nearestWaterCell(getWaterGrid(), point, ANY_CANOE());
  return cell === -1 ? -1 : getWaterParts()[cell];
}

/** The way over a carry: the trail in the order it is walked, and where it starts and ends. */
export interface CarryCrossing {
  link: LakePortage;
  /** True from the main water to the side lake (the trail's own order), false back. */
  forward: boolean;
  /** The trail's points in walking order: first on the shore the canoe leaves, last on the shore it goes to. */
  trail: Point[];
}

/**
 * The carry to cross next on the way from one point on the water to another, or null when the two are on the same
 * water or no chain of carries joins them).
 */
export function carryBetween(from: Point, to: Point): CarryCrossing | null {
  const here = waterPartAt(from);
  const there = waterPartAt(to);
  if (here === there || here === -1 || there === -1) return null;
  const crossing = (link: LakePortage, forward: boolean): CarryCrossing => ({
    link, forward, trail: forward ? [...link.path] : [...link.path].reverse(),
  });
  // Search by number of carries. Prefer the main line on a tie, while
  // keeping the direct Button–Fishhook shortcut between the side lakes.
  const queue = [{ part: here, first: null as CarryCrossing | null }];
  const seen = new Set([here]);
  for (const { part, first } of queue) {
    for (const link of [...MAIN_CARRIES, ...CARRIES]) {
      const start = waterPartAt(link.path[0]);
      const end = waterPartAt(link.path[link.path.length - 1]);
      if (part !== start && part !== end) continue;
      const next = part === start ? end : start;
      if (next < 0 || seen.has(next)) continue;
      const step = first ?? crossing(link, part === start);
      if (next === there) return step;
      seen.add(next);
      queue.push({ part: next, first: step });
    }
  }
  return null;
}

/** Length of a carry's trail, metres. */
export function trailLength(trail: readonly Point[]): number {
  let length = 0;
  for (let index = 1; index < trail.length; index += 1) length += Math.hypot(trail[index]!.x - trail[index - 1]!.x, trail[index]!.z - trail[index - 1]!.z);
  return length;
}

/**
 * Where a canoe beaches to start a carry: `shore` is the trail's first point, `approach` deep water off it, out the
 * way the trail comes down to the water. Failing that line, the nearest open water.
 */
export function carryLanding(trail: readonly Point[]): { shore: Point; approach: Point } {
  const shore = trail[0]!;
  const inland = trail[1]!;
  const length = Math.hypot(shore.x - inland.x, shore.z - inland.z) || 1;
  const outX = (shore.x - inland.x) / length;
  const outZ = (shore.z - inland.z) / length;
  for (let metres = 2; metres <= 80; metres += 2) {
    const x = shore.x + outX * metres;
    const z = shore.z + outZ * metres;
    if (terrainHeight(x, z) < -2) {
      const room = Math.min(metres + 10, 90);
      return { shore, approach: { x: shore.x + outX * room, z: shore.z + outZ * room } };
    }
  }
  const cell = nearestWaterCell(getWaterGrid(), shore, ANY_CANOE());
  return { shore, approach: cell === -1 ? shore : waterCellCentre(cell) };
}

let carryAccess: Partial<Record<IslandId, IslandAccess>> | null = null;

/**
 * For every place a canoe reaches only over a carry (the side lakes' places): the least seaworthy canoe that gets
 * there, from the real geometry. The same flood as `getIslandAccess`, at each level, and where it reaches a carry's
 * first point it goes on from the carry's last, on the far lake. A place reached by water alone is not listed.
 */
export function getCarryAccess(): Partial<Record<IslandId, IslandAccess>> {
  if (carryAccess) return carryAccess;
  const grid = getWaterGrid();
  const byWater = getIslandAccess();
  const result: Partial<Record<IslandId, IslandAccess>> = {};
  const maximumRoughness = Math.max(...REGIONS.map((region) => region.roughness));
  const levels: Seaworthiness[] = [];
  for (let stability = 1; stability <= maximumRoughness; stability += 1) levels.push({ stability, fogGear: false });
  for (let stability = 1; stability <= maximumRoughness; stability += 1) levels.push({ stability, fogGear: true });
  for (const limits of levels) {
    const start = nearestWaterCell(grid, START.canoe, limits);
    if (start === -1) continue;
    const reached = new Uint8Array(WATER_COLUMNS * WATER_ROWS);
    const flood = (from: number): void => floodWater(grid, limits, reached, from);
    flood(start);
    // Over every carry whose one end the canoe reaches, onto the water at its other end, until no carry opens more.
    for (let opened = true; opened;) {
      opened = false;
      for (const link of [...MAIN_CARRIES, ...CARRIES]) {
        const ends = [nearestWaterCell(grid, link.path[0]!, limits), nearestWaterCell(grid, link.path[link.path.length - 1]!, limits)];
        if (ends[0] === -1 || ends[1] === -1 || reached[ends[0]] === reached[ends[1]]) continue;
        flood(reached[ends[0]] === 1 ? ends[1] : ends[0]);
        opened = true;
      }
    }
    for (const definition of ISLANDS) {
      if (byWater[definition.id] || result[definition.id]) continue;
      const approach = placeLanding(definition.id).approach;
      const region = regionAt(approach.x, approach.z);
      if (region.roughness > limits.stability || (region.fogWall && !limits.fogGear)) continue;
      const cell = nearestWaterCell(grid, approach, limits);
      if (cell !== -1 && reached[cell] === 1) result[definition.id] = { ...limits };
    }
  }
  carryAccess = result;
  return result;
}

/** True when a canoe with these limits can reach a place that lies over a carry. */
export function canCarryTo(islandId: IslandId, limits: Seaworthiness): boolean {
  const access = getCarryAccess()[islandId];
  return access !== undefined && access.stability <= limits.stability && (!access.fogGear || limits.fogGear);
}
