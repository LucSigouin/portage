/** Four canoe parts the main line asks for (feedback 62), and the saves made before it did. */
import { describe, expect, it } from 'vitest';
import { ATTACHMENTS, MAIN_QUESTS, QUESTS } from '../src/data/index.ts';
import type { AttachmentId, QuestId } from '../src/data/index.ts';
import { STEPS_ADDED } from '../src/data/quests.ts';
import { nextStep } from '../src/client/viewmodels/questguide.ts';
import { deserialize, serialize } from '../src/save/index.ts';
import { createDefaultSettings } from '../src/settings/index.ts';
import { selectActiveQuests } from '../src/sim/index.ts';
import type { GameState } from '../src/sim/index.ts';
import { build, give, newGame, run } from './support.ts';

const PARTS: [QuestId, AttachmentId][] = [
  ['ribs_and_rails', 'cargo_rack'], ['steady_now', 'fishing_rig'], ['voices', 'firebox'], ['through_the_narrows', 'canopy'],
];
const stepOf = (questId: QuestId, attachmentId: AttachmentId): number =>
  QUESTS[questId].objectives.findIndex((objective) => objective.type === 'attachment' && objective.attachmentId === attachmentId);

/** A crew on this quest with everything but `attachmentId` done, as a save of before the parts or after. */
function onQuest(questId: QuestId, attachmentId: AttachmentId, before = false): GameState {
  const state = newGame(7);
  for (const quest of MAIN_QUESTS) {
    if (quest.order < QUESTS[questId].order) state.quests[quest.id].status = 'completed';
  }
  const at = stepOf(questId, attachmentId);
  const progress = QUESTS[questId].objectives.map((objective, index) => (index === at ? 0 : 'count' in objective ? objective.count : 1));
  if (before) progress.splice(at, 1);
  state.quests[questId] = { status: 'active', progress };
  state.canoe.hullTier = 3;
  return state;
}

describe.each(PARTS)('%s asks for the %s', (questId, attachmentId) => {
  it('and does not let the crew on without it', () => {
    const state = onQuest(questId, attachmentId);
    run(state, {}, 0.4);
    expect(state.quests[questId].status).toBe('active');
    build(state, attachmentId);
    run(state, {}, 0.4);
    expect(state.quests[questId].status).toBe('completed');
  });

  it('and takes a save made before it did: nothing done is lost, and only the part is still to build', () => {
    const loaded = deserialize(serialize(onQuest(questId, attachmentId, true), 0));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const { state } = loaded;
    run(state, {}, 0.4);
    expect(state.quests[questId].progress).toHaveLength(QUESTS[questId].objectives.length);
    const view = selectActiveQuests(state).find((quest) => quest.questId === questId)!;
    expect(view.objectives.filter((objective) => !objective.done).map((objective) => objective.text))
      .toEqual([QUESTS[questId].objectives[stepOf(questId, attachmentId)]!.text]);
    build(state, attachmentId);
    run(state, {}, 0.4);
    expect(state.quests[questId].status).toBe('completed');
  });

  it('and leaves a quest finished before it did finished, with no part to go back for', () => {
    const old = onQuest(questId, attachmentId, true);
    old.quests[questId].status = 'completed';
    const loaded = deserialize(serialize(old, 0));
    if (!loaded.ok) throw new Error('did not load');
    run(loaded.state, {}, 0.4);
    expect(loaded.state.quests[questId].status).toBe('completed');
    expect(loaded.state.quests[questId].progress[stepOf(questId, attachmentId)]).toBe(1);
    expect(loaded.state.quests[questId].progress).toHaveLength(QUESTS[questId].objectives.length);
  });

  it('and the card says how, once it is the next step', () => {
    const state = onQuest(questId, attachmentId);
    give(state, 'wrench'); // Tink's own gate comes before the parts
    const quest = selectActiveQuests(state).find((entry) => entry.questId === questId)!;
    const step = nextStep(state, 0, quest, createDefaultSettings().controls.keyBindings)!;
    expect([step.build, step.recipe]).toContain(attachmentId === 'fishing_rig' ? 'fishing_rod' : attachmentId === 'canopy' ? 'sailcloth' : attachmentId);
  });

  it('and says where its step went in', () => {
    expect(STEPS_ADDED[questId]).toBe(stepOf(questId, attachmentId));
    expect(ATTACHMENTS[attachmentId].minimumHullTier).toBeLessThanOrEqual(2);
  });
});
