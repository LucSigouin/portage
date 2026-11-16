/**
 * The mirror's reach (cut 1 of builder 4c): the mirrored pass leaves out every pixel whose reflection would fall
 * farther from water than the water's drag can reach (b2/palette.js, MIRROR). That is only safe if the shore map's
 * third channel (`dryField`, read as `dryMetres`) never says a point is farther from the water than it is.
 */
import { describe, expect, it } from 'vitest';
import { terrainHeight } from '../../src/sim/index.ts';
import { SHORE_BAND, SHORE_BOX, bakeShoreMap, bakeShoreMapFrom, dryMetres } from '../../src/look/shoremap.ts';
import { seededRandom } from '../../src/look/scatter.ts';

const map = bakeShoreMap();

/** The ground the water can touch, found by walking a fine grid: every point at a metre step, as the truth. */
function wetPoints(height: (x: number, z: number) => number, step: number): Float64Array {
  const found: number[] = [];
  for (let z = SHORE_BOX.northZ; z <= SHORE_BOX.southZ; z += step) {
    for (let x = SHORE_BOX.westX; x <= SHORE_BOX.eastX; x += step) if (height(x, z) <= SHORE_BAND.high) found.push(x, z);
  }
  return Float64Array.from(found);
}

function nearestWet(wet: Float64Array, x: number, z: number): number {
  let best = Infinity;
  for (let at = 0; at < wet.length; at += 2) {
    const gapX = wet[at] - x;
    const gapZ = wet[at + 1] - z;
    const squared = gapX * gapX + gapZ * gapZ;
    if (squared < best) best = squared;
  }
  return Math.sqrt(best);
}

describe('the mirror reach: metres to the water the shore map gives', () => {
  it('never says more than the truth, between samples too, and is not empty', () => {
    // The truth on a 2 m walk of the whole box (a coarser walk only makes the truth read high, so 2 m is checked
    // against with 1.5 m to spare: half a 2 m cell's diagonal).
    const wet = wetPoints(terrainHeight, 2);
    expect(wet.length / 2).toBeGreaterThan(1000);
    const random = seededRandom(83);
    let far = 0;
    let most = 0;
    for (let sample = 0; sample < 1500; sample += 1) {
      const x = SHORE_BOX.westX + random() * (SHORE_BOX.eastX - SHORE_BOX.westX);
      const z = SHORE_BOX.northZ + random() * (SHORE_BOX.southZ - SHORE_BOX.northZ);
      const read = dryMetres(map, x, z);
      const truth = nearestWet(wet, x, z) + 1.5;
      expect(read, `at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThanOrEqual(truth);
      if (read > 50) far += 1;
      most = Math.max(most, read);
    }
    // And it says something: much of the country lies well inland (so the mirror has hills to leave out).
    expect(far).toBeGreaterThan(300);
    expect(most).toBeGreaterThan(200);
  });

  it('is 0 on the water and at its edge', () => {
    const random = seededRandom(89);
    let checked = 0;
    while (checked < 300) {
      const x = SHORE_BOX.westX + random() * (SHORE_BOX.eastX - SHORE_BOX.westX);
      const z = SHORE_BOX.northZ + random() * (SHORE_BOX.southZ - SHORE_BOX.northZ);
      if (terrainHeight(x, z) > SHORE_BAND.high) continue;
      expect(dryMetres(map, x, z)).toBe(0);
      checked += 1;
    }
  });

  it('holds on a ground that bends inside a cell (the detail pages)', () => {
    // A ridge of ragged cones whose shores bend inside a 4 m cell: blocks with pages count wet at every corner.
    const bent = (x: number, z: number): number => Math.max(-6, 12 - Math.hypot(x - 100, z - 200) * 0.05 + Math.sin(x * 0.9) * Math.cos(z * 0.7) * 1.4);
    const bentMap = bakeShoreMapFrom(bent, () => 1);
    expect(bentMap.detail.pages.length).toBeGreaterThan(0);
    const wet = wetPoints(bent, 2);
    const random = seededRandom(97);
    for (let sample = 0; sample < 600; sample += 1) {
      const x = -400 + random() * 1000;
      const z = -300 + random() * 1000;
      expect(dryMetres(bentMap, x, z)).toBeLessThanOrEqual(nearestWet(wet, x, z) + 1.5);
    }
  });
});
