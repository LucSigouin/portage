/**
 * Which copy of the game this build is: the live game, or the beta at `/portage-beta/`.
 *
 * The two share one site, so they share one browser storage and one relay. This file is what keeps them apart:
 * - every name the game uses in browser storage is made here, and the beta's names all start `portage-beta.`,
 *   which no live name does;
 * - the beta speaks its own co-op version (`net/messages.ts`), so a live host turns a beta guest away and a beta
 *   host turns a live guest away, as each does with any other version. The relay needs no change for that.
 *
 * Set when the game is built: `PORTAGE_CHANNEL=beta` (`vite.config.ts`). Without it the build is the live game,
 * and every name below is exactly what it has always been. `tests/channel.test.ts` pins that.
 *
 * A new storage name goes in `storageKeys`, never as a `'portage.…'` string elsewhere: the test reads the source for those.
 */

declare const __PORTAGE_CHANNEL__: string | undefined;

export type Channel = 'live' | 'beta';

/** The copy this build is. `live` when the game was built without the setting, or runs with no build step at all. */
export const CHANNEL: Channel = typeof __PORTAGE_CHANNEL__ === 'string' && __PORTAGE_CHANNEL__ === 'beta' ? 'beta' : 'live';

/** How every storage name of a copy starts. Neither is the start of the other. */
export const storagePrefix = (channel: Channel): string => (channel === 'beta' ? 'portage-beta.' : 'portage.');

/** Every name a copy of the game uses in browser storage: `localStorage` and the channel between tabs. */
export function storageKeys(channel: Channel) {
  const prefix = storagePrefix(channel);
  return {
    /** Read once to learn whether the browser lets the page use storage (`main.ts`). */
    probe: `${prefix}probe`,
    settings: `${prefix}settings`,
    /** A save slot: this and the slot's number (`save/index.ts`). */
    savePrefix: `${prefix}save.`,
    feedbackDraft: `${prefix}feedback.draft`,
    crewName: `${prefix}crew.name`,
    crewSeats: `${prefix}crew.seats`,
    castPick: `${prefix}cast.pick`,
    /** A guest's own pack and meters: this and the crew name (`client/carrystore.ts`). */
    crewCarryPrefix: `${prefix}crew.carry.`,
    /** This browser's secret for a tab room and a name: this, the room, a dot, the name (`main.ts`). */
    crewKeyPrefix: `${prefix}crew.key.`,
    /** The `BroadcastChannel` of a tab room: this and the room (`net/tabs.ts`). */
    tabRoomPrefix: `${prefix}crew.`,
  } as const;
}

/** This build's names. */
export const STORAGE_KEYS = storageKeys(CHANNEL);

/** Added to the live co-op version to make the beta's. The live game reads a version up to 9999 (`net/messages.ts`). */
export const BETA_PROTOCOL_OFFSET = 1000;

/** The co-op version a copy speaks, given the live one. Different for each copy, so their crews never mix. */
export const channelProtocolVersion = (liveVersion: number, channel: Channel): number =>
  (channel === 'beta' ? liveVersion + BETA_PROTOCOL_OFFSET : liveVersion);
