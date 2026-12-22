/**
 * The ground, drawn as square tiles from the rules' `terrainHeight`, whatever that returns.
 *
 * The tiles know nothing of islands, valleys or lakes. They cover a box, 200 m a tile. Every tile has a
 * far drawing (a 14.3 m cell, built at the start) and, once the eye has come near, a near one (a 3.57 m
 * cell, for every tile within the fine range, with a few more kept ready). Ground that lies wholly under opaque water is not built.
 *
 * What the ground wears (which material, how much sand) is not decided here: a `GroundCover` says, point
 * by point: the lake country's cover is in `terrain.ts`.
 *
 * No gaps: tiles lie on one lattice, so two tiles' shared edge has the same points at the same heights.
 * A near tile beside a far one lays its edge on the far tile's straight line between far points.
 */
import * as THREE from 'three';
import { COUNTRY_BOX } from '../sim/country.ts';
import { groundHeight, terrainHeight } from '../sim/index.ts';
import type { Vector3 } from '../sim/index.ts';
import { ISLANDS } from '../data/index.ts';
import { BARE_ROCK_LEVEL, bareRockReach } from './presets.ts';
import { groundCover, soilWashes } from './terrain.ts';
import { FINE_GROUND, eyeHook, within } from './world/distance.ts';
import { footways } from './world/clearings.ts';
import { buildPortageTrails, trailBoxDistance } from './portage-trails.ts';
import type { Trail } from './portage-trails.ts';

/**
 * Ground is drawn this far past the country's box on every side, metres: the hills behind a far shore.
 * The country's own box (`COUNTRY_BOX`, the lakes' `LAKE_BOX`) is the one set of numbers: the tiles cover it
 * and this margin, the shore map covers it alone (all the water lies inside it).
 */
export const GROUND_MARGIN = 300;
/** The box the tiles cover, metres. */
export const GROUND_BOX = {
  westX: COUNTRY_BOX.westX - GROUND_MARGIN,
  eastX: COUNTRY_BOX.eastX + GROUND_MARGIN,
  northZ: COUNTRY_BOX.northZ - GROUND_MARGIN,
  southZ: COUNTRY_BOX.southZ + GROUND_MARGIN,
} as const;
export const TILE_SIZE = 200;
export const TILE_COLUMNS = (GROUND_BOX.eastX - GROUND_BOX.westX) / TILE_SIZE;
export const TILE_ROWS = (GROUND_BOX.southZ - GROUND_BOX.northZ) / TILE_SIZE;
/**
 * Cells along a tile's side from far off: 14.3 m each. It was 16 (12.5 m) for islands in open water. On a
 * mainland every tile is land, and 252 tiles of 16 are 117 634 triangles, over the 100 000 the far ground may
 * cost: 14 a side is 90 000.
 */
export const FAR_CELLS = 14;
/** The same from near by: 3.57 m each. A multiple of `FAR_CELLS`, so every far point is also a near point. */
export const NEAR_CELLS = 56;

/** The most tiles that can lie within `range` metres of one eye, wherever it stands. */
export function tilesInReach(range: number): number {
  const ring = Math.ceil(range / TILE_SIZE) + 1;
  let most = 0;
  // By symmetry the eye need only walk an eighth of one tile.
  for (let eyeZ = 0; eyeZ <= TILE_SIZE / 2; eyeZ += 5) {
    for (let eyeX = eyeZ; eyeX <= TILE_SIZE / 2; eyeX += 5) {
      let count = 0;
      for (let row = -ring; row <= ring; row += 1) {
        for (let column = -ring; column <= ring; column += 1) {
          const gapX = Math.max(column * TILE_SIZE - eyeX, 0, eyeX - (column + 1) * TILE_SIZE);
          const gapZ = Math.max(row * TILE_SIZE - eyeZ, 0, eyeZ - (row + 1) * TILE_SIZE);
          if (Math.hypot(gapX, gapZ) <= range) count += 1;
        }
      }
      most = Math.max(most, count);
    }
  }
  return most;
}

/**
 * Near drawings shown at once: every tile the fine range can hold, so on a mainland (where all of them are
 * land) none within the range is left coarse.
 *
 * Read from the range, this cap cuts nothing: no eye has more tiles within the range's outer edge. So two tiles
 * the same distance off cannot trade places at it, as they did when the islands' cap was 16 and 22 asked. If the
 * cap is ever set under the range again, they will: a tile that holds a place must then count as nearer by the
 * range's gap (commit e48a444).
 */
export const NEAR_TILES_SHOWN = tilesInReach(FINE_GROUND[1]);
/**
 * Idle near drawings kept beside the shown ones, so a tile that leaves the range and comes back is not built
 * again. With none, a canoe that turns back 300 m builds up to four again. They are not drawn. The oldest goes first.
 */
export const NEAR_TILES_IDLE = 4;
/** Near drawings kept at once, shown or idle. */
export const NEAR_TILES_KEPT = NEAR_TILES_SHOWN + NEAR_TILES_IDLE;
/** Ground deeper than this is under opaque water and is not built. */
export const DEEPEST_DRAWN = -1.6;

/** What the ground wears at a point. */
export interface GroundCover {
  /** The name of the material there, or null where no ground is drawn. */
  coverAt(x: number, z: number): string | null;
  /** The share of sand there, 0 to 1: the terrain shader reads it from the vertex colour. */
  sandAt(x: number, z: number): number;
  /** The share of marsh there, 0 to 1 (the vertex colour's green). A cover without marsh leaves it out. */
  marshAt?(x: number, z: number): number;
  /**
   * The share of forest canopy there, 0 to 1: the ground goes dark under the trees a later stage stands on it. It rides
   * the same number as the sand, below 0 (sand at the water, canopy inland: never both), so the vertex stays three numbers.
   */
  canopyAt?(x: number, z: number): number;
  /**
   * How level the ground is there, as a normal's y (the vertex colour's blue), read from the map at a step of
   * its own and not from the tile's cell: so the shader's moss and rock keep their shape at a tile swap.
   */
  levelAt?(x: number, z: number): number;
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

/** The places drawn on bare granite (`bareRockReach` in presets.ts): their middles and how far round. */
const BARE_ROCK = ISLANDS.map((island) => ({ x: island.center.x, z: island.center.z, reach: bareRockReach(island) })).filter((place) => place.reach > 0);

/** The ground's level as drawn: as the cover gives it, or, round a place on bare granite, as steep as rock. */
export function bareLevel(x: number, z: number, level: number): number {
  for (const place of BARE_ROCK) {
    const distance = Math.hypot(x - place.x, z - place.z);
    if (distance >= place.reach) continue;
    const share = Math.min(1, (place.reach - distance) / (place.reach / 3));
    level = Math.min(level, level + (BARE_ROCK_LEVEL - level) * share * share * (3 - 2 * share));
  }
  return level;
}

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
      const sand = cover.sandAt(x, z);
      colours[vertex * 3] = sand > 0 ? sand : -(cover.canopyAt?.(x, z) ?? 0);
      colours[vertex * 3 + 1] = cover.marshAt?.(x, z) ?? 0;
      colours[vertex * 3 + 2] = cover.levelAt ? bareLevel(x, z, cover.levelAt(x, z)) : 0;
    }
  }
  const position = new THREE.BufferAttribute(positions, 3);
  const normal = new THREE.BufferAttribute(normals, 3);
  const colour = new THREE.BufferAttribute(colours, 3);
  const ways = cover === groundCover ? footways(positions, step) : null;
  const washes = cover === groundCover ? soilWashes(positions) : null;
  const parts = new Map<string, THREE.BufferGeometry>();
  for (const [worn, list] of indices) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    geometry.setAttribute('aColor', colour);
    if (washes) geometry.setAttribute('aSoil', new THREE.BufferAttribute(washes, 4, true));
    if (ways) geometry.setAttribute('aTex', new THREE.BufferAttribute(ways, 3));
    geometry.setIndex(list);
    geometry.computeBoundingSphere();
    parts.set(worn, geometry);
  }
  return { cells, positions, heights, position, parts };
}

/**
 * The ground's height at a point as the near drawing has it: the rules' heights at the near lattice's points, read
 * across its triangles the way `drawTile` splits each square (corner, below, right; right, below, across). What lies
 * on the ground (the portage trails) sits on this, so the drawn ground never shows through it.
 */
export function nearGroundAt(x: number, z: number, height: Height = terrainHeight): number {
  const step = TILE_SIZE / NEAR_CELLS;
  const column = Math.floor((x - GROUND_BOX.westX) / step);
  const row = Math.floor((z - GROUND_BOX.northZ) / step);
  const left = GROUND_BOX.westX + column * step;
  const top = GROUND_BOX.northZ + row * step;
  const across = (x - left) / step;
  const down = (z - top) / step;
  const corner = height(left, top);
  const right = height(left + step, top);
  const below = height(left, top + step);
  if (across + down <= 1) return corner + across * (right - corner) + down * (below - corner);
  const far = height(left + step, top + step);
  return far + (1 - across) * (below - far) + (1 - down) * (right - far);
}

/** The walker and the lens must agree about the floor. Preserve docks and
 * quarry steps. Blend from wading to standing between 10 and 20 cm. */
export function footing({ x, y, z }: Vector3, standing = 1) {
  if (!standing || y <= .1 || Math.abs(y - terrainHeight(x, z)) > 1e-9) return { floor: y, meshWeight: 0 };
  const surface = nearGroundAt(x, z);
  const meshWeight = standing * THREE.MathUtils.smoothstep(Math.min(y, surface), .1, .2);
  const floor = Math.abs(surface - y) < 1e-9 ? y : THREE.MathUtils.lerp(y, surface, meshWeight);
  return { floor, meshWeight };
}

/** Highest slope seen on the ground from a point just above it. Within a
 * triangle the height along a ray is linear, so only the three families of
 * edges and the far endpoint can set the skyline. No sampling gaps as the
 * camera turns. dx,dz is a unit direction, span is horizontal distance. */
export function groundSlope(x: number, y: number, z: number, dx: number, dz: number, span: number, walking = false): number {
  const cell = TILE_SIZE / NEAR_CELLS;
  const slope = (d: number) => (nearGroundAt(x + dx * d, z + dz * d) - y) / d;
  let peak = slope(span);
  const cross = (offset: number, direction: number) => {
    if (Math.abs(direction) < 1e-9) return;
    const step = cell / Math.abs(direction);
    const start = offset / cell * Math.sign(direction);
    const first = (Math.floor(start) + 1 - start) * step;
    for (let d = first; d < span; d += step) peak = Math.max(peak, slope(d));
  };
  const u = x - GROUND_BOX.westX, v = z - GROUND_BOX.northZ;
  cross(u, dx);
  cross(v, dz);
  cross(u + v, dx + dz);
  if (!walking) return peak;

  // At a sharp crest the last sliver of hill between the eye and the
  // boots can disappear in a single step. Ease over it in space. A nearby
  // face approaching the camera contributes its uphill angle, falling off
  // by 45 degrees per cell. Even a vertical face vanishes after two cells.
  // This needs no time-based glide after the walker stops.
  let angle = Math.max(0, Math.atan(peak));
  const left = Math.floor(u / cell) * cell - u;
  const top = Math.floor(v / cell) * cell - v;
  const falloff = Math.PI / (4 * cell);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const a = left + i * cell, b = top + j * cell;
    const outside = Math.max(a, b, -a - cell, -b - cell, 0);
    if (angle + outside * falloff >= Math.PI / 2) continue;
    // Distances to each half of the cell, measured normal to its edges.
    const diagonal = (a + b + cell) * Math.SQRT1_2;
    const right = terrainHeight(x + a + cell, z + b);
    const below = terrainHeight(x + a, z + b + cell);
    const near = terrainHeight(x + a, z + b);
    const far = terrainHeight(x + a + cell, z + b + cell);
    const first = (right - near) * dx + (below - near) * dz;
    const second = (far - below) * dx + (far - right) * dz;
    angle = Math.max(angle,
      Math.atan2(first, cell) - Math.max(outside, -diagonal) * falloff,
      Math.atan2(second, cell) - Math.max(outside, diagonal) * falloff);
  }
  return Math.tan(angle);
}

/** The chalk, the station that replaces it and its firelight share a floor.
 * A quarry step or a plank can sit above the terrain triangles. */
export function campFloor(x: number, z: number): number {
  const ground = groundHeight(x, z);
  const surface = nearGroundAt(x, z);
  return ground > terrainHeight(x, z) ? Math.max(surface, ground) : Math.max(0, surface);
}

export const cameraGround = { height: nearGroundAt, footing, slope: groundSlope, campFloor };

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
  /** The shown meshes of every tile wholly farther than `metres` on the flat from the eye. */
  beyond(eye: { x: number; z: number }, metres: number): THREE.Mesh[];
  dispose(): void;
  /** For tests and the probe. */
  count(): { tiles: number; near: number; kept: number; triangles: number };
  /** The portage trails' meshes (`portage-trails.ts`), shown or not. */
  trails(): THREE.Mesh[];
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
      tiles.push(far ? { column, row, far, close: false, shownNear: false, laid: [false, false, false, false], usedAt: 0, meshes: new Map() } : null);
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

  // The portage trails: one mesh a trail, lying on the near ground, drawn only while the eye is within its range.
  const trails: { trail: Trail; shown: boolean }[] = buildPortageTrails((x, z) => nearGroundAt(x, z, height)).map((trail) => {
    trail.mesh.visible = false;
    // After the ground, which it lies on.
    trail.mesh.renderOrder = 4;
    group.add(trail.mesh);
    return { trail, shown: false };
  });

  let updates = 0;
  const update = (eye: { x: number; z: number }): void => {
    updates += 1;
    for (const entry of trails) {
      entry.shown = within(entry.shown, trailBoxDistance(entry.trail, eye.x, eye.z), FINE_GROUND);
      entry.trail.mesh.visible = entry.shown;
    }
    // Which tiles the eye is near, nearest first, no more than are shown (a cap that cuts nothing: `NEAR_TILES_SHOWN`).
    // The range's own gap keeps a tile at its edge from going near and far as the eye steps back and forth.
    const wanted: { tile: Tile; distance: number }[] = [];
    for (const tile of tiles) {
      if (!tile) continue;
      const distance = tileDistance(tile.column, tile.row, eye.x, eye.z);
      tile.close = within(tile.close, distance, FINE_GROUND);
      if (tile.close) wanted.push({ tile, distance });
    }
    wanted.sort((first, second) => first.distance - second.distance);
    const near = new Set(wanted.slice(0, NEAR_TILES_SHOWN).map((entry) => entry.tile));
    let changed = false;
    for (const tile of tiles) {
      if (!tile) continue;
      const wantsNear = near.has(tile);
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
  const beyond = (eye: { x: number; z: number }, metres: number): THREE.Mesh[] => {
    const out: THREE.Mesh[] = [];
    for (const tile of tiles) {
      if (!tile || tileDistance(tile.column, tile.row, eye.x, eye.z) <= metres) continue;
      for (const mesh of tile.meshes.values()) if (mesh.visible) out.push(mesh);
    }
    return out;
  };
  return {
    group,
    update,
    beyond,
    dispose: () => {
      for (const tile of tiles) {
        disposeDrawing(tile?.far);
        disposeDrawing(tile?.near);
      }
      for (const { trail } of trails) trail.mesh.geometry.dispose();
      group.clear();
    },
    trails: () => trails.map((entry) => entry.trail.mesh),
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
