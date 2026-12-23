import { describe, expect, it } from 'vitest';
import { carryBetween, findWaterPath } from '../src/bot/navigation.ts';
import { FALLS, fallsCoordinates, fallsPoint } from '../src/data/falls.ts';
import { trailLanding } from '../src/data/gate.ts';
import { deserialize, serialize } from '../src/save/index.ts';
import { bodyBlocked, dispatch, hullGrounding, terrainHeight } from '../src/sim/index.ts';
import { floatCanoeAt, newGame, run } from './support.ts';

describe.each(FALLS)('$name', f => {
  const low = trailLanding(f.carry, false);
  const high = trailLanding(f.carry, true);
  it('blocks the full shelf and leaves a portage in either direction', () => {
    for (let z = -f.span; z <= f.span; z += .5) {
      const p = fallsPoint(f, 0, z);
      expect(terrainHeight(p.x, p.z)).toBeGreaterThan(0);
      expect(bodyBlocked(p.x, p.z)).toBe(true);
    }
    const fitted = { stability: 3, fogGear: true };
    expect(findWaterPath(low.approach, high.approach, fitted)).toBeNull();
    expect(carryBetween(low.approach, high.approach)).toMatchObject({ link: f.carry, forward: true });
    expect(carryBetween(high.approach, low.approach)).toMatchObject({ link: f.carry, forward: false });
  });

  it.each([-1, 1])('stops a fully fitted canoe from side %i and lets it back out', side => {
    const p = fallsPoint(f, side * 31);
    const state = newGame();
    const heading = -side * Math.PI / 2 - f.angle;
    floatCanoeAt(state, p.x, p.z, heading);
    const { canoe } = state;
    canoe.hullTier = 3;
    canoe.attachments = ['outrigger_port', 'outrigger_starboard'];
    expect(hullGrounding(p.x, p.z, heading, 3)).toBeLessThan(0);
    run(state, { paddle: 1 }, 14);
    const gap = side * fallsCoordinates(f, canoe.position).along;
    expect(gap).toBeGreaterThan(8);
    expect(gap).toBeLessThan(21);
    expect(canoe.beached).toBe(true);
    expect(dispatch(state, { type: 'disembark' }).ok).toBe(false);
    run(state, { paddle: -1 }, 4);
    expect(canoe.beached).toBe(false);
    expect(side * fallsCoordinates(f, canoe.position).along).toBeGreaterThan(gap + 1);
    expect(state.statistics.fails).toBe(0);
  });

  it.each([-1, 1])('moves an old save on the lip to the portage on side %i', side => {
    const berth = side < 0 ? low : high;
    const state = newGame();
    state.worldId = 'lakes-c-5';
    const p = fallsPoint(f, 2 * side);
    floatCanoeAt(state, p.x, p.z);
    const loaded = deserialize(serialize(state, 0));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.state.canoe.position).toMatchObject(berth.approach);
    expect(loaded.state.players[0].position).toMatchObject(berth.approach);
    expect(loaded.state.quests).toEqual(state.quests);
  });
});
