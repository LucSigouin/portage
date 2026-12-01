import { describe, expect, it } from 'vitest';
import { ATTACHMENTS, TUNING } from '../src/data/index.ts';
import { shoreGap } from '../src/sim/country.ts';
import { islandLanding, regionAt, selectCanoeStats } from '../src/sim/index.ts';
import type { GameState } from '../src/sim/index.ts';
import { crossing, openWater, regionDoors } from './country-support.ts';
import { build, floatCanoeAt, newGame, run, standOn } from './support.ts';

/**
 * Open water of each region, asked of the lake country (`tests/country-support.ts`). In the island valley these were
 * (150, 800), (150, 100) and (150, -650) by the bands of z; a region is a lake now.
 */
const SHALLOWS = openWater('shallows');
const REACH = openWater('reach');
const NARROWS = openWater('narrows');
const FOG = openWater('fog');

/**
 * The ways between regions by water (`crossing` in `tests/country-support.ts`). In the island valley a region's edge
 * was a line of z and these tests paddled due north across it from (150, 520), (40, 520) and (150, -300); on the lake
 * country a region is entered through a narrows that lies as the lake data draws it, so each test starts 40 m short
 * of the door, bow along the channel, and measures "how far in" as metres past the door along the channel.
 */
const INTO_REACH = crossing('shallows', 'reach');
const INTO_NARROWS = crossing('reach', 'narrows');
const INTO_FOG = crossing('narrows', 'fog');

/**
 * Paddle toward a point for some seconds, the bow put on it each second (a player steering), until within `near`
 * metres of it or the first capsize. A lake is not a straight band: a canoe held on one compass bearing runs ashore.
 */
function paddleToward(state: GameState, target: { x: number; z: number }, seconds: number, input: Parameters<typeof run>[1], near = 15): { events: ReturnType<typeof run>; arrived: boolean; seconds: number } {
  const events: ReturnType<typeof run> = [];
  for (let second = 0; second < seconds; second += 1) {
    const { x, z } = state.canoe.position;
    if (Math.hypot(target.x - x, target.z - z) < near) return { events, arrived: true, seconds: second };
    if (state.statistics.fails > 0) return { events, arrived: false, seconds: second };
    state.canoe.heading = Math.atan2(target.x - x, -(target.z - z));
    events.push(...run(state, input, 1));
  }
  return { events, arrived: false, seconds };
}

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
    const start = INTO_REACH.start(40); // Shallows, 40 m short of the Reach's door, bow along the narrows
    expect(regionAt(start.x, start.z).id).toBe('shallows');
    const state = canoeAt(start.x, start.z, INTO_REACH.heading);
    // 150 s as before: steered for the Reach's open water until it goes over, the paddle kept going after.
    const paddled = paddleToward(state, REACH, 150, { paddle: 1, powerStroke: true });
    const events = [...paddled.events, ...run(state, { paddle: 1, powerStroke: true }, 150 - paddled.seconds)];
    expect(paddled.arrived, 'a bare canoe reached the open Reach').toBe(false);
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
  //
  // On the lake country: the same six tries bar one. Silo Twins is seated on the Shallows now (its landing is calm
  // water, held below), so it is no longer behind rough water and is not tried. Each try starts 40 m short of the
  // door into the place's region (they were 70 m short of the Reach's line and 50 m past the Narrows'), and the bow
  // is put on the landing each second, since no straight line crosses a lake country.
  it('stops a plain paddle short of every island behind rough water', () => {
    expect(regionAt(islandLanding('silo_twins').approach.x, islandLanding('silo_twins').approach.z).id).toBe('shallows');
    const tries: [string, 'reach' | 'narrows', Parameters<typeof build>[1][]][] = [
      ['steeple_rock', 'reach', []], ['pylon_line', 'reach', []],
      ['quarry_face', 'narrows', ['outrigger_port']], ['fire_tower_ridge', 'narrows', ['outrigger_port']],
      ['dam_crest', 'narrows', ['outrigger_port']],
    ];
    const slipped: string[] = [];
    for (const [islandId, regionId, attachments] of tries) {
      const target = islandLanding(islandId as Parameters<typeof islandLanding>[0]).approach;
      expect(regionAt(target.x, target.z).id, `${islandId} lies in the ${regionId}`).toBe(regionId);
      const way = regionId === 'reach' ? INTO_REACH : INTO_NARROWS;
      const start = way.start(40);
      const state = canoeAt(start.x, start.z, way.heading, ...attachments);
      // Into the Narrows the canoe first follows the channel to its mouth (a straight line to a landing cuts the bank).
      let arrived = false;
      if (regionId === 'narrows') {
        let metres = 0;
        while (metres < 2000 && -shoreGap(way.door.x + way.inX * (metres + 5), way.door.z + way.inZ * (metres + 5)) >= 20) metres += 5;
        paddleToward(state, { x: way.door.x + way.inX * metres, z: way.door.z + way.inZ * metres }, 300, { paddle: 1 });
      }
      if (state.statistics.fails === 0) arrived = paddleToward(state, target, 300, { paddle: 1 }).arrived;
      const { x, z } = state.canoe.position;
      const left = Math.hypot(target.x - x, target.z - z);
      if (arrived) slipped.push(`${islandId} reached without the outriggers for it`);
      else if (state.statistics.fails !== 1) slipped.push(`${islandId}: not swamped on the way: aground ${left.toFixed(0)} m from its landing, water ${state.canoe.waterLevel.toFixed(0)}, beached ${state.canoe.beached}`);
    }
    // Steeple Rock was the fault here (found 2026-11-15 by builder 3d): on the lore's slot, 132 m past the Reach's door,
    // a bare canoe ran aground 43 m from its landing with the hull at the brim, not capsized. Builder 3e moved its seat
    // 90 m along the same shore (`s-02` in `data/country.ts`, 214 m past the door) and it is swamped on the way.
    // NOT SOLVED, and not held here: on a mainland a walker can go round rough water by the shore. That waits for the
    // thick bush (stage 4). This check holds the water alone.
    expect(slipped).toEqual([]);
  });

  it('cannot be bailed across: the can is slower than the chop', () => {
    const state = canoeAt(REACH.x, REACH.z, 0);
    run(state, { bail: true }, 30);
    expect(state.canoe.waterLevel).toBeGreaterThan(10);
    expect(TUNING.canoe.bailPerSecond).toBeLessThan(TUNING.canoe.floodPerSecondPerExcess);
  });

  it('carries one outrigger across the Reach dry, and two through the Narrows', () => {
    // Across the Reach: from 40 m short of its door to its open water, 110 s as before. It was "as far north as
    // Steeple Rock's landing"; the Reach's open water is the far end of the same crossing here.
    const reachStart = INTO_REACH.start(40);
    const reach = canoeAt(reachStart.x, reachStart.z, INTO_REACH.heading, 'outrigger_port');
    const crossed = paddleToward(reach, REACH, 110, { paddle: 1 });
    expect(crossed.arrived, 'one outrigger reaches the open Reach').toBe(true);
    expect(regionAt(reach.canoe.position.x, reach.canoe.position.z).id).toBe('reach');
    expect(INTO_REACH.past(reach.canoe.position)).toBeGreaterThan(100);
    expect(reach.canoe.waterLevel).toBe(0);
    expect(reach.statistics.fails).toBe(0);

    // Through the Narrows: it was 100 s due north from 50 m inside, ending more than 250 m past the edge. Here from
    // 40 m short of the door toward the Narrows' open water, and the same 250 m past the door asked.
    const narrowsStart = INTO_NARROWS.start(40);
    const narrows = canoeAt(narrowsStart.x, narrowsStart.z, INTO_NARROWS.heading, 'outrigger_port', 'outrigger_starboard');
    paddleToward(narrows, NARROWS, 100, { paddle: 1 });
    expect(INTO_NARROWS.past(narrows.canoe.position)).toBeGreaterThan(250);
    expect(regionAt(narrows.canoe.position.x, narrows.canoe.position.z).id).toBe('narrows');
    expect(narrows.canoe.waterLevel).toBe(0);
    expect(narrows.statistics.fails).toBe(0);

    const tooSoon = canoeAt(narrowsStart.x, narrowsStart.z, INTO_NARROWS.heading, 'outrigger_port');
    const { events } = paddleToward(tooSoon, NARROWS, 240, { paddle: 1 });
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

  // In the island valley the Truss Bridge crossed the line between the Reach and the Narrows and was walked north
  // over it. On the lake country the bridge has a seat of its own in the Reach (`OWN_SLOTS` `s-01`, builder 3b's
  // ruling: the radio's crystal is fetched from it in a hull that cannot take the Narrows), so a walker on it stands in
  // the Reach and this check read 'reach' where it asked 'narrows': a pin of the old valley, not a fault. The check is
  // the same one on a place that is in the Narrows whole, Dam Crest: a walker on Narrows ground beside a beached
  // canoe that the Narrows' water would swamp afloat (one outrigger, stability 2).
  it('does not touch someone on foot: Dam Crest is walked dry in the Narrows', () => {
    const state = canoeAt(NARROWS.x, NARROWS.z, 0, 'outrigger_port');
    expect(floodPerSecond(state)).toBeGreaterThan(0); // afloat here, this canoe takes water
    state.canoe.waterLevel = 0;
    standOn(state, 'dam_crest');
    const from = { ...state.players[0].position };
    // Inland, the way the beached bow points (it was `moveY: 1`, north over the bridge; north is the lake here).
    run(state, { moveX: Math.sin(state.canoe.heading), moveY: Math.cos(state.canoe.heading) }, 60);
    expect(Math.hypot(state.players[0].position.x - from.x, state.players[0].position.z - from.z)).toBeGreaterThan(10);
    expect(state.players[0].mode).toBe('foot');
    expect(regionAt(state.players[0].position.x, state.players[0].position.z).id).toBe('narrows');
    expect(state.players[0].regionId).toBe('narrows');
    expect(state.canoe.waterLevel).toBe(0);
    expect(state.statistics.fails).toBe(0);
  });
});

describe('the fog wall', () => {
  // The Fog's edge was a line of z (`southEdgeZ`); it is the door of the head lake now, at the end of a narrows. The
  // start is 40 m short of the door as before, and "how deep" is metres past the door along the channel.
  const start = INTO_FOG.start(40);

  it('turns you around without the lantern mast and the radio', () => {
    for (const gear of [[], ['lantern_mast'], ['radio']] as Parameters<typeof build>[1][][]) {
      const state = canoeAt(start.x, start.z, INTO_FOG.heading, 'outrigger_port', 'outrigger_starboard', ...gear);
      let deepest = INTO_FOG.past(state.canoe.position);
      let turnedBack = 0;
      for (let second = 0; second < 300; second += 1) {
        const events = run(state, { paddle: 1 }, 1);
        deepest = Math.max(deepest, INTO_FOG.past(state.canoe.position));
        turnedBack += events.filter((event) => event.type === 'fog_turned_back').length;
        // The player fights it the whole way: steer back in whenever possible.
        if (!state.canoe.lostInFog && INTO_FOG.past(state.canoe.position) < -30) state.canoe.heading = INTO_FOG.heading;
      }
      expect(turnedBack, gear.join()).toBeGreaterThan(1);
      expect(deepest, gear.join()).toBeGreaterThan(0); // you do get in: it is not a wall
      expect(deepest, gear.join()).toBeLessThan(40); // but never far
      expect(state.canoe.beached, gear.join()).toBe(false); // and never left aground
      expect(state.statistics.fails).toBe(0);
      expect(selectCanoeStats(state).canCrossFog).toBe(false);
    }
  });

  // A REAL FAULT ON THE LAKE COUNTRY, found 2026-11-15 by builder 3d (not a pin) and cured in `54b528a`: the canoe
  // is turned by `countryWayOut` (`sim/country.ts`). This was red 6 of 6 before the cure, and is again without it.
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
    const state = canoeAt(start.x, start.z, INTO_FOG.heading, 'outrigger_port', 'outrigger_starboard', 'lantern_mast', 'radio');
    // 200 s as before: to the Fog's open water, then on up the lake. It ended more than 300 m north of the edge;
    // the head lake is asked the same 300 m past its door.
    const first = paddleToward(state, FOG, 200, { paddle: 1 });
    const second = paddleToward(state, { x: FOG.x, z: FOG.z - 150 }, 200 - first.seconds, { paddle: 1 });
    expect([...first.events, ...second.events].some((event) => event.type === 'fog_turned_back')).toBe(false);
    expect(INTO_FOG.past(state.canoe.position)).toBeGreaterThan(300);
    expect(state.players[0].regionId).toBe('fog');
    expect(selectCanoeStats(state).canCrossFog).toBe(true);
  });

  it('still needs stability 3 in the Fog', () => {
    const state = canoeAt(FOG.x, FOG.z, 0, 'outrigger_port', 'lantern_mast', 'radio');
    expect(floodPerSecond(state)).toBeCloseTo(TUNING.canoe.floodPerSecondPerExcess, 6);
  });
});
