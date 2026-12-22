/**
 * The top bar: the rooms of the workshop and the tools that already exist. A new room is one more row of
 * `ROOMS`; a new tool is one more row of `TOOLS`. The staged game screens come from the game's own list.
 */
import { SHOT_NAMES } from '../client/debug/parameters.ts';

export interface Room {
  id: string;
  label: string;
  href: string;
  note: string;
}

/**
 * A published copy of the workshop is built with VITE_PORTAGE_GAME set to where the live game is
 * (deploy/build-assets.mjs passes '/', the root of portage.sigouin.net). It stands alone: this page is its folder's front page, the
 * tools only the dev server has are left off, and the game screens open in the live game.
 */
const LIVE_GAME: string | undefined = import.meta.env.VITE_PORTAGE_GAME;
const GAME = LIVE_GAME ?? '/';

/** The game's address with a query of its own switches (`client/debug/parameters.ts`): the map board's Play quest. */
export const gameHref = (query: string): string => `${GAME}${query}`;

/**
 * The beta's copy (deploy/build-beta-viewer.mjs, for https://sigouin.net/portage-beta/viewer) is built with
 * VITE_PORTAGE_COUNTRY=only as well: that copy is the country room alone, read-only, with a link back to the beta
 * game. It has no assets room and no tools of the dev server.
 */
export const COUNTRY_ONLY: boolean = import.meta.env.VITE_PORTAGE_COUNTRY === 'only';

/**
 * The rooms of the workshop. This page is the first. The country room (`country.ts`) is the dev server's, and the
 * beta's country-only copy's: the live asset viewer's published copy has no row for it and never loads it.
 */
export const ROOMS: Room[] = COUNTRY_ONLY
  ? [{ id: 'country', label: 'Country', href: 'viewer', note: 'The whole lake country as the beta draws it: fly round it' }]
  : [
    { id: 'assets', label: 'Assets', href: LIVE_GAME === undefined ? '/viewer.html' : './', note: 'Every drawn thing in the game, alone' },
    ...(LIVE_GAME === undefined ? [{ id: 'country', label: 'Country', href: '/viewer.html?room=country', note: 'The whole lake country as the game draws it: fly round it and pin spots' }] : []),
    { id: 'library', label: 'Asset library', href: LIVE_GAME === undefined ? './library.html' : './library', note: 'Browse models, artwork and audio' },
  ];

/** The room this page is. */
export const THIS_ROOM = 'assets';

export interface Tool {
  label: string;
  href: string;
  note: string;
}

export const TOOLS: Tool[] = COUNTRY_ONLY ? [{ label: 'Play the beta', href: GAME, note: 'The beta game itself' }] : LIVE_GAME !== undefined ? [] : [
  { label: 'Sound lab', href: '/audio-lab.html', note: 'Hear every sound the game makes' },
  { label: 'Performance', href: '/?perf=1', note: 'The game with its frame-time readout' },
];

/** The game's staged screens (`?shot=<name>` on the game's address). */
export const SCREENS: Tool[] = SHOT_NAMES.map((name) => ({ label: name, href: `${GAME}?shot=${name}`, note: `The game staged at its ${name} screen` }));
