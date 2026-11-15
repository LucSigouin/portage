/**
 * The URL switches for proving the game in a browser nobody can type into:
 *
 * - `?bot=1&speed=8`: the headless bot plays the live session.
 * - `?at=quest7`: fast-forward a game to the start of a main quest, then hand over.
 * - `?shot=<name>`: stage a fixed state for a screenshot. Add `&live=1` to let it run.
 *   `?shot=cast` is the pick screen, as a new game in slot 1 meets it.
 * - `?crew=N` (2 to 4): a new game with N-1 extra players sitting idle beside the local one, to see
 *   the look and the HUD with a crew. Adds the same idle crew to `?at=`, `?shot=` and `?bot=1`.
 * - `&cast=<id>` (voyageur, trapper, angler, scout): the local player of a staged game is drawn as that one of
 *   the cast. `&cast=mix`: a crew of four, one of each. Goes with `?shot=`, `?at=`, `?crew=` and `?bot=1`.
 * - `&fps=1`: show the frame-rate readout. `&seed=<n>` picks the game's seed.
 * - `?host=ROOM`: start a game that other tabs of this site can join. `&name=...` names the host.
 * - `?join=ROOM&name=...`: join it, from another tab or window on the same computer.
 *   A tester's door (a channel between tabs, no server), not the lobby's.
 * - `&pen=bold` (or `today`, `full`, `near`, and the samples `soon`, `calm`, `fine`, `calm-keel`): draw with one of the pen's samples (`look/b2/pens.js`). The game's own is `calm-hull`; `bold` is C, the pen before it; `today` the pen before C. Saves stay as they are.
 * - `&card=soft`: show the note that the browser draws without the graphics card, whoever draws. `&card=real`: never show it.
 *   With neither, the note follows the renderer's name, and is off in a staged shot (`viewmodels/graphicscard.ts`).
 *
 * And one that is not for testing: `?invite=CODE` is the link a host sends. It opens the lobby's
 * join panel with the code filled in. It touches nothing else: the player's own saves stay as they are.
 */
import { isCharacterId } from '../../data/cast.ts';
import { stagedVoteFrom } from './votestage.ts';
import type { CharacterId } from '../../data/cast.ts';
import { penFrom } from '../../look/b2/pens.js';
import type { PenName } from '../../look/b2/pens.js';

export const SHOT_NAMES = [
  'lobby', 'cast', 'settings', 'play', 'island', 'inventory', 'crafting', 'builder', 'quests', 'map', 'dialogue', 'pause',
  'storm', 'night', 'upgraded', 'beacon',
] as const;

export type ShotName = typeof SHOT_NAMES[number];

export interface DebugParameters {
  bot: boolean;
  /** Simulated seconds per real second. 1 to 64. */
  speed: number;
  /** Main quest number to start at, 1 to 12, or null. */
  atQuest: number | null;
  shot: ShotName | null;
  /** Let a staged shot run instead of holding it still. */
  live: boolean;
  showFrameRate: boolean;
  seed: number | null;
  /** Players in the game, 1 to 4. Above 1 the extra ones are idle stand-ins. */
  crew: number;
  /** `&vote=ask|asked`: a staged shot with the crew's vote on a canoe build open (`votestage.ts`), or null. */
  vote?: import('./votestage.ts').StagedVote | null;
  /** Who a staged game's local player is drawn as, `mix` for a crew of four with one of each, or null. */
  cast: CharacterId | 'mix' | null;
  /** The room to host for other tabs, or null. Letters, digits, `_` and `-`, 32 at most. */
  host: string | null;
  /** The room to join as a guest, or null. Ignored when `host` is set. */
  join: string | null;
  /** The name to play under in a shared game. Cut to 12 letters by the rules. */
  name: string;
  /** The room code of an invite link, or null. Checked for shape only: the relay says whether there is such a room. */
  invite: string | null;
  /** The pen's sample the look draws with: 'bold' (C) unless the address asks for another. It replaces no game: never a sandbox. */
  pen: PenName;
  /** `&cam=<distance>,<pitch>[,<yaw>]`: a staged shot's camera at this distance (metres), pitch and yaw off the bow (radians). For pen pictures. */
  cam: { distance: number; pitch: number; yaw: number | null } | null;
  /** The graphics card note: 'soft' forces it on, 'real' forces it off, null leaves it to the renderer's name. Never a sandbox. */
  card: 'soft' | 'real' | null;
  /** True when a switch replaces the normal game: saves stay untouched. */
  sandbox: boolean;
}

/** Parse a query string such as `?bot=1&speed=8`. Unknown or malformed values are ignored. */
export function parseDebugParameters(query: string): DebugParameters {
  const values = new URLSearchParams(query);
  const flag = (name: string): boolean => values.get(name) === '1' || values.get(name) === 'true';
  const whole = (name: string): number | null => {
    const text = values.get(name);
    return text !== null && /^\d+$/.test(text) ? Number(text) : null;
  };
  const speedText = values.get('speed');
  const speed = speedText !== null && Number.isFinite(Number(speedText)) ? Math.max(1, Math.min(64, Number(speedText))) : 1;
  const questMatch = /^(?:quest)?(\d+)$/.exec(values.get('at') ?? '');
  const quest = questMatch ? Number(questMatch[1]) : null;
  const atQuest = quest !== null && quest >= 1 && quest <= 12 ? quest : null;
  const shotText = values.get('shot');
  const shot = SHOT_NAMES.find((name) => name === shotText) ?? null;
  const bot = flag('bot');
  const castText = values.get('cast');
  const cast = castText === 'mix' ? 'mix' : isCharacterId(castText) ? castText : null;
  const crew = cast === 'mix' ? 4 : Math.max(1, Math.min(4, whole('crew') ?? 1));
  const room = (name: string): string | null => {
    const text = values.get(name);
    return text !== null && /^[A-Za-z0-9_-]{1,32}$/.test(text) ? text : null;
  };
  const host = room('host');
  const join = host === null ? room('join') : null;
  return {
    bot, speed, atQuest, shot,
    live: flag('live'),
    showFrameRate: flag('fps'),
    seed: whole('seed'),
    crew,
    vote: stagedVoteFrom(values.get('vote')),
    cast,
    host,
    join,
    name: (values.get('name') ?? '').slice(0, 40),
    invite: /^[A-Za-z0-9-]{6,9}$/.test(values.get('invite') ?? '') ? values.get('invite') : null,
    pen: penFrom(values.get('pen')),
    cam: /^\d+(\.\d+)?,\d+(\.\d+)?(,\d+(\.\d+)?)?$/.test(values.get('cam') ?? '') ? (([distance, pitch, yaw]) => ({ distance, pitch, yaw: yaw ?? null }))((values.get('cam') as string).split(',').map(Number)) : null,
    card: values.get('card') === 'soft' ? 'soft' : values.get('card') === 'real' ? 'real' : null,
    sandbox: bot || atQuest !== null || shot !== null || crew > 1 || host !== null || join !== null,
  };
}
