import { NPCS } from '../data/dialogue.ts';
import { fillPlaceWords, placeWordsOf, QUEST_CLOSING_LINES, QUEST_LIST, QUEST_WORDS } from '../data/quests.ts';
import { h } from './dom.ts';
import type { ViewNode } from './dom.ts';

// The displayed words choose the recording. Even the two places on the final
// card are discovered independently, so all four versions need their own take.
const lines = new Map<string, string>();
for (const npc of Object.values(NPCS)) {
  for (const line of Object.values(npc.nodes)) lines.set(line.text, npc.id + '_' + line.id);
}
for (const { id } of QUEST_LIST) {
  const script = QUEST_WORDS[id].description;
  const places = placeWordsOf(script).length;
  const versions: string[] = [];
  for (let mask = 0; mask < 2 ** places; mask++) {
    let bit = places;
    versions.push(fillPlaceWords(script, () => Boolean(mask & (1 << --bit))));
  }
  const closing = QUEST_CLOSING_LINES[id];
  if (closing) versions.push(versions[0] + ' ' + closing);
  versions.forEach((words, i) => lines.set(words, 'quest_' + id + (i ? '_' + i : '')));
}

export function recordingFor(text: string): string | undefined {
  return lines.get(text);
}

export function lineReading(text: string, title: string, compact = false): ViewNode | null {
  const id = recordingFor(text);
  return id ? readingButton(id, title, compact) : null;
}

/** A player action local to this screen. No simulation command or automatic playback. */
export function readingButton(id: string, title: string, compact = false): ViewNode {
  const tom = id === 'trip_plan';
  const name = tom ? 'Hear Tom read ' + title : 'Listen to ' + title + (id.startsWith('bottle_') ? ' and your reply' : '');
  return h('button.iw-trip-listen', {
    key: 'read-' + id, type: 'button', 'data-trip-reading': id, 'data-reading-name': name,
    class: compact ? 'iw-listen-compact' : '', 'aria-label': name, title: name,
  }, h('i.iw-i', {
    'aria-hidden': 'true',
    html: `<svg viewBox="0 0 44 44" fill="currentColor">
      <path d="M22 2C47 2 50 42 21 42C-4 41 -5 4 23 2" fill="none" stroke="currentColor" stroke-width="2"/>
      <circle cx="22" cy="22" r="20" pathLength="100" transform="rotate(-90 22 22)"/>
      <path class="iw-trip-play" d="M17 13L31 21.6 17 31 16.3 22Z"/>
      <path class="iw-trip-pause" d="M15 14L20 13 19.7 30 15.3 30ZM24 13.2L28.7 14 29 30 24.2 30Z"/>
      <path class="iw-trip-quiet" d="M11 19H15L21 14V30L15 25H11ZM25 18L32 25M25 25L32 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
    </svg>`,
  }), h('span.iw-trip-label', null, tom ? 'Hear Tom' : 'Listen'));
}
