/** The portage's words on the HUD (`sim/portage.ts`): what the portage key does now, and the line while carrying. */
import { FALLS, fallsCoordinates } from '../../data/falls.ts';
import { reaches, relative, bypasses } from '../../data/river.ts';
import type { Settings } from '../../settings/index.ts';
import { gateTrailDistance } from '../../sim/lakes.ts';
import { GATE, gateLanding, gateBow, gateCoordinates } from '../../data/gate.ts';
import { CARRY_START, FISH_BLAZE, TRAIL_FISH } from '../../data/hourglass.ts';
import type { PlayerState } from '../../sim/index.ts';
import { campBearing } from './shorecamp.ts';
import { hullGrounding, isCarried, isPortageLeader, playerOf, portageCommand, terrainHeight } from '../../sim/index.ts';
import type { GameState, PlayerId } from '../../sim/index.ts';
import { primaryKey } from './format.ts';

export const PORTAGE_LIFT_TEXT = 'Carry the canoe';
export const PORTAGE_HOLD_TEXT = 'Take hold of the canoe';
export const PORTAGE_SET_DOWN_TEXT = 'Set the canoe down';
export const PORTAGE_LET_GO_TEXT = 'Let go of the canoe';

/** Leave the route for the paddler to discover. Give a bearing only
 * after they have tried to run the falls and grounded the canoe. */
export function fallsHint(state: GameState, player: PlayerState, settings: Settings): string | null {
  const { canoe } = state;
  if (player.mode !== 'canoe') return null;
  for (const f of FALLS) {
    const { along, across } = fallsCoordinates(f, canoe.position);
    if (Math.abs(along) > 45 || Math.abs(across) > f.span + 4) continue;
    if (canoe.beached && Math.abs(along) < 21) {
      const path = f.carry.path;
      const shore = along < 0 ? path[0] : path[path.length - 1];
      const keys = settings.controls.keyBindings;
      const back = keys.backPaddle.length ? `Back off with ${primaryKey(keys, 'backPaddle')}. ` : '';
      return `${back}${f.name}. Portage beach ${campBearing(canoe.position, shore)}.`;
    }
    if (along * Math.sin(canoe.heading + f.angle) < 0) return `${f.name} ahead. Look for a yellow canoe sign on shore.`;
  }
  return null;
}

/** Direct a grounded crew away from the logs and onto the trail at either beach. */
export function gateHint(state: GameState, player: PlayerState, settings: Settings): string | null {
  const { canoe } = state;
  const { along, across } = gateCoordinates(canoe.position);
  if (Math.abs(along) > 195 || Math.abs(across) > 185) return null;
  const offset = along - gateBow(across);
  const { shore, heading } = gateLanding(offset > 0);
  const distance = Math.hypot(canoe.position.x - shore.x, canoe.position.z - shore.z);
  const nearLogs = Math.abs(offset) < 24 && Math.abs(across) < GATE.halfSpan + 3;
  const onPath = gateTrailDistance(canoe.position.x, canoe.position.z) < 10;
  const outbound = distance < 16 && Math.cos(canoe.heading - heading) < 0;
  const keys = settings.controls.keyBindings;
  if (player.mode === 'canoe') {
    if (nearLogs) {
      const back = canoe.beached && keys.backPaddle.length ? `Back off with ${primaryKey(keys, 'backPaddle')}. ` : '';
      return `${back}Beaver dam. Portage beach ${campBearing(canoe.position, shore)}.`;
    }
    if (outbound) return canoe.beached ? 'Paddle forward to push off.' : null;
    if (!canoe.beached) {
      return distance < 95 && Math.cos(canoe.heading - heading) > 0
        ? 'Beaver dam at The Gate. Beach by the yellow canoe sign.' : null;
    }
    if (distance > 16) return null;
    return state.players.length > 1 ? 'Everyone ashore before lifting the canoe.' : 'Step out to start the portage.';
  }
  if (!onPath && distance > 16 && !nearLogs) return null;
  if (player.mode === 'portage') {
    if (!isPortageLeader(state, player.id)) return 'Follow the lead carrier along the trail.';
    if (outbound && (hullGrounding(canoe.position.x, canoe.position.z, canoe.heading, canoe.hullTier) <= 0
      || terrainHeight(player.position.x, player.position.z) < -.5)) {
      return 'Set the canoe down here, then board.';
    }
    if (nearLogs) return 'The logs block the way. Take the shore trail by the yellow sign.';
    return outbound ? 'Wade into the shallows to launch.' : 'Follow the shore trail around the dam to the next yellow sign.';
  }
  if (Math.hypot(player.position.x - canoe.position.x, player.position.z - canoe.position.z) > 6) return null;
  if (isCarried(state)) return null;
  if (nearLogs) return 'Board again and paddle to the yellow sign on shore.';
  if (!canoe.beached || (outbound && terrainHeight(canoe.position.x, canoe.position.z) < 0)) return 'Board the canoe and paddle away from the dam.';
  if (state.players.some(other => other.mode === 'canoe')) return 'Everyone needs to step out before you lift.';
  if (!keys.portage.length) return 'Bind Portage in Controls to lift the canoe.';
  return portageCommand(state, player.id)
    ? `Press ${primaryKey(keys, 'portage')} to lift the canoe onto your shoulders.`
    : 'Step closer to the canoe to lift it.';
}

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

/** Both ways through the narrows have a signed landing before the first ledge. */
export function riverHint(state: GameState, player: PlayerState): string | null {
  if (player.mode !== 'canoe' || state.canoe.beached) return null;
  const { position, heading } = state.canoe;
  for (const [i, r] of reaches.entries()) {
    const { along, across } = relative(r, position.x, position.z);
    if (Math.abs(along) > 112 || Math.abs(across) > 80) continue;
    if (Math.abs(along) < 32) {
      return state.weather.kind === 'rain' || state.weather.kind === 'storm'
        ? 'Rain has quickened the current. Aim for the gaps.' : null;
    }
    if (along * Math.sin(heading + r.angle) >= 0) continue;
    if (!r.rough) return Math.abs(along) < 64 ? 'Fast water ahead. Steer between the rocks.' : null;
    const trail = bypasses[i - 2].path;
    const beach = along < 0 ? trail[0] : trail[trail.length - 1];
    return `${r.name}. Run the rapids or carry from the yellow sign ${campBearing(position, beach)}.`;
  }
  return null;
}
