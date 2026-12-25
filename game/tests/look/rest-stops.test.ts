import { describe, expect, it } from 'vitest';
import { bypasses } from '../../src/data/river.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { COUNTRY } from '../../src/data/country.ts';
import { blazeFrame, GATE_CARRY } from '../../src/data/gate.ts';
import { carryBlocked } from '../../src/sim/carry-fit.ts';
import { newGame } from '../support.ts';
import { FALLS, MAIN_CARRIES } from '../../src/data/falls.ts';
import { HULL_TIERS } from '../../src/data/canoe.ts';
import { restCircles, restFrame, restStops, RAIL_OFFSET } from '../../src/sim/rest-stops.ts';
import { dryRows, trailEnds, trailSeed, trailRows } from '../../src/sim/trail-rows.ts';
import { bodyBlocked } from '../../src/sim/solids.ts';

describe('canoe rests', () => {
  const widest = Math.max(...HULL_TIERS.map((h) => h.dimensions.beam)) / 2;
  const circles = restCircles();
  it('has eight distinct layouts, all filed as solids', () => {
    expect(new Set(Object.values(restStops).map((s) => JSON.stringify(s))).size).toBe(8);
    expect(circles.filter((c) => c.kind === 'trailBlaze')).toHaveLength(14);
    for (const c of circles) expect(bodyBlocked(c.x, c.z, 0.01), JSON.stringify(c)).toBe(true);
  });
  it('blocks the whole yellow sign for walkers and carried hulls, with a clear path down the centre', () => {
    const { canoe } = newGame();
    for (const link of [GATE_CARRY, ...FALLS.map((f) => f.carry)]) {
      for (const reverse of [true, false]) {
        const { x, z, dx, dz, heading } = blazeFrame(link, reverse);
        for (let k = -6; k <= 6; k++) {
          const a = x + dx * 0.11 * k,
            b = z + dz * 0.11 * k;
          expect(bodyBlocked(a, b, 0.01), link.id).toBe(true);
        }
        for (let tier = 0; tier < HULL_TIERS.length; tier++) {
          canoe.hullTier = tier;
          expect(carryBlocked(canoe, x, z, heading), link.id).toBe(true);
          expect(carryBlocked(canoe, x - dx * 2.1, z - dz * 2.1, heading), link.id).toBe(false);
        }
      }
    }
  });
  it('fits both stone markers to each trail without cutting into the approach', () => {
    const markers = circles.filter((c) => c.kind === 'trailCairn');
    expect(markers).toHaveLength(20);
    [...COUNTRY.links, ...MAIN_CARRIES, ...bypasses].forEach((link, i) => {
      if (link.kind !== 'portage') return;
      const rows = dryRows(trailRows(link, trailSeed(link, i)), nearGroundAt);
      for (const { x, z } of trailEnds(rows)) {
        expect(
          markers.some((m) => Math.hypot(m.x - x, m.z - z) < 1e-5),
          link.id,
        ).toBe(true);
        expect(Math.min(...rows.map((r) => Math.hypot(r.x - x, r.z - z))), link.id).toBeGreaterThan(0.57 + widest);
      }
    });
  });
  [...COUNTRY.links, ...MAIN_CARRIES].forEach((link, i) => {
    if (link.kind !== 'portage') return;
    it('leaves the full width of the carry past ' + link.id, () => {
      const rows = trailRows(link, trailSeed(link, i));
      const stop = restStops[link.id]!;
      const mid = restFrame(rows, stop);
      for (let u = -stop.halfSpan; u < stop.halfSpan; u += 0.05) {
        const x = mid.x + u * mid.acrossZ + RAIL_OFFSET * mid.acrossX;
        const z = mid.z - u * mid.acrossX + RAIL_OFFSET * mid.acrossZ;
        expect(bodyBlocked(x, z, 0.01)).toBe(true);
      }
      const centre = Math.floor(rows.length / 2);
      for (let j = centre - 8; j < centre + 8; j++) {
        const a = rows[j],
          b = rows[j + 1];
        for (let t = 0; t < 1; t += 0.1) {
          const x = a.x + (b.x - a.x) * t,
            z = a.z + (b.z - a.z) * t;
          expect(bodyBlocked(x, z, widest), String(j)).toBe(false);
        }
      }
    });
  });
});
