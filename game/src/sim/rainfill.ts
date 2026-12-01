/**
 * Spots that fill with rain, not by the clock (round 7, a friend: "rain barrels don't make sense right now").
 *
 * The marker is one word on the action in `data/nodes.ts`: `fillsWithRain`. Take it off and the spot is back on
 * the ten-minute refill like every other, and nothing here does anything.
 *
 * No new saved field. `NodeState.readyAt` still means "the world time this is ready again": an emptied barrel is
 * set `rainFillSeconds` ahead (`completeHarvest`), and for every dry second that passes it is pushed one second
 * further on. So the wait only runs down while it rains, and every reader of `readyAt` (the prompt, the look of an
 * emptied spot, the bot) is right without knowing about rain. A barrel emptied in an older save had ten minutes
 * on its clock: here it is brought down to `rainFillSeconds` of rain, the same as any other.
 */
import type { NodeDefinition } from '../data/types.ts';
import { NODES } from '../data/nodes.ts';
import { TUNING } from '../data/tuning.ts';
import { WEATHER } from '../data/weather.ts';
import { approachTo } from './solids.ts';
import type { Interactable } from './interact.ts';
import type { GameState, PlayerState } from './types.ts';

/** Every placed spot with an action that fills with rain, and which action it is. */
export const RAIN_FILLED: readonly { definition: NodeDefinition; actionIndex: number }[] = NODES.flatMap((definition) =>
  definition.actions.flatMap((action, actionIndex) => (action.fillsWithRain ? [{ definition, actionIndex }] : [])));

/** True while the sky is filling barrels: the same rain the canoe's rain catcher takes. */
function raining(state: GameState): boolean {
  return WEATHER[state.weather.kind].rain;
}

/**
 * Keep the emptied ones waiting for rain. Runs wherever the clock moves, every step and through sleep, after it has
 * moved: `deltaSeconds` is how far.
 */
export function updateRainFilled(state: GameState, deltaSeconds: number): void {
  const wet = raining(state);
  const timeBefore = state.time - deltaSeconds;
  for (const { definition, actionIndex } of RAIN_FILLED) {
    const nodeState = state.nodes[definition.id];
    if (!nodeState) continue;
    const readyAt = nodeState.readyAt[actionIndex];
    // Full already (or never emptied): nothing to keep.
    if (readyAt === null || readyAt === undefined || readyAt <= timeBefore) continue;
    // A dry stretch does not count: the wait is as long after it as before. Rain lets the clock run it down.
    const waited = wet ? readyAt : readyAt + deltaSeconds;
    // Never more than a full wait ahead: an older save's ten minutes come down to the same rain as any other.
    nodeState.readyAt[actionIndex] = Math.min(waited, state.time + TUNING.nodes.rainFillSeconds);
  }
}

/** Seconds of rain an emptied spot still needs, 0 when it is full. For tests and for anyone who wants to show it. */
export function rainStillNeeded(state: GameState, nodeId: string, actionIndex: number): number {
  const readyAt = state.nodes[nodeId]?.readyAt[actionIndex];
  if (readyAt === null || readyAt === undefined) return 0;
  return Math.max(0, readyAt - state.time);
}

/**
 * The emptied barrel this player stands at, as a prompt that cannot be pressed: "Rain barrel: empty until it rains".
 * Asked only when nothing else is in reach (`selectInteractable`), so it never takes the key from a thing that works.
 */
export function waitingForRain(state: GameState, player: PlayerState): Interactable | null {
  if (player.mode !== 'foot' || !player.islandId || player.asleep || player.dialogue) return null;
  let best: Interactable | null = null;
  for (const { definition, actionIndex } of RAIN_FILLED) {
    if (definition.islandId !== player.islandId || rainStillNeeded(state, definition.id, actionIndex) <= 0) continue;
    const depth = approachTo(definition.position.x, definition.position.z).depth;
    const distance = Math.hypot(definition.position.x - player.position.x, definition.position.z - player.position.z) - depth;
    if (distance > TUNING.foot.nodeRange || (best && best.distance <= distance)) continue;
    best = {
      kind: 'node', nodeId: definition.id, name: definition.name, prompt: `${definition.name}: empty until it rains`,
      actionIndex, available: false, missing: null, command: { type: 'scavenge' }, distance,
    };
  }
  return best;
}
