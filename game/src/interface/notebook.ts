/**
 * Tom's notebook, drawn: a jar's card the moment it is found, and the book of every note found (key K).
 *
 * The card is one page of ruled notebook paper taped to the screen: which jar of the 27 and where it was left, the
 * heading in the notebook's serif with a brush stroke under it, then the note in Tom's hand, every paragraph. The
 * book is the same page with the index beside it: a numbered line for each of the 27, the heading once found, a
 * blank rule while not. On a phone the index folds under the page into a strip of numbers.
 *
 * Pure, like the other views (`views.ts`): the model in, a description of markup out. Nothing on it moves.
 */
import './notebook.css';
import type { ButtonModel, PanelModel } from '../client/contracts.ts';
import type { NoteIndexRow, NotePageModel } from '../client/viewmodels/notebook.ts';
import { brushStroke } from './arrival.ts';
import { control, h } from './dom.ts';
import type { ViewChild, ViewNode } from './dom.ts';
import { ICON } from './icons.ts';

type NotebookPanel = Extract<PanelModel, { id: 'notebook' }>;

const buttonView = (button: ButtonModel, selector: string, key: string, more: Record<string, string | boolean> = {}): ViewNode =>
  control(h(selector, { key, type: 'button', disabled: !button.enabled, ...more },
    h('span.iw-label', null, button.label),
    button.note ? h('small.iw-note', null, button.note) : null), button.intent);

/** A page's head: the kicker, and the heading with a brush stroke of its own under it. */
function pageHead(page: NotePageModel, headingTag: 'h2' | 'h3'): ViewNode[] {
  return [
    h('p.iw-nb-kicker', { key: 'kicker' }, page.kicker),
    h(`${headingTag}.iw-nb-heading`, { key: 'heading' }, page.heading),
    h('span.iw-nb-stroke', { key: `stroke-${page.id}`, html: brushStroke(`note-${page.id}`), 'aria-hidden': 'true' }),
  ];
}

/** The note in Tom's hand, every paragraph, on the ruled page. */
const pageText = (page: NotePageModel): ViewNode =>
  h('div.iw-nb-text', { key: `text-${page.id}`, 'data-note': page.id }, page.paragraphs.map((paragraph, index) => h('p', { key: index }, paragraph)));

/** The cut mark under a page that runs on below its edge (`interface.ts` shows it). */
const cutView = (): ViewNode => h('div.iw-cut', { key: 'cut', hidden: true, 'aria-hidden': 'true' },
  h('span.iw-cut-words', null, h('i.iw-i', { html: ICON.caret, 'aria-hidden': 'true' }), 'more below', h('i.iw-i', { html: ICON.caret, 'aria-hidden': 'true' })));

function indexRowView(row: NoteIndexRow): ViewNode {
  const number = row.number ? h('span.iw-nb-num', null, row.number) : h('span.iw-nb-num.iw-nb-num-blank', { 'aria-hidden': 'true' });
  const state = row.current ? 'iw-nb-current' : row.found ? 'iw-nb-found' : 'iw-nb-missing';
  let line: ViewChild;
  if (row.open) {
    line = control(h('button.iw-nb-line', { type: 'button', title: row.label },
      number, h('span.iw-nb-label', null, row.label)), row.open.intent);
  } else if (row.found) {
    line = h('span.iw-nb-line', { 'aria-current': 'page', title: row.label }, number, h('span.iw-nb-label', null, row.label));
  } else {
    // A jar not found yet: its number and a blank rule. Read aloud as what it is.
    line = h('span.iw-nb-line', { 'aria-label': `Jar ${row.number}, not found yet` }, number, h('span.iw-nb-label.iw-nb-rule', { 'aria-hidden': 'true' }));
  }
  return h('li', { key: row.id, class: state, 'data-note-row': row.id }, line);
}

/** The card: one jar, whole, as it is found. */
function cardView(panel: NotebookPanel): ViewNode[] {
  return [h('section.iw-panel.iw-paper.iw-mid.iw-panel-notebook.iw-nb-card', { key: 'note-card', role: 'dialog', 'aria-label': panel.title },
    h('i.iw-tape.iw-a'),
    h('i.iw-tape.iw-b'),
    h('header.iw-nb-head', { key: 'head' }, pageHead(panel.page, 'h2')),
    h('div.iw-body.iw-nb-body', { key: 'body' }, pageText(panel.page)),
    cutView(),
    h('footer', { key: 'footer', class: 'iw-nb-foot' },
      h('span.iw-nb-count', null, panel.countText),
      h('div.iw-actions', null,
        panel.notebook ? buttonView(panel.notebook, 'button.iw-btn', 'notebook', panel.keyHint ? { title: panel.keyHint } : {}) : null,
        buttonView(panel.close, 'button.iw-btn.iw-go', 'close', { 'data-primary': '' }))))];
}

/** The book: the index of all 27 and the page open beside it. */
function bookView(panel: NotebookPanel): ViewNode[] {
  return [h('section.iw-panel.iw-paper.iw-panel-notebook.iw-nb-book', { key: 'note-book', role: 'dialog', 'aria-label': panel.title },
    h('i.iw-tape.iw-a'),
    h('i.iw-tape.iw-b'),
    h('header', { key: 'head' }, h('h2', null, panel.title), h('span.iw-sub', null, panel.countText)),
    h('div.iw-body.iw-nb-spread', { key: 'body' },
      h('article.iw-nb-page', { key: 'page', 'aria-live': 'polite' }, pageHead(panel.page, 'h3'), pageText(panel.page)),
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

export function notebookView(panel: NotebookPanel): ViewNode[] {
  return panel.mode === 'card' ? cardView(panel) : bookView(panel);
}
