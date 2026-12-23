/**
 * The URL switches for proving the game in a browser nobody can type into:
 *
 * - `?bot=1&speed=8`: the headless bot plays the live session.
 * - `?at=quest7`: fast-forward a game to the start of a main quest, then hand over.
 * - `?shot=<name>`: stage a fixed state for a screenshot. Add `&live=1` to let it run.
 *   `?shot=fishing&live=1&fieldtest=1` starts a silent cast off First Fire. Use `shot=bank` for its fishing spot.
 *   `?shot=cast` is the pick screen, as a new game in slot 1 meets it.
 *   A staged shot is held still: it takes no key and no click (`e2e/shoot.mjs --keys`, `--click`) unless the
 *   address has `&live=1`. A shot that opens a sheet (`inventory`, `crafting`, `builder`, `quests`, `map`, `pause`,
 *   and `dialogue`'s talk) keeps it open over the place: to see a place, use `?shot=place`.
 *   Where each stands on the lake country (found from the rules, `debug/waters.ts`, never a written-down point):
 *   `play` open water of the Shallows; `storm` and `upgraded` open water of the Reach; `night` open water of the
 *   Narrows; `beacon` afloat on the Fog at the water nearest the tower that no bank of fog covers, the tower a little right of the bow; `island`, `inventory`, `crafting`,
 *   `builder`, `pause` ashore on Home Knoll; `quests`, `map` on Steeple Rock's landing; `dialogue` by Odile on
 *   Orchard Hill.
 * - `?shot=place&id=<place>` (`home_knoll`, `orchard_hill`, ... the ids of `data/world.ts`): a new game with the
 *   player on foot at that place, 8 m from its camp's fire and facing it (on the landing's side; on a hillside,
 *   on the highest clear ground round the camp, with the eye off to one side), the canoe on the
 *   place's landing, 11 in the morning, clear, no sheet open. A place with no camp: facing its first landmark, or
 *   its middle. Without `&id=`, Home Knoll.
 * - `?shot=at&x=<metres>&z=<metres>[&h=<bearing>]`: a new game at that point of the world, 11 in the morning,
 *   clear. On water: afloat in the canoe. On land: on foot, the canoe left on Home Knoll. `&h=` is the bearing
 *   faced, radians, 0 north, 1.57 east (left out: north). Without `&x=&z=`, open water of the Shallows.
 * - `?shot=drawfalls` or `?shot=fishhookfalls`: fitted canoe below the falls.
 * - `?shot=gate&live=1`: approach the beaver dam on the trip to Chopping Block.
 * - `?shot=portage[&x=&z=&h=]`: the canoe carried upside down over the first portage trail, or at that point and bearing
 *   (`portagestage.ts`). With `?crew=N` the whole crew carries it.
 * - `?shot=animals[&x=&z=&h=]`: the `at` shot at 6:30, first light, when nearly every animal is out (`look/animals/`):
 *   afloat off Trout Dam's marsh facing the moose's feeding ground, or at the point asked for.
 * - `&cam=<distance>,<pitch>[,<yaw>]`: the camera of any `?shot=` or `?at=` game. Distance in metres from the look-at
 *   point (the figure's chest, or 1.1 m over the canoe): any distance, the game's own zoom limits (18 m on foot,
 *   28 m aboard) do not hold it until the wheel is turned. Pitch in radians above level, held to 0.06 to 1.35
 *   (0.3 is the game's own, 0.9 looks well down, 1.35 nearly straight down). Yaw in radians, turned from the way
 *   the subject faces: 0 or left out is from behind looking the way it faces, 1.57 from its left side looking
 *   right across it, 3.14 from in front looking back at it. The camera never goes under ground or water: where the
 *   line asked for would, it is lifted, so a low pitch in a hollow comes out higher than asked.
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
import { ISLAND_IDS } from '../../data/world.ts';
import type { IslandId } from '../../data/types.ts';
import { stagedVoteFrom } from './votestage.ts';
import type { CharacterId } from '../../data/cast.ts';
import { penFrom } from '../../look/b2/pens.js';
import type { PenName } from '../../look/b2/pens.js';

export const SHOT_NAMES = [
  'fishing', 'bank',
  'lobby', 'cast', 'settings', 'play', 'island', 'inventory', 'crafting', 'builder', 'quests', 'map', 'dialogue', 'pause',
  'storm', 'night', 'upgraded', 'beacon', 'place', 'at', 'jar', 'notebook', 'lore',
  'portage', 'animals', 'gate', 'drawfalls', 'fishhookfalls',
  // The last act (wave 7, `lastactstage.ts`).
  'tom', 'fire', 'plane', 'ending',
] as const;

export type ShotName = typeof SHOT_NAMES[number];

export interface DebugParameters {
  bot: boolean;
  /** Simulated seconds per real second. 1 to 64. */
  speed: number;
  /** Main quest number to start at, 1 to 12, or null. */
  atQuest: number | null;
  shot: ShotName | null;
  /** `?shot=place&id=`: the place to stand at, or null (Home Knoll). */
  placeId: IslandId | null;
  /** `?shot=at&x=&z=&h=`: the point to stage at and the bearing faced, or null (open water of the Shallows). */
  point: { x: number; z: number; heading: number } | null;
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
  /** `&cam=<distance>,<pitch>[,<yaw>]`: a staged game's camera. Metres, radians above level, radians turned from the way the subject faces (the top of this file says it in full). */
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
  const placeId = ISLAND_IDS.find((id) => id === values.get('id')) ?? null;
  const metres = (name: string): number | null => {
    const text = values.get(name);
    return text !== null && /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : null;
  };
  const pointX = metres('x');
  const pointZ = metres('z');
  const point = pointX !== null && pointZ !== null ? { x: pointX, z: pointZ, heading: metres('h') ?? 0 } : null;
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
    bot, speed, atQuest, shot, placeId, point,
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
    cam: /^\d+(\.\d+)?,\d+(\.\d+)?(,-?\d+(\.\d+)?)?$/.test(values.get('cam') ?? '') ? (([distance, pitch, yaw]) => ({ distance, pitch, yaw: yaw ?? null }))((values.get('cam') as string).split(',').map(Number)) : null,
    card: values.get('card') === 'soft' ? 'soft' : values.get('card') === 'real' ? 'real' : null,
    sandbox: bot || atQuest !== null || shot !== null || crew > 1 || host !== null || join !== null,
  };
}
