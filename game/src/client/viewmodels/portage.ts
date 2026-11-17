/** The portage's words on the HUD (`sim/portage.ts`): what the portage key does now, and the line while carrying. */
import type { Settings } from '../../settings/index.ts';
import { isCarried, isPortageLeader, playerOf, portageCommand } from '../../sim/index.ts';
import type { GameState, PlayerId } from '../../sim/index.ts';
import { primaryKey } from './format.ts';

export const PORTAGE_LIFT_TEXT = 'Carry the canoe';
export const PORTAGE_HOLD_TEXT = 'Take hold of the canoe';
export const PORTAGE_SET_DOWN_TEXT = 'Set the canoe down';
export const PORTAGE_LET_GO_TEXT = 'Let go of the canoe';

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
