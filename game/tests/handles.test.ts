import { describe, expect, it } from 'vitest';
import { buildCraftingPanel } from '../src/client/viewmodels/gamepanels.ts';
import { buildPinCards } from '../src/client/viewmodels/pins.ts';
import { buildNotebookPanel } from '../src/client/viewmodels/notebook.ts';
import { DEFAULT_KEY_BINDINGS } from '../src/settings/index.ts';
import { ITEMS, RECIPES } from '../src/data/index.ts';
import { countAccessible } from '../src/sim/inventory.ts';
import { dispatch, selectCraftableRecipes } from '../src/sim/index.ts';
import { give, newGame, run, standOn, teleport, teleportToCamp } from './support.ts';

describe('one piece of wood for a handle', () => {
  for (const id of ['stone_knife', 'hatchet', 'hammer'] as const) {
    for (const wood of ['driftwood', 'log', 'plank'] as const) {
      it.each(['backpack', 'cargo'] as const)(id + ' spends one ' + wood + ' from the %s, with the same choice on the pin and recipe', (from) => {
        const state = newGame();
        standOn(state, 'home_knoll');
        teleportToCamp(state, 'home_knoll');
        const recipe = RECIPES[id];
        for (const tool of recipe.tools) give(state, tool);
        for (const item of recipe.inputs) if (item.itemId !== 'driftwood') give(state, item.itemId, item.count);
        give(state, wood, 2, from);
        dispatch(state, { type: 'pin_recipe', recipeId: id, pinned: true });
        const pin = buildPinCards(state)[0];
        expect(pin.lines).toContainEqual(expect.objectContaining({ name: ITEMS[wood].name, have: 2, need: 1, done: true }));
        expect(pin.ready).toBe(true);
        const row = buildCraftingPanel(state, 0, DEFAULT_KEY_BINDINGS, recipe.station).stations[0].recipes.find(r => r.recipeId === id)!;
        expect(row.inputs).toContainEqual(expect.objectContaining({ itemId: wood, name: ITEMS[wood].name, have: 2, need: 1, enough: true }));
        expect(row.craft.enabled).toBe(true);
        expect(row.missingText).toBe('');
        expect(selectCraftableRecipes(state).find(r => r.recipeId === id)).toMatchObject({ craftable: true, maximumCount: 1 });
        const result = dispatch(state, { type: 'craft', recipeId: id });
        expect(result).toMatchObject({ ok: true, spent: expect.arrayContaining([{ itemId: wood, count: 1 }]) });
        expect(countAccessible(state, state.players[0], wood)).toBe(1);
        expect(state.tools).toContain(id);
        expect(buildPinCards(state)).toHaveLength(0);
      });
    }
  }

  it('prefers driftwood across both containers, then a log, but cannot spend distant cargo', () => {
    const state = newGame();
    standOn(state, 'home_knoll');
    state.bottlesFound.push('bottle_01');
    give(state, 'driftwood', 1, 'cargo');
    give(state, 'log', 1);
    give(state, 'plank', 1);
    const grip = () => buildNotebookPanel(state, undefined, DEFAULT_KEY_BINDINGS).page.recipe!.inputs[1];
    expect(grip().itemId).toBe('driftwood');
    teleport(state, 'cabin_roofs', -100, 805);
    expect(grip().itemId).toBe('log');
    state.players[0].backpack = [];
    expect(grip().name).toBe('Any wood');
    const row = buildCraftingPanel(state).stations[0].recipes.find(r => r.recipeId === 'stone_knife')!;
    expect(row.missingText).toContain('driftwood, log or plank');
    expect(row.craft.enabled).toBe(false);
  });

  it('counts a substitute knife handle for the first haul and still asks for two pieces of driftwood for pitch', () => {
    const state = newGame();
    standOn(state, 'home_knoll');
    run(state, {}, 1);
    give(state, 'stone', 2);
    give(state, 'plank', 1);
    give(state, 'fiber', 4);
    expect(dispatch(state, { type: 'craft', recipeId: 'stone_knife' }).ok).toBe(true);
    expect(state.quests.first_haul.progress).toEqual([1, 4, 1]);
    give(state, 'driftwood', 2);
    run(state, {}, 1);
    expect(state.quests.first_haul.status).toBe('completed');
    expect(state.quests.stop_the_leak.status).toBe('active');
  });

  it('keeps driftwood-specific fuel, rod and frame recipes intact', () => {
    const state = newGame();
    standOn(state, 'home_knoll');
    give(state, 'log', 12); give(state, 'plank', 12);
    for (const id of ['pitch', 'smoked_fish', 'dried_apple', 'charcoal_from_driftwood', 'fishing_rod', 'saw'] as const) {
      const recipe = selectCraftableRecipes(state).find(r => r.recipeId === id)!;
      expect(recipe.missing.items).toContainEqual(RECIPES[id].inputs.find(i => i.itemId === 'driftwood'));
    }
  });
});
