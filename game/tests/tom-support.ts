/** Tom on Whistle Rock, for tests: where to stand to talk to him, and the talk itself (wave 7). */
import { ISLANDS_BY_ID, NPCS, TUNING, spotPosition } from '../src/data/index.ts';
import { bodyBlocked, dispatch, drainEvents, terrainHeight } from '../src/sim/index.ts';
import type { GameEvent, GameState } from '../src/sim/index.ts';
import { teleport } from './support.ts';

/** Where Tom sits, in world metres. */
export const tomSpot = (): { x: number; z: number } => spotPosition(ISLANDS_BY_ID.whistle_rock, NPCS.tom.spot);

/** A clear dry place to stand a step from Tom, within talking reach: the first of 16 ways round him that is open. */
export function besideTom(): { x: number; z: number } {
  const tom = tomSpot();
  for (let way = 0; way < 16; way += 1) {
    const angle = (way / 16) * Math.PI * 2;
    const x = tom.x + Math.cos(angle) * 1.1;
    const z = tom.z + Math.sin(angle) * 1.1;
    if (!bodyBlocked(x, z) && terrainHeight(x, z) > 0.3 && Math.hypot(x - tom.x, z - tom.z) < TUNING.foot.npcRange) return { x, z };
  }
  throw new Error('no clear ground beside Tom');
}

/** Stand by Tom, open the talk, and (unless told not to) hear him out to the end. Returns the events. */
export function talkToTom(state: GameState, hearHimOut = true, playerId = 0): GameEvent[] {
  const at = besideTom();
  teleport(state, 'whistle_rock', at.x, at.z);
  const opened = dispatch(state, { type: 'talk', npcId: 'tom' }, playerId);
  if (!opened.ok) throw new Error(`could not talk to Tom: ${JSON.stringify(opened)}`);
  if (hearHimOut) {
    for (let guard = 0; guard < 8 && state.players[playerId].dialogue; guard += 1) dispatch(state, { type: 'choose_dialogue_option', optionIndex: 0 }, playerId);
  }
  return drainEvents(state);
}
