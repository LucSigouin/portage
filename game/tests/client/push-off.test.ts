import { describe, expect, it } from 'vitest';
import { InputController } from '../../src/client/input.ts';
import { buildHudModel } from '../../src/client/viewmodels/hud.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { FIXED_STEP, NEUTRAL_INPUT, addPlayer, dispatch, islandLanding, step } from '../../src/sim/index.ts';
import { floatCanoeAt, newGame, run, standOn } from '../support.ts';

function reboard() {
  const state = newGame(3);
  standOn(state, 'home_knoll');
  run(state, {}, 0.2);
  expect(dispatch(state, { type: 'board' }).ok).toBe(true);
  return state;
}

describe('backing off the shore', () => {
  it('leaves the first landing to F, then names the bound back-paddle key even while paddling into the bank', () => {
    const state = newGame(3);
    const settings = createDefaultSettings();
    settings.controls.keyBindings.backPaddle = ['KeyJ'];
    const hud = () => buildHudModel(state, settings, 0);
    run(state, { bail: true }, 8);
    for (let tick = 0; tick < 3600 && !state.canoe.beached; tick++) {
      step(state, { ...NEUTRAL_INPUT, paddle: 1 }, FIXED_STEP);
    }
    expect(state.canoe.beached).toBe(true);
    expect(state.canoe.lastBeached.islandId).toBe('home_knoll');
    expect(hud()).toMatchObject({ hint: null, prompt: { text: 'Land', keyLabel: 'F' } });
    expect(dispatch(state, { type: 'disembark' }).ok).toBe(true);
    expect(hud().hint).toBeNull();
    expect(dispatch(state, { type: 'board' }).ok).toBe(true);
    expect(hud()).toMatchObject({ hint: 'Hold J to back off the shore.', prompt: { text: 'Land', keyLabel: 'F' } });
    run(state, { paddle: 1 }, 3.5);
    expect(state.players[0].paddling).toBe(true);
    expect(hud().hint).toBe('Hold J to back off the shore.');

    const input = new InputController(settings.controls);
    const aboard = { mode: 'canoe', interactable: null, sailRaised: false, quick: [] } as const;
    input.keyDown('KeyJ', false, aboard);
    const stroke = input.sample(aboard, 0);
    expect(stroke.paddle).toBe(-1);
    run(state, stroke, 0.3);
    expect(state.canoe.beached).toBe(true);
    expect(state.canoe.speed).toBeLessThan(-0.3);
    expect(hud().hint).toBeNull();
    run(state, stroke, 2);
    expect(state.canoe.beached).toBe(false);
    expect(hud().hint).toBeNull();
  });

  it('stays quiet at the put-in, facing out, on free water and while moving in either direction', () => {
    const settings = createDefaultSettings();
    const launch = newGame(3, { start: 'island' });
    launch.canoe.waterLevel = 0;
    launch.players[0].position = { ...launch.canoe.position };
    expect(dispatch(launch, { type: 'board' }).ok).toBe(true);
    expect(buildHudModel(launch, settings, 0).hint).toBe('Hold W to paddle to the lean-to.');

    const state = reboard();
    const hud = () => buildHudModel(state, settings, 0);
    expect(hud().hint).toBe('Hold S to back off the shore.');
    for (const speed of [0.3, -0.3]) {
      state.canoe.speed = speed;
      expect(hud().hint).toBeNull();
    }
    state.canoe.speed = 0;
    state.canoe.beached = false;
    expect(hud().hint).toBeNull();
    state.canoe.beached = true;
    state.canoe.heading += Math.PI;
    expect(hud().hint).toBeNull();
    const { approach, bearing } = islandLanding('home_knoll');
    floatCanoeAt(state, approach.x, approach.z, bearing);
    expect(hud().hint).toBeNull();
    // Stepping out can set the flag before the hull reaches ground.
    state.canoe.beached = true;
    expect(hud().hint).toBeNull();
  });

  it('respects the local paddler, disabled hints, missing bindings and survival guidance', () => {
    const state = reboard();
    const settings = createDefaultSettings();
    const guest = addPlayer(state)!;
    const hint = () => buildHudModel(state, settings, 0, guest.id).hint;
    expect(dispatch(state, { type: 'disembark' }, 0).ok).toBe(true);
    expect(buildHudModel(state, settings, 0).hint).toBeNull();
    expect(hint()).toBe('Hold S to back off the shore.');
    settings.gameplay.hints = false;
    expect(hint()).toBeNull();
    settings.gameplay.hints = true;
    settings.controls.keyBindings.backPaddle = [];
    expect(hint()).toBe('Bind Back-paddle in Controls.');
    settings.controls.keyBindings.backPaddle = ['ArrowDown'];
    guest.bailing = true;
    expect(hint()).toBeNull();
    guest.bailing = false;
    expect(hint()).toBe('Hold Down to back off the shore.');
    guest.thirst = 5;
    expect(hint()).toMatch(/^Thirsty/);
    state.quests.bail_out.status = 'active';
    state.quests.bail_out.progress[0] = 0;
    state.canoe.waterLevel = 35;
    expect(hint()).toBe('Hold R to bail.');
  });
});

it('distinguishes stepping back to the launch from reaching First Fire', () => {
  const state = newGame(3, { start: 'island' });
  const settings = createDefaultSettings();
  settings.controls.keyBindings.interact = ['KeyJ'];
  const hud = () => buildHudModel(state, settings, 0);
  state.canoe.waterLevel = 0;
  state.players[0].position = { ...state.canoe.position };
  expect(dispatch(state, { type: 'board' }).ok).toBe(true);
  expect(hud().prompt).toBeNull();
  const paddle = () => step(state, { ...NEUTRAL_INPUT, paddle: 1 }, FIXED_STEP);
  for (let i = 0; i < 500 && state.statistics.distancePaddled < 5; i++) paddle();
  expect(state.statistics.distancePaddled).toBeGreaterThanOrEqual(5);
  expect(hud().prompt).toMatchObject({ keyLabel: 'J', text: 'Land back at shore' });
  settings.gameplay.hints = false;
  expect(hud().prompt?.text).toBe('Land');
  settings.gameplay.hints = true;
  for (let i = 0; i < 3600 && !state.canoe.beached; i++) paddle();
  expect(state.canoe.lastBeached.islandId).toBe('home_knoll');
  expect(hud().prompt?.text).toBe('Land');
});
