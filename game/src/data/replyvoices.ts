/**
 * The player's own answers in a talk, read out loud (feedback 65).
 *
 * The same words share a recording wherever they are said. Its name comes from the first occurrence in the
 * dialogue tree, using the survivor, page and option number. The lore tests check the script and MP3 together.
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

/** Josh voices every scripted reply, just as he does the player's notes in Tom's jars. */
export const RECORDED_REPLIES: ReadonlySet<string> = new Set(ids.values());

export function replyRecording(text: string, recorded: ReadonlySet<string> = RECORDED_REPLIES): string | null {
  const id = ids.get(text);
  return id && recorded.has(id) ? id : null;
}
