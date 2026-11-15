/**
 * `&vote=ask` and `&vote=asked`: stage the crew's vote on a canoe build for a picture (`sim/vote.ts`).
 *
 * A staged crew is made of away stand-ins, and a vote needs players who are here: this brings the stand-ins back
 * (adding one if the game has a single player) and opens a vote on the port outrigger. `ask`: a crewmate asks and
 * the screen's own player has Yes and No. `asked`: the screen's own player asked and waits.
 */
import { addPlayer, setConnected, setPlayerName } from '../../sim/index.ts';
import type { GameState } from '../../sim/index.ts';

export type StagedVote = 'ask' | 'asked';

export const stagedVoteFrom = (text: string | null): StagedVote | null => (text === 'ask' || text === 'asked' ? text : null);

export function stageVote(state: GameState, vote: StagedVote | null): GameState {
  if (vote === null) return state;
  if (state.players.length < 2) addPlayer(state);
  for (const player of state.players) setConnected(state, player.id, true, true);
  const mate = state.players[1];
  if (!mate) return state;
  if (mate.name === '') setPlayerName(state, mate.id, 'Sam');
  const asker = vote === 'ask' ? mate.id : state.players[0]!.id;
  state.vote = { build: { type: 'build_attachment', attachmentId: 'outrigger_port' }, asker, tick: state.tick, yes: [asker], no: [] };
  return state;
}
