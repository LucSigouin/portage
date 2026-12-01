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
import { countryHeight, placeGround } from '../src/sim/country.ts';
import { placeInSight } from '../src/sim/charted.ts';
import { START } from '../src/data/world.ts';
import type { IslandDefinition, IslandId } from '../src/data/types.ts';
import type { GameState } from '../src/sim/types.ts';
import { build, floatCanoeAt, newGame, run, standOn } from './support.ts';

describe('the fog of war is gone', () => {
  it('a new game keeps no record of what was seen, and neither does its save', () => {
    const state = createGame(3, { difficulty: 'standard' });
    expect('seen' in state).toBe(false);
    run(state, {}, 10);
    expect('seen' in state).toBe(false);
    const text = serialize(state, 0);
    // 7 since the portage (`sim/portage.ts`), 8 since the side lakes (wave 7); the fog of war stays gone.
    expect(JSON.parse(text).version).toBe(8);
    expect('seen' in JSON.parse(text).state).toBe(false);
    const loaded = deserialize(text);
    expect(loaded.ok).toBe(true);
  });

  it('the rules export nothing of it', () => {
    for (const name of ['FOG', 'SEEN_CELLS', 'SEEN_LENGTH', 'emptySeen', 'fullSeen', 'seenAt', 'revealCircle', 'chartKnownWaters']) {
      expect(name in sim, name).toBe(false);
    }
  });

  it('is save version 8 and co-op version 14, the beta 1000 over the live number', () => {
    // Co-op 12 since the lore's places (`net/messages.ts`); the save's shape did not move with them, its world did.
    // Save 7 and co-op 13 since the portage (the pins were 6 and 12: `sim/portage.ts`, `CanoeState.portagedBy`).
    // Save 8 and co-op 14 since the side lakes (wave 7: five places, six quests, five keepsakes, world lakes-c-3).
    expect(STATE_VERSION).toBe(8);
    expect(SAVE_VERSION).toBe(8);
    expect(channelProtocolVersion(14, 'live')).toBe(14);
    expect(channelProtocolVersion(14, 'beta')).toBe(1014);
    // The tests run as the live copy.
    expect(PROTOCOL_VERSION).toBe(14);
  });
});

describe('a place is visited once', () => {
  it('starts with the first camp visited and no other', () => {
    const state = newGame();
    expect(state.discoveredIslands).toHaveLength(1);
  });

  it('a first landing puts the place on the list and sends one event; standing there longer sends no more', () => {
    const state = newGame();
    drainEvents(state);
    const place = ISLANDS.find((island) => !state.discoveredIslands.includes(island.id))!;
    standOn(state, place.id);
    const sent = run(state, {}, 4).filter((event) => event.type === 'island_discovered' && event.islandId === place.id).length;
    expect(state.discoveredIslands.filter((islandId) => islandId === place.id)).toHaveLength(1);
    expect(sent).toBe(1);
    expect(run(state, {}, 4).some((event) => event.type === 'island_discovered')).toBe(false);
  });
});

/**
 * Luc's ruling on the map table (2026-11-15): "with a map table aboard, a place's name is written on the map when
 * the crew paddles within sight of it; without the table, only when they land there. Never all 15 at once."
 */
describe('the map table writes a name on sight, and without it only a landing does', () => {
  /** A point on the water this far from a place's middle, on the line toward the first camp. */
  const offshore = (islandId: IslandId, metres: number): { x: number; z: number } => {
    const ground = placeGround(islandId);
    const home = placeGround(START.islandId);
    const length = Math.hypot(home.x - ground.x, home.z - ground.z);
    return { x: ground.x + ((home.x - ground.x) / length) * metres, z: ground.z + ((home.z - ground.z) / length) * metres };
  };
  const sight = (islandId: IslandId): number => TUNING.world.discoverRange + placeGround(islandId).reach;
  const others = (state: GameState): IslandDefinition[] => ISLANDS.filter((island) => !state.discoveredIslands.includes(island.id));

  it('without the table, paddling past a place writes nothing, even right beside it', () => {
    const state = newGame();
    drainEvents(state);
    for (const place of others(state)) {
      for (const metres of [sight(place.id) - 5, placeGround(place.id).reach + 30]) {
        const spot = offshore(place.id, metres);
        floatCanoeAt(state, spot.x, spot.z);
        const events = run(state, {}, 1);
        expect(events.some((event) => event.type === 'island_discovered'), `${place.id} at ${Math.round(metres)} m`).toBe(false);
      }
    }
    expect(state.discoveredIslands).toEqual([START.islandId]);
  });

  it('without the table, landing at each place writes its name, and only its own', () => {
    const state = newGame();
    for (const place of others(state)) {
      const before = state.discoveredIslands.length;
      standOn(state, place.id);
      run(state, {}, 1);
      expect(state.discoveredIslands, place.id).toContain(place.id);
      expect(state.discoveredIslands.length, place.id).toBe(before + 1);
    }
    expect(state.discoveredIslands).toHaveLength(ISLANDS.length);
  });

  it('with the table aboard, a name is written from the step the canoe comes within sight, not a step before', () => {
    const state = newGame();
    build(state, 'map_table');
    drainEvents(state);
    // Building it writes nothing: never all at once.
    run(state, {}, 1);
    expect(state.discoveredIslands.length).toBeLessThan(ISLANDS.length);
    const place = others(state).find((island) => {
      const near = offshore(island.id, sight(island.id) - 5);
      return ISLANDS.every((other) => other.id === island.id || state.discoveredIslands.includes(other.id)
        || Math.hypot(placeGround(other.id).x - near.x, placeGround(other.id).z - near.z) > sight(other.id) + 30);
    })!;
    expect(place).toBeDefined();
    const outside = offshore(place.id, sight(place.id) + 25);
    floatCanoeAt(state, outside.x, outside.z);
    run(state, {}, 1);
    expect(state.discoveredIslands).not.toContain(place.id);
    const inside = offshore(place.id, sight(place.id) - 5);
    floatCanoeAt(state, inside.x, inside.z);
    const events = run(state, {}, 1);
    expect(events.filter((event) => event.type === 'island_discovered').map((event) => (event as { islandId: string }).islandId)).toEqual([place.id]);
    expect(state.discoveredIslands).toContain(place.id);
  });

  it('with the table, no single spot on the water writes every name: the most from one spot is a handful', () => {
    // Every 100 m over the country's box, on water only: how many places are in sight from there.
    let most = 0;
    for (let x = -1100; x <= 1100; x += 100) {
      for (let z = -1500; z <= 1500; z += 100) {
        if (countryHeight(x, z) > 0) continue;
        most = Math.max(most, ISLANDS.filter((island) => placeInSight(island.id, x, z)).length);
      }
    }
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThan(ISLANDS.length);
  });

  it('a crewmate who is away writes nothing, table or not', () => {
    const state = newGame();
    build(state, 'map_table');
    const place = others(state)[0]!;
    standOn(state, place.id);
    state.players[0]!.connected = false;
    run(state, {}, 1);
    expect(state.discoveredIslands).not.toContain(place.id);
  });
});
