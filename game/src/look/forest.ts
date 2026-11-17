/**
 * The forest: conifers over all the dry land, two draw calls a pass however many trees (stage 4, builder 4c).
 *
 * Every tree belongs to one ground tile (`ground.ts`, 200 m). Tiles within `FOREST_NEAR` of the eye draw full trees
 * (the shore stands' two cones, 28 triangles); every other tile draws each tree as a three-sided spire (3 triangles).
 * - The full trees are one instanced mesh, refilled with the near tiles' trees when the set of near tiles changes
 *   (the eye crosses a tile's 650 m line: every 200 m of travel at most).
 * - The spires are one instanced mesh of every tree, built once; a near tile's spires are folded to nothing (a zero
 *   matrix), and only that tile's stretch of the buffer goes to the graphics card again.
 *
 * Where the trees stand:
 * - The shore band (`SHORE_FOREST_BAND`, 6 to 58 m from the water) keeps the shore stands' trees, drawn by the same
 *   rule and the same random sequence (`props.ts` `buildShoreForest` before stage 4), so the shore looks as it did.
 * - Past the band, the thick bush: a canopy, trees closer and broader (`CANOPY`), crowns meeting.
 * - None in a place (`placeAt`); the shore band on ground over a metre, the canopy down to the waterline (`CANOPY_LOWEST`).
 * The bush is asked of a function: today `shoreGap - BUSH_BAND`, the stand-in until builder 4a's `bushEdge`
 * (`sim/country.ts` on branch map-s4rules) is merged; then pass `bushEdge` and its trails stay clear by themselves.
 */
import * as THREE from 'three';
import { KIND } from './b2/detail.js';
import { Builder } from './b2/geo.js';
import { PAL, inkMaterial } from './b2/palette.js';
import { COUNTRY } from '../data/country.ts';
import { bushEdge, COUNTRY_BOX, placeAt, shoreGap } from '../sim/country.ts';
import { trailDistance } from '../sim/lakes.ts';
import { terrainHeight } from '../sim/index.ts';
import { GROUND_BOX, TILE_COLUMNS, TILE_ROWS, TILE_SIZE, tileDistance } from './ground.ts';
import { seededRandom } from './scatter.ts';

/** Tiles nearer than this draw full trees, metres from the eye to the tile's square. */
export const FOREST_NEAR = 650;
/** The shore band's trees: as the shore stands had them. */
/**
 * The canopy stands on ground at least this high, metres over the water: dry ground, down to the waterline. At a divide
 * the bush comes to the water, so the trees do too: where a walker is stopped, there is forest to see (map-divide;
 * it was 0.4 m, and half the low bush shore at the divides showed open beach).
 */
export const CANOPY_LOWEST = 0.05;
export const SHORE_FOREST_BAND = { from: 6, to: 58 } as const;
/** Metres either side of a portage trail's line the shore band leaves bare (the worn ribbon is about 1.25 m wide). */
const TRAIL_CLEAR = 3;
const SHORE_FOREST_SPACING = 11;
const SHORE_FOREST_CHUNK = 320;
/** The thick bush, as a canopy: one tree in each cell of this many metres, at this scale. */
export const CANOPY = { spacing: 9, scale: { least: 1.3, most: 2.1 } } as const;
/**
 * The bush's waterline: where the thick bush meets the water (a divide, a shore with no band), the first metres are a
 * fringe of young spruce, closer and smaller than the canopy, so the water's edge reads as no landing, not open beach.
 * `reach` metres from the water (`shoreGap`), one tree a cell of `spacing` metres, at this scale.
 */
export const BUSH_FRINGE = { reach: 8, spacing: 4.5, scale: { least: 0.6, most: 1.1 } } as const;
/** The stand-in for builder 4a's thick bush band: ground farther than this from the water is bush. */
export const BUSH_BAND_STAND_IN = 40;
/** Triangles of one tree, near and far: `forestGeometry` builds them, the forest test holds them. */
export const TREE_TRIANGLES = { near: 28, far: 3 } as const;

export interface ForestTree { x: number; y: number; z: number; yaw: number; scale: number; canopy: boolean }

/** Metres into the thick bush at a point, above 0 inside it: builder 4a's `bushEdge`, or the stand-in. */
export type BushAt = (x: number, z: number) => number;
export const bushStandIn: BushAt = (x, z) => shoreGap(x, z) - BUSH_BAND_STAND_IN;

/** Which ground tile a point is on, or -1 outside the tiles. */
export function tileIndexAt(x: number, z: number): number {
  const column = Math.floor((x - GROUND_BOX.westX) / TILE_SIZE);
  const row = Math.floor((z - GROUND_BOX.northZ) / TILE_SIZE);
  return column < 0 || row < 0 || column >= TILE_COLUMNS || row >= TILE_ROWS ? -1 : row * TILE_COLUMNS + column;
}

/**
 * Every tree of the country, by ground tile (`row * TILE_COLUMNS + column`). Pure: the same trees on every machine.
 * `bush` says how deep in the thick bush a point is (above 0: in it).
 */
export function forestTrees(bush: BushAt = bushEdge): ForestTree[][] {
  const tiles: ForestTree[][] = Array.from({ length: TILE_COLUMNS * TILE_ROWS }, () => []);
  const plant = (tree: ForestTree): void => {
    const index = tileIndexAt(tree.x, tree.z);
    if (index >= 0) tiles[index].push(tree);
  };
  // The shore band: the shore stands' rule, draw for draw (each cell takes its four draws whether a tree stands or not).
  const random = seededRandom(4242);
  const spacing = SHORE_FOREST_SPACING;
  for (let chunkZ = COUNTRY_BOX.northZ; chunkZ < COUNTRY_BOX.southZ; chunkZ += SHORE_FOREST_CHUNK) {
    for (let chunkX = COUNTRY_BOX.westX; chunkX < COUNTRY_BOX.eastX; chunkX += SHORE_FOREST_CHUNK) {
      for (let gridZ = chunkZ; gridZ < Math.min(COUNTRY_BOX.southZ, chunkZ + SHORE_FOREST_CHUNK); gridZ += spacing) {
        for (let gridX = chunkX; gridX < Math.min(COUNTRY_BOX.eastX, chunkX + SHORE_FOREST_CHUNK); gridX += spacing) {
          const x = gridX + random() * spacing;
          const z = gridZ + random() * spacing;
          const yaw = random() * 6.28;
          const scale = 1 + random() * 0.9;
          const gap = shoreGap(x, z);
          // The band stands on walkable ground only: past the bush's wall the canopy takes over, so the wall is where the trees close.
          // And never on a portage trail: a tree in the worn path would stand in the carriers' way.
          if (gap < SHORE_FOREST_BAND.from || gap > SHORE_FOREST_BAND.to || bush(x, z) > 0 || placeAt(x, z) !== null || trailDistance(COUNTRY, x, z) < TRAIL_CLEAR) continue;
          const height = terrainHeight(x, z);
          if (height > 1) plant({ x, y: height - 0.3, z, yaw, scale, canopy: false });
        }
      }
    }
  }
  // The thick bush past the band: a canopy, over the whole country and the hills round it. Seeded by tile, so a
  // tile's trees do not hang on any other tile's.
  const cell = CANOPY.spacing;
  const across = TILE_SIZE / cell;
  for (let row = 0; row < TILE_ROWS; row += 1) {
    for (let column = 0; column < TILE_COLUMNS; column += 1) {
      const draw = seededRandom(90_000 + row * TILE_COLUMNS + column);
      const westX = GROUND_BOX.westX + column * TILE_SIZE;
      const northZ = GROUND_BOX.northZ + row * TILE_SIZE;
      for (let cellZ = 0; cellZ < across; cellZ += 1) {
        for (let cellX = 0; cellX < across; cellX += 1) {
          const x = westX + (cellX + draw()) * cell;
          const z = northZ + (cellZ + draw()) * cell;
          const yaw = draw() * 6.28;
          const scale = CANOPY.scale.least + draw() * (CANOPY.scale.most - CANOPY.scale.least);
          // The canopy starts at the bush's wall itself (and comes to the water at a divide): where you cannot walk, you see trees.
          // A tile's own ground only: 200 m is not a whole number of cells, so the last cell runs 7 m into the next
          // tile (and off the ground at the east and south edge). Its draws are taken all the same, so no other tree moves.
          if (x >= westX + TILE_SIZE || z >= northZ + TILE_SIZE) continue;
          if (bush(x, z) <= 0 || placeAt(x, z) !== null) continue;
          const height = terrainHeight(x, z);
          // Low ground too, to the waterline (the bush comes to the water at a divide): no tree in the water.
          if (height > CANOPY_LOWEST) tiles[row * TILE_COLUMNS + column].push({ x, y: height - 0.3, z, yaw, scale, canopy: true });
        }
      }
      // The fringe at the bush's waterline: its own draws, so the canopy's trees stand where they did.
      const fringe = seededRandom(190_000 + row * TILE_COLUMNS + column);
      const step = BUSH_FRINGE.spacing;
      const fringeAcross = Math.ceil(TILE_SIZE / step);
      for (let cellZ = 0; cellZ < fringeAcross; cellZ += 1) {
        for (let cellX = 0; cellX < fringeAcross; cellX += 1) {
          const x = westX + (cellX + fringe()) * step;
          const z = northZ + (cellZ + fringe()) * step;
          const yaw = fringe() * 6.28;
          const scale = BUSH_FRINGE.scale.least + fringe() * (BUSH_FRINGE.scale.most - BUSH_FRINGE.scale.least);
          if (x >= westX + TILE_SIZE || z >= northZ + TILE_SIZE || shoreGap(x, z) > BUSH_FRINGE.reach) continue;
          if (bush(x, z) <= 0 || placeAt(x, z) !== null) continue;
          const height = terrainHeight(x, z);
          if (height > CANOPY_LOWEST) tiles[row * TILE_COLUMNS + column].push({ x, y: height - 0.3, z, yaw, scale, canopy: true });
        }
      }
    }
  }
  return tiles;
}

/** The two drawings of a tree: the shore stands' two cones near, a three-sided spire inside the same outline far. */
export function forestGeometry(): { near: THREE.BufferGeometry; far: THREE.BufferGeometry } {
  const near = new Builder(790);
  near.cone(1.7, 4.2, PAL.pineDark, { pos: [0, 2.6, 0], kind: KIND.NEEDLE }, 7);
  near.cone(1.1, 3.6, PAL.pine, { pos: [0, 5.6, 0], kind: KIND.NEEDLE }, 7);
  // From far off a tree is a few pixels: one dark spire as tall as the tree, open at its foot (nobody sees under it).
  const far = new Builder(791);
  far.add(new THREE.ConeGeometry(1.5, 6.9, 3, 1, true), PAL.pineDark, { pos: [0, 3.95, 0], kind: KIND.NEEDLE });
  return { near: near.geometry(), far: far.geometry() };
}

const SHARED_ATTRIBUTES = ['position', 'normal', 'aColor', 'aInfo', 'aTex'];
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

export interface Forest {
  group: THREE.Group;
  /** Draw full trees on the tiles within `FOREST_NEAR` of the eye, spires elsewhere. Changes nothing while the near tiles stay. */
  update(eye: { x: number; z: number }): void;
  /** The meshes, for the mirror's and the fog's thinning (`world-view.ts`). */
  near: THREE.InstancedMesh;
  far: THREE.InstancedMesh;
  /** What is drawn now: trees near and far, and triangles of one pass. */
  count(): { trees: number; near: number; far: number; triangles: number; nearTiles: number };
  dispose(): void;
}

/** The forest's meshes, from `forestTrees`. `seed` keeps each tree's ink id (the pen tells two trees apart by it). */
export function buildForest(tiles: ForestTree[][] = forestTrees()): Forest {
  const { near: nearSource, far: farSource } = forestGeometry();
  const total = tiles.reduce((sum, trees) => sum + trees.length, 0);
  // Every tree's matrix and ink values, tile after tile: the spires' buffer as built, and where each tile starts in it.
  const starts = new Int32Array(tiles.length + 1);
  const matrices = new Float32Array(total * 16);
  const inks = new Float32Array(total * 4);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  let at = 0;
  tiles.forEach((trees, index) => {
    starts[index] = at;
    const random = seededRandom(7000 + index);
    for (const tree of trees) {
      position.set(tree.x, tree.y, tree.z);
      quaternion.setFromAxisAngle(up, tree.yaw);
      scale.setScalar(tree.scale);
      matrix.compose(position, quaternion, scale).toArray(matrices, at * 16);
      inks[at * 4] = 0.02 + random() * 0.96;
      inks[at * 4 + 2] = random() * 8;
      at += 1;
    }
  });
  starts[tiles.length] = at;

  const mesh = (source: THREE.BufferGeometry, capacity: number): THREE.InstancedMesh => {
    const geometry = new THREE.BufferGeometry();
    for (const name of SHARED_ATTRIBUTES) geometry.setAttribute(name, source.getAttribute(name));
    const made = new THREE.InstancedMesh(geometry, inkMaterial, Math.max(1, capacity));
    geometry.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity) * 4), 4));
    made.matrixAutoUpdate = false;
    // The forest covers the country: no one sphere to cull it by. The tiles do the culling.
    made.frustumCulled = false;
    return made;
  };
  // Near: the most trees the near tiles can hold, wherever the eye stands (worked out from the tiles themselves).
  let mostNear = 0;
  for (let row = 0; row < TILE_ROWS; row += 1) {
    for (let column = 0; column < TILE_COLUMNS; column += 1) {
      const middleX = GROUND_BOX.westX + (column + 0.5) * TILE_SIZE;
      const middleZ = GROUND_BOX.northZ + (row + 0.5) * TILE_SIZE;
      let sum = 0;
      for (let index = 0; index < tiles.length; index += 1) {
        // (a tile within FOREST_NEAR of any eye in this tile is within FOREST_NEAR + a tile's diagonal of its middle)
        if (tileDistance(index % TILE_COLUMNS, Math.floor(index / TILE_COLUMNS), middleX, middleZ) <= FOREST_NEAR + TILE_SIZE * Math.SQRT1_2) sum += starts[index + 1] - starts[index];
      }
      mostNear = Math.max(mostNear, sum);
    }
  }
  const near = mesh(nearSource, mostNear);
  near.count = 0;
  near.name = 'forest near';
  const far = mesh(farSource, total);
  far.name = 'forest far';
  far.instanceMatrix.array.set(matrices);
  (far.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute).array.set(inks);
  far.count = total;
  far.instanceMatrix.needsUpdate = true;
  far.geometry.getAttribute('aInst').needsUpdate = true;
  const group = new THREE.Group();
  group.name = 'forest';
  group.matrixAutoUpdate = false;
  group.add(near, far);

  const isNear = new Uint8Array(tiles.length);
  let nearTiles = 0;
  const update = (eye: { x: number; z: number }): void => {
    let changed = false;
    const farMatrices = far.instanceMatrix;
    for (let index = 0; index < tiles.length; index += 1) {
      const wants = tileDistance(index % TILE_COLUMNS, Math.floor(index / TILE_COLUMNS), eye.x, eye.z) < FOREST_NEAR ? 1 : 0;
      if (wants === isNear[index]) continue;
      isNear[index] = wants;
      changed = true;
      const from = starts[index];
      const count = starts[index + 1] - from;
      if (count === 0) continue;
      // A near tile's spires fold to nothing; a tile going far gets its spires back.
      for (let tree = from; tree < from + count; tree += 1) {
        if (wants) ZERO.toArray(farMatrices.array, tree * 16);
        else farMatrices.array.set(matrices.subarray(tree * 16, tree * 16 + 16), tree * 16);
      }
      farMatrices.addUpdateRange(from * 16, count * 16);
      farMatrices.needsUpdate = true;
    }
    if (!changed) return;
    // The full trees: the near tiles' trees, packed.
    let filled = 0;
    nearTiles = 0;
    const nearInks = near.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute;
    for (let index = 0; index < tiles.length; index += 1) {
      if (!isNear[index]) continue;
      nearTiles += 1;
      const from = starts[index];
      const count = starts[index + 1] - from;
      near.instanceMatrix.array.set(matrices.subarray(from * 16, (from + count) * 16), filled * 16);
      nearInks.array.set(inks.subarray(from * 4, (from + count) * 4), filled * 4);
      filled += count;
    }
    near.count = filled;
    near.instanceMatrix.clearUpdateRanges();
    near.instanceMatrix.addUpdateRange(0, filled * 16);
    near.instanceMatrix.needsUpdate = true;
    nearInks.clearUpdateRanges();
    nearInks.addUpdateRange(0, filled * 4);
    nearInks.needsUpdate = true;
  };

  const trianglesOf = (source: THREE.BufferGeometry): number => source.getAttribute('position').count / 3;
  return {
    group,
    update,
    near,
    far,
    count: () => {
      const nearTrees = near.count;
      const farTrees = total - nearTrees;
      return { trees: total, near: nearTrees, far: farTrees, nearTiles,
        // the folded spires are drawn too, as nothing: their triangles are counted, as the graphics card counts them
        triangles: nearTrees * trianglesOf(nearSource) + total * trianglesOf(farSource) };
    },
    dispose: () => {
      near.geometry.dispose();
      far.geometry.dispose();
      nearSource.dispose();
      farSource.dispose();
      group.clear();
    },
  };
}
