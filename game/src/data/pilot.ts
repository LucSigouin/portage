import type { NoteDefinition } from './types.ts';

/** Loose pages carried with Tom's notebook. Neither came from a jar. */
export const PILOT_PAGES = ['pilot_log', 'pilot_tin'] as const;
export type PilotPage = typeof PILOT_PAGES[number];

export const isPilotPage = (value: unknown): value is PilotPage =>
  value === 'pilot_log' || value === 'pilot_tin';

export const PILOT_NOTES: Record<PilotPage, NoteDefinition> = {
  pilot_log: {
    name: 'The Ranger’s Log',
    place: 'Tower Landing',
    text: 'Fishhook, 1961. Pilot walked in last night. Two cups of coffee and he was asking for a pencil.\n\nHe went back over Fishhook Carry at first light. Said if another soul ever came down in Plane Bay, they’d have a way home.',
  },
  pilot_tin: {
    name: 'How I Walked Out',
    place: 'Plane Bay',
    text: 'Found the first blaze at dusk. Followed the carry to the tower. I could smell the ranger’s coffee before I saw a roof.',
  },
};
