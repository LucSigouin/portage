/** The portage's words on the HUD (`sim/portage.ts`): what the portage key does now, and the line while carrying. */
import type { Settings } from '../../settings/index.ts';
import { CARRY_START, FISH_BLAZE, TRAIL_FISH } from '../../data/hourglass.ts';
import type { PlayerState } from '../../sim/index.ts';
import { campBearing } from './shorecamp.ts';
import { isCarried, isPortageLeader, playerOf, portageCommand } from '../../sim/index.ts';
import type { GameState, PlayerId } from '../../sim/index.ts';
import { primaryKey } from './format.ts';

export const PORTAGE_LIFT_TEXT = 'Carry the canoe';
export const PORTAGE_HOLD_TEXT = 'Take hold of the canoe';
export const PORTAGE_SET_DOWN_TEXT = 'Set the canoe down';
export const PORTAGE_LET_GO_TEXT = 'Let go of the canoe';

/** The depot jar describes this trail. A crew can also find it by landing beside the cairn. */
export function carryLead(state: GameState, player: PlayerState) {
  if (state.flags.hourglass_fish) return null;
  const from = player.mode === 'canoe' ? state.canoe.position : player.position;
  const toBeach = Math.hypot(from.x - CARRY_START.x, from.z - CARRY_START.z);
  if (toBeach > 450 || (toBeach > 70 && !state.discoveredIslands.includes('the_boathouse')
    && !state.bottlesFound.includes('bottle_04'))) return null;
  const carrying = player.mode === 'portage';
  const point = carrying ? FISH_BLAZE : CARRY_START;
  return { point, toBeach, bearing: campBearing(from, point), label: carrying ? 'Red fish sign' : 'Hourglass Portage' };
}

export function carryHint(state: GameState, player: PlayerState, settings: Settings): string | null {
  const lead = carryLead(state, player);
  if (!lead) return null;
  const keys = settings.controls.keyBindings;
  if (player.mode === 'portage') {
    if (lead.toBeach > 75) return null;
    return `Red fish sign · ${lead.bearing} · ${TRAIL_FISH} smoked fish`;
  }
  if (lead.toBeach <= 15) {
    if (player.mode === 'canoe') return 'Beach at the cairn to start the portage.';
    return portageCommand(state, player.id) && keys.portage.length
      ? `Lift with ${primaryKey(keys, 'portage')}. Follow the trail to the red fish sign.` : null;
  }
  if (player.mode !== 'canoe' || lead.toBeach > 225) return null;
  return `Optional · Hourglass Portage ${lead.bearing}. Portage 40 m for ${TRAIL_FISH} smoked fish.`;
}

/** What the portage key would do for this player now, as a prompt's words and key. Null when it would do nothing. */
export function portagePrompt(state: GameState, settings: Settings, playerId: PlayerId): { text: string; keyLabel: string } | null {
  const command = portageCommand(state, playerId);
  if (!command) return null;
  const keyLabel = primaryKey(settings.controls.keyBindings, 'portage');
  if (command.type === 'portage_set_down') return { text: isPortageLeader(state, playerId) ? PORTAGE_SET_DOWN_TEXT : PORTAGE_LET_GO_TEXT, keyLabel };
  return { text: isCarried(state) ? PORTAGE_HOLD_TEXT : PORTAGE_LIFT_TEXT, keyLabel };
}

/** The status line under the canoe: who leads, and how many hold it. Empty unless this player is carrying. */
export function portageLine(state: GameState, playerId: PlayerId): string | null {
  if (playerOf(state, playerId).mode !== 'portage') return null;
  const count = state.canoe.portagedBy.length;
  const lead = isPortageLeader(state, playerId) ? 'Carrying the canoe' : 'Holding the canoe';
  return count > 1 ? `${lead}, ${count} under it` : lead;
}
