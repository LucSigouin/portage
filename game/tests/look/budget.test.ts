/**
 * The frame's budget (look/budget.ts), held by counts: the forest as built, from its dearest eye, and the room
 * kept for animals, inside one pass's ceiling.
 */
import { describe, expect, it } from 'vitest';
import { ANIMAL_BUDGET, FOREST_BUDGET, FRAME_BUDGET, SCENE_BEFORE } from '../../src/look/budget.ts';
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
    expect(dearest.triangles).toBeLessThanOrEqual(FOREST_BUDGET.triangles);
    expect(dearest.triangles).toBe(dearest.near * TREE_TRIANGLES.near + trees * TREE_TRIANGLES.far);
    // Two meshes, whatever the count: one call each a pass.
    expect(forest.group.children).toHaveLength(FOREST_BUDGET.calls);
  });

  it('keeps room for the animals inside one pass of the frame', () => {
    const triangles = SCENE_BEFORE.triangles + FOREST_BUDGET.triangles + ANIMAL_BUDGET.animals * ANIMAL_BUDGET.trianglesEach;
    const calls = SCENE_BEFORE.calls + FOREST_BUDGET.calls + ANIMAL_BUDGET.calls;
    console.log(`one pass at most: ${triangles} triangles of ${FRAME_BUDGET.triangles}, ${calls} calls of ${FRAME_BUDGET.calls}`);
    expect(triangles).toBeLessThanOrEqual(FRAME_BUDGET.triangles);
    expect(calls).toBeLessThanOrEqual(FRAME_BUDGET.calls);
  });
});
