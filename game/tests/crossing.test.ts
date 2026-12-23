/** The authored crossing to Bell Dock (`sim/crossing.ts`), and fishing on the way (feedback 63 and 64). */
import { describe, expect, it } from 'vitest';
import { CROSSING, SHORE_SIGHTS, TOMS_PADDLE } from '../src/data/crossing.ts';
import { deserialize, serialize } from '../src/save/index.ts';
import {
  NEUTRAL_INPUT, bearingBetween, crossingBeat, dispatch, drainEvents, islandLanding, loonsNow, openness, selectInteractable,
  squallLevel, step, terrainHeight,
} from '../src/sim/index.ts';
import type { GameState, StepInput } from '../src/sim/index.ts';
import { createDeriveMemory, deriveLayerInputs } from '../src/audio/layers.ts';
import { shoreGap } from '../src/sim/country.ts';
import { castToBite, reelCatch } from './fishing-support.ts';
import { newGame } from './support.ts';

/** A canoe fit for Whitecap Lake, afloat at a point. */
function fit(x: number, z: number, heading: number, attachments = ['outrigger_port', 'fishing_rig']): GameState {
  const state = newGame(3);
  Object.assign(state.canoe, { hullTier: 2, attachments: [...attachments], beached: false, waterLevel: 0, heading, speed: 3 });
  Object.assign(state.canoe.position, { x, z });
  Object.assign(state.players[0], { mode: 'canoe', seat: 0, energy: 90, hunger: 90, thirst: 90 });
  Object.assign(state.players[0].position, { x, z });
  Object.assign(state.weather, { kind: 'clear', nextKind: 'clear', secondsRemaining: 5000, windSpeed: 3, windTarget: 3 });
  return state;
}

function run(state: GameState, seconds: number, input: Partial<StepInput> = {}): void {
  for (let at = 0; at < seconds * 60; at += 1) step(state, { ...NEUTRAL_INPUT, ...input }, 1 / 60);
}

/** Paddle a list of points, and say how long it took and how wet it got. */
function paddle(state: GameState, points: readonly (readonly [number, number])[], limit = 400): { seconds: number; wettest: number; end: number } {
  const from = state.time;
  let wettest = 0;
  for (const [x, z] of points) {
    while (Math.hypot(x - state.canoe.position.x, z - state.canoe.position.z) > 8) {
      state.canoe.heading = bearingBetween(state.canoe.position.x, state.canoe.position.z, x, z);
      step(state, { ...NEUTRAL_INPUT, paddle: 1 }, 1 / 60);
      wettest = Math.max(wettest, state.canoe.waterLevel);
      if (state.time - from > limit) throw new Error(`stuck near ${state.canoe.position.x}, ${state.canoe.position.z}`);
    }
  }
  return { seconds: state.time - from, wettest, end: state.canoe.waterLevel };
}

const LEE = [[15, 458], [-60, 442], [-140, 430], [-205, 420], [-300, 424]] as const;
const OPEN = [[0, 424], [-100, 400], [-210, 385], [-300, 410]] as const;

describe('the loons and the wind', () => {
  it('quiets the loons once, at the mouth of the channel, for a canoe heading out', () => {
    const state = fit(60, 540, CROSSING.outBearing);
    expect(loonsNow(state)).toBe('near');
    run(state, 0.1, { paddle: 1 });
    expect(crossingBeat(state)).toBe('quiet');
    expect(loonsNow(state)).toBe('quiet');
    const first = state.loonsQuietAt;
    run(state, 160);
    expect(crossingBeat(state)).toBeNull();
    expect(loonsNow(state)).toBe('usual');
    Object.assign(state.canoe, { beached: false, speed: 3, heading: CROSSING.outBearing });
    Object.assign(state.canoe.position, { x: 45, z: 500 });
    run(state, 1, { paddle: 1 });
    expect(state.loonsQuietAt).toBe(first);
  });

  it('leaves alone a canoe coming in, one with no float, one standing still, and one with a storm coming', () => {
    const coming = fit(45, 500, CROSSING.outBearing + Math.PI);
    const bare = fit(45, 500, CROSSING.outBearing, ['fishing_rig']);
    const still = fit(45, 500, CROSSING.outBearing);
    still.canoe.speed = 0;
    const storm = fit(45, 500, CROSSING.outBearing);
    Object.assign(storm.weather, { nextKind: 'storm', secondsRemaining: 60 });
    for (const state of [coming, bare, still, storm]) {
      run(state, 0.5);
      expect(state.loonsQuietAt).toBeUndefined();
    }
  });

  it('is calm close to the shore and rough on open water, and raises the weather’s own wind', () => {
    expect(openness(-140, 432)).toBe(0);
    expect(openness(-130, 400)).toBe(1);
    const state = fit(-130, 400, -1.6);
    state.loonsQuietAt = state.time;
    expect(squallLevel(state)).toBe(0);
    run(state, CROSSING.quietSeconds + CROSSING.riseSeconds + 1);
    expect(state.weather.windTarget).toBe(CROSSING.windSpeed);
    Object.assign(state.canoe.position, { x: -130, z: 400 });
    expect(squallLevel(state)).toBe(1);
    Object.assign(state.canoe.position, { x: -140, z: 432 });
    expect(squallLevel(state)).toBe(0);
    run(state, CROSSING.blowSeconds + CROSSING.dropSeconds);
    expect(state.weather.windTarget).toBeLessThan(CROSSING.windSpeed);
  });

  it('gives a real choice: open water is quicker and wetter, the shore slower and dry, and neither can sink a crew', () => {
    const start = (): GameState => {
      const state = fit(20, 470, -1);
      // A moment before the wind, so that it turns and rises the way it does in a game.
      state.loonsQuietAt = state.time - CROSSING.quietSeconds + 0.05;
      return state;
    };
    const shore = paddle(start(), LEE);
    const open = paddle(start(), OPEN);
    expect(open.seconds).toBeLessThan(shore.seconds - 8);
    expect(open.wettest).toBeGreaterThan(20);
    expect(shore.wettest).toBeLessThan(12);
  });

  it('never fills a canoe that sits in the worst of it without a hand to bail', () => {
    const state = fit(-240, 390, -1.6);
    state.loonsQuietAt = state.time - CROSSING.quietSeconds;
    let wettest = 0;
    for (let second = 0; second < 130; second += 1) {
      Object.assign(state.canoe.position, { x: -240, z: 390 });
      run(state, 1);
      if (second === 20) state.canoe.waterLevel = CROSSING.swampCap - 2;
      wettest = Math.max(wettest, state.canoe.waterLevel);
    }
    expect(wettest).toBeGreaterThan(CROSSING.swampCap - 1);
    expect(wettest).toBeLessThan(CROSSING.swampCap + 5);
    expect(state.statistics.fails).toBe(0);
  });

  it('brings no thunder: a storm is a storm, and this is only wind', () => {
    const state = fit(-130, 400, -1.6);
    state.loonsQuietAt = state.time - CROSSING.quietSeconds + 0.05;
    run(state, CROSSING.riseSeconds + 4);
    const heard = () => deriveLayerInputs(state, createDeriveMemory(), 1 / 60);
    expect(state.weather.stormLevel).toBeGreaterThan(0.1);
    expect(heard()).toMatchObject({ stormLevel: 0, loons: 'quiet' });
    expect(heard().roughness).toBeGreaterThan(1.5);
    state.weather.kind = 'storm';
    expect(heard().stormLevel).toBe(state.weather.stormLevel);
  });

  it('comes back from a save, and a broken mark is dropped', () => {
    const state = fit(-130, 400, -1.6);
    state.loonsQuietAt = state.time;
    Object.assign(state.canoe, { lineOut: true, fishProgress: .9 });
    dispatch(state, { type: 'fish', action: 'start' });
    const back = deserialize(serialize(state, 1));
    expect(back.ok && back.state.loonsQuietAt).toBe(state.loonsQuietAt);
    if (back.ok) {
      expect(back.state.canoe).not.toHaveProperty('lineOut');
      expect(back.state.canoe).not.toHaveProperty('fishProgress');
      expect(back.state.players[0].fishing).toBeUndefined();
    }
    Object.assign(state, { loonsQuietAt: 'soon' });
    Object.assign(state.canoe, { lineOut: 'yes' });
    const mended = deserialize(serialize(state, 1));
    expect(mended.ok && mended.state.loonsQuietAt).toBeUndefined();
  });
});

describe('Tom’s old paddle', () => {
  it('is taken from the canoe under the pine, once, and makes power strokes cheaper', () => {
    const state = fit(TOMS_PADDLE.x, TOMS_PADDLE.z - 6, -1.6);
    state.canoe.speed = 0;
    expect(selectInteractable(state, 0)).toMatchObject({ kind: 'paddle', command: { type: 'take_paddle' } });
    drainEvents(state);
    expect(dispatch(state, { type: 'take_paddle' }).ok).toBe(true);
    expect(drainEvents(state).map((event) => event.type)).toContain('paddle_found');
    expect(selectInteractable(state, 0)?.kind).not.toBe('paddle');
    expect(dispatch(state, { type: 'take_paddle' }).ok).toBe(false);
    const cost = (found: boolean): number => {
      const other = fit(-130, 400, -1.6);
      if (found) other.flags.toms_paddle = true;
      other.players[0].energy = 70;
      run(other, 5, { paddle: 1, powerStroke: true });
      return 70 - other.players[0].energy;
    };
    expect(cost(true)).toBeCloseTo(cost(false) * 0.75, 3);
  });

  it('is out of reach from further off, and from the shore', () => {
    const far = fit(TOMS_PADDLE.x, TOMS_PADDLE.z - 14, -1.6);
    expect(dispatch(far, { type: 'take_paddle' })).toMatchObject({ ok: false, reason: 'nothing_in_reach' });
    const ashore = fit(TOMS_PADDLE.x, TOMS_PADDLE.z - 6, -1.6);
    ashore.players[0].mode = 'foot';
    expect(dispatch(ashore, { type: 'take_paddle' }).ok).toBe(false);
  });

  it('hangs over water a hull can float on', () => {
    expect(terrainHeight(TOMS_PADDLE.x, TOMS_PADDLE.z - 6)).toBeLessThan(-0.8);
  });
});

describe('the headland’s shore', () => {
  it('has something new at the waterline every few strokes from the channel to Bell Dock', () => {
    const along = SHORE_SIGHTS.map((sight) => sight.x);
    expect(along).toEqual([...along].sort((left, right) => right - left));
    for (let at = 1; at < along.length; at += 1) expect(along[at - 1] - along[at]).toBeLessThan(45);
    expect(along.at(-1)! - islandLanding('steeple_rock').shore.x).toBeLessThan(70);
    for (const sight of SHORE_SIGHTS) expect(Math.abs(shoreGap(sight.x, sight.z)), sight.kind).toBeLessThan(14);
    for (let at = 1; at < SHORE_SIGHTS.length; at += 1) expect(SHORE_SIGHTS[at].kind).not.toBe(SHORE_SIGHTS[at - 1].kind);
  });
});

describe('the fishing rig', () => {
  function start() {
    const state = fit(-130, 400, -1.6);
    dispatch(state, { type: 'fish', action: 'start' });
    return state;
  }

  it('never catches fish by drifting or paddling', () => {
    const state = fit(-130, 400, -1.6);
    for (let i = 0; i < 210; i++) {
      Object.assign(state.canoe.position, { x: -130, z: 400 });
      run(state, 1, { paddle: 1 });
    }
    expect(state.canoe.cargo).toEqual([]);
    expect(drainEvents(state).some(e => e.type === 'fish_caught')).toBe(false);
  });

  it('lands exactly one fish after hooking and playing it', () => {
    const state = start();
    reelCatch(state);
    expect(state.players[0].fishing?.phase).toBe('caught');
    run(state, 2);
    expect(state.canoe.cargo).toEqual([{ itemId: 'raw_fish', count: 1 }]);
    expect(drainEvents(state).filter(e => e.type === 'fish_caught')).toHaveLength(1);
  });

  it('misses an unattended bite, snaps under constant strain and allows a retry', () => {
    const state = start();
    castToBite(state);
    run(state, 2);
    expect(state.players[0].fishing?.phase).toBe('missed');
    dispatch(state, { type: 'fish', action: 'press' });
    castToBite(state);
    dispatch(state, { type: 'fish', action: 'press' });
    run(state, 4);
    expect(state.players[0].fishing?.phase).toBe('snapped');
    expect(state.canoe.cargo).toEqual([]);
    dispatch(state, { type: 'fish', action: 'press' });
    reelCatch(state);
    expect(state.players[0].fishing?.phase).toBe('caught');
  });

  it('halves the wait for a bite with Dad’s spoon', () => {
    const a = start(), b = start();
    b.quests.dads_spot_1.status = 'completed';
    castToBite(a);
    castToBite(b);
    expect(b.players[0].fishing!.wait * 2).toBeCloseTo(a.players[0].fishing!.wait);
  });

  it('needs the rig, someone aboard and water under the hull, and comes in on a beach', () => {
    const bare = fit(-130, 400, -1.6, ['outrigger_port']);
    expect(dispatch(bare, { type: 'fish', action: 'start' })).toMatchObject({ reason: 'missing_requirements', missing: { attachments: ['fishing_rig'] } });
    const beached = fit(-130, 400, -1.6);
    beached.canoe.beached = true;
    expect(dispatch(beached, { type: 'fish', action: 'start' }).ok).toBe(false);
    const walker = fit(-130, 400, -1.6);
    walker.players[0].mode = 'foot';
    expect(dispatch(walker, { type: 'fish', action: 'start' })).toMatchObject({ reason: 'not_aboard' });
    const state = fit(-130, 400, -1.6);
    dispatch(state, { type: 'fish', action: 'start' });
    Object.assign(state.canoe.position, { x: -64, z: 450.5 });
    Object.assign(state.canoe, { beached: true, speed: 0 });
    step(state, { ...NEUTRAL_INPUT }, 1 / 60);
    expect(state.canoe.beached).toBe(true);
    expect(state.players[0].fishing).toBeUndefined();
    dispatch(state, { type: 'fish', action: 'leave' });
    expect(state.players[0].fishing).toBeUndefined();
  });
});
