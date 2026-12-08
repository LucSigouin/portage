/**
 * Two colours of the hour (wave B): the shore at dawn reads sand (warm, not the mauve-grey of a violet twilight sky),
 * and a lawn at night reads blue (the night's grey, `NIGHT_GREY`, under the cold moon and sky), not green.
 * Shaded as three.js shades a flat, up-facing ground: (sky light + key light times its height) times the colour.
 */
import { describe, expect, it } from 'vitest';
import type { WeatherLook } from '../../../src/look/weather.ts';
import { softPalette } from '../../../src/look/soft/palette.ts';
import * as THREE from 'three';
import { NIGHT_FRAGMENT, NIGHT_GREY, NIGHT_UNIFORM, nightGrey, nightWash } from '../../../src/look/soft/materials.ts';

type Rgb = [number, number, number];
const weather = (): WeatherLook => ({
  overcast: 0, visibility: 4000, rain: 0, storm: 0, veil: 0, windX: 0, windZ: 0,
  ahead: 0, aheadStorm: 0, aheadRain: 0, aheadFog: 0, aheadClear: 1,
});
const linear = (hex: string): Rgb => [0, 2, 4].map((at) => (parseInt(hex.slice(1 + at, 3 + at), 16) / 255) ** 2.2) as Rgb;
const lin = (colour: readonly number[]): Rgb => colour.map((value) => Math.max(0, value) ** 2.2) as Rgb;

/** A flat ground of `albedo` (linear) at `hour`, clear weather, in the sun (or moon): what reaches the eye, linear. */
function ground(albedo: Rgb, hour: number, grey = false): Rgb {
  const palette = softPalette(hour, weather());
  const own = grey ? nightGrey(albedo, palette.night) : albedo;
  const sky = lin(palette.hemiSky);
  const key = lin(palette.keyColour);
  return own.map((value, at) => value * (sky[at] * palette.hemiIntensity + key[at] * palette.keyIntensity * palette.key[1]) / Math.PI) as Rgb;
}
const level = (colour: Rgb): number => colour[0] * 0.3 + colour[1] * 0.55 + colour[2] * 0.15;

describe('soft colours of the hour', () => {
  it('lights the shore at dawn as sand: warm, never bluer than green, at least half as bright as at noon', () => {
    const sand = linear('#d8bfa8');
    for (const hour of [6.25, 6.5, 6.75]) {
      const dawn = ground(sand, hour);
      expect(dawn[0], `hour ${hour}`).toBeGreaterThan(dawn[1]);
      expect(dawn[2], `hour ${hour}`).toBeLessThanOrEqual(dawn[1]);
      expect(level(dawn) / level(ground(sand, 12)), `hour ${hour}`).toBeGreaterThan(0.5);
    }
  });

  it('greys a lawn at night so the moon and the sky paint it blue, and leaves it green by day', () => {
    const lawn = linear('#5f7d3a');
    for (const hour of [23, 1, 3]) {
      const night = ground(lawn, hour, true);
      expect(night[2], `hour ${hour}`).toBeGreaterThan(night[1]);
    }
    const noon = ground(lawn, 12, true);
    expect(noon[1]).toBeGreaterThan(noon[2] * 1.5);
    expect(NIGHT_GREY).toBeLessThan(1);
    expect(nightGrey([0.2, 0.4, 0.1], 0)).toEqual([0.2, 0.4, 0.1]);
  });

  it('puts the night grey into a soft material once, after its own colour step and before the light', () => {
    const material = new THREE.MeshStandardMaterial();
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vOwn;');
    };
    material.customProgramCacheKey = () => 'own';
    nightWash(material);
    const wrapped = material.onBeforeCompile;
    nightWash(material);
    expect(material.onBeforeCompile).toBe(wrapped);
    expect(material.customProgramCacheKey()).toBe('own-night');
    const shader = {
      uniforms: {} as Record<string, unknown>,
      vertexShader: '',
      fragmentShader: '#include <common>\nvoid main(){\n#include <color_fragment>\n#include <lights_physical_fragment>\n}',
    } as unknown as THREE.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    const at = shader.fragmentShader.indexOf(NIGHT_FRAGMENT);
    expect(at).toBeGreaterThan(shader.fragmentShader.indexOf('vOwn'));
    expect(at).toBeLessThan(shader.fragmentShader.indexOf('#include <lights_physical_fragment>'));
    expect(shader.uniforms.uSoftNight).toBe(NIGHT_UNIFORM);
    expect(shader.fragmentShader).toContain('uniform float uSoftNight;');
  });
});
