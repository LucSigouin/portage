import { expect, it } from 'vitest';
import { damBlocks, gateCoordinates, gateOffset, GATE } from '../../src/data/gate.ts';
import { buildGate } from '../../src/look/gate.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { sites } from '../../src/look/wilderness.ts';

it('keeps the entire dam inside the same blocked span as the simulation', () => {
  // The landing signs sit outside the dam. They have their own footprint.
  const mesh = buildGate(nearGroundAt);
  try {
    expect(sites.some((s) => s.name === 'Gate logjam')).toBe(false);
    const xyz = mesh.geometry.getAttribute('position');
    let margin = Infinity,
      outside = 0;
    for (let i = 0; i < mesh.userData.signStart; i++) {
      const p = { x: xyz.getX(i), z: xyz.getZ(i) };
      if (!damBlocks(p.x, p.z, 0.001)) outside++;
      const { across } = gateCoordinates(p);
      margin = Math.min(margin, GATE.width + 3 - Math.abs(gateOffset(p)), GATE.halfSpan - Math.abs(across));
    }
    console.log({ margin, outside, triangles: xyz.count / 3 });
    expect(mesh.userData.signStart).toBeGreaterThan(mesh.userData.shadowStarts[0]);
    expect(mesh.userData.signStart).toBeLessThan(xyz.count);
    expect(outside).toBe(0);
    expect(margin).toBeGreaterThanOrEqual(-0.001);
    for (const attr of Object.values(mesh.geometry.attributes)) {
      expect(attr.array.every(Number.isFinite)).toBe(true);
    }
  } finally {
    mesh.geometry.dispose();
  }
});
