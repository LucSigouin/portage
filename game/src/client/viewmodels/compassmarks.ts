/**
 * What the compass points at beside the canoe, the camp and the crew (feedback 61): a yellow ! for the main quest,
 * one red ? for a side quest, and the spots the crew has pinged.
 *
 * - The ! is always the main line, whatever the player's card follows. It stands on the exact spot under the same rule
 *   as the map's quest marks (named, in sight, or marked by the radio). Before that it points at the middle of the
 *   ring the paper map already draws, says "about", and goes out inside the ring: from there it is a search.
 * - The ? is one mark at most: the first side quest on the player's card that has a place, else the nearest one
 *   within `SIDE_QUEST_NEAR_METRES`, a survivor with something to ask included.
 */
import { NPCS, QUEST_LIST } from '../../data/index.ts';
import { gateTrailDistance } from '../../sim/lakes.ts';
import { GATE_START, GATE_END, beforeGate, gateCoordinates } from '../../data/gate.ts';
import { TOMS_PADDLE } from '../../data/crossing.ts';
import { isCarried, islandCharted, pingColour, playerOf, selectActiveQuests, selectQuestTarget, selectSurvivorTarget, standingPings } from '../../sim/index.ts';
import type { GameState, PlayerId, QuestView } from '../../sim/index.ts';
import { searchAreas } from './searchareas.ts';

/** How near a side quest nobody follows has to be before the compass speaks of it. */
export const SIDE_QUEST_NEAR_METRES = 300;
/** Half the ring the map draws round a search (280 m across, `gamepanels.ts`). */
export const SEARCH_RING_METRES = 140;

/** Nearer than this the place is in front of you: no mark. */
export const SIDE_QUEST_HERE_METRES = 8;

export interface CompassGoal {
  questId: string;
  label: string;
  x: number;
  z: number;
  /** True when the spot is only the middle of the map's search ring. */
  about: boolean;
}

function goalOf(state: GameState, quest: QuestView, playerId: PlayerId): CompassGoal | null {
  const exact = selectQuestTarget(state, quest.questId, playerId);
  if (exact) return { questId: quest.questId, label: quest.questId === 'bail_out' ? 'Landing' : quest.name, x: exact.position.x, z: exact.position.z, about: false };
  const area = searchAreas([quest])[0];
  if (!area) return null;
  const { x, z } = playerOf(state, playerId).position;
  if (Math.hypot(area.x - x, area.z - z) <= SEARCH_RING_METRES) return null;
  return { questId: quest.questId, label: quest.name, x: area.x, z: area.z, about: true };
}

/** Where the main line goes next, or null when its step is done where the player stands, or anywhere. */
export function mainGoal(state: GameState, playerId: PlayerId): CompassGoal | null {
  const main = selectActiveQuests(state, playerId).find((quest) => quest.kind === 'main');
  if (!main) return null;
  if (main.questId === 'a_proper_edge' && !main.objectives[0].done) {
    const carrying = isCarried(state);
    const launch = carrying || !beforeGate(state.canoe.position);
    return { questId: main.questId, label: launch ? 'The Gate · Launch' : 'The Gate · Portage',
      ...(launch ? GATE_END : GATE_START), about: false };
  }
  const goal = goalOf(state, main, playerId);
  const player = playerOf(state, playerId);
  // Steer through the narrows before pointing across land at the next landing.
  if (goal && ['stop_the_leak', 'something_to_eat', 'a_proper_edge'].includes(main.questId)) {
    if (gateCoordinates(goal).along > 0) {
      if (player.mode === 'portage' && gateTrailDistance(player.position.x, player.position.z) < 12) {
        return { questId: main.questId, label: 'The Gate · Launch', ...(Math.sin(state.canoe.heading) >= 0 ? GATE_END : GATE_START), about: false };
      }
      if (player.mode === 'canoe' && beforeGate(state.canoe.position)) {
        return { questId: main.questId, label: 'The Gate · Portage', ...GATE_START, about: false };
      }
    }
  }
  return goal;
}

export function sideGoal(state: GameState, playerId: PlayerId): CompassGoal | null {
  const { x, z } = playerOf(state, playerId).position;
  const goal = chooseSideGoal(state, playerId, x, z);
  return goal && Math.hypot(goal.x - x, goal.z - z) < SIDE_QUEST_HERE_METRES ? null : goal;
}

function chooseSideGoal(state: GameState, playerId: PlayerId, x: number, z: number): CompassGoal | null {
  const sides = selectActiveQuests(state, playerId).filter((quest) => quest.kind === 'side');
  for (const quest of sides) {
    if (!quest.tracked) continue;
    const goal = goalOf(state, quest, playerId);
    if (goal) return goal;
  }
  let nearest: CompassGoal | null = null;
  let best = SIDE_QUEST_NEAR_METRES;
  const offer = (goal: CompassGoal | null): void => {
    if (!goal || goal.about) return;
    const distance = Math.hypot(goal.x - x, goal.z - z);
    if (distance >= best) return;
    best = distance;
    nearest = goal;
  };
  for (const quest of sides) if (!quest.tracked) offer(goalOf(state, quest, playerId));
  // A survivor with something to ask. Until the crew has been ashore there, the mark names nobody.
  for (const quest of QUEST_LIST) {
    if (quest.kind !== 'side' || !quest.giver || state.quests[quest.id].status !== 'available') continue;
    const at = selectSurvivorTarget(state, quest.giver, playerId);
    if (at) offer({ questId: quest.id, label: islandCharted(state, NPCS[quest.giver].islandId) ? NPCS[quest.giver].name : 'Look ashore', x: at.x, z: at.z, about: false });
  }
  // Tom's old paddle, to a crew coming by in the canoe: what it is they see for themselves (`sim/crossing.ts`).
  if (!state.flags.toms_paddle && playerOf(state, playerId).mode === 'canoe'
    && Math.hypot(TOMS_PADDLE.x - x, TOMS_PADDLE.z - z) < TOMS_PADDLE.seenMetres) {
    offer({ questId: 'toms_paddle', label: 'Something in a pine', x: TOMS_PADDLE.x, z: TOMS_PADDLE.z, about: false });
  }
  return nearest;
}

export interface CompassPing { playerId: PlayerId; label: string; color: string; x: number; z: number }

/** The spots standing, the player's own among them, each in its player's colour. `nameOf`: as the crew reads them. */
export function compassPings(state: GameState, playerId: PlayerId, nameOf: (id: PlayerId) => string): CompassPing[] {
  return standingPings(state).map((ping) => {
    const name = nameOf(ping.playerId);
    return {
      playerId: ping.playerId, x: ping.x, z: ping.z, color: pingColour(ping.playerId),
      label: ping.playerId === playerId ? 'Your ping' : `${name}${/s$/i.test(name) ? '’' : '’s'} ping`,
    };
  });
}
