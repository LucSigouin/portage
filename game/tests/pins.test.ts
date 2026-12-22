/**
 * Pins (Round 7, the play testers' notes): a recipe pinned is one player's own, a canoe piece pinned is the crew's.
 * Pin, unpin, the limits, a built piece comes down, a bad id, the wire, and an old save without the fields.
 */
import { describe, expect, it } from 'vitest';
import { ATTACHMENTS, ATTACHMENT_IDS, HULL_TIERS } from '../src/data/index.ts';
import { readCommand } from '../src/net/index.ts';
import { deserialize, serialize } from '../src/save/index.ts';
import {
  MAXIMUM_PINNED_BUILDS, MAXIMUM_PINNED_RECIPES, STATE_VERSION, addPlayer, dispatch, pinnedBuildsOf, pinnedRecipesOf,
} from '../src/sim/index.ts';
import type { Command, GameState } from '../src/sim/index.ts';
import { createRig } from './net/rig.ts';
import { give, newGame, standOn } from './support.ts';

import { LAKE_SAVES, LAKE_SAVE_NAMES, loadLakeSaves } from './saves-support.ts';

const recipes = (state: GameState, playerId = 0) => pinnedRecipesOf(state.players.find((player) => player.id === playerId)!);
const pieces = (state: GameState) => pinnedBuildsOf(state).map((pin) => pin.piece);

/** A game beached at the cabin with the tools and the stock to build the cargo rack and the next hull. */
function stocked(hullTier = 2): GameState {
  const state = newGame();
  state.canoe.hullTier = hullTier;
  standOn(state, 'cabin_roofs');
  for (const toolId of ['hammer', 'saw', 'wrench'] as const) give(state, toolId);
  for (const { itemId, count } of [...ATTACHMENTS.cargo_rack.cost, ...HULL_TIERS[hullTier + 1]!.cost]) give(state, itemId, count);
  return state;
}

describe('a pinned recipe', () => {
  it('goes on the list, newest last, and comes off again', () => {
    const state = newGame();
    expect(recipes(state)).toEqual([]);
    expect(dispatch(state, { type: 'pin_recipe', recipeId: 'rope', pinned: true }).ok).toBe(true);
    expect(dispatch(state, { type: 'pin_recipe', recipeId: 'pitch', pinned: true }).ok).toBe(true);
    expect(recipes(state)).toEqual(['rope', 'pitch']);
    // Pinning one already pinned changes nothing and is no error.
    expect(dispatch(state, { type: 'pin_recipe', recipeId: 'rope', pinned: true }).ok).toBe(true);
    expect(recipes(state)).toEqual(['rope', 'pitch']);
    expect(dispatch(state, { type: 'pin_recipe', recipeId: 'rope', pinned: false }).ok).toBe(true);
    expect(recipes(state)).toEqual(['pitch']);
    // Taking down one that is not up is no error either.
    expect(dispatch(state, { type: 'pin_recipe', recipeId: 'rope', pinned: false }).ok).toBe(true);
    expect(recipes(state)).toEqual(['pitch']);
  });

  it('holds three: a fourth drops the oldest', () => {
    expect(MAXIMUM_PINNED_RECIPES).toBe(3);
    const state = newGame();
    for (const recipeId of ['rope', 'pitch', 'charcoal', 'stone_knife'] as const) {
      expect(dispatch(state, { type: 'pin_recipe', recipeId, pinned: true }).ok).toBe(true);
    }
    expect(recipes(state)).toEqual(['pitch', 'charcoal', 'stone_knife']);
  });

  it('reclaims a finished tool slot before evicting a useful older recipe from a save', () => {
    const state = newGame();
    for (const recipeId of ['rope', 'stone_knife', 'pitch'] as const) {
      dispatch(state, { type: 'pin_recipe', recipeId, pinned: true });
    }
    give(state, 'stone_knife');
    const loaded = deserialize(serialize(state, 0));
    if (!loaded.ok) throw new Error('did not load');
    expect(recipes(loaded.state)).toEqual(['rope', 'stone_knife', 'pitch']);
    expect(dispatch(loaded.state, { type: 'pin_recipe', recipeId: 'charcoal', pinned: true }).ok).toBe(true);
    expect(recipes(loaded.state)).toEqual(['rope', 'pitch', 'charcoal']);
    expect(dispatch(loaded.state, { type: 'pin_recipe', recipeId: 'stone_knife', pinned: true }))
      .toMatchObject({ ok: false, reason: 'already_built' });
    expect(recipes(loaded.state)).toEqual(['rope', 'pitch', 'charcoal']);
  });

  it('is the player\'s own: a crewmate\'s list does not change', () => {
    const state = newGame();
    const mate = addPlayer(state)!;
    expect(dispatch(state, { type: 'pin_recipe', recipeId: 'rope', pinned: true }, mate.id).ok).toBe(true);
    expect(recipes(state, mate.id)).toEqual(['rope']);
    expect(recipes(state, 0)).toEqual([]);
  });

  it('stays when the thing is made', () => {
    const state = newGame();
    give(state, 'fiber', 3);
    dispatch(state, { type: 'pin_recipe', recipeId: 'rope', pinned: true });
    expect(dispatch(state, { type: 'craft', recipeId: 'rope' }).ok).toBe(true);
    expect(recipes(state)).toEqual(['rope']);
  });

  it('refuses a recipe the game does not have', () => {
    const state = newGame();
    for (const recipeId of ['gold_bar', 'constructor', '__proto__']) {
      expect(dispatch(state, { type: 'pin_recipe', recipeId, pinned: true } as Command)).toMatchObject({ ok: false, reason: 'unknown_id' });
    }
    expect(recipes(state)).toEqual([]);
  });
});

describe('a pinned canoe piece', () => {
  it('is the crew\'s: anyone pins, everyone has it, anyone takes it down', () => {
    const state = newGame();
    const mate = addPlayer(state)!;
    expect(dispatch(state, { type: 'pin_build', piece: 'cargo_rack', pinned: true }, mate.id).ok).toBe(true);
    expect(pinnedBuildsOf(state)).toEqual([{ piece: 'cargo_rack', by: mate.id }]);
    // Pinned twice is pinned once, and keeps the name of who pinned it first.
    expect(dispatch(state, { type: 'pin_build', piece: 'cargo_rack', pinned: true }, 0).ok).toBe(true);
    expect(pinnedBuildsOf(state)).toEqual([{ piece: 'cargo_rack', by: mate.id }]);
    expect(dispatch(state, { type: 'pin_build', piece: 'cargo_rack', pinned: false }, 0).ok).toBe(true);
    expect(pieces(state)).toEqual([]);
  });

  it('holds two: a third drops the oldest. A hull tier is a piece too', () => {
    expect(MAXIMUM_PINNED_BUILDS).toBe(2);
    const state = newGame();
    for (const piece of ['cargo_rack', 'patched_canoe', 'canopy'] as const) {
      expect(dispatch(state, { type: 'pin_build', piece, pinned: true }).ok).toBe(true);
    }
    expect(pieces(state)).toEqual(['patched_canoe', 'canopy']);
  });

  it('comes down by itself when the attachment is built', () => {
    const state = stocked();
    dispatch(state, { type: 'pin_build', piece: 'cargo_rack', pinned: true });
    dispatch(state, { type: 'pin_build', piece: 'canopy', pinned: true });
    expect(dispatch(state, { type: 'build_attachment', attachmentId: 'cargo_rack' }).ok).toBe(true);
    expect(pieces(state)).toEqual(['canopy']);
    expect(state.pinnedBuilds).toEqual([{ piece: 'canopy', by: 0 }]);
  });

  it('comes down by itself when the hull reaches that tier', () => {
    const state = stocked(0);
    dispatch(state, { type: 'pin_build', piece: 'patched_canoe', pinned: true });
    dispatch(state, { type: 'pin_build', piece: 'ribbed_canoe', pinned: true });
    expect(dispatch(state, { type: 'upgrade_hull' }).ok).toBe(true);
    expect(state.pinnedBuilds).toEqual([{ piece: 'ribbed_canoe', by: 0 }]);
  });

  it('refuses a piece the canoe already has, and a piece the game does not have', () => {
    const state = stocked();
    expect(dispatch(state, { type: 'build_attachment', attachmentId: 'cargo_rack' }).ok).toBe(true);
    expect(dispatch(state, { type: 'pin_build', piece: 'cargo_rack', pinned: true })).toMatchObject({ ok: false, reason: 'already_built' });
    // The hull the crew starts with is built.
    expect(dispatch(state, { type: 'pin_build', piece: 'leaky_canoe', pinned: true })).toMatchObject({ ok: false, reason: 'already_built' });
    for (const piece of ['cannon', 'constructor', '__proto__', 'rope']) {
      expect(dispatch(state, { type: 'pin_build', piece, pinned: true } as Command)).toMatchObject({ ok: false, reason: 'unknown_id' });
    }
    expect(pieces(state)).toEqual([]);
  });
});

describe('pins on the wire', () => {
  it('reads the two commands and nothing loose', () => {
    const good: Command[] = [
      { type: 'pin_recipe', recipeId: 'rope', pinned: true }, { type: 'pin_recipe', recipeId: 'rope', pinned: false },
      { type: 'pin_build', piece: 'cargo_rack', pinned: true }, { type: 'pin_build', piece: 'long_canoe', pinned: false },
    ];
    for (const command of good) expect(readCommand(JSON.parse(JSON.stringify(command))), JSON.stringify(command)).toEqual(command);
    const bad: unknown[] = [
      { type: 'pin_recipe', recipeId: 'rope' }, { type: 'pin_recipe', recipeId: 'gold_bar', pinned: true },
      { type: 'pin_recipe', recipeId: '__proto__', pinned: true }, { type: 'pin_recipe', recipeId: 'rope', pinned: 1 },
      { type: 'pin_recipe', recipeId: 'rope', pinned: true, by: 2 }, { type: 'pin_recipe', recipeId: ['rope'], pinned: true },
      { type: 'pin_build', piece: 'cargo_rack' }, { type: 'pin_build', piece: 'cannon', pinned: true },
      { type: 'pin_build', piece: 'constructor', pinned: true }, { type: 'pin_build', piece: 'cargo_rack', pinned: 'yes' },
      { type: 'pin_build', piece: 'cargo_rack', pinned: true, by: 0 }, { type: 'pin_build', piece: 2, pinned: true },
      { type: 'pin_build', attachmentId: 'cargo_rack', pinned: true },
    ];
    for (const command of bad) expect(readCommand(command), JSON.stringify(command)).toBeNull();
  });
});

describe('a guest\'s pins', () => {
  it('go to the host as commands: the recipe is the guest\'s own, the canoe piece is on every screen', () => {
    const rig = createRig({ game: newGame() });
    const guest = rig.join('Sam');
    expect(rig.settle()).toBe(true);
    guest.link.sendCommand({ type: 'pin_recipe', recipeId: 'rope', pinned: true });
    guest.link.sendCommand({ type: 'pin_build', piece: 'cargo_rack', pinned: true });
    rig.run(0.5);
    expect(guest.results.map((outcome) => outcome.result.ok)).toEqual([true, true]);
    expect(recipes(rig.game, 1)).toEqual(['rope']);
    expect(recipes(rig.game, 0)).toEqual([]);
    expect(pinnedBuildsOf(rig.game)).toEqual([{ piece: 'cargo_rack', by: 1 }]);
    // The guest's own copy of the game holds both, as the host has them.
    expect(rig.settle()).toBe(true);
    expect(pinnedRecipesOf(guest.link.truth!.players[1]!)).toEqual(['rope']);
    expect(pinnedBuildsOf(guest.link.truth!)).toEqual([{ piece: 'cargo_rack', by: 1 }]);
    // The host takes the guest's canoe pin down.
    expect(dispatch(rig.game, { type: 'pin_build', piece: 'cargo_rack', pinned: false }, 0).ok).toBe(true);
    expect(rig.settle()).toBe(true);
    expect(pinnedBuildsOf(guest.link.truth!)).toEqual([]);
  });
});

describe('pins and saves', () => {
  it('are kept in a save, and add nothing to its version (10 since workshops moved ashore)', () => {
    // The pins were 4: pins never moved the version, and the switch to the lake country took it to 5. It is 6 since
    // the fog of war went (`GameState.seen` dropped, the paper map's rules: `sim/types.ts`), not for the pins.
    expect(STATE_VERSION).toBe(10);
    const state = newGame();
    dispatch(state, { type: 'pin_recipe', recipeId: 'rope', pinned: true });
    dispatch(state, { type: 'pin_build', piece: 'cargo_rack', pinned: true });
    const loaded = deserialize(serialize(state, 0));
    if (!loaded.ok) throw new Error('did not load');
    expect(loaded.state.version).toBe(STATE_VERSION);
    expect(loaded.migratedFrom).toBeNull();
    expect(recipes(loaded.state)).toEqual(['rope']);
    expect(pieces(loaded.state)).toEqual(['cargo_rack']);
  });

  // The four lake fixtures (it was the three saves made on the live site: island saves, refused now, `save.test.ts`).
  // The bot pins nothing, so each is a save with no pins in it.
  it.each(LAKE_SAVE_NAMES)('%s: a save with no pins has none when loaded, and takes one', (name) => {
    const old = JSON.parse(LAKE_SAVES[name]!);
    expect(old.state.pinnedBuilds).toBeUndefined();
    expect(old.state.players[0].pinnedRecipeIds).toBeUndefined();
    const loaded = Object.fromEntries(loadLakeSaves())[name]!;
    expect(loaded.pinnedBuilds).toBeUndefined();
    expect(recipes(loaded)).toEqual([]);
    expect(pieces(loaded)).toEqual([]);
    expect(dispatch(loaded, { type: 'pin_recipe', recipeId: 'rope', pinned: true }).ok).toBe(true);
    // A late save has the long canoe: pin a piece that crew has not built yet.
    const piece = ATTACHMENT_IDS.find((attachmentId) => !loaded.canoe.attachments.includes(attachmentId))!;
    expect(dispatch(loaded, { type: 'pin_build', piece, pinned: true }).ok).toBe(true);
    expect(recipes(loaded)).toEqual(['rope']);
    expect(pieces(loaded)).toEqual([piece]);
  });
});
