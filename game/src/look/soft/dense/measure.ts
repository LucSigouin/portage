/**
 * How full an island is, measured the same way before and after (`scratch/revamp/dense/density.json`).
 *
 * - The ground: the island's plan (its ellipse), and its shore: the dry ground a walker stands on outside the plan
 *   within `SHORE_BAND` metres of its rim, down to the water's edge. That is where a canoe lands.
 * - Things drawn: every tree, bush, rock, reed and sedge of the rules' scatter, every node, every landmark (its spot
 *   and its footprint's circles), every solid of the dressing (crags, snags), and the soft look's own undergrowth.
 * - `per100`: things drawn on that ground per 100 square metres.
 * - `barePatch`: the widest circle of that ground, outside what the game keeps open (camps, the way up from the
 *   landing, the landing, landmarks' clearances, nodes: `keepOutCircles`), with nothing drawn in it, metres across.
 *
 * Pure: the same island and things always give the same numbers.
 */
import { NODES_BY_ISLAND, spotPosition } from '../../../data/index.ts';
import type { IslandDefinition } from '../../../data/index.ts';
import { floraMixFor } from '../../../data/flora.ts';
import { keepOutCircles, scatterIsland, terrainHeight } from '../../../sim/index.ts';
import { LANDMARK_FOOTPRINT } from '../../../sim/scatter.ts';
import { dressingAnchors } from '../../../sim/solids.ts';
import { walkable } from '../../../sim/country.ts';

/** Metres past an island's rim its shore is measured, where the ground is dry and walkable. */
export const SHORE_BAND = 16;
/** The measuring grid, metres. */
const STEP = 1;
/** The spatial hash for nearest things, metres. */
const CELL = 4;

export interface Point { x: number; z: number }

/** Where an island point sits on its plan: 1 on the rim, below 1 inside. */
export function planReach(island: IslandDefinition, x: number, z: number): number {
  const dx = x - island.center.x;
  const dz = z - island.center.z;
  const cosine = Math.cos(island.rotation);
  const sine = Math.sin(island.rotation);
  const along = (dx * cosine + dz * sine) / island.radiusX;
  const across = (-dx * sine + dz * cosine) / island.radiusZ;
  return Math.hypot(along, across);
}

/** Metres outside the rim, roughly (the reach past 1 times the plan's radius in that direction). */
function pastRim(island: IslandDefinition, x: number, z: number): number {
  const reach = planReach(island, x, z);
  const span = Math.hypot(x - island.center.x, z - island.center.z);
  return reach <= 1 ? 0 : span - span / reach;
}

/** The island's measured ground: grid points of its plan and its dry shore band. Cached per island. */
const grounds = new Map<string, Point[]>();
export function measuredGround(island: IslandDefinition): Point[] {
  const known = grounds.get(island.id);
  if (known) return known;
  const reach = Math.max(island.radiusX, island.radiusZ) + SHORE_BAND;
  const points: Point[] = [];
  for (let x = Math.ceil(island.center.x - reach); x <= island.center.x + reach; x += STEP) {
    for (let z = Math.ceil(island.center.z - reach); z <= island.center.z + reach; z += STEP) {
      if (planReach(island, x, z) <= 1) { points.push({ x, z }); continue; }
      if (pastRim(island, x, z) > SHORE_BAND) continue;
      if (terrainHeight(x, z) < 0 || !walkable(x, z)) continue;
      points.push({ x, z });
    }
  }
  grounds.set(island.id, points);
  return points;
}

/** What the rules and the old look draw on an island, as points: scatter, nodes, landmarks, the dressing's solids. */
export function standingThings(island: IslandDefinition): Point[] {
  const things: Point[] = scatterIsland(island, floraMixFor(island)).map(({ x, z }) => ({ x, z }));
  for (const node of NODES_BY_ISLAND[island.id] ?? []) things.push({ x: node.position.x, z: node.position.z });
  for (const landmark of island.landmarks) {
    const spot = spotPosition(island, landmark.spot);
    things.push(spot);
    const turn = -(landmark.bearing + island.rotation);
    for (const [x, z] of LANDMARK_FOOTPRINT[landmark.kind] ?? []) {
      things.push({ x: spot.x + x * Math.cos(turn) + z * Math.sin(turn), z: spot.z - x * Math.sin(turn) + z * Math.cos(turn) });
    }
  }
  for (const anchor of dressingAnchors(island)) things.push({ x: anchor.x, z: anchor.z });
  return things;
}

export interface Density {
  id: string;
  /** Square metres measured. */
  area: number;
  /** Things drawn on it per 100 square metres. */
  per100: number;
  /** Widest bare circle outside the open ground, metres across. */
  barePatch: number;
  /** Where that patch is, for a picture. */
  bareAt: Point;
}

/** The density of one island with the given undergrowth (the soft look's own things, as points). */
export function densityOf(island: IslandDefinition, undergrowth: readonly Point[]): Density {
  const ground = measuredGround(island);
  const things = [...standingThings(island), ...undergrowth];
  const cells = new Map<number, Point[]>();
  const key = (column: number, row: number): number => (column + 32768) * 65536 + (row + 32768);
  for (const thing of things) {
    const k = key(Math.floor(thing.x / CELL), Math.floor(thing.z / CELL));
    let list = cells.get(k);
    if (!list) cells.set(k, (list = []));
    list.push(thing);
  }
  const onGround = new Set(ground.map((point) => `${point.x},${point.z}`));
  let counted = 0;
  for (const thing of things) if (onGround.has(`${Math.round(thing.x)},${Math.round(thing.z)}`)) counted += 1;
  const open = keepOutCircles(island);
  let widest = 0;
  let bareAt: Point = { x: island.center.x, z: island.center.z };
  for (const point of ground) {
    if (open.some((circle) => Math.hypot(circle.x - point.x, circle.z - point.z) < circle.radius)) continue;
    // Nearest thing: look out ring by ring of cells until a ring cannot hold anything nearer.
    const column = Math.floor(point.x / CELL);
    const row = Math.floor(point.z / CELL);
    let nearest = Infinity;
    for (let ring = 0; ring < 12; ring += 1) {
      if (ring > 0 && (ring - 1) * CELL > nearest) break;
      for (let c = column - ring; c <= column + ring; c += 1) {
        for (let r = row - ring; r <= row + ring; r += 1) {
          if (Math.max(Math.abs(c - column), Math.abs(r - row)) !== ring) continue;
          for (const thing of cells.get(key(c, r)) ?? []) {
            const distance = Math.hypot(thing.x - point.x, thing.z - point.z);
            if (distance < nearest) nearest = distance;
          }
        }
      }
    }
    if (nearest > widest) { widest = nearest; bareAt = point; }
  }
  return {
    id: island.id,
    area: ground.length * STEP * STEP,
    per100: Math.round((counted / (ground.length * STEP * STEP)) * 100 * 100) / 100,
    barePatch: Math.round(Math.min(widest, 48) * 2 * 10) / 10,
    bareAt,
  };
}
