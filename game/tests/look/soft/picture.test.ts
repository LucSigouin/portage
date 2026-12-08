/**
 * The soft look's picture fixes of the second round: a low sun or moon still lights flat ground (the gull's shore at
 * dawn), and the water's mirror leaves the sun's disc out (the white blotch behind the canoe at noon).
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { WeatherLook } from '../../../src/look/weather.ts';
import { KEY_LOWEST, softPalette } from '../../../src/look/soft/palette.ts';
import { createSoftSky } from '../../../src/look/soft/sky.ts';

const weather = (over: Partial<WeatherLook> = {}): WeatherLook => ({
  overcast: 0, visibility: 4000, rain: 0, storm: 0, veil: 0, windX: 0, windZ: 0,
  ahead: 0, aheadStorm: 0, aheadRain: 0, aheadFog: 0, aheadClear: 1, ...over,
});

describe('soft picture', () => {
  it('never lets the key light graze: at dawn, dusk and night it comes from at least KEY_LOWEST degrees up', () => {
    const lowest = Math.sin((KEY_LOWEST * Math.PI) / 180) - 1e-9;
    expect(KEY_LOWEST).toBeGreaterThanOrEqual(15);
    for (const hour of [6, 6.5, 7, 20, 20.5, 23, 2]) expect(softPalette(hour, weather()).key[1], `hour ${hour}`).toBeGreaterThanOrEqual(lowest);
  });

  it('draws the sky into the water\'s mirror without the sun\'s disc, and puts it back after', () => {
    const sky = createSoftSky();
    sky.update(softPalette(12, weather()), new THREE.Vector3());
    const shown = (sky.mesh.material as THREE.ShaderMaterial).uniforms.uShown.value as THREE.Vector3;
    const noon = shown.x;
    expect(noon).toBeGreaterThan(0.5);
    sky.mirrorPass(true);
    expect(shown.x).toBe(0);
    sky.mirrorPass(false);
    expect(shown.x).toBe(noon);
  });
});
