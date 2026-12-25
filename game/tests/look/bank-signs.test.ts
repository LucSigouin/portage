import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { betaWildlife } from '../../src/beta/wildlife.ts';
import { onBridge } from '../../src/data/road.ts';
import { populate } from '../../src/look/animals/habits.ts';
import { placementMatrix } from '../../src/look/animals/rig.ts';
import { SIGN_MODELS } from '../../src/look/animals/sign.ts';
import { nearGroundAt } from '../../src/look/ground.ts';

describe('beaver cuttings and empty loon nests', () => {
  const signs = populate().filter(a => a.model === 'loonNest' || a.model === 'beaverStumps');

  for (const [name, far, near] of [['loonNest', 308, 4688], ['beaverStumps', 260, 4864]] as const) {
    const models = [SIGN_MODELS[name](), betaWildlife(name)!];
    it(name + ' keeps both drawings within the original one-part budgets', () => {
      for (const [i, model] of models.entries()) {
        expect(model.partNames).toEqual(['body']);
        expect(model.triangles).toBeLessThanOrEqual(i ? near : far);
        expect(model.position.every(Number.isFinite)).toBe(true);
        expect(model.normal.every(Number.isFinite)).toBe(true);
      }
    });

    it(name + ' stays on the rendered bank at every site', () => {
      const sites = signs.filter(a => a.model === name);
      expect(sites.length).toBeGreaterThan(0);
      const point = new Vector3();
      for (const { id, at } of sites) {
        expect(at.y, id).toBeCloseTo(nearGroundAt(at.x, at.z), 6);
        const matrix = placementMatrix(at);
        for (const model of models) {
          let gap = 0, rim = 0, floor = Infinity;
          for (let i = 0; i < model.position.length; i += 3) {
            point.fromArray(model.position, i);
            const localHeight = point.y;
            const radius = Math.hypot(point.x, point.z);
            point.applyMatrix4(matrix);
            if (name === 'loonNest') {
              if (radius < .12) floor = Math.min(floor, point.y);
              if (radius < .31) rim = Math.max(rim, point.y);
            } else if (Math.abs(localHeight) <= .013) {
              // A shaving fits the slope to within its thickness, clear of the bridge.
              const terrain = nearGroundAt(point.x, point.z);
              gap = Math.max(gap, Math.abs(point.y - terrain - localHeight));
              if (onBridge(point.x, point.z)) throw new Error(id + ' crosses the bridge');
            }
          }
          if (name === 'loonNest') {
            expect(floor, id).toBeGreaterThan(.13);
            expect(rim - floor, id).toBeGreaterThan(.07);
          } else expect(gap, id).toBeLessThan(.012);
        }
      }
    });
  }
});
