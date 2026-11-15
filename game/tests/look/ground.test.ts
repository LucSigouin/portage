/**
 * The ground as tiles, checked without a graphics card:
 *
 * - every vertex stands at the rules' `terrainHeight`, far and near;
 * - tiles meet with no gap: far beside far and near beside near share their edge to the bit, and a near
 *   tile beside a far one lies on the far tile's line;
 * - the whole country from far off is under 100 000 triangles, and nothing is built under open water;
 * - near drawings are built as the eye comes, never more than 16 shown or 20 kept, and a still eye changes nothing;
 * - where more than 16 tiles ask to be near, an eye going back and forth trades none of them;
 * - every triangle faces up and every vertex normal is the rules' slope;
 * - today's cover is the island world's: each island its own preset, sand at its landing, the wall to its forest.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ISLANDS, spotPosition } from '../../src/data/index.ts';
import { terrainHeight } from '../../src/sim/index.ts';
import {
  DEEPEST_DRAWN, FAR_CELLS, GROUND_BOX, NEAR_CELLS, NEAR_TILES_KEPT, NEAR_TILES_SHOWN, TILE_COLUMNS, TILE_ROWS, TILE_SIZE,
  buildGround, drawTile, latticeX, latticeZ, laySide, tileDistance,
} from '../../src/look/ground.ts';
import type { Ground, TileDrawing } from '../../src/look/ground.ts';
import { presetIdFor } from '../../src/look/presets.ts';
import { groundCover } from '../../src/look/terrain.ts';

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

  it('stand every vertex at the rules\' height: 500 seeded vertices, far and near', () => {
    const random = seeded(20261115);
    let checked = 0;
    const check = (drawing: TileDrawing): void => {
      const used = usedVertices(drawing);
      const vertex = used[Math.floor(random() * used.length)];
      const [x, y, z] = [drawing.positions[vertex * 3], drawing.positions[vertex * 3 + 1], drawing.positions[vertex * 3 + 2]];
      // The mesh holds 32-bit numbers: the rules' height, rounded to one.
      expect(Math.abs(y - Math.fround(terrainHeight(x, z)))).toBeLessThan(1e-6);
      checked += 1;
    };
    // 300 from the far drawings: two from every tile that is built, so no tile goes unlooked at, the rest from anywhere.
    expect(builtFar.length * 2).toBeLessThanOrEqual(300);
    for (const [, drawing] of builtFar) for (let count = 0; count < 2; count += 1) check(drawing);
    while (checked < 300) check(builtFar[Math.floor(random() * builtFar.length)][1]);
    // 200 from near drawings: the tile under each island's middle, in turn.
    const near = ISLANDS.map((island) => tileOf(island.center.x, island.center.z)).map(({ column, row }) => drawTile(column, row, NEAR_CELLS)!);
    for (let count = 0; count < 200; count += 1) check(near[count % near.length]);
    expect(checked).toBe(500);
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
          expect(point.x).toBeCloseTo(before.x + (after.x - before.x) * share, 5);
          expect(point.z).toBeCloseTo(before.z + (after.z - before.z) * share, 5);
          expect(Math.abs(point.y - (before.y + (after.y - before.y) * share))).toBeLessThan(1e-4);
        });
        // And laid back, it is the rules' own height again.
        laySide(here, side, false);
        for (const point of sidePoints(here, side)) expect(Math.abs(point.y - Math.fround(terrainHeight(point.x, point.z)))).toBeLessThan(1e-6);
      }
    }
  });

  it('draw the whole country from far off in under 100 000 triangles, and a near tile in no more than 8192', () => {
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
    // The old lake is mostly open water.
    expect(open).toBeGreaterThanOrEqual(50);
    expect(builtFar.length).toBeLessThanOrEqual(TILE_COLUMNS * TILE_ROWS - open);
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

  it('face every triangle up, and give every vertex the normal of the rules\' slope there', () => {
    // Every far drawing, and the near drawing under each island's middle.
    const drawings = [...builtFar.map(([, drawing]) => drawing), ...ISLANDS.map((island) => tileOf(island.center.x, island.center.z)).map(({ column, row }) => drawTile(column, row, NEAR_CELLS)!)];
    let triangles = 0;
    let vertices = 0;
    let widest = 0;
    for (const drawing of drawings) {
      const step = TILE_SIZE / drawing.cells;
      const place = (vertex: number): [number, number, number] => [drawing.positions[vertex * 3], drawing.positions[vertex * 3 + 1], drawing.positions[vertex * 3 + 2]];
      for (const geometry of drawing.parts.values()) {
        expect(geometry.getAttribute('aColor'), 'the terrain shader reads the sand from aColor').toBeDefined();
        const index = geometry.getIndex()!.array as ArrayLike<number>;
        // The triangle's own normal, by its winding: the graphics card throws away a triangle wound the other way.
        for (let offset = 0; offset < index.length; offset += 3) {
          const [first, second, third] = [place(index[offset]), place(index[offset + 1]), place(index[offset + 2])];
          const ownNormalY = (second[2] - first[2]) * (third[0] - first[0]) - (second[0] - first[0]) * (third[2] - first[2]);
          if (!(ownNormalY > 0)) throw new Error(`a triangle faces down at ${first[0]}, ${first[2]} (${drawing.cells} cells): its own normal's y is ${ownNormalY}`);
          triangles += 1;
        }
      }
      // The vertex normal against the slope of `terrainHeight` one cell each way: the angle between them.
      const normal = [...drawing.parts.values()][0].getAttribute('normal');
      for (const vertex of usedVertices(drawing)) {
        const [x, , z] = place(vertex);
        const slope = new THREE.Vector3(terrainHeight(x - step, z) - terrainHeight(x + step, z), 2 * step, terrainHeight(x, z - step) - terrainHeight(x, z + step)).normalize();
        const drawn = new THREE.Vector3(normal.getX(vertex), normal.getY(vertex), normal.getZ(vertex));
        expect(Math.abs(drawn.length() - 1)).toBeLessThan(1e-5);
        expect(drawn.y).toBeGreaterThan(0);
        widest = Math.max(widest, THREE.MathUtils.radToDeg(drawn.angleTo(slope)));
        vertices += 1;
      }
    }
    console.log(`facing: ${triangles} triangles all up, ${vertices} vertex normals, widest angle from the rules' slope ${widest.toFixed(4)} degrees`);
    expect(triangles).toBeGreaterThan(10_000);
    expect(vertices).toBeGreaterThan(10_000);
    expect(widest).toBeLessThan(1);
  });
});

/** The tiles shown on their near drawing, as "column,row", in order. */
function fineTiles(ground: Ground): string[] {
  const fine = new Set<string>();
  for (const mesh of ground.group.children as THREE.Mesh[]) {
    const positions = mesh.geometry.getAttribute('position');
    if (!mesh.visible || Math.sqrt(positions.count) - 1 !== NEAR_CELLS) continue;
    const tile = tileOf(positions.getX(0) + 1, positions.getZ(0) + 1);
    fine.add(`${tile.column},${tile.row}`);
  }
  return [...fine].sort();
}

/** How many built tiles are within the fine ground's range of an eye. */
const tilesInRange = (x: number, z: number): number => builtFar.filter(([key]) => {
  const [column, row] = key.split(',').map(Number);
  return tileDistance(column, row, x, z) < 420;
}).length;

describe('the ground as the eye moves', () => {
  // More tiles ask to be near than the 16 that may be. Two of them the same distance off must not trade places
  // each time the eye moves a few metres: Home Knoll's middle and landing are on x = 0, where a new player stands.
  // The eye that wants the most (22 tiles) is at 0, -500: the nearest place to it where two tiles tie is 21 m off,
  // between x = 19 and 20 at z = -510, so the walk goes there. With the gap taken out the first walk trades 40 times and the second 20.
  for (const [name, x, z] of [['Home Knoll, where a new player stands', 0, 1150], ['21 m from 0, -500, the eye that wants the most', 20, -510]] as const) {
    it(`trades no tile as the eye goes back and forth across ${x}, ${z} (${name})`, () => {
      expect(tilesInRange(x, z)).toBeGreaterThan(NEAR_TILES_SHOWN);
      // Across x first (the review's walk at Home Knoll), then along it, then both diagonals.
      for (const [alongX, alongZ] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
        const ground = buildGround();
        const eyeAt = (offset: number): { x: number; z: number } => ({ x: x + alongX * offset, z: z + alongZ * offset });
        ground.update(eyeAt(-6));
        const first = { count: ground.count(), fine: fineTiles(ground) };
        expect(first.count.near).toBe(NEAR_TILES_SHOWN);
        expect(first.fine.length).toBe(NEAR_TILES_SHOWN);
        // 20 crossings of 12 m, a metre at a time, as a walk would be.
        let changes = 0;
        let last = first;
        for (let crossing = 0; crossing < 20; crossing += 1) {
          for (let pace = 1; pace <= 12; pace += 1) {
            ground.update(eyeAt(crossing % 2 === 0 ? -6 + pace : 6 - pace));
            const now = { count: ground.count(), fine: fineTiles(ground) };
            if (now.count.triangles !== last.count.triangles || now.count.kept !== last.count.kept || now.fine.join(' ') !== last.fine.join(' ')) changes += 1;
            last = now;
          }
        }
        expect(changes, `updates that changed the shown ground, walking ${alongX}, ${alongZ}`).toBe(0);
        expect(last.fine).toEqual(first.fine);
        expect(last.count).toEqual(first.count);
        ground.dispose();
      }
    });
  }

  it('keeps a tile that lost its place ready: out 150 m and back builds nothing on the way back', () => {
    let asked = 0;
    const ground = buildGround(groundCover, (x, z) => {
      asked += 1;
      return terrainHeight(x, z);
    });
    const home = { x: 0, z: 1150 };
    ground.update(home);
    const atHome = fineTiles(ground);
    let lostOnTheWay = 0;
    for (let z = home.z - 5; z >= home.z - 150; z -= 5) {
      ground.update({ x: home.x, z });
      lostOnTheWay = Math.max(lostOnTheWay, atHome.filter((key) => !fineTiles(ground).includes(key)).length);
    }
    // The walk out did trade tiles: some of home's went far, and wait as idle drawings.
    expect(lostOnTheWay).toBeGreaterThan(0);
    expect(ground.count().kept).toBeGreaterThan(ground.count().near);
    const askedOut = asked;
    for (let z = home.z - 145; z <= home.z; z += 5) ground.update({ x: home.x, z });
    // One near tile built is 4489 heights asked (67 by 67).
    expect(asked - askedOut, 'heights asked of the rules on the way back').toBe(0);
    ground.dispose();
  });

  it('still gives the nearest tiles their near drawings on a long paddle, 16 shown and 20 kept at most', () => {
    const ground = buildGround();
    let most = { near: 0, kept: 0 };
    // From Home Knoll up the lake past the eye that wants the most, 25 m at a time.
    for (let z = 1150; z >= -900; z -= 25) {
      ground.update({ x: 0, z });
      const count = ground.count();
      most = { near: Math.max(most.near, count.near), kept: Math.max(most.kept, count.kept) };
      expect(count.near).toBeLessThanOrEqual(NEAR_TILES_SHOWN);
      expect(count.kept).toBeLessThanOrEqual(NEAR_TILES_KEPT);
      // The gap must not hold a far-off tile's place against the ground under the canoe.
      const fine = fineTiles(ground);
      for (const [key] of builtFar) {
        const [column, row] = key.split(',').map(Number);
        if (tileDistance(column, row, 0, z) < 50) expect(fine, `tile ${key} with the eye at 0, ${z}`).toContain(key);
      }
    }
    expect(most.near).toBe(NEAR_TILES_SHOWN);
    expect(most.kept).toBeGreaterThan(NEAR_TILES_SHOWN);
    ground.dispose();
  });

  it('shows near drawings round the eye and far ones elsewhere, no more than 16 shown or 20 kept, and changes nothing for a still eye', () => {
    const ground = buildGround();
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
    expect(atHome.near).toBeLessThanOrEqual(NEAR_TILES_SHOWN);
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

    // Every island in turn: never more than 16 near drawings shown, or 20 kept.
    for (const island of ISLANDS) {
      ground.update({ x: island.center.x, z: island.center.z });
      const count = ground.count();
      expect(count.near).toBeLessThanOrEqual(NEAR_TILES_SHOWN);
      expect(count.kept).toBeLessThanOrEqual(NEAR_TILES_KEPT);
    }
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

describe('what the ground wears today', () => {
  it('is each island\'s own preset on its dome, sand at its landing, and the valley\'s green on the wall as high as its forest', () => {
    for (const island of ISLANDS) {
      expect(groundCover.coverAt(island.center.x, island.center.z)).toBe(presetIdFor(island));
      const landing = spotPosition(island, island.landing);
      expect(groundCover.sandAt(landing.x, landing.z)).toBe(1);
      expect(groundCover.sandAt(island.center.x + 4000, island.center.z)).toBe(0);
    }
    // The east wall at z = 0: the shore is at x = 1100.
    expect(groundCover.coverAt(1130, 0)).toBe('valley');
    expect(groundCover.coverAt(1161, 0)).toBe('valley');
    expect(groundCover.coverAt(1163, 0)).toBeNull();
    expect(groundCover.coverAt(1390, 0)).toBeNull();
  });
});
