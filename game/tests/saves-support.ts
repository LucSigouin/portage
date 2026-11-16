/**
 * The saves the tests keep, in two kinds.
 *
 * `ISLAND_SAVES`: `fixtures/save-*.json`, versions 1 to 4, made on the island valley (three of them on the live site).
 * The lake country refuses every one (`save.test.ts` holds that, with the word the player is told). They prove nothing
 * else any more: no test may play from one.
 *
 * `LAKE_SAVES`: `fixtures/lake-*.json`, version 6, made on the lake country by `fixtures/make-lake-saves.mjs` (the
 * bot's own play: two afloat, two ashore). A test that needs a saved game to load and play from takes these.
 * (Moved from version 5 to 6 on 2026-11-15 by taking `seen` out and stamping 6, the whole of that step: the fog of
 * war went. `fixtures/beta-v5-lake-seed7-min012.json` is one of them as version 5 wrote it, kept to be refused.)
 */
import { expect } from 'vitest';
import { SAVE_MIGRATIONS, deserialize } from '../src/save/index.ts';
import type { GameState } from '../src/sim/index.ts';

export const ISLAND_SAVES = import.meta.glob<string>('./fixtures/save-*.json', { eager: true, query: '?raw', import: 'default' });
export const LAKE_SAVES = import.meta.glob<string>('./fixtures/lake-*.json', { eager: true, query: '?raw', import: 'default' });

/** Every island fixture by name: a glob that silently found fewer would hide a save from the refusal check. */
export const ISLAND_SAVE_NAMES = [
  './fixtures/save-live-seed3-min008.json', './fixtures/save-live-seed3-min030.json', './fixtures/save-live-seed7-min100.json',
  './fixtures/save-v1-afloat.json', './fixtures/save-v1-ashore.json', './fixtures/save-v1-endgame.json', './fixtures/save-v3-ashore.json',
];

/** Every lake fixture by name, as `make-lake-saves.mjs` writes them. */
export const LAKE_SAVE_NAMES = [
  './fixtures/lake-seed3-min014.json', './fixtures/lake-seed3-min032.json',
  './fixtures/lake-seed7-min012.json', './fixtures/lake-seed7-min047.json',
];

/** The last version of the island valley. The lake country is the next one, and no step leads to it. */
export const VALLEY_VERSION = 4;

/**
 * An island save taken through every step there is, as far as they go: to version 4, the valley's last. `deserialize`
 * runs the same steps and then refuses it; the steps are kept and tested because Luc rules on live saves again
 * before the lake country goes live, and a step from 4 would stand on them.
 */
export function migratedToValley(text: string): { state: GameState; from: number } {
  let envelope = JSON.parse(text) as { version: number; savedAt: number; state: unknown };
  const from = envelope.version;
  while (envelope.version < VALLEY_VERSION) envelope = SAVE_MIGRATIONS[envelope.version]!(envelope);
  expect(envelope.version).toBe(VALLEY_VERSION);
  // No step from 4: the chain ends here.
  expect(SAVE_MIGRATIONS[VALLEY_VERSION]).toBeUndefined();
  return { state: envelope.state as GameState, from };
}

/** The lake fixtures, loaded: name and state. Fails the test if the set is not the four named, or one does not load as it was saved. */
export function loadLakeSaves(): [name: string, state: GameState][] {
  expect(Object.keys(LAKE_SAVES).sort()).toEqual(LAKE_SAVE_NAMES);
  return LAKE_SAVE_NAMES.map((name) => {
    const loaded = deserialize(LAKE_SAVES[name]!);
    if (!loaded.ok) throw new Error(`${name}: ${loaded.reason}`);
    // Made by this version on this world: nothing was migrated on the way in.
    expect(loaded.migratedFrom, name).toBeNull();
    return [name, loaded.state];
  });
}
