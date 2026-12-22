import { expect, it } from 'vitest';
import { buildMapPanel } from '../../src/client/viewmodels/gamepanels.ts';
import { MAIN_QUESTS } from '../../src/data/index.ts';
import { newGame } from '../support.ts';

it('keeps the main area across all chapters even with tracking off, then clears it', () => {
  const state = newGame(7);
  state.players[0].trackedQuestIds = [];
  for (const quest of MAIN_QUESTS) {
    state.quests[quest.id].status = 'active';
    expect(buildMapPanel(state).areas).toMatchObject([{ id: quest.id, main: true }]);
    state.quests[quest.id].status = 'completed';
  }
  expect(buildMapPanel(state).areas).toEqual([]);
});

it('only adds red for a personal destination and removes it on completion', () => {
  const state = newGame(7, { crew: 2 });
  state.quests.dads_spot_1.status = 'active';
  state.quests.dads_spot_1.progress[0] = 1;
  state.quests.full_rack.status = 'active';
  state.quests.full_rack.progress[0] = 1;
  state.players[0].trackedQuestIds = ['dads_spot_1', 'full_rack'];
  const map = buildMapPanel(state);
  expect(map.areas).toMatchObject([{ main: true }, { main: false, id: 'dads_spot_1' }]);
  expect(map.markers.some(m => m.kind === 'quest')).toBe(false);
  expect(buildMapPanel(state, 1).areas).toEqual([map.areas[0]]);
  state.quests.dads_spot_1.status = 'completed';
  expect(buildMapPanel(state).areas).toEqual([map.areas[0]]);
});
