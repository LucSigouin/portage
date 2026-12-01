/**
 * The water and the ground the shaders see, against the rules engine. These
 * mirror the shader arithmetic in JavaScript from the packed uniforms and the
 * baked shore map; the browser test reads the real thing back from the
 * graphics card.
 */
import { describe, expect, it } from 'vitest';
import { ISLANDS, REGIONS, WAVE_TABLE } from '../../src/data/index.ts';
import { placeLanding } from '../../src/sim/country.ts';
import { terrainHeight, waterRoughnessAt, waveHeight } from '../../src/sim/index.ts';
import { mirrorWaveSum, waveUniforms } from '../../src/look/surface.ts';
import { bakeShoreMap, readShoreGround, readShoreRoughness } from '../../src/look/shoremap.ts';
import { seededRandom } from '../../src/look/scatter.ts';

describe('water surface uniforms', () => {
  it('keep each phase small, so the shader\'s floats lose nothing after days of play', () => {
    for (const wave of waveUniforms(60 * 1440)) expect(Math.abs(wave[3])).toBeLessThanOrEqual(Math.PI * 2);
  });
});

describe('the drawn surface, with its roughness read from the shore map (the water\'s own shader and every other one)', () => {
  const map = bakeShoreMap();

  it('is the rules engine\'s wave height to a millimetre, everywhere, in any storm', () => {
    // (This was two checks while waves.js took its roughness from four bands of z and only the water read the map.
    // Both shaders read the map now, so one sum is checked. The bands' check held to 9 places because it repeated
    // the rules' own formula; a map read by blend holds to the millimetre the water's check always had.)
    const random = seededRandom(13);
    let worst = 0;
    const rough = new Set<number>();
    for (let sample = 0; sample < 4000; sample += 1) {
      const x = (random() - 0.5) * 2200;
      const z = (random() - 0.5) * 3000;
      const time = random() * 40 * 1440;
      const storm = sample % 3 === 0 ? random() : 0;
      const drawn = mirrorWaveSum(waveUniforms(time), readShoreRoughness(map, x, z), storm, x, z);
      worst = Math.max(worst, Math.abs(drawn - waveHeight(x, z, time, waterRoughnessAt(x, z, storm))));
      rough.add(Math.round(waterRoughnessAt(x, z, 0)));
    }
    expect(worst).toBeLessThanOrEqual(0.001);
    // The points take in calm water and rough: every roughness the regions have.
    for (const region of REGIONS) expect(rough.has(region.roughness), region.id).toBe(true);
  });

  it('follows the lake and not the old bands of z: two points on one line of z, in two lakes, differ', () => {
    // Find a line of z that crosses water of two roughnesses (the bands gave one roughness to a whole line).
    let found = 0;
    for (let z = -1400; z <= 1400 && found < 3; z += 20) {
      const seen = new Map<number, number>();
      for (let x = -1090; x <= 1090; x += 10) {
        if (terrainHeight(x, z) > -1) continue;
        const roughness = waterRoughnessAt(x, z, 0);
        if (Number.isInteger(roughness)) seen.set(roughness, x);
      }
      if (seen.size < 2) continue;
      found += 1;
      for (const [roughness, x] of seen) expect(readShoreRoughness(map, x, z), `${x}, ${z}`).toBeCloseTo(roughness, 2);
    }
    expect(found).toBe(3);
  });
});

describe('the ground the water sees', () => {
  const map = bakeShoreMap();
  /** The highest crest the rules allow: the roughest band in a full storm, every wave at its top at once. */
  const crest = (Math.max(...REGIONS.map((region) => region.roughness)) + 1) * WAVE_TABLE.reduce((sum, wave) => sum + wave.amplitude, 0);

  it('is the rules engine\'s ground at every place\'s landing, wherever the water can touch it', () => {
    const random = seededRandom(11);
    const shores = Object.fromEntries(ISLANDS.map((island) => [island.id, placeLanding(island.id).shore]));
    for (const island of ISLANDS) {
      let checked = 0;
      for (let sample = 0; sample < 300; sample += 1) {
        // Points within 25 m of where the place's landing meets the water. (An island's rim and shelf were sampled
        // here, 0.9 to 1.4 radii out. A place's plan lies on the mainland now, mostly clear of the water: at Home
        // Knoll 52 of 300 rim points were wet where 60 are asked for. The landing's shore is wet by definition.)
        const angle = random() * Math.PI * 2;
        const reach = Math.sqrt(random()) * 25;
        const x = shores[island.id].x + Math.cos(angle) * reach;
        const z = shores[island.id].z + Math.sin(angle) * reach;
        const truth = terrainHeight(x, z);
        const read = readShoreGround(map, x, z);
        // Above the highest crest the ground hides the water; two metres under a trough it is open water.
        if (Math.min(truth, read) > crest || Math.max(truth, read) < -2 - crest) continue;
        checked += 1;
        expect(Math.abs(read - truth), `${island.id} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThanOrEqual(0.15);
      }
      expect(checked, island.id).toBeGreaterThan(60);
    }
  });

  it('is the mainland\'s shore, from the waterline to two metres down', () => {
    // (It was the valley wall's shore, walked in from x 1399. The mainland's first water on each of these lines of z
    // is walked to from the country's own edge.)
    for (const z of [-1200, -700, 0, 900]) {
      for (const side of [-1, 1]) {
        // Walk in from the edge until the ground is under water, then check the next three metres.
        let x = side * 1099;
        while (terrainHeight(x, z) > 0 && Math.abs(x) < 1100) x -= side * 0.5;
        expect(Math.abs(x), `water on the line z ${z}`).toBeLessThan(1099);
        for (let step = 0; step <= 6; step += 1) {
          const at = x - side * step * 0.5;
          if (terrainHeight(at, z) < -2 - crest) break;
          expect(Math.abs(readShoreGround(map, at, z) - terrainHeight(at, z))).toBeLessThanOrEqual(0.02);
        }
      }
    }
  });
});
