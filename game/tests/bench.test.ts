/**
 * Luc's list, line 21: an "F Use the bench" prompt at the stump that opens crafting. The same at a workbench set down
 * on the ground (wave B; on the canoe before). The rules say where the prompt shows; the screen opens the panel
 * (tests/client).
 */
import { describe, expect, it } from 'vitest';
import { CAMP_LAYOUTS, PLACEABLES, TUNING } from '../src/data/index.ts';
import { dispatch, selectInteractable, selectInventory } from '../src/sim/index.ts';
import type { GameState } from '../src/sim/index.ts';
import { newGame, standOn, teleport } from './support.ts';
import { HOME, openGround } from './ashore-support.ts';

const stump = (): { x: number; z: number } => CAMP_LAYOUTS.home_knoll!.landmarks.find((landmark) => landmark.kind === 'stump_bench')!;

/** On Home Knoll on foot, a workbench set down on open ground, the player 2 m south of it. */
function withWorkbench(): { state: GameState; at: { x: number; z: number } } {
  const state = newGame(7);
  standOn(state, HOME);
  state.keyItems.workbench = 1;
  const at = openGround(state, 'workbench');
  expect(dispatch(state, { type: 'place_thing', itemId: 'workbench', x: at.x, z: at.z, turn: 0 }).ok).toBe(true);
  return { state, at };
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

  it('shows at a workbench set down, from its side, and the bench is in reach there', () => {
    const { state, at } = withWorkbench();
    teleport(state, HOME, at.x + PLACEABLES.workbench.size.width / 2 + 0.6, at.z);
    expect(selectInteractable(state)).toMatchObject({ kind: 'bench', name: 'Workbench', prompt: 'Use the bench' });
    expect(selectInventory(state).stations).toContain('bench');
  });

  it('does not show where a workbench was once it is taken up', () => {
    const { state, at } = withWorkbench();
    expect(dispatch(state, { type: 'pick_up_thing', placedId: state.placed![0].id }).ok).toBe(true);
    teleport(state, HOME, at.x + PLACEABLES.workbench.size.width / 2 + 0.6, at.z);
    expect(selectInteractable(state)?.kind ?? null).not.toBe('bench');
    expect(selectInventory(state).stations).not.toContain('bench');
  });
});
