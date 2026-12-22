import { describe, expect, it } from 'vitest';
import { ISLANDS_BY_ID, NPCS, QUEST_LIST, spotPosition } from '../src/data/index.ts';
import type { NpcId } from '../src/data/index.ts';
import { deserialize, serialize } from '../src/save/index.ts';
import { dispatch, selectActiveQuests, selectQuestLog } from '../src/sim/index.ts';
import type { GameState } from '../src/sim/index.ts';
import { updateQuests } from '../src/sim/quests.ts';
import { give, newGame, teleport } from './support.ts';

function visit(state: GameState, id: NpcId) {
  const npc = NPCS[id];
  const spot = spotPosition(ISLANDS_BY_ID[npc.islandId], npc.spot);
  teleport(state, npc.islandId, spot.x + 1, spot.z);
}
const offers = (s: GameState, player = 0) => selectQuestLog(s, player).filter(q => q.status === 'available').map(q => q.questId);

describe('shared quest discoveries', () => {
  for (const quest of QUEST_LIST.filter(q => q.giver)) {
    it(`reveals ${quest.name} through conversation, never through proximity or a direct command`, () => {
      const state = newGame(7, { crew: 2 });
      const npcId = quest.giver!;
      for (const id of quest.requiresQuests) state.quests[id].status = 'completed';
      visit(state, npcId);
      updateQuests(state);
      expect(state.quests[quest.id].status).toBe('available');
      expect(offers(state)).toEqual([]);
      expect(dispatch(state, { type: 'accept_quest', questId: quest.id }).ok).toBe(false);
      expect(dispatch(state, { type: 'talk', npcId }).ok).toBe(true);
      expect(dispatch(state, { type: 'end_dialogue' }).ok).toBe(true);
      expect(offers(state, 1)).toContain(quest.id);
      const saved = deserialize(serialize(state, 12));
      if (!saved.ok) throw Error(saved.reason);
      expect(offers(saved.state)).toContain(quest.id);
      expect(selectActiveQuests(state).some(q => q.questId === quest.id)).toBe(false);
      expect(dispatch(state, { type: 'track_quest', questId: quest.id }).ok).toBe(false);
    });
  }
  it('holds back later offers until the crew speaks to the giver when eligible', () => {
    const s = newGame();
    visit(s, 'wren');
    dispatch(s, { type: 'talk', npcId: 'wren' });
    dispatch(s, { type: 'end_dialogue' });
    s.quests.the_bellkeeper.status = 'completed';
    updateQuests(s);
    expect(offers(s)).toEqual([]);
    dispatch(s, { type: 'talk', npcId: 'wren' });
    expect(offers(s)).toEqual(['wren_bell_rope']);
  });
  it('reveals follow-ups during the same conversation and never grants a perk twice', () => {
    const s = newGame();
    visit(s, 'odile');
    dispatch(s, { type: 'talk', npcId: 'odile' });
    expect(offers(s)).toEqual(['odile_windfall']);
    give(s, 'apple', 6);
    dispatch(s, { type: 'accept_quest', questId: 'odile_windfall' });
    expect(dispatch(s, { type: 'turn_in_quest', questId: 'odile_windfall' }).ok).toBe(true);
    expect(dispatch(s, { type: 'turn_in_quest', questId: 'odile_windfall' }).ok).toBe(false);
    expect(offers(s)).toEqual(['odile_something_sweet', 'odile_garden_afloat']);
  });
  it('prevents hidden collections from occupying a tracking slot before discovery', () => {
    const s = newGame();
    expect(dispatch(s, { type: 'track_quest', questId: 'ten_bottles' }).ok).toBe(false);
    s.bottlesFound.push('bottle_01');
    updateQuests(s);
    expect(dispatch(s, { type: 'track_quest', questId: 'ten_bottles' }).ok).toBe(true);
  });
});
