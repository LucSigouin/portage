/** The Trip Plan, from First Light's second title screen. The journal carries the
 * real lobby actions. Only the note and photograph are local to the desk. */
import { TRIP_DATES, TRIP_PLAN } from '../data/bottles.ts';
import { h } from './dom.ts';
import type { ViewNode } from './dom.ts';
import { readingButton } from './readingButton.ts';
import { tripPhoto } from './notebook.ts';
import './tripDesk.css';

const ART = `${import.meta.env.BASE_URL}trip/`;
const tripText = TRIP_PLAN.text.split('\n\n');

export function journalCover(): ViewNode {
  return h('div.iw-bookskin', { key: 'cover', 'aria-hidden': 'true' },
    h('div.iw-cloth'), h('div.iw-leaves'),
    h('div.iw-leaf', null,
      h('span.iw-rule'), h('span.iw-border'), h('span.iw-circles'), h('span.iw-loop'),
      h('img.iw-loon', { src: ART + 'loon.svg', alt: '' })),
    h('div.iw-rivets', null, Array.from({ length: 13 }, () => h('i'))),
    h('div.iw-ribbon'));
}

export function tripDesk(sound: string): ViewNode {
  return h('div.iw-trip-desk', { key: 'desk' },
    h('div.iw-props', null,
      h('div.iw-folded-chart', null, h('div.iw-fold'), h('div.iw-fold.iw-across')),
      h('button.iw-letterpaper', {
        'data-keepsake': 'trip', type: 'button', 'aria-haspopup': 'dialog',
        'aria-label': 'Read the trip plan and listen to Tom', title: 'Read the trip plan and listen to Tom',
      },
      h('span.iw-notedate', null, 'Trip plan'),
      h('span.iw-notehand', null, 'Tom, solo, red canoe.', h('br'), 'Up the chain to the cairn', h('br'), 'on the top lake and back.'),
      h('span.iw-notehand.iw-message', null, 'If I am overdue,', h('br'), 'follow the jars.', h('i', null, 'T.')),
      h('i.iw-hear-mark', { html: sound, 'aria-hidden': 'true' })),
      h('img.iw-pencil', { src: ART + 'pencil.svg', alt: '' }),
      h('button.iw-photoprint', {
        'data-keepsake': 'photo', type: 'button', 'aria-haspopup': 'dialog',
        'aria-label': 'Inspect the photograph of Tom’s red canoe', title: 'Inspect photograph',
      }, tripPhoto(), h('span', null, 'Kettle Lake')),
      h('img.iw-trip-compass', { src: ART + 'compass.svg', alt: '' }),
      h('div.iw-shade')));
}

export function keepsakes(): ViewNode[] {
  const close = () => h('button.iw-keepsake-close', { type: 'button', 'aria-label': 'Close', title: 'Close (Esc)' }, 'Back');
  return [
    h('dialog.iw-keepsake', { key: 'trip', 'data-sheet': 'trip', 'aria-label': 'Trip plan' },
      h('div.iw-nb-text', { 'data-note': 'trip_plan', tabindex: '0' },
        h('span.iw-nb-reverse.iw-nb-dates', null, TRIP_DATES),
        h('p', null, tripText[0]),
        h('span.iw-nb-reverse', null, 'On the back'),
        tripText.slice(1).map((paragraph) => h('p', null, paragraph))),
      h('footer', null, readingButton('trip_plan', 'the trip plan'), close())),
    h('dialog.iw-keepsake', { key: 'photo', 'data-sheet': 'photo', 'aria-label': 'Tom’s red canoe' },
      tripPhoto(), h('footer', null, h('span', null, 'Kettle Lake'), close())),
  ];
}

/** Keep the first focus target stable even when the mouse opened the paper. */
export function handleKeepsake(event: MouseEvent): void {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const button = target.closest<HTMLButtonElement>('button[data-keepsake]');
  if (button) {
    const sheet = button.closest('.iw-lobby-col')?.querySelector<HTMLDialogElement>(`dialog[data-sheet="${button.dataset.keepsake}"]`);
    button.focus({ preventScroll: true });
    sheet?.querySelector('.iw-nb-text')?.scrollTo(0, 0);
    sheet?.showModal();
    return;
  }
  const sheet = target.closest<HTMLDialogElement>('dialog.iw-keepsake');
  if (!sheet) return;
  const box = sheet.getBoundingClientRect();
  if (target.closest('.iw-keepsake-close') || (target === sheet && (event.clientX < box.left ||
      event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom))) sheet.close();
}
