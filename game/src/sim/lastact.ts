/**
 * The last act's two rules (`data/lastact.ts`): the moment Dad's fire is lit is kept, and the bush plane passes over
 * it once, a fixed time later, for the whole crew at once. Nothing else: the fire's catching and the plane's flight
 * are the look's, worked out from these two.
 */
import { LAST_ACT } from '../data/lastact.ts';
import { emit } from './inventory.ts';
import type { GameState } from './types.ts';

/** The crew has followed the signal to Tom and has supplies for the way back. */
export function dadAtCairn(state: GameState): boolean {
  const quest = state.quests?.the_beacon;
  if (!quest) return false;
  return quest.status === 'completed' || (quest.status === 'active' && quest.progress[0] >= 12
    && quest.progress[1] >= 1 && quest.progress[2] >= 1 && quest.progress.length === 4);
}

/** The crew lights the signal as they remember Dad. The flight is an epilogue. */
export function markBeaconLit(state: GameState): void {
  if (state.beaconLitAt === undefined) state.beaconLitAt = state.time;
}

/** Seconds since the fire was lit, or null while it is not (or was lit in a save from before the plane). */
export function secondsSinceLit(state: GameState): number | null {
  return state.beaconLitAt === undefined ? null : state.time - state.beaconLitAt;
}

/** Each step: the plane passes over the fire once, `planeOverSeconds` after it was lit. */
export function stepLastAct(state: GameState): void {
  if (state.flags.plane_passed) return;
  const since = secondsSinceLit(state);
  if (since === null || since < LAST_ACT.planeOverSeconds) return;
  state.flags.plane_passed = true;
  emit(state, { type: 'plane_passed' });
}
