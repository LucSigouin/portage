import { hasAttachment } from './inventory.ts';
import type { GameState, PlayerState } from './types.ts';

export function radioHearsTom(state: GameState): boolean {
  return hasAttachment(state, 'radio') && !state.flags.beacon_lit && !state.flags.tom_found;
}

export function nearRadio(player: PlayerState, canoe: GameState['canoe']): boolean {
  return player.mode === 'canoe' || Math.hypot(player.position.x - canoe.position.x, player.position.z - canoe.position.z) < 8;
}

/** "Three whistles at dawn, three clicks at dusk." Three times through the dusk. */
export const CLICK_HOURS: readonly number[] = [19.75, 20.25, 20.75];
/** A step of the clock longer than this is a sleep or a load: what fell inside it was slept through. */
const LONGEST_HEARD_STEP = 0.5;

/** True when the clock passed `mark` going from `before` to `after` (hours, 0 to 24), in one ordinary step. */
export function clockPassed(before: number, after: number, mark: number): boolean {
  const step = after >= before ? after - before : after + 24 - before;
  if (step <= 0 || step > LONGEST_HEARD_STEP) return false;
  return after >= before ? before < mark && mark <= after : before < mark || mark <= after;
}

/** The sound and its caption share a clock, including the silence over a sleep or in the worst weather. */
export function duskClicks(before: number, after: number, stormLevel: number): boolean {
  return stormLevel < 0.9 && CLICK_HOURS.some(mark => clockPassed(before, after, mark));
}
