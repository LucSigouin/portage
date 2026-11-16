import { describe, expect, it } from 'vitest';
import { NODES, TUNING } from '../src/data/index.ts';
import { dispatch, selectInteractable, selectTimeOfDay } from '../src/sim/index.ts';
import type { GameState } from '../src/sim/index.ts';
import { RAIN_FILLED, rainStillNeeded } from '../src/sim/rainfill.ts';
import { countIn, newGame, run, standOn, teleportToBed, teleportToNode } from './support.ts';

/**
 * Round 7, a friend: "rain barrels don't make sense right now". A barrel is full when the game starts. Once
 * emptied it fills only with rain: 60 seconds of it in total, however long the dry spells between.
 */
const BARREL = RAIN_FILLED.find((spot) => spot.definition.islandId === 'home_knoll')!.definition;
const WAIT = TUNING.nodes.rainFillSeconds;

function sky(state: GameState, kind: 'clear' | 'rain'): void {
  state.weather.kind = kind;
  state.weather.nextKind = kind;
  state.weather.secondsRemaining = 1e9;
  state.weather.stormLevel = 0;
}

/** Standing at Home Knoll's barrel under a clear sky, hands free. */
function atBarrel(): GameState {
  const state = newGame(7);
  standOn(state, 'home_knoll');
  teleportToNode(state, BARREL.id);
  sky(state, 'clear');
  return state;
}

const full = (state: GameState) => rainStillNeeded(state, BARREL.id, 0) === 0;
const prompt = (state: GameState) => selectInteractable(state);

describe('a rain barrel', () => {
  it('is the one kind of spot marked to fill with rain, four of them', () => {
    expect(WAIT).toBe(60);
    // Five until the lore: The Beacon's barrel went with its camp (The Cairn is bare rock, `BUILD.md` section 2).
    expect(RAIN_FILLED.map((spot) => spot.definition.typeId)).toEqual(['rain_barrel', 'rain_barrel', 'rain_barrel', 'rain_barrel']);
    const marked = NODES.filter((node) => node.actions.some((action) => action.fillsWithRain));
    expect(new Set(marked.map((node) => node.typeId))).toEqual(new Set(['rain_barrel']));
    expect(NODES.filter((node) => node.typeId === 'rain_barrel')).toHaveLength(marked.length);
  });

  it('is full when the game starts, and gives its water once', () => {
    const state = atBarrel();
    expect(prompt(state)).toMatchObject({ kind: 'node', nodeId: BARREL.id, prompt: 'Fill up: Rain barrel', available: true });
    expect(dispatch(state, { type: 'scavenge' }).ok).toBe(true);
    expect(countIn(state.players[0].backpack, 'clean_water')).toBeGreaterThanOrEqual(2);
    expect(full(state)).toBe(false);
    expect(rainStillNeeded(state, BARREL.id, 0)).toBe(WAIT);
  });

  it('stays empty through any length of dry weather, and says so', () => {
    const state = atBarrel();
    dispatch(state, { type: 'scavenge' });
    const water = countIn(state.players[0].backpack, 'clean_water');
    // Twice the old ten minutes, all of it dry.
    run(state, {}, 2 * TUNING.nodes.refillSeconds);
    expect(full(state)).toBe(false);
    expect(rainStillNeeded(state, BARREL.id, 0)).toBeCloseTo(WAIT, 6);
    expect(prompt(state)).toMatchObject({ kind: 'node', nodeId: BARREL.id, prompt: 'Rain barrel: empty until it rains', available: false });
    // The key does nothing there, and says so in the words the game already has.
    expect(dispatch(state, { type: 'scavenge' })).toMatchObject({ ok: false, reason: 'nothing_in_reach' });
    expect(countIn(state.players[0].backpack, 'clean_water')).toBe(water);
  });

  it('is full again after 60 seconds of rain in total, with the dry spells between not counted', () => {
    const state = atBarrel();
    dispatch(state, { type: 'scavenge' });
    sky(state, 'rain');
    run(state, {}, 30);
    expect(rainStillNeeded(state, BARREL.id, 0)).toBeCloseTo(WAIT - 30, 6);
    sky(state, 'clear');
    run(state, {}, 300);
    expect(rainStillNeeded(state, BARREL.id, 0)).toBeCloseTo(WAIT - 30, 6);
    sky(state, 'rain');
    run(state, {}, 29);
    expect(full(state)).toBe(false);
    expect(prompt(state)).toMatchObject({ available: false });
    run(state, {}, 1.5);
    expect(full(state)).toBe(true);
    expect(prompt(state)).toMatchObject({ nodeId: BARREL.id, prompt: 'Fill up: Rain barrel', available: true });
    expect(dispatch(state, { type: 'scavenge' }).ok).toBe(true);
    // Full, it stays full through dry weather: the wait never comes back by itself.
    const again = atBarrel();
    run(again, {}, 120);
    expect(full(again)).toBe(true);
  });

  it('fills through a rainy night slept, and not through a dry one', () => {
    const night = (kind: 'clear' | 'rain'): GameState => {
      const state = atBarrel();
      state.time = 21 * 60;
      dispatch(state, { type: 'scavenge' });
      teleportToBed(state, 'home_knoll');
      sky(state, kind);
      expect(dispatch(state, { type: 'sleep' }).ok).toBe(true);
      expect(selectTimeOfDay(state)).toMatchObject({ day: 2, clock: '06:00' });
      return state;
    };
    expect(full(night('rain'))).toBe(true);
    const dry = night('clear');
    expect(full(dry)).toBe(false);
    expect(rainStillNeeded(dry, BARREL.id, 0)).toBeCloseTo(WAIT, 6);
  });

  it('emptied in an older save, with ten minutes on its clock, waits for the same 60 seconds of rain', () => {
    const state = atBarrel();
    state.nodes[BARREL.id] = { readyAt: [state.time + TUNING.nodes.refillSeconds], leftover: [] };
    run(state, {}, 5);
    expect(rainStillNeeded(state, BARREL.id, 0)).toBeCloseTo(WAIT, 6);
    sky(state, 'rain');
    run(state, {}, WAIT + 0.5);
    expect(full(state)).toBe(true);
    // One whose ten minutes had already passed is full, as it was.
    const old = atBarrel();
    old.nodes[BARREL.id] = { readyAt: [old.time - 1], leftover: [] };
    run(old, {}, 5);
    expect(full(old)).toBe(true);
  });

  it('leaves every other spot on the ten-minute clock, rain or no rain', () => {
    const bush = NODES.find((node) => node.islandId === 'home_knoll' && node.typeId === 'berry_bush')!;
    const state = newGame(7);
    standOn(state, 'home_knoll');
    teleportToNode(state, bush.id);
    sky(state, 'clear');
    expect(dispatch(state, { type: 'scavenge' }).ok).toBe(true);
    expect(state.nodes[bush.id]!.readyAt[0]).toBe(state.time + TUNING.nodes.refillSeconds);
    const readyAt = state.nodes[bush.id]!.readyAt[0];
    run(state, {}, 60);
    expect(state.nodes[bush.id]!.readyAt[0]).toBe(readyAt);
  });
});
