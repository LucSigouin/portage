/**
 * The words of the crossing to Bell Dock (`data/crossing.ts`): three short lines, a minute or so apart, each up for a
 * few seconds and gone. They stand where every tip stands and go with the same switch (Settings, Hints).
 */
import { CROSSING } from '../../data/crossing.ts';
import { crossingSeconds, islandLanding, openness, playerOf } from '../../sim/index.ts';
import type { GameState, PlayerId } from '../../sim/index.ts';

/** How long a line stays up, seconds. */
const UP = 11;
/** The smoke is spoken of between these distances from Bell Dock's landing, metres. */
const SMOKE = { from: 210, to: 165 } as const;

export const CROSSING_WORDS = {
  // Tom's line is a stand-in until the lore has its own.
  quiet: 'The loons went quiet. Tom says: “If the loons go quiet, get off the middle.”',
  open: 'The wind is up. Open water is quick but wet. Close to shore is slow and dry.',
  lee: 'The wind is up, and you are out of it. Follow the shore, or take the open water: quick but wet.',
  smoke: 'Smoke ahead. Someone is home.',
} as const;

export function crossingWords(state: GameState, playerId: PlayerId): string | null {
  const player = playerOf(state, playerId);
  if (player.mode !== 'canoe' || state.canoe.beached) return null;
  const since = crossingSeconds(state);
  if (since === null) return null;
  const { x, z } = state.canoe.position;
  if (since >= 1 && since < 1 + UP) return CROSSING_WORDS.quiet;
  const windUp = CROSSING.quietSeconds + 5;
  if (since >= windUp && since < windUp + UP) return openness(x, z) > 0.4 ? CROSSING_WORDS.open : CROSSING_WORDS.lee;
  if (since > windUp + UP && !(state.reachedPlaces ?? []).includes('island:steeple_rock')) {
    const { shore } = islandLanding('steeple_rock');
    const away = Math.hypot(shore.x - x, shore.z - z);
    if (away < SMOKE.from && away > SMOKE.to) return CROSSING_WORDS.smoke;
  }
  return null;
}
