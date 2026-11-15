/**
 * Swim out to the canoe (Luc, round 7: "if a teamate leaves the island if you go in the water you can press F to
 * spawn in th boat"). In a crew, a player left ashore when a crewmate takes the canoe wades into the water and
 * boards it from afar. It is the `board` command with one more case, so the wire keeps its shape.
 *
 * - Only in a crew: with one player connected the rule is off, so nobody alone skips a crossing.
 * - Only on foot and in the water: the ground under them is at least `TUNING.foot.swimOutDepth` under the surface
 *   (a walker can wade down to `TUNING.foot.wadeDepth`).
 * - Only when the canoe is away: afloat, or beached on another island, and more than `TUNING.canoe.swimOutRange`
 *   from them. A canoe beached on their own island is walked to.
 */
import { TUNING } from '../data/tuning.ts';
import { connectedPlayers } from './inventory.ts';
import { groundHeight, islandAt } from './world.ts';
import type { GameState, PlayerState } from './types.ts';

/** The words on the prompt. */
export const SWIM_OUT_PROMPT = 'Swim out to the canoe';

/** True when `player` may board the canoe from where they stand in the water. `hullDistance`: how far the hull is from them. */
export function canSwimOut(state: GameState, player: PlayerState, hullDistance: number): boolean {
  if (player.mode !== 'foot' || !player.connected) return false;
  if (connectedPlayers(state).length < 2) return false;
  if (hullDistance <= TUNING.canoe.swimOutRange) return false;
  const { x, z } = player.position;
  if (groundHeight(x, z) > -TUNING.foot.swimOutDepth) return false;
  const canoe = state.canoe;
  return !canoe.beached || canoe.lastBeached.islandId !== islandAt(x, z);
}
