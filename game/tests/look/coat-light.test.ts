import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Builder, nextId } from '../../src/look/b2/geo.js';
import { loft, PAINTED } from '../../src/look/animals/sculpt.ts';

it('winds every coat strip and both closed ends towards their painted normals', () => {
  const builder = new Builder(7);
  const around = 12;
  loft(builder, [
    { at: [0, 0, -.5], rx: .15, ry: .19 },
    { at: [0, .025, 0], rx: .22, ry: .23 },
    { at: [0, 0, .5], rx: .13, ry: .11 },
  ], () => [.44, .25, .17], { around, steps: 2, seed: .4, kind: PAINTED.FUR, id: nextId() });
  const geometry = builder.geometry();
  const points = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  expect(points.count).toBe(3 * around * (2 * 4 + 2));
  const at = (i: number) => new Vector3().fromBufferAttribute(points, i);
  for (let i = 0; i < points.count; i += 3) {
    const a = at(i);
    const face = at(i + 1).sub(a).cross(at(i + 2).sub(a)).normalize();
    for (let j = 0; j < 3; j++) {
      const outward = new Vector3().fromBufferAttribute(normals, i + j);
      expect(face.dot(outward), 'triangle ' + i / 3).toBeGreaterThan(.8);
    }
  }
  geometry.dispose();
});
