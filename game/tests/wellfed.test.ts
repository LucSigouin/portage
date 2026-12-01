import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/data/index.ts';
import { buildHudModel } from '../src/client/viewmodels/index.ts';
import { createDefaultSettings } from '../src/settings/index.ts';
import { selectMeters } from '../src/sim/index.ts';
import type { GameState } from '../src/sim/index.ts';
import { isWellFed, updateSurvival } from '../src/sim/survival.ts';
import { floatCanoeAt, newGame, standOn, teleportToBed } from './support.ts';

/**
 * Round 7, Luc: "when hunger adn thirst and 75%+ then your enevergy drain is 50% less". Each case is one second
 * of the meters' own rule (`updateSurvival`), by day in clear weather unless it says otherwise.
 */
const S = TUNING.survival;
const NOON = 12 * TUNING.time.hourSeconds;
const MIDNIGHT = 0;

type Setup = { hunger: number; thirst: number; energy?: number; time?: number; storm?: number; exerting?: boolean; bailing?: boolean; moving?: boolean };

/** Energy gained (lost when negative) in one second, from 60 unless the case says. */
function energyChange(state: GameState, setup: Setup): number {
  const player = state.players[0]!;
  const energy = setup.energy ?? 60;
  Object.assign(player, { hunger: setup.hunger, thirst: setup.thirst, energy, exerting: setup.exerting ?? false, bailing: setup.bailing ?? false });
  state.time = setup.time ?? NOON;
  state.weather.stormLevel = setup.storm ?? 0;
  updateSurvival(state, player, { moving: setup.moving ?? false }, 1);
  return player.energy - energy;
}

/** On the open shore of Home Knoll, out of the fire's reach. */
function ashore(): GameState {
  const state = newGame(7);
  standOn(state, 'home_knoll');
  expect(selectMeters(state).sheltered).toBe(false);
  return state;
}

/** Afloat in the bare canoe: no canopy, no firebox, no lantern. */
function afloat(): GameState {
  const state = newGame(7);
  floatCanoeAt(state, 0, 880);
  expect(selectMeters(state).sheltered).toBe(false);
  return state;
}

/** A little over the line: the second itself takes a crumb of hunger and thirst before energy is counted. */
const FED = { hunger: 76, thirst: 76 };
const NOT_QUITE = { hunger: 74, thirst: 100 };

describe('well fed', () => {
  it('is on with hunger and thirst both at 75 or more, and off at 74 of either', () => {
    expect(TUNING.survival.wellFedAtLeast).toBe(75);
    expect(TUNING.survival.wellFedEnergyCostShare).toBe(0.5);
    expect(isWellFed({ hunger: 75, thirst: 75 })).toBe(true);
    expect(isWellFed({ hunger: 100, thirst: 100 })).toBe(true);
    expect(isWellFed({ hunger: 74, thirst: 100 })).toBe(false);
    expect(isWellFed({ hunger: 100, thirst: 74 })).toBe(false);
    const state = ashore();
    Object.assign(state.players[0]!, { hunger: 90, thirst: 80 });
    expect(selectMeters(state).wellFed).toBe(true);
    state.players[0]!.thirst = 74.9;
    expect(selectMeters(state).wellFed).toBe(false);
  });

  it('halves what running costs', () => {
    expect(energyChange(ashore(), { ...NOT_QUITE, exerting: true })).toBeCloseTo(-S.runEnergyPerSecond, 9);
    expect(energyChange(ashore(), { ...FED, exerting: true })).toBeCloseTo(-S.runEnergyPerSecond / 2, 9);
  });

  it('halves what the power stroke costs', () => {
    expect(energyChange(afloat(), { ...NOT_QUITE, exerting: true })).toBeCloseTo(-S.powerStrokeEnergyPerSecond, 9);
    expect(energyChange(afloat(), { ...FED, exerting: true })).toBeCloseTo(-S.powerStrokeEnergyPerSecond / 2, 9);
  });

  it('halves what bailing costs', () => {
    expect(energyChange(afloat(), { ...NOT_QUITE, exerting: true, bailing: true })).toBeCloseTo(-S.bailEnergyPerSecond, 9);
    expect(energyChange(afloat(), { ...FED, exerting: true, bailing: true })).toBeCloseTo(-S.bailEnergyPerSecond / 2, 9);
  });

  it('halves what a cold night costs, and leaves the rest it is taken from whole', () => {
    expect(energyChange(ashore(), { ...NOT_QUITE, time: MIDNIGHT })).toBeCloseTo(S.restEnergyPerSecond - S.coldNightEnergyPerSecond, 9);
    expect(energyChange(ashore(), { ...FED, time: MIDNIGHT })).toBeCloseTo(S.restEnergyPerSecond - S.coldNightEnergyPerSecond / 2, 9);
  });

  it('halves what a storm costs', () => {
    expect(energyChange(ashore(), { ...NOT_QUITE, storm: 1 })).toBeCloseTo(S.restEnergyPerSecond - S.stormEnergyPerSecond, 9);
    expect(energyChange(ashore(), { ...FED, storm: 1 })).toBeCloseTo(S.restEnergyPerSecond - S.stormEnergyPerSecond / 2, 9);
  });

  it('does not touch what gives energy: rest, a slow walk, a fire', () => {
    expect(energyChange(ashore(), FED)).toBeCloseTo(S.restEnergyPerSecond, 9);
    expect(energyChange(ashore(), NOT_QUITE)).toBeCloseTo(S.restEnergyPerSecond, 9);
    expect(energyChange(ashore(), { ...FED, moving: true })).toBeCloseTo(S.lightActivityEnergyPerSecond, 9);
    const fed = newGame(7);
    const hungry = newGame(7);
    for (const state of [fed, hungry]) {
      standOn(state, 'home_knoll');
      teleportToBed(state, 'home_knoll');
      expect(selectMeters(state).sheltered).toBe(true);
    }
    expect(energyChange(fed, { ...FED, time: MIDNIGHT })).toBeCloseTo(energyChange(hungry, { ...NOT_QUITE, time: MIDNIGHT }), 9);
  });

  it('does nothing for a starving player: the whole cost, and the starving drain on top', () => {
    const starving = { hunger: 0, thirst: 100 };
    expect(isWellFed(starving)).toBe(false);
    // From 30: a starving player's energy is capped at 40, and the cap is not the point here.
    expect(energyChange(ashore(), { ...starving, energy: 30, exerting: true })).toBeCloseTo(-S.runEnergyPerSecond - S.starvingEnergyPerSecond, 9);
  });

  it('is written beside the energy meter while it is on, and on no other meter', () => {
    const settings = createDefaultSettings();
    const state = ashore();
    Object.assign(state.players[0]!, { hunger: 80, thirst: 76 });
    const notes = () => buildHudModel(state, settings, 0, 0).meters.map((meter) => [meter.id, meter.note ?? null]);
    expect(notes()).toEqual([['hunger', null], ['thirst', null], ['energy', 'Well fed']]);
    state.players[0]!.thirst = 74;
    expect(notes()).toEqual([['hunger', null], ['thirst', null], ['energy', null]]);
  });
});
