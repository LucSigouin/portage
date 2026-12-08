/**
 * The water's last two faults (wave B): the sun's glint is glitter, small dots on a fine mask, never a white patch;
 * storm whitecaps are broken foam at most `CAPS.most` white, never solid wedges, and none in calm weather.
 */
import { describe, expect, it } from 'vitest';
import { CAPS, GLINT, capShare, glintShare } from '../../../src/look/soft/water.ts';

describe('soft water: glint and whitecaps', () => {
  it('keeps the glint to a share of the sun, and sparks only where the fine mask lets them', () => {
    let most = 0;
    let sparking = 0;
    let samples = 0;
    for (let facing = 0.9; facing <= 1; facing += 0.0005) {
      for (let fine = 0; fine <= 1; fine += 0.01) {
        const share = glintShare(facing, facing, fine);
        most = Math.max(most, share);
        samples += 1;
        if (share > 0.1) sparking += 1;
      }
    }
    expect(most).toBeLessThanOrEqual(GLINT.most + 1e-9);
    expect(GLINT.most).toBeLessThanOrEqual(0.4);
    // Even where the ripples face the sun, most of the surface does not spark: glitter, not a sheet.
    expect(sparking / samples).toBeLessThan(0.05);
    expect(glintShare(1, 0, 0.5)).toBe(0);
  });

  it('makes whitecaps broken foam, at most CAPS.most white, only in a storm', () => {
    let most = 0;
    let covered = 0;
    let samples = 0;
    for (let crest = 0; crest <= 1; crest += 0.01) {
      for (let broken = 0; broken <= 1; broken += 0.01) {
        const share = capShare(crest, broken, 1);
        most = Math.max(most, share);
        samples += 1;
        if (share > 0.05) covered += 1;
      }
      expect(capShare(crest, 1, 0)).toBe(0);
    }
    expect(most).toBeLessThanOrEqual(CAPS.most + 1e-9);
    expect(CAPS.most).toBeLessThanOrEqual(0.4);
    expect(covered / samples).toBeLessThan(0.25);
  });
});
