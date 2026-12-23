/**
 * What is read out loud, to whom, and in what order (feedback 65 and 66). Pure: the audio element is
 * `interface/tripReading.ts`'s.
 *
 * The whole crew hears every line: a jar somebody opens, everything said in a talk, a quest that begins or ends. Each
 * screen plays its own copy of the recording, so pausing and muting are each player's own.
 *
 * Who goes first: what this player does themselves cuts in. A crewmate's line, and a quest, wait for the one playing.
 * Inside one talk the order is the talk's: the answer first, then what is said to it, and moving on cuts the line before.
 */
import { noteOf } from '../data/bottles.ts';
import { NPCS } from '../data/index.ts';
import { replyRecording } from '../data/replyvoices.ts';
import { questWords } from '../sim/index.ts';
import type { GameEvent, GameState, PlayerId } from '../sim/index.ts';
import { QUEST_CLOSING_LINES, QUESTS } from '../data/quests.ts';
import { crewName } from './viewmodels/hud.ts';

export type VoiceKind = 'jar' | 'npc' | 'reply' | 'quest';

export interface VoiceLine {
  kind: VoiceKind;
  /** The recording's name. A quest gives its words instead (`words`): the words on its card choose the recording. */
  id: string | null;
  words?: string;
  /** The voice card's first line: "Odile", "Jar: Whiskeyjack". */
  title: string;
  /** Its second, in a crew: who opened it or who is talking. Empty alone, and for a quest. */
  note: string;
  /** True when this screen's player did it. */
  own: boolean;
  /** Whose talk it belongs to. */
  talk?: PlayerId;
}

/** The lines a frame's events ask for, in the order they happened. */
export function voiceLines(state: GameState, events: readonly GameEvent[], localPlayerId: PlayerId): VoiceLine[] {
  const lines: VoiceLine[] = [];
  const crew = state.players.length > 1;
  const who = (id: PlayerId | undefined, theirs: (name: string) => string): string =>
    !crew || id === undefined ? '' : id === localPlayerId ? 'The whole crew hears this' : theirs(crewName(state, id));
  for (const event of events) {
    const own = event.playerId === undefined || event.playerId === localPlayerId;
    if (event.type === 'bottle_found') {
      lines.push({ kind: 'jar', id: event.bottleId, title: `Tom’s jar: ${noteOf(event.bottleId).name}`, note: who(event.playerId, (name) => `${name} found it`), own });
    } else if (event.type === 'spoken') {
      const npc = NPCS[event.npcId];
      const node = npc.nodes[event.nodeId];
      if (!node) continue;
      const talk = event.playerId ?? 0;
      if (event.optionIndex === undefined) {
        lines.push({ kind: 'npc', id: `${npc.id}_${node.id}`, title: npc.name, note: who(talk, (name) => `Talking with ${name}`), own, talk });
        continue;
      }
      const option = node.options[event.optionIndex];
      const id = option ? replyRecording(option.text) : null;
      if (id) lines.push({ kind: 'reply', id, title: own ? 'You' : crewName(state, talk), note: `To ${npc.name}`, own, talk });
    } else if (event.type === 'quest_started' && event.questId !== 'bail_out' && state.quests[event.questId].status !== 'completed') {
      // The opening quest belongs to First Light. A chain can also skip straight through a quest whose objectives the
      // crew already met.
      lines.push({ kind: 'quest', id: null, words: questWords(state, event.questId).description, title: QUESTS[event.questId].name, note: 'New quest', own });
    } else if (event.type === 'quest_completed' && QUEST_CLOSING_LINES[event.questId]) {
      const words = `${questWords(state, event.questId).description} ${QUEST_CLOSING_LINES[event.questId]!}`;
      lines.push({ kind: 'quest', id: null, words, title: QUESTS[event.questId].name, note: 'Quest done', own });
    }
  }
  // A quest waits its turn behind what was said in the same moment.
  return [...lines.filter((line) => line.kind !== 'quest'), ...lines.filter((line) => line.kind === 'quest')];
}

/** The most lines that wait. Past it the oldest is dropped: it is in the notebook or the log. */
export const VOICES_WAITING = 3;

/** What happens to a new line: it starts now (cutting the one playing), waits, or neither. */
export function admitVoice<Line extends VoiceLine>(current: Line | null, waiting: readonly Line[], line: Line): { now: boolean; waiting: Line[] } {
  const same = (other: Line): boolean => other.kind === line.kind && other.id === line.id && other.words === line.words;
  if (current && same(current)) return { now: false, waiting: [...waiting] };
  // A reply and the following page can both be waiting behind someone else's reading.
  // A new choice supersedes both, but a new page only replaces the previous page.
  let queue = waiting.filter((other) => {
    if (same(other)) return false;
    if (line.talk === undefined || other.talk !== line.talk) return true;
    return other.kind === 'reply' && line.kind === 'npc';
  });
  // One new quest is worth hearing at a time, the last.
  if (line.kind === 'quest') queue = queue.filter((other) => other.kind !== 'quest');
  if (!current) return { now: true, waiting: queue };
  if (line.talk !== undefined && current.talk === line.talk) {
    if (current.kind === 'reply' && line.kind === 'npc') return { now: false, waiting: [line, ...queue].slice(0, VOICES_WAITING) };
    return { now: true, waiting: queue };
  }
  if (line.kind === 'quest' ? current.kind === 'quest' : line.own) return { now: true, waiting: queue };
  return { now: false, waiting: [...queue, line].slice(-VOICES_WAITING) };
}
