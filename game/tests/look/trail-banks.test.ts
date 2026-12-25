import { expect, it } from 'vitest';
import { nearGroundAt } from '../../src/look/ground.ts';
import { acrossWay, CLEARINGS, onWay } from '../../src/look/world/clearings.ts';
import { plantPlot, trailChips } from '../../src/look/world/understory.ts';

it('keeps the stepped verges clear and beds their stone on the rendered terrain', () => {
  let roots = 0,
    chips = 0,
    worstAir = 0,
    worstTop = 0;
  const trails = new Set<string>();
  const visited = new Set<string>();
  for (const path of CLEARINGS.filter((p) => p.tended)) {
    for (let at = 0; at < path.trackLength; at += 2) {
      const { x, z } = onWay(path, at);
      for (const dx of [-5, 5])
        for (const dz of [-5, 5]) {
          const col = Math.floor((x + dx) / 20),
            row = Math.floor((z + dz) / 20);
          const key = col + ',' + row;
          if (visited.has(key)) continue;
          visited.add(key);
          const plants = plantPlot(col, row).filter((p) => p.bank);
          if (!plants.length) continue;
          trails.add(path.id);
          roots += plants.length;
          for (const p of plants) {
            expect(p.y).toBe(nearGroundAt(p.x, p.z));
            expect(Math.hypot(p.bank!.x, p.bank!.z)).toBeGreaterThan(0.34);
            expect(Math.abs(acrossWay(path, p.x, p.z))).toBeGreaterThanOrEqual(1.84);
          }
          for (const p of trailChips(col, row, plants)) {
            chips++;
            expect(Math.abs(acrossWay(path, p.x, p.z)) - p.radius).toBeGreaterThanOrEqual(1.84);
            const c = Math.cos(p.turn),
              s = Math.sin(p.turn);
            for (let i = 0; i < 36; i++) {
              const u = p.radius * Math.sin((i * Math.PI) / 18),
                v = p.depth * Math.cos((i * Math.PI) / 18);
              const a = u * c - v * s,
                b = u * s + v * c;
              const gap = p.y + p.grade.x * a + p.grade.z * b - nearGroundAt(p.x + a, p.z + b);
              worstAir = Math.max(worstAir, gap - 2 * p.rise);
              worstTop = Math.max(worstTop, gap + p.rise);
            }
          }
        }
    }
  }
  for (const id of ['dads_lean_to', 'fire_tower_ridge', 'quarry_face']) expect(trails.has(id)).toBe(true);
  expect(worstAir).toBe(0);
  expect(worstTop).toBeLessThan(0.03);
  expect(roots).toBeGreaterThan(100);
  expect(chips).toBeGreaterThan(100);
});
