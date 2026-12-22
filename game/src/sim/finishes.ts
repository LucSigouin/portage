import { isFinish } from '../data/finishes.ts';
import type { FinishId } from '../data/finishes.ts';
import { TUNING } from '../data/tuning.ts';
import { failure, success } from './crafting.ts';
import { BELL_PIER, BELL_POST } from './dock.ts';
import { atCanoe, emit } from './inventory.ts';
import { returningLoon } from './lodge.ts';
import type { CommandResult, GameState, PlayerState } from './types.ts';

/** The post, gangway and far end of the pier at Bell Dock. A paddler
 * alongside can hear Wren just as well as a walker can. */
export { BELL_PIER, BELL_POST };
export const TOLL_INTERVAL = 1.75;
export const TOLLS = 7;
export const BELL_HOURS = [7, 21] as const;

const earnedBy = { loon: 'loon_seen', bell: 'wren_heard', pilot: 'pilot_tin' } as const;

export function hasFinish(state: GameState, finish: FinishId): boolean {
  return finish === 'pines' || state.flags[earnedBy[finish]] === true;
}

export function earnFinish(state: GameState, finish: Exclude<FinishId, 'pines'>): void {
  if (hasFinish(state, finish)) return;
  state.flags[earnedBy[finish]] = true;
  emit(state, { type: 'finish_earned', finish });
}

export function paintCanoe(state: GameState, player: PlayerState, finish: FinishId): CommandResult {
  if (!isFinish(finish)) return failure('unknown_id');
  if (!hasFinish(state, finish)) return failure('finish_locked');
  if (!state.canoe.beached) return failure('canoe_not_beached');
  if (!atCanoe(state, player)) return failure('not_at_canoe');
  if ((state.canoe.finish ?? 'pines') !== finish) {
    state.canoe.finish = finish;
    emit(state, { type: 'canoe_painted', finish });
  }
  return success();
}

function byDock({ x, z }: { x: number; z: number }): boolean {
  const dx = BELL_PIER.x - BELL_POST.x, dz = BELL_PIER.z - BELL_POST.z;
  const px = x - BELL_POST.x, pz = z - BELL_POST.z;
  const t = Math.max(0, Math.min(1, (dx * px + dz * pz) / (dx * dx + dz * dz)));
  return Math.hypot(px - dx * t, pz - dz * t) <= 18;
}

/** Neither sound settings nor the camera decide shared discoveries. */
export function noticeFinishes(state: GameState): void {
  const now = state.time % TUNING.time.daySeconds;
  const evening = now - BELL_HOURS[1] * TUNING.time.hourSeconds;
  if (!hasFinish(state, 'bell') && evening >= 0 && evening < TOLLS * TOLL_INTERVAL
    && state.players.some(p => p.connected && !p.asleep && byDock(p.position))) earnFinish(state, 'bell');
  if (hasFinish(state, 'loon')) return;
  const loon = returningLoon(state.time, state.lodgeAlarms);
  if (!loon || loon.age < .86) return;
  if (state.players.some(p => p.connected && !p.asleep &&
    Math.hypot(p.position.x - loon.x, p.position.z - loon.z) <= 64)) earnFinish(state, 'loon');
}
