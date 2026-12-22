/** The stump and portable bench offer crafting ashore. The canoe offers boarding. */
import { describe, expect, it } from 'vitest';
import { CAMP_LAYOUTS, TUNING } from '../src/data/index.ts';
import { selectInteractable, selectInventory } from '../src/sim/index.ts';
import type { GameState } from '../src/sim/index.ts';
import { build, newGame, standOn, teleport } from './support.ts';

const stump = (): { x: number; z: number } => CAMP_LAYOUTS.home_knoll!.landmarks.find((landmark) => landmark.kind === 'stump_bench')!;

/** The canoe on the Home Knoll beach, hull tier 2, with the port outrigger, and the player on foot beside it. */
function withOutrigger(): GameState {
  const state = newGame(7);
  state.canoe.hullTier = 2;
  build(state, 'outrigger_port');
  standOn(state, 'home_knoll');
  return state;
}

describe('"F Use the bench"', () => {
  it('shows at the stump bench, from every side, and the bench is in reach there', () => {
    const bench = stump();
    for (const [x, z] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [1.2, 1.2]] as const) {
      const state = newGame(7);
      standOn(state, 'home_knoll');
      teleport(state, 'home_knoll', bench.x + x, bench.z + z);
      expect(selectInteractable(state), `${x}, ${z}`).toMatchObject({ kind: 'bench', prompt: 'Use the bench' });
      expect(selectInventory(state).stations).toContain('bench');
    }
  });

  it('does not show a step past its reach, nor at the fire or the lean-to', () => {
    const state = newGame(7);
    standOn(state, 'home_knoll');
    const bench = stump();
    teleport(state, 'home_knoll', bench.x + TUNING.foot.benchRange + 0.3, bench.z);
    expect(selectInteractable(state)?.kind ?? null).not.toBe('bench');
    for (const landmark of CAMP_LAYOUTS.home_knoll!.landmarks.filter((entry) => entry.kind !== 'stump_bench')) {
      teleport(state, 'home_knoll', landmark.x + 1, landmark.z);
      // The fire has a prompt of its own since Round 4 (tests/fire.test.ts): never the bench's words.
      expect(selectInteractable(state)?.prompt ?? null, landmark.kind).not.toBe('Use the bench');
    }
  });

  it('keeps the port deck free for boarding', () => {
    const state = withOutrigger();
    expect(selectInventory(state).stations).not.toContain('bench');
    expect(selectInteractable(state)).toMatchObject({ kind: 'board' });
  });
});
