/**
 * Swim out to the canoe (Luc, round 7: "if a teamate leaves the island if you go in the water you can press F to
 * spawn in th boat"). In a crew, a player left ashore when a crewmate takes the canoe wades into the water and
 * boards it from afar. It is the `board` command with one more case, so the wire keeps its shape.
 *
 * - Only in a crew: with one player connected the rule is off, so nobody alone skips a crossing.
 * - Only on foot and in the water: the ground under them is at least `TUNING.foot.swimOutDepth` under the surface
 *   (a walker can wade down to `TUNING.foot.wadeDepth`).
 * - Only when the canoe is away: more than `TUNING.canoe.swimOutRange` from them, and afloat or beached across
 *   water. A beached canoe they can wade to is walked to. "Can wade to" is the straight way from where they stand
 *   to the hull never going deeper than a walker wades (`TUNING.foot.wadeDepth`): on a mainland two shores have no
 *   names to tell apart (the island names it used to compare are null between places), so the ground is asked.
 */
import { TUNING } from '../data/tuning.ts';
import { connectedPlayers } from './inventory.ts';
import { groundHeight, terrainHeight } from './world.ts';
import type { GameState, PlayerState } from './types.ts';

/** The words on the prompt. */
export const SWIM_OUT_PROMPT = 'Swim out to the canoe';

/** The straight way to the hull is looked at every this many metres. */
const WADE_STEP = 2;
/** Further than this the hull is away without looking: nobody wades half a kilometre. */
const WADE_FAR = 500;

/**
 * True when a walker at (x, z) can wade to a hull beached at (hullX, hullZ): the straight way between them is dry
 * or no deeper than a wade, up to where the hull is boarded from (`TUNING.canoe.accessRange`: a grounded hull's
 * middle may lie in deeper water than its bow).
 */
export function canWadeTo(x: number, z: number, hullX: number, hullZ: number): boolean {
  const distance = Math.hypot(hullX - x, hullZ - z);
  if (distance > WADE_FAR) return false;
  const [stepX, stepZ] = distance === 0 ? [0, 0] : [(hullX - x) / distance, (hullZ - z) / distance];
  for (let along = WADE_STEP; along < distance - TUNING.canoe.accessRange; along += WADE_STEP) {
    if (terrainHeight(x + stepX * along, z + stepZ * along) < -TUNING.foot.wadeDepth) return false;
  }
  return true;
}

/** True when `player` may board the canoe from where they stand in the water. `hullDistance`: how far the hull is from them. */
export function canSwimOut(state: GameState, player: PlayerState, hullDistance: number): boolean {
  if (player.mode !== 'foot' || !player.connected) return false;
  if (connectedPlayers(state).length < 2) return false;
  if (hullDistance <= TUNING.canoe.swimOutRange) return false;
  const { x, z } = player.position;
  if (groundHeight(x, z) > -TUNING.foot.swimOutDepth) return false;
  const canoe = state.canoe;
  return !canoe.beached || !canWadeTo(x, z, canoe.position.x, canoe.position.z);
}
