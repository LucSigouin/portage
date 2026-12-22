/** The paddler's card (feedback 64), the look round the canoe, and the words and the mark of the crossing (feedback 63). */
import { describe, expect, it } from 'vitest';
import { CROSSING, TOMS_PADDLE } from '../../src/data/crossing.ts';
import { ChaseCamera } from '../../src/client/camera.ts';
import { buildHudModel } from '../../src/client/viewmodels/index.ts';
import { CROSSING_WORDS, crossingWords } from '../../src/client/viewmodels/crossing.ts';
import { sideGoal } from '../../src/client/viewmodels/compassmarks.ts';
import { buildSideActions } from '../../src/client/viewmodels/sideactions.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import { sideActionsView } from '../../src/interface/sideactions/view.ts';
import { newGame } from '../support.ts';

function afloat(x = -130, z = 400): GameState {
  const state = newGame(3);
  state.quests.bail_out.status = 'completed';
  Object.assign(state.canoe, { hullTier: 2, attachments: ['outrigger_port', 'fishing_rig'], beached: false, waterLevel: 0, speed: 3, heading: -1.6 });
  Object.assign(state.canoe.position, { x, z });
  Object.assign(state.players[0], { mode: 'canoe', seat: 0 });
  Object.assign(state.players[0].position, { x, z });
  return state;
}
const settings = createDefaultSettings();
const texts = (state: GameState): string[] => buildSideActions(state, settings, 0).map((action) => `${action.keyLabel} ${action.text}`);

describe('the paddler’s card', () => {
  it('lists only what can be done now, three at most, with the player’s own keys', () => {
    const state = afloat();
    expect(texts(state)).toEqual(['G Trail a line', 'T Look around']);
    state.canoe.waterLevel = 46;
    expect(texts(state)).toEqual(['G Trail a line', 'R Hold to bail', 'T Look around']);
    expect(buildSideActions(state, settings, 0)[1]).toMatchObject({ urgent: true, note: 'Water 45%', intent: null });
    state.canoe.lineOut = true;
    expect(texts(state)[0]).toBe('G Bring the line in');
    state.canoe.attachments = [];
    delete state.canoe.lineOut;
    state.canoe.waterLevel = 3;
    expect(texts(state)).toEqual(['T Look around']);
    const rebound = createDefaultSettings();
    rebound.controls.keyBindings.lookAround = ['KeyY'];
    expect(buildSideActions(state, rebound, 0)[0].keyLabel).toBe('Y');
  });

  it('says how the line does', () => {
    const state = afloat();
    state.canoe.lineOut = true;
    const note = (): string => buildSideActions(state, settings, 0)[0].note;
    state.canoe.fishProgress = 0.62;
    expect(note()).toBe('Next fish 60%');
    state.canoe.speed = 6;
    expect(note()).toBe('Too fast for a bite');
    state.canoe.speed = 0;
    expect(note()).toBe('Paddle to trail it');
  });

  it('is gone ashore, on a beach, in a talk, asleep, and on the very first crossing', () => {
    for (const change of [
      (state: GameState) => { state.players[0].mode = 'foot'; },
      (state: GameState) => { state.canoe.beached = true; },
      (state: GameState) => { state.players[0].dialogue = { npcId: 'wren', nodeId: 'meet' }; },
      (state: GameState) => { state.players[0].asleep = true; },
      (state: GameState) => { state.quests.bail_out.status = 'active'; },
    ]) {
      const state = afloat();
      change(state);
      expect(buildSideActions(state, settings, 0)).toEqual([]);
    }
    expect(sideActionsView([])).toEqual([]);
  });

  it('takes the place of the bailing tip once the bay is crossed', () => {
    const state = afloat();
    state.canoe.waterLevel = 60;
    expect(buildHudModel(state, settings, 0).hint).toBeNull();
    state.quests.bail_out.status = 'active';
    expect(buildHudModel(state, settings, 0).hint).toBe('Hold R to bail.');
  });
});

describe('looking round', () => {
  const surface = { ground: () => -5, water: () => 0 } as never;
  const subject = { mode: 'canoe' as const, position: { x: 0, y: 0, z: 0 }, heading: 0, moving: false };
  const still = { yawDelta: 0, pitchDelta: 0, zoomDelta: 0, dragging: false };
  const options = { fieldOfView: 60, autoCentre: true, reduceMotion: false };
  const turned = (camera: ChaseCamera, seconds: number, input = still, over = options): number => {
    let sum = 0;
    for (let frame = 0; frame < seconds * 60; frame += 1) {
      const before = camera.yaw;
      camera.update(subject, input, over, surface, 1 / 60);
      sum += Math.atan2(Math.sin(camera.yaw - before), Math.cos(camera.yaw - before));
    }
    return sum;
  };

  it('goes once round and stops, and the key or the mouse stops it sooner', () => {
    const camera = new ChaseCamera();
    turned(camera, 0.1);
    camera.lookAround();
    expect(turned(camera, 12)).toBeCloseTo(2 * Math.PI, 2);
    expect(turned(camera, 1)).toBeCloseTo(0, 6);
    camera.lookAround();
    turned(camera, 2);
    camera.lookAround();
    expect(turned(camera, 1)).toBeCloseTo(0, 6);
    camera.lookAround();
    turned(camera, 1);
    turned(camera, 1 / 60, { ...still, yawDelta: 0.01 });
    expect(turned(camera, 1)).toBeCloseTo(0, 6);
  });

  it('jumps a quarter turn with reduced camera motion', () => {
    const camera = new ChaseCamera();
    const calm = { ...options, reduceMotion: true };
    turned(camera, 0.1, still, calm);
    camera.lookAround();
    expect(turned(camera, 1, still, calm)).toBeCloseTo(Math.PI / 2, 4);
  });
});

describe('the crossing’s words', () => {
  it('come one at a time and go again, and follow where the canoe is', () => {
    const state = afloat();
    state.loonsQuietAt = state.time;
    const start = state.time;
    const at = (seconds: number): string | null => { state.time = start + seconds; return crossingWords(state, 0); };
    expect(at(3)).toBe(CROSSING_WORDS.quiet);
    expect(at(13)).toBeNull();
    const windUp = CROSSING.quietSeconds + 6;
    expect(at(windUp)).toBe(CROSSING_WORDS.open);
    Object.assign(state.canoe.position, { x: -140, z: 432 });
    expect(at(windUp)).toBe(CROSSING_WORDS.lee);
    expect(at(60)).toBe(CROSSING_WORDS.smoke);
    state.reachedPlaces = ['island:steeple_rock'];
    expect(at(60)).toBeNull();
  });

  it('go with the hints switch', () => {
    const state = afloat();
    state.loonsQuietAt = state.time - 3;
    const quiet = createDefaultSettings();
    expect(buildHudModel(state, quiet, 0).hint).toBe(CROSSING_WORDS.quiet);
    quiet.gameplay.hints = false;
    expect(buildHudModel(state, quiet, 0).hint).toBeNull();
  });

  it('puts one red ? over the paddle for a canoe coming by, until it is taken', () => {
    const state = afloat(TOMS_PADDLE.x + 100, 420);
    expect(sideGoal(state, 0)).toMatchObject({ questId: 'toms_paddle' });
    state.flags.toms_paddle = true;
    expect(sideGoal(state, 0)?.questId).not.toBe('toms_paddle');
    const far = afloat(TOMS_PADDLE.x + 200, 420);
    expect(sideGoal(far, 0)?.questId).not.toBe('toms_paddle');
  });
});
