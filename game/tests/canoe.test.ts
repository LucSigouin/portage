import { describe, expect, it } from 'vitest';
import { HULL_TIERS, TUNING } from '../src/data/index.ts';
import {
  dispatch, landingBerth, selectCanoeStats, selectInteractable, terrainHeight, waterRoughnessAt, waveHeight,
} from '../src/sim/index.ts';
import { sailFactor } from '../src/sim/canoe.ts';
import { openWater } from './country-support.ts';
import { build, floatCanoeAt, newGame, run, standOn } from './support.ts';

/**
 * Home Knoll's landing from the water: its berth for the patched hull, and a start 40 m off it, bow on the berth.
 * In the island valley Home Knoll's beach was due south of (0, 1070); on the lake country the landing faces as the
 * shore does, so "south" and "z" in the shoreline checks are "ahead" and "metres along the bow's line".
 */
function offHomeKnoll() {
  const berth = landingBerth('home_knoll', 1);
  const ahead = { x: Math.sin(berth.heading), z: -Math.cos(berth.heading) };
  return { berth, ahead, start: { x: berth.x - ahead.x * 40, z: berth.z - ahead.z * 40 } };
}

/** A dry, patched canoe in open Shallows water, pointing north, with dead calm air. */
function calmWater(heading = 0) {
  const state = newGame();
  state.canoe.hullTier = 1;
  floatCanoeAt(state, 0, 880, heading);
  state.weather.windSpeed = 0;
  state.weather.windTarget = 0;
  state.weather.secondsRemaining = 9999;
  return state;
}

describe('paddling', () => {
  // Raised on 2026-11-12 from 2.2, 3.2 and 1.2: a friend of Luc's found the crossings far too long.
  it('cruises at 3.2 m/s, 4.2 m/s on a power stroke, and backs at 1.7 m/s', () => {
    const state = calmWater();
    run(state, { paddle: 1 }, 8);
    expect(state.canoe.speed).toBeCloseTo(3.2, 2);
    run(state, { paddle: 1, powerStroke: true }, 8);
    expect(state.canoe.speed).toBeCloseTo(4.2, 2);
    run(state, { paddle: -1 }, 10);
    expect(state.canoe.speed).toBeCloseTo(-1.7, 2);
  });

  // Doubling the paddle speeds (tried on 2026-11-12) let a paddler outrun the sail, so the mast added nothing.
  it('never lets a paddler outrun the sail: a power stroke on the fastest hull stays under its limit', () => {
    const fastestHull = Math.max(...Object.values(HULL_TIERS).map((tier) => tier.speedMultiplier));
    expect(TUNING.canoe.powerStrokeSpeed * fastestHull).toBeLessThan(TUNING.canoe.sailMaximumSpeed);
    // In a fair wind (5 m/s) the sail alone is quicker than a plain paddle on the hulls a player has when the mast is built.
    expect(TUNING.canoe.paddleSpeed).toBeLessThan(5 * TUNING.canoe.sailDrivePerWind);
  });

  it('covers ground along its heading and glides to a stop', () => {
    const state = calmWater(Math.PI / 2); // east
    run(state, { paddle: 1 }, 20);
    expect(state.canoe.position.x).toBeGreaterThan(38);
    expect(state.canoe.position.z).toBeCloseTo(880, 3);
    run(state, {}, 20);
    expect(Math.abs(state.canoe.speed)).toBeLessThan(0.01);
  });

  it('is faster with the long hull', () => {
    const state = calmWater();
    state.canoe.hullTier = 3;
    run(state, { paddle: 1 }, 8);
    expect(state.canoe.speed).toBeCloseTo(3.2 * HULL_TIERS[3].speedMultiplier, 2);
    expect(selectCanoeStats(state).paddleSpeed).toBeCloseTo(3.68, 2);
  });

  it('turns with the steer axis, tighter with the rudder, slower at rest', () => {
    const turned = (rudder: boolean, paddle: number): number => {
      const state = calmWater();
      if (rudder) build(state, 'rudder');
      run(state, { paddle }, 6);
      const before = state.canoe.heading;
      run(state, { paddle, steer: 1 }, 1);
      return state.canoe.heading - before;
    };
    expect(turned(false, 1)).toBeCloseTo(TUNING.canoe.turnRate, 1);
    expect(turned(true, 1)).toBeCloseTo(TUNING.canoe.rudderTurnRate, 1);
    expect(turned(false, 0)).toBeGreaterThan(0.2);
    expect(turned(false, 0)).toBeLessThan(turned(false, 1) * 0.5);
  });

  it('slows down as the hull fills', () => {
    const state = calmWater();
    state.canoe.waterLevel = 80;
    run(state, { paddle: 1 }, 8);
    expect(state.canoe.speed).toBeCloseTo(3.2 * (1 - 0.35 * 0.8), 1);
  });
});

describe('sail', () => {
  it('pulls only downwind without a rudder, and on a reach with one', () => {
    const wind = 0; // blowing toward north
    expect(sailFactor(0, wind, false)).toBe(1);
    expect(sailFactor(Math.PI / 2, wind, false)).toBeCloseTo(0, 9);
    expect(sailFactor(Math.PI, wind, false)).toBe(0);
    expect(sailFactor(Math.PI / 2, wind, true)).toBeCloseTo(TUNING.canoe.rudderReachShare, 9);
    expect(sailFactor(Math.PI * 0.9, wind, true)).toBe(0); // inside the no-go zone
  });

  it('with a rudder, fades evenly from 45% across the wind to 5% at the edge of the dead zone', () => {
    const wind = 0;
    const degrees = (angle: number) => (angle * Math.PI) / 180;
    expect(TUNING.canoe.rudderReachShare).toBe(0.45);
    expect(TUNING.canoe.rudderCloseShare).toBe(0.05);
    expect(TUNING.canoe.noGoAngle).toBeCloseTo(degrees(45), 12);
    // Dead downwind to across the wind: as it always was.
    expect(sailFactor(0, wind, true)).toBe(1);
    expect(sailFactor(degrees(60), wind, true)).toBeCloseTo(0.45 + 0.55 * 0.5, 9);
    expect(sailFactor(degrees(90), wind, true)).toBeCloseTo(0.45, 9);
    // Closer to the wind: halfway to the dead zone 25%, at its edge 5%, a hair inside it nothing.
    expect(sailFactor(degrees(112.5), wind, true)).toBeCloseTo(0.25, 9);
    expect(sailFactor(degrees(134.999), wind, true)).toBeCloseTo(0.05, 4);
    expect(sailFactor(degrees(135.001), wind, true)).toBe(0);
    expect(sailFactor(degrees(180), wind, true)).toBe(0);
    // The same on the other tack, and it only ever falls as the bow comes up into the wind.
    expect(sailFactor(-degrees(112.5), wind, true)).toBeCloseTo(0.25, 9);
    let last = 1;
    for (let angle = 0; angle <= 180; angle += 1) {
      const draw = sailFactor(degrees(angle), wind, true);
      expect(draw, `${angle} degrees`).toBeLessThanOrEqual(last + 1e-12);
      last = draw;
    }
    // Without a rudder nothing changed: the bare cosine, and nothing upwind of across.
    expect(sailFactor(degrees(60), wind, false)).toBeCloseTo(0.5, 9);
    expect(sailFactor(degrees(112.5), wind, false)).toBe(0);
  });

  it('sails 50% faster in a fair wind and tops out at 7.5 m/s', () => {
    const state = calmWater();
    state.canoe.hullTier = 2;
    build(state, 'mast_sail');
    state.weather.windDirection = 0;
    state.weather.windSpeed = 5;
    state.weather.windTarget = 5;
    expect(dispatch(state, { type: 'set_sail', raised: true }).ok).toBe(true);
    run(state, {}, 12);
    expect(state.canoe.speed).toBeCloseTo(5.625, 2);
    expect(state.canoe.speed).toBeGreaterThan(TUNING.canoe.paddleSpeed * HULL_TIERS[2].speedMultiplier);
    state.weather.windSpeed = 12;
    state.weather.windTarget = 12;
    run(state, { paddle: 1, powerStroke: true }, 12);
    expect(state.canoe.speed).toBeLessThanOrEqual(TUNING.canoe.sailMaximumSpeed + 1e-9);
    expect(state.canoe.speed).toBeCloseTo(7.5, 2);
  });

  it('needs the mast, and drags when pointed into the wind', () => {
    const state = calmWater();
    expect(dispatch(state, { type: 'set_sail', raised: true })).toMatchObject({ ok: false, missing: { attachments: ['mast_sail'] } });
    build(state, 'mast_sail');
    state.weather.windDirection = Math.PI; // blowing south, canoe points north
    state.weather.windSpeed = 5;
    state.weather.windTarget = 5;
    dispatch(state, { type: 'set_sail', raised: true });
    run(state, { paddle: 1 }, 8);
    expect(state.canoe.speed).toBeLessThan(TUNING.canoe.paddleSpeed);
    expect(state.canoe.speed).toBeGreaterThan(TUNING.canoe.paddleSpeed - 2 * TUNING.canoe.luffingDragSpeed);
  });
});

describe('wind and current', () => {
  it('drifts an idle canoe south with the current in the Narrows', () => {
    const state = calmWater();
    build(state, 'outrigger_port', 'outrigger_starboard');
    // It was (150, -650) by the band of z. The Narrows is a lake now and its current runs along a channel inside
    // one: on its open water the current is the region's own, whole, 0.6 m a second south (`openWater` checks it).
    const narrows = openWater('narrows');
    floatCanoeAt(state, narrows.x, narrows.z, Math.PI / 2);
    run(state, {}, 20);
    expect(state.canoe.position.z).toBeCloseTo(narrows.z + 0.6 * 20, 0);
    expect(state.canoe.position.x).toBeCloseTo(narrows.x, 0);
  });

  it('pushes the bare hull a little downwind', () => {
    const state = calmWater();
    state.weather.windDirection = Math.PI / 2;
    state.weather.windSpeed = 8;
    state.weather.windTarget = 8;
    run(state, {}, 10);
    expect(state.canoe.position.x).toBeCloseTo(8 * TUNING.canoe.windDriftShare * 10, 1);
  });
});

describe('water in the hull', () => {
  it('leaks at hull tier 0 and stays dry once patched', () => {
    const leaky = calmWater();
    leaky.canoe.hullTier = 0;
    run(leaky, {}, 30);
    expect(leaky.canoe.waterLevel).toBeCloseTo(HULL_TIERS[0].leakPerSecond * 30, 1);
    const patched = calmWater();
    run(patched, {}, 30);
    expect(patched.canoe.waterLevel).toBe(0);
  });

  it('bails at 3 points a second, costs energy and stops the paddle', () => {
    const state = calmWater();
    state.canoe.waterLevel = 60;
    state.players[0].energy = 80;
    run(state, { bail: true, paddle: 1 }, 10);
    expect(state.canoe.waterLevel).toBeCloseTo(30, 1);
    expect(state.players[0].energy).toBeCloseTo(80 - TUNING.survival.bailEnergyPerSecond * 10, 0);
    expect(Math.abs(state.canoe.speed)).toBeLessThan(0.05);
    expect(state.canoe.bailing).toBe(true);
  });

  it('starts a new game at 30 percent water and still gives two minutes to act after the warning', () => {
    const state = newGame();
    expect(state.canoe.waterLevel).toBe(30);
    expect(state.canoe.hullTier).toBe(0);
    // The first warning still sounds at the same water level and leak rate.
    const before = run(state, {}, 159);
    expect(before.some((event) => event.type === 'swamping_warning')).toBe(false);
    const events = run(state, {}, 2);
    expect(state.canoe.waterLevel).toBeGreaterThan(70);
    expect(events.some((event) => event.type === 'swamping_warning')).toBe(true);
    run(state, {}, 110);
    expect(state.statistics.fails).toBe(0);
  });
});

describe('shoreline', () => {
  it('beaches when run onto a shore, and backs off again', () => {
    const { berth, ahead, start } = offHomeKnoll();
    const state = calmWater(berth.heading); // heading for Home Knoll's landing
    floatCanoeAt(state, start.x, start.z, berth.heading);
    const events = run(state, { paddle: 1 }, 25);
    expect(state.canoe.beached).toBe(true);
    expect(state.canoe.speed).toBe(0);
    expect(events.filter((event) => event.type === 'canoe_beached')).toEqual([{ type: 'canoe_beached', islandId: 'home_knoll' }]);
    expect(state.canoe.lastBeached.islandId).toBe('home_knoll');
    const bow = { x: state.canoe.position.x + ahead.x * 2.25, z: state.canoe.position.z + ahead.z * 2.25 };
    expect(terrainHeight(bow.x, bow.z)).toBeGreaterThan(-0.4);
    const stuckAt = { ...state.canoe.position };
    const along = () => (state.canoe.position.x - stuckAt.x) * ahead.x + (state.canoe.position.z - stuckAt.z) * ahead.z;
    run(state, { paddle: 1 }, 3);
    expect(along()).toBeCloseTo(0, 6); // no pushing through the beach
    const launched = run(state, { paddle: -1 }, 6);
    expect(state.canoe.beached).toBe(false);
    expect(along()).toBeLessThan(-3);
    expect(launched.some((event) => event.type === 'canoe_launched')).toBe(true);
  });

  it('lets you step ashore from a beached canoe and board again', () => {
    const state = calmWater();
    expect(dispatch(state, { type: 'disembark' })).toMatchObject({ ok: false, reason: 'no_shore_in_reach' });
    expect(selectInteractable(state)).toBeNull();
    const { berth, start } = offHomeKnoll();
    floatCanoeAt(state, start.x, start.z, berth.heading);
    run(state, { paddle: 1 }, 25);
    expect(selectInteractable(state)).toMatchObject({ kind: 'land', command: { type: 'disembark' } });
    expect(dispatch(state, { type: 'disembark' }).ok).toBe(true);
    expect(state.players[0].mode).toBe('foot');
    expect(state.players[0].islandId).toBe('home_knoll');
    expect(terrainHeight(state.players[0].position.x, state.players[0].position.z)).toBeGreaterThanOrEqual(-TUNING.foot.disembarkDepth);
    expect(dispatch(state, { type: 'disembark' })).toMatchObject({ ok: false, reason: 'not_aboard' });
    expect(selectInteractable(state)).toMatchObject({ kind: 'board' });
    expect(dispatch(state, { type: 'board' }).ok).toBe(true);
    expect(dispatch(state, { type: 'board' })).toMatchObject({ ok: false, reason: 'already_aboard' });
    standOn(state, 'home_knoll');
    state.players[0].position.x += 30;
    expect(dispatch(state, { type: 'board' })).toMatchObject({ ok: false, reason: 'not_at_canoe' });
  });

  it('floats on the water you see: the hull follows waveHeight', () => {
    const state = calmWater();
    build(state, 'outrigger_port', 'outrigger_starboard');
    floatCanoeAt(state, 150, -600);
    run(state, {}, 10);
    let worst = 0;
    for (let sample = 0; sample < 120; sample += 1) {
      run(state, {}, 1 / 12);
      const { x, z } = state.canoe.position;
      const surface = waveHeight(x, z, state.time, waterRoughnessAt(x, z, state.weather.stormLevel));
      worst = Math.max(worst, Math.abs(state.canoe.position.y - surface));
    }
    expect(worst).toBeLessThan(0.15);
    expect(Math.abs(state.canoe.pitch)).toBeLessThan(0.5);
    expect(Math.abs(state.canoe.roll)).toBeLessThan(0.5);
    expect(state.players[0].position.y).toBe(state.canoe.position.y);
  });
});
