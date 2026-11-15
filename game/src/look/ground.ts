/**
 * The ground, drawn as square tiles from the rules' `terrainHeight`, whatever that returns.
 *
 * The tiles know nothing of islands, valleys or lakes. They cover a box, 200 m a tile. Every tile has a
 * far drawing (a 12.5 m cell, built at the start) and, once the eye has come near, a near one (a 3.125 m
 * cell, shown on the 16 nearest tiles, with a few more kept ready). Ground that lies wholly under opaque water is not built.
 *
 * What the ground wears (which material, how much sand) is not decided here: a `GroundCover` says, point
 * by point. Today's cover is the island world's (`terrain.ts`). The lake country brings its own.
 *
 * No gaps: tiles lie on one lattice, so two tiles' shared edge has the same points at the same heights.
 * A near tile beside a far one lays its edge on the far tile's straight line between far points.
 */
import * as THREE from 'three';
import { terrainHeight } from '../sim/index.ts';
import { groundCover } from './terrain.ts';
import { FINE_GROUND, eyeHook, within } from './world/distance.ts';

/** The box the tiles cover, metres. The old lake with its walls fits, and so does the lake country. */
export const GROUND_BOX = { westX: -1400, eastX: 1400, northZ: -1800, southZ: 1800 } as const;
export const TILE_SIZE = 200;
export const TILE_COLUMNS = (GROUND_BOX.eastX - GROUND_BOX.westX) / TILE_SIZE;
export const TILE_ROWS = (GROUND_BOX.southZ - GROUND_BOX.northZ) / TILE_SIZE;
/** Cells along a tile's side from far off: 12.5 m each. */
export const FAR_CELLS = 16;
/** The same from near by: 3.125 m each. A multiple of `FAR_CELLS`, so every far point is also a near point. */
export const NEAR_CELLS = 64;
/** Near drawings shown at once: the nearest tiles. The frame's cost was measured with 16. */
export const NEAR_TILES_SHOWN = 16;
/** Near drawings kept at once, shown or idle, so a tile that loses its place and takes it back is not built again. The oldest idle one goes first. */
export const NEAR_TILES_KEPT = 20;
/**
 * A tile that holds one of the shown places counts as this much nearer, metres: the same gap between on
 * and off as the range's. Without it two tiles the same distance off trade places each metre the eye moves.
 */
export const NEAR_PLACE_GAP = FINE_GROUND[1] - FINE_GROUND[0];
/** Ground deeper than this is under opaque water and is not built. */
export const DEEPEST_DRAWN = -1.6;

/** What the ground wears at a point. */
export interface GroundCover {
  /** The name of the material there, or null where no ground is drawn. */
  coverAt(x: number, z: number): string | null;
  /** The share of sand there, 0 to 1: the terrain shader reads it from the vertex colour. */
  sandAt(x: number, z: number): number;
  material(cover: string): THREE.Material;
}

/** One tile at one cell size: a geometry for each cover on it, all sharing the tile's points. */
export interface TileDrawing {
  cells: number;
  /** x, y, z of every lattice point, row by row from the north-west corner. */
  positions: Float32Array;
  /** The rules' height of every point: `positions` holds these, but for an edge laid on a far neighbour's line. */
  heights: Float32Array;
  /** The attribute over `positions` that every part shares. */
  position: THREE.BufferAttribute;
  parts: Map<string, THREE.BufferGeometry>;
}

type Height = (x: number, z: number) => number;

/** A lattice point's place. Worked out from whole steps from the box's corner, so neighbouring tiles agree to the bit. */
export const latticeX = (column: number, cells: number, index: number): number => GROUND_BOX.westX + (column * cells + index) * (TILE_SIZE / cells);
export const latticeZ = (row: number, cells: number, index: number): number => GROUND_BOX.northZ + (row * cells + index) * (TILE_SIZE / cells);

/**
 * A tile's drawing at a cell size, or null if none of it shows (all of it deep, or none of it covered).
 * Normals come from the rules' heights one step each way, not from the tile's own triangles: two tiles
 * give their shared edge the same normal, so no seam of light runs between them.
 */
export function drawTile(column: number, row: number, cells: number, cover: GroundCover = groundCover, height: Height = terrainHeight): TileDrawing | null {
  const step = TILE_SIZE / cells;
  const side = cells + 1;
  // Heights with one more point all round, for the normals.
  const apron = cells + 3;
  const field = new Float64Array(apron * apron);
  for (let indexZ = -1; indexZ <= cells + 1; indexZ += 1) {
    const z = latticeZ(row, cells, indexZ);
    for (let indexX = -1; indexX <= cells + 1; indexX += 1) field[(indexZ + 1) * apron + indexX + 1] = height(latticeX(column, cells, indexX), z);
  }
  const at = (indexX: number, indexZ: number): number => field[(indexZ + 1) * apron + indexX + 1];

  const indices = new Map<string, number[]>();
  for (let indexZ = 0; indexZ < cells; indexZ += 1) {
    for (let indexX = 0; indexX < cells; indexX += 1) {
      if (at(indexX, indexZ) < DEEPEST_DRAWN && at(indexX + 1, indexZ) < DEEPEST_DRAWN && at(indexX, indexZ + 1) < DEEPEST_DRAWN && at(indexX + 1, indexZ + 1) < DEEPEST_DRAWN) continue;
      const worn = cover.coverAt(latticeX(column, cells, indexX) + step / 2, latticeZ(row, cells, indexZ) + step / 2);
      if (worn === null) continue;
      const corner = indexZ * side + indexX;
      const right = corner + 1;
      const below = corner + side;
      const across = below + 1;
      let list = indices.get(worn);
      if (!list) indices.set(worn, (list = []));
      list.push(corner, below, right, right, below, across);
    }
  }
  if (indices.size === 0) return null;

  const total = side * side;
  const positions = new Float32Array(total * 3);
  const heights = new Float32Array(total);
  const normals = new Float32Array(total * 3);
  const colours = new Float32Array(total * 3);
  for (let indexZ = 0, vertex = 0; indexZ <= cells; indexZ += 1) {
    const z = latticeZ(row, cells, indexZ);
    for (let indexX = 0; indexX <= cells; indexX += 1, vertex += 1) {
      const x = latticeX(column, cells, indexX);
      const y = at(indexX, indexZ);
      positions[vertex * 3] = x;
      positions[vertex * 3 + 1] = y;
      positions[vertex * 3 + 2] = z;
      heights[vertex] = y;
      const slopeX = at(indexX - 1, indexZ) - at(indexX + 1, indexZ);
      const slopeZ = at(indexX, indexZ - 1) - at(indexX, indexZ + 1);
      const length = Math.hypot(slopeX, 2 * step, slopeZ);
      normals[vertex * 3] = slopeX / length;
      normals[vertex * 3 + 1] = (2 * step) / length;
      normals[vertex * 3 + 2] = slopeZ / length;
      colours[vertex * 3] = cover.sandAt(x, z);
    }
  }
  const position = new THREE.BufferAttribute(positions, 3);
  const normal = new THREE.BufferAttribute(normals, 3);
  const colour = new THREE.BufferAttribute(colours, 3);
  const parts = new Map<string, THREE.BufferGeometry>();
  for (const [worn, list] of indices) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    geometry.setAttribute('aColor', colour);
    geometry.setIndex(list);
    geometry.computeBoundingSphere();
    parts.set(worn, geometry);
  }
  return { cells, positions, heights, position, parts };
}

/** The four sides of a tile: the lattice index of point `along` (0 to `cells`) on each. */
const SIDES = [
  { column: 0, row: -1, point: (along: number, _cells: number, _side: number): number => along },
  { column: 0, row: 1, point: (along: number, cells: number, side: number): number => cells * side + along },
  { column: -1, row: 0, point: (along: number, _cells: number, side: number): number => along * side },
  { column: 1, row: 0, point: (along: number, cells: number, side: number): number => along * side + cells },
] as const;

/**
 * Lay one side of a near drawing on the far lattice's straight lines (`onFarLine`), or back on the rules'
 * own heights. Far points are near points too, so only the points between them move.
 */
export function laySide(drawing: TileDrawing, sideIndex: number, onFarLine: boolean): void {
  const { cells, positions, heights } = drawing;
  const side = cells + 1;
  const span = cells / FAR_CELLS;
  const point = SIDES[sideIndex].point;
  for (let along = 0; along <= cells; along += 1) {
    const vertex = point(along, cells, side);
    let y = heights[vertex];
    if (onFarLine && along % span !== 0) {
      const before = along - (along % span);
      const share = (along % span) / span;
      y = heights[point(before, cells, side)] * (1 - share) + heights[point(before + span, cells, side)] * share;
    }
    positions[vertex * 3 + 1] = y;
  }
  drawing.position.needsUpdate = true;
}

interface Tile {
  column: number;
  row: number;
  far: TileDrawing | null;
  /** The near drawing: undefined until asked for, null if nothing of it shows, dropped again when it is the oldest. */
  near?: TileDrawing | null;
  /** Whether the eye is near enough for the near drawing (with the gap between on and off). */
  close: boolean;
  /** Whether it held one of the `NEAR_TILES_SHOWN` places at the last `update`. */
  held: boolean;
  /** Whether the near drawing is the one shown. */
  shownNear: boolean;
  /** Which sides of the near drawing lie on a far neighbour's line. */
  laid: boolean[];
  /** The count of `update` at which the near drawing was last shown. */
  usedAt: number;
  meshes: Map<string, THREE.Mesh>;
}

export interface Ground {
  group: THREE.Group;
  /** Show each tile's near or far drawing for an eye here. Changes nothing while the eye stands still. */
  update(eye: { x: number; z: number }): void;
  dispose(): void;
  /** For tests and the probe. */
  count(): { tiles: number; near: number; kept: number; triangles: number };
}

/** Metres on the flat from a point to a tile's square. 0 inside it. */
export function tileDistance(column: number, row: number, x: number, z: number): number {
  const west = GROUND_BOX.westX + column * TILE_SIZE;
  const north = GROUND_BOX.northZ + row * TILE_SIZE;
  return Math.hypot(Math.max(west - x, 0, x - west - TILE_SIZE), Math.max(north - z, 0, z - north - TILE_SIZE));
}

const disposeDrawing = (drawing: TileDrawing | null | undefined): void => {
  for (const geometry of drawing?.parts.values() ?? []) geometry.dispose();
};

/** The whole ground. Far drawings are built here, near ones as the eye first comes within `FINE_GROUND`. */
export function buildGround(cover: GroundCover = groundCover, height: Height = terrainHeight): Ground {
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  const tiles: (Tile | null)[] = [];
  for (let row = 0; row < TILE_ROWS; row += 1) {
    for (let column = 0; column < TILE_COLUMNS; column += 1) {
      const far = drawTile(column, row, FAR_CELLS, cover, height);
      tiles.push(far ? { column, row, far, close: false, held: false, shownNear: false, laid: [false, false, false, false], usedAt: 0, meshes: new Map() } : null);
    }
  }
  const tileAt = (column: number, row: number): Tile | null =>
    column < 0 || row < 0 || column >= TILE_COLUMNS || row >= TILE_ROWS ? null : tiles[row * TILE_COLUMNS + column];

  const show = (tile: Tile, drawing: TileDrawing | null): void => {
    for (const mesh of tile.meshes.values()) mesh.visible = false;
    for (const [worn, geometry] of drawing?.parts ?? []) {
      let mesh = tile.meshes.get(worn);
      if (!mesh) {
        mesh = new THREE.Mesh(geometry, cover.material(worn));
        mesh.matrixAutoUpdate = false;
        // After the trees and props that stand on it, so the costly ground is not painted under them.
        mesh.renderOrder = 3;
        // The ground tells the look's watchers where the eye is, as each island's ground did (world/distance.ts).
        eyeHook(mesh);
        tile.meshes.set(worn, mesh);
        group.add(mesh);
      }
      mesh.geometry = geometry;
      mesh.visible = true;
    }
  };
  for (const tile of tiles) if (tile) show(tile, tile.far);

  let updates = 0;
  const update = (eye: { x: number; z: number }): void => {
    updates += 1;
    // Which tiles the eye is near, nearest first, no more than are shown. A tile that holds a place keeps it
    // against one the same distance off.
    const wanted: { tile: Tile; distance: number }[] = [];
    for (const tile of tiles) {
      if (!tile) continue;
      const distance = tileDistance(tile.column, tile.row, eye.x, eye.z);
      tile.close = within(tile.close, distance, FINE_GROUND);
      if (tile.close) wanted.push({ tile, distance: distance - (tile.held ? NEAR_PLACE_GAP : 0) });
    }
    wanted.sort((first, second) => first.distance - second.distance);
    const near = new Set(wanted.slice(0, NEAR_TILES_SHOWN).map((entry) => entry.tile));
    let changed = false;
    for (const tile of tiles) {
      if (!tile) continue;
      const wantsNear = near.has(tile);
      tile.held = wantsNear;
      if (wantsNear) {
        if (tile.near === undefined) {
          tile.near = drawTile(tile.column, tile.row, NEAR_CELLS, cover, height);
          tile.laid = [false, false, false, false];
        }
        tile.usedAt = updates;
      }
      const showNear = wantsNear && !!tile.near;
      if (showNear === tile.shownNear) continue;
      tile.shownNear = showNear;
      show(tile, showNear ? tile.near! : tile.far);
      changed = true;
    }
    if (!changed) return;
    // A near tile's edge lies on its neighbour's line wherever that neighbour is drawn far.
    for (const tile of near) {
      if (!tile.shownNear || !tile.near) continue;
      SIDES.forEach((side, index) => {
        const neighbour = tileAt(tile.column + side.column, tile.row + side.row);
        const onFarLine = !neighbour?.shownNear;
        if (tile.laid[index] === onFarLine) return;
        tile.laid[index] = onFarLine;
        laySide(tile.near!, index, onFarLine);
      });
    }
    // Keep the idle near drawings last shown, as many as there is room for, and drop the older ones.
    const idle = tiles.filter((tile): tile is Tile => !!tile && !!tile.near && !tile.shownNear).sort((first, second) => second.usedAt - first.usedAt);
    for (const tile of idle.slice(Math.max(0, NEAR_TILES_KEPT - near.size))) {
      disposeDrawing(tile.near);
      tile.near = undefined;
    }
  };

  const triangles = (drawing: TileDrawing | null | undefined): number => {
    let sum = 0;
    for (const geometry of drawing?.parts.values() ?? []) sum += (geometry.getIndex()?.count ?? 0) / 3;
    return sum;
  };
  return {
    group,
    update,
    dispose: () => {
      for (const tile of tiles) {
        disposeDrawing(tile?.far);
        disposeDrawing(tile?.near);
      }
      group.clear();
    },
    count: () => {
      const built = tiles.filter((tile): tile is Tile => !!tile);
      return {
        tiles: built.length,
        near: built.filter((tile) => tile.shownNear).length,
        kept: built.filter((tile) => !!tile.near).length,
        triangles: built.reduce((sum, tile) => sum + triangles(tile.shownNear ? tile.near : tile.far), 0),
      };
    },
  };
}
