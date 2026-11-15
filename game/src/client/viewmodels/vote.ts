/**
 * The crew's vote on a canoe build, as one card and one line of words (`sim/vote.ts` holds the rules).
 *
 * While a vote is open every player here sees the card: who asks, the piece, its cost, the yes and no counts,
 * and the whole seconds left. The asker's card says they are waiting. Everyone else gets two buttons, Yes and No,
 * each with its key. The keys are fixed, like the drop key and the take-back key: Y and N, letters no action of
 * the game is on by default (`settings/index.ts`). If a player has put one of their own keys on Y or N, the card
 * leaves that key alone and shows the button without it.
 */
import { ATTACHMENTS, HULL_TIERS } from '../../data/index.ts';
import type { ItemAmount } from '../../data/index.ts';
import { countVote, openVote } from '../../sim/index.ts';
import type { BuildCommand, Command, GameState, PlayerId, VoteEnded } from '../../sim/index.ts';
import { countedName, failureText } from './format.ts';
import { crewName } from './hud.ts';

export const VOTE_YES_KEY_CODE = 'KeyY';
export const VOTE_NO_KEY_CODE = 'KeyN';

/** One of the card's two buttons. `keyCode` null: the button only (the player uses that key for something else). */
export interface VoteButtonModel {
  label: string;
  keyCode: string | null;
  keyLabel: string;
  /** This is the answer the player has given so far. */
  chosen: boolean;
  command: Extract<Command, { type: 'vote_build' }>;
}

export interface VoteCardModel {
  /** "Sam asks to build" or, on the asker's own card, "You asked to build". */
  title: string;
  /** The piece's name. */
  piece: string;
  /** Its cost, one entry an item: "8 Plank". */
  cost: string[];
  /** "Yes 1 of 3. No 0. Needs 2." */
  tally: string;
  /** Whole seconds left. */
  secondsLeft: number;
  /** The asker's card: "Waiting for the crew." Empty on everyone else's. */
  waiting: string;
  /** Yes and No, on every card but the asker's. */
  buttons: VoteButtonModel[];
  /** Words in it a player typed (the asker's name): never drawn as a key. */
  said: string[];
}

/** The name and the cost of what a build command builds, read on the state as it is now. */
export function buildPiece(state: GameState, build: BuildCommand): { name: string; cost: ItemAmount[] } {
  if (build.type === 'build_attachment') {
    const definition = ATTACHMENTS[build.attachmentId];
    return { name: definition.name, cost: definition.cost };
  }
  const tier = HULL_TIERS[state.canoe.hullTier + 1] ?? HULL_TIERS[state.canoe.hullTier]!;
  return { name: tier.name, cost: tier.cost };
}

/**
 * The card for `readerId`, or null when no vote is open or the reader is away.
 * `taken`: the key codes the player's own settings use, so the card never takes one of them.
 */
export function voteCard(state: GameState, readerId: PlayerId, taken: readonly string[] = []): VoteCardModel | null {
  const vote = openVote(state);
  const reader = state.players.find((player) => player.id === readerId);
  if (!vote || !reader || !reader.connected) return null;
  const piece = buildPiece(state, vote.build);
  const count = countVote(state, vote);
  const mine = vote.asker === readerId;
  const asker = crewName(state, vote.asker);
  const button = (label: string, keyCode: string, yes: boolean): VoteButtonModel => {
    const free = !taken.includes(keyCode);
    return {
      label, keyCode: free ? keyCode : null, keyLabel: free ? keyCode.slice(3) : '',
      chosen: (yes ? vote.yes : vote.no).includes(readerId), command: { type: 'vote_build', yes },
    };
  };
  return {
    title: mine ? 'You asked to build' : `${asker} asks to build`,
    piece: piece.name,
    cost: piece.cost.map((entry) => countedName(entry.itemId, entry.count)),
    tally: `Yes ${count.yes} of ${count.voters}. No ${count.no}. Needs ${count.needed}.`,
    secondsLeft: count.secondsLeft,
    waiting: mine ? 'Waiting for the crew.' : '',
    buttons: mine ? [] : [button('Yes', VOTE_YES_KEY_CODE, true), button('No', VOTE_NO_KEY_CODE, false)],
    said: mine ? [] : [asker],
  };
}

/** The command a key press sends while the card is up, or null: the key is somebody else's. */
export function voteKeyCommand(card: VoteCardModel | null, keyCode: string): Command | null {
  return card?.buttons.find((button) => button.keyCode === keyCode)?.command ?? null;
}

/** A vote ended without the piece: the line everyone reads, and the name in it a player typed (or null). */
export function voteEndedText(event: VoteEnded, state: GameState, readerId: PlayerId): { text: string; name: string | null } {
  const piece = buildPiece(state, event.build).name;
  const mine = event.who === readerId;
  const asker = crewName(state, event.who);
  switch (event.outcome) {
    case 'refused':
      return { text: `The crew said no: ${piece}`, name: null };
    case 'unanswered':
      return { text: `Nobody answered. Not built: ${piece}`, name: null };
    case 'asker_left':
      return { text: `${asker} left. Not built: ${piece}`, name: asker };
    case 'failed': {
      const why = event.reason ? failureText(event.reason, event.missing ?? null) : 'Something is missing.';
      return { text: `The crew said yes, but ${mine ? 'you' : asker} could not build the ${piece}. ${why}`, name: mine ? null : asker };
    }
  }
}
