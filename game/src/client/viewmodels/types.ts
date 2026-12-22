/**
 * The interface model: everything the DOM UI draws, already worded, counted
 * and sorted. View models build it from the selectors; the UI only renders it
 * and sends back the intent attached to whatever was clicked.
 */
import type { AttachmentId, IslandId, ItemId, QuestId, RecipeId, StationId, ToolId } from '../../data/index.ts';
import type { WeatherKind } from '../../data/types.ts';
import type { InputAction } from '../../settings/index.ts';
import type { PlayerId } from '../../sim/index.ts';
import type { ShoreCampModel } from './shorecamp.ts';
import type { FinishId } from '../../data/finishes.ts';
import type { InterfaceIntent, SettingId, SettingValue } from '../intents.ts';
import type { ChartPingModel } from './chart.ts';

export type { ChartPingModel } from './chart.ts';
import type { PanelId, ScreenId, SettingsTabId } from '../panels.ts';
import type { BoatStationModel, BoatTabModel, CraftElsewhereModel } from './stations.ts';
import type { CraftDoorModel } from './handcraft.ts';
import type { ArrivalModel } from './arrival.ts';
import type { SideActionModel } from './sideactions.ts';
import type { PinCardModel, PinToggleModel } from './pins.ts';

export type Tone = 'info' | 'good' | 'warning' | 'danger';

/** A clickable control. `note` says why it is disabled, or adds a detail. */
export interface ButtonModel {
  label: string;
  intent: InterfaceIntent;
  enabled: boolean;
  note: string | null;
  /** A line that names a crewmate (the inventory's Give): their toque colour, for a dot before the words. */
  color?: string;
}

// --- HUD ---------------------------------------------------------------------

export interface MeterModel {
  id: 'hunger' | 'thirst' | 'energy';
  label: string;
  /** 0 to 100, whole numbers. */
  value: number;
  /** Energy only: the ceiling while starving or parched. 100 otherwise. */
  cap: number;
  low: boolean;
  /** Fill pattern for the patterned-meters setting. */
  pattern: 'stripes' | 'dots' | 'waves';
  /** Energy only, and only while it holds: "Well fed". Absent otherwise. */
  note?: string;
}

export interface WaterGaugeModel {
  /** False on foot with a dry canoe: nothing to show. */
  visible: boolean;
  /** 0 to 100, whole numbers. 100 capsizes. */
  value: number;
  warning: boolean;
  trend: 'rising' | 'falling' | 'steady';
  /** One line of status, for example "Taking on water". */
  label: string;
}

export interface HotbarSlotModel {
  /** 1 to 5. */
  number: number;
  keyLabel: string;
  keyCodes: readonly string[];
  /** Food or water, remembered even when none is in reach. */
  itemId: ItemId | null;
  name: string;
  count: number;
  /** Eat or drink one serving. Null for an empty or unavailable slot. */
  intent: InterfaceIntent | null;
}

export interface ObjectiveRowModel {
  text: string;
  /** "2 / 4", or an empty string for a single step. */
  progressText: string;
  done: boolean;
}

export interface QuestTrackerModel {
  questId: QuestId;
  name: string;
  kind: 'main' | 'side';
  /** True when it only needs handing in. */
  ready: boolean;
  tip: string;
  logKey: string;
  objectives: ObjectiveRowModel[];
}

/**
 * What the paper map needs beyond the map itself, which the interface paints once from the lake data
 * (`interface/papermap.ts`): the crew's marks, and which places have their names written (so a name new since the
 * map was last open can be written on as it opens).
 */
export interface ChartModel {
  /** Skip the glide between wheel notches when the player asks for less motion. */
  reduceMotion?: boolean;
  /** The spots the crew has marked (`chartPings`). The same array while none changes. */
  pings: ChartPingModel[];
  /** The places whose names are on the crew's map (`state.discoveredIslands`), in the order they were written. */
  named: readonly IslandId[];
}

export interface CompassMarkModel {
  id: string;
  /** `quest` is the main line's yellow !, `side` the one red ? of a side quest, `ping` a spot a player marked. */
  kind: 'cardinal' | 'quest' | 'side' | 'ping' | 'canoe' | 'respawn' | 'crew';
  label: string;
  /** Crew marks and pings only: the player's toque colour. Crew marks also: their place in the crew (0 to 3). */
  color?: string;
  crewIndex?: number;
  /** Bearing from the player, degrees, 0 = north, clockwise. */
  bearingDegrees: number;
  /** Bearing relative to where the camera looks, -180 to 180, to a hundredth of a degree. 0 is dead ahead. */
  relativeDegrees: number;
  /** "420 m", or an empty string for cardinal points. */
  distanceText: string;
}

export interface CompassModel {
  /** Bearing the camera looks along, degrees, 0 to 360, to a hundredth of a degree. */
  headingDegrees: number;
  /** "N", "NE", ... */
  cardinal: string;
  marks: CompassMarkModel[];
}

export interface PromptModel {
  text: string;
  /** The put-in teaches one action at a time, before the regular canoe HUD. */
  shore?: {
    id: import('../../sim/index.ts').ShorePhase;
    intent: InterfaceIntent;
    cue: string;
    water: number | null;
    walk: string;
    notebook: ButtonModel;
  };
  /** The key that does it. Empty when no key would: the prompt then only tells (a bed by day). */
  keyLabel: string;
  /** `press`: one tap does it. `blocked`: something is missing. */
  mode: 'press' | 'blocked';
  /** A second key on the same slip: by a canoe that may be carried, the portage key beside the interact key (`viewmodels/portage.ts`). */
  also?: { text: string; keyLabel: string };
}

/** One crew member in the crew list. Built from that player's own state, nothing else. */
export interface CrewRowModel {
  playerId: PlayerId;
  /** The player's name, or "Player 2" from `CREW_MARKS` when they have none. */
  label: string;
  /** The toque colour the look dresses them in, as `#rrggbb`. */
  color: string;
  /** True for the row of the player this screen belongs to. */
  you: boolean;
  /** True for the player whose browser runs the game. Always false outside a shared game. */
  host: boolean;
  /** True while the player is away. Where they are and their meters still hold: both stand still. */
  away: boolean;
  where: 'aboard' | 'ashore' | 'asleep';
  /** "Aboard", "Ashore · Home Knoll", "Asleep · Home Knoll". */
  placeText: string;
  /** "420 m" to a crewmate who is somewhere else. Empty for you and for anyone within a few steps. */
  distanceText: string;
  /** Hunger, thirst, energy: the same numbers that player's own HUD shows. */
  meters: MeterModel[];
  /** "low energy", "low hunger, thirst", or an empty string when nothing is low. */
  lowText: string;
}

export interface HudModel {
  /** Everyone in the crew, in player order. Empty when playing alone: the crew list is not drawn. */
  crew: CrewRowModel[];
  meters: MeterModel[];
  water: WaterGaugeModel;
  hotbar: HotbarSlotModel[];
  shortcutKeys: Record<'inventory' | 'crafting' | 'canoe_builder' | 'map' | 'quest_log' | 'notebook', string>;
  crossingHint?: { key: string; text: string; panel: 'map' | 'quest_log' | 'inventory' | null };
  /** The first quest on the card: the one the compass and the world's mark point to. Null when there is none. */
  tracker: QuestTrackerModel | null;
  /** Every quest on this player's card, the first one first: the ones they follow, or the first active one. Three at most. */
  trackers: QuestTrackerModel[];
  questChange?: import('./quest-change.ts').QuestChange;
  /** The pin cards under the quests: the crew's pinned canoe pieces, then this player's pinned recipes (`pins.ts`). */
  pins: PinCardModel[];
  compass: CompassModel;
  prompt: PromptModel | null;
  /** "Day 2, 14:05". */
  clockText: string;
  night: boolean;
  /** "Clear, rain in 3 min". */
  weatherText: string;
  stormWarning: boolean;
  /** What a paddler can do right now, three at most (`sideactions.ts`). Empty ashore. */
  sideActions: SideActionModel[];
  /** "The Shallows", or the island name when standing on one. */
  placeText: string;
  /**
   * True while the world names the islands: aboard, or on foot within `SHORE_METRES` (12 m) of open water.
   * Inland, at a camp or among the trees, false. (`shore.ts`; the look draws the names.)
   */
  islandNames: boolean;
  /** Canoe status lines: speed, sail, lantern, rough water. Empty on foot. */
  canoeLines: { text: string; tone: Tone }[];
  /** A one-line tip, when the hints setting is on and one applies. */
  hint: string | null;
  hintWarning: boolean;
  /**
   * How the line to the host is doing, when a guest needs telling: no word from the host. It stands where the tip
   * does, in its place, for as long as it is true, whatever the hints setting. Null for a host and alone.
   */
  lineNote: string | null;
}

export interface ToastModel {
  id: number;
  text: string;
  tone: Tone;
  /** The item a loot toast is about (gained, lost, left behind, made), for its icon. Null otherwise. */
  itemId: ItemId | null;
  /** Recent haul on the slip, and the last handful above the player while it is fresh. */
  pickup?: { name: string; count: number; destination: string; latest: number };
  /** 1 fresh to 0 about to go. */
  life: number;
  /** What the note offers while it stands: a dropped stack's way back (`takeback.ts`). Absent or null: nothing. */
  action?: ToastActionModel | null;
  /** Words in it a player typed (a crewmate's name): never drawn as a key. Absent: none. */
  said?: string[];
}

/** A button on a note, and the key that presses it (`keyCode` null: the button only). */
export interface ToastActionModel {
  label: string;
  keyCode: string | null;
  keyLabel: string;
  intent: InterfaceIntent;
}

// --- Lobby and menus ----------------------------------------------------------

export interface LobbyModel {
  title: string;
  tagline: string;
  buttons: ButtonModel[];
  /** The title scene follows the same sound and movement choices as the game. */
  masterVolume?: number;
  reduceMotion?: boolean;
  /** The note that this browser draws without the graphics card (`graphicscard.ts`). Absent when there is nothing to say. */
  graphicsCard?: import('./graphicscard.ts').GraphicsCardNoteModel | null;
}

export interface SaveSlotModel {
  slot: number;
  title: string;
  empty: boolean;
  corrupt: boolean;
  /** "Day 3, 1 h 12 min played, Standard". */
  summary: string;
  /** "Quest 5: A proper edge". */
  questText: string;
  /** "Saved 4 min ago". */
  savedText: string;
  /** True for the slot the running game saves into. */
  current: boolean;
  buttons: ButtonModel[];
}

export type SettingRowModel = { setting: SettingId; label: string; valueText: string } & (
  | { kind: 'slider'; value: number; minimum: number; maximum: number; step: number }
  | { kind: 'choice'; value: SettingValue; options: { value: SettingValue; label: string }[] }
  | { kind: 'toggle'; value: boolean }
);

export interface BindingRowModel {
  action: InputAction;
  label: string;
  /** "Canoe", "On foot" or "Always". */
  contextLabel: string;
  /** Two slots. `keyLabel` is null for an empty slot. */
  slots: { slot: number; keyLabel: string | null; capturing: boolean; rebind: InterfaceIntent; clear: InterfaceIntent | null }[];
  /** True when the action has no key at all. */
  unbound: boolean;
}

/** A line of text the player types: a name, a room code. */
export interface TextFieldModel {
  field: 'name' | 'code';
  label: string;
  value: string;
  maxLength: number;
  placeholder: string;
  enabled: boolean;
}

export interface ControlLineModel {
  label: string;
  keys: string;
}

// --- Panels --------------------------------------------------------------------

/** One line of the inventory's info panel: a short lead, then the rest (`viewmodels/iteminfo.ts`). */
export interface InfoLineModel {
  lead: string;
  text: string;
}

/** What the info panel says of an item beyond its name and its words: its kind, and what it is for. */
/** The six stamps of the item card: one drawing and one colour each (`interface/stamps.ts`). */
export type ItemStamp = 'food' | 'drink' | 'material' | 'part' | 'tool' | 'key';

export interface ItemInfoModel {
  kind: string;
  stamp: ItemStamp;
  uses: InfoLineModel[];
}

export interface ItemSlotModel {
  itemId: ItemId | null;
  name: string;
  count: number;
  description: string;
  buttons: ButtonModel[];
  /** Available food/drink. While selected, the five inventory slots bind this item. */
  assignments?: InterfaceIntent[];
  /** What Shift+click on the tile sends: the whole stack to the other side. Null for an empty slot. */
  shift: InterfaceIntent | null;
  /** What the drop key sends with the pointer on the tile: the whole stack dropped. Null for an empty slot. */
  drop: InterfaceIntent | null;
}

/** One slot of the tool belt, in this player's own order. */
export interface BeltSlotModel {
  /** 0 is the first position. Beyond the first five, a slot is spare. */
  slot: number;
  /** Roman position in the belt. Empty for a spare slot. */
  keyLabel: string;
  toolId: ToolId | null;
  /** The tool as an item, for its icon. Null for an empty slot. */
  itemId: ItemId | null;
  name: string;
  description: string;
  /** In this player's hand. */
  selected: boolean;
  /** Take it in hand or put it away, then one button a numbered slot to move it to. None for an empty slot. */
  buttons: ButtonModel[];
  /** What the drop key sends with the pointer on the tile: a drop the rules refuse, saying why. */
  drop: InterfaceIntent | null;
}

export interface CostRowModel {
  /** The item or tool this row asks for, for its icon. */
  itemId: ItemId;
  name: string;
  have: number;
  need: number;
  enough: boolean;
}

/**
 * Something a recipe or a part needs that is not an item: a hull, another part, a survivor's word, a station.
 * Drawn as a chip beside the item chips, only while it is missing (Luc's bugfix list, line 15: icons, not lines).
 */
export interface NeedChipModel {
  kind: 'hull' | 'attachment' | 'person' | 'station';
  /** "Ribbed canoe", "Port outrigger", "A word with Tink", "Fire". */
  name: string;
}

export interface RecipeRowModel {
  recipeId: RecipeId;
  /** The item the recipe makes, for its icon. Null while the recipe is untaught. */
  itemId: ItemId | null;
  name: string;
  description: string;
  /** How many it makes, only when more than one: "× 2". Empty for one: the name is already on the row. */
  outputText: string;
  /** False until a survivor teaches it. */
  known: boolean;
  inputs: CostRowModel[];
  /**
   * "Needs 3 more plank, hammer", or an empty string when craftable. Not drawn (the chips say it): it is the
   * Make button's note.
   */
  missingText: string;
  /** What is missing that is not an item, as chips. The station is left out: its heading says "not in reach". */
  needs: NeedChipModel[];
  /**
   * "For Ribs and rails" when an open quest of the crew's still asks for what this makes, drawn as a red ! before
   * the name (Luc's bugfix list, line 19). Empty otherwise: no quest, a quest not yet given or done, a step done.
   */
  questText: string;
  /**
   * Where a missing ingredient comes from, when it comes from nowhere a player would look: dirty water is scooped,
   * and the button for it is in the inventory. An empty string otherwise.
   */
  sourceText: string;
  craft: ButtonModel;
  /** Present when more than one can be made. */
  craftAll: ButtonModel | null;
  /** The pin on the row (`pins.ts`). Null while the recipe is untaught. */
  pin: PinToggleModel | null;
}

export interface BuildRowModel {
  id: AttachmentId | 'hull';
  name: string;
  description: string;
  built: boolean;
  costs: CostRowModel[];
  /** "Needs 4 more plank, the ribbed canoe". Not drawn (the chips say it): it is the Build button's note. */
  missingText: string;
  /** What is missing that is not an item, as chips. */
  needs: NeedChipModel[];
  /** "For Steady now" when an open quest of the crew's still asks for this part or hull. Empty otherwise. */
  questText: string;
  build: ButtonModel | null;
  /** The pin on the row, the whole crew's (`pins.ts`). Null once built. */
  pin: PinToggleModel | null;
}

export interface QuestRowModel {
  questId: QuestId;
  name: string;
  description: string;
  kind: 'main' | 'side';
  /** "Active", "Ready to hand in", "On offer", "Done". */
  statusText: string;
  done: boolean;
  /** True while it is on this player's card. */
  tracked: boolean;
  giverText: string;
  tip: string;
  actions: ButtonModel[];
  perk: string;
  objectives: ObjectiveRowModel[];
  /** The items handing it in will give, for their icons. Empty when the reward is not an item, and once the quest is done. */
  rewards: { itemId: ItemId; name: string; count: number }[];
  surprise: boolean;
  /** "Track" puts it on this player's card, "Untrack" takes it off. Null for a quest that is not open. */
  track: ButtonModel | null;
}

export interface MapIslandModel {
  islandId: IslandId;
  name: string;
  /** Its middle on the chart, 0 to 1 from the west and north edges of the chart's square. */
  left: number;
  top: number;
  /** Its size on the chart, as shares of the square's side. The name is written under it. */
  width: number;
  height: number;
  /** Degrees its outline turns, clockwise: for a drawing that has no chart (the greybox). */
  rotationDegrees: number;
  /** "NNE, 420 m" with the map table, otherwise an empty string. */
  bearingText: string;
  /** Where its name is written: the middle of the name, shares of the sheet from its west and north edges. */
  nameLeft: number;
  nameTop: number;
  /** The hand it is written in, fixed for the place: a scribble, never the same twice on one map. */
  hand: PlaceHandModel;
}

/** How one place's name is scribbled on the paper map. */
export interface PlaceHandModel {
  /** Degrees the whole name leans, clockwise. */
  tilt: number;
  /** Each letter: how far it rides above or below the line (em) and how far it turns (degrees). */
  letters: { letter: string; rise: number; turn: number }[];
  /** The short pen stroke under it: degrees it leans and its length as a share of the name's width. */
  strokeTilt: number;
  strokeLength: number;
}

export interface MapMarkerModel {
  kind: 'player' | 'canoe' | 'respawn' | 'quest' | 'survivor' | 'crew' | 'carry';
  label: string;
  left: number;
  top: number;
  /** Clockwise from north, matching the course in the notebook. */
  headingDegrees?: number;
  /** The player's heading, or a bearing from the player to a known point. */
  bearingText?: string;
  /** Crew marks only: the crewmate's toque colour, and their place in the crew (0 to 3). */
  color?: string;
  crewIndex?: number;
}

/** A pin in the chart's own 0..1 coordinates. The close view shows the
 * individual stations, even for a camp spread over an entire island. */
export interface MapCampModel {
  islandId: IslandId;
  name: string;
  left: number;
  top: number;
  bearingText: string;
  owners: { id: PlayerId; name: string; stations: string }[];
  pieces: { left: number; top: number; label: string }[];
}

/** A mark a player left on the map: whose it is, in words ("Your mark", "Sam's mark"), and that player's colour. */
export interface MapMarkModel {
  playerId: PlayerId;
  label: string;
  color: string;
}

export type PanelModel = { title: string; close: ButtonModel } & (
  | {
    id: 'settings';
    tabs: { tab: SettingsTabId; label: string; selected: boolean; intent: InterfaceIntent }[];
    rows: SettingRowModel[];
    /** Controls tab only. */
    bindings: BindingRowModel[];
    /** "Press a key for Paddle. Esc cancels.", a conflict report, or an empty string. */
    bindingNotice: string;
    resetBindings: ButtonModel | null;
    /** "Version 1.0.185 · 931d4b0": which build this is, for a player to read out. */
    version: string;
  }
  | { id: 'how_to_play'; sections: { heading: string; lines: string[]; controls: ControlLineModel[] }[] }
  | import('./changelog.ts').ChangelogPanelBody
  | { id: 'credits'; lines: string[]; completed: boolean; films?: ButtonModel[] }
  | { id: 'pause'; buttons: ButtonModel[]; summary: string }
  | { id: 'save_slots'; slots: SaveSlotModel[]; warning?: string; importButton?: ButtonModel }
  | {
    id: 'inventory';
    navigation: ButtonModel[];
    patternedMeters: boolean;
    meters: MeterModel[];
    quick: (HotbarSlotModel & { clear: InterfaceIntent | null })[];
    clearQuick: ButtonModel;
    backpack: { label: string; slots: ItemSlotModel[] };
    cargo: { label: string; slots: ItemSlotModel[]; accessible: boolean };
    /** The crew's tools on this player's belt: the five numbered slots, then any spare slot with a tool on it. */
    belt: BeltSlotModel[];
    keyItems: { itemId: ItemId; name: string; count: number; description: string; drop: InterfaceIntent; buttons: ButtonModel[] }[];
    /** The info panel's lines for every item on the sheet, by item. */
    info: Partial<Record<ItemId, ItemInfoModel>>;
    stow: ButtonModel;
    fillWater: ButtonModel;
    /** Rewards that did not fit, with the button that claims them. */
    pendingRewards: { text: string; items: { itemId: ItemId; name: string; count: number }[]; claim: ButtonModel } | null;
    stationsText: string;
    campButton: ButtonModel;
  }
  | {
    id: 'crafting';
    campButton: ButtonModel;
    /**
     * The one menu that is open, with its recipes: the hands (what the crafting key opens on), or a station of the
     * camp the player stands in. No other station is listed here: a station on the canoe has its menu on the boat.
     */
    stations: { name: string; recipes: RecipeRowModel[] }[];
    /** The menu that is open: 'hands', or the camp station's kind. */
    tab: StationId;
    /** "Fire: cooks, boils and renders": a camp station's menu in a few words. Empty on the hands. */
    about: string;
    /** The row of cards: the hands, then each station of the camp the player stands in. Empty away from a camp. */
    doors: CraftDoorModel[];
    /** Hands only. One line for whatever an open quest needs and the list does not show: what, and where it is made. */
    elsewhere: CraftElsewhereModel[];
    /** Hands only. Where the rest is made, when there is something to say (`craftRestText`). Empty otherwise. */
    restText: string;
    fireRest?: ButtonModel;
  }
  | {
    id: 'canoe_builder';
    hullTier: number;
    camp: ShoreCampModel | null;
    sleep: ButtonModel | null;
    paintButton: ButtonModel;
    paint: {
      canoeName: string;
      canName: boolean;
      tier: number;
      parts: AttachmentId[];
      selected: FinishId;
      name: string;
      legend: string;
      hint: string;
      fitted: string;
      apply: ButtonModel;
      choices: { id: FinishId; name: string; locked: boolean; worn: boolean; intent: InterfaceIntent }[];
    } | null;
    campButton: ButtonModel;
    /** The icons across the top: the canoe builder, then each station built on the canoe (`stations.ts`). */
    tabs: BoatTabModel[];
    /** The station whose menu is shown, or null while the canoe builder is. */
    station: BoatStationModel | null;
    /** What to build to get a station's menu, while the canoe carries none. An empty string otherwise. */
    stationsHint: string;
    /** Why nothing can be built right now, or an empty string. */
    blockedText: string;
    statLines: string[];
    upgrades: import('./upgrades.ts').UpgradeBook | null;
    hull: BuildRowModel | null;
    attachments: BuildRowModel[];
  }
  | {
    id: 'quest_log';
    groups: { heading: string; quests: QuestRowModel[] }[];
    leads: { clue: string; count: number }[];
  }
  | {
    id: 'map';
    paddler?: import('../../data/cast.ts').CharacterId;
    fullChart: boolean;
    areas: { id: string; main: boolean; label: string; left: number; top: number; width: number }[];
    /** "3 of 15 places found": it names none of the places not found. */
    summary: string;
    /** The places whose names are on the crew's map, each with its name in its own hand. No other place is here. */
    islands: MapIslandModel[];
    markers: MapMarkerModel[];
    margin?: { place: string; conditions: string; weather: WeatherKind; night: boolean };
    camps?: MapCampModel[];
    /** The marks standing (the crew's pings), in player order: a legend row each. Absent: none. */
    marks?: MapMarkModel[];
    /** The canoe is still going under the map, on the auto-paddle: the key that stops it. Absent: it is not. */
    paddling?: { keyLabel: string };
    /** One line that says how a spot is marked and how a mark is taken down. Absent or empty: no line. */
    markHint?: string;
  }
  | { id: 'dialogue'; speaker: string; text: string; options: ButtonModel[] }
  | {
    id: 'crew_host';
    phase: 'idle' | 'connecting' | 'open' | 'reconnecting' | 'failed';
    name: TextFieldModel;
    /** How the line to the relay is doing, in one sentence. Empty when there is nothing to say. */
    status: string;
    statusTone: Tone;
    /** The room, once there is one: its code as read aloud ("FHJ-K3M"), the link to send, and the button that copies it. */
    room: { code: string; link: string; copy: ButtonModel } | null;
    lines: string[];
    /** What to do next: open the room, try again, start a game. The first is the one Enter presses. */
    actions: ButtonModel[];
    stop: ButtonModel | null;
    /** The crewmates the host may take out of the game: everyone but the host, here or away. Empty on any other screen. */
    roster: { playerId: number; name: string; here: boolean; remove: ButtonModel }[];
  }
  | {
    id: 'crew_join';
    code: TextFieldModel;
    name: TextFieldModel;
    status: string;
    statusTone: Tone;
    lines: string[];
    join: ButtonModel;
    cancel: ButtonModel | null;
    /** The same note as the main menu's: a friend with an invite link lands here first. */
    graphicsCard?: import('./graphicscard.ts').GraphicsCardNoteModel | null;
  }
  | import('./feedback.ts').FeedbackPanelBody
  | import('./cast.ts').CastPanelBody
  | import('./notebook.ts').NotebookPanelBody
);

export interface ConfirmModel {
  title: string;
  message: string;
  accept: ButtonModel;
  cancel: ButtonModel;
  discard?: ButtonModel;
}

export interface DebugModel {
  /** False when only the extra lines are wanted. */
  showFrameRate: boolean;
  framesPerSecond: number;
  /** Milliseconds from one frame to the next. */
  frameMilliseconds: number;
  /** Milliseconds of work inside the frame. */
  workMilliseconds: number;
  /** Extra debug lines: the bot's status, the staged shot. */
  lines: string[];
}

/**
 * The built view's slip (`builtview.ts`): what the screen says under the canoe while it holds the new piece.
 * While this is set the panel, the HUD and the notes are put away, and a click anywhere sends `dismiss`.
 */
export interface BuiltModel {
  shore?: boolean;
  /** "Built", or "Hull rebuilt". */
  kicker: string;
  /** The piece's name. */
  title: string;
  /** The builder's own line about it. */
  text: string;
  /** How to get the screen back sooner. */
  hint: string;
  dismiss: InterfaceIntent;
}

/** One frame of UI. `update` gets a fresh one every frame. */
export interface InterfaceModel {
  screen: ScreenId;
  /** 0.75 to 1.5, from the accessibility settings. */
  uiScale: number;
  patternedMeters: boolean;
  /** True while the simulation is frozen. */
  paused: boolean;
  lobby: LobbyModel | null;
  hud: HudModel | null;
  toasts: ToastModel[];
  /** The panel that has the keyboard, or null. A confirm dialog sits on top of it. */
  panel: PanelModel | null;
  /** Ids of every open panel, bottom to top. */
  openPanels: PanelId[];
  confirm: ConfirmModel | null;
  /** Set while the built view holds the screen. */
  built: BuiltModel | null;
  /** The chart under the map. Null in the lobby. */
  chart: ChartModel | null;
  /** The arrival card, while one is on the screen (`arrival.ts`). Null or absent: none. */
  arrival?: ArrivalModel | null;
  work?: import('../fieldwork.ts').FieldWork | null;
  /** The crew's vote on a canoe build, while one is open (`vote.ts`). Null or absent: none. */
  vote?: import('./vote.ts').VoteCardModel | null;
  /** Tom's trip plan at the start of a new game, standing over the play until the first stroke (`notebook.ts`). Null or absent: none. */
  note?: Extract<PanelModel, { id: 'notebook' }> | null;
  debug: DebugModel | null;
}
