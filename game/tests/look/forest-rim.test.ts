import { expect, it } from 'vitest';
import { fallsBlock } from '../../src/data/falls.ts';
import { onRoad } from '../../src/data/road.ts';
import { TUNING } from '../../src/data/tuning.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { CLEARINGS } from '../../src/look/world/clearings.ts';
import { forestShelves, plantPlot, windfall, type Root } from '../../src/look/world/understory.ts';
import { bushEdge, COUNTRY_BOX, COUNTRY_CELL } from '../../src/sim/country.ts';
import { inTroutPond } from '../../src/sim/marsh.ts';

// Check the entire perimeter from the simulation lattice, including bends
// between landings. Starting at the plants would miss an empty plot.
it('marks dry walking limits and keeps hard timber and rock clear of the walker', () => {
  const plots = new Map<number, Root[]>();
  let crossings = 0, shelves = 0, limbs = 0;
  const misses: number[][] = [];
  const room = TUNING.foot.bodyRadius;
  function check(x: number, z: number, kind: string) {
    if (bushEdge(x, z) < room) throw new Error(`${kind} inside walking clearance at ${x}, ${z}`);
  }

  function plot(col: number, row: number) {
    const key = col * 65536 + row;
    const cached = plots.get(key);
    if (cached) return cached;
    const plants = plantPlot(col, row).filter(p => p.bush);
    plots.set(key, plants);
    for (const p of plants) {
      if (bushEdge(p.x, p.z) <= 0) throw new Error(`Walkable thicket at ${p.x}, ${p.z}`);
      if (!p.slope) continue;
      const wood: Parameters<typeof windfall>[1] = [];
      windfall(p, wood);
      for (const { from, to, turn } of wood) {
        // The branch shader takes the two outside corners of each ring
        // at .9 radii. Test between rings too, across folds in the bank.
        for (const t of [0, .25, .5, .75, 1]) {
          const r = from.radius + t * (to.radius - from.radius);
          const x = from.x + t * (to.x - from.x), z = from.z + t * (to.z - from.z);
          for (const s of [-.9, 0, .9]) check(x + s * r * Math.sin(turn), z + s * r * Math.cos(turn), 'Limb');
        }
        limbs++;
      }
    }
    for (const p of forestShelves(col, row, plants)) {
      const c = Math.cos(p.turn), s = Math.sin(p.turn);
      for (let i = 0; i < 48; i++) {
        const u = p.radius * Math.cos(i * Math.PI / 24), v = p.depth * Math.sin(i * Math.PI / 24);
        check(p.x + u * c - v * s, p.z + u * s + v * c, 'Ledge');
      }
      shelves++;
    }
    return plants;
  }

  const step = COUNTRY_CELL, { westX, eastX, northZ, southZ } = COUNTRY_BOX;
  function crossing(x: number, z: number) {
    if (nearGroundAt(x, z) < .2) return;
    crossings++;
    let marked = false;
    for (let col = Math.floor((x - 3) / 20); col <= Math.floor((x + 3) / 20); col++) {
      for (let row = Math.floor((z - 3) / 20); row <= Math.floor((z + 3) / 20); row++) {
        if (plot(col, row).some(p => p.height >= 1.8 && (p.x - x) ** 2 + (p.z - z) ** 2 < 9)) marked = true;
      }
    }
    if (marked) return;
    // The road, falls, trout pond and landmark footprints have their own
    // scenery. Never plant a false barrier to cover one of those gaps.
    if (onRoad(x, z, 2) || fallsBlock(x, z, 2) || inTroutPond(x, z, 2)) return;
    if (CLEARINGS.some(p => p.gaps.some(g => Math.hypot(g.x - x, g.z - z) < g.radius))) return;
    misses.push([x, z]);
  }

  for (let x: number = westX; x <= eastX; x += step) {
    for (let z: number = northZ; z <= southZ; z += step) {
      const a = bushEdge(x, z), b = bushEdge(x + step, z), c = bushEdge(x, z + step);
      if ((a > 0) !== (b > 0)) crossing(x + step * a / (a - b), z);
      if ((a > 0) !== (c > 0)) crossing(x, z + step * a / (a - c));
    }
  }
  expect(misses).toEqual([]);
  expect(crossings).toBeGreaterThan(6000);
  expect(limbs).toBeGreaterThan(30000);
  expect(shelves).toBeGreaterThan(5000);
});
