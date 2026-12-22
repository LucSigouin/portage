/**
 * The player's own answers in a talk, read out loud (feedback 65).
 *
 * The same words have one recording wherever they are said. Its name is the first place they are found: survivor,
 * page, and which answer on the page. `RECORDED_REPLIES` lists the ones whose file is in `public/lore/`: an answer
 * that is not there is passed over in silence, and the survivor's next line starts at once.
 */
import { NPCS } from './dialogue.ts';

export interface ReplyLine { id: string; text: string }

/** Every answer in the game, once each, in the order the talks hold them. */
export const REPLY_LINES: readonly ReplyLine[] = (() => {
  const seen = new Set<string>();
  const lines: ReplyLine[] = [];
  for (const npc of Object.values(NPCS)) {
    for (const node of Object.values(npc.nodes)) {
      node.options.forEach((option, index) => {
        if (seen.has(option.text)) return;
        seen.add(option.text);
        lines.push({ id: `reply_${npc.id}_${node.id}_${index + 1}`, text: option.text });
      });
    }
  }
  return lines;
})();

const ids = new Map(REPLY_LINES.map((line) => [line.text, line.id]));

/** The answers with a recording. None yet: the words to record are in `docs/lore/replies-to-record.md`. */
export const RECORDED_REPLIES: ReadonlySet<string> = new Set<string>([]);

export function replyRecording(text: string, recorded: ReadonlySet<string> = RECORDED_REPLIES): string | null {
  const id = ids.get(text);
  return id && recorded.has(id) ? id : null;
}
