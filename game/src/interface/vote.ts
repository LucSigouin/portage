/**
 * The crew's vote on a canoe build, drawn: one slip of the notebook's paper on the right edge, under the minimap
 * and over the notes, where a note's own button already stands clear of an open panel (`takeback.ts`).
 *
 * Pure, like `views.ts`: the words, the keys and the commands all come from the model (`client/viewmodels/vote.ts`).
 * The only thing that changes while it stands is its numbers: the counts and the whole seconds left.
 * `vote.css` has no transition and no animation in it.
 */
import './vote.css';
import type { InterfaceIntent } from '../client/contracts.ts';
import type { VoteCardModel } from '../client/viewmodels/vote.ts';
import { voteKeyCommand } from '../client/viewmodels/vote.ts';
import { control, h } from './dom.ts';
import type { ViewNode } from './dom.ts';
import { keyFace } from './keycaps.ts';

export function voteView(card: VoteCardModel): ViewNode[] {
  return [h('div.iw-vote-card.iw-paper', { key: 'vote', role: 'status' },
    h('div.iw-vote-top', null,
      h('small.iw-vote-title', null, card.title),
      h('span.iw-vote-time', { 'aria-label': `${card.secondsLeft} seconds left` }, `${card.secondsLeft} s`)),
    h('b.iw-vote-piece', null, card.piece),
    h('span.iw-vote-cost', null, card.cost.join(', ')),
    h('span.iw-vote-count', null, card.tally),
    card.buttons.length > 0
      ? h('div.iw-vote-buttons', null, card.buttons.map((button) => control(h('button.iw-vote-act', {
        key: button.label, type: 'button', tabindex: -1, class: button.chosen ? 'iw-vote-chosen' : '',
        'aria-pressed': button.chosen ? 'true' : 'false', 'aria-label': button.keyLabel ? `${button.label} (${button.keyLabel})` : button.label,
      },
      button.keyLabel ? h('kbd.iw-vote-key', null, keyFace(button.keyLabel)) : null,
      h('span', null, button.label)), { type: 'command', command: button.command })))
      : h('span.iw-vote-waiting', null, card.waiting))];
}

/** What a key press sends while the card is up, or null: the key is somebody else's. */
export function voteKeyIntent(card: VoteCardModel | null, keyCode: string): InterfaceIntent | null {
  const command = voteKeyCommand(card, keyCode);
  return command ? { type: 'command', command } : null;
}
