/** Wading crewmates can join the boat anywhere. A solo save only offers
 * recovery to a stranded host with evidence that a guest took the boat. */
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

/**
 * On Continue the other seats of a shared trip are all marked away. A host left on the
 * original shore can still catch up to a guest who took the canoe. Keep the hull, its
 * passengers and both camps where they were. An old guest slot alone is not enough.
 */
export function crewCanoeAcrossWater(state: GameState, player: PlayerState): boolean {
  if (player.id !== 0 || !player.connected || player.mode !== 'foot' || state.players.length < 2) return false;
  if (state.players.some(other => other.id !== player.id && other.connected)) return false;
  const canoe = state.canoe;
  if (canoe.portagedBy.length) return false;
  const { x, z } = canoe.position;
  if (canWadeTo(player.position.x, player.position.z, x, z)) return false;
  return state.players.some(other => {
    if (other.id === player.id) return false;
    if (other.mode === 'canoe') return true;
    if (!canoe.beached) return false;
    if (other.islandId !== null && other.islandId === canoe.lastBeached.islandId) return true;
    return canWadeTo(other.position.x, other.position.z, x, z);
  });
}

/** True when `player` may board the canoe from where they stand in the water. `hullDistance`: how far the hull is from them. */
export function canSwimOut(state: GameState, player: PlayerState, hullDistance: number): boolean {
  if (player.mode !== 'foot' || !player.connected || !Number.isFinite(hullDistance)) return false;
  const { x, z } = player.position;
  if (groundHeight(x, z) > -TUNING.foot.swimOutDepth) return false;
  if (state.canoe.portagedBy.length || hullDistance <= TUNING.canoe.boardRange) return false;
  return connectedPlayers(state).length >= 2 || crewCanoeAcrossWater(state, player);
}
