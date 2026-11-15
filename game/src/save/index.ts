/**
 * Saves: versioned JSON, three slots in a `Storage`-shaped store, and an
 * autosaver (on landing, on sleeping, when a quest completes, when a tool
 * joins the belt, and on a timer). No DOM in here: pass `window.localStorage`
 * in from the client, or a fake in tests.
 */
import { isCharacterId } from '../data/cast.ts';
import { WORLD_ID } from '../data/country.ts';
import { MAIN_QUESTS } from '../data/quests.ts';
import { TUNING } from '../data/tuning.ts';
import { STATE_VERSION, chartKnownWaters } from '../sim/index.ts';
import type { IslandId } from '../data/types.ts';
import type { GameEvent, GameState } from '../sim/index.ts';
import { STORAGE_KEYS } from '../channel.ts';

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

/** A place `{ x, z }` read from an old save, or null when it is not one. */
function placeOf(value: unknown): { x: number; z: number } | null {
  if (typeof value !== 'object' || value === null) return null;
  const { x, z } = value as Record<string, unknown>;
  return typeof x === 'number' && typeof z === 'number' && Number.isFinite(x) && Number.isFinite(z) ? { x, z } : null;
}

/**
 * Version 4 keeps the crew's chart (`seen`, the fog of war) and gives each player their own quest card
 * (`trackedQuestIds`). An older save has no chart: it starts with the islands it knew and the waters round them
 * and between them, in the order they were found (`chartKnownWaters`), and the sight from where everyone and the
 * canoe stand. Never a blank map. The one quest it tracked goes on every player's card, so nobody's card changes.
 */
function migrateToChartAndCards(envelope: { version: number; savedAt: number; state: unknown }): { version: number; savedAt: number; state: unknown } {
  const state = { ...(envelope.state as Record<string, unknown>) };
  const players = Array.isArray(state.players) ? state.players as Record<string, unknown>[] : [];
  const canoe = typeof state.canoe === 'object' && state.canoe !== null ? state.canoe as Record<string, unknown> : {};
  const discovered = Array.isArray(state.discoveredIslands)
    ? state.discoveredIslands.filter((islandId): islandId is IslandId => typeof islandId === 'string') : [];
  const places = [...players.map((player) => placeOf(player.position)), placeOf(canoe.position), placeOf(canoe.lastBeached)]
    .filter((place) => place !== null);
  state.seen = chartKnownWaters(discovered, places);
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
 */
export const SAVE_MIGRATIONS: Record<number, SaveMigration> = {
  1: migrateSoloToCrew, 2: migrateCrewToComeAndGo, 3: migrateToChartAndCards,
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
  // A save of another world is refused, never loaded: its people and its canoe would stand where this world has none of their ground.
  if (envelope.state.worldId !== WORLD_ID) return { ok: false, reason: 'other_world' };
  // Who a player is (the pick screen, `data/cast.ts`): a value this build does not know is dropped, and the save loads.
  for (const player of envelope.state.players as unknown[]) {
    if (typeof player === 'object' && player !== null && 'character' in player && !isCharacterId(player.character)) delete player.character;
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
 * Why an autosave was made. `quest` and `tool` are the two moments a player would least want to lose to a
 * browser that dies: a quest just completed, a tool just made or found. Without them the last save could be
 * a whole timer behind (five minutes by default).
 */
export type AutosaveReason = 'landing' | 'sleeping' | 'quest' | 'tool' | 'timer';

export interface Autosaver {
  /**
   * Call once per frame with the events drained that frame and the real
   * frame time. Saves on landing, on sleeping, when a quest completes, when
   * a tool joins the belt, and when the timer runs out. Returns the reason
   * when it saved, otherwise null.
   */
  update(state: GameState, events: readonly GameEvent[], frameSeconds: number): AutosaveReason | null;
  /**
   * True when the last `update` tried to save and the store refused the write
   * (storage full or blocked). The timer then starts again from zero, so the
   * clock waits a full interval before its next try; a landing, a sleep, a
   * quest or a tool still tries at once.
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
