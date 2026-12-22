/**
 * Tom's notebook, drawn: a jar's card the moment it is found, and the book of every note found (key K).
 *
 * The card is one page of ruled notebook paper taped to the screen: which jar of the 27 and where it was left, the
 * heading in the notebook's serif with a brush stroke under it, then the note in Tom's hand, every paragraph. The
 * book is the same page with the index beside it: a numbered line for each of the 27, the heading once found, a
 * blank rule for each missing jar.
 *
 * Each found page offers a reading. The view stays pure and the browser follows the voice in tripReading.ts.
 */
import './notebook.css';
import { wildlife } from '../client/expedition.ts';
import { placeInk } from './place-ink.ts';
import { TRIP_DATES } from '../data/bottles.ts';
import { readingButton } from './readingButton.ts';
import type { ButtonModel, PanelModel } from '../client/contracts.ts';
import type { NoteIndexRow, NotePageModel } from '../client/viewmodels/notebook.ts';
import { arrivalView, brushStroke } from './arrival.ts';
import { control, h } from './dom.ts';
import type { ViewChild, ViewNode } from './dom.ts';
import { illustrations } from './illustrations.ts';
import { ICON, itemIcon } from './icons.ts';
import { PILOT_SKETCH, RANGER_SKETCH } from './pilot-sketch.ts';

type NotebookPanel = Extract<PanelModel, { id: 'notebook' }>;

const buttonView = (button: ButtonModel, selector: string, key: string, more: Record<string, string | boolean> = {}): ViewNode =>
  control(h(selector, { key, type: 'button', disabled: !button.enabled, ...more },
    h('span.iw-label', null, button.label),
    button.note ? h('small.iw-note', null, button.note) : null), button.intent);

/** A page's head: the kicker, and the heading with a brush stroke of its own under it. */
function pageHead(page: NotePageModel, headingTag: 'h2' | 'h3'): ViewNode[] {
  return [
    ...(page.kicker ? [h('p.iw-nb-kicker', { key: 'kicker' },
      page.id.startsWith('bottle_') ? h('i.iw-i.iw-item-ico', { html: illustrations.message_bottle, 'aria-hidden': 'true' }) : null,
      page.kicker)] : []),
    h(`${headingTag}.iw-nb-heading`, { key: 'heading' }, page.heading),
    h('span.iw-nb-stroke', { key: `stroke-${page.id}`, html: brushStroke(`note-${page.id}`), 'aria-hidden': 'true' }),
  ];
}

function pilotSlip(page: NotePageModel): ViewNode | null {
  if (page.id !== 'pilot_log' && page.id !== 'pilot_tin') return null;
  const log = page.id === 'pilot_log';
  return h('figure.iw-pilot-slip', { key: 'pilot' },
    h('div', { role: 'img', html: log ? RANGER_SKETCH : PILOT_SKETCH, 'aria-label': log
      ? 'A yellow bush plane above the shoreline of Plane Bay.'
      : 'From Plane Bay, head southwest to Fishhook Carry. Cross west, then follow the shore north to Tower Landing.' }),
    log ? null : h('figcaption', null, h('strong', null, 'Pilot paint unlocked'),
      h('span', null, page.paintKey ? h('kbd', null, page.paintKey) : null, ' Canoe builder → Paint')));
}

/** The note in its writer's hand, every paragraph, on the ruled page. */
const pageText = (page: NotePageModel): ViewNode =>
  h('div.iw-nb-text', { key: `text-${page.id}`, 'data-note': page.id },
    page.id === 'trip_plan' ? h('span.iw-nb-reverse.iw-nb-dates', null, TRIP_DATES) : null,
    page.paragraphs.map((paragraph, index) => h('p', { key: index },
      page.id === 'trip_plan' && index === 1 ? h('span.iw-nb-reverse', null, 'On the back') : null,
      paragraph)), pilotSlip(page),
    page.reaction ? h('aside.iw-nb-reaction', { key: 'reaction' },
      h('span', null, 'My notes'), page.reaction) : null);

/** The cut mark under a page that runs on below its edge (`interface.ts` shows it). */
const cutView = (): ViewNode => h('div.iw-cut', { key: 'cut', hidden: true, 'aria-hidden': 'true' },
  h('span.iw-cut-words', null, h('i.iw-i', { html: ICON.caret, 'aria-hidden': 'true' }), 'more below', h('i.iw-i', { html: ICON.caret, 'aria-hidden': 'true' })));

function indexRowView(row: NoteIndexRow): ViewNode {
  const number = row.number ? h('span.iw-nb-num', null, row.number) : h('span.iw-nb-num', { 'aria-hidden': 'true' });
  const state = row.current ? 'iw-nb-current' : row.found ? 'iw-nb-found' : 'iw-nb-missing';
  let line: ViewChild;
  if (row.open) {
    line = control(h('button.iw-nb-line', { type: 'button', title: row.open.label },
      number, h('span.iw-nb-label', null, row.label)), row.open.intent);
  } else if (row.found) {
    line = h('span.iw-nb-line', { 'aria-current': 'page', title: row.label }, number, h('span.iw-nb-label', null, row.label));
  } else {
    // A jar not found yet: its number and a blank rule. Read aloud as what it is.
    line = h('span.iw-nb-line', { 'aria-label': `Jar ${row.number}, not found yet` }, number, h('span.iw-nb-label.iw-nb-rule', { 'aria-hidden': 'true' }));
  }
  return h('li', { key: row.id, class: state, 'data-note-row': row.id }, line);
}

/** Tom's red canoe in Kettle Lake, from the field-notebook menu study. */
export const tripPhoto = (): ViewNode => h('img.iw-trip-photo', {
  key: 'photo', src: `${import.meta.env.BASE_URL}trip/red-canoe.jpg`, alt: 'Tom’s red canoe on the shore of Kettle Lake',
  width: 840, height: 526, draggable: 'false',
});

/** The loose page stays folded until the player asks to read it or hear it. K opens the whole book. */
function tripCard(panel: NotebookPanel): ViewNode[] {
  return [h('section.iw-panel.iw-paper.iw-panel-notebook.iw-nb-card.iw-trip-card', {
    key: 'trip-card', role: 'region', 'aria-label': panel.title,
  },
    h('i.iw-tape.iw-a'),
    h('header.iw-nb-head', { key: 'head' },
      h('h2.iw-nb-heading', null,
        h('button.iw-trip-fold', {
          type: 'button', title: [panel.page.heading, panel.countText, panel.keyHint].filter(Boolean).join(' · '),
          'aria-expanded': 'false', 'aria-controls': 'iw-trip-entry', 'aria-label': panel.title,
        }, tripPhoto(),
        h('span.iw-trip-title', null,
          h('span.iw-nb-kicker', null, panel.page.kicker),
          panel.title,
          h('i.iw-i', { html: ICON.caret, 'aria-hidden': 'true' })))),
      control(h('button.iw-trip-close', {
        type: 'button', disabled: !panel.close.enabled, 'data-primary': '', 'aria-label': panel.close.label, title: panel.close.label,
      }, h('i.iw-i', { html: ICON.cross, 'aria-hidden': 'true' })), panel.close.intent)),
    h('div.iw-trip-actions', { key: 'actions' },
      readingButton('trip_plan', 'the trip plan'),
      panel.notebook ? buttonView(panel.notebook, 'button.iw-btn.iw-trip-open', 'notebook', {
        title: panel.keyHint || panel.countText, 'aria-description': panel.countText,
      }) : null),
    h('div.iw-body.iw-nb-body', { key: 'body', id: 'iw-trip-entry' }, fieldNote(panel.page), pageText(panel.page)))];
}

function fieldNote({ fieldNote }: NotePageModel): ViewNode | null {
  return fieldNote ? h('aside.iw-nb-tip', { key: 'tip' }, h('strong', null, 'Field notes'), fieldNote) : null;
}

function recipeSlip({ recipe }: NotePageModel): ViewNode | null {
  if (!recipe) return null;
  return h('aside.iw-nb-recipe', { key: 'recipe', 'aria-label': recipe.name + ' recipe' },
    h('i.iw-i.iw-nb-sketch', { html: itemIcon(recipe.item), 'aria-hidden': 'true' }),
    h('div.iw-nb-recipe-copy', null,
      h('div.iw-nb-recipe-title', null, h('strong', null, recipe.name),
        recipe.pin ? buttonView(recipe.pin, 'button.iw-btn.iw-small', 'knife-pin') : null,
        h('span', null, 'Craft by hand', recipe.craftKey ? h('kbd', null, recipe.craftKey) : null)),
      h('ul', null, recipe.inputs.map(({ itemId, name, count }) =>
        h('li', { key: itemId }, h('i.iw-i', { html: itemIcon(itemId), 'aria-hidden': 'true' }), count + ' × ' + name)))));
}

/** The card: one jar, whole, as it is found. */
function cardView(panel: NotebookPanel): ViewNode[] {
  if (panel.page.id === 'trip_plan') return tripCard(panel);
  return [h('section.iw-panel.iw-paper.iw-mid.iw-panel-notebook.iw-nb-card', { key: 'note-card', role: 'dialog', 'aria-label': panel.title },
    h('i.iw-tape.iw-a'),
    h('i.iw-tape.iw-b'),
    h('header.iw-nb-head', { key: 'head' },
      readingButton(panel.page.id, panel.page.heading), pageHead(panel.page, 'h2')),
    h('div.iw-body.iw-nb-body', { key: 'body' }, pageText(panel.page), recipeSlip(panel.page), fieldNote(panel.page)),
    cutView(),
    h('footer', { key: 'footer', class: 'iw-nb-foot' },
      h('span.iw-nb-count', null, panel.countText,
        panel.page.milestone ? h('strong.iw-nb-milestone', null, panel.page.milestone) : null),
      h('div.iw-actions', null,
        panel.notebook ? buttonView(panel.notebook, 'button.iw-btn', 'notebook', panel.keyHint ? { title: panel.keyHint } : {}) : null,
        buttonView(panel.close, 'button.iw-btn.iw-go', 'close', { 'data-primary': '' }))))];
}

function placesView(panel: NotebookPanel): ViewNode[] {
  const selected = panel.place!;
  return [h('section.iw-panel.iw-paper.iw-panel-notebook.iw-nb-book', {
    key: 'place-book', role: 'dialog', 'aria-label': panel.title,
  },
    h('i.iw-tape.iw-a'), h('i.iw-tape.iw-b'),
    h('header', { key: 'head' }, h('h2', null, panel.title), h('span.iw-sub', null, panel.countText),
      panel.openJournal ? buttonView(panel.openJournal, 'button.iw-btn.iw-small', 'journal') : null,
      buttonView(panel.placeBack!, 'button.iw-btn.iw-small', 'notes')),
    h('div.iw-body.iw-nb-spread', { key: 'body' },
      h('article.iw-nb-page.iw-place-page', { key: selected.placeId },
        arrivalView({ ...selected, motion: 'still', phase: 'holding', ink: 1, lift: 0, seal: 1 })),
      h('nav.iw-nb-index', { key: 'places', 'aria-label': 'Visited places' },
        h('ol', null, panel.places!.map((place, i) => {
          const current = place.intent.type === 'notebook_page' && place.intent.placeId === selected.placeId;
          return h('li', { key: place.label, class: current ? 'iw-nb-current' : 'iw-nb-found' },
            control(h('button.iw-nb-line', { type: 'button', 'aria-current': current ? 'page' : undefined, title: place.label },
              h('span.iw-nb-num', { 'aria-hidden': 'true' }, panel.places!.length - i),
              h('span.iw-nb-label', null, place.label)), place.intent));
        })))),
    h('footer', { key: 'footer', class: 'iw-nb-foot' },
      panel.favourite ? buttonView(panel.favourite, 'button.iw-btn.iw-small', 'favourite') : null,
      h('div.iw-actions', null,
        buttonView(panel.close, 'button.iw-btn.iw-go', 'close', panel.keyHint ? { title: panel.keyHint } : {}))))];
}

/** The book: the index of all 27 and the page open beside it. */
function bookView(panel: NotebookPanel): ViewNode[] {
  const trip = panel.page.id === 'trip_plan';
  return [h('section.iw-panel.iw-paper.iw-panel-notebook.iw-nb-book', {
    key: 'note-book', role: 'dialog', 'aria-label': panel.title, class: trip ? 'iw-trip-book' : '',
  },
    h('i.iw-tape.iw-a'),
    h('i.iw-tape.iw-b'),
    h('header', { key: 'head' }, h('h2', null, panel.title), h('span.iw-sub', null, panel.countText),
      readingButton(panel.page.id, trip ? 'the trip plan' : panel.page.heading),
      panel.openJournal ? buttonView(panel.openJournal, 'button.iw-btn.iw-small', 'journal') : null,
      panel.openPlaces ? buttonView(panel.openPlaces, 'button.iw-btn.iw-small', 'places') : null),
    h('div.iw-body.iw-nb-spread', { key: 'body' },
      h('article.iw-nb-page', { key: panel.page.id, 'aria-live': 'polite' }, pageHead(panel.page, 'h3'), pageText(panel.page),
        recipeSlip(panel.page), fieldNote(panel.page),
        trip ? h('figure.iw-trip-print', null, tripPhoto(), h('figcaption', null, 'Tom’s red canoe')) : null),
      h('nav.iw-nb-index', { key: 'index', 'aria-label': 'Tom\'s jars' },
        h('ol', null, panel.index.map(indexRowView)))),
    cutView(),
    h('footer', { key: 'footer', class: 'iw-nb-foot' },
      h('div.iw-nb-turn', null,
        panel.earlier ? buttonView(panel.earlier, 'button.iw-btn.iw-small', 'earlier', { 'data-turn': 'earlier' }) : null,
        panel.later ? buttonView(panel.later, 'button.iw-btn.iw-small', 'later', { 'data-turn': 'later' }) : null),
      h('div.iw-actions', null,
        buttonView(panel.close, 'button.iw-btn.iw-go', 'close', panel.keyHint ? { title: panel.keyHint } : {}))))];
}

// Use the same ink drawings as the viewer, limited to the ten field guide species.
function expeditionSpread(panel: NotebookPanel): ViewNode[] {
  const { book, mode, turn, stamps, save, location, numbers } = panel.journal!;
  const recent = book.sightings.slice().reverse();
  const guide = mode === 'wildlife';
  const hint = book.temporary ? 'Favourites, fish and sightings last for this session.' :
    'Favourites, fish and sightings logged on this device since day ' + book.since + '.';
  return [h('section.iw-panel.iw-paper.iw-panel-notebook.iw-nb-book.iw-expedition', {
    key: 'journal-' + mode, role: 'dialog', 'aria-label': panel.title,
  }, h('i.iw-tape.iw-a'), h('i.iw-tape.iw-b'),
  h('header', { key: 'head' }, h('h2', null, panel.title), h('span.iw-sub', null, panel.countText),
    buttonView(turn, 'button.iw-btn.iw-small', 'turn'), buttonView(panel.placeBack!, 'button.iw-btn.iw-small', 'notes')),
  h('div.iw-body', { key: mode },
    guide ? [
      h('p.iw-exp-caption', null, 'Watch the water and the banks. Bring an animal close in view to record your first sighting.'),
      recent.length ? h('ol.iw-exp-guide', { 'aria-label': 'First sightings' }, recent.map(entry => {
        const [name, observation] = wildlife[entry.kind];
        return h('li', { key: entry.kind },
          h('i.iw-exp-animal', { 'data-species': entry.kind, 'aria-hidden': 'true' }),
          h('div', null, h('h3', null, name),
            h('p.iw-exp-when', null, 'Day ' + entry.day + ' · ' + entry.where), h('p', null, observation)));
      })) : h('figure.iw-exp-empty', null, tripPhoto(), h('figcaption', null, 'The first page is waiting. Try looking for a loon beyond the reeds.')),
    ] : [
      panel.journal!.reunion ? h('p.iw-exp-caption', { key: 'reunion' }, panel.journal!.reunion) : null,
      h('dl.iw-exp-stats', { 'aria-label': 'Trip totals' },
        numbers.map(pair => h('div', { key: pair.name }, h('dt', null, pair.name), h('dd', null, pair.value)))),
      h('div.iw-exp-card', null,
        h('p', null, h('strong', null, location), ' · A picture of this view, signed with the place and day.',
          panel.journal!.shortcut ? h('span', null, ' In play, press ', h('kbd', null, 'P'), '.') : null),
        buttonView(save, 'button.iw-btn.iw-small', 'save')),
      stamps.length ? [
        h('h3', null, 'In order of arrival'),
        h('ol.iw-exp-route', null, stamps.map((place, i) => h('li', { key: place.placeId },
          control(h('button', { type: 'button', title: 'Read about ' + place.title },
            h('span', { html: placeInk(place.placeId), 'aria-hidden': 'true' }), h('small', null, i + 1),
            book.favourites.includes(place.placeId) ? h('b', { 'aria-label': 'Favourite' }, '★ ') : null, place.title), place.jump.intent)))),
      ] : h('figure.iw-exp-empty', null, tripPhoto(), h('figcaption', null, 'Each new place leaves a print on these pages.')),
    ],
    h('p.iw-exp-caption', null, hint)),
  cutView(),
  h('footer.iw-nb-foot', { key: 'footer' },
    h('div.iw-actions', null, buttonView(panel.close, 'button.iw-btn.iw-go', 'close'))))];
}

export function notebookView(panel: NotebookPanel): ViewNode[] {
  if (panel.journal) return expeditionSpread(panel);
  return panel.mode === 'card' ? cardView(panel) : panel.place ? placesView(panel) : bookView(panel);
}
