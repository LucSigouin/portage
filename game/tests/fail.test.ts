import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/data/index.ts';
import { dispatch, landingBerth, selectRespawnPoint, selectTimeOfDay } from '../src/sim/index.ts';
import { distanceToHull } from '../src/sim/interact.ts';
import { openWater } from './country-support.ts';
import { nearestLandingOn } from './mainland-support.ts';
import { build, countIn, floatCanoeAt, give, newGame, run, runUntilFail, standOn, teleportToBed } from './support.ts';

/** Open water of the Reach and of the Narrows, asked of the lake country. They were (150, 100) and (150, -500) in the island valley: dry land now. */
const REACH = openWater('reach');
const NARROWS = openWater('narrows');
const REACH_LANDING = 'silo_twins';
const NARROWS_LANDING = 'home_knoll';

/** Afloat in the Reach in a bare canoe, loaded, about to go under. */
function aboutToCapsize() {
  const state = newGame();
  state.canoe.hullTier = 2;
  build(state, 'cargo_rack');
  standOn(state, REACH_LANDING);
  floatCanoeAt(state, REACH.x, REACH.z);
  state.weather.secondsRemaining = 99999;
  give(state, 'plank', 20, 'cargo');
  give(state, 'nails', 5, 'cargo');
  give(state, 'rope', 1, 'cargo');
  give(state, 'clean_water', 4, 'cargo');
  give(state, 'driftwood', 9);
  give(state, 'hammer');
  give(state, 'lens');
  state.players[0].hunger = 91;
  state.players[0].thirst = 12;
  state.players[0].energy = 77;
  state.canoe.waterLevel = 97;
  return state;
}

describe('capsize', () => {
  it('follows the brief to the letter', () => {
    const state = aboutToCapsize();
    const timeBefore = state.time;
    const events = runUntilFail(state, { paddle: 1 }, 5);
    const types = events.map((event) => event.type);
    expect(types).toContain('capsized');
    expect(types).toContain('washed_ashore');

    // The destination is the last landing, even with a different shore closer.
    expect(REACH_LANDING).not.toBe(nearestLandingOn(REACH.x, REACH.z));
    expect(state.players[0].mode).toBe('foot');
    expect(state.players[0].islandId).toBe(REACH_LANDING);
    // ...canoe beached beside you...
    expect(state.canoe.beached).toBe(true);
    expect(distanceToHull(state, state.players[0].position.x, state.players[0].position.z)).toBeLessThan(TUNING.canoe.boardRange);
    const berth = landingBerth(REACH_LANDING, 2);
    expect(Math.hypot(state.canoe.position.x - berth.x, state.canoe.position.z - berth.z)).toBeLessThan(0.01);
    expect(state.canoe.waterLevel).toBe(0);
    // ...six hours later...
    expect(state.time - timeBefore).toBeGreaterThan(6 * 60);
    expect(state.time - timeBefore).toBeLessThan(6 * 60 + 1.5);
    expect(state.playedSeconds).toBeLessThan(1.5); // the six hours are skipped, not played
    // ...meters at 50.
    expect([state.players[0].hunger, state.players[0].thirst, state.players[0].energy]).toEqual([50, 50, 50]);

    // Lose half of every non-tool stack in the canoe cargo.
    expect(countIn(state.canoe.cargo, 'plank')).toBe(10);
    expect(countIn(state.canoe.cargo, 'nails')).toBe(3);
    expect(countIn(state.canoe.cargo, 'rope')).toBe(1);
    expect(countIn(state.canoe.cargo, 'clean_water')).toBe(2);
    const washed = events.find((event) => event.type === 'washed_ashore');
    expect(washed).toMatchObject({
      cause: 'capsized', islandId: REACH_LANDING,
      lost: [{ itemId: 'plank', count: 10 }, { itemId: 'nails', count: 2 }, { itemId: 'clean_water', count: 2 }],
    });

    // Tools, attachments and quest items are never lost. Neither is the backpack.
    expect(state.tools).toEqual(['bailing_can', 'hammer']);
    expect(state.keyItems).toEqual({ lens: 1 });
    expect(state.canoe.attachments).toEqual(['cargo_rack']);
    expect(state.canoe.hullTier).toBe(2);
    expect(countIn(state.players[0].backpack, 'driftwood')).toBe(9);
    expect(state.statistics.fails).toBe(1);
  });

  it('never costs the save: the game carries on from the beach', () => {
    const state = aboutToCapsize();
    runUntilFail(state, { paddle: 1 }, 5);
    expect(dispatch(state, { type: 'board' }).ok).toBe(true);
    run(state, { paddle: -1 }, 8);
    expect(state.canoe.beached).toBe(false);
    expect(state.statistics.fails).toBe(1);
  });
});

describe('exhaustion', () => {
  it('fails at energy 0 the same way', () => {
    const state = newGame();
    standOn(state, 'cabin_roofs');
    give(state, 'stone', 10, 'cargo');
    state.players[0].hunger = 0;
    state.players[0].energy = 1;
    const events = runUntilFail(state, {}, 10);
    expect(events.map((event) => event.type)).toContain('exhausted');
    expect(events.find((event) => event.type === 'washed_ashore')).toMatchObject({ cause: 'exhausted', islandId: 'home_knoll' });
    expect(state.players[0].islandId).toBe('home_knoll');
    expect([state.players[0].hunger, state.players[0].thirst, state.players[0].energy]).toEqual([50, 50, 50]);
    expect(countIn(state.canoe.cargo, 'stone')).toBe(5);
  });
});

describe('respawn point', () => {
  it('is First Fire by default, then the last camp slept at', () => {
    const state = newGame();
    expect(selectRespawnPoint(state)).toMatchObject({ islandId: 'home_knoll', islandName: 'First Fire', mobile: false });
    standOn(state, 'orchard_hill');
    teleportToBed(state, 'orchard_hill');
    state.time = 23 * 60;
    expect(dispatch(state, { type: 'sleep' }).ok).toBe(true);
    expect(selectRespawnPoint(state).islandId).toBe('orchard_hill');
    expect(selectTimeOfDay(state).clock).toBe('06:00');

    // The fail that goes to the camp slept at is a collapse (was a capsize here: that now stays on its own lake).
    state.canoe.hullTier = 1;
    floatCanoeAt(state, REACH.x, REACH.z);
    state.players[0].hunger = 0;
    state.players[0].energy = 1;
    const events = runUntilFail(state, {}, 10);
    expect(events.map((event) => event.type)).toContain('exhausted');
    expect(events.find((event) => event.type === 'washed_ashore')).toMatchObject({ cause: 'exhausted', islandId: 'orchard_hill' });
    expect(state.players[0].islandId).toBe('orchard_hill');
    const berth = landingBerth('orchard_hill', 1);
    expect(Math.hypot(state.canoe.position.x - berth.x, state.canoe.position.z - berth.z)).toBeLessThan(0.01);
  });

  it('follows the canoe with the canopy: wherever it was last beached', () => {
    const state = newGame();
    state.canoe.hullTier = 2;
    build(state, 'canopy', 'outrigger_port');
    standOn(state, 'silo_twins');
    const beachedAt = { ...state.canoe.lastBeached };
    expect(selectRespawnPoint(state)).toMatchObject({ islandId: 'silo_twins', mobile: true });
    // A collapse afloat in the Narrows (was a capsize: the canopy is for the fail that goes to where you slept).
    floatCanoeAt(state, NARROWS.x, NARROWS.z);
    state.players[0].hunger = 0;
    state.players[0].energy = 1;
    runUntilFail(state, {}, 10);
    expect(state.statistics.fails).toBe(1);
    expect(state.players[0].islandId).toBe('silo_twins');
    expect(state.canoe.position.x).toBeCloseTo(beachedAt.x, 6);
    expect(state.canoe.position.z).toBeCloseTo(beachedAt.z, 6);
    expect(state.canoe.beached).toBe(true);
  });

  it('a capsize under the canopy returns to the previous landing', () => {
    const state = newGame();
    state.canoe.hullTier = 2;
    build(state, 'canopy', 'outrigger_port');
    standOn(state, 'home_knoll');
    floatCanoeAt(state, NARROWS.x, NARROWS.z); // the Narrows on one outrigger
    state.canoe.waterLevel = 99;
    const events = runUntilFail(state, {}, 5);
    expect(events.find((event) => event.type === 'washed_ashore')).toMatchObject({ cause: 'capsized', islandId: NARROWS_LANDING });
    expect(NARROWS_LANDING).not.toBe(nearestLandingOn(NARROWS.x, NARROWS.z));
    const berth = landingBerth(NARROWS_LANDING, 2);
    expect(Math.hypot(state.canoe.position.x - berth.x, state.canoe.position.z - berth.z)).toBeLessThan(0.01);
  });
});

it('returns to a real landing after a later scrape and a save, including before the first crossing', async () => {
  const { serialize, deserialize } = await import('../src/save/index.ts');
  for (const start of ['island', 'water'] as const) {
    const game = start === 'island' ? newGame(7, { start: 'island' }) : newGame(7);
    if (start === 'island') {
      expect(dispatch(game, { type: 'board' }).ok).toBe(true);
    } else {
      standOn(game, 'cabin_roofs');
      expect(dispatch(game, { type: 'board' }).ok).toBe(true);
      expect(dispatch(game, { type: 'disembark' }).ok).toBe(true);
      game.canoe.lastBeached = { ...landingBerth('home_knoll', 0), islandId: 'home_knoll' };
    }
    const stop = game.canoe.lastLanding ?? game.canoe.lastBeached;
    floatCanoeAt(game, REACH.x, REACH.z);
    const saved = deserialize(serialize(game, 1));
    if (!saved.ok) throw Error(saved.reason);
    saved.state.canoe.waterLevel = 100;
    runUntilFail(saved.state, {}, 1);
    expect(saved.state.canoe.lastBeached.islandId).toBe(stop.islandId);
    expect(saved.state.canoe.position.x).toBeCloseTo(stop.x, 3);
    expect(saved.state.players[0].mode).toBe('foot');
    expect(dispatch(saved.state, { type: 'board' }).ok).toBe(true);
  }
});
