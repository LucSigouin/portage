import { describe, expect, it } from 'vitest';
import { Session } from '../../src/client/session.ts';
import { buildHudModel } from '../../src/client/viewmodels/hud.ts';
import { shorePrompt } from '../../src/client/viewmodels/put-in.ts';
import { ChaseCamera, subjectFromState, surfaceFromState } from '../../src/client/camera.ts';
import { landingPose, pickShore, ShoreCamera } from '../../src/client/shore-camera.ts';
import { SHORE_SOLIDS } from '../../src/data/putin.ts';
import { TUNING } from '../../src/data/tuning.ts';
import { SAVE_KEY_PREFIX, deserialize } from '../../src/save/index.ts';
import {
  FIXED_STEP, PUT_IN, addPlayer, bodyBlocked, canoeAtPutIn, dispatch, distanceToHull, groundHeight, islandCharted, selectInteractable,
} from '../../src/sim/index.ts';
import { FakeStorage } from '../support.ts';
import oldSlot from '../fixtures/lake-seed7-min047.json?raw';

const yaw = 148 * Math.PI / 180;
const key = (session: Session, code: string): void => {
  session.keyDown(code);
  session.keyUp(code);
};

function launch(seed = 3) {
  const storage = new FakeStorage();
  const session = new Session({ storage, now: () => 1000, randomSeed: () => seed });
  session.newGame(0, 'scout');
  const game = session.game!;
  return {
    session, game, storage, p: game.players[0], canoe: game.canoe,
    tap: (code = 'KeyF') => key(session, code), wait: (seconds: number) => session.advance(seconds, yaw),
  };
}

describe('First Light at the foot of Kettle Lake', () => {
  it('keeps the real camp, its discovery and the first jar across the bay', () => {
    const { session, game, p, canoe, wait } = launch();
    expect(p).toMatchObject({ character: 'scout', mode: 'foot', seat: null, islandId: null });
    expect(p.position).toMatchObject(PUT_IN.edge);
    expect(p.position.y).toBe(groundHeight(p.position.x, p.position.z));
    expect(p.position.y).toBeGreaterThan(0.2);
    expect(bodyBlocked(p.position.x, p.position.z)).toBe(false);
    expect(canoeAtPutIn(game)).toBe(true);
    expect(canoe.waterLevel).toBe(TUNING.canoe.startWaterLevel);
    expect(game.time / TUNING.time.hourSeconds).toBeCloseTo(6 + 37 / 60);
    expect(session.tripPlan).toBe(true);
    expect(session.shore?.phase).toBe('inspect');
    wait(10);
    expect(canoe.waterLevel).toBe(TUNING.canoe.startWaterLevel);
    expect(game.discoveredIslands).toEqual([]);
    expect(islandCharted(game, 'home_knoll')).toBe(false);
    expect(game.quests.bail_out.progress).toEqual([0, 0]);
    expect(game.statistics.distanceWalked).toBe(0);
    for (const rock of SHORE_SOLIDS) expect(bodyBlocked(rock.x, rock.z)).toBe(true);
  });

  it('walks and turns, spends energy on three real scoops, sights camp and boards', () => {
    const { session, game, wait, tap, p, canoe } = launch();
    tap();
    expect(session.tripPlan).toBe(false);
    wait(1);
    expect(session.shore?.phase).toBe('walk');
    expect(game.statistics.distanceWalked).toBeGreaterThan(1);
    expect(game.statistics.distanceWalked).toBeLessThan(3);
    wait(2.5);
    expect(session.shore?.phase).toBe('ready');
    expect(session.shore?.kneel).toBe(1);
    expect(distanceToHull(game, p.position.x, p.position.z)).toBeGreaterThan(0.61);
    expect(p.position.y).toBeGreaterThan(0);
    const energy = p.energy;
    tap('KeyR');
    wait(0.55);
    expect(p.bailing && p.exerting && canoe.bailing).toBe(true);
    expect(p.energy).toBeLessThan(energy);
    wait(0.4);
    expect(canoe.waterLevel).toBeCloseTo(20);
    expect(game.quests.bail_out.progress).toEqual([0, 0]);
    wait(0.95);
    expect(canoe.waterLevel).toBe(10);
    expect(game.quests.bail_out.progress).toEqual([1, 0]);
    wait(0.95);
    expect(canoe.waterLevel).toBe(0);
    expect(p.bailing || p.exerting || canoe.bailing).toBe(false);
    expect(p.mode).toBe('foot');
    expect(game.quests.bail_out.progress).toEqual([1, 0]);
    wait(1.3);
    expect(session.shore?.phase).toBe('sight');
    tap();
    wait(1.4);
    expect(session.shore?.phase).toBe('look');
    tap('KeyR');
    expect(p.mode).toBe('foot');
    tap();
    expect(p.mode).toBe('canoe');
    expect(session.shore).toBeUndefined();
    const model = buildHudModel(game, session.settings, yaw);
    expect(model.prompt).toBeNull();
    expect(model.hint).toContain('Hold W');
  });

  it.each([1, 3, 7, 20, 159])('crosses straight to First Fire with the first quest still valid, seed %d', (seed) => {
    const { session, game, wait, tap, p } = launch(seed);
    tap('KeyR');
    wait(8);
    expect(session.shore?.phase).toBe('sight');
    tap();
    wait(1.6);
    tap();
    session.keyDown('KeyW');
    wait(45);
    session.keyUp('KeyW');
    expect(selectInteractable(game)?.kind).toBe('land');
    expect(game.statistics.distancePaddled).toBeGreaterThan(100);
    expect(game.statistics.distancePaddled).toBeLessThan(131);
    tap();
    wait(10 * FIXED_STEP); // The chart checks the crew’s surroundings every ten ticks.
    expect(p).toMatchObject({ mode: 'foot', islandId: 'home_knoll' });
    expect(game.quests.bail_out.status).toBe('completed');
    expect(game.quests.bail_out.progress).toEqual([1, 1]);
    expect(islandCharted(game, 'home_knoll')).toBe(true);
    expect(session.shore).toBeUndefined();
  });

  it('saves water and position mid-scoop without leaving the hands stuck or reissuing a first note', () => {
    const { session, wait, tap, p, canoe } = launch();
    tap('KeyR');
    wait(4.5);
    expect(session.shore?.phase).toBe('bail');
    const water = canoe.waterLevel;
    expect(water).toBeGreaterThan(0);
    expect(water).toBeLessThan(TUNING.canoe.startWaterLevel);
    expect(session.saveNow()).toBe(true);
    expect(session.loadGame(0)).toBe(true);
    expect(session.tripPlan).toBe(false);
    expect(session.shore?.phase).toBe('inspect');
    expect(session.game!.players[0].position).toEqual(p.position);
    wait(0.2);
    expect(session.game!.canoe.waterLevel).toBe(water);
    expect(session.game!.players[0].bailing || session.game!.canoe.bailing).toBe(false);
    tap('KeyR');
    wait(5.5);
    expect(session.game!.canoe.waterLevel).toBe(0);
    expect(session.saveNow() && session.loadGame(0)).toBe(true);
    expect(session.shore?.phase).toBe('sight');
  });

  it('a pre-film slot continues at the saved spot, with the same crew and water level', () => {
    const { session, storage } = launch();
    const loaded = deserialize(oldSlot);
    if (!loaded.ok) throw new Error(loaded.reason);
    storage.setItem(SAVE_KEY_PREFIX + '1', oldSlot);
    expect(session.loadGame(1)).toBe(true);
    const game = session.game!;
    expect(session.shore).toBeUndefined();
    expect(session.tripPlan).toBe(false);
    expect(game.canoe.position).toEqual(loaded.state.canoe.position);
    expect(game.canoe.waterLevel).toBe(loaded.state.canoe.waterLevel);
    expect(game.players[0].position).toEqual(loaded.state.players[0].position);
    expect(game.players[0].mode).toBe(loaded.state.players[0].mode);
  });

  it('names the bound paddle key when boarding and respects hidden hints', () => {
    const { session, game } = launch();
    session.settings.controls.keyBindings.paddle = ['KeyU'];
    expect(shorePrompt(game, session.settings, 'look').shore?.cue).toContain('hold U');
    session.settings.gameplay.hints = false;
    expect(shorePrompt(game, session.settings, 'board').shore?.cue).toBe('');
  });

  it('honours both bindings, a pause and a cancelled approach or pour', () => {
    const { session, wait, tap, game, canoe, p } = launch();
    session.handleIntent({ type: 'begin_rebind', action: 'interact', slot: 0 });
    tap('KeyI');
    session.handleIntent({ type: 'begin_rebind', action: 'bail', slot: 0 });
    tap('KeyL');
    expect(shorePrompt(game, session.settings, 'inspect').keyLabel).toBe('I');
    expect(shorePrompt(game, session.settings, 'ready').keyLabel).toBe('L');
    tap('KeyI');
    wait(0.4);
    tap('KeyI');
    expect(session.shore?.phase).toBe('inspect');
    tap('KeyL');
    wait(4.3);
    const level = canoe.waterLevel;
    expect(p.bailing).toBe(true);
    tap('Escape');
    wait(1);
    expect(canoe.waterLevel).toBe(level);
    tap('Escape');
    session.keyDown('KeyS');
    wait(0.15);
    session.keyUp('KeyS');
    expect(session.shore?.phase).toBe('inspect');
    expect(p.bailing || canoe.bailing).toBe(false);
    expect(canoe.waterLevel).toBe(level);
  });

  it('can walk past the stern and return from the lake side without crossing through the hull', () => {
    const { session, wait, tap, game, p } = launch();
    session.keyDown('KeyW');
    wait(2.8);
    session.keyUp('KeyW');
    tap();
    for (let i = 0; i < 380; i++) {
      wait(FIXED_STEP);
      expect(distanceToHull(game, p.position.x, p.position.z)).toBeGreaterThanOrEqual(0.61);
    }
    expect(session.shore?.phase).toBe('ready');
  });

  it('matches the closing shot to the playable camera on wide and tall screens', () => {
    const { game, p, session } = launch();
    const subject = subjectFromState(game, { moveX: 0, moveY: 0 });
    const surface = surfaceFromState(game);
    const input = { yawDelta: 0, pitchDelta: 0, zoomDelta: 0, dragging: false };
    for (const [aspect, fieldOfView] of [[16 / 9, 60], [21 / 9, 75], [9 / 16, 54]] as const) {
      const view = new ShoreCamera(), camera = new ChaseCamera();
      const options = { fieldOfView, autoCentre: true, reduceMotion: false };
      camera.snapBehind(subject);
      view.reset(camera, subject, session.shore);
      const chase = camera.update(subject, input, options, surface, 0);
      const play = view.frame(camera, subject, session.shore, input, chase, surface, options, aspect, 0);
      const at = (t: number) => landingPose(play, p.position, aspect, t);
      expect(at(6.5).position.y).toBeLessThan(at(7).position.y);
      expect(at(7.91).fieldOfView).toBeCloseTo(play.fieldOfView, 3);
      expect(at(7.96)).toEqual(play);
      expect(at(8)).toEqual(play);
    }
  });

  it('distinguishes taps on the hull, granite, and sky using the active camera', () => {
    const { session, wait, game, p } = launch();
    const view = new ShoreCamera();
    const camera = new ChaseCamera();
    const options = { fieldOfView: 60, autoCentre: true, reduceMotion: false };
    const input = {yawDelta:0, pitchDelta:0, zoomDelta:0, dragging:false};
    const subject = subjectFromState(game, { moveX: 0, moveY: 0 });
    const surface = surfaceFromState(game);
    camera.snapBehind(subject);
    view.reset(camera, subject, session.shore);
    const chase = camera.update(subject, input, options, surface, 0);
    const pose = view.frame(camera, subject, session.shore, input, chase, surface, options, 16 / 9, 0);
    expect(pickShore(game, pose, 0.5, 0.07, 16 / 9)).toBeNull();
    expect(pickShore(game, pose, 0.54, 0.52, 16 / 9)).toBe('canoe');
    const point = pickShore(game, pose, 0.61, 0.65, 16 / 9);
    if (!point || point === 'canoe') throw new Error('No dry ground');
    expect(session.shore!.walkTo(game, p, point)).toBe(true);
    wait(2);
    expect(Math.hypot(p.position.x - point.x, p.position.z - point.z)).toBeLessThan(0.08);
    expect(session.shore?.phase).toBe('inspect');
  });

  it('keeps early crew on the island and a late join aboard after push-off', () => {
    const { game, tap, wait, session } = launch();
    const early = addPlayer(game)!;
    expect(early.mode).toBe('foot');
    expect(early.position.y).toBeGreaterThan(0);
    expect(session.shore?.phase).toBe('inspect');
    tap('KeyR');
    wait(8);
    tap();
    wait(2);
    tap();
    const later = addPlayer(game)!;
    expect(later.mode).toBe('canoe');
    expect(later.seat).toBe(1);
    expect(early.mode).toBe('foot');
    expect(session.shore).toBeUndefined();
  });

  it('restores the inspection after an early guest changes their mind before the first stroke', () => {
    const { game, tap, wait, session } = launch();
    const guest = addPlayer(game)!;
    expect(dispatch(game, { type: 'board' }, guest.id).ok).toBe(true);
    wait(0.3);
    expect(session.shore).toBeUndefined();
    expect(dispatch(game, { type: 'disembark' }, guest.id).ok).toBe(true);
    wait(0.3);
    expect(game.canoe.heading).toBe(PUT_IN.canoe.heading);
    expect(session.shore?.phase).toBe('inspect');
    tap();
    wait(4);
    expect(session.shore?.phase).toBe('ready');
    tap('KeyR');
    wait(4.3);
    expect(session.shore?.phase).toBe('sight');
  });

  it('lifting the canoe during a scoop frees both hands, even through a save', () => {
    const { tap, wait, session, canoe, p } = launch();
    tap('KeyR');
    wait(4);
    expect(p.bailing && canoe.bailing).toBe(true);
    tap('KeyH');
    expect(p.mode).toBe('portage');
    expect(p.bailing || canoe.bailing).toBe(false);
    wait(0.3);
    tap('KeyH');
    expect(p.mode).toBe('foot');
    expect(session.saveNow() && session.loadGame(0)).toBe(true);
    expect(session.game!.players[0].bailing).toBe(false);
    expect(session.game!.canoe.bailing).toBe(false);
  });
});
