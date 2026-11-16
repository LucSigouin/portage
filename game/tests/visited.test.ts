/**
 * No fog of war (save version 6, co-op version 11). The paper map shows the whole country from the first minute,
 * so the state keeps no record of what was seen. What the crew earns is a place's name, by a first visit: the place
 * goes on `discoveredIslands` and the event `island_discovered` is sent once (the arrival card reads it).
 *
 * This file stands where `fog.test.ts` stood (20 tests of the cell record, deleted with `sim/fog.ts`).
 */
import { describe, expect, it } from 'vitest';
import { ISLANDS, TUNING } from '../src/data/index.ts';
import { channelProtocolVersion } from '../src/channel.ts';
import { PROTOCOL_VERSION } from '../src/net/messages.ts';
import { SAVE_VERSION, deserialize, serialize } from '../src/save/index.ts';
import { STATE_VERSION, createGame, drainEvents } from '../src/sim/index.ts';
import * as sim from '../src/sim/index.ts';
import { placeGround } from '../src/sim/country.ts';
import { newGame, run } from './support.ts';

describe('the fog of war is gone', () => {
  it('a new game keeps no record of what was seen, and neither does its save', () => {
    const state = createGame(3, { difficulty: 'standard' });
    expect('seen' in state).toBe(false);
    run(state, {}, 10);
    expect('seen' in state).toBe(false);
    const text = serialize(state, 0);
    expect(JSON.parse(text).version).toBe(6);
    expect('seen' in JSON.parse(text).state).toBe(false);
    const loaded = deserialize(text);
    expect(loaded.ok).toBe(true);
  });

  it('the rules export nothing of it', () => {
    for (const name of ['FOG', 'SEEN_CELLS', 'SEEN_LENGTH', 'emptySeen', 'fullSeen', 'seenAt', 'revealCircle', 'chartKnownWaters']) {
      expect(name in sim, name).toBe(false);
    }
  });

  it('is save version 6 and co-op version 11, the beta 1000 over the live number', () => {
    expect(STATE_VERSION).toBe(6);
    expect(SAVE_VERSION).toBe(6);
    expect(channelProtocolVersion(11, 'live')).toBe(11);
    expect(channelProtocolVersion(11, 'beta')).toBe(1011);
    // The tests run as the live copy.
    expect(PROTOCOL_VERSION).toBe(11);
  });
});

describe('a place is visited once', () => {
  it('starts with the first camp visited and no other', () => {
    const state = newGame();
    expect(state.discoveredIslands).toHaveLength(1);
  });

  it('a first visit puts the place on the list and sends one event; standing there longer sends no more', () => {
    const state = newGame();
    drainEvents(state);
    const place = ISLANDS.find((island) => !state.discoveredIslands.includes(island.id))!;
    const ground = placeGround(place.id);
    const player = state.players[0]!;
    // Out of reach of it: nothing.
    player.position.x = ground.x + TUNING.world.discoverRange + ground.reach + 400;
    player.position.z = ground.z;
    state.canoe.position.x = player.position.x;
    state.canoe.position.z = player.position.z;
    run(state, {}, 2);
    expect(state.discoveredIslands).not.toContain(place.id);
    // At it.
    player.position.x = ground.x;
    player.position.z = ground.z;
    state.canoe.position.x = ground.x;
    state.canoe.position.z = ground.z;
    const sent = run(state, {}, 4).filter((event) => event.type === 'island_discovered' && event.islandId === place.id).length;
    expect(state.discoveredIslands.filter((islandId) => islandId === place.id)).toHaveLength(1);
    expect(sent).toBe(1);
  });
});
