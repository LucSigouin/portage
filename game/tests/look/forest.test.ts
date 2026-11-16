/**
 * The forest (stage 4, builder 4c): where its trees stand, and what it costs a frame in instances and triangles.
 * The budget it is held to is `look/budget.ts`.
 */
import { describe, expect, it } from 'vitest';
import { placeAt, shoreGap, walkable } from '../../src/sim/country.ts';
import { terrainHeight } from '../../src/sim/index.ts';
import { FOREST_NEAR, SHORE_FOREST_BAND, TREE_TRIANGLES, buildForest, bushStandIn, forestGeometry, forestTrees } from '../../src/look/forest.ts';

const tiles = forestTrees();
const all = tiles.flat();

describe('the forest', () => {
  it('stands on dry land only, out of the places, the shore band as the stands had it and the bush as a canopy', () => {
    const band = all.filter((tree) => !tree.canopy);
    const canopy = all.filter((tree) => tree.canopy);
    console.log(`forest: ${all.length} trees, ${band.length} in the shore band, ${canopy.length} in the bush canopy, on ${tiles.filter((trees) => trees.length > 0).length} tiles`);
    // The shore stands had 2 4xx trees in the band before stage 4: the band is theirs, tree for tree.
    expect(band.length).toBeGreaterThan(2000);
    expect(canopy.length).toBeGreaterThan(band.length * 4);
    for (const tree of all) {
      expect(terrainHeight(tree.x, tree.z)).toBeGreaterThan(1);
      expect(placeAt(tree.x, tree.z)).toBeNull();
      expect(tree.y).toBeCloseTo(terrainHeight(tree.x, tree.z) - 0.3, 5);
    }
    for (const tree of band) {
      const gap = shoreGap(tree.x, tree.z);
      expect(gap).toBeGreaterThanOrEqual(SHORE_FOREST_BAND.from);
      expect(gap).toBeLessThanOrEqual(SHORE_FOREST_BAND.to);
    }
    for (const tree of canopy) expect(shoreGap(tree.x, tree.z)).toBeGreaterThan(SHORE_FOREST_BAND.to);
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
});
