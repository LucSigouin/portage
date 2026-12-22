import { QUESTS } from '../../data/quests.ts';
import type { QuestId } from '../../data/types.ts';
import type { GameEvent } from '../../sim/index.ts';
import type { QuestTrackerModel } from './types.ts';

interface Completion {
  name: string;
  index: number;
  previous?: QuestTrackerModel;
}

export interface QuestChange {
  completed?: Completion;
  /** Positions in this frame's tracker list, in the player's chosen order. */
  arriving: number[];
  reveal: number;
  seconds: number;
  still: boolean;
}

export const QUEST_FOLD = 1.15;
export const QUEST_OVERLAP = .34;
const REVEAL = 1.55;

/** Only the paper waits. The compass and the rest of the HUD follow the live quests. */
export class QuestChanges {
  private previous: QuestTrackerModel[] = [];
  private completed: Completion[] = [];
  private started = new Set<QuestId>();
  private seconds = 0;

  add(events: readonly GameEvent[]): void {
    for (const event of events) {
      if (event.type === 'quest_completed') {
        const index = this.previous.findIndex(row => row.questId === event.questId);
        this.completed.push({ name: QUESTS[event.questId].name, index: Math.max(0, index), previous: this.previous[index] });
        this.started.delete(event.questId);
        if (this.completed.length === 1) this.seconds = 0;
      } else if (event.type === 'quest_started') {
        this.started.add(event.questId);
        if (!this.completed.length) this.seconds = 0;
      }
    }
  }

  update(rows: QuestTrackerModel[], dt: number, still: boolean): QuestChange | undefined {
    this.previous = rows;
    if (!this.completed.length && !this.started.size) return;
    for (const id of this.started) {
      if (!rows.some(row => row.questId === id)) this.started.delete(id);
    }
    this.seconds += Math.min(dt, .1);
    // A single action may finish several quests. Show each seal, then reveal only live rows.
    if (this.completed.length && this.seconds >= QUEST_FOLD + QUEST_OVERLAP) {
      this.completed.shift();
      this.seconds = this.completed.length || still ? 0 : this.seconds - QUEST_FOLD;
    }
    if (!this.completed.length && this.seconds >= REVEAL) this.started.clear();
    if (!this.completed.length && !this.started.size) return;
    const seconds = still ? 1 : this.seconds;
    const reveal = this.completed.length > 1 ? -1 : seconds - (this.completed.length ? QUEST_FOLD : 0);
    const arriving = rows.flatMap((row, index) => this.started.has(row.questId) ? [index] : []);
    return { completed: this.completed[0], arriving, seconds, reveal, still };
  }
}
