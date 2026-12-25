import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { placementSolids } from '../../src/sim/solids.ts';
import { scatterIsland } from '../../src/sim/scatter.ts';
import { TUNING } from '../../src/data/tuning.ts';
import { floraFor } from '../../src/look/presets.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { ISLANDS, ISLANDS_BY_ID } from '../../src/data/index.ts';
import { KIND } from '../../src/look/b2/detail.js';
import { Builder } from '../../src/look/b2/geo.js';
import { closeFlora, closeNode, disposeCloseArt } from '../../src/look/close-art.ts';
import { disposeLandmarks, landmarkFarGeometry } from '../../src/look/landmarks.ts';
import { disposeDressing, dressIsland } from '../../src/look/world/dressing.ts';
import { clearRockFeet, plantOnRock, stampRockFeet } from '../../src/look/world/cliff-foot.ts';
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
  it('beds hillside spruce and boulders inside their original footprints with a fixed contact wash', () => {
    const island = ISLANDS_BY_ID.fire_tower_ridge;
    const placements = scatterIsland(island, floraFor(island));
    const trees = placements.filter(p => p.kind === 'spruce');
    const rocks = placements.filter(p => p.kind === 'boulder' && p.variant);
    clearRockFeet();
    for (const sites of [trees, rocks]) {
      let embedded = 0;
      for (const site of sites) {
        const planted = plantOnRock(site);
        expect({ ...planted, y: site.y }).toEqual(site);
        expect(planted.y).toBeLessThanOrEqual(site.y);
        if (planted.y < site.y - .15) embedded++;
      }
      expect(embedded).toBeGreaterThan(0);
    }
    const wash = () => {
      const pixels = new Uint8Array(2 * 512 * 512);
      stampRockFeet(pixels, island.center.x, island.center.z, 512, 4);
      return pixels;
    };
    const ink = wash();
    expect(ink.some((v, i) => !(i % 2) && v > 190)).toBe(true);
    expect(ink.some((v, i) => i % 2 && v > 0)).toBe(false);
    clearRockFeet();
    expect(wash().some(Boolean)).toBe(false);
  });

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

  it.each(['bare', 'quartz', 'shelf', 'moss'] as const)('keeps four planted feet and a single mineral field on the %s crag', surface => {
    const build = (bedDepth: number) => {
      const b = new Builder(491);
      splitStone(b, 2, 1.8, 2.4, '#a7a6a6', { rot: [.19, .85, -.16], bedDepth }, surface);
      return b.geometry().attributes;
    };
    const old = build(0);
    const { position, normal, aInfo, aTex } = build(2.05);
    const feet = new Set<string>();
    const seeds = new Set<number>();
    const v = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      if (aInfo.getZ(i) !== KIND.STONE) continue;
      seeds.add(aTex.getW(i));
      expect(v.fromBufferAttribute(normal, i).length()).toBeCloseTo(1, 6);
      if (position.getY(i) >= -2) continue;
      v.fromBufferAttribute(position, i);
      feet.add(v.toArray().join(','));
      v.y += 2.05;
      let distance = Infinity;
      const previous = new THREE.Vector3();
      for (let j = 0; j < old.position.count; j++) {
        distance = Math.min(distance, v.distanceTo(previous.fromBufferAttribute(old.position, j)));
      }
      expect(distance).toBeLessThan(1e-6);
    }
    expect(feet.size).toBe(4);
    expect(seeds.size).toBe(1);
    expect(Math.max(...seeds)).toBeLessThan(-8);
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

  it('beds every corner of each crag into the hillside without moving its footprint', () => {
    const matrix = new THREE.Matrix4();
    const corner = new THREE.Vector3();
    let highest = -Infinity;
    let instances = 0;
    for (const island of ISLANDS) {
      for (const mesh of dressIsland(island).always.children) {
        if (!(mesh instanceof THREE.InstancedMesh) || mesh.name !== 'crag') continue;
        const { position, aTex, aInfo } = mesh.geometry.attributes;
        const blocks = new Map<number, Set<number>>();
        const vertices = new Set<string>();
        for (let i = 0; i < position.count; i++) {
          if (aInfo.getZ(i) !== KIND.STONE) continue;
          const id = aInfo.getX(i);
          if (!blocks.has(id)) blocks.set(id, new Set());
          // Other vertices at the fold lie well above the buried feet.
          if (aTex.getY(i) > -2.35) continue;
          const key = corner.fromBufferAttribute(position, i).toArray().join(',');
          if (vertices.has(key)) continue;
          vertices.add(key);
          blocks.get(id)!.add(i);
        }
        for (const feet of blocks.values()) expect(feet.size).toBe(4);
        for (let j = 0; j < mesh.count; j++) {
          instances++;
          mesh.getMatrixAt(j, matrix);
          for (const feet of blocks.values()) for (const i of feet) {
            corner.fromBufferAttribute(position, i).applyMatrix4(matrix);
            highest = Math.max(highest, corner.y - nearGroundAt(corner.x, corner.z));
          }
        }
      }
    }
    expect(instances).toBeGreaterThan(0);
    expect(highest).toBeGreaterThan(-Infinity);
    expect(highest).toBeLessThan(-.03);
  });

  it('seats the rounded boulders inside their existing scatter footprints on every slope', () => {
    const { position, aTex } = closeFlora('stone').attributes;
    const vertices = new Map<string, THREE.Vector3>();
    for (let i = 0; i < position.count; i++) {
      if (aTex.getW(i) >= 0) continue;
      const p = new THREE.Vector3().fromBufferAttribute(position, i);
      vertices.set(p.toArray().join(','), p);
    }
    expect(vertices.size).toBeGreaterThan(500);
    let air = -Infinity,
      edge = -Infinity;
    for (const island of ISLANDS) {
      for (const site of scatterIsland(island, floraFor(island))) {
        if (site.kind !== 'boulder' || !site.variant) continue;
        const size = (0.53 + 0.22 * site.variant) * site.scale;
        const matrix = new THREE.Matrix4().makeRotationY(site.yaw).scale(new THREE.Vector3(size, size, size));
        matrix.setPosition(site.x, site.y, site.z);
        const circles = placementSolids(island.id, site);
        for (const v of vertices.values()) {
          const p = v.clone().applyMatrix4(matrix);
          if (v.y < -1.5) air = Math.max(air, p.y - nearGroundAt(p.x, p.z));
          else edge = Math.max(edge, Math.min(...circles.map((r) => Math.hypot(p.x - r.x, p.z - r.z) - r.radius)));
        }
      }
    }
    expect([...vertices.values()].filter((v) => v.y < -1.5)).toHaveLength(56);
    expect(air).toBeGreaterThan(-Infinity);
    expect(air).toBeLessThan(0);
    expect(edge).toBeLessThan(TUNING.foot.bodyRadius);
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
