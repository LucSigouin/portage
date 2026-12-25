import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { ISLANDS } from '../../src/data/index.ts';
import { groundScale } from '../../src/look/art/field.js';
import { THIN } from '../../src/look/b2/geo.js';
import { KIND } from '../../src/look/b2/detail.js';
import { closeFlora, disposeCloseArt, floraDetail } from '../../src/look/close-art.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { floraFor } from '../../src/look/presets.ts';
import { disposePropLibrary, finePropLibrary, instancedMesh } from '../../src/look/props.ts';
import { scatterIsland } from '../../src/look/scatter.ts';

afterAll(() => {
  disposeCloseArt();
  disposePropLibrary();
});

const triangles = (g: THREE.BufferGeometry) => g.getAttribute('position').count / 3;

function bounds(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position');
  for (const name of ['position', 'aColor', 'aInfo', 'normal', 'aTex']) {
    const attr = g.getAttribute(name);
    expect(attr.count).toBe(p.count);
    expect(attr.array.every(Number.isFinite)).toBe(true);
  }
  g.computeBoundingBox();
  return g.boundingBox!.clone();
}

describe('ground cover at the detail transition', () => {
  it.each(['scrub', 'sedge'] as const)('keeps the %s crown, height and authored variation', (kind) => {
    const forms = finePropLibrary()[kind];
    for (const [variant, middle] of forms.entries()) {
      const near = closeFlora(kind, variant);
      const size = groundScale(kind, variant);
      const full = bounds(near);
      const outline = bounds(middle);
      if (kind === 'sedge') {
        const info = middle.getAttribute('aInfo');
        for (let i = 0; i < info.count; i++) expect(info.getX(i)).not.toBe(THIN);
      }
      expect(near).toBe(closeFlora(kind, variant));
      expect(near).not.toBe(closeFlora(kind, 1 - variant));
      expect(triangles(near)).toBeLessThanOrEqual(kind === 'scrub' ? 3266 : 2818);
      expect(triangles(middle)).toBeLessThanOrEqual(kind === 'scrub' ? 160 : 48);
      expect(Math.abs(full.max.y * size - outline.max.y)).toBeLessThan(0.06);
      for (const axis of ['x', 'z'] as const) {
        expect(Math.abs(full.min[axis] * size - outline.min[axis])).toBeLessThan(0.13);
        expect(Math.abs(full.max[axis] * size - outline.max[axis])).toBeLessThan(0.13);
      }
    }
  });

  it('keeps the original island budget and buries flower stems even on uneven banks', () => {
    const point = new THREE.Vector3();
    const at = new THREE.Matrix4();
    let gap = -Infinity;
    let budget = 0,
      cost = 0;
    for (const island of ISLANDS) {
      const sites = scatterIsland(island, floraFor(island));
      for (const { kind, variant } of sites) {
        if (kind !== 'sedge' && kind !== 'scrub') continue;
        budget += kind === 'scrub' ? 160 : 40;
        cost += triangles(finePropLibrary()[kind][variant]);
      }
      for (const [variant, middle] of finePropLibrary().sedge.entries()) {
        const flowers = sites.filter((site) => site.kind === 'sedge' && site.variant === variant);
        if (!flowers.length) continue;
        const base = instancedMesh(middle, flowers, 17);
        floraDetail(base, 'sedge', variant);
        const positions = middle.getAttribute('position');
        for (let i = 0; i < base.count; i++) {
          base.getMatrixAt(i, at);
          for (let k = 0; k < positions.count; k++) {
            if (positions.getY(k) >= 0) continue;
            point.fromBufferAttribute(positions, k).applyMatrix4(at);
            gap = Math.max(gap, point.y - nearGroundAt(point.x, point.z));
          }
        }
        base.geometry.dispose();
        base.dispose();
      }
    }
    expect(cost).toBeLessThanOrEqual(budget);
    expect(Number.isFinite(gap)).toBe(true);
    expect(gap).toBeLessThan(0);
  });

  it('joins every brown seed head to its green stalk within the original single reed batch', () => {
    for (const [variant, reeds] of finePropLibrary().reed.entries()) {
      const box = bounds(reeds);
      expect(box.min.y).toBeLessThan(0);
      expect(box.max.y).toBeGreaterThan(1);
      expect(triangles(reeds)).toBeLessThanOrEqual(variant ? 192 : 140);
      const info = reeds.getAttribute('aInfo'),
        p = reeds.getAttribute('position');
      const tips = new Set<string>(),
        heads = new Set<string>();
      for (let i = 0; i < p.count; i += 3) {
        if (info.getZ(i) !== KIND.PLAIN) continue;
        const indices = [i, i + 1, i + 2];
        const ring = indices.some((k) => p.getY(k) < 0) ? tips : heads;
        for (const k of indices) if (p.getY(k) > 0) ring.add([p.getX(k), p.getY(k), p.getZ(k)].join(','));
      }
      expect(tips.size).toBe((variant ? 4 : 3) * 3);
      expect([...tips].every((v) => heads.has(v))).toBe(true);
    }
  });
});
