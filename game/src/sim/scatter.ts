/**
 * Where the trees, scrub, boulders, reeds and sedge stand. Seeded rules, the
 * same on every run, from the rules engine's own ground (`terrainHeight`).
 * Nothing is placed by hand, and nothing is placed where the game needs the
 * ground: the landing, the camp, landmarks, scavenge nodes and survivors.
 * Nothing stands in the thick bush (`walkable` in `sim/country.ts`): what the
 * rules hold solid and a player can use stands where a player can walk. The
 * dense forest of the bush is the look's alone.
 *
 * In the rules, not the look, because trees and rocks are solid (Luc's list,
 * line 1): the rules read where they stand (`sim/solids.ts`), and the look
 * draws them from the same placements (`look/scatter.ts` hands these on,
 * `look/props.ts` makes the meshes). No Three.js in here.
 */
import { CAMP_LANDMARK_KINDS, ISLANDS, NODES_BY_ISLAND, NPCS, NPC_IDS, spotPosition } from '../data/index.ts';
import { COUNTRY } from '../data/country.ts';
import { PUT_IN } from '../data/putin.ts';
import type { FloraMix, IslandDefinition, IslandId, IslandSpot, LandmarkKind, NodeId } from '../data/index.ts';
import { COUNTRY_BOX, groundOf, landingPath, placeShoreGap, shoreGap, walkable } from './country.ts';
import { isMarsh } from './lakes.ts';
import { anchorSolids, dressingAnchors, waterlines } from './solids.ts';
import { terrainHeight } from './world.ts';

export type { FloraMix } from '../data/index.ts';

export type FloraKind = 'spruce' | 'pine' | 'birch' | 'scrub' | 'boulder' | 'reed' | 'sedge';

/** How many meshes each kind has to pick from. */
export const VARIANTS: Record<FloraKind, number> = { spruce: 4, pine: 2, birch: 3, scrub: 2, boulder: 3, reed: 2, sedge: 2 };

export interface Placement {
  kind: FloraKind;
  variant: number;
  x: number;
  y: number;
  z: number;
  /** Turn about the vertical, radians. */
  yaw: number;
  scale: number;
}

/** Ground kept clear round each landmark, metres. */
export const LANDMARK_CLEARANCE: Record<LandmarkKind, number> = {
  lean_to: 4, campfire: 3.2, stump_bench: 3, cabin_roof: 5.5, birch_grove: 0, orchard_rows: 11.5, farmhouse: 9, boathouse: 8.5, dock: 4,
  steeple: 6.5, scrap_stack: 6.5, crane_arm: 4.5, reed_bed: 0, quarry_cut: 6, fire_tower: 5,
  radio_tower: 5, bedroll: 2, forge_hearth: 4,
  // The lore build's wild country (look/world/wilds.ts): each round what is drawn.
  beaver_dam: 6, beaver_lodge: 3.5, burn_snags: 0, struck_pine: 4, boom_logs: 7, blaze: 1.5, drying_rack: 3,
  bush_plane: 7.5, ranger_hut: 4, leaning_pine: 2.5, red_canoe: 3.5,
};

/**
 * Landmarks that are longer than a circle: more ground kept clear, as circles [x, z, radius] in the
 * landmark's own frame (x to its right, -z its front). The nave, the dock, the boathouse's slip, the
 * crane's boom and the quarry's benches.
 */
export const LANDMARK_FOOTPRINT: Partial<Record<LandmarkKind, [number, number, number][]>> = {
  steeple: [[0, -5, 6], [0, -11, 6]],
  dock: Array.from({ length: 8 }, (_, index): [number, number, number] => [0, 4 + index * 4, 3]),
  boathouse: [[-3.6, 7, 3], [-3.6, 12, 3], [-6.5, 0, 3]],
  crane_arm: [[0, -4, 3], [0, -8, 3]],
  quarry_cut: [-20, -10, 0, 10, 20].flatMap((x): [number, number, number][] => [[x, -13, 7], [x, -5, 7], [x, 3, 7]]),
  // The lore's long things, from their drawings (look/world/wilds.ts): the beaver dam's bowed 18 m, the struck pine's
  // torn half lying 9 m along its -x, the boom timbers chained 28 m along the bar.
  beaver_dam: [-8, -4, 0, 4, 8].map((x): [number, number, number] => [x, -Math.sin((x / 18 + 0.5) * Math.PI) * 2.6, 3]),
  struck_pine: [[-4, 0.6, 2.5], [-7.5, 1.6, 2.5]],
  boom_logs: [-12, -6, 0, 6, 12].map((x): [number, number, number] => [x, 1, 3]),
};

/** The way up from the landing is a lane: ground kept clear this far each side of it, metres. */
export const LANE_HALF_WIDTH = 4;
/** A camp is a clearing: nothing grows this close to its fire, metres. */
export const CAMP_CLEARING = 10;
/** Nor this close to anything that stands in the camp (its bench, its bed, its shelter), metres. */
export const CAMP_FURNITURE_CLEARING = 7;
/** How far past a place's rim the scatter looks for the water's edge, metres: a place on the mainland has a beach between. */
const SHORE_SEARCH = 40;

/**
 * How many boulders each place had as an island: the old valley's scatter (`git show 8b59613`), run and counted,
 * 297 in all. What a place is brought back to on the lake country.
 */
export const ISLAND_BOULDERS: Record<IslandId, number> = {
  home_knoll: 12, cabin_roofs: 10, birch_islet: 9, orchard_hill: 16, the_boathouse: 10, steeple_rock: 12, silo_twins: 23,
  pylon_line: 30, scrapyard_bar: 30, heron_marsh: 3, truss_bridge: 11, quarry_face: 35, fire_tower_ridge: 44, dam_crest: 6,
  // The lore's places (`scratch/map/lore/BUILD.md`, section 1), which had no island: Dad's Lean-To keeps the
  // count of the seat it took from The Beacon; The Cairn stands on a plan of 16 m of bare rock; the rest by their size.
  the_beacon: 8, dads_lean_to: 46, otter_rock: 4, fogbound: 8, wolf_sand: 6, whistle_rock: 3,
  // The five that came with the carries (wave 7), by their size and their ground: a granite shelf, a burn on a
  // hillside, a gravel bar, a reedy bay, a tarn's edge.
  supper_rock: 6, blue_burn: 8, boom_bay: 5, plane_bay: 4, leaning_pine: 5,
};
/** No boulder this close to a trunk or to another boulder, metres between middles: room to walk up to each. */
const BOULDER_ROOM = 2.2;
/** Gathering's grid, and half the box a wild thing fills on it at the most: a boulder's body at its biggest and the reach past it. */
const CROWD_CELL = 4;
const CROWD_HALF = 2.6;

const MAXIMUM_TREES = 260;
const TREE_SPACING = 3.1;
/**
 * No trunk this close to a crag's rock, metres from the rock's edge: room for a walker to stand between the two and
 * be offered the tree. On the plans of the tall places (the Beacon's is 0.95 ha, its island was 5.2) crags and trees
 * share the ground, and a spruce 1.6 m from a crag could not be used: the crag was always the nearer thing.
 */
const CRAG_TREE_GAP = 2.5;

/** Small deterministic generator, 0 to 1 (the one B2's builder uses). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable number from text, for seeding by id. */
export function hashText(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  return hash >>> 0;
}

interface Circle { x: number; z: number; radius: number }

// Wild resource IDs depend on the seeded rejection sequence. Keep each moved
// node's original island-local clearing. A single extra rejection can renumber
// all the trees that follow it in a save.
const ORIGINAL_CLEARINGS: Partial<Record<NodeId, IslandSpot>> = {
  'home_knoll.driftwood_pile.1': { along: -0.5, across: -0.55 },
  'cabin_roofs.driftwood_pile.1': { along: 0.6, across: 0.35 },
  'birch_islet.driftwood_pile.1': { along: -0.65, across: 0.3 },
  'orchard_hill.driftwood_pile.1': { along: 0.72, across: 0.3 },
  'the_boathouse.driftwood_pile.1': { along: -0.7, across: 0.1 },
  'heron_marsh.driftwood_pile.1': { along: -0.7, across: 0.05 },
  'supper_rock.driftwood_pile.1': { along: -0.45, across: 0.6 },
  'silo_twins.driftwood_pile.1': { along: 0.55, across: 0.3 },
  'blue_burn.driftwood_pile.1': { along: -0.45, across: 0.65 },
  'steeple_rock.driftwood_pile.1': { along: -0.3, across: 0.7 },
  'pylon_line.driftwood_pile.1': { along: -0.75, across: -0.2 },
  'scrapyard_bar.driftwood_pile.1': { along: 0.55, across: 0.45 },
  'truss_bridge.driftwood_pile.1': { along: 0.1, across: 0.7 },
  'dam_crest.driftwood_pile.1': { along: -0.6, across: 0.2 },
  'otter_rock.driftwood_pile.1': { along: 0.0, across: 0.65 },
  'plane_bay.driftwood_pile.1': { along: 0.6, across: 0.05 },
  'fogbound.driftwood_pile.1': { along: 0.3, across: 0.6 },
  'wolf_sand.driftwood_pile.1': { along: 0.2, across: 0.65 },
  'dads_lean_to.driftwood_pile.1': { along: 0.3, across: 0.7 },
  'cabin_roofs.attic_chest': { along: -0.3, across: -0.2 },
  'home_knoll.fishing_spot.1': { along: 0.32, across: -0.84 },
  'the_boathouse.fishing_spot.1': { along: -0.6, across: 0.66 },
  'heron_marsh.fishing_spot.1': { along: -0.75, across: -0.4 },
  'heron_marsh.fishing_spot.2': { along: -0.6, across: 0.62 },
  'silo_twins.fishing_spot.1': { along: 0.75, across: -0.3 },
  'pylon_line.fishing_spot.1': { along: 0.82, across: -0.3 },
  'boom_bay.fishing_spot.1': { along: -0.75, across: 0.55 },
  'otter_rock.fishing_spot.1': { along: 0.7, across: 0.45 },
  'otter_rock.fishing_spot.2': { along: -0.72, across: 0.4 },
  'quarry_face.machinery.1': { along: 0.55, across: 0 },
  'quarry_face.fishing_spot.1': { along: 0.8, across: -0.2 },
  'fire_tower_ridge.fishing_spot.1': { along: -0.86, across: 0.12 },
  'home_knoll.cattail_stand.1': { along: -0.72, across: -0.2 },
  'home_knoll.cattail_stand.2': { along: -0.65, across: 0.35 },
  'cabin_roofs.cattail_stand.1': { along: -0.7, across: -0.25 },
  'birch_islet.cattail_stand.1': { along: -0.55, across: -0.5 },
  'orchard_hill.cattail_stand.1': { along: 0.6, across: 0.5 },
  'the_boathouse.cattail_stand.1': { along: -0.6, across: 0.45 },
  'the_boathouse.cattail_stand.2': { along: 0.35, across: 0.6 },
  'heron_marsh.cattail_stand.1': { along: -0.5, across: 0.2 },
  'heron_marsh.cattail_stand.2': { along: -0.3, across: -0.35 },
  'heron_marsh.cattail_stand.3': { along: 0.1, across: 0.45 },
  'heron_marsh.cattail_stand.4': { along: 0.4, across: -0.1 },
  'heron_marsh.cattail_stand.5': { along: 0.55, across: 0.4 },
  'steeple_rock.cattail_stand.1': { along: -0.65, across: 0.4 },
  'plane_bay.cattail_stand.1': { along: 0.55, across: 0.55 },
  'plane_bay.cattail_stand.2': { along: -0.75, across: 0.45 },
  'fogbound.cattail_stand.1': { along: -0.6, across: 0.55 },
  'wolf_sand.cattail_stand.1': { along: -0.6, across: 0.5 },
  'the_boathouse.boat_wreck.1': { along: -0.5, across: -0.45 },
  'the_boathouse.boat_wreck.2': { along: 0.65, across: 0.3 },
  'heron_marsh.boat_wreck.1': { along: 0.6, across: -0.4 },
  'scrapyard_bar.boat_wreck.1': { along: 0.2, across: 0.7 },
  'fire_tower_ridge.mushroom_log.1': { along: -0.7, across: -0.15 },
  'dads_lean_to.mushroom_log.1': { along: 0.35, across: 0.35 },
};

/** The ground the game needs clear on an island. */
export function keepOutCircles(island: IslandDefinition): Circle[] {
  const circles: Circle[] = [];
  const landing = landingPath(island, 1);
  // The beach, and a lane from it toward the middle of the island.
  for (const share of [1, 0.88, 0.76]) {
    const point = landingPath(island, share);
    circles.push({ x: point.x, z: point.z, radius: 7 });
  }
  circles.push({ x: landing.x, z: landing.z, radius: 9 });
  // The way up: from the landing's shore to the camp's fire, or to the middle of a place with no camp. A place on the
  // mainland stands back from its beach, and nobody pushes through spruce to reach their own fire.
  const end = island.camp ? spotPosition(island, island.camp.spot) : landingPath(island, 0);
  const way = Math.hypot(end.x - landing.x, end.z - landing.z);
  for (let travelled = 0; travelled < way; travelled += LANE_HALF_WIDTH * 0.75) {
    const share = travelled / way;
    circles.push({ x: landing.x + (end.x - landing.x) * share, z: landing.z + (end.z - landing.z) * share, radius: LANE_HALF_WIDTH });
  }
  // And its very end: the row above stops short of it by up to a step.
  circles.push({ x: end.x, z: end.z, radius: LANE_HALF_WIDTH });
  // A camp is a clearing: the trees stand round it.
  if (island.camp) {
    const camp = spotPosition(island, island.camp.spot);
    circles.push({ x: camp.x, z: camp.z, radius: CAMP_CLEARING });
    for (const landmark of island.landmarks) {
      if (!CAMP_LANDMARK_KINDS.includes(landmark.kind)) continue;
      const spot = spotPosition(island, landmark.spot);
      circles.push({ x: spot.x, z: spot.z, radius: CAMP_FURNITURE_CLEARING });
    }
  }
  for (const landmark of island.landmarks) {
    const radius = LANDMARK_CLEARANCE[landmark.kind];
    if (radius <= 0) continue;
    const spot = spotPosition(island, landmark.spot);
    circles.push({ x: spot.x, z: spot.z, radius });
  }
  for (const landmark of island.landmarks) {
    const spot = spotPosition(island, landmark.spot);
    // The world view's turn: a landmark's own x and z, on the island.
    const turn = -(landmark.bearing + island.rotation);
    for (const [x, z, radius] of LANDMARK_FOOTPRINT[landmark.kind] ?? []) {
      circles.push({ x: spot.x + x * Math.cos(turn) + z * Math.sin(turn), z: spot.z - x * Math.sin(turn) + z * Math.cos(turn), radius });
    }
  }
  for (const node of NODES_BY_ISLAND[island.id] ?? []) {
    const original = ORIGINAL_CLEARINGS[node.id];
    const spot = original ? spotPosition(island, original) : node.position;
    circles.push({ x: spot.x, z: spot.z, radius: 2.4 });
  }
  for (const npcId of NPC_IDS) {
    if (NPCS[npcId].islandId !== island.id) continue;
    // Preserve the clearing used by older saves, even though Dad’s memory is now at the fire.
    const spot = spotPosition(island, npcId === 'dad' ? { along: 0.25, across: 0.30 } : NPCS[npcId].spot);
    circles.push({ x: spot.x, z: spot.z, radius: 3 });
  }
  return circles;
}

const inside = (circles: Circle[], x: number, z: number, margin = 0): boolean =>
  circles.some((circle) => Math.hypot(circle.x - x, circle.z - z) < circle.radius + margin);

/** Dry land of an island, in hectares (the ellipse; close enough for a density). */
export function islandHectares(island: IslandDefinition): number {
  return groundOf(island).hectares;
}

/** Length of an island's shoreline, metres (Ramanujan's ellipse). */
export function shoreLength(island: IslandDefinition): number {
  return groundOf(island).shoreMetres;
}

function pickTree(mix: FloraMix, roll: number): 'spruce' | 'pine' | 'birch' {
  const total = mix.spruce + mix.pine + mix.birch;
  const value = roll * total;
  if (value < mix.spruce) return 'spruce';
  return value < mix.spruce + mix.pine ? 'pine' : 'birch';
}

/** Every plant and stone on one island. Same island and mix in, same list out. */
export function scatterIsland(island: IslandDefinition, mix: FloraMix): Placement[] {
  const random = seededRandom(hashText(island.id));
  const circles = keepOutCircles(island);
  const placements: Placement[] = [];
  const place = (kind: FloraKind, x: number, z: number, scale: number): void => {
    placements.push({ kind, variant: Math.floor(random() * VARIANTS[kind]), x, y: terrainHeight(x, z), z, yaw: random() * Math.PI * 2, scale });
  };
  /** A random point inside the shoreline, as an island spot. */
  const landPoint = (): { x: number; z: number } => {
    const angle = random() * Math.PI * 2;
    const reach = Math.sqrt(random()) * 0.97;
    return spotPosition(island, { along: Math.cos(angle) * reach, across: Math.sin(angle) * reach });
  };

  // Trees: off the beach and the camp, never crowding each other.
  const hectares = islandHectares(island);
  const treeCount = Math.min(MAXIMUM_TREES, Math.round(hectares * mix.treesPerHectare));
  const trunks: { x: number; z: number }[] = [];
  // The crags are the dressing's own (`dressingAnchors` reads the island and the keep-out circles, never this list).
  const crags = dressingAnchors(island).filter((anchor) => anchor.kind === 'crag').flatMap((anchor) => anchorSolids(anchor, island.id));
  const byCrag = (x: number, z: number): boolean => crags.some((rock) => Math.hypot(rock.x - x, rock.z - z) < rock.radius + CRAG_TREE_GAP);
  for (let attempt = 0; trunks.length < treeCount && attempt < treeCount * 30; attempt += 1) {
    const point = landPoint();
    const kind = pickTree(mix, random());
    const height = terrainHeight(point.x, point.z);
    // Birch likes the low ground near the water; spruce and pine want to be clear of it.
    if (kind === 'birch' ? height < 0.6 : height < 1.1) continue;
    if (inside(circles, point.x, point.z) || byCrag(point.x, point.z)) continue;
    if (trunks.some((trunk) => Math.hypot(trunk.x - point.x, trunk.z - point.z) < TREE_SPACING)) continue;
    trunks.push(point);
    place(kind, point.x, point.z, 0.85 + random() * 0.35);
  }

  // Low scrub between them.
  const scrubCount = Math.min(160, Math.round(hectares * mix.scrubPerHectare));
  for (let attempt = 0, placed = 0; placed < scrubCount && attempt < scrubCount * 20; attempt += 1) {
    const point = landPoint();
    if (terrainHeight(point.x, point.z) < 0.5 || inside(circles, point.x, point.z)) continue;
    if (trunks.some((trunk) => Math.hypot(trunk.x - point.x, trunk.z - point.z) < 1.4)) continue;
    place('scrub', point.x, point.z, 0.8 + random() * 0.5);
    placed += 1;
  }

  // The shoreline: boulders at the water's edge, reeds just outside it, sedge just inside.
  const shore = shoreLength(island) / 100;
  // A place's rim is not a shore any more: the water's edge is found on the ground itself, outward from the rim along
  // the line from the middle. `nearest` and `farthest` are metres past the waterline (below 0: inland of it). A side
  // of the place with no water within reach has no shore, and nothing of the shore's is placed there.
  const ring = (kind: FloraKind, perShore: number, nearest: number, farthest: number, lowest: number, highest: number, scaleSpread: number): void => {
    const count = Math.min(220, Math.round(shore * perShore));
    for (let index = 0; index < count; index += 1) {
      const angle = ((index + random()) / count) * Math.PI * 2;
      const past = nearest + random() * (farthest - nearest);
      const rim = spotPosition(island, { along: Math.cos(angle), across: Math.sin(angle) });
      const span = Math.hypot(rim.x - island.center.x, rim.z - island.center.z) || 1;
      const outX = (rim.x - island.center.x) / span;
      const outZ = (rim.z - island.center.z) / span;
      let dry = 0;
      let wet = -1;
      for (let travelled = 0; travelled <= SHORE_SEARCH; travelled += 2) {
        if (terrainHeight(rim.x + outX * travelled, rim.z + outZ * travelled) < 0) { wet = travelled; break; }
        dry = travelled;
      }
      if (wet < 0) continue;
      for (let round = 0; round < 8; round += 1) {
        const middle = (dry + wet) / 2;
        if (terrainHeight(rim.x + outX * middle, rim.z + outZ * middle) < 0) wet = middle; else dry = middle;
      }
      const point = { x: rim.x + outX * (wet + past), z: rim.z + outZ * (wet + past) };
      const height = terrainHeight(point.x, point.z);
      if (height < lowest || height > highest || inside(circles, point.x, point.z, 1)) continue;
      // Not in the thick bush, where the bush comes down to the water: nobody could reach it. The three numbers it
      // would have drawn are drawn anyway, so every placement after it stands where it did.
      if (!walkable(point.x, point.z)) { random(); random(); random(); continue; }
      place(kind, point.x, point.z, 1 - scaleSpread / 2 + random() * scaleSpread);
    }
  };
  // The old shares of an island's radius, in metres on an island 50 m across its half: boulders astride the waterline,
  // reeds just out in the shallows, sedge a few steps up the beach.
  ring('boulder', mix.bouldersPerShore, -1.2, 0.6, -0.35, 0.9, 0.7);
  ring('reed', mix.reedsPerShore, 0.2, 2, -0.9, 0.2, 0.4);
  ring('sedge', mix.sedgePerShore, -5, -1, 0.3, 3, 0.4);

  // Stone. An island had a shore all round and a boulder ring on it; a place on the mainland has water on one side,
  // so the ring above finds a few (53 over the 15 places, where the islands had 297), and a boulder is stone: the
  // first knife is made of stones. So each place is brought to about what it had as an island (`ISLAND_BOULDERS`):
  // by turns up the beach from its own found waterline (8 m inland of it to astride it) and on its dry ground in
  // the outer part of its plan. Never in a clearing, on the way up from the landing or by a spot (`circles`), never
  // against a crag, and `BOULDER_ROOM` from every trunk and every other boulder, so each can be walked up to and
  // used. They come last in the list: every placement before them keeps its place and its id.
  const stones = placements.filter((placement) => placement.kind === 'boulder').map(({ x, z }) => ({ x, z }));
  // Gathering asks one 4 m cell of a grid for what is in reach and wants no more than three things in it
  // (`sim/gathering.ts`): a thing lies in every cell its body and its reach touch. The same count is kept here, with
  // a box no smaller than gathering's for any thing (`CROWD_HALF`), and a boulder that would be a fourth is not placed.
  const crowd = new Map<string, number>();
  const cellsOf = (x: number, z: number, half: number): string[] => {
    const cells: string[] = [];
    for (let column = Math.floor((x - half) / CROWD_CELL); column <= Math.floor((x + half) / CROWD_CELL); column += 1) {
      for (let row = Math.floor((z - half) / CROWD_CELL); row <= Math.floor((z + half) / CROWD_CELL); row += 1) cells.push(`${column},${row}`);
    }
    return cells;
  };
  const crowded = (x: number, z: number, half: number): void => { for (const cell of cellsOf(x, z, half)) crowd.set(cell, (crowd.get(cell) ?? 0) + 1); };
  for (const trunk of trunks) crowded(trunk.x, trunk.z, CROWD_HALF);
  for (const stone of stones) crowded(stone.x, stone.z, CROWD_HALF);
  for (const anchor of dressingAnchors(island)) if (anchor.kind === 'crag') crowded(anchor.x, anchor.z, CROWD_HALF * 2);
  const shores = waterlines(island);
  const wanted = ISLAND_BOULDERS[island.id];
  for (let attempt = 0; stones.length < wanted && attempt < wanted * 40; attempt += 1) {
    let point: { x: number; z: number };
    if (attempt % 2 === 0 && shores.length > 0) {
      const found = shores[Math.floor(random() * shores.length)];
      const past = -8 + random() * 8.6;
      point = { x: found.x + found.outX * past, z: found.z + found.outZ * past };
    } else {
      const angle = random() * Math.PI * 2;
      const reach = 0.6 + random() * 0.38;
      point = spotPosition(island, { along: Math.cos(angle) * reach, across: Math.sin(angle) * reach });
    }
    if (terrainHeight(point.x, point.z) < -0.35 || !walkable(point.x, point.z)) continue;
    if (inside(circles, point.x, point.z, 1) || byCrag(point.x, point.z)) continue;
    if (trunks.some((trunk) => Math.hypot(trunk.x - point.x, trunk.z - point.z) < BOULDER_ROOM)) continue;
    if (stones.some((stone) => Math.hypot(stone.x - point.x, stone.z - point.z) < BOULDER_ROOM)) continue;
    if (cellsOf(point.x, point.z, CROWD_HALF).some((cell) => (crowd.get(cell) ?? 0) >= 3)) continue;
    crowded(point.x, point.z, CROWD_HALF);
    stones.push(point);
    place('boulder', point.x, point.z, 0.65 + random() * 0.7);
  }
  // Give the lean-to a gap in the trees as seen from Dad's canoe. Do this after the
  // seeded draws so every gathered tree and stone keeps its index in existing saves.
  const shelter = island.id === 'home_knoll' && island.landmarks.find((item) => item.kind === 'lean_to');
  if (shelter) {
    const lean = spotPosition(island, shelter.spot);
    const angle = Math.atan2(lean.x - PUT_IN.knee.x, lean.z - PUT_IN.knee.z);
    const dx = Math.sin(angle), dz = Math.cos(angle);
    for (const tree of placements) {
      if (tree.kind !== 'pine' && tree.kind !== 'birch' && tree.kind !== 'spruce') continue;
      const depth = (lean.x - tree.x) * dx + (lean.z - tree.z) * dz;
      const side = (tree.x - lean.x) * dz - (tree.z - lean.z) * dx;
      if (depth <= 0 || depth > 12 || Math.abs(side) > 2.4) continue;
      const x = lean.x - dx * depth - dz * TREE_SPACING, z = lean.z - dz * depth + dx * TREE_SPACING;
      const y = terrainHeight(x, z);
      if (!walkable(x, z) || y < 1.1 || inside(circles, x, z) || byCrag(x, z)) continue;
      if (placements.some((other) => other !== tree && Math.hypot(x - other.x, z - other.z) < TREE_SPACING)) continue;
      Object.assign(tree, { x, z, y });
    }
  }
  return placements;
}

// --- The marsh shores of the mainland -------------------------------------------

/** The marsh scatter's tiles, metres a side: the look asks for the tiles near the eye. */
export const MARSH_TILE = 64;
/** Metres between the points tried on a tile, each moved up to half of it at random. */
const MARSH_STEP = 3;
/** Reeds stand in the water this far out from a marsh shore, metres. */
const REED_REACH = 4;
/** Sedge grows on marsh ground this far up from the water, metres. */
const SEDGE_REACH = 12;
/** Round a place its own scatter has the shore (reeds, sedge, boulders): the marsh scatter keeps this far off its plan. */
const MARSH_PLACE_GAP = 12;

/**
 * Reeds and sedge on the lake country's marsh shores outside the places (`isMarsh` in `sim/lakes.ts`): reeds in the
 * shallows off a marsh, sedge on the marsh ground up from them. Neither is solid (`placementSolids`), so this is for
 * the look to draw, tile by tile, the same on every machine: tile `column`, `row` counts `MARSH_TILE` metres from the
 * country box's north-west corner. Never in the thick bush, never on or by a place's plan.
 */
export function marshScatter(column: number, row: number): Placement[] {
  const random = seededRandom(hashText(`marsh.${column}.${row}`));
  const westX = COUNTRY_BOX.westX + column * MARSH_TILE;
  const northZ = COUNTRY_BOX.northZ + row * MARSH_TILE;
  const placements: Placement[] = [];
  for (let offsetZ = 0; offsetZ < MARSH_TILE; offsetZ += MARSH_STEP) {
    for (let offsetX = 0; offsetX < MARSH_TILE; offsetX += MARSH_STEP) {
      // Every point draws the same five numbers, used or not: a point's plant never moves because another's did.
      const x = westX + offsetX + (random() - 0.5) * MARSH_STEP;
      const z = northZ + offsetZ + (random() - 0.5) * MARSH_STEP;
      const keep = random();
      const variant = random();
      const turn = random();
      const shore = shoreGap(x, z);
      if (shore < -REED_REACH || shore > SEDGE_REACH || !walkable(x, z)) continue;
      if (ISLANDS.some((island) => placeShoreGap(island.id, x, z) > -MARSH_PLACE_GAP)) continue;
      let kind: 'reed' | 'sedge';
      if (shore < 0) {
        // In the shallows: reeds where the shore just up from here is marsh.
        if (keep > 0.85) continue;
        const marsh = [[4, 0], [-4, 0], [0, 4], [0, -4]].some(([stepX, stepZ]) => isMarsh(COUNTRY, x + stepX * (1 - shore / 2), z + stepZ * (1 - shore / 2)));
        if (!marsh) continue;
        kind = 'reed';
      } else {
        if (keep > 0.25 || !isMarsh(COUNTRY, x, z)) continue;
        kind = 'sedge';
      }
      placements.push({ kind, variant: Math.floor(variant * VARIANTS[kind]), x, y: terrainHeight(x, z), z, yaw: turn * Math.PI * 2, scale: 0.8 + ((keep * 9.7) % 1) * 0.4 });
    }
  }
  return placements;
}
