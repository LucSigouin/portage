import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { ISLANDS_BY_ID } from '../../src/data/index.ts';
import { KIND } from '../../src/look/b2/detail.js';
import { Builder } from '../../src/look/b2/geo.js';
import { closeFlora, closeNode, disposeCloseArt } from '../../src/look/close-art.ts';
import { disposeLandmarks, landmarkFarGeometry } from '../../src/look/landmarks.ts';
import { disposeDressing, dressIsland } from '../../src/look/world/dressing.ts';
import { splitStone } from '../../src/look/world/granite.ts';

afterAll(() => {
  disposeCloseArt();
  disposeDressing();
  disposeLandmarks();
});

// Multiple washes within one ink outline, all carrying the stone shader's grain.
function stoneWashes(g: THREE.BufferGeometry): number[] {
  const { aColor, aInfo } = g.attributes;
  const byId = new Map<number, Set<string>>();
  for (let i = 0; i < aInfo.count; i++) {
    if (aInfo.getZ(i) !== KIND.STONE) continue;
    const id = aInfo.getX(i);
    if (!byId.has(id)) byId.set(id, new Set());
    byId.get(id)!.add(new THREE.Color().fromBufferAttribute(aColor, i).getHexString());
  }
  return [...byId.values()].map(colours => colours.size);
}

describe('weathered Shield granite', () => {
  it.each(['bare', 'quartz', 'shelf', 'moss'] as const)('keeps the %s stone outward facing with the original ink and layout rolls', surface => {
    const b = new Builder(401);
    const reference = new Builder(401);
    splitStone(b, 2, 3, 1.5, '#a7a6a6', {}, surface);
    reference.box(2, 3, 1.5, '#a7a6a6');
    if (surface === 'moss') reference.box(1, .08, 1, '#a4ad7a');
    expect(b.rand()).toBe(reference.rand());
    const g = b.geometry();
    const { position, normal, aInfo } = g.attributes;
    expect(position.count).toBeLessThanOrEqual(reference.geometry().attributes.position.count);
    expect(new Set(Array.from({ length: aInfo.count }, (_, i) => aInfo.getX(i))).size).toBe(surface === 'moss' ? 2 : 1);
    expect(stoneWashes(g)).toEqual([surface === 'quartz' || surface === 'shelf' ? 4 : 3]);
    for (let i = 0; i < position.count; i += 3) {
      const p = new THREE.Vector3().fromBufferAttribute(position, i);
      const n = new THREE.Vector3().fromBufferAttribute(normal, i);
      expect(n.dot(p)).toBeGreaterThan(0);
      expect(Math.max(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z))).toBeLessThan(1);
    }
  });

  it('draws the crags at Dad’s and the offshore skerries as individual split stones in their existing batches', () => {
    const shapes = (island: 'dads_lean_to' | 'quarry_face', kind: string) => dressIsland(ISLANDS_BY_ID[island]).always.children
      .filter((mesh): mesh is THREE.InstancedMesh => mesh instanceof THREE.InstancedMesh && mesh.name === kind)
      .map(mesh => mesh.geometry);
    const rocks = [...shapes('dads_lean_to', 'crag'), ...shapes('quarry_face', 'skerry')];
    expect(rocks.map(g => stoneWashes(g).length)).toEqual([3, 4, 5, 4]);
    rocks.forEach((g, i) => {
      expect(Math.min(...stoneWashes(g))).toBeGreaterThanOrEqual(3);
      expect(g.attributes.position.count / 3).toBeLessThanOrEqual([48, 48, 60, 48][i]);
      expect(g.groups).toHaveLength(0);
    });

    // The five stones behind the lean-to used to line up like a row of pale blocks.
    const { aInfo, position } = rocks[2].attributes;
    const peaks = new Map<number, number>();
    for (let i = 0; i < position.count; i++) {
      const id = aInfo.getX(i);
      peaks.set(id, Math.max(peaks.get(id) ?? -Infinity, position.getY(i)));
    }
    const [crest, next] = [...peaks.values()].sort((a, b) => b - a);
    expect(crest - next).toBeGreaterThan(.35);
  });

  it('pays for the shoulder bands and quarry splits within each original drawing', () => {
    const drawings = [closeFlora('stone'), closeNode('stone_outcrop', false), closeNode('stone_outcrop', true), landmarkFarGeometry('quarry_cut')];
    drawings.forEach((g, i) => {
      expect(Math.max(...stoneWashes(g))).toBeGreaterThanOrEqual(3);
      expect(g.attributes.position.count / 3).toBeLessThanOrEqual([4556, 12108, 10940, 1034][i]);
      expect(g.groups).toHaveLength(0);
    });
  });
});
