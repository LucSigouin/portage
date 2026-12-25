import { expect, it } from 'vitest';
import { COUNTRY } from '../../src/data/country.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { CLEARINGS } from '../../src/look/world/clearings.ts';
import { bankPlot, forestShelves, plantPlot } from '../../src/look/world/understory.ts';
import { bushEdge } from '../../src/sim/country.ts';
import { trailDistance } from '../../src/sim/lakes.ts';

it('beds the high ledges inside the bush and keeps walkable shingle underfoot', () => {
  let shelves = 0, chips = 0, minRoom = Infinity;
  const seen = new Set<string>();
  for (const { end } of CLEARINGS) {
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      const col = Math.floor(end.x / 20) + i, row = Math.floor(end.z / 20) + j;
      const key = [col, row].join();
      if (seen.has(key)) continue;
      seen.add(key);
      for (const p of bankPlot(col, row).stones) {
        if (p.radius > .24 || p.rise > .026) throw new Error(`Raised obstacle at ${p.x}, ${p.z}`);
        chips++;
      }
      for (const p of forestShelves(col, row, plantPlot(col, row))) {
        if (nearGroundAt(p.x, p.z) !== p.y || trailDistance(COUNTRY, p.x, p.z) < 2.6 + p.radius)
          throw new Error(`Ungrounded or on a trail at ${p.x}, ${p.z}`);
        const c = Math.cos(p.turn), s = Math.sin(p.turn);
        // Sample more densely than the placement checks, including the lip.
        for (const r of [.5, 1]) for (let k = 0; k < 36; k++) {
          const a = r * p.radius * Math.cos(k * Math.PI / 18), b = r * p.depth * Math.sin(k * Math.PI / 18);
          const dx = a * c - b * s, dz = a * s + b * c;
          minRoom = Math.min(minRoom, bushEdge(p.x + dx, p.z + dz));
          const foot = p.y + p.grade.x * dx + p.grade.z * dz - 2 * p.rise;
          if (nearGroundAt(p.x + dx, p.z + dz) < foot) throw new Error(`Exposed base at ${p.x}, ${p.z}`);
        }
        shelves++;
      }
    }
  }
  expect(minRoom).toBeGreaterThan(.3);
  expect(shelves).toBeGreaterThan(100);
  expect(chips).toBeGreaterThan(100);
});
