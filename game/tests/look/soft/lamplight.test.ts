/**
 * The soft look's lamp and fire light (`look/soft/lamplight.ts`): nothing by day, a warm pool at night that falls
 * off with distance, orange rather than yellow.
 */
import { describe, expect, it } from 'vitest';
import type { WeatherLook } from '../../../src/look/weather.ts';
import { lampShareAt } from '../../../src/look/weather.ts';
import { LAMP_KINDS } from '../../../src/look/lamps.ts';
import type { Lamp } from '../../../src/look/lamps.ts';
import { LAMP_OFF, lampAt, lampLight } from '../../../src/look/soft/lamplight.ts';
import * as THREE from 'three';
import { WATER_LAMP_SHARE, setWaterLamps } from '../../../src/look/soft/water.ts';

const weather = (over: Partial<WeatherLook> = {}): WeatherLook => ({
  overcast: 0, visibility: 4000, rain: 0, storm: 0, veil: 0, windX: 0, windZ: 0,
  ahead: 0, aheadStorm: 0, aheadRain: 0, aheadFog: 0, aheadClear: 1, ...over,
});
const lit = (kind: keyof typeof LAMP_KINDS): Lamp => ({ position: [0, 0, 0], strength: 1, ...LAMP_KINDS[kind] });
/** What reaches the ground `across` metres from the flame (the light hangs `lift` above it). */
const ground = (kind: keyof typeof LAMP_KINDS, hour: number, across: number, look = weather()): number => {
  const light = lampLight(lit(kind), lampShareAt(hour, look));
  return lampAt(light, Math.hypot(across, light.lift));
};

describe('soft lamp light', () => {
  it('is off at noon for every lamp, clear or overcast', () => {
    for (const kind of Object.keys(LAMP_KINDS) as (keyof typeof LAMP_KINDS)[]) {
      for (const look of [weather(), weather({ overcast: 1 })]) {
        expect(lampLight(lit(kind), lampShareAt(12, look)).intensity, kind).toBeLessThan(LAMP_OFF);
      }
    }
  });

  it('lights the camp at midnight and falls off: the flame side at least 6 times the pool edge, nothing past the end', () => {
    const reach = LAMP_KINDS.campfire.reach;
    const near = ground('campfire', 0, 0.5);
    const edge = ground('campfire', 0, reach);
    expect(near).toBeGreaterThan(5);
    expect(edge).toBeGreaterThan(0.3);
    expect(near / edge).toBeGreaterThan(6);
    expect(ground('campfire', 0, reach * 3)).toBe(0);
  });

  it('is much weaker at dusk than at midnight', () => {
    expect(ground('campfire', 20.5, 2)).toBeLessThan(ground('campfire', 0, 2) * 0.5);
  });

  it('is orange: red full, green under two thirds, blue under a third', () => {
    const [red, green, blue] = lampLight(lit('campfire'), 1).colour;
    expect(red).toBe(1);
    expect(green).toBeLessThan(0.67);
    expect(blue).toBeLessThan(0.34);
  });
});

describe('soft lamp on the water', () => {
  const slots = () => ({ at: [0, 1, 2, 3].map(() => new THREE.Vector4()), tint: [0, 1, 2, 3].map(() => new THREE.Vector4(9, 9, 9, 9)) });
  it('hands a lit lamp to the water, where it is and how strong, and leaves the other slots dark', () => {
    const lantern = new THREE.PointLight(0xff9a50, 50, 28, 2);
    lantern.position.set(4, 3, -7);
    const { at, tint } = slots();
    setWaterLamps([lantern], at, tint);
    expect(at[0].toArray()).toEqual([4, 3, -7, 28]);
    expect(tint[0].x).toBeGreaterThan(tint[0].z);
    expect(tint[0].x).toBeCloseTo(lantern.color.r * 50 * WATER_LAMP_SHARE, 6);
    expect(tint[0].w).toBe(2);
    for (const slot of [1, 2, 3]) expect(tint[slot].x + tint[slot].y + tint[slot].z).toBe(0);
  });

  it('leaves a lamp that is off dark', () => {
    const off = new THREE.PointLight(0xff9a50, 50, 28, 2);
    off.visible = false;
    const { at, tint } = slots();
    setWaterLamps([off], at, tint);
    expect(tint[0].x + tint[0].y + tint[0].z).toBe(0);
  });
});
