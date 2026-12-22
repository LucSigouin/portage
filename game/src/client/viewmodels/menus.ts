/** The lobby, save slots, pause menu, how to play, credits and confirm dialogs. */
import { MAIN_QUESTS } from '../../data/index.ts';
import { LOAD_FAILURE_WORDS, isOfAnOldMap, nothingToContinueText } from '../../save/index.ts';
import type { SlotSummary } from '../../save/index.ts';
import type { Settings } from '../../settings/index.ts';
import type { InterfaceIntent } from '../intents.ts';
import type { CrewView } from '../crewlobby.ts';
import type { ConfirmAction } from '../panels.ts';
import { buildCrewLobbyButtons, buildCrewPauseButton } from './crew.ts';
import { MAXIMUM_TRACKED } from '../../sim/index.ts';
import { SLEEP_FROM_TEXT, actionKeys, capitalise, durationText, keyLabel } from './format.ts';
import { TAKE_BACK_KEY_CODE } from './takeback.ts';

/** How to Play's line for a click on a stack: its menu, and Give. Short: the page already scrolls. */
export const HOW_TO_PLAY_CLICK_LABEL = 'A stack: eat, drop, give to crew';
import { TOAST_SECONDS } from './toasts.ts';
import type { ButtonModel, ConfirmModel, ControlLineModel, LobbyModel, PanelModel, SaveSlotModel } from './types.ts';

type PanelBody<Id extends PanelModel['id']> = Omit<Extract<PanelModel, { id: Id }>, 'title' | 'close'>;

const button = (label: string, intent: InterfaceIntent, enabled = true, note: string | null = null): ButtonModel => ({
  label, intent, enabled, note,
});

/** "Quest 5: A proper edge", or what a finished game says. */
export function questText(mainQuestId: string | null): string {
  const quest = MAIN_QUESTS.find((definition) => definition.id === mainQuestId);
  return quest ? `Quest ${quest.order}: ${quest.name}` : 'The fire is lit. Free play.';
}

/** "just now", "4 min ago", "3 h ago", "2 days ago". */
export function savedAgoText(savedAt: number, now: number): string {
  const seconds = Math.max(0, (now - savedAt) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  const days = Math.floor(seconds / 86400);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export function buildSaveSlot(summary: SlotSummary, now: number, currentSlot: number | null): SaveSlotModel {
  const title = `Slot ${summary.slot + 1}`;
  // A save of the old map can never be continued, so a new game over it overwrites nothing a player could have kept.
  const start = button(summary.empty || isOfAnOldMap(summary.refusal) ? 'New game here' : 'New game (overwrite)', { type: 'new_game', slot: summary.slot });
  if (summary.empty) {
    return {
      slot: summary.slot, title, empty: true, corrupt: false, summary: 'Empty', questText: '', savedText: '',
      current: false, buttons: [start],
    };
  }
  const remove = button('Delete', { type: 'delete_save', slot: summary.slot });
  if (summary.corrupt) {
    return {
      // The save's own words for why: an old map's save is whole, and calling it unreadable told the player nothing.
      slot: summary.slot, title, empty: false, corrupt: true, summary: LOAD_FAILURE_WORDS[summary.refusal ?? 'corrupt'], questText: '',
      savedText: '', current: false, buttons: [start, remove],
    };
  }
  return {
    slot: summary.slot, title, empty: false, corrupt: false,
    summary: `Day ${summary.day}, ${durationText(summary.playedSeconds)} played, ${capitalise(summary.difficulty)}`,
    questText: questText(summary.mainQuestId),
    savedText: `Saved ${savedAgoText(summary.savedAt, now)}`,
    current: summary.slot === currentSlot,
    buttons: [button('Load', { type: 'load_game', slot: summary.slot }), start, remove],
  };
}

const TEMPORARY_WARNING = 'Temporary saves vanish when you reload or close this tab.';

export function buildSaveSlotsPanel(summaries: readonly SlotSummary[], now: number, currentSlot: number | null, temporary = false): PanelBody<'save_slots'> {
  const empty = summaries.find((s) => s.empty);
  return {
    id: 'save_slots', slots: summaries.map((summary) => buildSaveSlot(summary, now, currentSlot)),
    ...(temporary ? { warning: TEMPORARY_WARNING } : {}),
    ...(empty && currentSlot === null ? { importButton: button(`Import save into slot ${empty.slot + 1}`, { type: 'import_save', slot: empty.slot }) } : {}),
  };
}

/** `crew` is the crew lobby's state, or null in a game built without a relay: then the menu has no crew entries at all. */
export function buildLobbyModel(summaries: readonly SlotSummary[], latestSlot: number | null, crew: CrewView | null = null, temporary = false): LobbyModel {
  const latest = summaries.find((summary) => summary.slot === latestSlot);
  return {
    title: 'Portage',
    tagline: 'Tom hasn’t come home. Follow the jars he left at each camp.',
    buttons: [
      button('Continue', { type: 'continue_game' }, latest !== undefined,
        temporary ? 'Saves vanish on reload' : latest ? `Slot ${latest.slot + 1}: day ${latest.day}, ${questText(latest.mainQuestId)}` : nothingToContinueText(summaries)),
      button('New Game', { type: 'open_panel', panel: 'save_slots' }, true, 'Pick one of three save slots'),
      ...(crew ? buildCrewLobbyButtons(crew) : []),
      button('Settings', { type: 'open_panel', panel: 'settings' }),
      button('How to Play', { type: 'open_panel', panel: 'how_to_play' }),
      button('Changelog', { type: 'open_panel', panel: 'changelog' }),
      button('Credits', { type: 'open_panel', panel: 'credits' }),
    ],
  };
}

/**
 * `guest` is true on the screen of a guest in someone else's game. A guest saves nothing: the game is the host's.
 * What a guest does is leave, and the host keeps their seat for them.
 */
export function buildPausePanel(summary: string, crew: CrewView | null = null, guest = false, temporary = false, unsaved = false): PanelBody<'pause'> {
  const crewButton = crew ? buildCrewPauseButton(crew) : null;
  const warning = guest ? '' : temporary ? TEMPORARY_WARNING : unsaved ? 'Save failed. Export a copy before leaving.' : '';
  return {
    id: 'pause',
    summary: warning || summary,
    buttons: [
      button('Resume', { type: 'resume' }),
      ...(crewButton ? [crewButton] : []),
      button('Settings', { type: 'open_panel', panel: 'settings' }),
      button('How to Play', { type: 'open_panel', panel: 'how_to_play' }),
      button('Changelog', { type: 'open_panel', panel: 'changelog' }),
      ...(warning ? [button('Export save', { type: 'export_save' })] : []),
      button(guest ? 'Leave the crew' : temporary ? 'Return to the lobby' : 'Save and quit to the lobby', { type: 'quit_to_lobby' }),
    ],
  };
}

/**
 * The inventory's drop key (`DROP_KEY_CODE` in `interface/inventoryview.ts`, which this layer does not read: a test
 * holds the two together). It is fixed, like the key that takes a drop back.
 */
export const HOW_TO_PLAY_DROP_KEY = 'Q';

/**
 * How to Play's line for the crafting key (Luc, Round 4: the key lists hand crafts only). A camp's stations are
 * cards on that panel; the canoe's have the next line, on the boat's key.
 */
export const HOW_TO_PLAY_CRAFT_LABEL = "Crafting by hand. A camp's fire and bench are on it too";
const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five'];

/** The rules in a page, with the keys as they are bound right now. */
export function buildHowToPlayPanel(settings: Settings): PanelBody<'how_to_play'> {
  const bindings = settings.controls.keyBindings;
  const control = (label: string, ...actions: Parameters<typeof actionKeys>[1][]): ControlLineModel => ({
    label, keys: actions.map((action) => actionKeys(bindings, action)).join(', '),
  });
  return {
    id: 'how_to_play',
    sections: [
      {
        heading: 'The loop',
        lines: [
          'Paddle to a shore, land, scavenge on foot, haul it back, craft and cook, and bolt what you build onto the canoe.',
          'Follow Tom’s trail. The journey ends when you light Dad’s signal fire at the Cairn.',
          'Open the quest log to pin supplies for the next step. Follow the ??? clues to meet people and explore. Side quests earn lasting perks for your crew.',
        ],
        controls: [],
      },
      {
        heading: 'In the canoe',
        lines: ['The leaky hull takes on water: bail it. Rough water floods any hull that is not steady enough for it.'],
        controls: [
          control('Paddle, back-paddle', 'paddle', 'backPaddle'),
          control('Auto-paddle: press again, or paddle, to stop', 'autoPaddle'),
          control('Steer', 'steerPort', 'steerStarboard'),
          control('Power stroke (costs energy)', 'powerStroke'),
          control('Bail (hold)', 'bail'),
          control('Lantern, sail', 'lantern', 'sail'),
          control('Trail a line (with the fishing rig), look around', 'trailLine', 'lookAround'),
          control('Land, or haul up what is alongside (one press)', 'interact'),
        ],
      },
      {
        heading: 'On foot',
        lines: [
          'Follow the path from the parked wagon to Dad’s canoe. Inspect the seams and bail from shore. Look across the bay for the lean-to, then board and paddle straight ahead.',
          'Walking follows the camera. One press scavenges, picks up, talks or sleeps. Stand by the canoe and press it to board.',
          'Choose Shore camp in the builder or backpack. At a named landing, face a clearing to build or unpack. Anyone can craft within 6 m. Pack your stations within 12 m.',
        ],
        controls: [
          control('Walk', 'moveForward', 'moveBack', 'moveLeft', 'moveRight'),
          control('Run (costs energy)', 'run'),
          control('Jump', 'jump'),
          control('Interact, scavenge, board', 'interact'),
          // The portage (`sim/portage.ts`): one trip, everything stays in the canoe.
          control('Lift the beached canoe, take hold or set it down', 'portage'),
        ],
      },
      {
        heading: 'Panels and camera',
        lines: [
          'Drag with the mouse to look around, wheel to zoom. Full panels pause the game when playing alone.',
          'Drag food or water into a quick slot, or click the stack and then the slot. The whole stack moves. Tools work automatically from the belt.',
        ],
        // What round 3 added and the page did not say (the master review, finding 6), each beside the panel it
        // belongs to. Shift+click, the drop key and the take-back key are fixed, not bound.
        controls: [
          control('Inventory', 'inventory'),
          // Round 4's click menu and Give (the master review of round 4, finding 5).
          { label: HOW_TO_PLAY_CLICK_LABEL, keys: 'Click' },
          { label: 'A stack to the other side', keys: 'Shift+click' },
          { label: 'Pointer on a stack: drop it', keys: HOW_TO_PLAY_DROP_KEY },
          { label: `Take a drop back, within ${TOAST_SECONDS.warning} s`, keys: keyLabel(TAKE_BACK_KEY_CODE) },
          // Round 4: the crafting key lists hand crafts. A camp's stations are cards on it; the canoe's are the next line.
          control(HOW_TO_PLAY_CRAFT_LABEL, 'craft'),
          control('Shore camp, canoe builder and stations', 'canoeBuilder'),
          control(`Quest log: track up to ${NUMBER_WORDS[MAXIMUM_TRACKED] ?? MAXIMUM_TRACKED} quests`, 'questLog'),
          control('Map: a click marks a spot for the crew', 'map'),
          // The notebook was taught only by the keycap on a jar's card and in Settings (review-lore1, fix 12).
          control('Notebook with the trip plan, jars and visited Places', 'notebook'),
          control('Pause, or close a panel', 'pause'),
        ],
      },
      {
        heading: 'Staying alive',
        lines: [
          'Hunger and thirst fall faster when you paddle hard or run. Boil lake water at a fire.',
          'Press a quick slot key or click its icon to use one serving. Drag the stack back to your pack or canoe, or clear the slot to put it away.',
          `Energy comes back when you rest. Sleep at a bed (the lean-to, or a bedroll) after ${SLEEP_FROM_TEXT} to refill it and skip the night.`,
          'Build a portable bed in Shore camp or fit a canopy to sleep aboard. Choose Sleep in the canoe builder. The whole crew must sleep to reach dawn.',
          'Each region is rougher than the last. Stability is 1, plus 1 for each outrigger. Roughness above stability floods the canoe.',
          'If the canoe sinks, everyone aboard returns to the last landing six hours later. You lose half of each cargo stack, or a quarter with the salvage perk. Crewmates left ashore can wade in and interact to board.',
        ],
        controls: [control('Quick slots for food and water', 'tool1', 'tool2', 'tool3', 'tool4', 'tool5')],
      },
    ],
  };
}

/**
 * The ending card's own words, above the credits (LORE.md, ending A: alive on Whistle Rock, the plane answers, he stays
 * on the rock until it comes down; jar 24 for the stones, Tom's last line for next year). Shown once the plane has gone on.
 */
export const ENDING_LINES: readonly string[] = [
  'At the Cairn, you remembered Dad’s words and lit the signal fire.',
  '',
  'Tom is alive on Whistle Rock, his ankle splinted with a paddle shaft.',
  'The plane comes down for him in the morning.',
  'Dad’s stone is on the cairn. Thirty-one now.',
  'Next year, you and Tom go together. You carry.',
  '',
];

export function buildCreditsPanel(completed: boolean): PanelBody<'credits'> {
  return {
    id: 'credits',
    completed,
    films: [
      ...(!completed ? [button('Watch First Light', { type: 'replay_intro' })] : []),
      button('Watch Last Light', { type: 'replay_outro' }),
    ],
    lines: [
      ...(completed ? ENDING_LINES : []),
      'Portage',
      'A chain of lakes, a leaky canoe, a brother overdue.',
      '',
      'Design: Luc Sigouin',
      'Story by Ike Chandler',
      'World and characters drawn in code',
      'First Light & Last Light · Voices by ElevenLabs',
      'Orchestral samples · Versilian Studios, VSCO 2 Community Edition',
      'Built with Three.js, TypeScript and Vite',
      '',
      ...(completed ? ['The lakes are still yours. Close this to keep paddling.'] : []),
    ],
  };
}

const CONFIRM_TEXT: Record<ConfirmAction['type'], (slot: number, name: string) => { title: string; message: string; accept: string }> = {
  delete_save: (slot) => ({ title: 'Delete this save?', message: `Slot ${slot + 1} will be gone for good.`, accept: 'Delete' }),
  overwrite_save: (slot) => ({
    title: 'Start over in this slot?', message: `Slot ${slot + 1} already holds a game. A new game replaces it.`, accept: 'Start new game',
  }),
  quit_to_lobby: () => ({ title: 'Quit to the lobby?', message: 'The game is saved first.', accept: 'Save and quit' }),
  reset_key_bindings: () => ({ title: 'Reset every key?', message: 'All key bindings go back to their defaults.', accept: 'Reset keys' }),
  remove_player: (_slot, name) => ({
    title: `Take ${name} out of the crew?`, message: 'They leave the game for good. Their things go with them.', accept: 'Take out',
  }),
};

/** What quitting is to a guest: nothing is saved here, and the seat waits in the host's game. */
const LEAVE_CREW_TEXT = { title: 'Leave the crew?', message: 'Your seat is kept.', accept: 'Leave the crew' };

/** `guest` is true on the screen of a guest in someone else's game: quitting is leaving, and says so. */
export function buildConfirmModel(action: ConfirmAction, guest = false, temporary = false): ConfirmModel {
  if (!guest && action.type === 'quit_to_lobby' && action.retry) {
    return {
      title: 'Could not save',
      message: 'Your game is still open. Retry, or cancel to export a copy. Quitting now loses unsaved progress.',
      accept: button('Retry', { type: 'answer_confirm', accepted: true }),
      cancel: button('Cancel', { type: 'answer_confirm', accepted: false }),
      discard: button('Quit without saving', { type: 'quit_without_saving' }),
    };
  }
  if (temporary && !guest && action.type === 'quit_to_lobby') {
    return {
      title: 'Return to the lobby?',
      message: TEMPORARY_WARNING + ' Export a copy from Pause to keep it.',
      accept: button('Return to lobby', { type: 'answer_confirm', accepted: true }),
      cancel: button('Cancel', { type: 'answer_confirm', accepted: false }),
    };
  }
  const text = guest && action.type === 'quit_to_lobby' ? LEAVE_CREW_TEXT : CONFIRM_TEXT[action.type]('slot' in action ? action.slot : 0, 'name' in action ? action.name : '');
  return {
    title: text.title,
    message: text.message,
    accept: button(text.accept, { type: 'answer_confirm', accepted: true }),
    cancel: button('Cancel', { type: 'answer_confirm', accepted: false }),
  };
}
