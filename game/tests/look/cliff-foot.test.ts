import { afterEach, expect, it } from 'vitest';
import { ISLANDS } from '../../src/data/index.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { floraFor } from '../../src/look/presets.ts';
import { scatterIsland } from '../../src/look/scatter.ts';
import { clearRockFeet, plantOnRock, rootTilt } from '../../src/look/world/cliff-foot.ts';

afterEach(clearRockFeet);

it('beds the downhill edge of steep tree roots without moving the solid or gathering point', () => {
  let tilted = 0;
  let largestGap = -Infinity;
  for (const island of ISLANDS) {
    for (const placement of scatterIsland(island, floraFor(island))) {
      const { x, y, z, yaw, scale, kind } = placement;
      const visual = plantOnRock(placement);
      const packed = Math.fround(rootTilt(visual));
      if (visual === placement) {
        if (packed) throw Error('Unexpected tilt of an unchanged prop on ' + island.id);
        continue;
      }
      expect(placement).toMatchObject({ x, y, z, yaw, scale });
      expect(visual).toMatchObject({ x, z, yaw, scale });
      expect(visual.y).toBeLessThanOrEqual(y);
      if (kind === 'boulder') {
        expect(packed).toBe(0);
        continue;
      }
      expect(packed).toBeGreaterThan(1023);
      const dx = (Math.floor(packed / 1024) - 512) / 128;
      const dz = (packed % 1024 - 512) / 128;
      // Use the same float representation that reaches both ink and shadow.
      const radius = .84 * scale;
      for (let i = 0; i < 10; i++) {
        const u = Math.cos(i * Math.PI / 5) * radius, v = Math.sin(i * Math.PI / 5) * radius;
        const gap = visual.y + u * dx + v * dz - nearGroundAt(x + u, z + v);
        largestGap = Math.max(largestGap, gap);
      }
      tilted++;
    }
  }
  expect(tilted).toBeGreaterThan(0);
  expect(largestGap).toBeLessThan(0);
});
