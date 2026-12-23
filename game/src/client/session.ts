/**
 * The session: lobby or game, the running `GameState`, the save slot it
 * autosaves into, the settings, the open panels and the input layer. It
 * turns key presses and UI intents into commands, panel changes and settings
 * changes, and steps the simulation once per frame unless something pauses it.
 *
 * No DOM in here. `main.ts` passes in `localStorage`; tests pass a fake.
 */
import { MAIN_QUESTS, TUNING, isCharacterId } from '../data/index.ts';
import type { BottleId, CharacterId, StationId } from '../data/index.ts';
import { LOAD_FAILURE_WORDS, SAVE_SLOT_COUNT, createAutosaver, createSaveStore, deserialize, isOfAnOldMap, serialize } from '../save/index.ts';
import type { AutosaveReason, Autosaver, SaveStore, SlotSummary, StorageLike } from '../save/index.ts';
import {
  DEFAULT_KEY_BINDINGS, ACTION_LABELS, actionForKey, clearBinding, cloneKeyBindings, loadSettings, saveSettings,
} from '../settings/index.ts';
import type { InputAction, Settings, SettingsStorage } from '../settings/index.ts';
import {
  FIXED_STEP, NEUTRAL_INPUT, quickSlotsOf, connectedPlayers, createGame, dispatch, drainEvents, playerOf, removePlayer, selectInteractable,
  atCanoe, canoeAtPutIn, PutInSequence, setConnected, setPlayerCharacter, setPlayerName, step,
} from '../sim/index.ts';
import type { Command, CommandResult, GameEvent, GameState, PlayerId, StepInput } from '../sim/index.ts';
import { standClear } from '../sim/index.ts';
import { portageCommand } from '../sim/index.ts';
import { lineCommand } from './viewmodels/sideactions.ts';
import { canoeName } from '../data/canoe-name.ts';
import { BackdropCanoe } from './backdrop.ts';
import { BUILT_VIEW_FRAME_CAP, BUILT_VIEW_SECONDS, CAMP_BUILD_SECONDS, askEnded, builtPieceOf, crewBuilt, isBuildCommand, ownBuilt } from './builtview.ts';
import type { BuiltView } from './builtview.ts';
import { CarryStore } from './carrystore.ts';
import { adjustWork, prepareBuild, prepareHarvest, stillInReach, workKey } from './fieldwork.ts';
import type { FieldWork, WorkAction } from './fieldwork.ts';
import { InputController } from './input.ts';
import type { InputOutcome, InputSnapshot } from './input.ts';
import type { InterfaceIntent, InterfaceSound } from './intents.ts';
import {
  allowsGameplayInput, createPanelState, isPanelOpen, pausesSimulation, reducePanels, topPanel,
} from './panels.ts';
import type { ConfirmAction, PanelAction, PanelEffect, PanelId, PanelState, ScreenId } from './panels.ts';
import { failureText, keyLabel, refusalText } from './viewmodels/format.ts';
import { partMovedText } from './viewmodels/inventory.ts';
import { ExpeditionLog } from './expedition.ts';
import { jarFoundText } from './viewmodels/notebook.ts';
import type { NoteId } from '../data/bottles.ts';
import { LAST_ACT } from '../data/lastact.ts';
import { GuestLink, HostLink } from '../net/index.ts';
import type { Transport } from '../net/index.ts';
import type { CrewLobby } from './crewlobby.ts';
import type { FeedbackDesk } from './feedback.ts';
import type { FullscreenSwitch } from './fullscreen.ts';
import { HOST_BACK_TEXT, JOIN_PROBLEM_TEXT, leaveText } from './viewmodels/crew.ts';
import { crewName } from './viewmodels/hud.ts';
import { voiceLines } from './voicelines.ts';
import type { VoiceLine } from './voicelines.ts';
import { keepCharacter, keptCharacter } from './viewmodels/cast.ts';
import type { CastDoor, CastView } from './viewmodels/cast.ts';
import { applySettingChange } from './viewmodels/settings.ts';
import type { Tone } from './viewmodels/types.ts';
import { boatOpensOn } from './viewmodels/stations.ts';
import { fireFacing, firesideNote, stationDoor } from './viewmodels/handcraft.ts';

export type SessionStorage = StorageLike & SettingsStorage & {
  /** Browser storage is blocked. These slots last only until the tab reloads. */
  readonly temporarySaves?: true;
};

export interface SessionOptions {
  storage: SessionStorage;
  /** Wall clock in milliseconds, for the "saved at" stamps. */
  now?: () => number;
  /** A fresh seed for each new game: same valley, different loot and weather. */
  randomSeed?: () => number;
  /** The browser asks for less motion: the arrival cards start on Still (`loadSettings`). */
  reducedMotion?: boolean;
}

/** Something that supplies player 0's input for each fixed step in place of the keyboard: the bot. */
export interface StepDriver {
  /** Input for the next 1/60 s step, or null when it has nothing more to do. */
  next(): StepInput | null;
}

/** Things the rest of the client reacts to. */
export type SessionSignal =
  | { type: 'settings_changed'; settings: Settings }
  | { type: 'screen_changed'; screen: ScreenId }
  /** A game was started, loaded or staged: snap the camera, clear the toasts. */
  | { type: 'game_started'; slot: number | null }
  /** Play the reunion only when the story itself brings up the ending card. */
  | { type: 'ending_reached' }
  /** Something is read out loud: this player's or a crewmate's (`voicelines.ts`). */
  | { type: 'voice'; line: VoiceLine }
  /** This player walked out of their own talk: the survivor stops. */
  | { type: 'talk_left'; playerId: PlayerId }
  /** A fresh direction leaves the zoom along its visible bearing. */
  | { type: 'walk_from_build' }
  | { type: 'notice'; text: string; tone: Tone; group?: 'connection' }
  | { type: 'interface_sound'; sound: InterfaceSound }
  | { type: 'saved'; slot: number; reason: AutosaveReason | 'manual' }
  | { type: 'driver_finished' };

/** The seed the lobby backdrop plays on. */
export const BACKDROP_SEED = 20261110;

/** The backdrop is staged afresh this often, so nobody starves or swamps behind the title. */
export const BACKDROP_RESET_SECONDS = 600;

/**
 * The scene behind the lobby: a new game with the hull patched and dry, so
 * it drifts off Home Knoll for as long as the lobby is open. `time` carries
 * the world clock over a reset, so the light does not jump.
 */
function createBackdrop(time?: number): GameState {
  const state = createGame(BACKDROP_SEED);
  state.canoe.hullTier = 1;
  state.canoe.waterLevel = 0;
  if (time !== undefined) state.time = time;
  drainEvents(state);
  return state;
}

/** What the player is told when the browser refuses a save: storage full or blocked. */
const SAVE_REFUSED_TEXT = 'Could not save: the browser refused the write.';

/** Most fixed steps one frame may run. Keeps a very fast replay from freezing the page. */
export const MAXIMUM_STEPS_PER_FRAME = 2400;

const defaultRandomSeed = (): number => Math.floor(Math.random() * 0x7fffffff);

export class Session {
  work: FieldWork | null = null;
  private radioClicks = 0;
  private radioDelay = 0;
  settings: Settings;
  panels: PanelState = createPanelState('lobby');
  /** The game being played, or null in the lobby. */
  game: GameState | null = null;
  /**
   * The player this screen plays: the keys drive them, commands are theirs and
   * the view-models are built for them. Always 0 until the networking step.
   */
  localPlayerId: PlayerId = 0;
  /** Players in a new game, 1 to 4 (`?crew=N`). The extra ones are away stand-ins. */
  crewSize = 1;
  /** The player whose browser runs a shared game. Null while the game is not shared. */
  hostId: PlayerId | null = null;
  /** The name this screen's player goes by in a shared game. Empty: the crew mark's label. */
  playerName = '';
  /**
   * Set this to share every game this session plays. It is called with a fresh
   * link each time a game starts: hand the link every wire a guest arrives on
   * (`link.accept(transport)`).
   */
  onShare: ((link: HostLink) => void) | null = null;
  /** The link to the guests while this session hosts. */
  host: HostLink | null = null;
  /** The link to the host while this session is a guest. Then `game` is the host's state, a beat behind, and nothing here changes it. */
  guest: GuestLink | null = null;
  /** True while this session is a guest in a game and has had no word from the host for a moment: a note stands on the screen. */
  hostQuiet = false;
  /**
   * The crew lobby: hosting a room on the relay and joining one. Null in a game
   * built without a relay address: then the lobby has no crew entries and none of it runs.
   */
  crew: CrewLobby | null = null;
  /** The feedback desk: a play tester's note for Luc (`feedback.ts`). Null until `main.ts` makes one: then the panel does not open. */
  feedback: FeedbackDesk | null = null;
  /** Full screen (`fullscreen.ts`). Null until `main.ts` makes one: then no menu has the line. */
  fullscreen: FullscreenSwitch | null = null;
  /**
   * The pick screen, while it is open: the door it was opened from and the card marked (`viewmodels/cast.ts`).
   * Null the rest of the time. Nothing is started, saved or sent while it stands.
   */
  cast: CastView | null = null;
  /** The slot the game autosaves into. Null for a staged game that never saves. */
  slot: number | null = null;
  /** The scene behind the lobby: a game nobody plays. */
  backdrop: GameState = createBackdrop();
  /** The canoe that scene shows: the one of the save played last, worn over the scene's own (`backdrop.ts`). */
  readonly backdropCanoe = new BackdropCanoe();
  readonly input: InputController;
  /** True while the tab is hidden. */
  hidden = false;
  /** Debug: hold the simulation still for a staged shot. */
  frozen = false;
  /** Debug: simulated seconds per real second. */
  timeScale = 1;
  /** Seconds the simulation advanced in the last `advance`. */
  simulatedSeconds = 0;
  /** The input the last step ran with. */
  lastInput: StepInput = { ...NEUTRAL_INPUT };
  /** What the last rebind did, for the controls tab. */
  bindingNotice = '';
  /**
   * The built view, while it holds the screen: the player just built this piece from the canoe builder, or a
   * crewmate did (`by`). The panel steps aside during a short zoom
   * (`builtview.ts`). Null the rest of the time.
   */
  builtView: BuiltView | null = null;
  /**
   * True while Tom's trip plan stands over a new game: from the start until the first stroke or step, a panel opening,
   * or its Close. It is no panel: nothing pauses and the keys stay the game's.
   */
  tripPlan = false;
  private putIn?: PutInSequence;

  /** Only the player who started the journey guides the inspection. Other crew can still board. */
  get shore(): PutInSequence | undefined {
    if (!this.putIn || !this.game || this.guest || this.localPlayerId !== 0) return undefined;
    return this.putIn.available(this.game, playerOf(this.game, 0)) ? this.putIn : undefined;
  }

  private shoreAction(bail: boolean): boolean {
    const shore = this.shore;
    if (!shore || !this.game || this.paused || this.driver || !allowsGameplayInput(this.panels)) return false;
    if (bail && this.game.canoe.waterLevel === 0) return false;
    if (!bail) this.tripPlan = false;
    if (shore.phase === 'board' || shore.phase === 'look') {
      this.dispatch({ type: 'board' });
    } else {
      shore.press(this.game, playerOf(this.game, 0), bail);
      this.sound('click');
    }
    return true;
  }

  private readonly store: SaveStore;
  readonly expedition: ExpeditionLog;
  private readonly storage: SessionStorage;
  private readonly now: () => number;
  private readonly randomSeed: () => number;
  private autosaver: Autosaver | null = null;
  /**
   * True from a refused save until the next save that works. An autosave
   * refused in that stretch says nothing more: the player has been told.
   */
  private saveRefused = false;
  readonly temporarySaves: boolean;

  get unsaved(): boolean {
    return this.slot !== null && this.saveRefused;
  }
  private driver: StepDriver | null = null;
  private driverCarry = 0;
  /** The ending card, waiting for the plane to go on: the fire it belongs to (its lighting time) and when it opens. */
  private endingDue: { litAt: number; at: number } | null = null;
  /**
   * In a crew: this player has asked for a piece from the canoe builder, and the host or the crew has yet to answer.
   * The build's own event begins their view, however long the vote takes. A refusal or a failed vote ends the ask.
   */
  private builtAsked = false;
  private summaries: SlotSummary[] | null = null;
  private readonly listeners = new Set<(signal: SessionSignal) => void>();

  constructor(options: SessionOptions) {
    this.storage = options.storage;
    this.expedition = new ExpeditionLog(options.storage);
    this.temporarySaves = options.storage.temporarySaves === true;
    this.now = options.now ?? (() => Date.now());
    this.randomSeed = options.randomSeed ?? defaultRandomSeed;
    this.store = createSaveStore(options.storage, this.now);
    this.settings = loadSettings(options.storage, { reducedMotion: options.reducedMotion === true });
    this.input = new InputController({
      keyBindings: this.settings.controls.keyBindings,
      mouseSensitivity: this.settings.controls.mouseSensitivity,
      invertY: this.settings.controls.invertY,
    });
  }

  // --- Reading ----------------------------------------------------------------

  get screen(): ScreenId {
    return this.panels.screen;
  }

  /** The state to draw: the game, or the lobby backdrop. */
  get activeState(): GameState {
    return this.game ?? this.backdrop;
  }

  /** True while two or more players are playing (not away): then nothing pauses the game. */
  get crewed(): boolean {
    return this.game !== null && connectedPlayers(this.game).length >= 2;
  }

  /**
   * In solo play the world keeps moving during map reading, conversations
   * and build inspections. Hiding the tab still pauses it. Crew play runs on.
   */
  get paused(): boolean {
    if (this.screen === 'game' && this.frozen) return true;
    if (this.crewed) return false;
    if (this.hidden) return true;
    return this.screen === 'game' && (this.work !== null || (!this.builtView && pausesSimulation(this.panels)));
  }

  get hasDriver(): boolean {
    return this.driver !== null;
  }

  /** One summary per save slot. Cached; refreshed after every write. */
  slotSummaries(): SlotSummary[] {
    this.summaries ??= this.store.list();
    return this.summaries;
  }

  /** The slot with the newest save, or null. */
  latestSlot(): number | null {
    const filled = this.slotSummaries().filter((summary) => !summary.empty && !summary.corrupt);
    if (filled.length === 0) return null;
    return filled.reduce((newest, summary) => (summary.savedAt > newest.savedAt ? summary : newest)).slot;
  }

  wallClock(): number {
    return this.now();
  }

  subscribe(listener: (signal: SessionSignal) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private signal(signal: SessionSignal): void {
    for (const listener of this.listeners) listener(signal);
  }

  private notice(text: string, tone: Tone = 'info'): void {
    this.signal({ type: 'notice', text, tone });
  }

  private sound(sound: InterfaceSound): void {
    this.signal({ type: 'interface_sound', sound });
  }

  // --- Games and save slots ---------------------------------------------------

  /**
   * Start a new game in a slot, replacing whatever was there. `character` is who this screen's player picked to be
   * (the pick screen): it is on the player before the game is saved, shared or shown. Left out: nobody was picked.
   */
  newGame(slot: number, character?: CharacterId): boolean {
    if (!Number.isInteger(slot) || slot < 0 || slot >= SAVE_SLOT_COUNT) return false;
    const state = createGame(this.randomSeed(), { difficulty: this.settings.gameplay.difficulty, crew: this.crewSize, start: 'island' });
    this.onlyLocalPlayerPresent(state);
    if (character) setPlayerCharacter(state, playerOf(state, this.localPlayerId).id, character);
    this.enterGame(state, slot, false);
    this.saveNow();
    // Tom's trip plan, once, before the paddle: it stands over the start and is the notebook's first page (`notebook.ts`).
    this.tripPlan = !this.driver;
    return true;
  }

  /** Load a slot. False, with a notice, when it is empty or unreadable. */
  loadGame(slot: number): boolean {
    const result = this.store.load(slot);
    if (!result.ok) {
      this.notice(LOAD_FAILURE_WORDS[result.reason] || 'That slot is empty.', 'warning');
      this.sound('error');
      return false;
    }
    // A save from a shared game: the others are not here now. They keep their place for when they are.
    this.onlyLocalPlayerPresent(result.state);
    // A save from before a thing was solid may have someone standing in it: they step clear (Luc, Round 4).
    standClear(result.state);
    this.enterGame(result.state, slot);
    return true;
  }

  /** Everyone but the player this screen plays is away, until someone joins as them. */
  private onlyLocalPlayerPresent(state: GameState): void {
    for (const player of state.players) setConnected(state, player.id, player.id === playerOf(state, this.localPlayerId).id, true);
  }

  // --- The pick screen ----------------------------------------------------------

  /** Who this browser's player was last time, or the first of the cast. */
  keptCharacter(): CharacterId {
    return keptCharacter(this.storage);
  }

  /**
   * The pick a join went out with, while no game has started: a join that failed after the pick (no such crew, a
   * full canoe, the relay down) is tried again from the join card with the same pick, not the screen again (the
   * master review of round 4, finding 8).
   */
  private joinPick: CharacterId | null = null;

  /** Show the pick screen for a door, with last time's pick marked. Nothing else happens until the player picks. */
  private openCast(door: CastDoor): void {
    if (this.game) return;
    this.cast = { door, marked: this.keptCharacter() };
    // If the panel did not open (a menu in the way), `applyPanels` lets go of the screen again.
    this.applyPanels({ type: 'open', panel: 'character_select' });
  }

  /** The player pressed the screen's one button: keep the pick for next time, then start, or join. */
  private confirmCast(): void {
    const cast = this.cast;
    if (!cast) return;
    keepCharacter(this.storage, cast.marked);
    if (cast.door.kind === 'new_game') {
      if (this.newGame(cast.door.slot, cast.marked)) this.sound('click');
      return;
    }
    // Back on the join card, which says how the line is doing, as it always has. The join goes out now, with the pick.
    this.applyPanels({ type: 'close' }, true);
    this.joinPick = cast.marked;
    this.crew?.join(cast.marked);
    this.sound('click');
  }

  /** Load the newest save. */
  continueGame(): boolean {
    const slot = this.latestSlot();
    return slot !== null && this.loadGame(slot);
  }

  deleteSave(slot: number): void {
    this.store.remove(slot);
    this.expedition.remove(slot);
    this.summaries = null;
  }

  /** Put a prepared state in play without a save slot. For the bot and staged shots. */
  adoptGame(state: GameState): void {
    this.enterGame(state, null);
  }

  private enterGame(state: GameState, slot: number | null, restoreNotes = true): void {
    // A game of this session's own: no longer anyone's guest, and the old game's guests are let go.
    if (this.guest) this.leaveHost();
    this.stopSharing();
    this.work = null;
    this.game = state;
    this.joinPick = null;
    this.putIn = canoeAtPutIn(state) ? new PutInSequence(state) : undefined;
    this.tripPlan = false;
    this.slot = slot;
    this.driver = null;
    this.driverCarry = 0;
    this.frozen = false;
    this.endBuiltView();
    this.builtAsked = false;
    this.autosaver = slot === null ? null : createAutosaver(this.store, slot, this.settings.gameplay.autosaveIntervalSeconds);
    this.saveRefused = false;
    // A drained plane event won't repeat on load. Older saves beyond the deadline were already in free play.
    const litAt = state.beaconLitAt;
    this.endingDue = litAt !== undefined && state.flags.plane_passed && state.endingDismissed !== true
      && (state.time < litAt + LAST_ACT.endingCardSeconds || state.endingDismissed === false)
      ? { litAt, at: litAt + LAST_ACT.endingCardSeconds } : null;
    // The difficulty setting is global: it follows the player into every save.
    if (state.difficulty !== this.settings.gameplay.difficulty) {
      dispatch(state, { type: 'set_difficulty', difficulty: this.settings.gameplay.difficulty });
    }
    this.share();
    this.input.releaseAll();
    this.applyPanels({ type: 'show_screen', screen: 'game' });
    this.signal({ type: 'screen_changed', screen: 'game' });
    this.expedition.start(state, slot, restoreNotes);
    this.signal({ type: 'game_started', slot });
  }

  /**
   * Share the game on the screen, if `onShare` is set and it is not shared
   * already. Every new game does this by itself; call it after setting
   * `onShare` in the middle of one.
   */
  share(): void {
    const game = this.game;
    if (!game || !this.onShare || this.host || this.guest) return;
    if (this.playerName !== '') setPlayerName(game, this.localPlayerId, this.playerName);
    this.host = new HostLink({ game, hostPlayerId: this.localPlayerId });
    this.hostId = this.localPlayerId;
    this.onShare(this.host);
  }

  /** Only the latest connection status is true, even on a quick reconnect. */
  announceConnection(text: string, tone: Tone): void {
    this.signal({ type: 'notice', text, tone, group: 'connection' });
  }

  /** Save the running game into its slot right now. */
  saveNow(): boolean {
    return this.writeSave(this.game);
  }

  private writeSave(game: GameState | null): boolean {
    if (!game || this.slot === null) return false;
    const saved = this.store.save(this.slot, game);
    this.summaries = null;
    this.saveRefused = !saved;
    if (saved) {
      this.expedition.save();
      this.signal({ type: 'saved', slot: this.slot, reason: 'manual' });
    }
    else this.notice(SAVE_REFUSED_TEXT, 'danger');
    return saved;
  }

  /** Only the copy says guests have left. A refused write must leave the live room intact. */
  private departureState(): GameState | null {
    if (!this.game || !this.host) return this.game;
    const state = structuredClone(this.game);
    this.onlyLocalPlayerPresent(state);
    return state;
  }

  exportSave(): string | null {
    if (this.slot === null || !this.game || this.guest) return null;
    return serialize(this.departureState()!, this.now());
  }

  /** The file picker can outlive the menu. Recheck the slot before writing, even if another tab filled it. */
  importSave(slot: number, text: string): void {
    if (this.game || topPanel(this.panels) !== 'save_slots') return;
    this.summaries = null;
    if (!this.store.list()[slot]?.empty) {
      this.notice('Choose an empty slot for the import.', 'warning');
      return;
    }
    try {
      const result = deserialize(text);
      if (!result.ok) {
        this.notice(LOAD_FAILURE_WORDS[result.reason] || 'This file is empty.', 'warning');
        return;
      }
      this.onlyLocalPlayerPresent(result.state);
      standClear(result.state);
      if (!this.store.save(slot, result.state)) this.notice(SAVE_REFUSED_TEXT, 'danger');
      else {
        this.expedition.remove(slot);
        this.notice(`Imported into slot ${slot + 1}.`, 'good');
      }
    } catch {
      this.notice(LOAD_FAILURE_WORDS.corrupt, 'warning');
    }
  }

  /** Stop sharing the game: every guest is told, and their players stay in the game, away. */
  stopSharing(): void {
    this.host?.close();
    this.host = null;
    this.hostId = null;
  }

  /**
   * Join someone else's game over `transport`. This session becomes a guest:
   * it sends its keys and its commands and shows the host's state. It stays in
   * the lobby until the host answers.
   */
  joinGame(transport: Transport, options: { name: string; key: string; character?: CharacterId }): GuestLink | null {
    if (this.game && !this.quitToLobby()) {
      transport.close();
      return null;
    }
    this.guest?.close();
    // The guest's own pack and meters, kept in this browser under the name it plays as.
    this.guest = new GuestLink(transport, { ...options, carry: new CarryStore(options.name, this.storage) });
    return this.guest;
  }

  /**
   * The page is going. A guest says so to the host; a host tells its guests
   * and saves, with their players away.
   */
  pageClosing(): void {
    this.guest?.close();
    this.stopSharing();
    this.crew?.pageClosing();
    this.saveNow();
  }

  /** A guest goes back to the lobby: the wire is closed and nothing of the host's game is kept. */
  private leaveHost(): void {
    this.guest?.close();
    this.guest = null;
    this.builtAsked = false;
    this.hostQuiet = false;
    this.hostId = null;
    this.localPlayerId = 0;
    if (!this.game) return;
    this.work = null;
    this.game = null;
    this.input.releaseAll();
    this.applyPanels({ type: 'show_screen', screen: 'lobby' });
    this.signal({ type: 'screen_changed', screen: 'lobby' });
  }

  /** Save and go back to the lobby. */
  quitToLobby(): boolean {
    if (this.guest) {
      this.leaveHost();
      return true;
    }
    if (this.slot !== null && !this.writeSave(this.departureState())) {
      this.applyPanels({ type: 'ask_confirm', action: { type: 'quit_to_lobby', retry: true } });
      return false;
    }
    this.returnToLobby();
    return true;
  }

  private returnToLobby(): void {
    this.stopSharing();
    this.work = null;
    this.game = null;
    this.slot = null;
    this.autosaver = null;
    this.driver = null;
    this.frozen = false;
    this.input.releaseAll();
    this.applyPanels({ type: 'show_screen', screen: 'lobby' });
    this.signal({ type: 'screen_changed', screen: 'lobby' });
  }

  /** The tab was hidden or shown. Hiding pauses, releases every key and saves. */
  setHidden(hidden: boolean): void {
    if (hidden === this.hidden) return;
    this.hidden = hidden;
    if (hidden) {
      // Nobody is looking: the built view is over.
      this.endBuiltView();
      this.blur();
      if (this.game && this.slot !== null) this.saveNow();
      // A hidden tab may be killed without a word: a guest writes its carry now.
      this.guest?.keepCarry();
    } else {
      // A guest hidden for a while may have been marked away: ask straight back in.
      this.guest?.knock();
    }
  }

  // --- Driving ----------------------------------------------------------------

  /** Hand the controls to a driver (the bot). It plays until it returns null. */
  attachDriver(driver: StepDriver | null): void {
    this.driver = driver;
    this.driverCarry = 0;
    this.input.releaseAll();
  }

  /**
   * One frame. Steps the simulation unless paused, then drains its events
   * once and returns them for the app to fan out. `cameraYaw` is the bearing
   * the camera looks along, for camera-relative walking.
   */
  advance(frameSeconds: number, cameraYaw: number): GameEvent[] {
    this.simulatedSeconds = 0;
    this.followBuiltView(frameSeconds);
    this.followWork(frameSeconds);
    if (this.guest) return this.advanceAsGuest(this.guest, frameSeconds, cameraYaw);
    if (!this.game) {
      this.driftBackdrop(frameSeconds);
      return [];
    }
    const game = this.game;
    if (!this.paused) {
      const seconds = frameSeconds * this.timeScale;
      if (this.driver) this.stepWithDriver(game, seconds);
      else this.stepWithKeys(game, seconds, cameraYaw);
    }
    const events = drainEvents(game);
    // The guests get the frame's events and, about 15 times a second, the state.
    this.host?.afterFrame(events, frameSeconds, this.panels.fireFacing !== undefined);
    this.followEvents(game, events);
    this.followCrewBuilds(game, events);
    const reason = this.autosaver?.update(game, events, frameSeconds) ?? null;
    if (reason !== null && this.slot !== null) {
      this.summaries = null;
      this.saveRefused = false;
      this.expedition.save();
      this.signal({ type: 'saved', slot: this.slot, reason });
    } else if (this.autosaver?.refused && !this.saveRefused) {
      // Said once for the whole bad stretch, in the hand save's words. The autosaver waits a full interval before the clock tries again.
      this.saveRefused = true;
      this.notice(SAVE_REFUSED_TEXT, 'danger');
    }
    return events;
  }

  /** The lobby's backdrop drifts on; it is staged afresh now and then. */
  private driftBackdrop(frameSeconds: number): void {
    if (this.backdrop.playedSeconds >= BACKDROP_RESET_SECONDS) this.backdrop = createBackdrop(this.backdrop.time);
    this.backdropCanoe.drift(this.backdrop, this, this.store, frameSeconds, this.hidden);
  }

  /**
   * What the panels do by themselves: the conversation follows the local player's talk, and the ending card follows
   * the last act. Lighting Dad's fire no longer opens it: the fire catches, the plane comes over (`plane_passed`), and
   * the card opens when the plane has gone on (`data/lastact.ts`). A game lit with no clock (no `beaconLitAt`) opens
   * it at once, as before.
   */
  private followEvents(game: GameState, events: readonly GameEvent[]): void {
    this.applyPanels({ type: 'sync_dialogue', open: playerOf(game, this.localPlayerId).dialogue !== null }, true);
    if (this.panels.fireFacing !== undefined) {
      const { moveX, moveY, jump } = this.lastInput;
      const facing = moveX || moveY || jump || this.work ? undefined : fireFacing(game, this.localPlayerId);
      if (facing !== this.panels.fireFacing) this.panels = { ...this.panels, fireFacing: facing };
    }
    this.expedition.record(events);
    if (!this.driver) {
      for (const event of events) {
        if (event.type === 'dialogue_closed' && event.playerId === this.localPlayerId) this.signal({ type: 'talk_left', playerId: this.localPlayerId });
      }
      for (const line of voiceLines(game, events, this.localPlayerId)) this.signal({ type: 'voice', line });
    }
    this.followJars(game, events);
    if (events.some((event) => event.type === 'game_completed') && game.beaconLitAt === undefined) this.openEndingCard();
    if (events.some((event) => event.type === 'plane_passed') && game.beaconLitAt !== undefined) {
      this.endingDue = { litAt: game.beaconLitAt, at: game.beaconLitAt + LAST_ACT.endingCardSeconds };
    }
    if (this.endingDue !== null && game.beaconLitAt === this.endingDue.litAt && game.time >= this.endingDue.at) {
      this.endingDue = null;
      if (!this.guest) game.endingDismissed = false;
      this.openEndingCard();
    }
  }

  private openEndingCard(): void {
    this.applyPanels({ type: 'close_all' }, true);
    this.applyPanels({ type: 'open', panel: 'credits' });
    this.signal({ type: 'ending_reached' });
  }

  /**
   * A jar this screen's player just found opens on its card, whole: a jar is read, never a toast. Not while a driver
   * plays (nobody would close it), and when a conversation or a menu is in the way, a note says where it is instead.
   * A crewmate's find is a note (`toasts.ts`), and everybody hears it read (`voicelines.ts`).
   */
  private followJars(game: GameState, events: readonly GameEvent[]): void {
    let found: BottleId | null = null;
    for (const event of events) if (event.type === 'bottle_found' && event.playerId === this.localPlayerId) found = event.bottleId;
    if (this.followDadsTin(events)) return;
    for (const event of events) {
      if (event.type !== 'pilot_read' || event.playerId !== this.localPlayerId || this.driver) continue;
      this.applyPanels({ type: 'show_note', page: event.page, card: true }, true);
      if (!this.isOpen('notebook')) this.notice('A page from Fishhook is in your notebook.', 'good');
      return;
    }
    if (found === null || this.driver) return;
    this.applyPanels({ type: 'show_note', page: found, card: true }, true);
    if (!this.isOpen('notebook')) this.notice(jarFoundText(found, game.bottlesFound.length), 'good');
  }

  /**
   * Dad's tin, taken from under the leaning pine by this screen's player (the side lakes, BUILD.md section 7): his line
   * opens on its card, as a jar does. True when it did.
   */
  private followDadsTin(events: readonly GameEvent[]): boolean {
    const taken = events.some((event) => event.type === 'item_gained' && event.itemId === 'dads_tin'
      && event.playerId === this.localPlayerId && event.givenBy === undefined && event.dropId === undefined);
    if (!taken || this.driver) return false;
    this.applyPanels({ type: 'show_note', page: 'dads_line', card: true }, true);
    if (!this.isOpen('notebook')) this.notice('Dad’s letter is in your notebook.', 'good');
    return true;
  }

  /**
   * One frame as a guest. Nothing is stepped here: the keys go to the host,
   * and the game is whatever the host last said, drawn a beat behind and
   * smoothed. Hands the look, the HUD and the sound what a solo frame does:
   * a state, the frame's events, the local player.
   */
  private advanceAsGuest(guest: GuestLink, frameSeconds: number, cameraYaw: number): GameEvent[] {
    guest.update(frameSeconds);
    if (guest.status === 'refused' || guest.status === 'closed') {
      const reason = guest.leaveReason ?? 'closed';
      // When it was the line that went and not the host's doing, the crew lobby knows why.
      // A link told no before it was ever seated ends `refused`: one that ends `closed` was playing in this crew.
      const wasSeated = guest.status === 'closed';
      const lineFailure = this.crew?.guestEnded(guest.leaveReason, wasSeated) ?? null;
      this.leaveHost();
      this.notice(lineFailure !== null ? JOIN_PROBLEM_TEXT[lineFailure] : leaveText(reason, wasSeated), 'warning');
    }
    const view = this.guest?.status === 'playing' ? this.guest.view() : null;
    if (!view) {
      this.driftBackdrop(frameSeconds);
      return [];
    }
    // No word from the host: a note stands on the screen for as long as that lasts. When it ends, say so once.
    if (guest.hostQuiet !== this.hostQuiet) {
      this.hostQuiet = guest.hostQuiet;
      if (!this.hostQuiet && this.game !== null) this.announceConnection(HOST_BACK_TEXT, 'good');
    }
    const arrived = this.game === null || this.localPlayerId !== guest.playerId;
    const playedBefore = this.game?.playedSeconds ?? view.playedSeconds;
    this.game = view;
    this.localPlayerId = guest.playerId;
    this.joinPick = null;
    this.hostId = guest.hostId;
    if (arrived) {
      this.endingDue = null;
      this.slot = null;
      this.autosaver = null;
      this.driver = null;
      this.frozen = false;
      this.input.releaseAll();
      this.applyPanels({ type: 'show_screen', screen: 'game' });
      this.signal({ type: 'screen_changed', screen: 'game' });
      this.expedition.start(view, null);
      this.signal({ type: 'game_started', slot: null });
    }
    this.simulatedSeconds = Math.max(0, Math.min(0.25, view.playedSeconds - playedBefore));

    const input = this.sampleKeys(cameraYaw);
    this.lastInput = input;
    guest.sendInput(input, this.panels.fireFacing !== undefined);
    // The keys just walked this guest's own figure: draw it, and aim the camera, where it is now and not a frame late.
    const walked = guest.view() ?? view;
    this.game = walked;

    for (const outcome of guest.takeResults()) {
      const result = outcome.result;
      // The host would not build it: there is nothing to show. Told only that a vote is open already, an ask of
      // this player's own may be that vote: it stands.
      if (!result.ok && result.reason !== 'vote_open' && isBuildCommand(outcome.command)) this.builtAsked = false;
      const toldByEvent = outcome.command.type === 'scavenge' && !result.ok && result.reason === 'missing_requirements';
      const partMoved = outcome.quiet ? null : partMovedText(outcome.command, result);
      if (partMoved) this.notice(partMoved, 'warning');
      if (!result.ok && !outcome.quiet && !toldByEvent) {
        this.notice(failureText(result.reason, result.missing), 'warning');
        this.sound('error');
      }
    }
    const events = guest.takeEvents();
    this.followEvents(walked, events);
    this.followCrewBuilds(walked, events);
    return events;
  }

  private stepWithKeys(game: GameState, seconds: number, cameraYaw: number): void {
    const input = this.sampleKeys(cameraYaw);
    this.lastInput = input;
    // The trip plan goes at the first stroke, turn or step. Bailing first is what it asks for: that keeps it up.
    if (this.tripPlan && (input.paddle !== 0 || input.steer !== 0 || input.moveX !== 0 || input.moveY !== 0)) this.tripPlan = false;
    const before = game.playedSeconds;
    let remaining = seconds;
    const inputs = this.host ? this.host.crewInput(input, this.localPlayerId) : this.crewInput(input, this.localPlayerId);
    while (remaining > 1e-9) {
      const chunk = Math.min(remaining, TUNING.maximumFrameSeconds);
      step(game, inputs, chunk, this.putIn);
      if (this.putIn && !canoeAtPutIn(game)) this.putIn = undefined;
      remaining -= chunk;
    }
    this.simulatedSeconds = game.playedSeconds - before;
  }

  /** One player's input as a crew's: everyone else holds still. */
  private crewInput(input: StepInput, playerId: PlayerId): (StepInput | undefined)[] {
    const inputs: (StepInput | undefined)[] = [];
    inputs[playerId] = input;
    return inputs;
  }

  private stepWithDriver(game: GameState, seconds: number): void {
    this.driverCarry += seconds;
    let steps = 0;
    while (this.driverCarry >= FIXED_STEP && steps < MAXIMUM_STEPS_PER_FRAME && this.driver) {
      const input = this.driver.next();
      if (input === null) {
        // Hand the game back to the player: normal speed, no key left held.
        this.driver = null;
        this.driverCarry = 0;
        this.timeScale = 1;
        this.lastInput = { ...NEUTRAL_INPUT };
        this.input.releaseAll();
        this.signal({ type: 'driver_finished' });
        break;
      }
      this.lastInput = input;
      step(game, this.host ? this.host.crewInput(input, 0) : input, FIXED_STEP);
      this.driverCarry -= FIXED_STEP;
      steps += 1;
      // A panel that pauses (the credits) stops the replay on the spot.
      if (game.events.some((event) => event.type === 'game_completed')) break;
    }
    if (steps === MAXIMUM_STEPS_PER_FRAME) this.driverCarry = 0;
    this.simulatedSeconds = steps * FIXED_STEP;
  }

  // --- Commands ---------------------------------------------------------------

  /**
   * Send a command to the rules engine. The one door for the keyboard, the UI
   * and the bot. A refusal becomes a notice saying what is missing, unless
   * `quiet` (the bot probes with commands it expects to be refused).
   */
  dispatch(command: Command, quiet = false): CommandResult {
    if (!this.game) return { ok: false, reason: 'unknown_id', missing: null };
    if (this.guest) {
      // The host runs it. Its answer comes back in a later frame; a refusal is told then.
      this.guest.sendCommand(command, quiet);
      // The host runs it, and asks the crew first: the build's event begins the view (`followCrewBuilds`).
      if (!quiet && this.fromBuilder(command)) this.builtAsked = true;
      return { ok: true, gained: [], spent: [] };
    }
    const result = dispatch(this.game, command, this.localPlayerId);
    if (this.fishing) this.input.releaseAll();
    if (result.ok && !quiet && this.fromBuilder(command)) {
      // In a crew a build asks first (`sim/vote.ts`): an ok that opened a vote has built nothing yet, and the
      // build's event begins the view. Alone it is built already, and the view begins now.
      if (this.game.vote !== undefined) this.builtAsked = true;
      else this.beginBuiltView(command);
    }
    // A node that needs a tool says so itself, with a `harvest_blocked` event: no second notice.
    const toldByEvent = command.type === 'scavenge' && !result.ok && result.reason === 'missing_requirements';
    const partMoved = quiet ? null : partMovedText(command, result);
    if (partMoved) this.notice(partMoved, 'warning');
    if (!result.ok && !quiet && !toldByEvent) {
      this.notice(failureText(result.reason, result.missing), 'warning');
      this.sound('error');
    }
    return result;
  }

  private startWork(work: FieldWork): void {
    this.input.releaseAll();
    this.work = work;
    this.radioClicks = 0;
    this.sound('open');
  }

  private followWork(seconds: number): void {
    const work = this.work;
    if (!work) return;
    if (!this.game || this.builtView || this.screen !== 'game'
        || topPanel(this.panels) !== (work.command.type === 'scavenge' ? null : 'canoe_builder')) {
      this.work = null;
      return;
    }
    if (!stillInReach(work, this.game, this.localPlayerId)) {
      this.work = null;
      this.notice('The crew moved on. Check the site again.', 'warning');
      return;
    }
    if (this.radioClicks && work.ready && (this.radioDelay -= seconds) <= 0) {
      this.radioClicks--;
      this.radioDelay = .19;
      this.sound('click');
    }
  }

  private workAction(action: WorkAction): void {
    const work = this.work;
    if (!work || !this.game) return;
    if (action.move === 'cancel') {
      this.work = null;
      this.sound('close');
    } else if (action.move === 'apply') {
      if (!work.ready) return;
      this.work = null;
      if (!stillInReach(work, this.game, this.localPlayerId)) return;
      if (this.dispatch(work.command).ok) this.sound('click');
    } else {
      const before = work.ready;
      const position = work.value;
      adjustWork(work, action);
      if (before !== work.ready && work.ready && work.kind === 'radio') {
        this.radioClicks = 2;
        this.radioDelay = .19;
        this.sound('click');
      } else if (position !== work.value) this.sound(work.kind === 'radio' || work.kind === 'sight' ? 'hover' : 'click');
    }
  }

  // --- The built view ---------------------------------------------------------

  /** True for a build the player asks for by their own hand at the canoe builder. The bot's and a staged game's are not. */
  private fromBuilder(command: Command): boolean {
    return isBuildCommand(command) && !this.driver && this.screen === 'game' && !this.hidden && topPanel(this.panels) === 'canoe_builder';
  }

  /** Alone: the rules have just built the piece from the canoe builder, and the built view begins at once. */
  private beginBuiltView(command: Command): void {
    const piece = this.game ? builtPieceOf(command, this.game) : null;
    if (!piece || this.settings.accessibility.reduceCameraMotion) return;
    this.builtView = { piece, secondsLeft: BUILT_VIEW_SECONDS };
    this.input.releaseAll();
  }

  /** Once a frame: run the built view's clock, and end it when its time or its panel is gone. */
  private followBuiltView(frameSeconds: number): void {
    if (!this.builtView) return;
    const onScreen = this.game !== null && this.screen === 'game' && !this.hidden;
    // A piece built in a crew is shown whatever this player has open. One built alone, only at the builder.
    const inCrew = this.builtView.by !== undefined || this.builtView.asked === true;
    if (!onScreen || (!inCrew && topPanel(this.panels) !== 'canoe_builder')) {
      this.endBuiltView();
      return;
    }
    this.builtView.secondsLeft -= Math.min(frameSeconds, BUILT_VIEW_FRAME_CAP);
    if (this.builtView.secondsLeft <= 0) this.endBuiltView();
  }

  /**
   * A piece was built in a crew: its event has reached this screen, and the built view begins here, whatever this
   * player is doing. A crewmate's piece comes with their name. This player's own comes when they asked for it at
   * the builder and the crew said yes, however long that took: a vote that fails ends the ask and shows nothing.
   * A player already steering or walking keeps control, with the normal build toast.
   */
  private followCrewBuilds(game: GameState, events: readonly GameEvent[]): void {
    const own = this.builtAsked ? ownBuilt(events, this.localPlayerId) : null;
    if (own || askEnded(events, this.localPlayerId)) this.builtAsked = false;
    if (this.driver || this.hidden || this.screen !== 'game' || this.settings.accessibility.reduceCameraMotion) return;
    const built = crewBuilt(events, game, this.localPlayerId);
    if (!built && !own) {
      // Only the builder sees the shore reveal. A crew member can keep working
      // while another packs. Wait for the authoritative change, never a request.
      if (topPanel(this.panels) !== 'canoe_builder' || this.panels.boatTab !== 'camp') return;
      for (const event of events) {
        if (event.type !== 'camp_changed' || event.playerId !== this.localPlayerId) continue;
        this.builtView = {
          piece: { kind: 'camp', action: event.action, stations: event.stations },
          secondsLeft: event.action === 'build' ? CAMP_BUILD_SECONDS : BUILT_VIEW_SECONDS,
        };
        this.input.releaseAll();
      }
      return;
    }
    const { moveX, moveY, steer, paddle } = this.lastInput;
    if (allowsGameplayInput(this.panels) && (moveX || moveY || steer || paddle)) return;
    this.builtView = built ? { piece: built.piece, secondsLeft: BUILT_VIEW_SECONDS, by: built.by } : { piece: own!, secondsLeft: BUILT_VIEW_SECONDS, asked: true };
    this.input.releaseAll();
  }

  /** Only a deliberate step out of a zoom takes a held run key with it. */
  endBuiltView(walking = false): void {
    if (this.builtView && !walking) this.input.releaseAll();
    this.builtView = null;
  }

  // --- Keys -------------------------------------------------------------------

  /** Aboard with the map open and nothing over it: the one panel the auto-paddle goes on under (feedback 60). */
  get mapOverCanoe(): boolean {
    return this.game !== null && !this.driver && !this.work && !this.paused && this.screen === 'game'
      && this.panels.stack.length === 1 && topPanel(this.panels) === 'map' && playerOf(this.game, this.localPlayerId).mode === 'canoe';
  }

  private sampleKeys(cameraYaw: number): StepInput {
    return this.mapOverCanoe ? this.input.sampleUnderMap(cameraYaw) : this.input.sample(this.inputSnapshot(), cameraYaw);
  }

  /** The camera's owner turns it once round the canoe (`app.ts`). */
  onLookAround: (() => void) | null = null;

  /** What the input layer needs from the game, or null when keys do not drive it. */
  inputSnapshot(): InputSnapshot | null {
    const game = this.game;
    if (!game || this.driver || this.fishing || this.work || this.paused || !allowsGameplayInput(this.panels)) return null;
    const player = playerOf(game, this.localPlayerId);
    return {
      // Under the canoe the walk keys walk, the interact key rests, and the portage key sets it down (`sim/portage.ts`).
      mode: player.mode === 'canoe' ? 'canoe' : 'foot',
      interactable: player.mode === 'portage' ? null : selectInteractable(game, this.localPlayerId),
      portage: portageCommand(game, this.localPlayerId),
      line: lineCommand(game, this.localPlayerId),
      sailRaised: game.canoe.sailRaised,
      quick: quickSlotsOf(game, player),
    };
  }

  get fishing() {
    return this.game && this.screen === 'game' && !this.panels.stack.length
      ? playerOf(this.game, this.localPlayerId).fishing : undefined;
  }

  keyDown(keyCode: string, repeat = false): void {
    if (this.fishing) {
      if (!repeat && !this.paused) {
        if (keyCode === 'Escape') this.dispatch({ type: 'fish', action: 'leave' });
        if (keyCode === 'Space') this.dispatch({ type: 'fish', action: 'press' });
      }
      return;
    }
    if (this.work) {
      const action = workKey(this.work.kind, keyCode, repeat);
      if (action) this.workAction(action);
      return;
    }
    if (this.builtView) {
      // Step or paddle straight out of the zoom. A crew vote may have
      // finished over a different menu, which keeps its original controls.
      if (repeat) return;
      const builder = topPanel(this.panels) === 'canoe_builder';
      const mode = this.game && playerOf(this.game, this.localPlayerId).mode === 'canoe' ? 'canoe' : 'foot';
      const step = builder || allowsGameplayInput(this.panels) ? actionForKey(this.input.keyBindings, keyCode, mode) : null;
      if (step === 'run') {
        this.input.keyDown(keyCode, false, null);
        return;
      }
      const walking = step === 'moveForward' || step === 'moveBack' || step === 'moveLeft' || step === 'moveRight';
      const paddling = step === 'paddle' || step === 'backPaddle' || step === 'steerPort' || step === 'steerStarboard';
      this.endBuiltView(walking || paddling);
      if (!walking && !paddling) return;
      if (builder) this.applyPanels({ type: 'close' });
      if (walking) this.signal({ type: 'walk_from_build' });
    }
    // Aboard with the inventory open, the auto-paddle key still switches the paddle (the master review, finding 2).
    // With the pointer on a tile the key is the drop key, and the interface keeps it: it never gets here.
    const game = this.game;
    if (!repeat && this.shore && !this.input.capture) {
      const action = actionForKey(this.input.keyBindings, keyCode, 'foot');
      // A foot binding always wins. F also bails if the player has rebound R to something else.
      const bail = action === null && this.input.keyBindings.bail.includes(keyCode);
      if ((action === 'interact' || bail) && this.shoreAction(bail)) return;
    }
    if (!repeat && game && !this.driver && !this.frozen && this.screen === 'game' && topPanel(this.panels) === 'inventory'
      && playerOf(game, this.localPlayerId).mode === 'canoe') {
      const switched = this.input.autoPaddleKeyInInventory(keyCode);
      if (switched) return void this.applyOutcome(switched);
    }
    if (!repeat && this.mapOverCanoe) {
      const switched = this.input.autoPaddleKeyUnderMap(keyCode);
      if (switched) return void this.applyOutcome(switched);
    }
    for (const outcome of this.input.keyDown(keyCode, repeat, this.inputSnapshot())) this.applyOutcome(outcome);
  }

  keyUp(keyCode: string): void {
    if (keyCode === 'Space' && this.fishing) this.dispatch({ type: 'fish', action: 'release' });
    this.input.keyUp(keyCode);
  }

  /** The window lost focus: let go of every key. */
  blur(): void {
    if (this.fishing?.held || this.fishing?.phase === 'power') this.keyUp('Space');
    this.input.releaseAll();
  }

  private applyOutcome(outcome: InputOutcome): void {
    switch (outcome.type) {
      case 'command':
        if (outcome.command.type === 'scavenge' && this.game) {
          const work = prepareHarvest(this.game, this.localPlayerId);
          if (work) return this.startWork(work);
        }
        this.dispatch(outcome.command);
        break;
      case 'toggle_panel':
        if (this.screen === 'game') this.applyPanels({ type: 'toggle', panel: outcome.panel });
        break;
      case 'use_station':
        if (this.screen === 'game') this.openStation(outcome.station);
        break;
      case 'escape':
        this.applyPanels({ type: 'escape' });
        break;
      case 'auto_paddle':
        this.autoPaddleNotice(outcome.on);
        break;
      case 'look_around':
        this.onLookAround?.();
        break;
      case 'rebind_cancelled':
        this.bindingNotice = '';
        this.sound('close');
        break;
      case 'rebound': {
        const lost = outcome.unbound.map((action) => ACTION_LABELS[action]);
        this.bindingNotice = `${ACTION_LABELS[outcome.action]} is now ${keyLabel(outcome.keyCode)}.`
          + (lost.length > 0 ? ` ${lost.join(', ')} lost that key.` : '');
        this.updateSettings({ ...this.settings, controls: { ...this.settings.controls, keyBindings: outcome.bindings } });
        this.sound('click');
        break;
      }
    }
  }

  /** The note for the auto-paddle going on or off, with the keys as they are bound. */
  private autoPaddleNotice(on: boolean): void {
    const bindings = this.settings.controls.keyBindings;
    const keys = [bindings.autoPaddle[0], bindings.paddle[0], bindings.backPaddle[0]].filter((keyCode) => keyCode !== undefined).map(keyLabel);
    const stop = keys.length > 1 ? `${keys.slice(0, -1).join(', ')} or ${keys.at(-1)}` : keys[0] ?? 'a paddle key';
    this.notice(on ? `Paddling on. ${stop} to stop.` : 'Paddling off.');
  }

  // --- Panels -----------------------------------------------------------------

  private panelContext(): Parameters<typeof reducePanels>[2] {
    return { canoeBeached: this.game?.canoe.beached ?? false, boatOpensOn: this.game ? boatOpensOn(this.game, this.localPlayerId) : 'builder' };
  }

  /**
   * The interact key at a station: its own menu. A camp's station opens in the crafting panel, a part on the canoe
   * in the boat's menu. With no such station in reach (the rules said there was one) the crafting panel opens.
   */
  private openStation(stationId: StationId): void {
    const door = this.game ? stationDoor(this.game, this.localPlayerId, stationId) : null;
    this.applyPanels({ type: 'open', panel: door?.panel ?? 'crafting' });
    if (door?.panel === 'crafting') this.applyPanels({ type: 'select_craft_tab', tab: door.tab });
    if (door?.panel === 'canoe_builder') this.applyPanels({ type: 'select_boat_tab', tab: door.tab });
  }

  private applyPanels(action: PanelAction, quiet = false): void {
    const result = reducePanels(this.panels, action, this.panelContext());
    const opened = result.state.stack.length > this.panels.stack.length;
    this.panels = result.state;
    if (opened || result.state.screen !== 'game') this.tripPlan = false;
    // The pick screen is only ever its panel: closed, backed out of or swept away with the lobby, it is over.
    if (this.cast && !isPanelOpen(this.panels, 'character_select')) this.cast = null;
    if (opened) this.input.releaseAll();
    for (const effect of result.effects) this.applyPanelEffect(effect, quiet);
  }

  private applyPanelEffect(effect: PanelEffect, quiet: boolean): void {
    switch (effect.type) {
      case 'opened':
        if (!quiet) this.sound('open');
        break;
      case 'closed':
        if (effect.panel === 'settings') this.input.cancelCapture();
        if (effect.panel === 'credits' && !this.guest && this.game?.endingDismissed === false) {
          this.game.endingDismissed = true;
          if (this.slot !== null) this.saveNow();
        }
        if (!quiet) this.sound('close');
        break;
      case 'tab_changed':
        this.input.cancelCapture();
        this.sound('tab');
        break;
      case 'refused':
        this.notice(refusalText(effect.reason), 'warning');
        this.sound('error');
        break;
      case 'end_dialogue':
        this.dispatch({ type: 'end_dialogue' });
        break;
      case 'confirmed':
        this.carryOut(effect.action);
        break;
    }
  }

  private carryOut(action: ConfirmAction): void {
    switch (action.type) {
      case 'delete_save':
        this.deleteSave(action.slot);
        this.notice(`Slot ${action.slot + 1} deleted.`);
        break;
      case 'overwrite_save':
        // Yes, start over: who as? The game starts from the pick screen.
        this.openCast({ kind: 'new_game', slot: action.slot });
        break;
      case 'quit_to_lobby':
        this.quitToLobby();
        break;
      case 'remove_player':
        this.removeFromCrew(action.playerId, action.name);
        break;
      case 'reset_key_bindings':
        this.bindingNotice = 'Every key is back to its default.';
        this.updateSettings({
          ...this.settings,
          controls: { ...this.settings.controls, keyBindings: cloneKeyBindings(DEFAULT_KEY_BINDINGS) },
        });
        break;
    }
  }

  /**
   * The host takes a crewmate out of the game: here or away, never itself, never on a guest's screen. With a room
   * open the host link does it (their window is told); without one the rules do it on their own. Either way their
   * things go with them (Luc: "his alone"): their own browser holds the pack, so the seat's copy is emptied first.
   */
  private removeFromCrew(playerId: PlayerId, name: string): void {
    const game = this.game;
    if (!game || this.guest || playerId === this.localPlayerId) return;
    const seat = this.host ? undefined : game.players.find((player) => player.id === playerId);
    if (seat) seat.backpack = [];
    const lost = this.host ? this.host.remove(playerId) : removePlayer(game, playerId);
    if (lost === null) return;
    this.notice(`${name} is out of the crew. Their things go with them.`);
    if (this.slot !== null) this.saveNow();
  }

  /** Open a page of Tom's notebook on its card, as a jar is shown the moment it is found. For staged shots. */
  showNote(page: NoteId): void {
    this.applyPanels({ type: 'show_note', page, card: true }, true);
  }

  /** True when a panel is open, by id. */
  isOpen(panel: PanelId): boolean {
    return isPanelOpen(this.panels, panel);
  }

  // --- Intents from the UI ----------------------------------------------------

  handleIntent(intent: InterfaceIntent): void {
    if (this.work && intent.type !== 'work' && intent.type !== 'hover'
      && !(intent.type === 'command' && intent.command.type === 'vote_build')) return;
    switch (intent.type) {
      case 'prepare_build': {
        if (!this.game || topPanel(this.panels) !== 'canoe_builder') break;
        const work = prepareBuild(this.game, this.localPlayerId, intent.kind);
        if (work) this.startWork(work);
        break;
      }
      case 'work':
        this.workAction(intent);
        break;
      case 'hover':
        this.sound('hover');
        break;
      case 'open_panel': {
        // The crew panels belong to the crew lobby: without one they do not open.
        if ((intent.panel === 'crew_host' || intent.panel === 'crew_join') && !this.crew) break;
        if (intent.panel === 'feedback' && !this.feedback) break;
        // The pick screen has two doors, a new game and a join, and no menu line.
        if (intent.panel === 'character_select') break;
        const fromInventory = topPanel(this.panels) === 'inventory';
        // Pause belongs at the root. Leaving the pack here keeps Back from stacking another menu.
        if (fromInventory && intent.panel === 'pause') this.applyPanels({ type: 'close' });
        this.applyPanels({ type: 'open', panel: intent.panel });
        // The explicit Builder link always opens fittings, even if B would suggest the camp.
        if (fromInventory && intent.panel === 'canoe_builder' && topPanel(this.panels) === 'canoe_builder') {
          this.applyPanels({ type: 'select_boat_tab', tab: 'builder' });
        }
        // A quest can link straight to a fitting even when B normally opens Shore camp.
        if (intent.panel === 'canoe_builder' && intent.upgrade && topPanel(this.panels) === 'canoe_builder') {
          this.applyPanels({ type: 'select_boat_tab', tab: 'builder' });
          this.applyPanels({ type: 'preview_upgrade', upgrade: intent.upgrade });
        }
        break;
      }
      case 'aim_camp': {
        if (topPanel(this.panels) !== 'canoe_builder' || this.panels.boatTab !== 'camp') break;
        const old = this.panels.campAim ?? { x: 0, y: -.25, turn: 0 };
        const x = intent.x ?? old.x + (intent.dx ?? 0);
        const y = intent.y ?? old.y + (intent.dy ?? 0);
        const turn = (old.turn + (intent.turn ?? 0)) % 360;
        this.panels = { ...this.panels, campAim: intent.clear ? undefined : {
          x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)), turn,
        } };
        break;
      }
      case 'open_camp':
        this.applyPanels({ type: 'open', panel: 'canoe_builder' });
        if (topPanel(this.panels) === 'canoe_builder') this.applyPanels({ type: 'select_boat_tab', tab: 'camp' });
        break;
      case 'use_station':
        this.openStation(intent.station);
        break;
      case 'close_panel':
        this.applyPanels({ type: 'close' });
        break;
      case 'resume':
        this.applyPanels({ type: 'close_all' });
        break;
      case 'toggle_fullscreen':
        // Called inside the click or the key press, as the browser asks. Nothing held carries across.
        this.input.releaseAll();
        this.fullscreen?.toggle();
        this.sound('click');
        break;
      case 'select_settings_tab':
        this.applyPanels({ type: 'select_settings_tab', tab: intent.tab });
        break;
      case 'preview_upgrade':
        this.sound('tab');
        this.applyPanels(intent);
        break;
      case 'name_canoe': {
        // The host owns this save. Guests receive the optional name with the usual snapshot.
        const game = this.game;
        if (!game || this.guest || !this.isOpen('canoe_builder') || this.panels.boatTab !== 'paint') break;
        if (!game.canoe.beached || !atCanoe(game, playerOf(game, this.localPlayerId))) {
          this.notice('Stand by the beached canoe to name it.', 'warning');
          break;
        }
        const name = canoeName(intent.name);
        if (intent.name.trim() && !name) {
          this.notice('Choose a name with letters or numbers.', 'warning');
          break;
        }
        if ((game.canoe.name ?? '') === name) break;
        if (name) game.canoe.name = name;
        else delete game.canoe.name;
        this.notice(name ? 'Canoe named ' + name + '.' : 'Canoe name removed.', 'good');
        if (this.slot !== null) this.saveNow();
        break;
      }
      case 'select_boat_tab':
        if (this.panels.boatTab !== intent.tab || this.panels.preview !== intent.preview) this.sound('tab');
        this.applyPanels(intent);
        break;
      case 'toggle_fire_rest': {
        if (!this.game || topPanel(this.panels) !== 'crafting' || this.panels.craftTab !== 'fire') break;
        const facing = fireFacing(this.game, this.localPlayerId);
        if (facing === undefined) break;
        const sitting = this.panels.fireFacing === undefined;
        this.panels = { ...this.panels, fireFacing: sitting ? facing : undefined };
        this.applyPanels({ type: 'close' });
        if (sitting) this.notice(firesideNote(this.game, this.localPlayerId));
        break;
      }
      case 'select_craft_tab':
        if ((this.panels.craftTab ?? 'hands') !== intent.tab) this.sound('tab');
        this.applyPanels({ type: 'select_craft_tab', tab: intent.tab });
        break;
      case 'answer_confirm':
        this.applyPanels({ type: 'answer_confirm', accepted: intent.accepted });
        break;
      case 'favourite_place':
        if (this.game && this.isOpen('notebook') && this.panels.notebook?.placeId === intent.placeId) {
          this.expedition.toggleFavourite(this.game, intent.placeId);
        }
        break;
      case 'notebook_page':
        // From the trip plan over the play (no panel open): the notebook opens, as the book, on that page.
        if (!this.isOpen('notebook')) {
          this.applyPanels({ type: 'show_note', page: intent.page, card: false });
          break;
        }
        if (this.panels.notebook?.page !== intent.page || this.panels.notebook.card
          || this.panels.notebook.placeId !== intent.placeId || this.panels.notebook.journal !== intent.journal) this.sound('tab');
        this.applyPanels({ type: 'select_note_page', page: intent.page, placeId: intent.placeId, journal: intent.journal });
        break;
      case 'shore_action':
        this.shoreAction(false);
        break;
      case 'look_around':
        if (this.inputSnapshot()?.mode === 'canoe') this.onLookAround?.();
        break;
      case 'dismiss_note':
        if (this.tripPlan) this.sound('close');
        this.tripPlan = false;
        break;
      case 'command':
        if (this.dispatch(intent.command).ok) {
          if (intent.command.type === 'sleep' || intent.command.type === 'wake') this.applyPanels({ type: 'close_all' }, true);
          if (intent.command.type === 'place_camp') this.panels = { ...this.panels, campAim: undefined };
          this.sound('click');
        }
        break;
      case 'change_setting':
        this.updateSettings(applySettingChange(this.settings, intent.setting, intent.value));
        this.sound('click');
        break;
      case 'begin_rebind':
        this.bindingNotice = '';
        this.input.beginCapture(intent.action, intent.slot);
        this.sound('click');
        break;
      case 'cancel_rebind':
        this.input.cancelCapture();
        break;
      case 'clear_binding':
        this.clearKey(intent.action, intent.slot);
        break;
      case 'reset_key_bindings':
        this.applyPanels({ type: 'ask_confirm', action: { type: 'reset_key_bindings' } });
        break;
      case 'continue_game':
        if (this.continueGame()) this.sound('click');
        break;
      case 'new_game': {
        const summary = this.slotSummaries().find((entry) => entry.slot === intent.slot);
        // A save of the old map cannot be continued by anyone: nothing to lose, so nothing to ask.
        if (summary && !summary.empty && !isOfAnOldMap(summary.refusal)) this.applyPanels({ type: 'ask_confirm', action: { type: 'overwrite_save', slot: intent.slot } });
        // An empty slot: the pick screen first, and the game starts from there (`cast_confirm`).
        else if (Number.isInteger(intent.slot) && intent.slot >= 0 && intent.slot < SAVE_SLOT_COUNT) this.openCast({ kind: 'new_game', slot: intent.slot });
        break;
      }
      case 'load_game':
        if (this.loadGame(intent.slot)) this.sound('click');
        break;
      case 'delete_save':
        this.applyPanels({ type: 'ask_confirm', action: { type: 'delete_save', slot: intent.slot } });
        break;
      case 'quit_to_lobby':
        this.applyPanels({ type: 'ask_confirm', action: { type: 'quit_to_lobby' } });
        break;
      case 'quit_without_saving':
        if (this.panels.confirm?.type === 'quit_to_lobby' && this.panels.confirm.retry) this.returnToLobby();
        break;
      case 'end_built_view':
        this.endBuiltView();
        break;
      case 'feedback_field':
        this.feedback?.setField(intent.field, intent.value);
        break;
      case 'feedback_kind':
        this.feedback?.setKind(intent.kind);
        this.sound('tab');
        break;
      case 'feedback_send':
        if (!this.feedback?.canSend) break;
        void this.feedback.send();
        this.sound('click');
        break;
      case 'crew_field':
        this.crew?.setField(intent.field, intent.value);
        break;
      case 'crew_open_room':
        if (!this.crew) break;
        this.crew.openRoom();
        this.sound('click');
        break;
      case 'crew_stop_hosting':
        if (!this.crew) break;
        this.crew.stopHosting();
        this.sound('close');
        break;
      case 'crew_copied':
        if (!this.crew) break;
        this.crew.markCopied();
        this.sound('click');
        break;
      case 'crew_remove': {
        const game = this.game;
        const mate = game?.players.find((player) => player.id === intent.playerId);
        if (!game || !mate || this.guest || mate.id === this.localPlayerId) break;
        this.applyPanels({ type: 'ask_confirm', action: { type: 'remove_player', playerId: mate.id, name: crewName(game, mate.id) } });
        this.sound('click');
        break;
      }
      case 'crew_join':
        if (!this.crew) break;
        // The name and the code as always; what is wrong with them is said on the card. Then the pick screen: nothing
        // is dialled and nothing is sent until the player has picked (`cast_confirm`).
        // A try again after a failed join keeps its pick (`joinPick`).
        if (this.crew.readyToJoin() && this.joinPick && !this.game) {
          this.crew.join(this.joinPick);
          this.sound('click');
        } else if (this.crew.readyToJoin()) this.openCast({ kind: 'join' });
        else this.sound('click');
        break;
      case 'cast_mark':
        if (!this.cast || !isCharacterId(intent.character) || this.cast.marked === intent.character) break;
        this.cast = { ...this.cast, marked: intent.character };
        this.sound('tab');
        break;
      case 'cast_confirm':
        this.confirmCast();
        break;
      case 'crew_cancel_join':
        if (!this.crew) break;
        this.crew.cancelJoin();
        this.sound('close');
        break;
    }
  }

  private clearKey(action: InputAction, slot: number): void {
    this.bindingNotice = `${ACTION_LABELS[action]} lost a key.`;
    this.updateSettings({
      ...this.settings,
      controls: { ...this.settings.controls, keyBindings: clearBinding(this.settings.controls.keyBindings, action, slot) },
    });
    this.sound('click');
  }

  // --- Settings ---------------------------------------------------------------

  /** Replace the settings: save them and apply them everywhere they reach. */
  updateSettings(settings: Settings): void {
    this.settings = settings;
    saveSettings(this.storage, settings);
    this.input.configure({
      keyBindings: settings.controls.keyBindings,
      mouseSensitivity: settings.controls.mouseSensitivity,
      invertY: settings.controls.invertY,
    });
    this.autosaver?.setIntervalSeconds(settings.gameplay.autosaveIntervalSeconds);
    // A guest's difficulty setting is for their own games: the host's game keeps the host's.
    if (this.game && !this.guest && this.game.difficulty !== settings.gameplay.difficulty) {
      dispatch(this.game, { type: 'set_difficulty', difficulty: settings.gameplay.difficulty });
    }
    this.signal({ type: 'settings_changed', settings });
  }

  /** "Quest 5 of 12: A proper edge", for the pause menu. */
  progressText(): string {
    if (!this.game) return '';
    const quest = MAIN_QUESTS.find((definition) => this.game?.quests[definition.id].status === 'active');
    return quest ? `Quest ${quest.order} of ${MAIN_QUESTS.length}: ${quest.name}` : 'The fire is lit. Free play.';
  }
}
