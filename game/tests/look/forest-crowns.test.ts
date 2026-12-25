import * as THREE from 'three';
import { expect, it } from 'vitest';
import { buildForest, tileIndexAt, TREE_TRIANGLES, type ForestTree } from '../../src/look/forest.ts';
import { CROWN_ROWS, crownAtlas, crownKind } from '../../src/look/forest-crowns.ts';
import { TILE_COLUMNS, TILE_ROWS } from '../../src/look/ground.ts';
import { nearbyTrees } from '../../src/look/shadows.ts';

it('packs two middle-distance crowns and six detailed trees in complete triangle rows', () => {
  const { models, texture } = crownAtlas(TREE_TRIANGLES.near);
  const { width, height, data } = texture.image;
  expect(width).toBe(3 * 3 * TREE_TRIANGLES.near);
  expect(models).toHaveLength(6);
  expect(models[0].first).toBe(2);
  expect(data!.every(Number.isFinite)).toBe(true);
  for (const { first, count } of models) {
    const values = data!.subarray(first * width * 4, (first + count) * width * 4);
    const ys = values.filter((_, i) => i % 12 === 1);
    expect(Math.max(...ys)).toBeGreaterThan(6);
    expect(first + count).toBeLessThanOrEqual(height);
  }
  const kinds = new Set(Array.from({ length: 256 }, (_, i) => crownKind(i * 9, 27)));
  expect(kinds.size).toBe(6);
  texture.dispose();
});

function makeForest(zs: number[]) {
  const tiles = Array.from({ length: TILE_COLUMNS * TILE_ROWS }, (): ForestTree[] => []);
  for (const z of zs) tiles[tileIndexAt(0, z)].push({ x: 0, y: 0, z, yaw: 0, scale: 1, canopy: true });
  return buildForest(tiles);
}

it('moves fine detail with the camera without duplicating shadow casters or losing the original ink', () => {
  const forest = makeForest([-80, 80]);
  const camera = new THREE.PerspectiveCamera(58, 1, .3, 1800);
  const { near } = forest;
  const shadow = new THREE.InstancedMesh(near.geometry, undefined, 2);
  const check = (z: number) => {
    camera.lookAt(0, 0, z);
    camera.updateMatrixWorld();
    forest.update(camera.position, camera, camera.position);
    const ink = near.geometry.getAttribute('aInst');
    expect(near.count).toBeGreaterThan(2);
    const source = near.instanceMatrix.array[14] === z ? 0 : 1;
    expect(ink.getW(source)).toBe(crownKind(0, z) + 9);
    expect(ink.getW(1 - source)).toBe(crownKind(0, -z) + 1);
    for (let i = 2; i < near.count; i++) {
      expect(near.instanceMatrix.array[i * 16 + 14]).toBe(z);
      expect(ink.getW(i)).toBeLessThan(0);
      expect(ink.getX(i)).toBe(ink.getX(source));
    }
    nearbyTrees(near, shadow, 0, 0);
    expect(shadow.count).toBe(2);
  };
  check(-80);
  check(80);
  check(-80);
  forest.update(camera.position);
  expect(near.count).toBe(2);
  check(80);
  shadow.dispose();
  forest.dispose();
});

it('limits the detail buffer in a dense stand and keeps the closest tree', () => {
  const forest = makeForest(Array.from({ length: 360 }, (_, i) => -80 + i / 5));
  const camera = new THREE.PerspectiveCamera();
  forest.update(camera.position, camera);
  expect(forest.near.count).toBeLessThanOrEqual(360 + CROWN_ROWS);
  expect(forest.near.count).toBeGreaterThan(360 + CROWN_ROWS - 70);
  expect(forest.near.instanceMatrix.array[360 * 16 + 14]).toBeCloseTo(-8.2);
  forest.dispose();
});
