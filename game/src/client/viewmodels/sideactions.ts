/**
 * The card at the right of the screen in the canoe (feedback 64): at most three things a paddler can do this moment,
 * each with its key. Nothing is listed that would be refused, and with nothing to do there is no card. The first
 * crossing has its own lesson, so the card waits until the canoe is over the bay.
 */
import { playerOf } from '../../sim/index.ts';
import type { Command, GameState, PlayerId } from '../../sim/index.ts';
import type { Settings } from '../../settings/index.ts';
import type { InterfaceIntent } from '../intents.ts';
import { primaryKey, waterPercent } from './format.ts';

export interface SideActionModel {
  id: 'line' | 'bail' | 'look';
  keyLabel: string;
  text: string;
  /** How it stands: the water aboard. Empty when there is nothing to say. */
  note: string;
  /** True while it wants doing. */
  urgent: boolean;
  /** Null for the one that is held down. */
  intent: InterfaceIntent | null;
}

/** Less water than this is not worth a stop, percent. */
export const BAIL_WORTH = 5;
/** From here the bailing line asks for it. */
export const BAIL_URGENT = 40;

export function lineCommand(state: GameState, playerId: PlayerId): Command | null {
  const player = playerOf(state, playerId);
  return player.mode === 'canoe' && !player.fishing && !state.canoe.beached && state.canoe.attachments.includes('fishing_rig')
    ? { type: 'fish', action: 'start' } : null;
}

export function buildSideActions(state: GameState, settings: Settings, playerId: PlayerId): SideActionModel[] {
  const player = playerOf(state, playerId);
  const { canoe } = state;
  if (player.mode !== 'canoe' || !player.connected || player.asleep || player.dialogue || canoe.beached
    || state.quests.bail_out.status !== 'completed') return [];
  const keys = settings.controls.keyBindings;
  const actions: SideActionModel[] = [];
  const line = lineCommand(state, playerId);
  if (line) {
    actions.push({
      id: 'line', keyLabel: primaryKey(keys, 'trailLine'), text: 'Fish',
      note: '', urgent: false, intent: { type: 'command', command: line },
    });
  }
  const water = waterPercent(state);
  if (water >= BAIL_WORTH) {
    actions.push({
      id: 'bail', keyLabel: primaryKey(keys, 'bail'), text: player.bailing ? 'Bailing' : 'Hold to bail',
      note: `Water ${Math.floor(water / 5) * 5}%`, urgent: water >= BAIL_URGENT, intent: null,
    });
  }
  actions.push({ id: 'look', keyLabel: primaryKey(keys, 'lookAround'), text: 'Look around', note: '', urgent: false, intent: { type: 'look_around' } });
  return actions;
}
