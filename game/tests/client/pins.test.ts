/**
 * The pin cards (Round 7): have and need for each ingredient, a missing tool or station in plain words, a clear
 * "ready", who pinned a crew's canoe piece, and what a canoe piece counts when the player is up the beach.
 */
import { describe, expect, it } from 'vitest';
import { addPlayer, dispatch, setPlayerName } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import { buildPinCards } from '../../src/client/viewmodels/pins.ts';
import { buildHudModel } from '../../src/client/viewmodels/index.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { give, newGame, standOn, teleportToCamp } from '../support.ts';

const pin = (state: GameState, recipeId: 'rope' | 'pitch' | 'hatchet' | 'charcoal', playerId = 0) =>
  dispatch(state, { type: 'pin_recipe', recipeId, pinned: true }, playerId);

describe('a pinned recipe\'s card', () => {
  it('says what the player has and what the recipe needs, line by line', () => {
    const state = newGame();
    state.players[0]!.backpack = [];
    give(state, 'fiber', 2);
    pin(state, 'rope');
    const [card] = buildPinCards(state);
    expect(card).toMatchObject({
      key: 'recipe:rope', kind: 'recipe', name: 'Rope', ready: false, by: null, notes: [], short: 'Needs 1 cattail fiber',
      unpin: { type: 'pin_recipe', recipeId: 'rope', pinned: false },
    });
    expect(card!.lines).toEqual([{ name: 'Cattail fiber', have: 2, need: 3, progressText: '2 / 3', done: false }]);
  });

  it('is ready when everything is there, and writes more than enough as it is', () => {
    const state = newGame();
    state.players[0]!.backpack = [];
    give(state, 'fiber', 7);
    pin(state, 'rope');
    const [card] = buildPinCards(state);
    expect(card).toMatchObject({ ready: true, short: 'Ready', notes: [] });
    expect(card!.lines[0]).toMatchObject({ progressText: '7 / 3', done: true });
  });

  it('names a missing tool and a missing station in plain words, and is not ready with the materials alone', () => {
    const state = newGame();
    state.players[0]!.backpack = [];
    state.tools = state.tools.filter((toolId) => toolId !== 'stone_knife');
    for (const itemId of ['hatchet_head', 'driftwood', 'rope'] as const) give(state, itemId, 1);
    pin(state, 'hatchet');
    expect(buildPinCards(state)[0]).toMatchObject({ ready: false, notes: ['Needs a stone knife.'], short: 'Needs a stone knife' });
    give(state, 'stone_knife');
    expect(buildPinCards(state)[0]).toMatchObject({ ready: true, notes: [] });

    // Pitch is made at a fire: away from one the card says so, at a camp's fire it does not.
    const away = newGame();
    away.players[0]!.backpack = [];
    give(away, 'spruce_gum', 2);
    give(away, 'driftwood', 1);
    standOn(away, 'cabin_roofs');
    away.players[0]!.position.x += 400;
    pin(away, 'pitch');
    expect(buildPinCards(away)[0]).toMatchObject({ ready: false, notes: ['Needs a fire.'] });
    teleportToCamp(away, 'home_knoll');
    expect(buildPinCards(away)[0]).toMatchObject({ ready: true, notes: [] });
  });

  it('is on the HUD of the one who pinned it, and on nobody else\'s', () => {
    const state = newGame();
    const mate = addPlayer(state)!;
    pin(state, 'rope', mate.id);
    const settings = createDefaultSettings();
    expect(buildHudModel(state, settings, 0, mate.id).pins.map((card) => card.key)).toEqual(['recipe:rope']);
    expect(buildHudModel(state, settings, 0, 0).pins).toEqual([]);
  });
});

describe('a pinned canoe piece\'s card', () => {
  it('counts the backpack and the cargo, also up the beach where the cargo is out of reach', () => {
    const state = newGame();
    state.players[0]!.backpack = [];
    state.canoe.cargo = [];
    state.canoe.hullTier = 2;
    give(state, 'hammer');
    give(state, 'plank', 1);
    give(state, 'plank', 2, 'cargo');
    dispatch(state, { type: 'pin_build', piece: 'cargo_rack', pinned: true });
    standOn(state, 'cabin_roofs');
    state.players[0]!.position.x += 400;
    const [card] = buildPinCards(state);
    expect(card).toMatchObject({ key: 'build:cargo_rack', kind: 'build', name: 'Cargo rack', ready: false, by: null });
    expect(card!.lines.find((line) => line.name === 'Plank')).toEqual({ name: 'Plank', have: 3, need: 4, progressText: '3 / 4', done: false });
    expect(card!.short).toBe('Needs 1 plank, 2 rope, 2 nails');
  });

  it('names the tool, the hull and the piece that must come first', () => {
    const state = newGame();
    state.tools = state.tools.filter((toolId) => toolId !== 'hammer');
    dispatch(state, { type: 'pin_build', piece: 'plank_chest', pinned: true });
    dispatch(state, { type: 'pin_build', piece: 'ribbed_canoe', pinned: true });
    const [chest, hull] = buildPinCards(state);
    expect(chest!.notes).toContain('Needs the cargo rack first.');
    expect(chest!.notes).toContain('Needs a hammer.');
    expect(hull).toMatchObject({ name: 'Ribbed canoe', notes: ['Needs a hammer.', 'Needs the patched canoe first.'] });
  });

  it('shows on every crewmate\'s HUD, before their own recipes, and says who pinned it', () => {
    const state = newGame();
    const mate = addPlayer(state)!;
    setPlayerName(state, mate.id, 'Wren');
    dispatch(state, { type: 'pin_build', piece: 'cargo_rack', pinned: true }, mate.id);
    pin(state, 'rope');
    const settings = createDefaultSettings();
    expect(buildHudModel(state, settings, 0, 0).pins.map((card) => [card.key, card.by])).toEqual([['build:cargo_rack', 'Pinned by Wren'], ['recipe:rope', null]]);
    expect(buildHudModel(state, settings, 0, mate.id).pins.map((card) => card.key)).toEqual(['build:cargo_rack']);
  });
});
