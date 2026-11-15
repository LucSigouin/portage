/**
 * The crew votes on canoe builds (Luc, round 7: "when in co-op anything involving upgrading the canoe has to have
 * majority vote to actually build it").
 *
 * Alone, a build runs at once, as it always did: the bot and every solo game see no change. With two or more
 * players here, a build that would succeed right now does not build. It opens a vote (`GameState.vote`): the piece,
 * who asked, the step it opened on, who said yes, who said no. The asker counts as a yes. The others answer with
 * `vote_build`, and may change their answer while the vote is open.
 *
 * - More than half of the players here say yes: the build runs as the asker's, its costs checked again then.
 *   If it fails then (the materials went), everyone is told why.
 * - A yes majority can no longer be reached, or `VOTE.seconds` are over: it is not built, and everyone is told.
 * - A player who goes away no longer counts. If that leaves the asker alone, the build runs. If the asker goes,
 *   the vote is off.
 *
 * One vote at a time. The vote is the crew's: the host keeps it on the state, so every guest sees it. The field is
 * optional and a save never keeps it (`src/save/index.ts`), so every save from before loads unchanged.
 */
import { TUNING } from '../data/tuning.ts';
import { buildAttachment, failure, success, upgradeHull } from './crafting.ts';
import { connectedPlayers, emit } from './inventory.ts';
import type { Command, CommandResult, FailureReason, GameState, Missing, PlayerId, PlayerState } from './types.ts';

/** `seconds`: how long the crew has to answer. Counted in simulation steps, so every run agrees. */
export const VOTE = {
  seconds: 20,
} as const;

/** The steps a vote stays open. */
export const voteSteps = (): number => Math.round(VOTE.seconds / TUNING.fixedStep);

/** The two commands that build on the canoe. */
export type BuildCommand = Extract<Command, { type: 'upgrade_hull' | 'build_attachment' }>;

export interface BuildVote {
  /** What is asked for: the build command itself, run as the asker's when the vote passes. */
  build: BuildCommand;
  /** Who asked. They count as a yes and cannot change it. */
  asker: PlayerId;
  /** The step it opened on (`GameState.tick`). It ends `voteSteps()` later at the latest. */
  tick: number;
  /** Who said yes, the asker first. */
  yes: PlayerId[];
  /** Who said no. */
  no: PlayerId[];
}

/**
 * How a vote ended without the piece: the crew said no, nobody answered in time, the asker went away, or the
 * crew said yes and the build then failed (`reason`, `missing`: what the build itself said).
 */
export type VoteOutcome = 'refused' | 'unanswered' | 'asker_left' | 'failed';

/** The event that tells the whole crew a vote ended without the piece. Crew-wide: it carries no `playerId`. */
export interface VoteEnded {
  type: 'vote_ended';
  outcome: VoteOutcome;
  build: BuildCommand;
  who: PlayerId;
  reason?: FailureReason;
  missing?: Missing | null;
}

const isId = (value: unknown): value is PlayerId => typeof value === 'number' && Number.isInteger(value) && value >= 0;

function isVote(value: unknown): value is BuildVote {
  if (typeof value !== 'object' || value === null) return false;
  const vote = value as Record<string, unknown>;
  const build = vote.build as Record<string, unknown> | null | undefined;
  return typeof build === 'object' && build !== null && (build.type === 'upgrade_hull' || build.type === 'build_attachment')
    && isId(vote.asker) && typeof vote.tick === 'number' && Number.isFinite(vote.tick)
    && Array.isArray(vote.yes) && vote.yes.every(isId) && Array.isArray(vote.no) && vote.no.every(isId);
}

/** The vote open right now, or null. Whatever a hand-edited state holds, only a well-formed one comes back. */
export function openVote(state: GameState): BuildVote | null {
  return state.vote !== undefined && isVote(state.vote) ? state.vote : null;
}

/** Where an open vote stands: who is here, the answers that still count, and how many yeses build it. */
export interface VoteCount {
  /** Players here: the ones who count. */
  voters: number;
  yes: number;
  no: number;
  /** Yeses that build it: more than half of the players here. */
  needed: number;
  /** Whole seconds left, counted up: 20 on the step it opens, 1 through its last second. */
  secondsLeft: number;
}

export function countVote(state: GameState, vote: BuildVote): VoteCount {
  const here = connectedPlayers(state).map((player) => player.id);
  const stepsLeft = Math.max(0, voteSteps() - (state.tick - vote.tick));
  return {
    voters: here.length,
    yes: vote.yes.filter((id) => here.includes(id)).length,
    no: vote.no.filter((id) => here.includes(id)).length,
    needed: Math.floor(here.length / 2) + 1,
    secondsLeft: Math.ceil(stepsLeft * TUNING.fixedStep - 1e-9),
  };
}

const runBuild = (state: GameState, player: PlayerState, build: BuildCommand): CommandResult =>
  (build.type === 'upgrade_hull' ? upgradeHull(state, player) : buildAttachment(state, player, build.attachmentId));

function endVote(state: GameState, vote: BuildVote, outcome: VoteOutcome, result?: CommandResult): void {
  delete state.vote;
  const told: VoteEnded = { type: 'vote_ended', outcome, build: vote.build, who: vote.asker };
  if (result && !result.ok) Object.assign(told, { reason: result.reason, missing: result.missing });
  emit(state, told);
}

/**
 * A build command from `player`. Alone it builds at once. In a crew, a build that would succeed right now opens
 * a vote instead and answers ok with nothing spent; one that would not is refused as it always was.
 */
export function askToBuild(state: GameState, player: PlayerState, build: BuildCommand): CommandResult {
  if (connectedPlayers(state).length < 2) return runBuild(state, player, build);
  if (openVote(state)) return failure('vote_open');
  // Would it build right now? The build's own rules say, on a copy that is thrown away.
  const trial = structuredClone(state);
  const asker = trial.players.find((candidate) => candidate.id === player.id);
  const dry = asker ? runBuild(trial, asker, build) : failure('unknown_id');
  if (!dry.ok) return dry;
  const kept: BuildCommand = build.type === 'upgrade_hull' ? { type: 'upgrade_hull' } : { type: 'build_attachment', attachmentId: build.attachmentId };
  state.vote = { build: kept, asker: player.id, tick: state.tick, yes: [player.id], no: [] };
  return success();
}

/** A crewmate's answer to the open vote. The last answer counts. The asker's yes stands: they cannot answer. */
export function castVote(state: GameState, player: PlayerState, yes: boolean): CommandResult {
  const vote = openVote(state);
  if (!vote) return failure('no_vote_open');
  if (vote.asker === player.id) return failure('own_vote');
  const others = (ids: PlayerId[]): PlayerId[] => ids.filter((id) => id !== player.id);
  // Replaced, never changed in place: while it is the same object, whoever draws the card can keep theirs.
  state.vote = { ...vote, yes: yes ? [...others(vote.yes), player.id] : others(vote.yes), no: yes ? others(vote.no) : [...others(vote.no), player.id] };
  settleVote(state);
  return success();
}

/**
 * End the open vote if it is decided. Run after every answer and once a step, so a player who went away, and the
 * clock, are both seen within a step.
 */
export function settleVote(state: GameState): void {
  if (state.vote === undefined) return;
  const vote = openVote(state);
  if (!vote) {
    delete state.vote;
    return;
  }
  const asker = connectedPlayers(state).find((player) => player.id === vote.asker);
  if (!asker) {
    endVote(state, vote, 'asker_left');
    return;
  }
  const count = countVote(state, vote);
  if (count.yes >= count.needed) {
    const result = runBuild(state, asker, vote.build);
    // Built: the build's own event tells the crew. Not built after all: this one does, with the build's reason.
    if (result.ok) delete state.vote;
    else endVote(state, vote, 'failed', result);
    return;
  }
  // Even if everyone still to answer said yes, it would not be more than half.
  if (count.voters - count.no < count.needed) {
    endVote(state, vote, 'refused');
    return;
  }
  if (state.tick - vote.tick >= voteSteps()) endVote(state, vote, count.no > 0 || count.yes > 1 ? 'refused' : 'unanswered');
}
