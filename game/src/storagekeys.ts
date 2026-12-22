/**
 * Every name the game uses in browser storage: `localStorage` and the channel between tabs.
 *
 * A change to any of these strands every player's saves and settings: `tests/storagekeys.test.ts` pins them.
 * A new storage name goes here, never as a `'portage.…'` string elsewhere: the test reads the source for those.
 */
// The asset library is separate from game saves. Keep its existing favourites across releases.
export const LIBRARY_FAVORITES_KEY = 'portage.library.favorites';

// Local field notes accompany each numbered slot, independently of the game's save envelope.
export const EXPEDITION_PREFIX = 'portage.expedition.';
export const STORAGE_KEYS = {
  /** Read once to learn whether the browser lets the page use storage (`main.ts`). */
  probe: 'portage.probe',
  settings: 'portage.settings',
  /** A save slot: this and the slot's number (`save/index.ts`). */
  savePrefix: 'portage.save.',
  feedbackDraft: 'portage.feedback.draft',
  crewName: 'portage.crew.name',
  crewSeats: 'portage.crew.seats',
  castPick: 'portage.cast.pick',
  /** A guest's own pack and meters: this and the crew name (`client/carrystore.ts`). */
  crewCarryPrefix: 'portage.crew.carry.',
  /** This browser's secret for a tab room and a name: this, the room, a dot, the name (`main.ts`). */
  crewKeyPrefix: 'portage.crew.key.',
  /** The `BroadcastChannel` of a tab room: this and the room (`net/tabs.ts`). */
  tabRoomPrefix: 'portage.crew.',
} as const;
