/**
 * The forest (stage 4, builder 4c): where its trees stand, and what it costs a frame in instances and triangles.
 * The budget it is held to is `look/budget.ts`.
 */
import { describe, expect, it } from 'vitest';
import { COUNTRY } from '../../src/data/country.ts';
import { COUNTRY_BOX, bushEdge, placeAt, shoreGap, walkable } from '../../src/sim/country.ts';
import { trailDistance } from '../../src/sim/lakes.ts';
import { terrainHeight } from '../../src/sim/index.ts';
import { BUSH_FRINGE, CANOPY, CANOPY_LOWEST, FOREST_NEAR, SHORE_FOREST_BAND, TREE_TRIANGLES, buildForest, bushStandIn, forestGeometry, forestTrees, tileIndexAt } from '../../src/look/forest.ts';
import { TILE_SIZE } from '../../src/look/ground.ts';

const tiles = forestTrees();
const all = tiles.flat();

describe('the forest', () => {
  it('stands on dry land only, out of the places, the shore band as the stands had it and the bush as a canopy', () => {
    const band = all.filter((tree) => !tree.canopy);
    const canopy = all.filter((tree) => tree.canopy);
    console.log(`forest: ${all.length} trees, ${band.length} in the shore band, ${canopy.length} in the bush canopy, on ${tiles.filter((trees) => trees.length > 0).length} tiles`);
    // The band is the shore stands' rule on walkable ground only (1 587 trees): past the bush's wall the canopy stands,
    // so the band lost its trees from the wall to 58 m (2 4xx before, review-wave4 fix 1). The lore's five places
    // took it to 1 344 (measured): their plans are clear of the forest, and their divides thin Hush Lake's band.
    expect(band.length).toBeGreaterThan(1300);
    expect(band.every((tree) => walkable(tree.x, tree.z) || bushEdge(tree.x, tree.z) <= 0)).toBe(true);
    expect(canopy.length).toBeGreaterThan(band.length * 4);
    for (const tree of all) {
      // Dry land: the band above 1 m as the stands had it, the canopy above the waterline (map-divide; 0.4 m before).
      expect(terrainHeight(tree.x, tree.z)).toBeGreaterThan(tree.canopy ? CANOPY_LOWEST : 1);
      expect(placeAt(tree.x, tree.z)).toBeNull();
      expect(tree.y).toBeCloseTo(terrainHeight(tree.x, tree.z) - 0.3, 5);
    }
    for (const tree of band) {
      const gap = shoreGap(tree.x, tree.z);
      expect(gap).toBeGreaterThanOrEqual(SHORE_FOREST_BAND.from);
      expect(gap).toBeLessThanOrEqual(SHORE_FOREST_BAND.to);
    }
    // The canopy stands in the bush, from its wall on (fix 1): not past a fixed 58 m from the water.
    for (const tree of canopy) expect(bushEdge(tree.x, tree.z)).toBeGreaterThan(0);
    expect(CANOPY_LOWEST).toBeGreaterThan(0);
    expect(CANOPY_LOWEST).toBeLessThanOrEqual(0.1);
  });

  it('draws a tree in 28 triangles near and 3 far', () => {
    const { near, far } = forestGeometry();
    expect(near.getAttribute('position').count / 3).toBe(TREE_TRIANGLES.near);
    expect(far.getAttribute('position').count / 3).toBe(TREE_TRIANGLES.far);
  });

  it('draws full trees on the tiles within reach and spires on the rest, refilled only when the near tiles change', () => {
    const forest = buildForest(tiles);
    forest.update({ x: -800, z: -1320 });
    const first = forest.count();
    console.log(`forest from the lawn eye (-800, -1320): ${first.near} full trees on ${first.nearTiles} tiles, ${first.far} spires, ${first.triangles} triangles a pass`);
    expect(first.near + first.far).toBe(all.length);
    expect(first.near).toBeGreaterThan(1000);
    // The folded spires of the near tiles: drawn at no size (a zero scale).
    const matrices = forest.far.instanceMatrix.array as Float32Array;
    let folded = 0;
    for (let tree = 0; tree < all.length; tree += 1) if (matrices[tree * 16 + 5] === 0) folded += 1;
    expect(folded).toBe(first.near);
    // A step that crosses no tile's line changes nothing.
    const version = forest.near.instanceMatrix.version;
    forest.update({ x: -799, z: -1320 });
    expect(forest.near.instanceMatrix.version).toBe(version);
    // Far off, every near tree is someone else's: the counts move with the eye.
    forest.update({ x: 700, z: 1300 });
    expect(forest.count().near + forest.count().far).toBe(all.length);
    expect(FOREST_NEAR).toBe(650);
    forest.dispose();
  });

  it('plants no bush canopy where a walker may stand: trails and the shore band stay clear (the bush rule, not a stand-in)', () => {
    const onWalkable = (trees: typeof all) => trees.filter((tree) => tree.canopy && walkable(tree.x, tree.z)).length;
    expect(onWalkable(all)).toBe(0);
    // The stand-in the forest was built on (a plain 40 m band) plants canopy on walkable ground: this check tells them apart.
    expect(onWalkable(forestTrees(bushStandIn).flat())).toBeGreaterThan(0);
  });

  it('plants no shore-band tree on a portage trail: the worn path stays open for the carry (wave 6 merge)', () => {
    const onTrail = tiles.flat().filter((tree) => !tree.canopy && trailDistance(COUNTRY, tree.x, tree.z) < 3);
    expect(onTrail).toEqual([]);
  });

  it('closes at the bush wall: wherever a walker is stopped by dry bush outside a place, a tree stands within 12 m (review-wave4 fix 1)', () => {
    const atTheWall = (trees: typeof all): { edge: number; seen: number } => {
      const cell = 12;
      const grid = new Map<string, typeof all>();
      for (const tree of trees) {
        if (!tree.canopy) continue;
        const key = `${Math.floor(tree.x / cell)},${Math.floor(tree.z / cell)}`;
        (grid.get(key) ?? grid.set(key, []).get(key)!).push(tree);
      }
      const treeNear = (x: number, z: number): boolean => {
        for (let a = -1; a <= 1; a += 1) for (let b = -1; b <= 1; b += 1) {
          for (const tree of grid.get(`${Math.floor(x / cell) + a},${Math.floor(z / cell) + b}`) ?? []) {
            if ((tree.x - x) ** 2 + (tree.z - z) ** 2 <= cell * cell) return true;
          }
        }
        return false;
      };
      let edge = 0;
      let seen = 0;
      for (let z = COUNTRY_BOX.northZ; z < COUNTRY_BOX.southZ; z += 8) {
        for (let x = COUNTRY_BOX.westX; x < COUNTRY_BOX.eastX; x += 8) {
          if (!walkable(x, z)) continue;
          const step = [[8, 0], [-8, 0], [0, 8], [0, -8]].find(([a, b]) => bushEdge(x + a, z + b) > 0 && terrainHeight(x + a, z + b) > 0.4 && placeAt(x + a, z + b) === null);
          if (!step) continue;
          edge += 1;
          if (treeNear(x + step[0], z + step[1])) seen += 1;
        }
      }
      return { edge, seen };
    };
    const now = atTheWall(all);
    console.log(`the wall: a tree within 12 m at ${now.seen} of ${now.edge} dry wall spots`);
    // Measured 1 338 of 1 351 (99.0 %; 1 334 before map-divide); with the canopy from 58 m (the first form) it was 164 of 1 351 (12.1 %).
    expect(now.seen / now.edge).toBeGreaterThan(0.95);
  });
  it('keeps each tile\'s trees on its own tile: no seam of doubled canopy every 200 m, none off the ground (map-divide)', () => {
    // 200 m is 22.2 cells of 9 m: the 23rd cell of a tile ran 7 m into the next tile, so every tile line had a strip
    // of canopy at twice the density (7 216 trees of 109 201), and the east and south edges trees past the ground.
    expect(TILE_SIZE / CANOPY.spacing % 1).not.toBe(0);
    tiles.forEach((trees, index) => {
      for (const tree of trees) expect(tileIndexAt(tree.x, tree.z)).toBe(index);
    });
  });

  it('rims the bush\'s waterline with young spruce: a tree within 5 m all along it, no gap of open shore to read as a landing (map-divide)', () => {
    // Dry bush ground within the fringe's reach of the water, every 4 m, outside the places: the nearest tree of all.
    const cell = 8;
    const grid = new Map<string, typeof all>();
    for (const tree of all) {
      const key = `${Math.floor(tree.x / cell)},${Math.floor(tree.z / cell)}`;
      (grid.get(key) ?? grid.set(key, []).get(key)!).push(tree);
    }
    const nearest = (x: number, z: number): number => {
      let best = Infinity;
      for (let a = -1; a <= 1; a += 1) for (let b = -1; b <= 1; b += 1) {
        for (const tree of grid.get(`${Math.floor(x / cell) + a},${Math.floor(z / cell) + b}`) ?? []) best = Math.min(best, Math.hypot(tree.x - x, tree.z - z));
      }
      return best;
    };
    const gaps: number[] = [];
    for (let x = COUNTRY_BOX.westX; x < COUNTRY_BOX.eastX; x += 4) {
      for (let z = COUNTRY_BOX.northZ; z < COUNTRY_BOX.southZ; z += 4) {
        const gap = shoreGap(x, z);
        if (gap < 0 || gap > BUSH_FRINGE.reach || terrainHeight(x, z) <= CANOPY_LOWEST || bushEdge(x, z) <= 0 || placeAt(x, z) !== null) continue;
        gaps.push(nearest(x, z));
      }
    }
    gaps.sort((a, b) => a - b);
    const within = gaps.filter((gap) => gap <= 5).length / gaps.length;
    console.log(`the bush's waterline: ${gaps.length} spots, nearest tree median ${gaps[gaps.length >> 1].toFixed(1)} m, 90th ${gaps[Math.floor(gaps.length * 0.9)].toFixed(1)} m, within 5 m ${(100 * within).toFixed(1)} %`);
    // Measured 98.5 % (median 1.9 m, 90th 3.5 m); the canopy alone, down to the waterline, 62.2 % (median 4.3, 90th 7.6).
    // The side lakes (wave 7) seated five places on shores that were bush, and a place's ground is no bush: measured
    // 2 933 spots, 98.3 % within 5 m (median 1.9, 90th 3.5). The count is the guard that the walk is not empty.
    expect(gaps.length).toBeGreaterThan(2500);
    expect(within).toBeGreaterThanOrEqual(0.95);
    // Young spruce: smaller than the canopy behind them, so the edge steps up into the bush.
    expect(BUSH_FRINGE.scale.most).toBeLessThan(CANOPY.scale.least);
  });

  it('comes down to the water where the bush does: a tree within 12 m of every low bush spot (map-divide)', () => {
    // The strip the bush rule makes at a divide: dry ground 0 to 0.4 m up that a walker may not stand on. Every 8 m
    // over the country's box (the method of wave4fix2/tools/divide-strip.mjs), the nearest forest tree must be within
    // 12 m, or the player sees open beach and walks into "Thick bush to the water".
    const cell = 12;
    const grid = new Map<string, typeof all>();
    for (const tree of all) {
      const key = `${Math.floor(tree.x / cell)},${Math.floor(tree.z / cell)}`;
      (grid.get(key) ?? grid.set(key, []).get(key)!).push(tree);
    }
    const treeNear = (x: number, z: number): boolean => {
      for (let a = -1; a <= 1; a += 1) for (let b = -1; b <= 1; b += 1) {
        for (const tree of grid.get(`${Math.floor(x / cell) + a},${Math.floor(z / cell) + b}`) ?? []) {
          if ((tree.x - x) ** 2 + (tree.z - z) ** 2 <= cell * cell) return true;
        }
      }
      return false;
    };
    let strip = 0;
    let seen = 0;
    for (let x = COUNTRY_BOX.westX; x < COUNTRY_BOX.eastX; x += 8) {
      for (let z = COUNTRY_BOX.northZ; z < COUNTRY_BOX.southZ; z += 8) {
        const height = terrainHeight(x, z);
        if (height <= 0 || height > 0.4 || bushEdge(x, z) <= 0) continue;
        strip += 1;
        if (treeNear(x, z)) seen += 1;
      }
    }
    console.log(`the low bush strip: a tree within 12 m at ${seen} of ${strip} spots (${(100 * seen / strip).toFixed(1)} %)`);
    // Measured 1 390 of 1 395 (99.6 %); on d886a5d (canopy only above 0.4 m) 683 of 1 395 (49.0 %). With the side
    // lakes' places (wave 7), whose low shores are place ground and no bush: 963 of 964 (99.9 %). The count guards
    // that the walk is not empty.
    expect(strip).toBeGreaterThan(800);
    expect(seen / strip).toBeGreaterThanOrEqual(0.95);
  });
});
