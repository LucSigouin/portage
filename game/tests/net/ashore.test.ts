/**
 * Camp things over the wire (wave B, co-op version 15), the lobby and relay road: a guest sets one down, uses it and
 * takes it up as the host does, and every screen holds the same things on the ground.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROTOCOL_VERSION, readCommand } from '../../src/net/messages.ts';
import { dispatch, drainEvents, hashState, placedThings } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import { newGame, standOn } from '../support.ts';
import { HOME, openGround } from '../ashore-support.ts';
import { createRelayRig } from './relay-rig.ts';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** The host on Home Knoll, the canoe beached at its landing, the tools on the belt. */
function hostAshore(): GameState {
  const game = newGame(7);
  game.canoe.hullTier = 2;
  standOn(game, HOME);
  game.tools.push('hammer', 'saw');
  game.weather.secondsRemaining = 99999;
  drainEvents(game);
  return game;
}

describe('camp things on the wire', () => {
  it('is co-op version 15, and the three commands are read with their fields and refused with any other', () => {
    expect(PROTOCOL_VERSION % 1000).toBe(15);
    expect(readCommand({ type: 'place_thing', itemId: 'forge', x: 1.5, z: -2, turn: 0.5 })).toEqual({ type: 'place_thing', itemId: 'forge', x: 1.5, z: -2, turn: 0.5 });
    expect(readCommand({ type: 'place_thing', itemId: 'radio', x: 1, z: 1, turn: 0 })).toBeNull();
    expect(readCommand({ type: 'place_thing', itemId: 'forge', x: Number.NaN, z: 1, turn: 0 })).toBeNull();
    expect(readCommand({ type: 'place_thing', itemId: 'forge', x: 1, z: 1 })).toBeNull();
    expect(readCommand({ type: 'place_thing', itemId: 'forge', x: 1, z: 1, turn: 0, by: 2 })).toBeNull();
    expect(readCommand({ type: 'pick_up_thing', placedId: 3 })).toEqual({ type: 'pick_up_thing', placedId: 3 });
    expect(readCommand({ type: 'pick_up_thing', placedId: 0 })).toBeNull();
    expect(readCommand({ type: 'empty_thing', placedId: 2 })).toEqual({ type: 'empty_thing', placedId: 2 });
    expect(readCommand({ type: 'empty_thing', placedId: '2' })).toBeNull();
  });

  it('a guest sets one down, works at it, and takes it up; the host and the guest agree at every turn', async () => {
    const rig = createRelayRig({ game: hostAshore(), conditions: { delay: 0.12, loss: 0.1 } });
    const sam = rig.join('Sam');
    await rig.run(2);
    expect(sam.link.status).toBe('playing');
    const samId = sam.link.playerId;
    // Sam ashore on open ground, a workbench in the crew's hands, a log in Sam's pack.
    const spot = openGround(rig.game, 'workbench', 0, samId);
    rig.game.keyItems.workbench = 1;
    rig.game.players[samId]!.backpack.push({ itemId: 'log', count: 1 });
    expect(await rig.settle(10)).toBe(true);

    sam.link.sendCommand({ type: 'place_thing', itemId: 'workbench', x: spot.x, z: spot.z, turn: 0.4 });
    await rig.run(1);
    expect(await rig.settle(10)).toBe(true);
    expect(sam.results.at(-1)?.result).toMatchObject({ ok: true });
    expect(placedThings(rig.game)).toMatchObject([{ kind: 'workbench', x: spot.x, z: spot.z, turn: 0.4, islandId: HOME }]);
    expect(placedThings(sam.link.truth!)).toEqual(placedThings(rig.game));
    expect(hashState(sam.link.truth!)).toBe(rig.hostHash());

    // Sam saws the log at it.
    sam.link.sendCommand({ type: 'craft', recipeId: 'plank' });
    await rig.run(1);
    expect(sam.results.at(-1)?.result).toMatchObject({ ok: true });
    expect(rig.game.players[samId]!.backpack.find((stack) => stack.itemId === 'plank')?.count).toBe(2);

    // And takes it up.
    sam.link.sendCommand({ type: 'pick_up_thing', placedId: placedThings(rig.game)[0]!.id });
    await rig.run(1);
    expect(await rig.settle(10)).toBe(true);
    expect(sam.results.at(-1)?.result).toMatchObject({ ok: true });
    expect(placedThings(rig.game)).toEqual([]);
    expect(rig.game.keyItems.workbench).toBe(1);
    expect(hashState(sam.link.truth!)).toBe(rig.hostHash());
  });

  it('what the host sets down, the guest sees and can use: a guest empties the host\'s planter', async () => {
    const rig = createRelayRig({ game: hostAshore() });
    const sam = rig.join('Sam');
    await rig.run(2);
    const samId = sam.link.playerId;
    rig.game.keyItems.planter = 1;
    const spot = openGround(rig.game, 'planter', 0, 0);
    // Sam a step beside the host, on open ground.
    Object.assign(rig.game.players[samId]!, { mode: 'foot', seat: null, islandId: HOME, position: { ...rig.game.players[0]!.position, x: rig.game.players[0]!.position.x + 0.8 } });
    expect(await rig.settle(10)).toBe(true);
    expect(dispatch(rig.game, { type: 'place_thing', itemId: 'planter', x: spot.x, z: spot.z, turn: 0 }, 0).ok).toBe(true);
    placedThings(rig.game)[0]!.store = [{ itemId: 'berries', count: 3 }];
    await rig.run(1);
    expect(await rig.settle(10)).toBe(true);
    expect(placedThings(sam.link.truth!)).toEqual(placedThings(rig.game));

    const before = rig.game.players[samId]!.backpack.filter((stack) => stack.itemId === 'berries').reduce((sum, stack) => sum + stack.count, 0);
    sam.link.sendCommand({ type: 'empty_thing', placedId: placedThings(rig.game)[0]!.id });
    await rig.run(1);
    expect(await rig.settle(10)).toBe(true);
    expect(sam.results.at(-1)?.result).toMatchObject({ ok: true });
    const after = rig.game.players[samId]!.backpack.filter((stack) => stack.itemId === 'berries').reduce((sum, stack) => sum + stack.count, 0);
    expect(after - before).toBe(3);
    expect(hashState(sam.link.truth!)).toBe(rig.hostHash());
  });
});
