import { CAMP_LAYOUTS } from '../data/index.ts';
import { TUNING } from '../data/tuning.ts';
import { approachTo } from './solids.ts';
import { campInReach, playerOf, portableInReach } from './inventory.ts';
import type { GameState, PlayerId } from './types.ts';

/**
 * The cooking tab works across camp. Sitting is for the actual ring of
 * stones or a portable fire beside the player. The usual survival rules
 * already award warmth and rest here. Only the drawn pose changes.
 */
export function fireFacing(state: GameState, playerId: PlayerId): number | undefined {
  const player = playerOf(state, playerId);
  if (player.mode !== 'foot' || player.leap || player.asleep || player.dialogue) return;
  const { x, z } = player.position;
  let nearest = Infinity, facing: number | undefined;
  function consider(point: { x: number; z: number }, reach: number) {
    const dx = point.x - x, dz = z - point.z;
    const distance = Math.hypot(dx, dz);
    if (distance > reach || distance >= nearest) return;
    nearest = distance;
    facing = Math.atan2(dx, -dz);
  }
  const camp = campInReach(player);
  if (camp) {
    const ring = CAMP_LAYOUTS[camp.id]?.landmarks.find(site => site.kind === 'campfire');
    if (ring) consider(ring, TUNING.foot.benchRange + approachTo(ring.x, ring.z).depth);
  }
  for (const piece of state.camp) {
    if (piece.station === 'fire' && piece.position && portableInReach(player, piece)) consider(piece.position, TUNING.foot.benchRange);
  }
  return facing;
}
