import { describe, expect, it } from 'vitest';
import { clearWater, findWaterPath } from '../src/bot/navigation.ts';
import { buildHudModel } from '../src/client/viewmodels/hud.ts';
import { createDefaultSettings } from '../src/settings/index.ts';
import { deserialize, serialize } from '../src/save/index.ts';
import { currentAt, dispatch, hullGrounding, terrainHeight } from '../src/sim/index.ts';
import { build, floatCanoeAt, newGame, run } from './support.ts';

// Right on the held map is north in the world. One sample per arrow.
const reaches = [
  [480, -205, 0, -1], [475, -540, 0, -1],
  [380, -610, -1, 0], [205, -610, -1, 0],
  [62, -480, 0, 1], [120, -340, 0, 1], [-14, -200, 0, 1],
] as const;

function afloat(x: number, z: number, heading: number) {
  const state = newGame();
  state.canoe.hullTier = 3;
  build(state, 'outrigger_port', 'outrigger_starboard', 'mast_sail');
  floatCanoeAt(state, x, z, heading);
  Object.assign(state.weather, { windSpeed: 0, windTarget: 0, secondsRemaining: 1000 });
  return state;
}

describe('the one-way circuit at Quickwater', () => {
  it.each(reaches)('carries a canoe downstream at (%i, %i) and stops upstream motion', (x, z, dx, dz) => {
    expect(currentAt(x, z)).toEqual({ x: dx * 0.6, z: dz * 0.6 });
    const heading = Math.atan2(dx, -dz);
    const state = afloat(x, z, heading);
    const along = () => (state.canoe.position.x - x) * dx + (state.canoe.position.z - z) * dz;
    run(state, {}, 2);
    expect(along()).toBeCloseTo(1.2);
    run(state, { paddle: 1 }, 2);
    expect(along()).toBeGreaterThan(6);
    const before = along();
    run(state, { paddle: -1 }, 4);
    expect(along()).toBeGreaterThanOrEqual(before - 1e-6);
    const after = along();
    state.canoe.heading = heading + Math.PI;
    state.canoe.speed = 7;
    state.canoe.sailRaised = true;
    Object.assign(state.weather, { windDirection: state.canoe.heading, windSpeed: 6, windTarget: 6 });
    run(state, { paddle: 1, powerStroke: true }, 3);
    expect(along()).toBeGreaterThanOrEqual(after - 1e-6);
    expect(state.canoe.beached).toBe(false);
  });

  it('shows the actual speed and direction when a stroke stalls against the current', () => {
    const state = afloat(475, -400, Math.PI);
    run(state, { paddle: 1 }, 3);
    expect(buildHudModel(state, createDefaultSettings(), 0).canoeLines[0].text).toBe('Stopped · Current N');
  });

  it('routes the outward and return trips on opposite sides of Drying Rocks', () => {
    const limits = { stability: 3, fogGear: true };
    const start = { x: 250, z: -120 }, end = { x: 40, z: -710 };
    const out = findWaterPath(start, end, limits);
    const back = findWaterPath(end, start, limits);
    expect(out?.some(p => p.x > 400 && p.z < -300)).toBe(true);
    expect(back?.every(p => p.x < 300)).toBe(true);
  });

  it('leaves Drying Rocks without trying to paddle upstream to a grid centre', () => {
    const start = { x: 181, z: -325 };
    const route = findWaterPath(start, { x: 24, z: -434 }, { stability: 3, fogGear: true });
    expect(route?.[0].z).toBeGreaterThanOrEqual(start.z);
  });

  it('keeps lateral steering when a diagonal stroke fights the Chute', () => {
    const state = afloat(475, -400, Math.PI * .75);
    run(state, { paddle: 1, steer: -.1 }, 3);
    expect(state.canoe.position.x).toBeGreaterThan(480);
    expect(state.canoe.position.z).toBeLessThanOrEqual(-400);
    expect(state.canoe.heading).toBeLessThan(Math.PI * .75);
  });

  it('blocks the direct line through the new bank and leaves a turn into the Long Narrows', () => {
    for (let x = 15; x <= 110; x += 5) expect(terrainHeight(x, -625)).toBeGreaterThan(0);
    const limits = { stability: 3, fogGear: true };
    const from = { x: 80, z: -565 }, to = { x: 80, z: -710 };
    expect(clearWater(from, to, limits)).toBe(false);
    for (const [start, end] of [[from, to], [to, from]]) {
      const route = findWaterPath(start, end, limits);
      expect(route?.some(p => p.x > 115)).toBe(true);
    }
    const state = afloat(132, -582, -.11);
    run(state, { paddle: 1 }, 20);
    expect(state.canoe.position.z).toBeLessThan(-643);
    expect(state.canoe.beached).toBe(false);
  });

  it.each([
    ['lakes-c-5', false], ['lakes-c-5', true], ['lakes-c-6', false], ['lakes-c-6', true],
  ] as const)('recovers a canoe saved inside the new point (%s, beached %s)', (worldId, beached) => {
    const state = afloat(85, -625, 0);
    state.worldId = worldId;
    if (beached) {
      state.canoe.beached = true;
      state.canoe.lastBeached = { x: 85, z: -625, heading: 0, islandId: null };
      Object.assign(state.players[0], { mode: 'foot', seat: null });
    }
    const loaded = deserialize(serialize(state, 0));
    if (!loaded.ok) throw new Error(loaded.reason);
    const { canoe, players } = loaded.state;
    expect(hullGrounding(canoe.position.x, canoe.position.z, canoe.heading, canoe.hullTier)).toBeLessThanOrEqual(0);
    if (beached) expect(dispatch(loaded.state, { type: 'board' }).ok).toBe(true);
    else expect(players[0].position).toEqual(canoe.position);
  });
});
