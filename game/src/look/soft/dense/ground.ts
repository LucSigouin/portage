/**
 * What one island's ground holds for the undergrowth to grow round: the open ground the game keeps clear, the things
 * the player gathers (nodes, the scatter's trees and boulders), the solids the rules stop a walker at, and the rule
 * every placement passes (`admit`). Pure and seeded: built from the island's data alone.
 */
import { NODES_BY_ISLAND, spotPosition } from '../../../data/index.ts';
import type { IslandDefinition } from '../../../data/index.ts';
import { floraMixFor } from '../../../data/flora.ts';
import { anchorSolids, bodyBlocked, dressingAnchors, keepOutCircles, scatterIsland, terrainHeight } from '../../../sim/index.ts';
import type { Placement } from '../../../sim/index.ts';
import { CAMP_CLEARING, LANDMARK_CLEARANCE } from '../../../sim/scatter.ts';
import { landingPath } from '../../../sim/country.ts';
import { placementSolids } from '../../../sim/solids.ts';
import { walkable } from '../../../sim/country.ts';
import { KINDS, LOW, STEP_OVER } from './kinds.ts';
import type { DensePlacement } from './kinds.ts';

export interface Circle { x: number; z: number; radius: number }

/** Metres round a node, and past a boulder's own edge, where only low cover grows, so the thing reads from 10 m. */
export const NODE_LOW_RING = 4.5;
export const BOULDER_LOW_RING = 1.2;
/**
 * On the open ground (`keepOutCircles`) only a short tuft or moss may lie, and not on the trodden middle of the way up
 * (`LANE_CORE` metres either side of its line), by a camp's fire, near a landmark (`LANDMARK_CORE` of its clearance),
 * or in anything solid: so a path reads as a path and a landing as open, but not as mown lawn.
 */
export const LANE_CORE = 1.6;
export const FIRE_CLEAR = 3.5;
export const LANDMARK_CORE = 0.7;
const OPEN_KINDS: ReadonlySet<string> = new Set(['tuft', 'moss']);

/** Metres round a node where nothing at all grows (the game's own keep-out circle). */
export const NODE_BARE = 2.4;

const CELL = 4;
const key = (column: number, row: number): number => (column + 32768) * 65536 + (row + 32768);

/** A coarse grid of circles, for "is a point in one" and "how far to the nearest edge". */
class CircleGrid {
  private readonly cells = new Map<number, Circle[]>();
  constructor(circles: readonly Circle[], margin: number) {
    for (const circle of circles) {
      const reach = circle.radius + margin;
      for (let column = Math.floor((circle.x - reach) / CELL); column <= Math.floor((circle.x + reach) / CELL); column += 1) {
        for (let row = Math.floor((circle.z - reach) / CELL); row <= Math.floor((circle.z + reach) / CELL); row += 1) {
          const k = key(column, row);
          let list = this.cells.get(k);
          if (!list) this.cells.set(k, (list = []));
          list.push(circle);
        }
      }
    }
  }
  /** Least of (distance to the middle less the radius) over circles filed near the point: below 0 inside one. */
  edge(x: number, z: number): number {
    let least = Infinity;
    for (const circle of this.cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
      const gap = Math.hypot(circle.x - x, circle.z - z) - circle.radius;
      if (gap < least) least = gap;
    }
    return least;
  }
}

export interface IslandGround {
  island: IslandDefinition;
  scatter: Placement[];
  /** The scatter's trees and boulders as the rules' solid circles. */
  trunks: (Circle & { kind: 'spruce' | 'pine' | 'birch' })[];
  boulders: Circle[];
  crags: Circle[];
  camp: { x: number; z: number } | null;
  /** Open ground: the keep-out circles, the camp's own clearing apart. */
  open: CircleGrid;
  campRing: Circle | null;
  /** The way up, landing to camp (or middle): its line. */
  lane: { ax: number; az: number; bx: number; bz: number };
  /** Ground bare even of tufts: round fires, and the cores of landmarks' clearances. */
  bare: Circle[];
  /** Things gathered: nodes (their low ring) and boulders (theirs). */
  nodes: CircleGrid;
  boulderRings: CircleGrid;
  /** Solids, for "thicker by a rock or a trunk". */
  solids: CircleGrid;
  height(x: number, z: number): number;
}

export function islandGround(island: IslandDefinition): IslandGround {
  const scatter = scatterIsland(island, floraMixFor(island));
  const trunks: IslandGround['trunks'] = [];
  const boulders: Circle[] = [];
  for (const placement of scatter) {
    for (const solid of placementSolids(island.id, placement)) {
      if (placement.kind === 'boulder') boulders.push({ x: solid.x, z: solid.z, radius: solid.radius });
      else if (placement.kind === 'spruce' || placement.kind === 'pine' || placement.kind === 'birch') trunks.push({ x: solid.x, z: solid.z, radius: solid.radius, kind: placement.kind });
    }
  }
  const crags = dressingAnchors(island).filter((anchor) => anchor.kind === 'crag').flatMap((anchor) => anchorSolids(anchor, island.id)).map(({ x, z, radius }) => ({ x, z, radius }));
  const camp = island.camp ? spotPosition(island, island.camp.spot) : null;
  const isRing = (circle: Circle): boolean => camp !== null && circle.x === camp.x && circle.z === camp.z && circle.radius === CAMP_CLEARING;
  const keepOut = keepOutCircles(island);
  const nodes = (NODES_BY_ISLAND[island.id] ?? []).map((node) => ({ x: node.position.x, z: node.position.z, radius: 0 }));
  const heights = new Map<number, number>();
  const landing = landingPath(island, 1);
  const end = camp ?? landingPath(island, 0);
  const bare: Circle[] = [];
  for (const landmark of island.landmarks) {
    const spot = spotPosition(island, landmark.spot);
    if (landmark.kind === 'campfire' || landmark.kind === 'forge_hearth') bare.push({ x: spot.x, z: spot.z, radius: FIRE_CLEAR });
    const clearance = LANDMARK_CLEARANCE[landmark.kind] * LANDMARK_CORE;
    if (clearance > 0) bare.push({ x: spot.x, z: spot.z, radius: clearance });
  }
  return {
    lane: { ax: landing.x, az: landing.z, bx: end.x, bz: end.z }, bare,
    island, scatter, trunks, boulders, crags, camp,
    open: new CircleGrid(keepOut.filter((circle) => !isRing(circle)), 1),
    campRing: camp ? { x: camp.x, z: camp.z, radius: CAMP_CLEARING } : null,
    nodes: new CircleGrid(nodes, NODE_LOW_RING),
    boulderRings: new CircleGrid(boulders, BOULDER_LOW_RING),
    solids: new CircleGrid([...trunks, ...boulders, ...crags], 3),
    height(x: number, z: number): number {
      const k = Math.round(x * 4) * 100003 + Math.round(z * 4);
      let known = heights.get(k);
      if (known === undefined) heights.set(k, (known = terrainHeight(x, z)));
      return known;
    },
  };
}

/** Metres from a point to the way up's line. */
export function laneGap(ground: IslandGround, x: number, z: number): number {
  const { ax, az, bx, bz } = ground.lane;
  const length2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
  const share = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / length2));
  return Math.hypot(x - (ax + (bx - ax) * share), z - (az + (bz - az) * share));
}

/** True when the rules already stop a walker here: the thick bush, or inside a solid. */
export function blockedHere(x: number, z: number): boolean {
  return !walkable(x, z) || bodyBlocked(x, z, 0.02);
}

/** Why a placement is refused, or null when it may stand. Every placement of the undergrowth passes this. */
export function refusal(ground: IslandGround, placement: DensePlacement): string | null {
  const { kind, x, z } = placement;
  const spec = KINDS[kind];
  const lowKind = spec.tallest * placement.scale <= LOW;
  const inCampRing = ground.campRing !== null && Math.hypot(ground.campRing.x - x, ground.campRing.z - z) < ground.campRing.radius;
  if (ground.open.edge(x, z) < 0) {
    if (!OPEN_KINDS.has(kind)) return 'open ground';
    if (laneGap(ground, x, z) < LANE_CORE) return 'the trodden way up';
    if (ground.bare.some((circle) => Math.hypot(circle.x - x, circle.z - z) < circle.radius)) return 'by a fire or a landmark';
    if (bodyBlocked(x, z, 0.05)) return 'in a solid';
  }
  if (inCampRing && !(kind === 'grass' || kind === 'flowers' || kind === 'fern' || kind === 'moss' || kind === 'tuft')) return 'camp ring: ankle-deep cover only';
  const node = ground.nodes.edge(x, z);
  if (node < NODE_BARE) return 'on a node';
  // What sticks up above the ground (or the water) where it stands.
  const groundHeight = Math.max(ground.height(x, z), kind === 'lily' ? -9 : 0);
  const shown = placement.y + spec.tallest * placement.scale - groundHeight;
  if ((node < NODE_LOW_RING || ground.boulderRings.edge(x, z) < BOULDER_LOW_RING) && shown > LOW && !lowKind) return 'would hide a thing gathered';
  if (spec.hard && shown > STEP_OVER + 1e-6 && !blockedHere(x, z)) return 'hard and tall where a walker passes';
  return null;
}
