import { describe, expect, it } from 'vitest';
import { ISLANDS_BY_ID, spotPosition } from '../src/data/index.ts';
import { deserialize, serialize } from '../src/save/index.ts';
import { addPlayer, bodyBlocked, createGame, FIXED_STEP, lodgeRun, lodgeTwigs, LODGE_DOOR, NEUTRAL_INPUT, step, terrainHeight } from '../src/sim/index.ts';
import { floatCanoeAt } from './support.ts';

const dusk = 18.5 * 60;
const first = dusk + 56;
const second = dusk + 178;
const dawn = 1440 + 240;

function drift(distance = 7) {
  const state = createGame(386);
  state.time = dusk + 11;
  const { x, z } = lodgeRun(state.time)!;
  floatCanoeAt(state, x, z - distance);
  return state;
}

describe('following the beaver home at Trout Dam', () => {
  it('crosses deep water and climbs an unobstructed bank straight to the lodge', () => {
    const island = ISLANDS_BY_ID.heron_marsh;
    const site = spotPosition(island, island.landmarks.find(l => l.kind === 'beaver_lodge')!.spot);
    expect(Math.hypot(site.x - LODGE_DOOR.x, site.z - LODGE_DOOR.z)).toBeLessThan(3.55);
    for (let n = 0; n < 56 * 10; n++) {
      const { x, z } = lodgeRun(dusk + n / 10)!;
      if (z < 600.5) expect(terrainHeight(x,z)).toBeLessThan(-.3);
      if (z > 603) expect(terrainHeight(x,z)).toBeGreaterThan(.1);
      expect(bodyBlocked(x,z,.25)).toBe(false);
    }
    expect(lodgeRun(dusk + 20)?.returning).toBe(true);
    expect(lodgeRun(dusk + 80)?.returning).toBe(false);
    expect(lodgeRun(dusk + 145)?.returning).toBe(true);
    expect(lodgeRun(12 * 60)).toBeNull();
  });

  it('lets a quiet canoe come alongside and keeps hard strokes beyond 20 metres quiet', () => {
    for (const [paddle, powerStroke, range] of [[0,true,5], [1,false,6], [-1,true,5], [1,true,25]] as const) {
      const state = drift(range);
      step(state, { ...NEUTRAL_INPUT, paddle, powerStroke }, .1);
      expect(state.lodgeAlarms).toBeUndefined();
      expect(lodgeTwigs(first, state.lodgeAlarms)).toHaveLength(1);
    }
  });

  it('the guest can startle the beaver once, missing that branch even after loading', () => {
    const state = drift();
    const guest = addPlayer(state)!;
    expect(guest.mode).toBe('canoe');
    step(state, [NEUTRAL_INPUT, { ...NEUTRAL_INPUT, paddle: 1, powerStroke: true }], .25);
    expect(state.lodgeAlarms).toHaveLength(1);
    const slap = dusk + 11 + FIXED_STEP;
    expect(state.lodgeAlarms?.[0]).toBeCloseTo(slap);
    expect(lodgeRun(slap + .55, state.lodgeAlarms)?.slap).toBeGreaterThan(.4);
    expect(lodgeRun(slap + 1.3, state.lodgeAlarms)).toBeNull();
    state.time = first + 1;
    const back = deserialize(serialize(state, 17));
    if (!back.ok) throw new Error(back.reason);
    expect(lodgeTwigs(back.state.time, back.state.lodgeAlarms)).toEqual([]);
    expect(lodgeTwigs(second, back.state.lodgeAlarms).map(b => b.at)).toEqual([second]);
  });

  it('keeps just three cuttings across midnight and sleep, then fades them in morning light', () => {
    const twigs = (time: number) => lodgeTwigs(time).map(b => b.at);
    expect(twigs(first - .01)).toEqual([]);
    expect(twigs(first)).toEqual([first]);
    expect(twigs(dawn)).toEqual([first,second]);
    const state = drift();
    state.time = dawn + 180;
    const back = deserialize(serialize(state, 0));
    if (!back.ok) throw new Error(back.reason);
    expect(twigs(back.state.time)).toEqual([second, dawn + 56, dawn + 178]);
    expect(lodgeTwigs(dawn + 180)[0].fresh).toBeLessThan(1);
    expect(twigs(1440 + 9 * 60)).toEqual([]);
    expect(twigs(1440 + first)).toEqual([1440 + first]);
  });
});
