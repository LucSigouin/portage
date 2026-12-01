/**
 * The words a quest ends on. "Quest complete: <name>", and, for a quest with a closing line (`QUEST_CLOSING_LINES` in
 * `data/quests.ts`, BUILD.md section 10), that line after it: the toast when it is done, and the done card in the log.
 * No quest has one yet; "Dad's envelope" is the first, with the side lakes.
 */
import { QUESTS, QUEST_CLOSING_LINES } from '../../data/quests.ts';
import type { QuestId } from '../../data/types.ts';

/** The line a quest closes on, or null when it has none. */
export function closingLineOf(questId: QuestId): string | null {
  return QUEST_CLOSING_LINES[questId] ?? null;
}

/** The toast when a quest is done. */
export function questCompleteText(questId: QuestId): string {
  const closing = closingLineOf(questId);
  const done = `Quest complete: ${QUESTS[questId].name}`;
  return closing === null ? done : `${done}. ${closing}`;
}

/** What a quest's card says under its name: its words, and once done, the line it closes on. */
export function questCardText(questId: QuestId, description: string, completed: boolean): string {
  const closing = completed ? closingLineOf(questId) : null;
  return closing === null ? description : `${description} ${closing}`;
}
