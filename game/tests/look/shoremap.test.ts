/**
 * The shore map against the rules engine's ground: what the water shader reads
 * (repeated in JavaScript by `readShoreGround`) must be the ground the canoe
 * beaches on, wherever the water can touch it.
 */
import { describe, expect, it } from 'vitest';
import { baseRoughnessAt, terrainHeight } from '../../src/sim/index.ts';
import { REGIONS, TUNING, WAVE_TABLE } from '../../src/data/index.ts';
import { SHORE_BAND, SHORE_BOX, bakeShoreMap, bakeShoreMapFrom, readShoreGround, readShoreLattice, readShoreRoughness, shoreLayout } from '../../src/look/shoremap.ts';
import { seededRandom } from '../../src/look/scatter.ts';

const map = bakeShoreMap();

/** The highest crest the rules allow, metres: the roughest band in a full storm, every wave at its top at once. */
const CREST = (Math.max(...REGIONS.map((region) => region.roughness)) + 1) * WAVE_TABLE.reduce((sum, wave) => sum + wave.amplitude, 0);
/** The ground the water can touch: the shader draws shallows to two metres under the surface, and the surface is never above a crest. */
const TOUCHED = { low: -2 - CREST, high: CREST };
const touched = (first: number, second: number): boolean => Math.min(first, second) <= TOUCHED.high && Math.max(first, second) >= TOUCHED.low;

/** Seeded points within `reach` metres of a shore: a spot whose ground crosses the waterline close by. */
function shorePoints(count: number, reach: number, seed: number): { x: number; z: number }[] {
  const random = seededRandom(seed);
  const points: { x: number; z: number }[] = [];
  while (points.length < count) {
    const x = SHORE_BOX.westX + random() * (SHORE_BOX.eastX - SHORE_BOX.westX);
    const z = SHORE_BOX.northZ + random() * (SHORE_BOX.southZ - SHORE_BOX.northZ);
    const here = terrainHeight(x, z) > 0;
    let near = false;
    for (let turn = 0; turn < 8 && !near; turn += 1) {
      const angle = (turn / 8) * Math.PI * 2;
      for (const step of [reach / 3, (reach * 2) / 3, reach]) {
        if (terrainHeight(x + Math.cos(angle) * step, z + Math.sin(angle) * step) > 0 !== here) { near = true; break; }
      }
    }
    if (near) points.push({ x, z });
  }
  return points;
}

describe('the shore map', () => {
  it('covers the box at 4 m, row by row from the north-west corner', () => {
    expect(map.cell).toBe(4);
    expect(map.westX).toBe(-1400);
    expect(map.northZ).toBe(-1800);
    expect(map.columns).toBe(701);
    expect(map.rows).toBe(901);
    expect(map.data.length).toBe(701 * 901 * 2);
    for (const [column, row] of [[0, 0], [700, 900], [350, 450], [123, 777]]) {
      const x = map.westX + column * map.cell;
      const z = map.northZ + row * map.cell;
      expect(map.data[(row * map.columns + column) * 2]).toBeCloseTo(terrainHeight(x, z), 5);
      expect(map.data[(row * map.columns + column) * 2 + 1]).toBeCloseTo(baseRoughnessAt(x, z), 5);
    }
  });

  it('reads the rules engine\'s ground within 0.15 m at 2000 points within 30 m of a shore', () => {
    let worst = 0;
    let checked = 0;
    for (const point of shorePoints(2000, 30, 23)) {
      const truth = terrainHeight(point.x, point.z);
      const read = readShoreGround(map, point.x, point.z);
      // Above the highest crest the water never reaches the ground; deeper than two metres under a trough it is open water.
      if (!touched(truth, read)) continue;
      checked += 1;
      worst = Math.max(worst, Math.abs(read - truth));
      expect(Math.abs(read - truth), `at ${point.x.toFixed(1)}, ${point.z.toFixed(1)}`).toBeLessThanOrEqual(0.15);
    }
    expect(worst).toBeGreaterThan(0);
    expect(checked).toBeGreaterThan(150);
    console.log(`shore map: ${checked} of 2000 shore points lie where the water can touch, worst ${worst.toFixed(3)} m`);
  });

  it('bakes pages for more ground than the water can touch', () => {
    expect(SHORE_BAND.high).toBeGreaterThanOrEqual(TOUCHED.high + 0.25);
    expect(SHORE_BAND.low).toBeLessThanOrEqual(TOUCHED.low - 0.25);
  });

  it('puts the lap line where the ground is 6 cm under, to one sample of a page', () => {
    // (the shader draws its white line at 6 cm of water; the ground at exactly zero lies flat for a metre off these islands)
    // Walk out from dry ground to wet along a seeded line and compare where each crosses the waterline.
    const random = seededRandom(31);
    let checked = 0;
    for (const point of shorePoints(600, 12, 29)) {
      const angle = random() * Math.PI * 2;
      const crossing = (heightAt: (x: number, z: number) => number): number | null => {
        let previous = heightAt(point.x, point.z);
        for (let along = 0.05; along <= 12; along += 0.05) {
          const next = heightAt(point.x + Math.cos(angle) * along, point.z + Math.sin(angle) * along);
          if (previous > -0.06 !== next > -0.06) return along;
          previous = next;
        }
        return null;
      };
      const truth = crossing(terrainHeight);
      if (truth === null) continue;
      const read = crossing((x, z) => readShoreGround(map, x, z));
      expect(read, `no waterline from ${point.x.toFixed(1)}, ${point.z.toFixed(1)}`).not.toBeNull();
      expect(Math.abs((read ?? 99) - truth), `from ${point.x.toFixed(1)}, ${point.z.toFixed(1)}`).toBeLessThanOrEqual(0.35);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(150);
  });

  it('has no step where a block with a page meets one without, inside the band', () => {
    const { detail } = map;
    const blockMetres = detail.blockCells * map.cell;
    let edges = 0;
    for (let blockRow = 0; blockRow < detail.rows; blockRow += 1) {
      for (let blockColumn = 0; blockColumn + 1 < detail.columns; blockColumn += 1) {
        const here = detail.pageOf[blockRow * detail.columns + blockColumn] >= 0;
        const east = detail.pageOf[blockRow * detail.columns + blockColumn + 1] >= 0;
        if (here === east) continue;
        edges += 1;
        const x = map.westX + (blockColumn + 1) * blockMetres;
        for (let step = 0; step <= 32; step += 1) {
          const z = map.northZ + blockRow * blockMetres + (step / 32) * blockMetres;
          const west = readShoreGround(map, x - 1e-6, z);
          const eastward = readShoreGround(map, x + 1e-6, z);
          if (!touched(west, eastward)) continue;
          expect(Math.abs(west - eastward)).toBeLessThanOrEqual(0.03);
        }
      }
    }
    expect(edges).toBeGreaterThan(50);
  });

  it('gives the rules engine\'s roughness to 0.05, and to 0.005 away from a band\'s edge', () => {
    const random = seededRandom(37);
    for (let sample = 0; sample < 2000; sample += 1) {
      const x = SHORE_BOX.westX + random() * (SHORE_BOX.eastX - SHORE_BOX.westX);
      const z = SHORE_BOX.northZ + random() * (SHORE_BOX.southZ - SHORE_BOX.northZ);
      const difference = Math.abs(readShoreRoughness(map, x, z) - baseRoughnessAt(x, z));
      expect(difference).toBeLessThanOrEqual(0.05);
      const nearEdge = REGIONS.some((region) => Math.abs(z - region.southEdgeZ) < TUNING.world.regionBlendMetres + map.cell || Math.abs(z - region.northEdgeZ) < map.cell);
      if (!nearEdge) expect(difference).toBeLessThanOrEqual(0.005);
    }
  });

  it('spends pages on bent shores only, and fits the texture', () => {
    const layout = shoreLayout(map);
    const pages = map.detail.pages.length;
    expect(pages).toBeGreaterThan(100);
    expect(pages).toBeLessThan(6000);
    expect(Math.ceil(pages / 2 / layout.pagesAcross) * 2 + 1).toBeLessThanOrEqual(2048); // a half float holds whole numbers to 2048
    expect(layout.height).toBeLessThanOrEqual(2048);
    expect(layout.pagesX + layout.pagesAcross * layout.side).toBeLessThanOrEqual(layout.width);
    // Open water far from any shore has no page.
    expect(readShoreGround(map, 150, 900)).toBeCloseTo(terrainHeight(150, 900), 5);
  });

  it('bakes any ground, not only islands in a valley', () => {
    // A mainland with one round lake: nothing here is an island or a valley wall.
    const lake = (x: number, z: number): number => (Math.hypot(x - 200, z + 300) - 180) * 0.25;
    const other = bakeShoreMapFrom(lake, () => 1.5);
    expect(other.detail.pages.length).toBeLessThan(200);
    const random = seededRandom(41);
    for (let sample = 0; sample < 500; sample += 1) {
      const angle = random() * Math.PI * 2;
      const radius = 180 + (random() - 0.5) * 20;
      const x = 200 + Math.cos(angle) * radius;
      const z = -300 + Math.sin(angle) * radius;
      expect(Math.abs(readShoreGround(other, x, z) - lake(x, z))).toBeLessThanOrEqual(0.05);
      expect(readShoreRoughness(other, x, z)).toBeCloseTo(1.5, 6);
    }
    expect(readShoreLattice(other, 200, -300, 0)).toBeCloseTo(lake(200, -300), 5);
  });
});
