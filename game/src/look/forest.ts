/**
 * The forest: conifers over all the dry land, two draw calls a pass however many trees (stage 4, builder 4c).
 *
 * Every tree belongs to one ground tile (`ground.ts`, 200 m). Tiles within `FOREST_NEAR` of the eye draw full trees
 * (the shore stands' layered boughs, 28 triangles). Other tiles draw three-sided spires (3 triangles).
 * - Full trees share one instanced mesh. Pack only the tiles seen by the eye, reflected by the water or casting
 *   a local shadow. Their matrices stay on the card until that set changes.
 * - The spires share a second mesh. Keep a little extra around the view so small turns can reuse the same buffer.
 *
 * Where the trees stand:
 * - The shore band (`SHORE_FOREST_BAND`, 6 to 58 m from the water) keeps the shore stands' trees, drawn by the same
 *   rule and the same random sequence (`props.ts` `buildShoreForest` before stage 4), so the shore looks as it did.
 * - Past the band, the thick bush: a canopy, trees closer and broader (`CANOPY`), crowns meeting.
 * - None in a place (`placeAt`); the shore band on ground over a metre, the canopy down to the waterline (`CANOPY_LOWEST`).
 * The bush is asked of a function: today `shoreGap - BUSH_BAND`, the stand-in until builder 4a's `bushEdge`
 * (`sim/country.ts` on branch map-s4rules) is merged; then pass `bushEdge` and its trails stay clear by themselves.
 */
import { fallsBlock } from '../data/falls.ts';
import { shoal } from '../data/river.ts';
import * as THREE from 'three';
import { KIND } from './b2/detail.js';
import { Builder } from './b2/geo.js';
import { PAL, canopyMaterial, inkMaterial } from './b2/palette.js';
import { COUNTRY } from '../data/country.ts';
import { onRoad } from '../data/road.ts';
import { bushEdge, COUNTRY_BOX, placeAt, shoreGap, TRAIL_HALF_WIDTH } from '../sim/country.ts';
import { trailDistance } from '../sim/lakes.ts';
import { terrainHeight } from '../sim/index.ts';
import { GROUND_BOX, TILE_COLUMNS, TILE_ROWS, TILE_SIZE, tileDistance } from './ground.ts';
import { seededRandom } from './scatter.ts';
import { TREE_SHADOW_REACH } from './shadows.ts';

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
// Keep the low boughs out of the chase camera along the carry, not just the trunks off the painted path.
const TRAIL_CLEAR = TRAIL_HALF_WIDTH;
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
          if (Math.hypot(x - shoal.x, z - shoal.z) < 16) continue;
          const gap = shoreGap(x, z);
          // The band stands on walkable ground only: past the bush's wall the canopy takes over, so the wall is where the trees close.
          // And never on a portage trail: a tree in the worn path would stand in the carriers' way.
          if (gap < SHORE_FOREST_BAND.from || gap > SHORE_FOREST_BAND.to || bush(x, z) > 0 || placeAt(x, z) !== null || trailDistance(COUNTRY, x, z) < TRAIL_CLEAR) continue;
          const height = terrainHeight(x, z);
          if (height > 1 && !fallsBlock(x, z, 3) && !onRoad(x, z, 1.25)) plant({ x, y: height - 0.3, z, yaw, scale, canopy: false });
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
          if (fallsBlock(x, z, 3) || onRoad(x, z, 1.6) || bush(x, z) <= 0 || placeAt(x, z) !== null) continue;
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
          if (fallsBlock(x, z, 3) || onRoad(x, z, 1.6) || bush(x, z) <= 0 || placeAt(x, z) !== null) continue;
          const height = terrainHeight(x, z);
          if (height > CANOPY_LOWEST) tiles[row * TILE_COLUMNS + column].push({ x, y: height - 0.3, z, yaw, scale, canopy: true });
        }
      }
    }
  }
  return tiles;
}

/** Keep the trunk and the same outline on the lowest graphics rung, where only the shore stands remain. */
export function shoreSpruceGeometry(): THREE.BufferGeometry {
  const near = new Builder(790);
  near.add(new THREE.ConeGeometry(.18, 3.6, 4, 1, true), PAL.bark, { pos: [0, 1.55, 0], kind: KIND.BARK });
  // Six overlapping strokes, four triangles apiece. Turn the long edge
  // from one whorl to the next. The stand is seen from both shores.
  const tiers = [
    [1.72, 1.47, 3.58, '#345049'],
    [1.57, 2.57, 4.67, '#476653'],
    [1.43, 3.56, 5.49, '#3f5d53'],
    [1.17, 4.46, 6.28, '#516f5a'],
    [.88, 5.32, 6.96, '#466754'],
    [.63, 6.14, 7.45, '#53715a'],
  ] as const;
  tiers.forEach(([size, base, top, colour], tier) => {
    const cone = new THREE.ConeGeometry(size, top - base, 4, 1, true);
    const p = cone.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      // The last vertex of each ring repeats the first at the seam.
      const k = (i % 5) % 4;
      const reach = (k % 2 ? 1.32 : .84) * (1 + Math.sin(k * 71.3 + tier * 12) * .13);
      if (p.getY(i) < 0) p.setXYZ(i, p.getX(i) * reach, p.getY(i) + (k % 2 ? -.22 : .18) * size, p.getZ(i) * reach);
      else p.setX(i, -.114);
    }
    cone.computeVertexNormals();
    near.add(cone, colour, { pos: [-.043 * tier, (base + top) * .5, 0], rot: [0, 1.13 * tier, 0], kind: KIND.NEEDLE });
  });
  const drawing = near.geometry();
  const colour = drawing.getAttribute('aColor');
  const position = drawing.getAttribute('position');
  for (let vertex = 12; vertex < position.count; vertex++) {
    const i = Math.floor(vertex / 12) - 1;
    const [, base, top] = tiers[i]!;
    const height = (position.getY(vertex) - base) / (top - base);
    const light = .82 + .48 * height;
    colour.setXYZ(vertex, colour.getX(vertex) * light, colour.getY(vertex) * light, colour.getZ(vertex) * (.56 + .44 * light));
  }
  return drawing;
}

/** The two drawings of a tree: layered boughs near, a three-sided spire inside the same outline far. */
export function forestGeometry(): { near: THREE.BufferGeometry; far: THREE.BufferGeometry } {
  const near = shoreSpruceGeometry();
  // From far off a tree is a few pixels: one dark spire as tall as the tree, open at its foot (nobody sees under it).
  const far = new Builder(791);
  far.add(new THREE.ConeGeometry(1.5, 6.9, 3, 1, true), PAL.pineDark, { pos: [0, 3.95, 0], kind: KIND.NEEDLE });
  return { near, far: far.geometry() };
}

const SHARED_ATTRIBUTES = ['position', 'normal', 'aColor', 'aInfo', 'aTex'];
// On a refill, keep up to 80 m outside the view. Limit spare work to
// 19,500 triangles even looking along a densely wooded ridge.
const SPIRE_MARGIN = 80;
const SPARE_SPIRES = 6500;

export interface Forest {
  group: THREE.Group;
  /** Draw full trees on nearby tiles in view, spires beyond. Without a camera, include all nearby tiles. */
  update(eye: { x: number; z: number }, camera?: THREE.Camera, subject?: { x: number; z: number }): void;
  /** The meshes, for the mirror's and the fog's thinning (`world-view.ts`). */
  near: THREE.InstancedMesh;
  far: THREE.InstancedMesh;
  /** Trees by distance, and submitted triangles after view culling. */
  count(): { trees: number; near: number; far: number; triangles: number; nearTiles: number };
  dispose(): void;
}

/** The forest's meshes, from `forestTrees`. `seed` keeps each tree's ink id (the pen tells two trees apart by it). */
export function buildForest(tiles: ForestTree[][] = forestTrees()): Forest {
  const { near: nearSource, far: farSource } = forestGeometry();
  const total = tiles.reduce((sum, trees) => sum + trees.length, 0);
  // Immutable sources in tile order, shared by both drawings.
  const starts = new Int32Array(tiles.length + 1);
  const matrices = new Float32Array(total * 16);
  const inks = new Float32Array(total * 4);
  nearSource.computeBoundingBox();
  farSource.computeBoundingBox();
  const outline = nearSource.boundingBox!.clone().union(farSource.boundingBox!);
  const treeBox = new THREE.Box3();
  const bounds = tiles.map(() => new THREE.Box3());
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
      const breadth = tree.scale * (0.99 + 0.28 * Math.sin(tree.yaw * 11));
      scale.set(breadth, tree.scale * (0.99 + 0.2 * Math.sin(tree.yaw * 4)), breadth);
      matrix.compose(position, quaternion, scale).toArray(matrices, at * 16);
      bounds[index].union(treeBox.copy(outline).applyMatrix4(matrix));
      inks[at * 4] = 0.02 + random() * 0.96;
      inks[at * 4 + 2] = random() * 8;
      at += 1;
    }
    // The reflection pass flips the world across y=0. Include both copies
    // and a small margin at the edge of the frame as the camera rocks.
    const box = bounds[index];
    if (!box.isEmpty()) {
      box.max.y = Math.max(box.max.y, -box.min.y);
      box.min.y = -box.max.y;
      box.expandByScalar(3);
    }
  });
  starts[tiles.length] = at;

  const mesh = (source: THREE.BufferGeometry, capacity: number): THREE.InstancedMesh => {
    const geometry = new THREE.BufferGeometry();
    for (const name of SHARED_ATTRIBUTES) geometry.setAttribute(name, source.getAttribute(name));
    const made = new THREE.InstancedMesh(geometry, inkMaterial, Math.max(1, capacity));
    const ink = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity) * 4), 4);
    geometry.setAttribute('aInst', ink.setUsage(THREE.DynamicDrawUsage));
    made.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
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
  // A full orbit at a bush edge can put the eye inside the first row.
  near.material = canopyMaterial;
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

  // Copy contiguous runs. The same order and ink shifts keep neighbouring
  // crowns distinct and coplanar samples stable across switches.
  const pack = (target: THREE.InstancedMesh, selected: Uint8Array): void => {
    const ink = target.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute;
    let filled = 0;
    for (let index = 0; index < selected.length; index++) {
      if (!selected[index]) continue;
      const from = starts[index];
      while (index + 1 < selected.length && selected[index + 1]) index++;
      const end = starts[index + 1];
      target.instanceMatrix.array.set(matrices.subarray(from * 16, end * 16), filled * 16);
      ink.array.set(inks.subarray(from * 4, end * 4), filled * 4);
      filled += end - from;
    }
    target.count = filled;
    for (const attribute of [target.instanceMatrix, ink]) {
      attribute.clearUpdateRanges();
      // The shadow cache watches the matrix version, even on the change
      // to zero casters. Keep that notification to a single slot.
      attribute.addUpdateRange(0, Math.max(1, filled) * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  };

  const isNear = new Uint8Array(tiles.length);
  const full = new Uint8Array(tiles.length);
  const spires = new Uint8Array(tiles.length).fill(1);
  const required = new Uint8Array(tiles.length);
  const frustum = new THREE.Frustum();
  const margin = new THREE.Frustum();
  const clip = new THREE.Matrix4();
  const lastClip = new THREE.Matrix4();
  let lastX = NaN, lastZ = NaN;
  let lastSystem: THREE.Camera['coordinateSystem'] | undefined, lastReversed: boolean | undefined;
  let shadowX: number | undefined, shadowZ: number | undefined;
  let nearTiles = 0;
  let nearby = 0;
  const update: Forest['update'] = (eye, camera, subject) => {
    // A zoom or turn changes the clip matrix even with the eye stationary.
    if (camera) clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (lastX === eye.x && lastZ === eye.z && shadowX === subject?.x && shadowZ === subject?.z &&
      lastSystem === camera?.coordinateSystem && lastReversed === camera?.reversedDepth &&
      (!camera || lastClip.equals(clip))) return;
    lastX = eye.x;
    lastZ = eye.z;
    shadowX = subject?.x;
    shadowZ = subject?.z;
    lastSystem = camera?.coordinateSystem;
    lastReversed = camera?.reversedDepth;
    if (camera) frustum.setFromProjectionMatrix(lastClip.copy(clip), camera.coordinateSystem, camera.reversedDepth);

    let changeFull = false, changeSpires = false, needed = 0;
    nearby = nearTiles = 0;
    for (let index = 0; index < tiles.length; index += 1) {
      const count = starts[index + 1] - starts[index];
      if (count === 0) continue;
      const col = index % TILE_COLUMNS;
      const row = Math.floor(index / TILE_COLUMNS);
      const wants = tileDistance(col, row, eye.x, eye.z) < FOREST_NEAR ? 1 : 0;
      const seen = !camera || frustum.intersectsBox(bounds[index]);
      const shown = wants && (seen ||
        (subject && tileDistance(col, row, subject.x, subject.z) <= TREE_SHADOW_REACH)) ? 1 : 0;
      if (shown !== full[index]) changeFull = true;
      full[index] = shown;
      isNear[index] = wants;
      required[index] = !wants && seen ? 1 : 0;
      if (wants) {
        nearby += count;
        nearTiles++;
        if (spires[index]) changeSpires = true;
      } else if (seen) {
        needed += count;
        if (!spires[index]) changeSpires = true;
      }
    }
    if (changeFull) pack(near, full);

    // Always cover the current frustum immediately, including on teleports.
    // Only offscreen spires may linger. A near tile must never keep its spires.
    let spare = Math.min(needed, SPARE_SPIRES);
    if (!changeSpires && far.count - needed <= spare) return;
    spires.set(required);
    if (camera && spare) {
      margin.copy(frustum);
      for (const plane of margin.planes) plane.constant += SPIRE_MARGIN;
      for (let index = 0; index < tiles.length; index++) {
        if (isNear[index] || required[index]) continue;
        const count = starts[index + 1] - starts[index];
        if (count && count <= spare && margin.intersectsBox(bounds[index])) {
          spires[index] = 1;
          spare -= count;
        }
      }
    }
    pack(far, spires);
  };

  const trianglesOf = (source: THREE.BufferGeometry): number => source.getAttribute('position').count / 3;
  return {
    group,
    update,
    near,
    far,
    count: () => {
      return { trees: total, near: nearby, far: total - nearby, nearTiles,
        triangles: near.count * trianglesOf(nearSource) + far.count * trianglesOf(farSource) };
    },
    dispose: () => {
      near.dispose();
      far.dispose();
      near.geometry.dispose();
      far.geometry.dispose();
      nearSource.dispose();
      farSource.dispose();
      group.clear();
    },
  };
}
