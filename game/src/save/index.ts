/**
 * Saves: versioned JSON, three slots in a `Storage`-shaped store, and an
 * autosaver (on landing, on sleeping, when a quest completes, when a tool
 * joins the belt, on camp changes, and on a timer). No DOM in here: pass `window.localStorage`
 * in from the client, or a fake in tests.
 */
import { trailLanding } from '../data/gate.ts';
import { FALLS, fallsAt, fallsCoordinates } from '../data/falls.ts';
import { ATTACHMENTS, HULL_TIERS } from '../data/canoe.ts';
import { isCharacterId } from '../data/cast.ts';
import { canoeName } from '../data/canoe-name.ts';
import { isFinish } from '../data/finishes.ts';
import { hasFinish, restoreQuickSlots } from '../sim/index.ts';
import { hullGrounding, landingBerth, islandLanding, terrainHeight } from '../sim/world.ts';
import { walkable } from '../sim/country.ts';
import { WORLD_ID } from '../data/country.ts';
import { MAIN_QUESTS } from '../data/quests.ts';
import { TUNING } from '../data/tuning.ts';
import { CAMP_PACK_RANGE, MAXIMUM_PLAYERS, STATE_VERSION, groundHeight, isBuildPiece, isCampStation, islandAt } from '../sim/index.ts';
import type { CampStation, GameEvent, GameState } from '../sim/index.ts';
import { STORAGE_KEYS } from '../storagekeys.ts';

/** Version of the save envelope and of the GameState inside it. */
export const SAVE_VERSION = STATE_VERSION;
export const SAVE_SLOT_COUNT = 3;
export const SAVE_KEY_PREFIX = STORAGE_KEYS.savePrefix;

/** The part of `Storage` the save layer uses. `localStorage` fits. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SaveEnvelope {
  version: number;
  /** Milliseconds since the epoch, from the clock passed to the store. */
  savedAt: number;
  state: GameState;
}

/**
 * Migrations, keyed by the version they upgrade FROM. Each takes a parsed
 * envelope at that version and returns one at the next version. Add an entry
 * whenever `STATE_VERSION` is bumped.
 */
export type SaveMigration = (envelope: { version: number; savedAt: number; state: unknown }) =>
  { version: number; savedAt: number; state: unknown };

/**
 * Version 1 was the solo game: one `player` on the state, holding the key
 * items, with the conversation beside it. Version 2 is the crew: `players`
 * (the old player becomes player 0, in the stern seat when aboard), key items
 * and tools held by the crew, the conversation on the player having it, and no
 * scavenge in progress (it takes one press now).
 */
function migrateSoloToCrew(envelope: { version: number; savedAt: number; state: unknown }): { version: number; savedAt: number; state: unknown } {
  const state = { ...(envelope.state as Record<string, unknown>) };
  // The hold-to-scavenge state went with the hold: scavenging takes one press.
  const { keyItems, tools, harvest: _harvest, interactWasHeld: _interactWasHeld, ...solo } = { ...(state.player as Record<string, unknown>) };
  state.players = [{
    ...solo,
    id: 0,
    seat: solo.mode === 'canoe' ? 0 : null,
    paddling: false,
    bailing: false,
    asleep: false,
    dialogue: state.dialogue ?? null,
  }];
  state.keyItems = keyItems ?? {};
  state.tools = tools ?? [];
  delete state.player;
  delete state.dialogue;
  return { version: 2, savedAt: envelope.savedAt, state };
}

/**
 * Version 3 lets players come and go: each player carries a `name` (empty:
 * the crew mark's label) and `connected`. Everyone in an older save was there.
 */
function migrateCrewToComeAndGo(envelope: { version: number; savedAt: number; state: unknown }): { version: number; savedAt: number; state: unknown } {
  const state = { ...(envelope.state as Record<string, unknown>) };
  const players = Array.isArray(state.players) ? state.players as Record<string, unknown>[] : [];
  state.players = players.map((player) => ({ ...player, name: player.name ?? '', connected: player.connected ?? true }));
  return { version: 3, savedAt: envelope.savedAt, state };
}

/**
 * Version 4 gave each player their own quest card (`trackedQuestIds`): the one quest an older save tracked goes on
 * every player's card, so nobody's card changes. It also kept the crew's chart (`seen`, the fog of war), which
 * version 6 dropped: no chart is worked out here any more, since every save this step can reach is of the island
 * valley and is refused two versions on (no step from 4).
 */
function migrateToChartAndCards(envelope: { version: number; savedAt: number; state: unknown }): { version: number; savedAt: number; state: unknown } {
  const state = { ...(envelope.state as Record<string, unknown>) };
  const players = Array.isArray(state.players) ? state.players as Record<string, unknown>[] : [];
  const tracked = typeof state.trackedQuestId === 'string' ? [state.trackedQuestId] : [];
  state.players = players.map((player) => ({ ...player, trackedQuestIds: [...tracked] }));
  delete state.trackedQuestId;
  return { version: 4, savedAt: envelope.savedAt, state };
}

/**
 * Version 5 is the lake country: the ground, every place and the start moved, and the state names its world
 * (`worldId`). There is no step from 4 to 5, on purpose: a journey saved in the island valley would wake in a
 * hillside or on a lake that is not there. It answers `no_migration` and the game starts fresh (Luc's ruling for
 * the beta, 2026-11-15; live saves are ruled on again before this goes live).
 *
 * Version 6 drops the fog of war (`seen`). There is no step from 5 to 6 either: the beta's saves reset freely (Luc's
 * ruling), so a version 5 save answers `no_migration`, the same words an island save gets.
 *
 * Version 7 is the portage: a player may be carrying the canoe (`PlayerState.mode` 'portage', `CanoeState.portagedBy`).
 * No step from 6 to 7 either, for the same reason: a version 6 beta save answers `no_migration`.
 *
 * Version 8 is the side lakes: six quests more in `quests`, five places more, and the world `lakes-c-3` (Trout Dam moved
 * to its pond over the Hourglass Carry). No step from 7 to 8 either: a version 7 beta save answers `no_migration`.
 *
 * Version 9 adds the crew's portable camp. Version 10 converts deck workshops to packed stations.
 */
export const SAVE_MIGRATIONS: Record<number, SaveMigration> = {
  1: migrateSoloToCrew, 2: migrateCrewToComeAndGo, 3: migrateToChartAndCards,
  9: (envelope) => {
    const { state } = envelope;
    // Keep old built workshops as packed gear. Leave all existing placements and offsets alone.
    // The hull was shared, so give the kit to the first crew member missing that station.
    if (looksLikeState(state) && validCamp(state) && Array.isArray(state.canoe.attachments)) {
      const stations = new Map<string, CampStation>([['workbench', 'bench'], ['smoker', 'smoker'], ['forge', 'forge']]);
      const fitted = new Set<string>(state.canoe.attachments);
      for (const [part, station] of stations) {
        if (!fitted.has(part)) continue;
        const owner = state.players.find(p => p && !state.camp.some(c => c.owner === p.id && c.station === station));
        if (owner) state.camp.push({ station, owner: owner.id, position: null, islandId: null, heading: 0 });
      }
      state.canoe.attachments = state.canoe.attachments.filter(id => !stations.has(id));
      if (Array.isArray(state.pinnedBuilds)) state.pinnedBuilds = state.pinnedBuilds.filter(pin => !stations.has(pin?.piece));
      if (state.keyItems && typeof state.keyItems === 'object') Reflect.deleteProperty(state.keyItems, 'bellows');
    }
    return { ...envelope, version: 10 };
  },
  8: (envelope) => ({ ...envelope, version: 9, state: { ...(envelope.state as Record<string, unknown>), camp: [] } }),
};

/**
 * Why a save did not load. `no_migration`: it is from an older version with no way forward (every save of the island
 * valley). `other_world`: it is of this version but of another world (another layout, or an older seating of the places).
 */
export type LoadFailure = 'empty' | 'corrupt' | 'from_newer_version' | 'no_migration' | 'other_world';

/** What to tell the player when a save is refused. Empty for an empty slot: there is nothing to say. */
export const LOAD_FAILURE_WORDS: Readonly<Record<LoadFailure, string>> = {
  empty: '',
  corrupt: 'This save cannot be read.',
  from_newer_version: 'This save is from a newer version of the game.',
  no_migration: 'The map is new. Your old journey cannot follow.',
  other_world: 'The map is new. Your old journey cannot follow.',
};

/**
 * Is this a save of the old map: whole and readable, and refused only because its world is gone? Such a save can
 * never be continued by any build, so starting a new game over it loses nothing and needs no asking.
 */
export function isOfAnOldMap(reason: LoadFailure | null): boolean {
  return reason === 'no_migration' || reason === 'other_world';
}

export type LoadResult =
  | { ok: true; state: GameState; savedAt: number; migratedFrom: number | null }
  | { ok: false; reason: LoadFailure };

/** Turn a state into a save string. Queued events are not saved. Neither is the crew's open vote (`sim/vote.ts`). */
export function serialize(state: GameState, savedAt: number): string {
  const kept: GameState = { ...state, events: [] };
  delete kept.vote;
  const envelope: SaveEnvelope = { version: SAVE_VERSION, savedAt, state: kept };
  return JSON.stringify(envelope);
}

function looksLikeState(value: unknown): value is GameState {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.seed === 'number' && typeof candidate.time === 'number'
    && Array.isArray(candidate.players) && candidate.players.length > 0
    && Array.isArray(candidate.tools)
    && typeof candidate.canoe === 'object' && candidate.canoe !== null
    && typeof candidate.quests === 'object' && candidate.quests !== null
    && Array.isArray(candidate.events);
}

/** A station belongs to one seat in this world, even while that seat is away. */
function validCamp({ camp, players }: GameState): boolean {
  if (!Array.isArray(camp)) return false;
  const seen = new Set<string>();
  for (const piece of camp) {
    if (!piece || !isCampStation(piece.station) || !Number.isFinite(piece.heading)) return false;
    const { station, owner, position, islandId, offset } = piece;
    if (!Number.isInteger(owner) || owner < 0 || owner >= MAXIMUM_PLAYERS || !players.some((player) => player?.id === owner)) return false;
    const key = `${owner}:${station}`;
    if (seen.has(key)) return false;
    seen.add(key);
    if (position === null) {
      if (islandId !== null) return false;
      // The two farthest pieces can be on opposite edges of the packing circle.
      if (offset !== undefined && (!Number.isFinite(offset?.x) || !Number.isFinite(offset?.z)
        || Math.hypot(offset.x, offset.z) > 2 * CAMP_PACK_RANGE + 1e-6)) return false;
    } else {
      if (offset !== undefined || islandId === null || !Number.isFinite(position?.x) || !Number.isFinite(position?.z)) return false;
      if (islandAt(position.x, position.z) !== islandId || groundHeight(position.x, position.z) <= 0) return false;
    }
  }
  return true;
}

// The shores stayed put. Leave the canoe and crew where they were, pack stations
// on the two changed sites, and keep each found letter with its original place.
function moveChoppingBlock(state: GameState): void {
  if (Array.isArray(state.bottlesFound)) {
    state.bottlesFound = state.bottlesFound.map(id =>
      id === 'bottle_02' ? 'bottle_03' : id === 'bottle_03' ? 'bottle_02' : id);
  }
  if (Array.isArray(state.camp)) {
    for (const piece of state.camp) {
      if (piece?.islandId === 'cabin_roofs' || piece?.islandId === 'birch_islet') {
        piece.position = piece.islandId = null;
      }
    }
  }
  for (const beach of [state.canoe.lastBeached, state.canoe.lastLanding]) {
    if (beach?.islandId === 'cabin_roofs') beach.islandId = null;
  }
  for (const player of state.players) {
    if (player?.islandId === 'cabin_roofs') player.islandId = null;
  }
  state.worldId = 'lakes-c-4';
}

// Odile moved to the new cove. Keep progress and inventory, pack stations
// at the old site, and reunite a crew saved ashore with their beached hull.
function moveClearing(state: GameState): void {
  const { canoe } = state;
  const berth = landingBerth('orchard_hill', canoe.hullTier);
  const ashore = islandLanding('orchard_hill').shore;
  const oldSite = ({ x, z }: { x: number; z: number }) =>
    Math.hypot(x - 495, z - 524) < 45 || Math.hypot(x - 566.88, z - 488.34) < 84;
  // The original Button path has grown over. A hull left in the middle
  // of it cannot be collected from either shore.
  const onOldCarry = (point: { x: number; z: number }) => point.x > 590 && point.x < 770
    && point.z > 710 && point.z < 780 && !walkable(point.x, point.z);
  const movedBoat = canoe.position && (canoe.beached || canoe.portagedBy?.length)
    && (oldSite(canoe.position) || onOldCarry(canoe.position));
  if (movedBoat) {
    Object.assign(canoe.position, { x: berth.x, z: berth.z, y: 0 });
    canoe.beached = true;
    canoe.heading = berth.heading;
    canoe.speed = 0;
    canoe.portagedBy = [];
    canoe.lastBeached = { ...berth, islandId: 'orchard_hill' };
  }
  for (const beach of [canoe.lastBeached, canoe.lastLanding]) {
    if (beach?.islandId === 'orchard_hill') Object.assign(beach, berth);
  }
  if (Array.isArray(state.camp)) for (const piece of state.camp) {
    if (piece?.islandId === 'orchard_hill') piece.position = piece.islandId = null;
  }
  for (const player of state.players) {
    if (!player?.position) continue;
    if (player.mode === 'canoe') {
      if (movedBoat) player.position = { ...canoe.position };
      continue;
    }
    const { position } = player;
    if (player.islandId === 'orchard_hill' || onOldCarry(position)
      || (movedBoat && (player.mode === 'portage' || oldSite(position)))) {
      const x = ashore.x, z = ashore.z - 2 - player.id;
      player.position = { x, z, y: terrainHeight(x, z) };
      player.islandId = 'orchard_hill';
      player.mode = 'foot';
      player.dialogue = null;
    }
  }
  // The new stand of trees has its own scatter indices. Never apply a
  // previous tree's refill timer to an unrelated rock or tree.
  if (state.nodes) for (const id of Object.keys(state.nodes)) {
    if (id.startsWith('orchard_hill.scatter.') || id.startsWith('orchard_hill.dressing.')) delete state.nodes[id];
  }
  state.worldId = 'lakes-c-5';
}

// An older canoe can be sitting inside a shelf, and a walker on the
// old Fishhook bank can now be in the creek. Keep them on their side.
function moveFalls(state: GameState): void {
  const { canoe } = state;
  function landing(p: { x: number; z: number }, ashore: boolean) {
    const { x, z } = p;
    const flooded = ashore && x > 455 && x < 765 && z > -155 && z < -15 && terrainHeight(x, z) < -TUNING.foot.wadeDepth;
    const f = fallsAt(x, z, 5) ?? (flooded ? FALLS[1] : undefined);
    return f ? trailLanding(f.carry, fallsCoordinates(f, p).along > 0) : undefined;
  }
  const ashore = canoe.beached || !!canoe.portagedBy?.length;
  const berth = canoe.position && landing(canoe.position, ashore);
  if (berth) {
    canoe.position = { ...(ashore ? berth.shore : berth.approach), y: 0 };
    canoe.heading = berth.heading;
    canoe.speed = 0;
    canoe.beached = ashore;
    canoe.portagedBy = [];
  }
  for (const point of [canoe.lastLanding, canoe.lastBeached]) {
    const beach = point && landing(point, true);
    if (beach) Object.assign(point, beach.shore, { heading: beach.heading, islandId: null });
  }
  for (const player of state.players) {
    if (!player?.position) continue;
    if (player.mode === 'canoe') {
      if (berth) player.position = { ...canoe.position };
      continue;
    }
    const beach = player.mode === 'portage' && berth ? berth : landing(player.position, true);
    if (!beach) continue;
    const { x, z } = beach.shore;
    player.position = { x, z, y: terrainHeight(x, z) };
    player.mode = 'foot';
    player.islandId = null;
    delete player.leap;
    delete player.gait;
  }
  state.worldId = 'lakes-c-6';
}

// Only the new point at the Long Narrows can strand a hull from this map.
// Put a grounded boat on the channel side of the point, with its crew in reach.
function clearQuickwaterPoint(state: GameState): void {
  const { canoe } = state;
  const stranded = (at: { x: number; z: number; heading?: number }) =>
    at.x > 15 && at.x < 130 && at.z > -680 && at.z < -570
    && hullGrounding(at.x, at.z, at.heading ?? canoe.heading, canoe.hullTier) > 0;
  const berth = { x: 80, z: -600, heading: 0, islandId: null };
  for (const beach of [canoe.lastBeached, canoe.lastLanding]) {
    if (beach && stranded(beach)) Object.assign(beach, berth);
  }
  if (canoe.position && !canoe.portagedBy?.length && stranded(canoe.position)) {
    const old = canoe.position;
    canoe.position = { x: berth.x, y: 0, z: canoe.beached ? berth.z : -570 };
    canoe.heading = berth.heading;
    canoe.speed = 0;
    for (const player of state.players) {
      if (player?.mode === 'canoe') {
        player.position = { ...canoe.position };
        player.heading = canoe.heading;
      } else if (canoe.beached && player?.position && Math.hypot(player.position.x - old.x, player.position.z - old.z) < 12) {
        player.position = { x: berth.x, y: terrainHeight(berth.x, -605), z: -605 };
      }
    }
  }
  state.worldId = WORLD_ID;
}

/** Parse a save string, migrating old versions forward. Never throws. */
export function deserialize(
  text: string | null,
  migrations: Record<number, SaveMigration> = SAVE_MIGRATIONS,
): LoadResult {
  if (text === null || text === '') return { ok: false, reason: 'empty' };
  let envelope: { version: number; savedAt: number; state: unknown };
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== 'object' || parsed === null) return { ok: false, reason: 'corrupt' };
    const candidate = parsed as Record<string, unknown>;
    if (typeof candidate.version !== 'number' || !('state' in candidate)) return { ok: false, reason: 'corrupt' };
    envelope = {
      version: candidate.version,
      savedAt: typeof candidate.savedAt === 'number' ? candidate.savedAt : 0,
      state: candidate.state,
    };
  } catch {
    return { ok: false, reason: 'corrupt' };
  }
  if (envelope.version > SAVE_VERSION) return { ok: false, reason: 'from_newer_version' };
  const migratedFrom = envelope.version < SAVE_VERSION ? envelope.version : null;
  while (envelope.version < SAVE_VERSION) {
    const migrate = migrations[envelope.version];
    if (!migrate) return { ok: false, reason: 'no_migration' };
    const before = envelope.version;
    envelope = migrate(envelope);
    if (envelope.version <= before) return { ok: false, reason: 'no_migration' };
  }
  if (!looksLikeState(envelope.state)) return { ok: false, reason: 'corrupt' };
  if (envelope.state.worldId === 'lakes-c-3') moveChoppingBlock(envelope.state);
  if (['lakes-c-4', 'lakes-c-5', 'lakes-c-6'].includes(envelope.state.worldId)) {
    if (!Number.isInteger(envelope.state.canoe.hullTier) || !HULL_TIERS[envelope.state.canoe.hullTier]) return { ok: false, reason: 'corrupt' };
    if (envelope.state.worldId === 'lakes-c-4') moveClearing(envelope.state);
    if (envelope.state.worldId === 'lakes-c-5') moveFalls(envelope.state);
    clearQuickwaterPoint(envelope.state);
  }
  if (envelope.state.worldId !== WORLD_ID) return { ok: false, reason: 'other_world' };
  if (!Array.isArray(envelope.state.canoe.attachments)
    || envelope.state.canoe.attachments.some(id => typeof id !== 'string' || !Object.hasOwn(ATTACHMENTS, id))
    || (envelope.state.pinnedBuilds !== undefined && (!Array.isArray(envelope.state.pinnedBuilds)
      || envelope.state.pinnedBuilds.some(pin => !isBuildPiece(pin?.piece))))) return { ok: false, reason: 'corrupt' };
  if (!validCamp(envelope.state)) return { ok: false, reason: 'corrupt' };
  const { canoe } = envelope.state;
  if (canoe.name !== undefined) {
    const name = canoeName(canoe.name);
    if (name) canoe.name = name;
    else delete canoe.name;
  }
  if (canoe.finish !== undefined && (!isFinish(canoe.finish) || !envelope.state.flags
    || !hasFinish(envelope.state, canoe.finish))) delete canoe.finish;
  const { lodgeAlarms: alarms, time } = envelope.state;
  if (alarms !== undefined && (!Array.isArray(alarms) || alarms.length > 6 ||
    alarms.some((t, i) => !Number.isFinite(t) || t < 0 || t > time || (i > 0 && alarms[i - 1] >= t)))) {
    delete envelope.state.lodgeAlarms;
  }
  // The crossing's one mark (`sim/crossing.ts`) and fishing: junk in a hand-edited save is dropped, and the save loads.
  const quiet: unknown = envelope.state.loonsQuietAt;
  if (quiet !== undefined && !(typeof quiet === 'number' && Number.isFinite(quiet) && quiet >= 0 && quiet <= time)) delete envelope.state.loonsQuietAt;
  // Discard old automatic catches and any cast interrupted by loading.
  if ('lineOut' in canoe) delete canoe.lineOut;
  if ('fishProgress' in canoe) delete canoe.fishProgress;
  // Who a player is (the pick screen, `data/cast.ts`): a value this build does not know is dropped, and the save loads.
  for (const player of envelope.state.players as unknown[]) {
    if (typeof player === 'object' && player && 'fishing' in player) delete player.fishing;
    if (typeof player === 'object' && player !== null && 'character' in player && !isCharacterId(player.character)) delete player.character;
    if (typeof player === 'object' && player !== null && 'quickSlots' in player) {
      const slots = restoreQuickSlots(player.quickSlots, (player as GameState['players'][number]).backpack);
      if (slots?.some(Boolean)) player.quickSlots = slots;
      else delete player.quickSlots;
    }
  }
  // A vote is never kept over a save: one found in a hand-edited save is dropped.
  delete envelope.state.vote;
  envelope.state.version = SAVE_VERSION;
  return { ok: true, state: envelope.state, savedAt: envelope.savedAt, migratedFrom };
}

export interface SlotSummary {
  slot: number;
  empty: boolean;
  /** True when something is stored but cannot be loaded. */
  corrupt: boolean;
  /** Why it cannot be loaded, or null for an empty slot and for a save that loads. Its words: `LOAD_FAILURE_WORDS`. */
  refusal: LoadFailure | null;
  savedAt: number;
  day: number;
  playedSeconds: number;
  /** Id of the main quest in progress, or null when the Beacon is lit. */
  mainQuestId: string | null;
  difficulty: string;
}

/**
 * What the lobby says under a Continue that has nothing to continue: with a refused save in a slot, that save's own
 * words, once however many slots hold one (a save of the old map first: it is the one a returning player is looking
 * for). With nothing stored at all, that there is no saved game.
 *
 * A save of the old map gets short words of its own here: the note is one unwrapped line beside Continue, in room
 * for about 30 characters, and the full sentence ran off the lobby's page onto the painting. The slot's own row
 * keeps the full sentence (`LOAD_FAILURE_WORDS`). A broken save's note is its own words alone ("This save cannot be
 * read."): with " Start a new game." after them the line ran past the page's edge the same way.
 */
export function nothingToContinueText(summaries: readonly SlotSummary[]): string {
  const refused = summaries.find((summary) => isOfAnOldMap(summary.refusal)) ?? summaries.find((summary) => summary.refusal !== null);
  if (!refused?.refusal) return 'No saved game yet';
  if (isOfAnOldMap(refused.refusal)) return 'The map is new. Start a new game.';
  return refused.refusal === 'corrupt' ? LOAD_FAILURE_WORDS.corrupt : `${LOAD_FAILURE_WORDS[refused.refusal]} Start a new game.`;
}

export interface SaveStore {
  save(slot: number, state: GameState): boolean;
  load(slot: number): LoadResult;
  remove(slot: number): void;
  /** One summary per slot, for the lobby. */
  list(): SlotSummary[];
  /** Slot with the newest save, or null when all are empty. */
  latestSlot(): number | null;
}

const validSlot = (slot: number): boolean => Number.isInteger(slot) && slot >= 0 && slot < SAVE_SLOT_COUNT;

/**
 * A three-slot save store over anything shaped like `localStorage`.
 * `now` is the wall clock for the "saved at" stamp; inject one in tests.
 */
export function createSaveStore(storage: StorageLike, now: () => number = () => Date.now()): SaveStore {
  const key = (slot: number): string => `${SAVE_KEY_PREFIX}${slot}`;

  const load = (slot: number): LoadResult => {
    if (!validSlot(slot)) return { ok: false, reason: 'empty' };
    try {
      return deserialize(storage.getItem(key(slot)));
    } catch {
      return { ok: false, reason: 'corrupt' };
    }
  };

  const summarise = (slot: number): SlotSummary => {
    const result = load(slot);
    const blank: SlotSummary = {
      slot, empty: true, corrupt: false, refusal: null, savedAt: 0, day: 0, playedSeconds: 0, mainQuestId: null, difficulty: '',
    };
    if (!result.ok) {
      const stored = result.reason !== 'empty';
      return { ...blank, empty: !stored, corrupt: stored, refusal: stored ? result.reason : null };
    }
    const state = result.state;
    return {
      slot, empty: false, corrupt: false, refusal: null, savedAt: result.savedAt,
      day: Math.floor(state.time / TUNING.time.daySeconds) + 1,
      playedSeconds: state.playedSeconds,
      mainQuestId: MAIN_QUESTS.find((quest) => state.quests[quest.id]?.status === 'active')?.id ?? null,
      difficulty: state.difficulty,
    };
  };

  return {
    save(slot, state) {
      if (!validSlot(slot)) return false;
      try {
        storage.setItem(key(slot), serialize(state, now()));
        return true;
      } catch {
        // Storage full or blocked. The game carries on unsaved.
        return false;
      }
    },
    load,
    remove(slot) {
      if (validSlot(slot)) storage.removeItem(key(slot));
    },
    list() {
      return Array.from({ length: SAVE_SLOT_COUNT }, (_, slot) => summarise(slot));
    },
    latestSlot() {
      const filled = this.list().filter((summary) => !summary.empty && !summary.corrupt);
      if (filled.length === 0) return null;
      return filled.reduce((newest, summary) => (summary.savedAt > newest.savedAt ? summary : newest)).slot;
    },
  };
}

/**
 * Why an autosave was made. Save progress on quests, tools and camp right away, even when the timer is off.
 */
export type AutosaveReason = 'landing' | 'sleeping' | 'quest' | 'tool' | 'camp' | 'paint' | 'note' | 'timer' | 'carry';

export interface Autosaver {
  /**
   * Call once per frame with the events drained that frame and the real
   * frame time. Saves on landing, on sleeping, when a quest completes, when
   * a tool joins the belt, on camp changes, and when the timer runs out. Returns the reason
   * when it saved, otherwise null.
   */
  update(state: GameState, events: readonly GameEvent[], frameSeconds: number): AutosaveReason | null;
  /**
   * True when the last `update` tried to save and the store refused the write
   * (storage full or blocked). The timer then starts again from zero, so the
   * clock waits a full interval before its next try; a landing, a sleep, a
   * quest, tool or camp change still tries at once.
   */
  readonly refused: boolean;
  /** Change the timer. 0 turns timed autosave off. */
  setIntervalSeconds(seconds: number): void;
}

/** Autosave into one slot. `intervalSeconds` comes from the gameplay settings. */
export function createAutosaver(store: SaveStore, slot: number, intervalSeconds: number): Autosaver {
  let interval = intervalSeconds;
  let sinceSave = 0;
  let refused = false;
  return {
    get refused() {
      return refused;
    },
    update(state, events, frameSeconds) {
      refused = false;
      sinceSave += frameSeconds;
      let asked: AutosaveReason | null = null;
      let earned: AutosaveReason | null = null;
      for (const event of events) {
        if (event.type === 'autosave_requested') asked = event.reason;
        else if (event.type === 'quest_completed') earned = 'quest';
        else if (event.type === 'item_gained' && event.container === 'belt') earned ??= 'tool';
        else if (event.type === 'camp_changed') earned ??= 'camp';
        else if (event.type === 'canoe_painted' || event.type === 'finish_earned') earned ??= 'paint';
        else if (event.type === 'pilot_read') earned ??= 'note';
      }
      // What the rules asked for by name comes first, then what was just earned, then the clock.
      let reason: AutosaveReason | null = asked ?? earned;
      if (reason === null && interval > 0 && sinceSave >= interval) reason = 'timer';
      if (reason === null) return null;
      // Saved or refused, the clock starts again: a refused write is not tried on every frame after.
      sinceSave = 0;
      if (store.save(slot, state)) return reason;
      refused = true;
      return null;
    },
    setIntervalSeconds(seconds) {
      interval = seconds;
    },
  };
}
