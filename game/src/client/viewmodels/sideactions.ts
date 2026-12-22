/**
 * The card at the right of the screen in the canoe (feedback 64): at most three things a paddler can do this moment,
 * each with its key. Nothing is listed that would be refused, and with nothing to do there is no card. The first
 * crossing has its own lesson, so the card waits until the canoe is over the bay.
 */
import { LINE_SPEED, lineFishes, lineHolds, playerOf } from '../../sim/index.ts';
import type { Command, GameState, PlayerId } from '../../sim/index.ts';
import type { Settings } from '../../settings/index.ts';
import type { InterfaceIntent } from '../intents.ts';
import { primaryKey, waterPercent } from './format.ts';

export interface SideActionModel {
  id: 'line' | 'bail' | 'look';
  keyLabel: string;
  text: string;
  /** How it stands: the water aboard, the fish on its way. Empty when there is nothing to say. */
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

/** What the line's key sends now: out, in, or nothing where a line cannot be. */
export function lineCommand(state: GameState, playerId: PlayerId): Command | null {
  if (playerOf(state, playerId).mode !== 'canoe') return null;
  if (state.canoe.lineOut) return { type: 'trail_line', out: false };
  return lineHolds(state) ? { type: 'trail_line', out: true } : null;
}

function lineNote(state: GameState): string {
  const { lineOut, speed, fishProgress } = state.canoe;
  if (!lineOut) return '';
  if (!lineFishes(state)) return Math.abs(speed) > LINE_SPEED.maximum ? 'Too fast for a bite' : 'Paddle to trail it';
  // In tenths, so the card is not drawn again every frame.
  return fishProgress >= 1 ? 'Cargo is full' : `Next fish ${Math.floor(fishProgress * 10) * 10}%`;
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
      id: 'line', keyLabel: primaryKey(keys, 'trailLine'), text: canoe.lineOut ? 'Bring the line in' : 'Trail a line',
      note: lineNote(state), urgent: false, intent: { type: 'command', command: line },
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
