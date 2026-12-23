import { dispatch, NEUTRAL_INPUT, step } from '../src/sim/index.ts';
import type { GameState } from '../src/sim/index.ts';
import { pulling } from '../src/sim/fishing.ts';

export function castToBite(state: GameState) {
  dispatch(state, {type:'fish', action:'press'});
  for (let i=0;i<50;i++) step(state, NEUTRAL_INPUT, 1/60);
  dispatch(state, {type:'fish', action:'release'});
  for (let i=0;i<480 && state.players[0].fishing?.phase !== 'bite';i++) step(state, NEUTRAL_INPUT, 1/60);
}

export function reelCatch(state: GameState) {
  castToBite(state);
  dispatch(state, {type:'fish', action:'press'});
  const rod = state.players[0].fishing!;
  for (let i=0;i<1800 && rod.phase === 'fight';i++) {
    if (rod.held === pulling(rod)) dispatch(state, {type:'fish', action:rod.held ? 'release' : 'press'});
    step(state, NEUTRAL_INPUT, 1/60);
  }
}
