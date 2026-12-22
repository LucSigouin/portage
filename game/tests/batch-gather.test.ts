import { describe, expect, it } from 'vitest';
import { deserialize, serialize } from '../src/save/index.ts';
import { dispatch, selectCurrentMainQuest } from '../src/sim/index.ts';
import { questHolding } from '../src/sim/inventory.ts';
import { countIn, give, newGame, run, standOn, teleportToCamp } from './support.ts';

describe('gathering in batches at First Fire', () => {
  it('counts the lashings and handle already used in the knife without awarding the rest', () => {
    const state = newGame();
    standOn(state, 'home_knoll');
    give(state, 'stone', 2);
    give(state, 'driftwood');
    give(state, 'fiber', 2);
    run(state, {}, .5);
    expect(dispatch(state, { type: 'craft', recipeId: 'stone_knife' }).ok).toBe(true);
    const quest = state.quests.first_haul;
    run(state, {}, .5);
    expect(quest.progress).toEqual([1, 2, 1]);
    give(state, 'driftwood', 2, 'cargo');
    give(state, 'fiber');
    run(state, {}, .5);
    expect(quest.progress).toEqual([3, 3, 1]);
    expect(quest.status).toBe('active');
    give(state, 'fiber');
    run(state, {}, .5);
    expect(quest.status).toBe('completed');
    expect(selectCurrentMainQuest(state)).toBe('stop_the_leak');
  });

  it('can scrape and cook one batch at a time, even if the first batch was cooked early', () => {
    const state = newGame();
    standOn(state, 'home_knoll');
    teleportToCamp(state, 'home_knoll');
    const leak = state.quests.stop_the_leak;
    give(state, 'spruce_gum', 3);
    give(state, 'driftwood', 2);
    expect(dispatch(state, { type: 'craft', recipeId: 'pitch' }).ok).toBe(true);
    expect(leak.status).toBe('locked');
    expect(leak.progress).toEqual([3, 0, 1, 0]);
    // Merely checking the quest, even after a failed craft, cannot double-count resin.
    expect(dispatch(state, { type: 'craft', recipeId: 'pitch' }).ok).toBe(false);
    run(state, {}, .5);
    expect(leak.progress).toEqual([3, 0, 1, 0]);
    give(state, 'stone', 2);
    give(state, 'driftwood', 3);
    give(state, 'fiber', 4);
    expect(dispatch(state, { type: 'craft', recipeId: 'stone_knife' }).ok).toBe(true);
    expect(leak.status).toBe('active');
    give(state, 'spruce_gum', 2);
    run(state, {}, .5);
    expect(leak.progress).toEqual([4, 0, 1, 0]);
    expect(questHolding(state, 'spruce_gum', 1)).toBeNull();
    expect(questHolding(state, 'spruce_gum', 2)).toBe('stop_the_leak');
    expect(dispatch(state, { type: 'craft', recipeId: 'pitch' }).ok).toBe(true);
    give(state, 'birch_bark', 3);
    standOn(state, 'home_knoll');
    run(state, {}, .5);
    expect(leak.progress).toEqual([4, 3, 2, 0]);
    expect(dispatch(state, { type: 'upgrade_hull' }).ok).toBe(true);
    expect(countIn(state.players[0].backpack, 'spruce_gum')).toBe(1);
    expect(countIn(state.players[0].backpack, 'pitch')).toBe(0);
    expect(leak.status).toBe('completed');
    expect(selectCurrentMainQuest(state)).toBe('something_to_eat');
  });

  it('recovers a save stuck at three gum after both batches have gone into the hull', () => {
    const old = newGame();
    standOn(old, 'home_knoll');
    old.quests.bail_out.status = 'completed';
    old.quests.first_haul.status = 'completed';
    old.quests.stop_the_leak = { status: 'active', progress: [3, 3, 2, 1] };
    old.players[0].trackedQuestIds = ['stop_the_leak'];
    old.canoe.hullTier = 1;
    const loaded = deserialize(serialize(old, 0));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const state = loaded.state;
    run(state, {}, 1);
    expect(selectCurrentMainQuest(state)).toBe('something_to_eat');
    expect(state.players[0].trackedQuestIds).toEqual(['something_to_eat']);
    expect(state.quests.stop_the_leak.progress).toEqual([4, 3, 2, 1]);
    expect(countIn(state.players[0].backpack, 'cooked_fish')).toBe(1);
    const again = deserialize(serialize(state, 1));
    expect(again.ok).toBe(true);
    if (!again.ok) return;
    run(again.state, {}, 1);
    expect(countIn(again.state.players[0].backpack, 'cooked_fish')).toBe(1);
  });
});

