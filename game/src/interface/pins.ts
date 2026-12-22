/**
 * Pins on the screen (Round 7): the pin cards under the quests on the field notes, and the small pin on a recipe's
 * or a canoe piece's row. Pure, like `views.ts`: the words and the intent come from the model.
 *
 * The cards are written in the quest card's own hand, a size down, like the second and third quest. Each has the
 * name, one line an ingredient with have and need, a line for a missing tool or station, and a tick when everything
 * is there. When the notes are full (quests and pins together more than `PIN_FOLD_OVER`), each pin folds to one
 * line: its name, and "Ready" or what is short. A card is written and taken away whole: nothing fades or slides.
 */
import './pins.css';
import type { ButtonModel } from '../client/contracts.ts';
import { PIN_FOLD_OVER } from '../client/viewmodels/pins.ts';
import type { PinCardModel } from '../client/viewmodels/pins.ts';
import { control, h } from './dom.ts';
import type { ViewNode } from './dom.ts';
import { ICON } from './icons.ts';

/** A push pin, drawn in the game's line. `iw-pin-on` fills its head. */
const PIN_DRAWING = '<svg class="iw-pin-svg" viewBox="0 0 24 24" aria-hidden="true">'
  + '<path class="iw-pin-head" d="M8.2 3.6h7.6l-1.1 2.3v4.3c1.9 1 3.1 2.5 3.3 4.5H6c.2-2 1.4-3.5 3.3-4.5V5.9z"/>'
  + '<path d="M12 14.7v6.1"/></svg>';

const drawing = (markup: string, className = ''): ViewNode => h('i.iw-i', { class: className, html: markup, 'aria-hidden': 'true' });

/** True when the pins fold to one line each: the notes hold more than `PIN_FOLD_OVER` quests and pins together. */
export const pinsFolded = (questCount: number, pinCount: number): boolean => questCount + pinCount > PIN_FOLD_OVER;

function foldedView(pin: PinCardModel): ViewNode {
  return h('div.iw-pin.iw-pin-folded', { key: pin.key, class: pin.ready ? 'iw-pin-ready' : '', 'data-pin': pin.key },
    drawing(PIN_DRAWING, 'iw-pin-mark iw-pin-on'),
    h('b.iw-pin-name', null, pin.name),
    h('span.iw-pin-short', null, pin.short),
    pin.ready ? drawing(ICON.check, 'iw-ready') : null);
}

function cardView(pin: PinCardModel): ViewNode {
  return h('div.iw-tracker.iw-tracker-more.iw-pin', { key: pin.key, class: pin.ready ? 'iw-pin-ready' : '', 'data-pin': pin.key },
    h('h3', null, drawing(PIN_DRAWING, 'iw-pin-mark iw-pin-on'), pin.name,
      pin.ready ? h('small.iw-kind', null, 'ready') : null,
      pin.ready ? drawing(ICON.check, 'iw-ready') : null),
    pin.by ? h('small.iw-pin-by', null, pin.by) : null,
    h('ul.iw-objectives', null,
      pin.lines.map((line, index) => {
        const hint = line.source?.bearing ?? line.clue;
        return h('li', { key: index, class: line.done ? 'iw-done' : '' },
          h('span.iw-objective-text', null, line.name, hint ? h('span.iw-pin-source', null, ' ' + hint) : null),
          h('span.iw-pin-count', null, line.progressText));
      }),
      pin.notes.map((note, index) => h('li.iw-pin-need', { key: `need-${index}` }, h('span', null, note)))));
}

/** The pin cards, for the foot of the field notes. `questCount`: the quests written above them. */
export function pinCardsView(pins: readonly PinCardModel[], questCount: number, compact = false): ViewNode[] {
  if (pins.length === 0) return [];
  const folded = compact || pinsFolded(questCount, pins.length);
  return [h('div.iw-pins', { key: 'pins', class: folded ? 'iw-pins-folded' : '', 'aria-label': 'Pinned' },
    pins.map((pin) => (folded ? foldedView(pin) : cardView(pin))))];
}

/**
 * The pin on a row: filled when the row's thing is pinned, and a click toggles it. `aria-pressed` says which, the
 * label says what a press does ("Pin Rope", "Unpin Rope"). It stays in the row's own Tab order with the row's
 * other buttons.
 */
export function pinControlView(button: ButtonModel, pinned: boolean): ViewNode {
  return control(h('button.iw-pin-btn', {
    type: 'button', disabled: !button.enabled, 'aria-pressed': pinned ? 'true' : 'false', 'aria-label': button.label,
    'data-tip': button.label, 'data-action': 'pin',
  }, drawing(PIN_DRAWING, pinned ? 'iw-pin-on' : '')), button.intent);
}
