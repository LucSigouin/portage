import { expect, it } from 'vitest';
import { createPanelState } from '../../src/client/panels.ts';
import { buildInterfaceModel } from '../../src/client/viewmodels/index.ts';
import { CrossingHints } from '../../src/client/viewmodels/put-in.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { dispatch } from '../../src/sim/index.ts';
import { newGame, run } from '../support.ts';

function launch(readMap = false) {
  const game = newGame(3, { start: 'island' });
  const player = game.players[0];
  const settings = createDefaultSettings();
  const panels = createPanelState('game');
  const hints = new CrossingHints();
  function frame(dt = .1, autoPaddle = false) {
    const model = buildInterfaceModel({
      game, settings, panels, paused: false, cameraYaw: 0, toasts: [], slots: [], latestSlot: null,
      currentSlot: null, now: 0, capture: null, bindingNotice: '', progressText: '', debug: null,
    });
    return hints.update(game, player, settings, model, autoPaddle, dt);
  }
  if (readMap) {
    panels.stack.push('map');
    expect(frame()).toBeUndefined();
    panels.stack.pop();
  }
  game.canoe.waterLevel = 0;
  player.position = { ...game.canoe.position };
  expect(dispatch(game, { type: 'board' }).ok).toBe(true);
  return { game, settings, panels, frame };
}

it('remembers opening the map before inspecting the canoe', () => {
  const { game, frame } = launch(true);
  run(game, { paddle: 1 }, 14);
  expect(frame()).toBeUndefined();
});

it('spaces four tips across open water and leaves the approach clear', () => {
  const { game, frame } = launch();
  const changes: Array<[number, string | undefined]> = [];
  let last: string | undefined;
  for (let i = 0; i < 42; i++) {
    const key = frame(1)?.key;
    if (key !== last) changes.push([i, key]);
    last = key;
    run(game, { paddle: 1 }, 1);
  }
  expect(game.canoe.lastBeached.islandId).toBe('home_knoll');
  expect(changes.map(([, key]) => key)).toEqual(['Q', undefined, 'M', undefined, 'J', undefined, 'Tab', undefined]);
  for (let i = 1; i < changes.length; i++) {
    expect(changes[i][0] - changes[i - 1][0]).toBeGreaterThanOrEqual(i % 2 ? 4 : 2);
  }
  expect(changes.at(-1)![0]).toBeLessThan(35);
});

it('uses current bindings, yields to other guidance and skips familiar actions', () => {
  const { game, settings, panels, frame } = launch();
  const keys = settings.controls.keyBindings;
  keys.autoPaddle = ['KeyZ'];
  run(game, { paddle: 1 }, 6);
  expect(frame()?.key).toBe('Z');
  settings.gameplay.hints = false;
  expect(frame()).toBeUndefined();
  settings.gameplay.hints = true;
  game.canoe.waterLevel = 50;
  expect(frame()).toBeUndefined();
  game.canoe.waterLevel = 0;
  expect(frame(.1, true)).toBeUndefined();
  expect(frame()).toBeUndefined();
  run(game, { paddle: 1 }, 8);
  keys.map = [];
  expect(frame()).toBeUndefined();
  keys.map = ['KeyI'];
  expect(frame()).toMatchObject({ key: 'I', panel: 'map' });
  panels.stack.push('quest_log');
  expect(frame()).toBeUndefined();
  panels.stack.pop();
  expect(frame()?.key).toBe('I');
  for (let i = 0; i < 56; i++) frame();
  expect(frame()).toBeUndefined();
  run(game, { paddle: 1 }, 8);
  expect(frame()).toBeUndefined();
});
