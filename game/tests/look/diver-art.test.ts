import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PAINTED } from '../../src/look/animals/sculpt.ts';
import { poseLoon } from '../../src/look/animals/birds.ts';
import { illustratedModel } from '../../src/look/animals/illustrated.ts';
import { Pose, act, placement, writePose } from '../../src/look/animals/rig.ts';

describe('painted loon family', () => {
  for (const name of ['loon', 'loonChick'] as const) {
    it(name + ' stays within the detailed bird allocation', () => {
      const model = illustratedModel(name)!;
      expect(model.triangles).toBeLessThan(6000);
    });
  }

  it('lays the chick’s down across each triangle without a collapsed brush fold', () => {
    const model = illustratedModel('loonChick')!;
    let patches = 0;
    for (let v = 0; v < model.vertices; v += 3) {
      const k = v * 4;
      if (model.info[k + 2] !== PAINTED.DOWN) continue;
      const dx = model.tex[k + 4] - model.tex[k], dy = model.tex[k + 5] - model.tex[k + 1];
      const ex = model.tex[k + 8] - model.tex[k], ey = model.tex[k + 9] - model.tex[k + 1];
      // A fold between two vertices compresses the stroke coordinates
      // to the same line and covers the entire face with one streak.
      expect(Math.abs(dx * ey - ex * dy)).toBeGreaterThan(1e-6);
      patches++;
    }
    expect(patches).toBeGreaterThan(1000);
  });

  it('draws the upper and lower bill in one continuous shell at the cheek', () => {
    const model = illustratedModel('loonChick')!;
    const head = model.partNames.indexOf('head');
    // At the root of the beak the old three overlapping pieces left
    // two notches. Slice across the gape through the first 2 cm.
    const rings = new Map<number, Set<number>>();
    for (let v = 0; v < model.vertices; v++) {
      if (model.part[v] !== head) continue;
      const p = new Vector3().fromArray(model.position, 3 * v);
      if (p.z >= -.172 || p.z < -.197 || p.x < 0) continue;
      const ring = rings.get(p.z) ?? new Set();
      if (p.x === 0) ring.add(p.y);
      rings.set(p.z, ring);
    }
    expect(rings.size).toBeGreaterThan(1);
    for (const heights of rings.values()) expect(heights.size).toBe(2);
  });

  it('keeps wings seated during a stretch and tucks every flight feather away at rest', () => {
    const model = illustratedModel('loon')!;
    const pose = new Pose(model), skin = model.skin!;
    const matrices = model.partNames.map(() => new Matrix4());
    const data = new Float32Array(matrices.length * 16);
    const p = new Vector3(), q = new Vector3();
    for (const side of ['R', 'L']) {
      const arm = pose.index('arm' + side), hand = pose.index('hand' + side);
      const pivot = new Vector3().fromArray(model.pivots, 3 * arm);
      for (let i = 0; i <= 30; i++) {
        const t = i / 10, lift = Math.sin(Math.PI * i / 30);
        poseLoon(pose, { ...act(), t, lift });
        writePose(pose, placement(), data, 0, matrices);
        // The field renderer applies both weights even if the wing
        // scale is zero. The viewer alone won't catch stray feathers.
        let nearest = Infinity, farthest = 0;
        for (let v = 0; v < model.vertices; v++) {
          if (model.part[v] !== arm && model.part[v] !== hand) continue;
          const k = v * 3;
          p.fromArray(model.position, k);
          q.copy(p).applyMatrix4(matrices[skin[k]]);
          q.lerp(p.applyMatrix4(matrices[skin[k + 1]]), skin[k + 2]);
          const d = q.distanceTo(pivot);
          nearest = Math.min(nearest, d);
          farthest = Math.max(farthest, d);
        }
        expect(nearest).toBeLessThan(.036);
        if (i === 0 || i === 30) expect(farthest).toBeLessThan(.00001);
        if (i === 15) {
          expect(farthest).toBeGreaterThan(.48);
          expect(pose.size[pose.index('fold')]).toBe(0);
        }
      }
    }
  });
});
