/**
 * Saves across wave B (stations ashore): a version 8 save with the firebox, workbench, smoker, forge, planter and
 * rain catcher on the canoe loads with them off it, as the crew's carried things ready to set down, and nothing else
 * changed. A placed thing goes through a save and back whole.
 */
import { describe, expect, it } from 'vitest';
import { PLACEABLE_IDS } from '../src/data/index.ts';
import { SAVE_VERSION, deserialize, migrateToStationsAshore, serialize } from '../src/save/index.ts';
import type { GameState } from '../src/sim/index.ts';
import { newGame } from './support.ts';

// The project has no Node types: read the file through a dynamic import, as icons.test.ts does.
const fileSystemModule = 'node:fs';
const { readFileSync } = await import(/* @vite-ignore */ fileSystemModule) as { readFileSync: (path: URL, encoding: 'utf8') => string };

const fixture = (name: string): string => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

describe('a version 8 save with the six on the canoe', () => {
  const text = fixture('stations-aboard-v8.json');
  const before = JSON.parse(text) as { version: number; state: GameState };

  it('is a version 8 save that has all six built, and loads as the current version', () => {
    expect(before.version).toBe(8);
    for (const kind of PLACEABLE_IDS) expect(before.state.canoe.attachments as string[]).toContain(kind);
    const loaded = deserialize(text);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.migratedFrom).toBe(8);
    expect(loaded.state.version).toBe(SAVE_VERSION);
  });

  it('takes the six off the canoe and hands them to the crew, one each, ready to set down', () => {
    const loaded = deserialize(text);
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(loaded.state.canoe.attachments).toEqual(['outrigger_port', 'mast_sail', 'rudder', 'cargo_rack', 'outrigger_starboard']);
    for (const kind of PLACEABLE_IDS) expect(loaded.state.keyItems[kind]).toBe(1);
    expect(loaded.state.placed ?? []).toEqual([]);
  });

  it('changes nothing else', () => {
    const loaded = deserialize(text);
    if (!loaded.ok) throw new Error(loaded.reason);
    const after = JSON.parse(JSON.stringify(loaded.state)) as GameState;
    const was = JSON.parse(JSON.stringify(before.state)) as GameState;
    for (const kind of PLACEABLE_IDS) delete after.keyItems[kind];
    after.canoe.attachments = [];
    was.canoe.attachments = [];
    after.version = was.version;
    expect(after).toEqual(was);
  });

  it('lets go of a pin of one of the six, and keeps the rest', () => {
    const state = JSON.parse(JSON.stringify(before.state)) as GameState & { pinnedBuilds: { piece: string; by: number }[] };
    state.pinnedBuilds = [{ piece: 'forge' as never, by: 0 }, { piece: 'radio', by: 0 }];
    const moved = migrateToStationsAshore({ version: 8, savedAt: 1, state }).state as GameState;
    expect(moved.pinnedBuilds).toEqual([{ piece: 'radio', by: 0 }]);
  });

  it('a save the bot made at 47 minutes of seed 7 before wave B (was lake-seed7-min047), the workbench aboard, loads with it carried', () => {
    const loaded = deserialize(fixture('stations-aboard-v8-workbench.json'));
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(loaded.state.canoe.attachments).not.toContain('workbench');
    expect(loaded.state.keyItems.workbench).toBe(1);
  });
});

describe('a placed thing in a save', () => {
  it('goes through a save and back with its place, turn, kind and store', () => {
    const state = newGame();
    state.placed = [{ id: 3, kind: 'rain_catcher', x: 12.5, z: -40.25, turn: 0.75, islandId: 'home_knoll', store: [{ itemId: 'clean_water', count: 2 }], progress: 0.5 }];
    const loaded = deserialize(serialize(state, 1));
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(loaded.state.placed).toEqual(state.placed);
    expect(loaded.migratedFrom).toBeNull();
  });
});
