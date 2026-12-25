/**
 * The frame's budget (look/budget.ts), held by counts: the forest as built, from its dearest eye, and the room
 * kept for animals, inside one pass's ceiling.
 */
import { describe, expect, it } from 'vitest';
import { ANIMAL_BUDGET, FOREST_BUDGET, FRAME_BUDGET, ISLAND_BUDGET, SCENE_BEFORE } from '../../src/look/budget.ts';
import { Pollinators } from '../../src/look/world/pollinators.ts';
import { CampSites } from '../../src/look/camp-sites.ts';
import { CROWN_ROWS } from '../../src/look/forest-crowns.ts';
import { TREE_TRIANGLES, buildForest, forestTrees } from '../../src/look/forest.ts';
import { GROUND_BOX, TILE_COLUMNS, TILE_ROWS, TILE_SIZE } from '../../src/look/ground.ts';

describe('the frame budget', () => {
  const forest = buildForest(forestTrees());

  it('holds the forest from every eye: near trees, all trees, triangles and calls of one pass', () => {
    // Every tile's corners and middle as an eye: the near tiles change only where an eye crosses a tile's 650 m line.
    let dearest = { near: 0, triangles: 0, x: 0, z: 0 };
    for (let row = 0; row <= TILE_ROWS; row += 1) {
      for (let column = 0; column <= TILE_COLUMNS; column += 1) {
        for (const [shareX, shareZ] of [[0, 0], [0.5, 0.5]]) {
          const x = GROUND_BOX.westX + (column + shareX) * TILE_SIZE;
          const z = GROUND_BOX.northZ + (row + shareZ) * TILE_SIZE;
          forest.update({ x, z });
          const counted = forest.count();
          if (counted.triangles > dearest.triangles) dearest = { near: counted.near, triangles: counted.triangles, x, z };
        }
      }
    }
    const { trees } = forest.count();
    console.log(`forest budget: ${trees} trees (budget ${FOREST_BUDGET.trees}); dearest eye ${dearest.x}, ${dearest.z}: ${dearest.near} full trees `
      + `(budget ${FOREST_BUDGET.nearTrees}), ${dearest.triangles} triangles a pass (budget ${FOREST_BUDGET.triangles})`);
    expect(trees).toBeLessThanOrEqual(FOREST_BUDGET.trees);
    expect(dearest.near).toBeLessThanOrEqual(FOREST_BUDGET.nearTrees);
    // The camera can fill the entire branch buffer on top of these base tiles.
    expect(dearest.triangles + CROWN_ROWS * TREE_TRIANGLES.near).toBeLessThanOrEqual(FOREST_BUDGET.triangles);
    expect(dearest.triangles).toBe(dearest.near * TREE_TRIANGLES.near + (trees - dearest.near) * TREE_TRIANGLES.far);
    // Two meshes, whatever the count: one call each a pass.
    expect(forest.group.children).toHaveLength(FOREST_BUDGET.calls);
    forest.dispose();
  });

  it('keeps room for wildlife, understory, the hearths and a complete camp preview in one pass', () => {
    const wings = new Pollinators();
    const chalk = new CampSites();
    const insects = wings.mesh.geometry.getAttribute('position').count / 3;
    const sites = chalk.mesh.geometry.index!.count / 3;
    expect(sites).toBeLessThanOrEqual(ISLAND_BUDGET.ringTriangles);
    const plants = ISLAND_BUDGET.roots * 6;
    const fires = ISLAND_BUDGET.hearths * 16 * 96 + ISLAND_BUDGET.smokeSegments * 2;
    const triangles = SCENE_BEFORE.triangles + FOREST_BUDGET.triangles + ANIMAL_BUDGET.animals * ANIMAL_BUDGET.trianglesEach
      + plants + fires + sites + insects + ISLAND_BUDGET.cragTriangles;
    const calls = SCENE_BEFORE.calls + FOREST_BUDGET.calls + ANIMAL_BUDGET.calls + ISLAND_BUDGET.calls;
    wings.dispose();
    chalk.mesh.geometry.dispose();
    console.log(`one pass at most: ${triangles} triangles of ${FRAME_BUDGET.triangles}, ${calls} calls of ${FRAME_BUDGET.calls}`);
    expect(triangles).toBeLessThanOrEqual(FRAME_BUDGET.triangles);
    expect(calls).toBeLessThanOrEqual(FRAME_BUDGET.calls);
  });
});
