import { describe, expect, it } from 'vitest';
import {
  LOAD_FAILURE_WORDS, SAVE_KEY_PREFIX, SAVE_MIGRATIONS, SAVE_SLOT_COUNT, SAVE_VERSION, createAutosaver, createSaveStore, deserialize,
  serialize,
} from '../src/save/index.ts';
import type { SaveMigration, SaveStore } from '../src/save/index.ts';
import { FIXED_STEP, NEUTRAL_INPUT, bearingDifference, dispatch, hashState, landingBerth, step } from '../src/sim/index.ts';
import type { GameState } from '../src/sim/index.ts';
import { MAIN_QUESTS, TUNING } from '../src/data/index.ts';
import { WORLD_ID } from '../src/data/country.ts';
import { createBotDriver } from '../src/bot/bot.ts';
import {
  ISLAND_SAVES, ISLAND_SAVE_NAMES, LAKE_SAVES, LAKE_SAVE_NAMES, VALLEY_VERSION, loadLakeSaves, migratedToValley,
} from './saves-support.ts';
import { FakeStorage, give, newGame, run, standOn, teleportToBed } from './support.ts';
import beforeWorkshops from './fixtures/preworkshop-v9-seed7-min047.json?raw';
import beforeCamp from './fixtures/precamp-lake-v8-seed7-min012.json?raw';

/**
 * The canoe brought in to Home Knoll's landing, still afloat with everyone aboard in their seats, ready to step
 * ashore. On the island valley 32 s of paddling straight ahead from the start did this; the lake country's launch is
 * 230 m west of Home Knoll, so the staging sets the canoe at the landing's own berth.
 */
function arriveAtHomeKnoll(state: GameState): void {
  const berth = landingBerth('home_knoll', state.canoe.hullTier);
  state.canoe.position = { x: berth.x, y: 0, z: berth.z };
  state.canoe.heading = berth.heading;
  state.canoe.speed = 0;
  for (const player of state.players) if (player.mode === 'canoe') player.position = { ...state.canoe.position };
}

/** A game with some history in it. */
function playedGame() {
  const state = newGame(11);
  run(state, { bail: true }, 20);
  run(state, { paddle: 1 }, 32);
  arriveAtHomeKnoll(state);
  if (!dispatch(state, { type: 'disembark' }).ok) throw new Error('staging: did not reach Home Knoll');
  give(state, 'driftwood', 5);
  run(state, { moveY: 1, moveX: 0.3 }, 3);
  state.events = [];
  return state;
}

/** The main line's quests, first to last. */
const MAIN_QUEST_ORDER = MAIN_QUESTS.map((quest) => quest.id);

/**
 * A version 4 state put back in the shape of version 3: no chart, the first player's card as the crew's one
 * tracked quest. What the migration from 3 must leave exactly as it was saved.
 */
function asSavedBefore4(state: GameState): Record<string, unknown> {
  const rest = state;
  return {
    ...rest,
    trackedQuestId: state.players[0]!.trackedQuestIds[0] ?? null,
    players: state.players.map(({ trackedQuestIds: _tracked, ...player }) => player),
  };
}

describe('serialize and deserialize', () => {
  it('round-trips a game exactly', () => {
    const state = playedGame();
    const text = serialize(state, 123456);
    const loaded = deserialize(text);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.savedAt).toBe(123456);
    expect(loaded.migratedFrom).toBeNull();
    expect(loaded.state).toEqual(state);
    expect(hashState(loaded.state)).toBe(hashState(state));
    expect(JSON.parse(text).version).toBe(SAVE_VERSION);
  });

  it('does not save queued events', () => {
    const state = playedGame();
    state.events.push({ type: 'boarded' });
    const loaded = deserialize(serialize(state, 0));
    expect(loaded.ok && loaded.state.events).toEqual([]);
    expect(state.events).toHaveLength(1); // the live game keeps its queue
  });

  it('reports why a save cannot be loaded, and never throws', () => {
    expect(deserialize(null)).toEqual({ ok: false, reason: 'empty' });
    expect(deserialize('')).toEqual({ ok: false, reason: 'empty' });
    expect(deserialize('{not json')).toEqual({ ok: false, reason: 'corrupt' });
    expect(deserialize('42')).toEqual({ ok: false, reason: 'corrupt' });
    expect(deserialize(JSON.stringify({ version: SAVE_VERSION, savedAt: 1, state: { seed: 1 } }))).toEqual({ ok: false, reason: 'corrupt' });
    expect(deserialize(JSON.stringify({ version: SAVE_VERSION + 1, savedAt: 1, state: {} }))).toEqual({ ok: false, reason: 'from_newer_version' });
    expect(deserialize(JSON.stringify({ version: 0, savedAt: 1, state: {} }))).toEqual({ ok: false, reason: 'no_migration' });
  });

  it('migrates an old save forward through the hook', () => {
    const state = playedGame();
    const old = JSON.parse(serialize(state, 5));
    old.version = SAVE_VERSION - 1;
    old.state.clock = old.state.time; // pretend the field was once called something else
    delete old.state.time;
    const migrations: Record<number, SaveMigration> = {
      [SAVE_VERSION - 1]: (envelope) => {
        const previous = envelope.state as Record<string, unknown>;
        const { clock, ...rest } = previous;
        return { ...envelope, version: SAVE_VERSION, state: { ...rest, time: clock } };
      },
    };
    const loaded = deserialize(JSON.stringify(old), migrations);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.migratedFrom).toBe(SAVE_VERSION - 1);
    expect(loaded.state.time).toBe(state.time);
    expect(loaded.state.version).toBe(SAVE_VERSION);
    // A migration that does not move the version forward is refused rather than looping.
    const stuck = deserialize(JSON.stringify(old), { [SAVE_VERSION - 1]: (envelope) => envelope });
    expect(stuck).toEqual({ ok: false, reason: 'no_migration' });
  });
});

describe('old saves', () => {
  // Real version 1 saves, written by the solo build (commit 329521e) before the crew existed:
  // afloat ten seconds into a new game, ashore fifteen minutes in, and with the Beacon lit.
  const fixtures = import.meta.glob<string>('./fixtures/save-v1-*.json', { eager: true, query: '?raw', import: 'default' });
  const fixture = (name: string): string => fixtures[`./fixtures/save-v1-${name}.json`];

  it('has the three real version 1 saves to test with', () => {
    expect(Object.keys(fixtures).sort()).toEqual([
      './fixtures/save-v1-afloat.json', './fixtures/save-v1-ashore.json', './fixtures/save-v1-endgame.json',
    ]);
    for (const text of Object.values(fixtures)) {
      const old = JSON.parse(text);
      expect(old.version).toBe(1);
      expect(old.state.player).toBeTypeOf('object');
      expect(old.state.players).toBeUndefined();
    }
  });

  it('the steps to version 4 still make a solo save a crew of one: the player becomes player 0 and keeps everything', () => {
    for (const name of ['afloat', 'ashore', 'endgame']) {
      const old = JSON.parse(fixture(name)).state;
      // The lake country refuses it (below, "saves of the island valley"). What is held here is the steps themselves.
      const migrated = migratedToValley(fixture(name));
      expect(migrated.from).toBe(1);
      // Through version 4 as well: its one tracked quest is on the player's card, and its islands are charted.
      expect(migrated.state.players[0].trackedQuestIds).toEqual(old.trackedQuestId ? [old.trackedQuestId] : []);
      expect('trackedQuestId' in migrated.state).toBe(false);
      // No chart is worked out for it any more: the fog of war went with save version 6.
      expect('seen' in migrated.state).toBe(false);
      const state = migrated.state;
      expect(state.players).toHaveLength(1);
      const player = state.players[0];
      const { keyItems, tools, harvest, interactWasHeld, ...solo } = old.player;
      // Every field the old player had is still on player 0, untouched...
      expect(player).toMatchObject(solo);
      // ...except the hold-to-scavenge state, which went with the hold.
      expect(harvest).toBeNull();
      expect(interactWasHeld).toBe(false);
      expect(Object.keys(player)).not.toContain('harvest');
      expect(Object.keys(player)).not.toContain('interactWasHeld');
      // It has exactly the shape of a player in a new game.
      expect(Object.keys(player).sort()).toEqual(Object.keys(newGame().players[0]).sort());
      expect(player).toMatchObject({ id: 0, paddling: false, bailing: false, asleep: false, dialogue: old.dialogue });
      expect(player.seat).toBe(old.player.mode === 'canoe' ? 0 : null);
      // The key items and the tools moved to the crew. Nothing of the old shape is left behind.
      expect(state.keyItems).toEqual(keyItems);
      expect(state.tools).toEqual(tools);
      expect(tools).toContain('bailing_can');
      expect(Object.keys(player)).not.toContain('tools');
      expect('player' in state).toBe(false);
      expect('dialogue' in state).toBe(false);
      // Everything shared is exactly as it was saved.
      for (const key of ['seed', 'randomState', 'tick', 'time', 'playedSeconds', 'canoe', 'weather', 'nodes', 'quests',
        'flags', 'discoveredIslands', 'bottlesFound', 'respawnCampIslandId', 'pendingRewards', 'statistics'] as const) {
        expect(state[key], `${name} ${key}`).toEqual(old[key]);
      }
    }
    expect(JSON.parse(fixture('endgame')).state.player.keyItems).toEqual({ beacon_bearing: 1 });
    expect(JSON.parse(fixture('ashore')).state.player.backpack.length).toBeGreaterThan(0);
  });
});

describe('saves from before the wind swung', () => {
  // A real version 3 save written by commit 8db9b32, before the wind's bearing eased: twelve minutes
  // in, ashore on Home Knoll, in rain, 102 seconds before the next weather. Its weather has no `windTurn`.
  const fixtures = import.meta.glob<string>('./fixtures/save-v3-*.json', { eager: true, query: '?raw', import: 'default' });
  const text = fixtures['./fixtures/save-v3-ashore.json'];

  it('has the real save to test with, and it has no wind turn in it', () => {
    expect(Object.keys(fixtures)).toEqual(['./fixtures/save-v3-ashore.json']);
    const old = JSON.parse(text);
    expect(old.version).toBe(3);
    expect(old.state.weather.windDirection).toBeCloseTo(-2.4535, 4);
    expect('windTurn' in old.state.weather).toBe(false);
  });

  it('the step to version 4 leaves it as it was saved: only the chart and the quest card are new', () => {
    const migrated = migratedToValley(text);
    expect(migrated.from).toBe(3);
    expect(asSavedBefore4(migrated.state)).toEqual(JSON.parse(text).state);
  });

  it('a save with no wind turn plays on: the wind holds its bearing, then swings at the next weather instead of jumping', () => {
    // The real save is refused now. What is still worth holding is the rules' own tolerance of a weather with no
    // `windTurn`: a lake save put in that shape (ashore on Home Knoll, 102 seconds before the next weather, as the
    // real one was), loaded and played.
    const shaped = JSON.parse(LAKE_SAVES['./fixtures/lake-seed7-min012.json']!);
    delete shaped.state.weather.windTurn;
    shaped.state.weather.secondsRemaining = 102;
    const loaded = deserialize(JSON.stringify(shaped));
    if (!loaded.ok) throw new Error(`the save with no wind turn did not load: ${loaded.reason}`);
    const state = loaded.state;
    expect('windTurn' in state.weather).toBe(false);
    const bearing = state.weather.windDirection;
    run(state, {}, 100);
    expect(state.weather.windDirection).toBe(bearing);
    expect(state.weather.windTurn ?? 0).toBe(0);
    let widest = 0;
    let changed = false;
    for (let index = 0; index < 20 / FIXED_STEP; index += 1) {
      const before = state.weather.windDirection;
      step(state, NEUTRAL_INPUT, FIXED_STEP);
      changed ||= state.events.some((event) => event.type === 'weather_changed');
      state.events = [];
      expect(Number.isFinite(state.weather.windDirection)).toBe(true);
      widest = Math.max(widest, Math.abs(bearingDifference(state.weather.windDirection, before)));
    }
    expect(changed).toBe(true);
    expect(state.weather.windDirection).not.toBe(bearing);
    expect(widest).toBeLessThanOrEqual(TUNING.weather.windTurnPerSecond * FIXED_STEP + 1e-9);
    expect(state.weather.windTurn).toBe(0);
    // Saved now, it carries the new number and loads again the same.
    const again = deserialize(serialize(state, 9));
    expect(again.ok && again.state).toEqual(state);
  });
});

describe('saves made on the live site', () => {
  // Real saves, written as the build that is live on sigouin.net writes them (commit 0d3a8fd), by that build's
  // own bot: seed 3 at 8 minutes (afloat, the leaky hull, quest 3) and at 30 minutes (afloat, patched, quest 6),
  // and seed 7 at 100 minutes (ashore, the long hull, quest 12). Luc's own games on the site are saves like these.
  // They are version 3, as today's are: nothing migrates them, so nothing may change under them.
  const fixtures = import.meta.glob<string>('./fixtures/save-live-*.json', { eager: true, query: '?raw', import: 'default' });
  const NAMES = ['seed3-min008', 'seed3-min030', 'seed7-min100'] as const;
  const fixture = (name: string): string => fixtures[`./fixtures/save-live-${name}.json`]!;

  it('has the three real saves to test with, each further into the game', () => {
    expect(Object.keys(fixtures).sort()).toEqual(NAMES.map((name) => `./fixtures/save-live-${name}.json`));
    const saved = NAMES.map((name) => JSON.parse(fixture(name)));
    expect(saved.map((save) => save.version)).toEqual([3, 3, 3]);
    expect(saved.map((save) => [save.state.seed, Math.round(save.state.playedSeconds / 60), save.state.canoe.hullTier, save.state.players[0].mode]))
      .toEqual([[3, 8, 0, 'canoe'], [3, 30, 1, 'canoe'], [7, 100, 3, 'foot']]);
    expect(saved.map((save) => MAIN_QUEST_ORDER.find((questId) => save.state.quests[questId].status === 'active')))
      .toEqual(['stop_the_leak', 'ribs_and_rails', 'the_beacon']);
    for (const save of saved) expect(save.state.flags.beacon_lit ?? false).toBe(false);
  });

  it.each(NAMES)('%s: the step to version 4 changes nothing but what version 4 added', (name) => {
    const migrated = migratedToValley(fixture(name));
    expect(migrated.from).toBe(3);
    expect(asSavedBefore4(migrated.state)).toEqual(JSON.parse(fixture(name)).state);
  });
});

describe('saves of the island valley', () => {
  // Luc's ruling for the beta (2026-11-15): old saves reset. A journey saved on the islands would wake in a hillside
  // or on a lake that is not there, so every one is refused, and the player is told why in plain words.
  const WORDS = 'The map is new. Your old journey cannot follow.';

  it('are all here to test with: three of version 1, four of version 3, none of the lake country', () => {
    expect(Object.keys(ISLAND_SAVES).sort()).toEqual(ISLAND_SAVE_NAMES);
    expect(ISLAND_SAVE_NAMES.map((name) => JSON.parse(ISLAND_SAVES[name]!).version)).toEqual([3, 3, 3, 1, 1, 1, 3]);
    for (const name of ISLAND_SAVE_NAMES) expect('worldId' in JSON.parse(ISLAND_SAVES[name]!).state, name).toBe(false);
  });

  it.each(ISLAND_SAVE_NAMES)('%s is refused, never loaded, with a clear word', (name) => {
    const refused = deserialize(ISLAND_SAVES[name]!);
    expect(refused).toEqual({ ok: false, reason: 'no_migration' });
    if (refused.ok) return;
    expect(LOAD_FAILURE_WORDS[refused.reason]).toBe(WORDS);
    // From a slot it is the same answer, and the slot is never offered as the newest save to continue.
    const storage = new FakeStorage();
    storage.setItem(`${SAVE_KEY_PREFIX}1`, ISLAND_SAVES[name]!);
    const store = createSaveStore(storage, () => 1000);
    expect(store.load(1)).toEqual({ ok: false, reason: 'no_migration' });
    expect(store.latestSlot()).toBeNull();
    // The lobby's list has one flag for anything stored that does not load. It does not say why: `load` does.
    expect(store.list()[1]).toMatchObject({ empty: false, corrupt: true });
    // Nothing is thrown away: the old journey's text is still in its slot, untouched.
    expect(storage.getItem(`${SAVE_KEY_PREFIX}1`)).toBe(ISLAND_SAVES[name]);
  });

  it('refuses by version and by world, not by the look of the state: a good lake game stamped 4, or of another world, is refused too', () => {
    const good = JSON.parse(serialize(playedGame(), 5));
    expect(deserialize(JSON.stringify(good)).ok).toBe(true);
    expect(deserialize(JSON.stringify({ ...good, version: VALLEY_VERSION }))).toEqual({ ok: false, reason: 'no_migration' });
    for (const worldId of ['valley', 'lakes-a-1', '', undefined]) {
      const elsewhere = { ...good, state: { ...good.state, worldId } };
      const refused = deserialize(JSON.stringify(elsewhere));
      expect(refused, String(worldId)).toEqual({ ok: false, reason: 'other_world' });
      if (!refused.ok) expect(LOAD_FAILURE_WORDS[refused.reason]).toBe(WORDS);
    }
    expect(good.state.worldId).toBe(WORLD_ID);
    // Every reason but the empty slot has words for the player.
    for (const [reason, words] of Object.entries(LOAD_FAILURE_WORDS)) expect(words.length > 0, reason).toBe(reason !== 'empty');
  });
});

describe('saves of the lake country', () => {
  // Made by `fixtures/make-lake-saves.mjs`: the bot's own play on the lake country, saved as the game saves.
  // Seed 3 at 14 and 32 minutes (afloat), seed 7 at 12 and 47 minutes (ashore).

  it('has the four to test with, two afloat and two ashore, each saved before Chopping Block moved', () => {
    expect(Object.keys(LAKE_SAVES).sort()).toEqual(LAKE_SAVE_NAMES);
    const saved = LAKE_SAVE_NAMES.map((name) => JSON.parse(LAKE_SAVES[name]!));
    expect(saved.map((save) => [save.version, save.state.worldId])).toEqual(Array.from({ length: 4 }, () => [SAVE_VERSION, 'lakes-c-3']));
    expect(saved.map((save) => [save.state.seed, Math.round(save.state.playedSeconds / 60), save.state.players[0].mode]))
      .toEqual([[3, 14, 'canoe'], [3, 32, 'canoe'], [7, 12, 'foot'], [7, 47, 'foot']]);
    for (const save of saved) expect(save.state.flags.beacon_lit ?? false).toBe(false);
  });

  it.each(LAKE_SAVE_NAMES)('%s loads as it was saved, the lobby lists it and opens it from a slot', (name) => {
    const loaded = deserialize(LAKE_SAVES[name]!);
    expect(loaded.ok, loaded.ok ? '' : loaded.reason).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.migratedFrom).toBeNull();
    const saved = JSON.parse(LAKE_SAVES[name]!).state;
    delete saved.canoe.fishProgress;
    expect(loaded.state).toEqual({ ...saved, worldId: WORLD_ID });
    const storage = new FakeStorage();
    storage.setItem(`${SAVE_KEY_PREFIX}1`, LAKE_SAVES[name]!);
    const store = createSaveStore(storage, () => 1000);
    expect(store.list()[1]).toMatchObject({ empty: false, corrupt: false, playedSeconds: loaded.state.playedSeconds });
    expect(store.load(1).ok).toBe(true);
    expect(store.latestSlot()).toBe(1);
  });

  it('moves an old clearing save to the new beach with the canoe and packs its camp only once', () => {
    const state = newGame();
    state.worldId = 'lakes-c-4';
    const old = { x: 567, z: 488 };
    state.camp = [{ station: 'bench', owner: 0, position: old, islandId: 'orchard_hill', heading: 0 }];
    Object.assign(state.players[0], { mode: 'foot', seat: null, islandId: 'orchard_hill', position: { ...old, y: 8 } });
    Object.assign(state.canoe, { beached: true, position: { x: 493, y: 0, z: 523 } });
    state.bottlesFound = ['bottle_09'];
    const loaded = deserialize(serialize(state, 0));
    if (!loaded.ok) throw new Error(loaded.reason);
    const game = loaded.state;
    expect(game.worldId).toBe(WORLD_ID);
    expect(game.bottlesFound).toEqual(['bottle_09']);
    expect(game.camp[0]).toMatchObject({ station: 'bench', position: null, islandId: null });
    expect(game.canoe.lastBeached).toMatchObject(landingBerth('orchard_hill', game.canoe.hullTier));
    expect(deserialize(serialize(game, 0))).toEqual(loaded);
    expect(dispatch(game, { type: 'board' }).ok).toBe(true);
  });

  it('keeps the original letters and packs the old shore camp once when Chopping Block moves', () => {
    const state = newGame();
    state.worldId = 'lakes-c-3';
    state.bottlesFound = ['bottle_03', 'bottle_01', 'bottle_02'];
    state.camp = [{ station: 'bench', owner: 0, position: { x: -558, z: 1269 }, islandId: 'cabin_roofs', heading: 0 }];
    state.canoe.lastBeached = { x: -555, z: 1265, heading: 0, islandId: 'cabin_roofs' };
    const loaded = deserialize(serialize(state, 0));
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(loaded.state.bottlesFound).toEqual(['bottle_02', 'bottle_01', 'bottle_03']);
    expect(loaded.state.camp).toMatchObject([{ station: 'bench', position: null, islandId: null }]);
    expect(loaded.state.canoe.lastBeached.islandId).toBeNull();
    expect(deserialize(serialize(loaded.state, 0))).toEqual(loaded);
  });

  it('plays on from a loaded save: afloat it paddles, ashore it walks and gets hungry', () => {
    const saves = Object.fromEntries(loadLakeSaves());
    const afloat = saves['./fixtures/lake-seed3-min014.json']!;
    const ashore = saves['./fixtures/lake-seed7-min012.json']!;
    const before = { ...afloat.canoe.position };
    run(afloat, { paddle: 1 }, 5);
    expect(Math.hypot(afloat.canoe.position.x - before.x, afloat.canoe.position.z - before.z)).toBeGreaterThan(5);
    expect(afloat.players[0].position).toEqual(afloat.canoe.position);
    const walker = ashore.players[0];
    const stood = { ...walker.position };
    const hunger = walker.hunger;
    run(ashore, { moveX: 1, moveY: 1 }, 2);
    expect(Math.hypot(walker.position.x - stood.x, walker.position.z - stood.z)).toBeGreaterThan(1);
    expect(walker.hunger).toBeLessThan(hunger);
  });

  // RED UNTIL THE BOT FINISHES THE MAIN LINE ON THE LAKE COUNTRY (builder 3c, `tests/bot.test.ts`). Today, from these
  // saves, it stops at "every source of radio_crystal is out of reach or used up" after 9 of 12 quests, and from
  // seed 7's save at 12 minutes it also takes one fail on the way. The check is the island valley's, whole: do not
  // loosen it, make the bot arrive.
  it.each(LAKE_SAVE_NAMES)('%s plays on to the end: the bot takes it from where it was saved and lights the Beacon', (name) => {
    const state = Object.fromEntries(loadLakeSaves())[name]!;
    const savedAt = state.playedSeconds;
    const fails = state.statistics.fails;
    const driver = createBotDriver(state);
    // Four hours of play is the bot's own limit for a whole game.
    const lastStep = state.tick + 4 * 3600 * 60;
    for (let input = driver.next(); input !== null && state.tick < lastStep; input = driver.next()) {
      step(state, input, FIXED_STEP);
      state.events = [];
    }
    expect(driver.stoppedBecause, name).toBeNull();
    expect(driver.finished, name).toBe(true);
    expect(state.flags.beacon_lit, name).toBe(true);
    expect(state.quests.the_beacon.status, name).toBe('completed');
    expect(MAIN_QUEST_ORDER.every((questId) => state.quests[questId].status === 'completed'), name).toBe(true);
    expect(state.playedSeconds, name).toBeGreaterThan(savedAt);
    // The bot plays a careful game: nothing after the save cost it a capsize or a collapse.
    expect(state.statistics.fails, name).toBe(fails);
    // What it ends on saves and loads again as today's save.
    const again = deserialize(serialize(state, 5));
    expect(again.ok && again.migratedFrom).toBeNull();
    expect(again.ok && again.state).toEqual({ ...state, events: [] });
  });
});

describe('portable camp saves', () => {
  it('moves a real fitted workbench into the pack while retaining the canoe and its order', () => {
    const saved = JSON.parse(beforeWorkshops);
    const loaded = deserialize(beforeWorkshops);
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(loaded.migratedFrom).toBe(9);
    expect(loaded.state.canoe.attachments).toEqual(['outrigger_port', 'mast_sail', 'rudder', 'cargo_rack']);
    expect(loaded.state.camp).toEqual([{ owner: 0, station: 'bench', islandId: null, position: null, heading: 0 }]);
    expect(loaded.state.quests).toEqual(saved.state.quests);
    expect(deserialize(serialize(loaded.state, 7))).toMatchObject({ ok: true, migratedFrom: null, state: loaded.state });
  });

  it('preserves existing camp gear, active pins and Hot work across the change', () => {
    const saved = JSON.parse(beforeWorkshops);
    const old = saved.state;
    old.canoe.attachments.push('smoker', 'forge', 'firebox');
    old.pinnedBuilds = [{ piece: 'smoker', by: 0 }, { piece: 'radio', by: 0 }];
    old.camp = [{ station: 'forge', owner: 0, heading: 1, offset: { x: 2, z: 0 }, position: null, islandId: null }];
    old.keyItems.bellows = 1;
    old.quests.tink_hot_work.status = 'completed';
    const loaded = deserialize(JSON.stringify(saved));
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(loaded.state.pinnedBuilds).toEqual([{ piece: 'radio', by: 0 }]);
    expect(loaded.state.camp[0]).toEqual(old.camp[0]);
    expect(loaded.state.camp.map(p => p.station)).toEqual(['forge', 'bench', 'smoker']);
    expect(loaded.state.keyItems).not.toHaveProperty('bellows');
    expect(loaded.state.quests.tink_hot_work.status).toBe('completed');
    expect(loaded.state.canoe.attachments).toEqual(['outrigger_port', 'mast_sail', 'rudder', 'cargo_rack', 'firebox']);
  });

  it('rejects malformed or retired fittings in a current save', () => {
    for (const attachments of ['mast_sail', ['forge'], ['missing']]) {
      const saved = JSON.parse(serialize(newGame(), 0));
      saved.state.canoe.attachments = attachments;
      expect(deserialize(JSON.stringify(saved))).toEqual({ ok: false, reason: 'corrupt' });
    }
  });

  it('opens a version 8 journey with an empty camp and keeps all existing progress', () => {
    const old = JSON.parse(beforeCamp);
    expect(old.version).toBe(8);
    expect(old.state).not.toHaveProperty('camp');
    delete old.state.canoe.fishProgress;
    const loaded = deserialize(beforeCamp);
    expect(loaded).toEqual({
      ok: true, savedAt: old.savedAt, migratedFrom: 8, state: { ...old.state, version: SAVE_VERSION, worldId: WORLD_ID, camp: [] },
    });
    if (!loaded.ok) return;
    expect(deserialize(serialize(loaded.state, 3))).toEqual({ ...loaded, savedAt: 3, migratedFrom: null });
  });

  it('autosaves placed and packed stations for the whole crew, including away players', () => {
    const game = newGame(7, { crew: 2 });
    teleportToBed(game, 'home_knoll');
    const { x, z } = game.players[0].position;
    game.players[1].connected = false;
    game.camp = [
      { station: 'bench', owner: 0, position: { x, z }, heading: 1.2, islandId: 'home_knoll' },
      { station: 'bench', owner: 1, position: null, heading: -0.8, islandId: null, offset: { x: 1.5, z: 2 } },
    ];
    const store = createSaveStore(new FakeStorage());
    const autosaver = createAutosaver(store, 0, 0);
    expect(autosaver.update(game, [{ type: 'camp_changed', action: 'build', stations: ['bench'], playerId: 0 }], 0)).toBe('camp');
    const loaded = store.load(0);
    expect(loaded.ok && loaded.state.camp).toEqual(game.camp);
  });

  it('refuses damaged camp records, duplicate pieces and positions outside their island', () => {
    const saved = JSON.parse(serialize(newGame(), 0));
    const packed = { station: 'fire', owner: 0, position: null, heading: 0, islandId: null };
    for (const camp of [
      undefined, {}, [null], [packed, packed], [{ ...packed, station: 'hands' }], [{ ...packed, owner: 1 }],
      [{ ...packed, heading: null }], [{ ...packed, offset: { x: 100, z: 0 } }], [{ ...packed, offset: null }],
      [{ ...packed, islandId: 'home_knoll' }], [{ ...packed, position: { x: 1, z: 2 } }],
      [{ ...packed, islandId: 'home_knoll', position: { x: 10000, z: 10000 } }],
    ]) {
      saved.state.camp = camp;
      expect(deserialize(JSON.stringify(saved)), JSON.stringify(camp)).toEqual({ ok: false, reason: 'corrupt' });
    }
  });
});

describe('crew saves', () => {
  it('round-trips a game with four players exactly', () => {
    const state = newGame(11, { crew: 4 });
    const inputs = [{ bail: true }, { paddle: 1 }, { steer: 0.2 }, { paddle: 1, powerStroke: true }]
      .map((input) => ({ ...NEUTRAL_INPUT, ...input }));
    run(state, { bail: true }, 20);
    run(state, { paddle: 1 }, 32);
    arriveAtHomeKnoll(state);
    expect(dispatch(state, { type: 'disembark' }, 2).ok).toBe(true);
    expect(dispatch(state, { type: 'disembark' }, 0).ok).toBe(true);
    state.players[2].backpack.push({ itemId: 'driftwood', count: 5 });
    state.tools.push('hatchet');
    state.players[1].selectedTool = 'hatchet';
    state.players[3].selectedTool = 'hatchet';
    state.keyItems.lens = 1;
    for (let index = 0; index < 120; index += 1) step(state, [{ ...NEUTRAL_INPUT, moveX: 1 }, undefined, { ...NEUTRAL_INPUT, moveY: 1 }], FIXED_STEP);
    state.events = [];
    expect(state.players.map((player) => player.mode)).toEqual(['foot', 'canoe', 'foot', 'canoe']);

    const loaded = deserialize(serialize(state, 99));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.migratedFrom).toBeNull();
    expect(loaded.state).toEqual(state);
    expect(hashState(loaded.state)).toBe(hashState(state));
    expect(loaded.state.players.map((player) => player.id)).toEqual([0, 1, 2, 3]);
    // One belt for the crew, and each player's own tool in hand.
    expect(loaded.state.tools).toEqual(['bailing_can', 'hatchet']);
    expect(loaded.state.players.map((player) => player.selectedTool)).toEqual([null, 'hatchet', null, 'hatchet']);
    // The loaded game carries on exactly as the one that never stopped.
    for (let index = 0; index < 600; index += 1) {
      step(state, inputs, FIXED_STEP);
      step(loaded.state, inputs, FIXED_STEP);
    }
    expect(hashState(loaded.state)).toBe(hashState(state));
  });

  it('refuses a save with no players in it', () => {
    const broken = JSON.parse(serialize(newGame(3), 1));
    broken.state.players = [];
    expect(deserialize(JSON.stringify(broken))).toEqual({ ok: false, reason: 'corrupt' });
    delete broken.state.players;
    expect(deserialize(JSON.stringify(broken))).toEqual({ ok: false, reason: 'corrupt' });
  });

  it('refuses a save with no crew tool belt, such as one from before the tools were shared', () => {
    const old = JSON.parse(serialize(newGame(3, { crew: 2 }), 1));
    for (const player of old.state.players) player.tools = old.state.tools;
    delete old.state.tools;
    expect(deserialize(JSON.stringify(old))).toEqual({ ok: false, reason: 'corrupt' });
  });
});

describe('save store', () => {
  it('keeps three slots in storage', () => {
    const storage = new FakeStorage();
    const store = createSaveStore(storage, () => 1000);
    expect(SAVE_SLOT_COUNT).toBe(3);
    expect(store.list().map((slot) => slot.empty)).toEqual([true, true, true]);
    expect(store.latestSlot()).toBeNull();
    const state = playedGame();
    expect(store.save(1, state)).toBe(true);
    expect([...storage.entries.keys()]).toEqual([`${SAVE_KEY_PREFIX}1`]);
    const loaded = store.load(1);
    expect(loaded.ok && loaded.state).toEqual(state);
    expect(store.load(0)).toEqual({ ok: false, reason: 'empty' });
    expect(store.save(3, state)).toBe(false);
    expect(store.save(-1, state)).toBe(false);
    expect(store.load(7)).toEqual({ ok: false, reason: 'empty' });
  });

  it('summarises slots for the lobby and finds the newest', () => {
    const storage = new FakeStorage();
    let clock = 1000;
    const store = createSaveStore(storage, () => clock);
    const early = newGame(1);
    const late = playedGame();
    late.time += 3 * 1440;
    store.save(0, early);
    clock = 5000;
    store.save(2, late);
    storage.setItem(`${SAVE_KEY_PREFIX}1`, 'garbage');
    const [first, second, third] = store.list();
    expect(first).toMatchObject({ slot: 0, empty: false, corrupt: false, savedAt: 1000, day: 1, mainQuestId: 'bail_out', difficulty: 'standard' });
    expect(second).toMatchObject({ slot: 1, empty: false, corrupt: true });
    expect(third).toMatchObject({ slot: 2, savedAt: 5000, day: 4, mainQuestId: 'first_haul' });
    expect(third.playedSeconds).toBeCloseTo(late.playedSeconds, 6);
    expect(store.latestSlot()).toBe(2);
    store.remove(2);
    expect(store.latestSlot()).toBe(0);
    expect(store.list()[2].empty).toBe(true);
  });

  it('survives storage that refuses to write', () => {
    const storage = new FakeStorage();
    storage.failWrites = true;
    const store = createSaveStore(storage, () => 1);
    expect(store.save(0, newGame())).toBe(false);
    expect(store.list()[0].empty).toBe(true);
  });
});

describe('autosave', () => {
  it('saves on landing, on sleeping, and on the timer', () => {
    const storage = new FakeStorage();
    const store = createSaveStore(storage, () => 1);
    const autosaver = createAutosaver(store, 0, 120);
    const state = newGame();
    expect(autosaver.update(state, [], 1)).toBeNull();
    expect(store.load(0).ok).toBe(false);

    state.canoe.waterLevel = 0;
    run(state, { paddle: 1 }, 32);
    arriveAtHomeKnoll(state);
    state.events = [];
    expect(dispatch(state, { type: 'disembark' }).ok).toBe(true);
    expect(autosaver.update(state, state.events, 1 / 60)).toBe('landing');
    const landed = store.load(0);
    expect(landed.ok && landed.state.players[0].mode).toBe('foot');

    standOn(state, 'home_knoll');
    teleportToBed(state, 'home_knoll');
    state.time = 23 * 60;
    state.events = [];
    dispatch(state, { type: 'sleep' });
    expect(autosaver.update(state, state.events, 1 / 60)).toBe('sleeping');

    expect(autosaver.update(state, [], 119)).toBeNull();
    expect(autosaver.update(state, [], 1.1)).toBe('timer');
    expect(autosaver.update(state, [], 60)).toBeNull(); // the timer restarted
  });

  it('saves when a quest completes and when a tool joins the belt, timer or no timer', () => {
    const storage = new FakeStorage();
    const store = createSaveStore(storage, () => 1);
    const autosaver = createAutosaver(store, 0, 0);
    const state = newGame();
    const frame = (): ReturnType<typeof autosaver.update> => {
      const events = state.events;
      state.events = [];
      return autosaver.update(state, events, 1 / 60);
    };
    state.events = [];
    expect(frame()).toBeNull();
    expect(store.load(0).ok).toBe(false);

    // A tool is made: the knife, with the quest that wants it still short of driftwood.
    give(state, 'stone', 2);
    give(state, 'driftwood', 1);
    give(state, 'fiber', 2);
    expect(dispatch(state, { type: 'craft', recipeId: 'stone_knife' }).ok).toBe(true);
    expect(state.events.map((event) => event.type)).not.toContain('quest_completed');
    expect(frame()).toBe('tool');
    let saved = store.load(0);
    expect(saved.ok && saved.state.tools).toEqual(['bailing_can', 'stone_knife']);
    // A tool that is found counts the same: it is on the belt, and it would be lost the same.
    state.events = [{ type: 'item_gained', itemId: 'pry_bar', count: 1, container: 'belt', playerId: 0 }];
    expect(frame()).toBe('tool');
    // What goes into a pack does not save: that would be every scavenge.
    state.events = [{ type: 'item_gained', itemId: 'driftwood', count: 3, container: 'backpack', playerId: 0 }];
    expect(frame()).toBeNull();

    // A quest completes: the first one, bailed dry and landed.
    state.canoe.waterLevel = 0;
    standOn(state, 'home_knoll');
    run(state, {}, 0.05);
    state.events = [{ type: 'quest_completed', questId: 'bail_out' }];
    expect(frame()).toBe('quest');
    // When the rules ask by name in the same frame, that is the reason given.
    state.events = [{ type: 'quest_completed', questId: 'first_haul' }, { type: 'autosave_requested', reason: 'landing' }];
    expect(frame()).toBe('landing');
    saved = store.load(0);
    expect(saved.ok && saved.state.players[0].mode).toBe('foot');
  });

  it('turns the timer off at interval 0 and reports nothing when the save fails', () => {
    const storage = new FakeStorage();
    const store = createSaveStore(storage, () => 1);
    const autosaver = createAutosaver(store, 0, 0);
    const state = newGame();
    expect(autosaver.update(state, [], 10_000)).toBeNull();
    autosaver.setIntervalSeconds(60);
    expect(autosaver.update(state, [], 1)).toBe('timer');
    storage.failWrites = true;
    expect(autosaver.update(state, [{ type: 'autosave_requested', reason: 'landing' }], 1)).toBeNull();
  });

  /** A store over `storage` that counts every save tried, the refused ones too. */
  function counted(storage: FakeStorage): { store: SaveStore; tries: () => number } {
    const inner = createSaveStore(storage, () => 1);
    let tries = 0;
    const store: SaveStore = {
      ...inner,
      save(slot, state) {
        tries += 1;
        return inner.save(slot, state);
      },
    };
    return { store, tries: () => tries };
  }

  it('after a refused save the clock waits a full interval: it does not try again on every frame', () => {
    const storage = new FakeStorage();
    const { store, tries } = counted(storage);
    const autosaver = createAutosaver(store, 0, 60);
    const state = newGame();
    expect(autosaver.refused).toBe(false);
    storage.failWrites = true;
    expect(autosaver.update(state, [], 59)).toBeNull();
    expect(tries()).toBe(0);
    // The timer runs out and the browser refuses the write.
    expect(autosaver.update(state, [], 1)).toBeNull();
    expect(autosaver.refused).toBe(true);
    expect(tries()).toBe(1);
    // 59 seconds of frames: not one more try.
    for (let frame = 0; frame < 59 * 60; frame += 1) {
      expect(autosaver.update(state, [], 1 / 60)).toBeNull();
      expect(autosaver.refused).toBe(false);
    }
    expect(tries()).toBe(1);
    // A full interval after the refusal the clock tries again, once.
    expect(autosaver.update(state, [], 1.1)).toBeNull();
    expect(autosaver.refused).toBe(true);
    expect(tries()).toBe(2);
    // The browser takes writes again: the next try, an interval on, saves.
    storage.failWrites = false;
    expect(autosaver.update(state, [], 59)).toBeNull();
    expect(tries()).toBe(2);
    expect(autosaver.update(state, [], 1)).toBe('timer');
    expect(autosaver.refused).toBe(false);
    expect(tries()).toBe(3);
    expect(store.load(0).ok).toBe(true);
  });

  it('a landing, a sleep, a quest or a tool still tries at once after a refusal, and a refused one restarts the clock', () => {
    const storage = new FakeStorage();
    const { store, tries } = counted(storage);
    const autosaver = createAutosaver(store, 0, 60);
    const state = newGame();
    storage.failWrites = true;
    expect(autosaver.update(state, [], 60)).toBeNull();
    expect(tries()).toBe(1);
    // The very next frames: each of these moments tries, refused or not before.
    expect(autosaver.update(state, [{ type: 'autosave_requested', reason: 'landing' }], 1 / 60)).toBeNull();
    expect(autosaver.refused).toBe(true);
    expect(tries()).toBe(2);
    expect(autosaver.update(state, [{ type: 'autosave_requested', reason: 'sleeping' }], 1 / 60)).toBeNull();
    expect(tries()).toBe(3);
    expect(autosaver.update(state, [{ type: 'quest_completed', questId: 'bail_out' }], 1 / 60)).toBeNull();
    expect(tries()).toBe(4);
    // 40 seconds pass before the last of them.
    expect(autosaver.update(state, [], 40)).toBeNull();
    expect(autosaver.update(state, [{ type: 'item_gained', itemId: 'pry_bar', count: 1, container: 'belt', playerId: 0 }], 1 / 60)).toBeNull();
    expect(autosaver.refused).toBe(true);
    expect(tries()).toBe(5);
    // The clock counts from that last refusal: 59 seconds on it has not tried, a second later it does.
    expect(autosaver.update(state, [], 59)).toBeNull();
    expect(autosaver.refused).toBe(false);
    expect(tries()).toBe(5);
    expect(autosaver.update(state, [], 1)).toBeNull();
    expect(autosaver.refused).toBe(true);
    expect(tries()).toBe(6);
    // And when the browser takes writes again, such a moment saves at once, under its own reason.
    storage.failWrites = false;
    expect(autosaver.update(state, [{ type: 'autosave_requested', reason: 'landing' }], 1 / 60)).toBe('landing');
    expect(autosaver.refused).toBe(false);
    expect(tries()).toBe(7);
  });

  it('with the timer off, a refused save is tried once and not again until the next landing, sleep, quest or tool', () => {
    const storage = new FakeStorage();
    const { store, tries } = counted(storage);
    const autosaver = createAutosaver(store, 0, 0);
    const state = newGame();
    storage.failWrites = true;
    expect(autosaver.update(state, [{ type: 'quest_completed', questId: 'bail_out' }], 1 / 60)).toBeNull();
    expect(autosaver.refused).toBe(true);
    expect(tries()).toBe(1);
    for (let frame = 0; frame < 600; frame += 1) {
      expect(autosaver.update(state, [], 1 / 60)).toBeNull();
      expect(autosaver.refused).toBe(false);
    }
    expect(autosaver.update(state, [], 10_000)).toBeNull();
    expect(tries()).toBe(1);
    expect(autosaver.update(state, [{ type: 'item_gained', itemId: 'pry_bar', count: 1, container: 'belt', playerId: 0 }], 1 / 60)).toBeNull();
    expect(autosaver.refused).toBe(true);
    expect(tries()).toBe(2);
    expect(autosaver.update(state, [], 10_000)).toBeNull();
    expect(tries()).toBe(2);
    storage.failWrites = false;
    expect(autosaver.update(state, [{ type: 'autosave_requested', reason: 'landing' }], 1 / 60)).toBe('landing');
    expect(tries()).toBe(3);
  });

  it('a save that works is as it was: the same reasons, the same timer, one write each, and never `refused`', () => {
    const storage = new FakeStorage();
    const { store, tries } = counted(storage);
    const autosaver = createAutosaver(store, 0, 120);
    const state = newGame();
    const told: (string | null)[] = [];
    const frame = (events: Parameters<typeof autosaver.update>[1], seconds: number): void => {
      told.push(autosaver.update(state, events, seconds));
      expect(autosaver.refused).toBe(false);
    };
    frame([], 1);
    frame([{ type: 'autosave_requested', reason: 'landing' }], 1 / 60);
    frame([{ type: 'autosave_requested', reason: 'sleeping' }], 1 / 60);
    frame([{ type: 'quest_completed', questId: 'bail_out' }], 1 / 60);
    frame([{ type: 'item_gained', itemId: 'pry_bar', count: 1, container: 'belt', playerId: 0 }], 1 / 60);
    frame([], 119);
    frame([], 1.1);
    frame([], 60);
    frame([], 60);
    expect(told).toEqual([null, 'landing', 'sleeping', 'quest', 'tool', null, 'timer', null, 'timer']);
    expect(tries()).toBe(6);
    // One refusal leaves no mark on the saves after it.
    storage.failWrites = true;
    expect(autosaver.update(state, [{ type: 'autosave_requested', reason: 'landing' }], 1 / 60)).toBeNull();
    expect(autosaver.refused).toBe(true);
    storage.failWrites = false;
    frame([], 1 / 60);
    frame([{ type: 'autosave_requested', reason: 'landing' }], 1 / 60);
    frame([], 119);
    frame([], 1.1);
    expect(told.slice(9)).toEqual([null, 'landing', null, 'timer']);
    expect(tries()).toBe(9);
  });
});

describe('a save of the beta before the fog of war went (version 5)', () => {
  // Version 6 dropped `GameState.seen`. The beta's saves reset freely (Luc's ruling), so there is no step from 5:
  // it is refused with the same words an island save gets, and its text is left in its slot.
  const BETA_V5 = import.meta.glob<string>('./fixtures/beta-v5-*.json', { eager: true, query: '?raw', import: 'default' });
  const text = BETA_V5['./fixtures/beta-v5-seed7-min012.json']!;

  it('is a real one: version 5, of the world before the lore\'s places, with the fog record in it', () => {
    const old = JSON.parse(text);
    expect(old.version).toBe(5);
    expect(old.state.worldId).toBe('lakes-c-1');
    expect(WORLD_ID).not.toBe('lakes-c-1');
    expect(typeof old.state.seen).toBe('string');
    expect(SAVE_VERSION).toBe(10);
    expect(SAVE_MIGRATIONS[5]).toBeUndefined();
  });

  it('is refused with the words an island save gets, from a string and from a slot', () => {
    const refused = deserialize(text);
    expect(refused).toEqual({ ok: false, reason: 'no_migration' });
    if (refused.ok) return;
    expect(LOAD_FAILURE_WORDS[refused.reason]).toBe('The map is new. Your old journey cannot follow.');
    expect(LOAD_FAILURE_WORDS[refused.reason]).toBe(LOAD_FAILURE_WORDS[(deserialize(ISLAND_SAVES[ISLAND_SAVE_NAMES[0]!]!) as { reason: 'no_migration' }).reason]);
    const storage = new FakeStorage();
    storage.setItem(`${SAVE_KEY_PREFIX}1`, text);
    const store = createSaveStore(storage, () => 1000);
    expect(store.load(1)).toEqual({ ok: false, reason: 'no_migration' });
    expect(store.latestSlot()).toBeNull();
    expect(storage.getItem(`${SAVE_KEY_PREFIX}1`)).toBe(text);
  });

  it('the same journey without the fog record, stamped with today\'s version, is refused for its world: the lore moved the places', () => {
    // Until the lore's places (`WORLD_ID` lakes-c-2) this was the fixture beside it, and loaded. A beta save of the
    // world before (lakes-c-1) is refused: its people would stand where a place no longer is. Stamped with the version
    // of today (7 since the portage, with an uncarried canoe) so the world, not the version, is what refuses it.
    const old = JSON.parse(text);
    const { seen: _seen, ...rest } = old.state;
    const stamped = JSON.stringify({ ...old, version: SAVE_VERSION, state: { ...rest, version: SAVE_VERSION, canoe: { ...rest.canoe, portagedBy: [] } } });
    expect(deserialize(stamped)).toEqual({ ok: false, reason: 'other_world' });
    expect(deserialize(LAKE_SAVES['./fixtures/lake-seed7-min012.json']!).ok).toBe(true);
  });
});

describe('a save of the beta before the side lakes (versions 6 and 7)', () => {
  // Version 7 was the portage, version 8 the side lakes (wave 7: five places more, six quests more, the world
  // lakes-c-3). The beta's saves reset freely (Luc's ruling), so there is no step from 6 or 7: each is refused with the
  // words an island save gets, and its text is left in its slot. The fixtures are real saves of the bot's road, kept
  // as they were written (version 6 by the paper map's wave, version 7 by the portage's).
  const OLD = import.meta.glob<string>('./fixtures/beta-v[67]-*.json', { eager: true, query: '?raw', import: 'default' });

  it.each([[6, './fixtures/beta-v6-seed7-min012.json'], [7, './fixtures/beta-v7-seed7-min012.json']] as const)('a version %i save is real, and refused from a string and from a slot', (version, name) => {
    const text = OLD[name]!;
    const old = JSON.parse(text);
    expect(old.version).toBe(version);
    expect(SAVE_VERSION).toBe(10);
    expect(SAVE_MIGRATIONS[version]).toBeUndefined();
    expect(deserialize(text)).toEqual({ ok: false, reason: 'no_migration' });
    expect(LOAD_FAILURE_WORDS.no_migration).toBe('The map is new. Your old journey cannot follow.');
    const storage = new FakeStorage();
    storage.setItem(`${SAVE_KEY_PREFIX}2`, text);
    const store = createSaveStore(storage, () => 1000);
    expect(store.load(2)).toEqual({ ok: false, reason: 'no_migration' });
    expect(store.latestSlot()).toBeNull();
    expect(storage.getItem(`${SAVE_KEY_PREFIX}2`)).toBe(text);
  });

  it('the version 7 journey stamped with today\'s version is refused for its world: the side lakes moved Trout Dam', () => {
    const old = JSON.parse(OLD['./fixtures/beta-v7-seed7-min012.json']!);
    expect(old.state.worldId).toBe('lakes-c-2');
    expect(WORLD_ID).toBe('lakes-c-7');
    const stamped = JSON.stringify({ ...old, version: SAVE_VERSION, state: { ...old.state, version: SAVE_VERSION } });
    expect(deserialize(stamped)).toEqual({ ok: false, reason: 'other_world' });
  });
});
