import { describe, expect, it } from 'vitest';
import { QUEST_LIST, RECIPES, TUNING } from '../src/data/index.ts';
import { buildCraftingPanel, buildQuestLogPanel, toastForEvent, toastsForPlayer } from '../src/client/viewmodels/index.ts';
import { deserialize, serialize } from '../src/save/index.ts';
import { dispatch, drainEvents, selectCanoeStats, selectCraftableRecipes, selectInventory } from '../src/sim/index.ts';
import { applyCapsize, updatePassiveAttachments, updateSurvival } from '../src/sim/survival.ts';
import { build, countIn, give, newGame, run, standOn } from './support.ts';

describe('lasting rewards on a shared trip', () => {
  it('lists each of the fifteen perks in the completed journal and the hand-in notice', () => {
    const state = newGame();
    const side = QUEST_LIST.filter(q => q.kind === 'side');
    expect(side).toHaveLength(15);
    for (const q of side) state.quests[q.id].status = 'completed';
    const panel = buildQuestLogPanel(state);
    expect(panel.leads).toEqual([]);
    const done = panel.groups.find(group => group.heading === 'Done')!.quests;
    expect(done).toHaveLength(15);
    for (const q of done) {
      expect(q.perk.length).toBeGreaterThan(8);
      expect(toastForEvent({ type: 'quest_completed', questId: q.questId }, state)?.text).toContain(q.perk);
    }
  });

  it('gives extra room once per upgrade to every seat on existing trips', () => {
    const s = newGame(5, { crew: 2 });
    expect(selectInventory(s, 1).cargoSlots).toBe(8);
    for (const [id, n] of [['odile_windfall', 10], ['dads_spot_3', 12], ['tink_heavy_lifting', 16]] as const) {
      s.quests[id].status = 'completed';
      expect(selectCanoeStats(s).cargoSlots).toBe(n);
      expect(selectInventory(s, 1).cargoSlots).toBe(n);
    }
    const result = deserialize(serialize(s, 1));
    if (!result.ok) throw Error(result.reason);
    expect(selectCanoeStats(result.state).cargoSlots).toBe(16);
  });

  for (const [quest, recipeId, part, amount] of [
    ['odile_something_sweet', 'jam', 'fire', 2], ['tink_hot_work', 'hardware', 'forge', 4],
    ['full_rack', 'smoked_fish', 'smoker', 2], ['full_rack', 'dried_apple', 'smoker', 2],
  ] as const) {
    it(`doubles ${recipeId} in the menu, in the hold, and on the receipt`, () => {
      const s = newGame();
      standOn(s, 'home_knoll');
      s.camp.push({owner:0, station:part, islandId:'home_knoll', position:{...s.players[0].position}, heading:0});
      s.quests[quest].status = 'completed';
      for (const cost of RECIPES[recipeId].inputs) give(s, cost.itemId, cost.count * 2);
      const panel = buildCraftingPanel(s, 0, undefined, part);
      const row = panel.stations[0].recipes.find(r => r.recipeId === recipeId)!;
      expect(row.outputText).toBe('× ' + amount);
      expect(dispatch(s, { type: 'craft', recipeId, count: 2 })).toMatchObject({ ok: true, gained: [{ itemId: recipeId, count: amount * 2 }] });
      expect(countIn(s.players[0].backpack, recipeId)).toBe(amount * 2);
      const messages = toastsForPlayer(drainEvents(s), s, 0).filter(t => t.itemId === recipeId);
      expect(messages).toHaveLength(1);
      expect(messages[0].text).toContain('Made ' + amount * 2);
    });
  }

  it('applies the smoking bonus from the next batch and reports the original batch accurately', () => {
    const s = newGame();
    standOn(s, 'home_knoll');
    s.camp.push({owner:0, station:'smoker', islandId:'home_knoll', position:{...s.players[0].position}, heading:0});
    s.statistics.smokedCount = 7;
    give(s, 'raw_fish', 2);
    give(s, 'driftwood', 2);
    expect(dispatch(s, { type: 'craft', recipeId: 'smoked_fish' }).ok).toBe(true);
    expect(s.quests.full_rack.status).toBe('completed');
    expect(toastsForPlayer(drainEvents(s), s, 0).some(t => t.text.includes('Made 1 x Smoked fish'))).toBe(true);
    expect(dispatch(s, { type: 'craft', recipeId: 'smoked_fish' }).ok).toBe(true);
    expect(countIn(s.players[0].backpack, 'smoked_fish')).toBe(3);
  });

  it('checks the extra output fits before spending ingredients', () => {
    const s = newGame();
    build(s, 'firebox');
    s.quests.odile_something_sweet.status = 'completed';
    give(s, 'jam', 98);
    give(s, 'berries', 5);
    give(s, 'glass_jar', 2);
    while (s.players[0].backpack.length < selectInventory(s).backpackSlots) give(s, 'clay', 99);
    while (s.canoe.cargo.length < selectInventory(s).cargoSlots) give(s, 'stone', 99, 'cargo');
    expect(selectCraftableRecipes(s).find(r => r.recipeId === 'jam')).toMatchObject({ maximumCount: 0, needsSpace: true });
    expect(dispatch(s, { type: 'craft', recipeId: 'jam' })).toMatchObject({ ok: false, reason: 'inventory_full' });
    expect(countIn(s.players[0].backpack, 'berries')).toBe(5);
  });

  it('harvests twice as much and halves the waits for fish and rain', () => {
    const s = newGame();
    standOn(s, 'home_knoll');
    build(s, 'rain_catcher', 'planter', 'fishing_rig');
    s.weather.kind = 'rain';
    for (const id of ['odile_garden_afloat', 'dads_spot_1', 'dads_spot_2'] as const) s.quests[id].status = 'completed';
    s.time = TUNING.time.dawnHour * TUNING.time.hourSeconds;
    updatePassiveAttachments(s, TUNING.canoe.rainCatcherSecondsPerWater / 2, s.time - 1);
    expect(countIn(s.canoe.cargo, 'clean_water')).toBe(1);
    expect(countIn(s.canoe.cargo, 'berries')).toBe(6);
    expect(countIn(s.canoe.cargo, 'cattail_root')).toBe(4);
    expect(s.canoe.fishProgress).toBeCloseTo(.25);
  });

  it('increases actual sailing and paddling speed along with their displayed limits', () => {
    const sail = newGame(), paddle = newGame();
    for (const s of [sail, paddle]) {
      s.canoe.waterLevel = 0;
      s.canoe.hullTier = 1;
      s.quests.wren_bell_rope.status = s.quests.dads_spot_4.status = 'completed';
    }
    build(sail, 'mast_sail');
    sail.canoe.sailRaised = true;
    sail.weather.windDirection = sail.canoe.heading;
    sail.weather.windSpeed = sail.weather.windTarget = 10;
    run(sail, {}, 5);
    run(paddle, { paddle: 1 }, 4);
    expect(selectCanoeStats(sail).sailMaximumSpeed).toBe(9);
    expect(sail.canoe.speed).toBeCloseTo(9, 1);
    expect(selectCanoeStats(paddle).paddleSpeed).toBeCloseTo(3.68);
    expect(paddle.canoe.speed).toBeCloseTo(3.68, 1);
  });

  it('reduces the actual cost of effort, exposure at night and storms, independently', () => {
    const s = newGame();
    const p = s.players[0];
    p.hunger = p.thirst = 60;
    p.exerting = true;
    s.time = 23 * TUNING.time.hourSeconds;
    s.weather.stormLevel = 1;
    const cost = () => {
      p.energy = 80;
      updateSurvival(s, p, { moving: true }, 1);
      return 80 - p.energy;
    };
    expect(cost()).toBeCloseTo(1.25);
    s.quests.dads_envelope.status = 'completed';
    expect(cost()).toBeCloseTo(1);
    s.quests.dads_spot_5.status = 'completed';
    expect(cost()).toBeCloseTo(.95);
    s.quests.ten_bottles.status = 'completed';
    expect(cost()).toBeCloseTo(.875);
  });

  it('secures three quarters of each stack on a capsize after all four loads', () => {
    const s = newGame();
    s.quests.every_last_one.status = 'completed';
    give(s, 'rope', 12, 'cargo');
    applyCapsize(s);
    expect(countIn(s.canoe.cargo, 'rope')).toBe(9);
  });
});
