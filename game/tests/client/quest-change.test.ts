import { describe, expect, it } from 'vitest';
import { QuestChanges } from '../../src/client/viewmodels/quest-change.ts';
import type { QuestTrackerModel } from '../../src/client/contracts.ts';
import { QUESTS } from '../../src/data/quests.ts';

const row = (questId: QuestTrackerModel['questId']): QuestTrackerModel => ({
  questId, name: QUESTS[questId].name, kind: QUESTS[questId].kind, ready: false, tip: '', logKey: '', objectives: [],
});
const first = row('first_haul');
const next = row('stop_the_leak');
const side = row('odile_windfall');

describe('quest changes on the field notes', () => {
  it('does not celebrate a load, progress, a hand-in becoming ready, or a change of tracking', () => {
    const changes = new QuestChanges();
    expect(changes.update([first, side], .1, false)).toBeUndefined();
    changes.add([{ type: 'quest_ready', questId: side.questId }]);
    expect(changes.update([first, { ...side, ready: true }], .1, false)).toBeUndefined();
    expect(changes.update([side], .1, false)).toBeUndefined();
  });

  it('keeps the outgoing slot and waits for the notes to be visible before showing the next quest', () => {
    const changes = new QuestChanges();
    changes.update([side, first], .1, false);
    changes.add([{ type: 'quest_completed', questId: first.questId }, { type: 'quest_started', questId: next.questId }]);
    const rows = [side, next];
    for (let i = 0; i < 100; i++) changes.update(rows, 0, false);
    expect(changes.update(rows, 0, false)).toMatchObject({
      seconds: 0, completed: { index: 1, previous: first }, arriving: [1],
    });
    for (let i = 0; i < 16; i++) changes.update(rows, .1, false);
    const change = changes.update(rows, 0, false)!;
    expect(change.completed).toBeUndefined();
    expect(change.reveal).toBeGreaterThan(0);
    for (let i = 0; i < 13; i++) changes.update(rows, .1, false);
    expect(changes.update(rows, 0, false)).toBeUndefined();
  });

  it('shows consecutive completions once each, skipping the reveal of a quest already finished', () => {
    const changes = new QuestChanges();
    changes.update([first], .1, false);
    changes.add([
      { type: 'quest_completed', questId: first.questId }, { type: 'quest_started', questId: next.questId },
      { type: 'quest_completed', questId: next.questId }, { type: 'quest_started', questId: 'something_to_eat' },
    ]);
    const rows = [row('something_to_eat')];
    const frames = Array.from({ length: 50 }, () => changes.update(rows, .1, true));
    const names = frames.map(frame => frame?.completed?.name);
    expect(names.filter((name, i) => !i || name !== names[i - 1])).toEqual([first.name, next.name, undefined]);
    for (const frame of frames) {
      if (!frame) continue;
      expect(frame.arriving).toEqual([0]);
      expect(frame.seconds).toBe(1);
      expect(frame.reveal >= 0).toBe(!frame.completed);
    }
    expect(frames.at(-1)).toBeUndefined();
  });

  it('reveals accepted side quests only on the cards that track them', () => {
    const changes = new QuestChanges();
    changes.add([{ type: 'quest_started', questId: side.questId }]);
    expect(changes.update([first, side], .1, false)?.arriving).toEqual([1]);
    expect(changes.update([first], .1, false)).toBeUndefined();
  });
});
