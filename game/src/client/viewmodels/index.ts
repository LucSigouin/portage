/**
 * View models: pure functions from the selectors to display-ready rows.
 * `buildInterfaceModel` assembles one frame of UI from plain inputs.
 */
import type { SlotSummary } from '../../save/index.ts';
import type { InputAction, Settings } from '../../settings/index.ts';
import type { GameState, PlayerId } from '../../sim/index.ts';
import { chartPings } from './chart.ts';
import type { CrewView } from '../crewlobby.ts';
import { topPanel } from '../panels.ts';
import type { PanelId, PanelState } from '../panels.ts';
import {
  buildCanoeBuilderPanel, buildCraftingPanel, buildDialoguePanel, buildInventoryPanel, buildMapPanel,
  buildQuestLogPanel,
} from './gamepanels.ts';
import { buildCrewHostPanel, buildCrewJoinPanel } from './crew.ts';
import { buildFeedbackPanel, withFeedbackEntry } from './feedback.ts';
import { withFullscreenEntry } from './fullscreen.ts';
import { buildCastPanel } from './cast.ts';
import { changelog } from './changelog.ts';
import { reunionNote, tripDistance, tripDay, visitedIslands } from '../expedition.ts';
import { buildNotebookPanel, buildTripPlanCard } from './notebook.ts';
import { buildHudModel } from './hud.ts';
import { primaryKey } from './format.ts';
import type { PinCardModel } from './pins.ts';
import { shorePrompt } from './put-in.ts';
import {
  buildConfirmModel, buildCreditsPanel, buildHowToPlayPanel, buildLobbyModel, buildPausePanel, buildSaveSlotsPanel,
} from './menus.ts';
import { buildSettingsPanel } from './settings.ts';
import type { ArrivalModel } from './arrival.ts';
import { voteCard } from './vote.ts';
import type { DebugModel, InterfaceModel, PanelModel, ToastModel } from './types.ts';

export * from './types.ts';
export * from './format.ts';
export * from './fullscreen.ts';
export * from './hud.ts';
export * from './pins.ts';
export * from './shore.ts';
export * from './toasts.ts';
export * from './takeback.ts';
export * from './arrival.ts';
export * from './vote.ts';
export * from './gamepanels.ts';
export * from './stations.ts';
export * from './handcraft.ts';
export * from './menus.ts';
export * from './crew.ts';
export * from './feedback.ts';
export * from './cast.ts';
export * from './settings.ts';
export * from './chart.ts';
export * from './notebook.ts';

export interface InterfaceModelInput {
  panels: PanelState;
  settings: Settings;
  /** The game being played, or null in the lobby. */
  game: GameState | null;
  /** The player this screen belongs to: the HUD and the panels are theirs. Player 0 when left out. */
  playerId?: PlayerId;
  /** The player whose browser runs a shared game, for the crew list's host tag. Null or absent when the game is not shared. */
  hostId?: PlayerId | null;
  /** True on a guest's screen while it has had no word from the host: the HUD says so until it has. */
  hostQuiet?: boolean;
  /** This player has just landed and has yet to unpack a camp. */
  offerUnpack?: boolean;
  /** Shared between the card and the little red pins drawn on the island. */
  pins?: PinCardModel[];
  paused: boolean;
  /** The auto-paddle is on under the open map: the map says so, with the key that stops it. */
  paddlingOn?: boolean;
  /** Bearing the camera looks along, radians. */
  cameraYaw: number;
  toasts: ToastModel[];
  slots: readonly SlotSummary[];
  latestSlot: number | null;
  currentSlot: number | null;
  expedition?: import('../expedition.ts').Logbook;
  temporarySaves?: boolean;
  unsaved?: boolean;
  /** Wall clock, milliseconds. */
  now: number;
  /** The key binding waiting for a key, or null. */
  capture: { action: InputAction; slot: number } | null;
  bindingNotice: string;
  /** "Quest 5 of 12: A proper edge". */
  progressText: string;
  /** The crew lobby's state. Null or absent in a game built without a relay: no crew entries, no crew panels. */
  crew?: CrewView | null;
  /** The feedback desk (`client/feedback.ts`). Asked for its state only while its panel is the one open. */
  feedback?: { view(): import('../feedback.ts').FeedbackView } | null;
  /** The pick screen while it is open (`Session.cast`). Null or absent the rest of the time. */
  cast?: import('./cast.ts').CastView | null;
  /** Full screen's state (`client/fullscreen.ts`). Null or absent where the browser has no Fullscreen API: no line then. */
  fullscreen?: import('../fullscreen.ts').FullscreenView | null;
  /** The words of the built view while it holds the screen (`builtWords`). Null or absent the rest of the time. */
  built?: { shore?: boolean; kicker: string; title: string; text: string } | null;
  /** The arrival card on the screen this frame (`ArrivalQueue.model`). Null or absent the rest of the time. */
  arrival?: ArrivalModel | null;
  work?: import('../fieldwork.ts').FieldWork | null;
  /** True while Tom's trip plan stands over a new game (`Session.tripPlan`). */
  tripPlan?: boolean;
  shore?: import('../../sim/index.ts').ShorePhase;
  debug: DebugModel | null;
}

/** True when this screen is a guest's: the game it shows runs in somebody else's browser. */
const isGuestScreen = (input: InterfaceModelInput): boolean =>
  input.hostId !== null && input.hostId !== undefined && input.hostId !== (input.playerId ?? 0);

const PANEL_TITLES: Readonly<Record<PanelId, string>> = {
  settings: 'Settings', how_to_play: 'How to Play', changelog: 'Changelog', credits: 'Credits', pause: 'Paused', save_slots: 'Save slots',
  inventory: 'Inventory', crafting: 'Crafting', canoe_builder: 'Canoe builder', quest_log: 'Quest log', map: 'Map',
  dialogue: 'Conversation', confirm: 'Confirm', crew_host: 'Host a crew', crew_join: 'Join a crew',
  feedback: 'Feedback', character_select: 'Pick who you are', notebook: 'Notebook',
};

/** The model of one open panel, or null when it has nothing to show. */
export function buildPanelModel(panel: PanelId, input: InterfaceModelInput): PanelModel | null {
  const frame = {
    title: PANEL_TITLES[panel],
    close: {
      label: panel === 'dialogue' ? 'Leave' : 'Close',
      intent: { type: 'close_panel' as const }, enabled: true, note: null,
    },
  };
  const game = input.game;
  const playerId = input.playerId ?? 0;
  switch (panel) {
    case 'settings':
      return { ...frame, ...buildSettingsPanel(input.settings, input.panels.settingsTab, input.capture, input.bindingNotice) };
    case 'how_to_play':
      return { ...frame, ...buildHowToPlayPanel(input.settings) };
    case 'changelog':
      return { ...frame, ...changelog };
    case 'credits': {
      const credits = buildCreditsPanel(game?.flags.beacon_lit === true);
      if (game && credits.completed) {
        const memory = reunionNote(game);
        if (memory) credits.lines.push('', memory);
        const islands = visitedIslands(game);
        credits.lines.push(`Day ${tripDay(game)} · ${tripDistance(game.statistics.distancePaddled)} paddled · ${islands} ${islands === 1 ? 'island' : 'islands'} visited`,
          'Find the whole journey in the notebook under Our trip.');
      }
      return { ...frame, ...credits };
    }
    case 'pause': {
      const pause = buildPausePanel(input.progressText, input.crew ?? null, isGuestScreen(input), input.temporarySaves, input.unsaved);
      return { ...frame, ...pause, buttons: withFeedbackEntry(withFullscreenEntry(pause.buttons, input.fullscreen)) };
    }
    case 'feedback':
      return input.feedback ? { ...frame, ...buildFeedbackPanel(input.feedback.view()) } : null;
    case 'character_select':
      // Its way out is Back: to the save slots or the join card it came from.
      return input.cast ? { ...frame, close: { ...frame.close, label: 'Back' }, ...buildCastPanel(input.cast, input.crew ?? null) } : null;
    case 'save_slots':
      return { ...frame, ...buildSaveSlotsPanel(input.slots, input.now, input.currentSlot, input.temporarySaves) };
    case 'inventory':
      return game ? { ...frame, ...buildInventoryPanel(game, playerId, input.settings.controls.keyBindings, input.settings.accessibility.patternedMeters) } : null;
    case 'crafting':
      return game ? { ...frame, ...buildCraftingPanel(game, playerId, input.settings.controls.keyBindings, input.panels.craftTab, input.panels.fireFacing !== undefined) } : null;
    case 'canoe_builder':
      return game ? { ...frame, ...buildCanoeBuilderPanel(game, playerId, input.panels.boatTab,
        input.settings.controls.keyBindings, input.panels.preview, input.panels.campAim, input.panels.upgrade, isGuestScreen(input)) } : null;
    case 'quest_log':
      return game ? { ...frame, ...buildQuestLogPanel(game, playerId, input.settings.controls.keyBindings, input.settings.gameplay.hints) } : null;
    case 'map':
      return game ? { ...frame, ...buildMapPanel(game, playerId, input.cameraYaw),
        ...(input.paddlingOn ? { paddling: { keyLabel: primaryKey(input.settings.controls.keyBindings, 'autoPaddle') } } : {}) } : null;
    case 'notebook':
      // A jar's card says what it is in its own title; the book is the Notebook.
      return game ? { ...frame, ...buildNotebookPanel(game, input.panels.notebook, input.settings.controls.keyBindings, playerId, input.expedition) } : null;
    case 'dialogue': {
      const body = game ? buildDialoguePanel(game, playerId) : null;
      return body ? { ...frame, ...body } : null;
    }
    case 'crew_host':
      return input.crew ? { ...frame, ...buildCrewHostPanel(input.crew, input.slots, input.latestSlot, game, playerId, isGuestScreen(input)) } : null;
    case 'crew_join':
      return input.crew ? { ...frame, ...buildCrewJoinPanel(input.crew) } : null;
    case 'confirm':
      return null;
  }
}

/** The lobby with its Feedback entry (`feedback.ts`). */
const withLobbyFullscreen = (lobby: InterfaceModel['lobby'] & object, view: InterfaceModelInput['fullscreen']): InterfaceModel['lobby'] & object => ({ ...lobby, buttons: withFullscreenEntry(lobby.buttons, view) });
const withLobbyFeedback = (lobby: InterfaceModel['lobby'] & object): InterfaceModel['lobby'] => ({ ...lobby, buttons: withFeedbackEntry(lobby.buttons, 'A bug, an idea, anything') });

/** One frame of UI. Only the panel on top (under any confirm dialog) is built. */
export function buildInterfaceModel(input: InterfaceModelInput): InterfaceModel {
  const { panels, settings, game } = input;
  const top = topPanel(panels);
  const beneath = top === 'confirm' ? panels.stack[panels.stack.length - 2] ?? null : top;
  const hud = game ? buildHudModel(game, settings, input.cameraYaw, input.playerId ?? 0,
    input.hostId ?? null, input.hostQuiet ?? false, input.offerUnpack, input.pins) : null;
  const note = game && input.tripPlan && panels.screen === 'game' ? buildTripPlanCard(game, settings.controls.keyBindings) : null;
  if (hud && game && input.shore && !top && !input.built) {
    hud.prompt = shorePrompt(game, settings, input.shore);
    hud.hint = null;
    // The action strip already opens the notebook. Leave just Tom's reading on the loose page.
    if (note) note.notebook = null;
  }
  return {
    screen: panels.screen,
    uiScale: settings.accessibility.uiScale,
    patternedMeters: settings.accessibility.patternedMeters,
    paused: input.paused,
    lobby: panels.screen === 'lobby' ? withLobbyFeedback(withLobbyFullscreen({
      ...buildLobbyModel(input.slots, input.latestSlot, input.crew ?? null, input.temporarySaves),
      masterVolume: settings.audio.master,
      reduceMotion: settings.accessibility.reduceCameraMotion,
    }, input.fullscreen)) : null,
    hud,
    toasts: input.toasts,
    panel: beneath ? buildPanelModel(beneath, input) : null,
    openPanels: [...panels.stack],
    confirm: top === 'confirm' && panels.confirm ? buildConfirmModel(panels.confirm, isGuestScreen(input), input.temporarySaves) : null,
    built: input.built ? {
      ...input.built,
      hint: input.built.shore && settings.controls.keyBindings.moveForward.length
        ? primaryKey(settings.controls.keyBindings, 'moveForward') + ' to walk · Esc for camp' : 'Any key',
      dismiss: { type: 'end_built_view' },
    } : null,
    chart: game ? { pings: chartPings(game), named: game.discoveredIslands, reduceMotion: settings.accessibility.reduceCameraMotion } : null,
    arrival: input.arrival ?? null,
    work: input.work ?? null,
    note,
    // The crew's vote on a canoe build (`vote.ts`): Y and N are the card's, unless the player put a key of their own there.
    vote: game && panels.screen === 'game' ? voteCard(game, input.playerId ?? 0, Object.values(settings.controls.keyBindings).flat()) : null,
    debug: input.debug,
  };
}
