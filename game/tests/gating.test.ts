import { describe, expect, it } from 'vitest';
import { ATTACHMENTS, REGIONS_BY_ID, TUNING } from '../src/data/index.ts';
import { shoreGap } from '../src/sim/country.ts';
import { islandLanding, regionAt, selectCanoeStats } from '../src/sim/index.ts';
import type { GameState } from '../src/sim/index.ts';
import { openWater, regionDoors } from './country-support.ts';
import { build, floatCanoeAt, newGame, run, teleport } from './support.ts';

/**
 * Open water of each region, asked of the lake country (`tests/country-support.ts`). In the island valley these were
 * (150, 800), (150, 100) and (150, -650) by the bands of z; a region is a lake now.
 */
const SHALLOWS = openWater('shallows');
const REACH = openWater('reach');
const NARROWS = openWater('narrows');

/** A dry, patched canoe with the weather held clear. */
function canoeAt(x: number, z: number, heading: number, ...attachments: Parameters<typeof build>[1][]): GameState {
  const state = newGame();
  state.canoe.hullTier = 3;
  build(state, ...attachments);
  floatCanoeAt(state, x, z, heading);
  state.weather.secondsRemaining = 99999;
  state.weather.windSpeed = 0;
  state.weather.windTarget = 0;
  state.players[0].energy = 100;
  return state;
}

/** Water level gained per second, sitting still at a spot. */
function floodPerSecond(state: GameState): number {
  const before = state.canoe.waterLevel;
  run(state, {}, 4);
  return (state.canoe.waterLevel - before) / 4;
}

describe('rough water gates the regions', () => {
  it('floods in proportion to roughness minus stability, and not at all when stable enough', () => {
    const perExcess = TUNING.canoe.floodPerSecondPerExcess;
    expect(floodPerSecond(canoeAt(SHALLOWS.x, SHALLOWS.z, 0))).toBe(0); // Shallows 1, stability 1
    expect(floodPerSecond(canoeAt(REACH.x, REACH.z, 0))).toBeCloseTo(perExcess * 1, 6); // Reach 2, stability 1
    expect(floodPerSecond(canoeAt(NARROWS.x, NARROWS.z, Math.PI / 2))).toBeCloseTo(perExcess * 2, 6); // Narrows 3, stability 1
    expect(floodPerSecond(canoeAt(REACH.x, REACH.z, 0, 'outrigger_port'))).toBe(0);
    expect(floodPerSecond(canoeAt(NARROWS.x, NARROWS.z, Math.PI / 2, 'outrigger_port'))).toBeCloseTo(perExcess * 1, 6);
    expect(floodPerSecond(canoeAt(NARROWS.x, NARROWS.z, Math.PI / 2, 'outrigger_port', 'outrigger_starboard'))).toBe(0);
    const stats = selectCanoeStats(canoeAt(NARROWS.x, NARROWS.z, 0, 'outrigger_port'));
    expect(stats).toMatchObject({ stability: 2, roughnessHere: 3, floodPerSecond: perExcess });
  });

  it('counts stability as 1 plus 1 per outrigger', () => {
    expect(selectCanoeStats(canoeAt(SHALLOWS.x, SHALLOWS.z, 0)).stability).toBe(1);
    expect(selectCanoeStats(canoeAt(SHALLOWS.x, SHALLOWS.z, 0, 'outrigger_port')).stability).toBe(2);
    expect(selectCanoeStats(canoeAt(SHALLOWS.x, SHALLOWS.z, 0, 'outrigger_port', 'outrigger_starboard')).stability).toBe(3);
    expect(ATTACHMENTS.outrigger_port.stabilityBonus + ATTACHMENTS.outrigger_starboard.stabilityBonus).toBe(2);
  });

  it('lets a bare canoe try the Reach, and swamps it: no wall, just water', () => {
    const state = canoeAt(150, 520, 0); // Shallows, pointing north up the open middle of the Reach
    const events = run(state, { paddle: 1, powerStroke: true }, 150);
    const types = events.map((event) => event.type);
    expect(types).toContain('region_entered');
    expect(types).toContain('rough_water');
    expect(types).toContain('swamping_warning');
    expect(types).toContain('capsized');
    expect(state.statistics.fails).toBe(1);
    const entered = events.find((event) => event.type === 'region_entered');
    expect(entered).toMatchObject({ regionId: 'reach' });
  });

  // With the paddle speeds doubled (tried on 2026-11-12) a bare canoe on a plain paddle slipped through the chop
  // to islands of the Reach. It must not: no island of the Reach or the Narrows is in reach of a canoe that
  // lacks the outriggers for it, paddling plainly from the boundary.
  it('stops a plain paddle short of every island behind rough water', () => {
    const tries: [string, number, number, Parameters<typeof build>[1][]][] = [
      ['steeple_rock', 40, 520, []], ['silo_twins', 40, 520, []], ['pylon_line', 40, 520, []],
      ['quarry_face', 150, -300, ['outrigger_port']], ['fire_tower_ridge', 150, -300, ['outrigger_port']],
      ['dam_crest', 150, -300, ['outrigger_port']],
    ];
    for (const [islandId, x, z, attachments] of tries) {
      const target = islandLanding(islandId as Parameters<typeof islandLanding>[0]).approach;
      const state = canoeAt(x, z, Math.atan2(target.x - x, -(target.z - z)), ...attachments);
      let arrived = false;
      for (let second = 0; second < 300 && state.statistics.fails === 0 && !arrived; second += 1) {
        run(state, { paddle: 1 }, 1);
        arrived = Math.hypot(state.canoe.position.x - target.x, state.canoe.position.z - target.z) < 15;
      }
      expect(arrived, `${islandId} reached without the outriggers for it`).toBe(false);
      expect(state.statistics.fails, `${islandId}: the canoe was swamped on the way`).toBe(1);
    }
  });

  it('cannot be bailed across: the can is slower than the chop', () => {
    const state = canoeAt(REACH.x, REACH.z, 0);
    run(state, { bail: true }, 30);
    expect(state.canoe.waterLevel).toBeGreaterThan(10);
    expect(TUNING.canoe.bailPerSecond).toBeLessThan(TUNING.canoe.floodPerSecondPerExcess);
  });

  it('carries one outrigger across the Reach dry, and two through the Narrows', () => {
    const reach = canoeAt(40, 520, 0, 'outrigger_port');
    run(reach, { paddle: 1 }, 110);
    expect(regionAt(reach.canoe.position.x, reach.canoe.position.z).id).toBe('reach');
    expect(reach.canoe.position.z).toBeLessThan(islandLanding('steeple_rock').approach.z + 10);
    expect(reach.canoe.waterLevel).toBe(0);
    expect(reach.statistics.fails).toBe(0);

    const narrows = canoeAt(150, -300, 0, 'outrigger_port', 'outrigger_starboard');
    run(narrows, { paddle: 1 }, 100); // much longer and it reaches the fog, which turns it back
    expect(narrows.canoe.position.z).toBeLessThan(-600);
    expect(regionAt(narrows.canoe.position.x, narrows.canoe.position.z).id).toBe('narrows');
    expect(narrows.canoe.waterLevel).toBe(0);

    const tooSoon = canoeAt(150, -300, 0, 'outrigger_port');
    const events = run(tooSoon, { paddle: 1 }, 240);
    expect(events.some((event) => event.type === 'capsized')).toBe(true);
  });

  it('makes a storm swamp what calm water would not, but never a beached canoe', () => {
    const state = canoeAt(REACH.x, REACH.z, 0, 'outrigger_port');
    expect(floodPerSecond(state)).toBe(0);
    state.weather.kind = 'storm';
    state.weather.stormLevel = 1;
    // Chop over the side, plus the storm's rain in an open hull.
    expect(floodPerSecond(state)).toBeCloseTo(TUNING.canoe.floodPerSecondPerExcess + TUNING.canoe.rainPerSecond, 6);
    state.weather.stormLevel = 0.5;
    state.weather.kind = 'clear';
    const fading = floodPerSecond(state);
    expect(fading).toBeGreaterThan(0);
    expect(fading).toBeLessThan(TUNING.canoe.floodPerSecondPerExcess * 0.5);
    state.canoe.beached = true;
    state.weather.kind = 'storm';
    state.weather.stormLevel = 1;
    expect(floodPerSecond(state)).toBe(0);
  });

  it('does not touch someone on foot: the Truss Bridge is walked dry into the Narrows', () => {
    const state = canoeAt(0, -265, 0, 'outrigger_port');
    state.canoe.beached = true;
    teleport(state, 'truss_bridge', 0, -300);
    run(state, { moveY: 1 }, 60);
    expect(regionAt(state.players[0].position.x, state.players[0].position.z).id).toBe('narrows');
    expect(state.players[0].regionId).toBe('narrows');
    expect(state.canoe.waterLevel).toBe(0);
    expect(state.statistics.fails).toBe(0);
  });
});

describe('the fog wall', () => {
  const fogEdge = REGIONS_BY_ID.fog.southEdgeZ;
  const start = { x: 320, z: fogEdge + 40 };

  it('turns you around without the lantern mast and the radio', () => {
    for (const gear of [[], ['lantern_mast'], ['radio']] as Parameters<typeof build>[1][][]) {
      const state = canoeAt(start.x, start.z, 0, 'outrigger_port', 'outrigger_starboard', ...gear);
      let deepest = state.canoe.position.z;
      let turnedBack = 0;
      for (let second = 0; second < 300; second += 1) {
        const events = run(state, { paddle: 1 }, 1);
        deepest = Math.min(deepest, state.canoe.position.z);
        turnedBack += events.filter((event) => event.type === 'fog_turned_back').length;
        // The player fights it the whole way: steer north whenever possible.
        if (!state.canoe.lostInFog && state.canoe.position.z > fogEdge + 30) state.canoe.heading = 0;
      }
      expect(turnedBack, gear.join()).toBeGreaterThan(1);
      expect(deepest, gear.join()).toBeLessThan(fogEdge); // you do get in: it is not a wall
      expect(deepest, gear.join()).toBeGreaterThan(fogEdge - 40); // but never far
      expect(state.statistics.fails).toBe(0);
      expect(selectCanoeStats(state).canCrossFog).toBe(false);
    }
  });

  // A REAL FAULT ON THE LAKE COUNTRY, red until `sim/canoe.ts` is cured (found 2026-11-15 by builder 3d, not a pin).
  // A canoe lost in the fog is turned to bearing pi, due south, and its paddle only drives it forward. In the island
  // valley the Fog was everything north of one line, so due south was always the way out. Here the Fog is a lake
  // entered through a narrows at its south-east corner: a canoe that came in heading west is turned south onto the
  // fog lake's own south shore, 35 m on, and sits there beached, still lost, unable to steer or back off.
  // The way out must be toward the door it came in by (the lake data knows the narrows), not a compass bearing.
  it('turns a lost canoe back out by the way it came, from every part of the Fog\'s door, and never leaves it aground in the fog', () => {
    const doors = regionDoors('fog');
    expect(doors.length).toBeGreaterThan(5);
    const stuck: string[] = [];
    let tried = 0;
    for (const door of doors) {
      // 30 m inside the fog from the door, bow further in, no light and no radio. Only where that is fog with 12 m
      // of water all round: a start on a shoal would be the staging's fault, not the rule's.
      const start = { x: door.x + door.inX * 30, z: door.z + door.inZ * 30 };
      if (regionAt(start.x, start.z).id !== 'fog' || -shoreGap(start.x, start.z) < 12) continue;
      tried += 1;
      const state = canoeAt(start.x, start.z, Math.atan2(door.inX, -door.inZ), 'outrigger_port', 'outrigger_starboard');
      run(state, {}, 0.1);
      expect(state.canoe.beached, `afloat at the start (${start.x}, ${start.z})`).toBe(false);
      let out = false;
      for (let second = 0; second < 120 && !out; second += 1) {
        run(state, { paddle: 1 }, 1);
        out = !state.canoe.lostInFog;
      }
      const { x, z } = state.canoe.position;
      if (!out) stuck.push(`in by (${door.x}, ${door.z}) heading ${door.inX}, ${door.inZ}: after 120 s at (${x.toFixed(0)}, ${z.toFixed(0)}), speed ${state.canoe.speed.toFixed(2)}, beached ${state.canoe.beached}`);
    }
    expect(tried).toBeGreaterThanOrEqual(4);
    expect(stuck).toEqual([]);
  });

  it('lets you through with both', () => {
    const state = canoeAt(start.x, start.z, 0, 'outrigger_port', 'outrigger_starboard', 'lantern_mast', 'radio');
    const events = run(state, { paddle: 1 }, 200);
    expect(events.some((event) => event.type === 'fog_turned_back')).toBe(false);
    expect(state.canoe.position.z).toBeLessThan(fogEdge - 300);
    expect(state.players[0].regionId).toBe('fog');
    expect(selectCanoeStats(state).canCrossFog).toBe(true);
  });

  it('still needs stability 3 in the Fog', () => {
    const state = canoeAt(start.x, fogEdge - 150, 0, 'outrigger_port', 'lantern_mast', 'radio');
    expect(floodPerSecond(state)).toBeCloseTo(TUNING.canoe.floodPerSecondPerExcess, 6);
  });
});
