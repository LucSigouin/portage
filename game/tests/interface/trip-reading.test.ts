/** Tom's reading is a presentation of the trip plan, never another note or a game action. */
import { describe, expect, it } from 'vitest';
import { buildNotebookPanel, buildTripPlanCard } from '../../src/client/viewmodels/notebook.ts';
import { BOTTLE_IDS, JAR_REACTIONS, NOTE_ORDER, noteOf, TRIP_PLAN } from '../../src/data/bottles.ts';
import { PILOT_PAGES } from '../../src/data/pilot.ts';
import { collectIntents, collectText } from '../../src/interface/dom.ts';
import type { ViewNode } from '../../src/interface/dom.ts';
import { notebookView } from '../../src/interface/notebook.ts';
import { tripVolume } from '../../src/interface/tripReading.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { newGame } from '../support.ts';

function descendants(nodes: ViewNode[]): ViewNode[] {
  return nodes.flatMap(node => [node, ...descendants(node.children)]);
}

const readers = (nodes: ViewNode[]) => descendants(nodes).filter(node => 'data-trip-reading' in node.attributes);

describe('Tom reads his trip plan', () => {
  it('gives each jar a distinct reaction outside Tom’s letter', () => {
    expect(new Set(Object.values(JAR_REACTIONS)).size).toBe(27);
    for (const id of BOTTLE_IDS) {
      expect(JAR_REACTIONS[id].trim()).not.toBe('');
      expect(noteOf(id).text).not.toContain(JAR_REACTIONS[id]);
    }
  });

  it('respects both volume settings, including mute', () => {
    expect(tripVolume({ master: 0.75, effects: 0.5 })).toBe(0.375);
    expect(tripVolume({ master: 0, effects: 1 })).toBe(0);
    expect(tripVolume({ master: 1, effects: 0 })).toBe(0);
    expect(tripVolume({ master: -1, effects: 1 })).toBe(0);
    expect(tripVolume({ master: 2, effects: 1 })).toBe(1);
    expect(tripVolume({ master: 1, effects: Number.NaN })).toBe(0);
  });

  it('keeps the folded card non-modal, teaches the bound key, and sends only the two existing intents', () => {
    const keys = createDefaultSettings().controls.keyBindings;
    keys.notebook = ['KeyO'];
    const card = notebookView(buildTripPlanCard(newGame(), keys));
    expect(card[0]!.attributes.role).toBe('region');
    expect(descendants(card).find(n => n.attributes['aria-expanded'])?.attributes['aria-expanded']).toBe('false');
    expect(collectText(card)).toContain('O');
    expect(readers(card)).toHaveLength(1);
    expect(collectIntents(card)).toEqual([
      { type: 'dismiss_note' }, { type: 'notebook_page', page: 'trip_plan' },
    ]);
    for (const paragraph of TRIP_PLAN.text.split('\n\n')) expect(collectText(card)).toContain(paragraph);
  });

  it('keeps the photo with the plan and offers a reading on each page and loose card', () => {
    const state = newGame();
    state.bottlesFound.push('bottle_01');
    state.keyItems.dads_tin = 1;
    const keys = createDefaultSettings().controls.keyBindings;
    const view = (page: 'trip_plan' | 'bottle_01' | 'dads_line', card = false) => notebookView({
      ...buildNotebookPanel(state, { page, card }, keys),
      close: { label: 'Close', intent: { type: 'close_panel' }, enabled: true, note: null },
    });
    const book = view('trip_plan');
    expect(readers(book)).toHaveLength(1);
    expect(descendants(book).filter(n => 'data-note-row' in n.attributes)).toHaveLength(29);
    expect(descendants(book).find(n => n.tag === 'img')!.attributes.src).toContain('trip/red-canoe.jpg');
    for (const paragraph of TRIP_PLAN.text.split('\n\n')) expect(collectText(book)).toContain(paragraph);
    expect(collectText(book)).toContain('1 of 27 jars');
    expect(collectIntents(book)).toContainEqual({ type: 'notebook_page', page: 'bottle_01' });
    for (const other of [view('bottle_01'), view('bottle_01', true), view('dads_line')]) {
      expect(readers(other)).toHaveLength(1);
      expect(descendants(other).some(n => n.tag === 'img')).toBe(false);
    }
  });

  it('shows the same words on both versions of each note', () => {
    const state = newGame();
    const keys = createDefaultSettings().controls.keyBindings;
    state.bottlesFound.push(...BOTTLE_IDS);
    state.keyItems.dads_tin = 1;
    state.flags.pilot_log = state.flags.pilot_tin = true;
    for (const id of [...NOTE_ORDER, ...PILOT_PAGES]) {
      const paragraphs = noteOf(id).text.split('\n\n');
      for (const card of [true, false]) {
        const view = notebookView({
          ...buildNotebookPanel(state, { page: id, card }, keys),
          close: { label: 'Close', intent: { type: 'close_panel' }, enabled: true, note: null },
        });
        const text = collectText(view);
        for (const paragraph of paragraphs) expect(text).toContain(paragraph);
        const reactions = descendants(view).filter(n => n.classes.includes('iw-nb-reaction'));
        if (id in JAR_REACTIONS) {
          expect(reactions).toHaveLength(1);
          expect(collectText(reactions)).toContain(JAR_REACTIONS[id as keyof typeof JAR_REACTIONS]);
        } else expect(reactions).toHaveLength(0);
        expect(readers(view).map(button => button.attributes['data-trip-reading'])).toEqual([id]);
      }
    }
  });
});
