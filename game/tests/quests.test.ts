import { describe, expect, it } from 'vitest';
import { MAIN_QUESTS, NODES_BY_ID, NODE_IDS } from '../src/data/index.ts';
import { JARS_PLACED } from '../src/data/quests.ts';
import { NPCS } from '../src/data/dialogue.ts';
import { ISLANDS_BY_ID, spotPosition } from '../src/data/world.ts';

/**
 * Where Odile stands, asked of the rules. It was written out as Orchard Hill's old middle and radii,
 * (-250 + 0.18 * 72, 705 + 0.22 * 56); the place is seated on the lake country now. The tests stand 1 m south of her, as before.
 */
const odile = spotPosition(ISLANDS_BY_ID[NPCS.odile.islandId], NPCS.odile.spot);
import {
  dispatch, drainEvents, selectActiveQuests, selectCurrentMainQuest, selectInteractable, selectQuestLog,
} from '../src/sim/index.ts';
import type { GameState } from '../src/sim/index.ts';
import {
  build, countIn, floatCanoeAt, give, newGame, run, scavenge, standOn, teleportToCamp, teleportToNode,
} from './support.ts';
import { talkToTom } from './tom-support.ts';

const tracked = (state: GameState) => selectActiveQuests(state)[0];

describe('the main line', () => {
  it('starts on Bail out, tracked, with live objective progress', () => {
    const state = newGame();
    expect(selectCurrentMainQuest(state)).toBe('bail_out');
    expect(tracked(state)).toMatchObject({ questId: 'bail_out', kind: 'main', status: 'active', tracked: true });
    expect(tracked(state).objectives.map((objective) => objective.done)).toEqual([false, false]);
    const events = run(state, { bail: true }, 22);
    expect(tracked(state).objectives.map((objective) => objective.done)).toEqual([true, false]);
    expect(events).toContainEqual({ type: 'quest_advanced', questId: 'bail_out', objectiveIndex: 0, progress: 1, required: 1 });
  });

  it('completes a quest by itself, pays the reward and starts the next', () => {
    const state = newGame();
    state.canoe.waterLevel = 5;
    standOn(state, 'home_knoll');
    const events = run(state, {}, 0.5);
    const types = events.map((event) => event.type);
    expect(types).toContain('quest_completed');
    expect(events).toContainEqual({ type: 'quest_started', questId: 'first_haul' });
    expect(state.quests.bail_out.status).toBe('completed');
    expect(state.quests.first_haul.status).toBe('active');
    expect(state.players[0].trackedQuestIds).toEqual(['first_haul']);
    expect(countIn(state.players[0].backpack, 'berries')).toBe(4);
    expect(countIn(state.players[0].backpack, 'clean_water')).toBe(2);
    expect(state.quests.stop_the_leak.status).toBe('locked');
  });

  it('latches objectives: spending the driftwood does not undo "gather driftwood"', () => {
    const state = newGame();
    state.canoe.waterLevel = 5;
    standOn(state, 'home_knoll');
    give(state, 'driftwood', 3);
    give(state, 'fiber', 4);
    give(state, 'stone', 2);
    run(state, {}, 0.5);
    expect(tracked(state).objectives.map((objective) => objective.progress)).toEqual([3, 4, 0]);
    expect(dispatch(state, { type: 'craft', recipeId: 'stone_knife' }).ok).toBe(true);
    expect(state.quests.first_haul.status).toBe('completed');
    expect(countIn(state.players[0].backpack, 'driftwood')).toBe(2);
    expect(selectCurrentMainQuest(state)).toBe('stop_the_leak');
  });

  it('counts crafting done before the quest that asks for it is given, up to what it asks (Luc\'s list, line 6)', () => {
    const state = newGame();
    standOn(state, 'home_knoll');
    teleportToCamp(state, 'home_knoll');
    give(state, 'spruce_gum', 8);
    give(state, 'driftwood', 6);
    expect(dispatch(state, { type: 'craft', recipeId: 'pitch' }).ok).toBe(true); // before the quest: it counts
    expect(state.quests.stop_the_leak.status).toBe('locked');
    expect(state.quests.stop_the_leak.progress[2]).toBe(1);
    state.quests.bail_out.status = 'completed';
    state.quests.first_haul.status = 'completed';
    state.quests.stop_the_leak.status = 'active';
    expect(dispatch(state, { type: 'craft', recipeId: 'pitch' }).ok).toBe(true);
    expect(state.quests.stop_the_leak.progress[2]).toBe(2);
    expect(dispatch(state, { type: 'craft', recipeId: 'pitch' }).ok).toBe(true);
    expect(state.quests.stop_the_leak.progress[2]).toBe(2);
  });

  it('gates the memory and ends the main line at Dad’s fire', () => {
    const state = newGame();
    for (const quest of MAIN_QUESTS.slice(0, 11)) state.quests[quest.id].status = 'completed';
    state.quests.the_beacon.status = 'active';
    state.canoe.hullTier = 3;
    build(state, 'outrigger_port', 'outrigger_starboard', 'lantern_mast', 'radio');
    // The clicks first: the landing step is Whistle Rock, where they come from (the lore's ending A), then the cairn.
    standOn(state, 'whistle_rock');
    run(state, {}, 0.5);
    expect(state.quests.the_beacon.progress[1]).toBe(1);
    // Then Tom, by the red canoe (BUILD.md 4.12, wave 7): the fire waits for him too.
    expect(state.quests.the_beacon.progress[2]).toBe(0);
    talkToTom(state);
    expect(state.quests.the_beacon.progress[2]).toBe(1);
    standOn(state, 'the_beacon');
    teleportToNode(state, NODE_IDS.beaconLamp);
    run(state, {}, 0.5);
    expect(selectInteractable(state)).toMatchObject({ kind: 'node', nodeId: NODE_IDS.beaconLamp, available: false });
    expect(dispatch(state, { type: 'scavenge' })).toMatchObject({ ok: false, reason: 'quest_not_ready' });
    expect(state.flags.beacon_lit).toBeUndefined();

    // Stock the hull: six stock food and six clean water in the cargo.
    give(state, 'smoked_fish', 4, 'cargo');
    give(state, 'jam', 2, 'cargo');
    give(state, 'clean_water', 6, 'cargo');
    run(state, {}, 0.5);
    expect(state.quests.the_beacon.progress).toEqual([12, 1, 1, 0]);
    const dad = spotPosition(ISLANDS_BY_ID.the_beacon, NPCS.dad.spot);
    expect(dad).toEqual(NODES_BY_ID[NODE_IDS.beaconLamp].position);
    Object.assign(state.players[0].position, { x: dad.x, z: dad.z + 1.2 });
    expect(selectInteractable(state)).toMatchObject({ kind: 'npc', prompt: 'Light Dad’s signal fire' });
    expect(dispatch(state, { type: 'talk', npcId: 'dad' }).ok).toBe(true);
    expect(state.flags.dad_found).toBe(true);
    dispatch(state, { type: 'end_dialogue' });
    const events = drainEvents(state);
    expect(events.map((event) => event.type)).toContain('game_completed');
    expect(state.flags.beacon_lit).toBe(true);
    expect(selectCurrentMainQuest(state)).toBeNull();
    expect(state.quests.the_beacon.status).toBe('completed');
    // Free play: the game goes on.
    floatCanoeAt(state, 0, -1100);
    run(state, { paddle: 1 }, 3);
    expect(state.statistics.fails).toBe(0);
  });
});

describe('side quests', () => {
  it('offers, tracks deliveries live, and pays out on turn-in', () => {
    const state = newGame();
    standOn(state, 'orchard_hill');
    expect(state.quests.odile_windfall.status).toBe('available');
    expect(state.quests.odile_something_sweet.status).toBe('locked');
    expect(dispatch(state, { type: 'accept_quest', questId: 'odile_windfall' })).toMatchObject({ ok: false, reason: 'npc_out_of_reach' });
    state.players[0].position.x = odile.x;
    state.players[0].position.z = odile.z + 1;
    expect(dispatch(state, { type: 'talk', npcId: 'odile' }).ok).toBe(true);
    dispatch(state, { type: 'end_dialogue' });
    expect(dispatch(state, { type: 'accept_quest', questId: 'odile_windfall' }).ok).toBe(true);
    expect(dispatch(state, { type: 'accept_quest', questId: 'odile_windfall' })).toMatchObject({ ok: false, reason: 'quest_not_available' });
    expect(dispatch(state, { type: 'turn_in_quest', questId: 'odile_windfall' })).toMatchObject({ ok: false, reason: 'quest_not_ready' });

    give(state, 'apple', 6);
    run(state, {}, 0.5);
    expect(state.quests.odile_windfall.status).toBe('ready');
    expect(dispatch(state, { type: 'eat', itemId: 'apple' }).ok).toBe(true);
    run(state, {}, 0.5);
    expect(state.quests.odile_windfall.status).toBe('active'); // one short again
    give(state, 'apple', 1);

    const result = dispatch(state, { type: 'turn_in_quest', questId: 'odile_windfall' });
    expect(result.ok).toBe(true);
    expect(countIn(state.players[0].backpack, 'apple')).toBe(0);
    expect(countIn(state.players[0].backpack, 'seeds')).toBe(4);
    expect(countIn(state.players[0].backpack, 'glass_jar')).toBe(2);
    expect(state.quests.odile_windfall.status).toBe('completed');
    expect(state.quests.odile_something_sweet.status).toBe('available');
    expect(state.quests.odile_garden_afloat.status).toBe('available');
  });

  it('keeps the collection quests out of the log until the first find', () => {
    const state = newGame();
    expect(selectQuestLog(state).map((quest) => quest.questId)).not.toContain('ten_bottles');
    standOn(state, 'home_knoll');
    teleportToNode(state, 'home_knoll.bottle');
    const events = scavenge(state);
    // The finder is on the event: they get the jar's card, the rest of a crew a note (`viewmodels/notebook.ts`).
    expect(events).toContainEqual({ type: 'bottle_found', bottleId: 'bottle_01', playerId: 0 });
    expect(state.bottlesFound).toEqual(['bottle_01']);
    const entry = selectQuestLog(state).find((quest) => quest.questId === 'ten_bottles')!;
    expect(entry.objectives[0]).toMatchObject({ progress: 1, required: JARS_PLACED, done: false });
  });

  it('holds rewards that do not fit until they are claimed', () => {
    const state = newGame();
    state.canoe.waterLevel = 5;
    for (let slot = 0; slot < 8; slot += 1) give(state, 'stone', 20);
    for (let slot = 0; slot < 8; slot += 1) give(state, 'clay', 20, 'cargo');
    standOn(state, 'home_knoll');
    const events = run(state, {}, 0.5);
    expect(events.map((event) => event.type)).toContain('rewards_pending');
    expect(state.pendingRewards).toEqual([{ itemId: 'berries', count: 4 }, { itemId: 'clean_water', count: 2 }]);
    expect(dispatch(state, { type: 'claim_rewards' })).toMatchObject({ ok: false, reason: 'inventory_full' });
    dispatch(state, { type: 'discard', from: 'backpack', itemId: 'stone', count: 40 });
    expect(dispatch(state, { type: 'claim_rewards' }).ok).toBe(true);
    expect(state.pendingRewards).toEqual([]);
    expect(dispatch(state, { type: 'claim_rewards' })).toMatchObject({ ok: false, reason: 'nothing_to_claim' });
  });

  it('lets the tracker follow any quest', () => {
    const state = newGame();
    standOn(state, 'orchard_hill');
    state.players[0].position.x = odile.x;
    state.players[0].position.z = odile.z + 1;
    expect(dispatch(state, { type: 'talk', npcId: 'odile' }).ok).toBe(true);
    dispatch(state, { type: 'end_dialogue' });
    dispatch(state, { type: 'accept_quest', questId: 'odile_windfall' });
    // Taking a quest puts it on the card, after the main line (the card holds three).
    expect(state.players[0].trackedQuestIds).toEqual(['bail_out', 'odile_windfall']);
    expect(dispatch(state, { type: 'track_quest', questId: 'odile_windfall' }).ok).toBe(true);
    expect(dispatch(state, { type: 'track_quest', questId: 'bail_out', tracked: false }).ok).toBe(true);
    expect(tracked(state).questId).toBe('odile_windfall');
    expect(dispatch(state, { type: 'track_quest', questId: null }).ok).toBe(true);
    expect(selectActiveQuests(state).every((quest) => !quest.tracked)).toBe(true);
  });
});
