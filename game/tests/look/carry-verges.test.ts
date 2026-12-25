import { expect, it } from 'vitest';
import { COUNTRY } from '../../src/data/country.ts';
import { MAIN_CARRIES } from '../../src/data/falls.ts';
import { bypasses } from '../../src/data/river.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { carryPlot, type Root, type Stone } from '../../src/look/world/understory.ts';
import { bushEdge } from '../../src/sim/country.ts';
import { restStops } from '../../src/sim/rest-stops.ts';
import { trailRows, trailSeed } from '../../src/sim/trail-rows.ts';

it('keeps both directions of each carry clear through bends and around the rest', () => {
  const links = [...COUNTRY.links, ...MAIN_CARRIES, ...bypasses];
  let routes = 0;
  for (const [index, link] of links.entries()) {
    if (link.kind !== 'portage') continue;
    const rows = trailRows(link, trailSeed(link, index));
    const mid = rows[Math.floor(rows.length / 2)];
    const visited = new Set<string>();
    const roots: Root[] = [], chips: Stone[] = [];
    for (const row of rows) {
      for (const dx of [-7, 7]) for (const dz of [-7, 7]) {
        const col = Math.floor((row.x + dx) / 20), line = Math.floor((row.z + dz) / 20);
        const key = col + ',' + line;
        if (visited.has(key)) continue;
        visited.add(key);
        const plants: Root[] = [], stones: Stone[] = [];
        carryPlot(col, line, plants, stones);
        roots.push(...plants);
        chips.push(...stones);
      }
    }
    expect(roots.length, link.id).toBeGreaterThan(100);
    expect(chips.length, link.id).toBeGreaterThan(0);
    const locations = new Set<string>();
    let nearest = Infinity, highest = 0;
    for (const p of [...roots, ...chips]) {
      const radius = 'width' in p ? .71 * p.width : p.radius;
      if (p.y !== nearGroundAt(p.x, p.z) || bushEdge(p.x, p.z) > 0) throw new Error('Unseated verge at ' + link.id);
      if ('width' in p) {
        if (p.bush || !p.matSlope || p.height > 1.16) throw new Error('Tall brush on ' + link.id);
      } else {
        for (let i = 0; i < 36; i++) {
          const u = p.radius * Math.cos(i * Math.PI / 18), v = p.depth * Math.sin(i * Math.PI / 18);
          const x = u * Math.cos(p.turn) - v * Math.sin(p.turn), z = u * Math.sin(p.turn) + v * Math.cos(p.turn);
          const air = p.y + p.grade.x * x + p.grade.z * z - nearGroundAt(p.x + x, p.z + z);
          highest = Math.max(highest, air + p.rise);
        }
      }
      locations.add(p.x + ',' + p.z);
      if (restStops[link.id]) {
        const across = (p.x - mid.x) * mid.acrossX + (p.z - mid.z) * mid.acrossZ;
        const along = (p.x - mid.x) * mid.acrossZ - (p.z - mid.z) * mid.acrossX;
        if (Math.abs(across) < 3.15 + radius && Math.abs(along) < 4.6 + radius) throw new Error('Covered rest at ' + link.id);
      }
      // Check the full polyline. A sample on a tight bend can be
      // closer to the far side of the bend than its parent row.
      for (let i = 1; i < rows.length; i++) {
        const a = rows[i - 1], b = rows[i];
        const x = p.x - a.x, z = p.z - a.z, u = b.x - a.x, v = b.z - a.z;
        const t = Math.max(0, Math.min(1, (x * u + z * v) / (u * u + v * v)));
        nearest = Math.min(nearest, Math.sqrt((x - u * t) ** 2 + (z - v * t) ** 2) - radius);
      }
    }
    expect(nearest, link.id).toBeGreaterThanOrEqual(1);
    expect(highest, link.id).toBeLessThan(.03);
    expect(locations.size).toBe(roots.length + chips.length);
    routes++;
  }
  expect(routes).toBe(10);
});
