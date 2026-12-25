import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Animals } from '../../src/look/animals/index.ts';
import { placementMatrix } from '../../src/look/animals/rig.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { createGame } from '../../src/sim/index.ts';

it('keeps the gulls’ chalk marks on dry granite at both colonies', () => {
  const flock = new Animals();
  const state = createGame(3);
  const camera = new PerspectiveCamera();
  const geometry = flock.mesh.geometry;
  const { position, normal, aBone } = geometry.attributes;
  const signs = flock.animals.filter(a => a.model === 'whiteRock');
  expect(signs).toHaveLength(6);
  flock.animals.splice(0, flock.animals.length, ...signs);
  for (const sign of signs) {
    const { x, y, z } = sign.at;
    camera.position.set(x + 2, y + 3, z);
    camera.lookAt(x, y, z);
    const report = flock.update(state, camera);
    const row = report.list.findIndex(a => a.id === sign.id);
    expect(row).toBeGreaterThanOrEqual(0);
    expect(report.triangles).toBeLessThanOrEqual(192 * report.drawn);
    const transform = placementMatrix(sign.at, new Matrix4());
    let vertices = 0;
    for (let i = 0; i < geometry.drawRange.count; i++) {
      if (aBone.getX(i) !== row) continue;
      vertices++;
      const p = new Vector3().fromBufferAttribute(position, i).applyMatrix4(transform);
      const up = new Vector3().fromBufferAttribute(normal, i).transformDirection(transform).y;
      expect(up, sign.id).toBeGreaterThan(.7);
      expect(p.y, sign.id).toBeGreaterThan(.1);
      expect(Math.abs(p.y - nearGroundAt(p.x, p.z)), sign.id).toBeLessThan(.01);
    }
    expect(vertices).toBeGreaterThan(0);
  }
  geometry.dispose();
});
