/**
 * The water and the ground the shaders see, against the rules engine. These
 * mirror the shader arithmetic in JavaScript from the packed uniforms and the
 * baked shore map; the browser test reads the real thing back from the
 * graphics card.
 */
import { describe, expect, it } from 'vitest';
import { ISLANDS, REGIONS, TUNING, WAVE_TABLE } from '../../src/data/index.ts';
import { terrainHeight, waterRoughnessAt, waveHeight } from '../../src/sim/index.ts';
import { mirrorMapWaveSum, mirrorWaveSum, regionUniforms, waveUniforms } from '../../src/look/surface.ts';
import { bakeShoreMap, readShoreGround, readShoreRoughness } from '../../src/look/shoremap.ts';
import { seededRandom } from '../../src/look/scatter.ts';

describe('water surface uniforms', () => {
  it('give the rules engine\'s wave height everywhere, at any time, in any storm', () => {
    const random = seededRandom(7);
    const regions = regionUniforms();
    for (let sample = 0; sample < 4000; sample += 1) {
      const x = (random() - 0.5) * 2200;
      const z = (random() - 0.5) * 3000;
      const time = random() * 40 * 1440;
      const storm = sample % 3 === 0 ? random() : 0;
      const drawn = mirrorWaveSum(waveUniforms(time), regions, TUNING.world.regionBlendMetres, storm, x, z);
      expect(drawn).toBeCloseTo(waveHeight(x, z, time, waterRoughnessAt(x, z, storm)), 9);
    }
  });

  it('keep each phase small, so the shader\'s floats lose nothing after days of play', () => {
    for (const wave of waveUniforms(60 * 1440)) expect(Math.abs(wave[3])).toBeLessThanOrEqual(Math.PI * 2);
  });
});

describe('the water\'s own surface, with its roughness read from the shore map', () => {
  const map = bakeShoreMap();

  it('is the rules engine\'s wave height to a millimetre, everywhere, in any storm', () => {
    const random = seededRandom(13);
    let worst = 0;
    for (let sample = 0; sample < 4000; sample += 1) {
      const x = (random() - 0.5) * 2200;
      const z = (random() - 0.5) * 3000;
      const time = random() * 40 * 1440;
      const storm = sample % 3 === 0 ? random() : 0;
      const drawn = mirrorMapWaveSum(waveUniforms(time), readShoreRoughness(map, x, z), storm, x, z);
      worst = Math.max(worst, Math.abs(drawn - waveHeight(x, z, time, waterRoughnessAt(x, z, storm))));
    }
    expect(worst).toBeLessThanOrEqual(0.001);
  });
});

describe('the ground the water sees', () => {
  const map = bakeShoreMap();
  /** The highest crest the rules allow: the roughest band in a full storm, every wave at its top at once. */
  const crest = (Math.max(...REGIONS.map((region) => region.roughness)) + 1) * WAVE_TABLE.reduce((sum, wave) => sum + wave.amplitude, 0);

  it('is the rules engine\'s ground round every island, wherever the water can touch it', () => {
    const random = seededRandom(11);
    for (const island of ISLANDS) {
      let checked = 0;
      for (let sample = 0; sample < 300; sample += 1) {
        // Points on the rim and the shelf of the island.
        const angle = random() * Math.PI * 2;
        const reach = 0.9 + random() * 0.5;
        const alongX = Math.cos(angle) * reach * island.radiusX;
        const alongZ = Math.sin(angle) * reach * island.radiusZ;
        const x = island.center.x + alongX * Math.cos(island.rotation) - alongZ * Math.sin(island.rotation);
        const z = island.center.z + alongX * Math.sin(island.rotation) + alongZ * Math.cos(island.rotation);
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

  it('is the valley wall\'s shore, from the waterline to two metres down', () => {
    for (const z of [-1200, -700, 0, 900]) {
      for (const side of [-1, 1]) {
        // Walk in from the wall until the ground is under water, then check the next three metres.
        let x = side * 1399;
        while (terrainHeight(x, z) > 0) x -= side * 0.5;
        for (let step = 0; step <= 6; step += 1) {
          const at = x - side * step * 0.5;
          if (terrainHeight(at, z) < -2 - crest) break;
          expect(Math.abs(readShoreGround(map, at, z) - terrainHeight(at, z))).toBeLessThanOrEqual(0.02);
        }
      }
    }
  });
});
