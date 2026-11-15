/**
 * The ground as tiles, checked without a graphics card:
 *
 * - every vertex stands at the rules' `terrainHeight`, far and near;
 * - tiles meet with no gap: far beside far and near beside near share their edge to the bit, and a near
 *   tile beside a far one lies on the far tile's line;
 * - the whole country from far off is under 100 000 triangles, and nothing is built under open water;
 * - near drawings are built as the eye comes, for every tile the fine range can hold and no more, and a still
 *   eye changes nothing;
 * - the cover is the lake country's: one cover on every bit of dry ground, sand at each landing, marsh where the
 *   lake data says, and how level the ground is read from the map and not from a tile's cell.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ISLANDS } from '../../src/data/index.ts';
import { COUNTRY } from '../../src/data/country.ts';
import { COUNTRY_BOX, placeAt, placeLanding, shoreGap } from '../../src/sim/country.ts';
import { isMarsh } from '../../src/sim/lakes.ts';
import { terrainHeight } from '../../src/sim/index.ts';
import {
  DEEPEST_DRAWN, FAR_CELLS, GROUND_BOX, NEAR_CELLS, NEAR_TILES_KEPT, TILE_COLUMNS, TILE_ROWS, TILE_SIZE,
  buildGround, drawTile, latticeX, latticeZ, laySide, tileDistance, tilesInReach,
} from '../../src/look/ground.ts';
import type { TileDrawing } from '../../src/look/ground.ts';
import { FINE_GROUND } from '../../src/look/world/distance.ts';
import { SHORE_FOREST_BAND } from '../../src/look/props.ts';
import { CANOPY_FULL_METRES, groundCover } from '../../src/look/terrain.ts';

/** A small seeded generator (mulberry32): the same points on every run. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const tileOf = (x: number, z: number): { column: number; row: number } => ({
  column: Math.floor((x - GROUND_BOX.westX) / TILE_SIZE),
  row: Math.floor((z - GROUND_BOX.northZ) / TILE_SIZE),
});

const far = new Map<string, TileDrawing | null>();
for (let row = 0; row < TILE_ROWS; row += 1) {
  for (let column = 0; column < TILE_COLUMNS; column += 1) far.set(`${column},${row}`, drawTile(column, row, FAR_CELLS));
}
const builtFar = [...far.entries()].filter((entry): entry is [string, TileDrawing] => entry[1] !== null);

/** The vertices a drawing's triangles use. */
function usedVertices(drawing: TileDrawing): number[] {
  const used = new Set<number>();
  for (const geometry of drawing.parts.values()) for (const index of Array.from(geometry.getIndex()!.array)) used.add(index);
  return [...used];
}

const trianglesOf = (drawing: TileDrawing): number => [...drawing.parts.values()].reduce((sum, geometry) => sum + geometry.getIndex()!.count / 3, 0);

/** The points of one side of a drawing, in order: 0 north, 1 south, 2 west, 3 east. */
function sidePoints(drawing: TileDrawing, side: number): { x: number; y: number; z: number }[] {
  const row = drawing.cells + 1;
  const points = [];
  for (let along = 0; along <= drawing.cells; along += 1) {
    const vertex = [along, drawing.cells * row + along, along * row, along * row + drawing.cells][side];
    points.push({ x: drawing.positions[vertex * 3], y: drawing.positions[vertex * 3 + 1], z: drawing.positions[vertex * 3 + 2] });
  }
  return points;
}

describe('the ground tiles', () => {
  it('cover the box in whole tiles on one lattice', () => {
    expect(TILE_COLUMNS).toBe(14);
    expect(TILE_ROWS).toBe(18);
    // One box: the tiles cover the country's own box and the same margin on every side.
    expect(GROUND_BOX.westX - COUNTRY_BOX.westX).toBe(COUNTRY_BOX.eastX - GROUND_BOX.eastX);
    expect(GROUND_BOX.northZ - COUNTRY_BOX.northZ).toBe(COUNTRY_BOX.southZ - GROUND_BOX.southZ);
    expect(GROUND_BOX.westX - COUNTRY_BOX.westX).toBe(GROUND_BOX.northZ - COUNTRY_BOX.northZ);
    expect(NEAR_CELLS % FAR_CELLS).toBe(0);
    // A tile's last point is its neighbour's first, to the bit, at both cell sizes. Every far point is a near point.
    for (const cells of [FAR_CELLS, NEAR_CELLS]) {
      for (let column = 0; column < TILE_COLUMNS - 1; column += 1) expect(latticeX(column, cells, cells)).toBe(latticeX(column + 1, cells, 0));
      for (let row = 0; row < TILE_ROWS - 1; row += 1) expect(latticeZ(row, cells, cells)).toBe(latticeZ(row + 1, cells, 0));
    }
    for (let index = 0; index <= FAR_CELLS; index += 1) expect(latticeX(3, NEAR_CELLS, index * (NEAR_CELLS / FAR_CELLS))).toBe(latticeX(3, FAR_CELLS, index));
    expect(latticeX(TILE_COLUMNS - 1, FAR_CELLS, FAR_CELLS)).toBe(GROUND_BOX.eastX);
    expect(latticeZ(TILE_ROWS - 1, NEAR_CELLS, NEAR_CELLS)).toBe(GROUND_BOX.southZ);
  });

  it('stand every vertex at the rules\' height: 800 seeded vertices, far and near', () => {
    const random = seeded(20261115);
    let checked = 0;
    const check = (drawing: TileDrawing, key: string): void => {
      const used = usedVertices(drawing);
      const vertex = used[Math.floor(random() * used.length)];
      const [column, row] = key.split(',').map(Number);
      // The point's own place on the lattice, not the mesh's 32-bit copy of it: at 14 cells a side a lattice
      // point is no binary fraction, and the rules read 0.00006 m to one side would be 0.000002 m off in height.
      const x = latticeX(column, drawing.cells, vertex % (drawing.cells + 1));
      const z = latticeZ(row, drawing.cells, Math.floor(vertex / (drawing.cells + 1)));
      expect(Math.abs(drawing.positions[vertex * 3] - x)).toBeLessThan(1e-4);
      expect(Math.abs(drawing.positions[vertex * 3 + 2] - z)).toBeLessThan(1e-4);
      // The mesh holds 32-bit numbers: the rules' height, rounded to one.
      expect(drawing.positions[vertex * 3 + 1]).toBe(Math.fround(terrainHeight(x, z)));
      checked += 1;
    };
    // 600 from the far drawings: two from every tile that is built, so no tile goes unlooked at, the rest from anywhere.
    // (It was 300 when 112 tiles were built. On the mainland all 252 are, and two each is 504.)
    expect(builtFar.length * 2).toBeLessThanOrEqual(600);
    for (const [key, drawing] of builtFar) for (let count = 0; count < 2; count += 1) check(drawing, key);
    while (checked < 600) {
      const [key, drawing] = builtFar[Math.floor(random() * builtFar.length)];
      check(drawing, key);
    }
    // 200 from near drawings: the tile under each island's middle, in turn.
    const near = ISLANDS.map((island) => tileOf(island.center.x, island.center.z)).map(({ column, row }) => [`${column},${row}`, drawTile(column, row, NEAR_CELLS)!] as const);
    for (let count = 0; count < 200; count += 1) check(near[count % near.length][1], near[count % near.length][0]);
    expect(checked).toBe(800);
  });

  it('meet with no gap: far beside far, near beside near, and near beside far on the far tile\'s line', () => {
    let edges = 0;
    // Far beside far, over the whole country: the shared edge is the same points.
    for (const [key, drawing] of builtFar) {
      const [column, row] = key.split(',').map(Number);
      const east = far.get(`${column + 1},${row}`);
      const south = far.get(`${column},${row + 1}`);
      if (east) {
        expect(sidePoints(drawing, 3)).toEqual(sidePoints(east, 2));
        edges += 1;
      }
      if (south) {
        expect(sidePoints(drawing, 1)).toEqual(sidePoints(south, 0));
        edges += 1;
      }
    }
    expect(edges).toBeGreaterThan(60);

    // Near beside near, and near beside far, round every island.
    for (const island of ISLANDS) {
      const { column, row } = tileOf(island.center.x, island.center.z);
      const here = drawTile(column, row, NEAR_CELLS)!;
      const eastNear = drawTile(column + 1, row, NEAR_CELLS);
      if (eastNear) expect(sidePoints(here, 3)).toEqual(sidePoints(eastNear, 2));
      const southNear = drawTile(column, row + 1, NEAR_CELLS);
      if (southNear) expect(sidePoints(here, 1)).toEqual(sidePoints(southNear, 0));

      // Laid on the far line, each near point is on the straight line between the far tile's two points there.
      const span = NEAR_CELLS / FAR_CELLS;
      for (const [side, other, otherSide] of [[3, far.get(`${column + 1},${row}`), 2], [1, far.get(`${column},${row + 1}`), 0], [2, far.get(`${column - 1},${row}`), 3], [0, far.get(`${column},${row - 1}`), 1]] as const) {
        laySide(here, side, true);
        if (!other) continue;
        const nearPoints = sidePoints(here, side);
        const farPoints = sidePoints(other, otherSide);
        nearPoints.forEach((point, along) => {
          const before = farPoints[Math.floor(along / span)];
          const after = farPoints[Math.min(FAR_CELLS, Math.floor(along / span) + 1)];
          const share = (along % span) / span;
          // To a tenth of a millimetre, not a hundredth as at 16 cells a side: a 14.29 m step is not a whole number
          // of binary fractions, so a 32-bit x or z is rounded by up to 0.00006 m this far from the middle.
          expect(Math.abs(point.x - (before.x + (after.x - before.x) * share))).toBeLessThan(1e-4);
          expect(Math.abs(point.z - (before.z + (after.z - before.z) * share))).toBeLessThan(1e-4);
          expect(Math.abs(point.y - (before.y + (after.y - before.y) * share))).toBeLessThan(1e-4);
        });
        // And laid back, it is the rules' own height again.
        laySide(here, side, false);
        // (Read at the lattice point's own place, not the mesh's 32-bit copy of it: see the vertex check above.)
        sidePoints(here, side).forEach((point, along) => {
          const indexX = side === 2 ? 0 : side === 3 ? NEAR_CELLS : along;
          const indexZ = side === 0 ? 0 : side === 1 ? NEAR_CELLS : along;
          expect(point.y).toBe(Math.fround(terrainHeight(latticeX(column, NEAR_CELLS, indexX), latticeZ(row, NEAR_CELLS, indexZ))));
        });
      }
    }
  });

  it('draw the whole country from far off in under 100 000 triangles, and a near tile in no more than 6272', () => {
    const total = builtFar.reduce((sum, [, drawing]) => sum + trianglesOf(drawing), 0);
    expect(total).toBeGreaterThan(1000);
    expect(total).toBeLessThan(100_000);
    console.log(`far ground: ${builtFar.length} tiles of ${TILE_COLUMNS * TILE_ROWS}, ${total} triangles (a box of nothing but land would be ${TILE_COLUMNS * TILE_ROWS * FAR_CELLS * FAR_CELLS * 2})`);
    for (const island of ISLANDS) {
      const { column, row } = tileOf(island.center.x, island.center.z);
      expect(trianglesOf(drawTile(column, row, NEAR_CELLS)!)).toBeLessThanOrEqual(NEAR_CELLS * NEAR_CELLS * 2);
    }
  });

  it('build nothing under open water: a tile with every point deeper than 1.6 m has no drawing, and no triangle lies wholly that deep', () => {
    let open = 0;
    for (let row = 0; row < TILE_ROWS; row += 1) {
      for (let column = 0; column < TILE_COLUMNS; column += 1) {
        let highest = -Infinity;
        for (let indexZ = 0; indexZ <= NEAR_CELLS; indexZ += 1) {
          for (let indexX = 0; indexX <= NEAR_CELLS; indexX += 1) highest = Math.max(highest, terrainHeight(latticeX(column, NEAR_CELLS, indexX), latticeZ(row, NEAR_CELLS, indexZ)));
        }
        if (highest >= DEEPEST_DRAWN) continue;
        open += 1;
        expect(far.get(`${column},${row}`), `tile ${column},${row}`).toBeNull();
        expect(drawTile(column, row, NEAR_CELLS), `tile ${column},${row}`).toBeNull();
      }
    }
    // The old lake was mostly open water: 50 tiles and more were wholly deep. The lake country's lakes are narrower
    // than a tile or two, so few tiles are (the count is printed), and the saving is square by square: at least a
    // twentieth of a box of nothing but land is not built.
    console.log(`open water: ${open} tiles wholly deeper than ${-DEEPEST_DRAWN} m`);
    expect(builtFar.length).toBeLessThanOrEqual(TILE_COLUMNS * TILE_ROWS - open);
    const builtTriangles = builtFar.reduce((sum, [, drawing]) => sum + trianglesOf(drawing), 0);
    expect(builtTriangles).toBeLessThan(TILE_COLUMNS * TILE_ROWS * FAR_CELLS * FAR_CELLS * 2 * 0.95);
    for (const [, drawing] of builtFar) {
      for (const geometry of drawing.parts.values()) {
        const index = geometry.getIndex()!.array as ArrayLike<number>;
        // Triangles come in pairs, one square of the lattice each: a square is built if any of its four corners shows.
        for (let offset = 0; offset < index.length; offset += 6) {
          const corners = [index[offset], index[offset + 1], index[offset + 2], index[offset + 5]];
          expect(Math.max(...corners.map((vertex) => drawing.heights[vertex]))).toBeGreaterThanOrEqual(DEEPEST_DRAWN);
        }
      }
    }
  });
});

describe('the ground as the eye moves', () => {
  it('shows near drawings round the eye and far ones elsewhere, keeps no more than the range can hold, and changes nothing for a still eye', () => {
    const ground = buildGround();
    // The cap is set from the range: every tile within the fine range is drawn near, with none to spare.
    expect(NEAR_TILES_KEPT).toBe(tilesInReach(FINE_GROUND[1]));
    expect(tilesInReach(0)).toBe(4);
    expect(tilesInReach(1)).toBe(4);
    // An eye at a corner where four tiles meet: the four by four tiles round it, less the four whose nearest corner is 283 m off.
    expect(tilesInReach(TILE_SIZE)).toBe(12);
    // The fine range's outer edge is 470 m: 32 tiles (the islands' cap was 16, and 23 to 28 land tiles lie in reach on a mainland).
    expect(NEAR_TILES_KEPT).toBe(32);
    const start = ground.count();
    expect(start.near).toBe(0);
    expect(start.tiles).toBe(builtFar.length);
    expect(start.triangles).toBeLessThan(100_000);
    for (const mesh of ground.group.children as THREE.Mesh[]) {
      expect(mesh.renderOrder).toBe(3);
      expect(mesh.matrixAutoUpdate).toBe(false);
    }

    const home = ISLANDS[0];
    ground.update({ x: home.center.x, z: home.center.z });
    const atHome = ground.count();
    expect(atHome.near).toBeGreaterThan(0);
    expect(atHome.near).toBeLessThanOrEqual(NEAR_TILES_KEPT);
    expect(atHome.triangles).toBeGreaterThan(start.triangles);
    // The tile under the eye is drawn near; one far off is not.
    const shown = (ground.group.children as THREE.Mesh[]).filter((mesh) => mesh.visible);
    const under = tileOf(home.center.x, home.center.z);
    const cellOf = (mesh: THREE.Mesh): number => TILE_SIZE / (Math.sqrt(mesh.geometry.getAttribute('position').count) - 1);
    const tileOfMesh = (mesh: THREE.Mesh): { column: number; row: number } => {
      const positions = mesh.geometry.getAttribute('position');
      return tileOf(positions.getX(0) + 1, positions.getZ(0) + 1);
    };
    for (const mesh of shown) {
      const tile = tileOfMesh(mesh);
      const distance = tileDistance(tile.column, tile.row, home.center.x, home.center.z);
      if (tile.column === under.column && tile.row === under.row) expect(cellOf(mesh)).toBeCloseTo(TILE_SIZE / NEAR_CELLS, 6);
      if (distance > 470) expect(cellOf(mesh)).toBeCloseTo(TILE_SIZE / FAR_CELLS, 6);
    }

    // A still eye: the same geometries, the same visibility.
    const before = (ground.group.children as THREE.Mesh[]).map((mesh) => [mesh.geometry, mesh.visible] as const);
    ground.update({ x: home.center.x, z: home.center.z });
    expect((ground.group.children as THREE.Mesh[]).map((mesh) => [mesh.geometry, mesh.visible] as const)).toEqual(before);

    // Every place in turn: never more near drawings shown or kept than the cap, and every tile within the
    // range's inner edge is drawn near (on the islands' cap of 16 a mainland left 7 to 12 of them coarse).
    let mostNear = 0;
    let mostTriangles = 0;
    for (const island of ISLANDS) {
      ground.update({ x: island.center.x, z: island.center.z });
      const count = ground.count();
      expect(count.near).toBeLessThanOrEqual(NEAR_TILES_KEPT);
      expect(count.kept).toBeLessThanOrEqual(NEAR_TILES_KEPT);
      mostNear = Math.max(mostNear, count.near);
      mostTriangles = Math.max(mostTriangles, count.triangles);
      for (const mesh of (ground.group.children as THREE.Mesh[]).filter((candidate) => candidate.visible)) {
        const tile = tileOfMesh(mesh);
        if (tileDistance(tile.column, tile.row, island.center.x, island.center.z) < FINE_GROUND[0]) expect(cellOf(mesh), `${island.id}: tile ${tile.column},${tile.row}`).toBeCloseTo(TILE_SIZE / NEAR_CELLS, 6);
      }
    }
    console.log(`near ground: cap ${NEAR_TILES_KEPT}, most shown at a place ${mostNear}, most triangles at a place ${mostTriangles}`);
    // The whole ground at its dearest place: far tiles and every near tile in reach.
    expect(mostTriangles).toBeLessThan(300_000);
    ground.dispose();
    expect(ground.group.children.length).toBe(0);
  });

  it('lays a shown near tile\'s edge on its far neighbour\'s line, and leaves it alone beside a near one', () => {
    const ground = buildGround();
    const home = ISLANDS[0];
    ground.update({ x: home.center.x, z: home.center.z });
    const shown = (ground.group.children as THREE.Mesh[]).filter((mesh) => mesh.visible);
    // Group the shown meshes' points by place: wherever two tiles share a place, they agree on its height or one lies on the other's line.
    const byTile = new Map<string, THREE.Mesh>();
    for (const mesh of shown) {
      const positions = mesh.geometry.getAttribute('position');
      const tile = tileOf(positions.getX(0) + 1, positions.getZ(0) + 1);
      byTile.set(`${tile.column},${tile.row}`, mesh);
    }
    let seams = 0;
    for (const [key, mesh] of byTile) {
      const [column, row] = key.split(',').map(Number);
      const east = byTile.get(`${column + 1},${row}`);
      if (!east) continue;
      const mine = mesh.geometry.getAttribute('position');
      const theirs = east.geometry.getAttribute('position');
      const myCells = Math.sqrt(mine.count) - 1;
      const theirCells = Math.sqrt(theirs.count) - 1;
      const heightOnEdge = (positions: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, cells: number, edgeColumn: number, z: number): number => {
        const along = ((z - latticeZ(row, cells, 0)) / TILE_SIZE) * cells;
        const lower = Math.min(cells - 1, Math.floor(along));
        const share = along - lower;
        const y = (index: number): number => positions.getY(index * (cells + 1) + edgeColumn);
        return y(lower) * (1 - share) + y(lower + 1) * share;
      };
      // Walk the shared edge at the finer step: the two surfaces are at one height all along it.
      const steps = Math.max(myCells, theirCells);
      for (let index = 0; index <= steps; index += 1) {
        const z = latticeZ(row, steps, index);
        expect(Math.abs(heightOnEdge(mine, myCells, myCells, z) - heightOnEdge(theirs, theirCells, 0, z))).toBeLessThan(1e-4);
      }
      seams += 1;
    }
    expect(seams).toBeGreaterThan(0);
    ground.dispose();
  });
});

describe('what the ground wears on the lake country', () => {
  it('is one cover on every bit of dry ground in the box, with nothing left bare', () => {
    const random = seeded(31);
    let dry = 0;
    for (let count = 0; count < 4000; count += 1) {
      const x = GROUND_BOX.westX + random() * (GROUND_BOX.eastX - GROUND_BOX.westX);
      const z = GROUND_BOX.northZ + random() * (GROUND_BOX.southZ - GROUND_BOX.northZ);
      if (terrainHeight(x, z) < DEEPEST_DRAWN) continue;
      dry += 1;
      expect(groundCover.coverAt(x, z), `${x.toFixed(0)}, ${z.toFixed(0)}`).toBe('country');
    }
    // Most of the box is land: 89% of it stands above the deepest ground drawn.
    expect(dry).toBeGreaterThan(3200);
    // And every square of every tile that is not wholly deep is built: no hole in the ground.
    for (const [key, drawing] of builtFar) {
      const [column, row] = key.split(',').map(Number);
      let shows = 0;
      for (let indexZ = 0; indexZ < FAR_CELLS; indexZ += 1) {
        for (let indexX = 0; indexX < FAR_CELLS; indexX += 1) {
          const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([stepX, stepZ]) => terrainHeight(latticeX(column, FAR_CELLS, indexX + stepX), latticeZ(row, FAR_CELLS, indexZ + stepZ)));
          if (Math.max(...corners) >= DEEPEST_DRAWN) shows += 1;
        }
      }
      expect(trianglesOf(drawing), `tile ${key}`).toBe(shows * 2);
      expect([...drawing.parts.keys()]).toEqual(['country']);
    }
  });

  it('lays sand at every landing, marsh where the lake data says, and neither far inland', () => {
    for (const island of ISLANDS) {
      const { shore } = placeLanding(island.id);
      expect(groundCover.sandAt(shore.x, shore.z), island.id).toBe(1);
    }
    const random = seeded(57);
    let marsh = 0;
    let beach = 0;
    let shoreline = 0;
    for (let count = 0; count < 60000; count += 1) {
      const x = COUNTRY_BOX.westX + random() * (COUNTRY_BOX.eastX - COUNTRY_BOX.westX);
      const z = COUNTRY_BOX.northZ + random() * (COUNTRY_BOX.southZ - COUNTRY_BOX.northZ);
      const gap = shoreGap(x, z);
      const share = groundCover.marshAt!(x, z);
      expect(share).toBeGreaterThanOrEqual(0);
      expect(share).toBeLessThanOrEqual(1);
      if (gap > 60) {
        expect(share, `${x.toFixed(0)}, ${z.toFixed(0)}`).toBe(0);
        expect(groundCover.sandAt(x, z) === 0 || ISLANDS.some((island) => Math.hypot(placeLanding(island.id).shore.x - x, placeLanding(island.id).shore.z - z) < 20), `${x.toFixed(0)}, ${z.toFixed(0)}`).toBe(true);
      }
      // Clear of the marsh's outer fade (its last 10 m) and of the lattice's blend at the waterline: the drawn marsh is the lake data's.
      if (gap > 3 && gap < 30) {
        shoreline += 1;
        expect(share >= 0.5, `${x.toFixed(0)}, ${z.toFixed(0)}: gap ${gap.toFixed(1)}`).toBe(isMarsh(COUNTRY, x, z));
        if (share >= 0.5) marsh += 1;
      }
      if (gap > 0 && gap < 4 && groundCover.sandAt(x, z) > 0.5) beach += 1;
    }
    console.log(`cover: of ${shoreline} seeded shore points ${marsh} are marsh; ${beach} beach points within 4 m of the water`);
    expect(marsh).toBeGreaterThan(30);
    expect(beach).toBeGreaterThan(30);
  });

  it('reads how level the ground is from the map, the same whatever a tile\'s cell: flat is 1, a steep bank is less', () => {
    const quarry = ISLANDS.find((island) => island.id === 'quarry_face')!;
    let steepest = 1;
    for (let angle = 0; angle < 6.28; angle += 0.2) {
      for (const reach of [15, 30, 45]) steepest = Math.min(steepest, groundCover.levelAt!(quarry.center.x + Math.cos(angle) * reach, quarry.center.z + Math.sin(angle) * reach));
    }
    expect(steepest).toBeLessThan(0.9);
    const random = seeded(77);
    for (let count = 0; count < 500; count += 1) {
      const x = GROUND_BOX.westX + random() * (GROUND_BOX.eastX - GROUND_BOX.westX);
      const z = GROUND_BOX.northZ + random() * (GROUND_BOX.southZ - GROUND_BOX.northZ);
      const level = groundCover.levelAt!(x, z);
      expect(level).toBeGreaterThan(0);
      expect(level).toBeLessThanOrEqual(1);
    }
    // A far tile and a near tile give a shared point the same three shares: the shader's patches do not move at a swap.
    const { column, row } = tileOf(quarry.center.x, quarry.center.z);
    const farColours = drawTile(column, row, FAR_CELLS)!.parts.get('country')!.getAttribute('aColor');
    const nearColours = drawTile(column, row, NEAR_CELLS)!.parts.get('country')!.getAttribute('aColor');
    const span = NEAR_CELLS / FAR_CELLS;
    let differing = 0;
    for (let indexZ = 0; indexZ <= FAR_CELLS; indexZ += 1) {
      for (let indexX = 0; indexX <= FAR_CELLS; indexX += 1) {
        const farVertex = indexZ * (FAR_CELLS + 1) + indexX;
        const nearVertex = indexZ * span * (NEAR_CELLS + 1) + indexX * span;
        for (const channel of [0, 1, 2]) expect(nearColours.getComponent(nearVertex, channel)).toBe(farColours.getComponent(farVertex, channel));
        if (farColours.getZ(farVertex) < 0.999) differing += 1;
      }
    }
    expect(differing).toBeGreaterThan(10);
  });

  it('darkens the ground to a canopy past the shore forest, and leaves the shore band and every place light', () => {
    let [inland, band, onPlace, wet] = [0, 0, 0, 0];
    for (let z = COUNTRY_BOX.northZ + 30; z < COUNTRY_BOX.southZ; z += 61) {
      for (let x = COUNTRY_BOX.westX + 30; x < COUNTRY_BOX.eastX; x += 61) {
        const gap = shoreGap(x, z);
        const share = groundCover.canopyAt!(x, z);
        // Never sand and canopy at one point: the two ride one number of the vertex colour, sand above 0 and canopy below.
        expect(share * groundCover.sandAt(x, z)).toBe(0);
        if (gap <= 0) { expect(share, 'on water').toBe(0); wet += 1; }
        else if (placeAt(x, z) !== null) { expect(share, 'on a place').toBe(0); onPlace += 1; }
        else if (gap <= SHORE_FOREST_BAND.to) { expect(share, 'in the shore band').toBe(0); band += 1; }
        else if (gap >= CANOPY_FULL_METRES) { expect(share, `inland at ${x}, ${z}`).toBe(1); inland += 1; }
      }
    }
    console.log(`canopy share: ${inland} points inland at 1, ${band} in the shore band and ${onPlace} on a place at 0, ${wet} on water`);
    expect(inland).toBeGreaterThan(300);
    expect(band).toBeGreaterThan(100);
    expect(onPlace).toBeGreaterThan(3);
    // And the tile carries it: on a far tile the vertex colour's red is below 0 under the canopy and above 0 on a beach.
    let [dark, sandy] = [0, 0];
    for (let row = 0; row < TILE_ROWS; row += 3) {
      for (let column = 0; column < TILE_COLUMNS; column += 3) {
        const colours = drawTile(column, row, FAR_CELLS)?.parts.get('country')?.getAttribute('aColor');
        if (!colours) continue;
        for (let vertex = 0; vertex < colours.count; vertex += 1) {
          if (colours.getX(vertex) < -0.5) dark += 1;
          if (colours.getX(vertex) > 0.5) sandy += 1;
        }
      }
    }
    expect(dark).toBeGreaterThan(500);
    expect(sandy).toBeGreaterThan(20);
  });

  it('draws every islet of the lake data far away: the far lattice has dry points on the smallest of them', () => {
    // A far cell is drawn when one of its corners is over DEEPEST_DRAWN, and shows over the water only where a corner is
    // dry. An islet narrower than a far cell (14.3 m) could fall between the lattice's points and be a lake from afar.
    const step = TILE_SIZE / FAR_CELLS;
    const found: { id: string; dry: number; drawn: number; radius: number }[] = [];
    for (const islet of COUNTRY.islands) {
      let [dry, drawn, radius] = [0, 0, 0];
      for (const [fromX, fromZ, fromRadius, toX, toZ, toRadius] of islet.pieces) {
        radius = Math.max(radius, fromRadius, toRadius);
        const reach = Math.max(fromRadius, toRadius) + step;
        const firstX = Math.ceil((Math.min(fromX, toX) - reach - GROUND_BOX.westX) / step);
        const lastX = Math.floor((Math.max(fromX, toX) + reach - GROUND_BOX.westX) / step);
        const firstZ = Math.ceil((Math.min(fromZ, toZ) - reach - GROUND_BOX.northZ) / step);
        const lastZ = Math.floor((Math.max(fromZ, toZ) + reach - GROUND_BOX.northZ) / step);
        for (let indexZ = firstZ; indexZ <= lastZ; indexZ += 1) {
          for (let indexX = firstX; indexX <= lastX; indexX += 1) {
            const height = terrainHeight(GROUND_BOX.westX + indexX * step, GROUND_BOX.northZ + indexZ * step);
            if (height > 0.3) dry += 1;
            if (height >= DEEPEST_DRAWN) drawn += 1;
          }
        }
      }
      found.push({ id: islet.id, dry, drawn, radius });
    }
    found.sort((first, second) => first.dry - second.dry);
    console.log(`islets far away: ${found.length} in the lake data; fewest dry far-lattice points ${found.slice(0, 3).map((entry) => `${entry.id} ${entry.dry} (radius ${entry.radius} m, ${entry.drawn} over ${DEEPEST_DRAWN} m)`).join(', ')}`);
    expect(found.length).toBeGreaterThan(0);
    // The smallest (26 and 28 m across their piece) keep 2 dry points and 6 drawn ones: none is a lake from afar.
    for (const entry of found) expect(entry.dry, entry.id).toBeGreaterThanOrEqual(2), expect(entry.drawn, entry.id).toBeGreaterThanOrEqual(6);
  });
});
