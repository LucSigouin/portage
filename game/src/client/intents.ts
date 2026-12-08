/**
 * Everything the DOM UI can ask for. The UI holds no rules: it renders the
 * interface model and emits one of these when the player clicks or types.
 * The session decides what each intent does.
 */
import type { CharacterId } from '../data/index.ts';
import type { InputAction } from '../settings/index.ts';
import type { Command } from '../sim/index.ts';
import type { BoatTabId, PanelId, SettingsTabId } from './panels.ts';
import type { PlaceableId, StationId } from '../data/index.ts';
import type { NoteId } from '../data/bottles.ts';

/** Panels the UI may ask to open. Dialogue and confirm dialogs open by themselves. */
export type OpenablePanelId = Exclude<PanelId, 'dialogue' | 'confirm'>;

/** Dotted path of one settings value, for example `audio.master`. */
export type SettingId =
  | 'audio.master' | 'audio.music' | 'audio.effects' | 'audio.ambience'
  | 'graphics.qualityPreset' | 'graphics.renderScale' | 'graphics.shadows' | 'graphics.waterDetail'
  | 'graphics.fieldOfView' | 'graphics.fpsCap' | 'graphics.showFps'
  | 'controls.mouseSensitivity' | 'controls.invertY' | 'controls.cameraAutoCentre'
  | 'gameplay.difficulty' | 'gameplay.autosaveIntervalSeconds' | 'gameplay.hints'
  | 'accessibility.uiScale' | 'accessibility.reduceCameraMotion' | 'accessibility.patternedMeters'
  | 'accessibility.arrivalCards';

export type SettingValue = number | boolean | string;

export type InterfaceSound = 'hover' | 'click' | 'open' | 'close' | 'error' | 'tab';

export type InterfaceIntent =
  // panels
  | { type: 'open_panel'; panel: OpenablePanelId }
  | { type: 'close_panel' }
  | { type: 'resume' }
  /** The full screen line of the lobby menu and the pause card (`fullscreen.ts`). */
  | { type: 'toggle_fullscreen' }
  | { type: 'select_settings_tab'; tab: SettingsTabId }
  /** A click on an icon of the boat's menu: the canoe builder, or a station built on the canoe. */
  | { type: 'select_boat_tab'; tab: BoatTabId }
  /** A click on a card of the crafting panel: the hands, or a station of the camp the player stands in. */
  | { type: 'select_craft_tab'; tab: StationId }
  | { type: 'answer_confirm'; accepted: boolean }
  /** A page of Tom's notebook: an index line, Earlier or Later, or the card's Notebook button (`viewmodels/notebook.ts`). */
  | { type: 'notebook_page'; page: NoteId }
  /** The trip plan's Close: it goes, and stays the notebook's first page. */
  | { type: 'dismiss_note' }
  // the rules engine
  | { type: 'command'; command: Command }
  /** "Set down" on a carried camp thing: the ghost walks ahead until it is set down or put away (`viewmodels/placing.ts`). */
  | { type: 'set_down'; itemId: PlaceableId }
  // settings
  | { type: 'change_setting'; setting: SettingId; value: SettingValue }
  | { type: 'begin_rebind'; action: InputAction; slot: number }
  | { type: 'cancel_rebind' }
  | { type: 'clear_binding'; action: InputAction; slot: number }
  | { type: 'reset_key_bindings' }
  // save slots
  | { type: 'continue_game' }
  | { type: 'new_game'; slot: number }
  | { type: 'load_game'; slot: number }
  | { type: 'delete_save'; slot: number }
  | { type: 'quit_to_lobby' }
  // the crew lobby (a game built with a relay address)
  | { type: 'crew_field'; field: 'name' | 'code'; value: string }
  | { type: 'crew_open_room' }
  | { type: 'crew_stop_hosting' }
  | { type: 'crew_copied' }
  | { type: 'crew_join' }
  | { type: 'crew_cancel_join' }
  /** The host asks to take a crewmate out of the game. A yes is asked first. */
  | { type: 'crew_remove'; playerId: number }
  // the pick screen (viewmodels/cast.ts): mark one of the four, then start or join as them. Back is `close_panel`.
  | { type: 'cast_mark'; character: CharacterId }
  | { type: 'cast_confirm' }
  // the Feedback panel (feedback.ts)
  | { type: 'feedback_field'; field: 'note' | 'name'; value: string }
  | { type: 'feedback_kind'; kind: 'bug' | 'idea' | 'other' }
  | { type: 'feedback_send' }
  // the built view (builtview.ts): a click gives the screen back before its six seconds are up
  | { type: 'end_built_view' }
  // feedback only: the pointer moved onto a control
  | { type: 'hover' };
