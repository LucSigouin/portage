import { beforeEach, describe, expect, it } from 'vitest';
import { buildNotebookPanel } from '../../src/client/viewmodels/notebook.ts';
import { arrivalWords } from '../../src/client/viewmodels/arrival.ts';
import { DEFAULT_KEY_BINDINGS } from '../../src/settings/index.ts';
import { newGame, run, standOn } from '../support.ts';

describe('Places in the notebook', () => {
  let state: ReturnType<typeof newGame>;
  beforeEach(() => { state = newGame(); });
  const book = (placeId?: string) => buildNotebookPanel(state, { page: 'trip_plan', card: false, placeId }, DEFAULT_KEY_BINDINGS);
  it('offers nothing before a visit and cannot reveal an unknown destination by id', () => {
    const page = book('island:home_knoll');
    expect(page.openPlaces).toBeUndefined();
    expect(page.place).toBeUndefined();
    expect(JSON.stringify(page)).not.toContain('First Fire');
  });
  it('replays the saved visit order newest first, including landmarks, independent of the HUD queue', () => {
    standOn(state, 'home_knoll');
    run(state, {}, 1);
    state.reachedPlaces!.push('landmark:steeple_rock:steeple', 'unknown:old');
    expect(book().openPlaces?.intent).toMatchObject({ placeId: 'landmark:steeple_rock:steeple' });
    expect(book('island:home_knoll').places?.map(b => b.label)).toEqual(['The Bell', 'First Fire']);
    const page = book('island:home_knoll');
    expect(page.place).toEqual(arrivalWords('island:home_knoll'));
    expect(page.placeBack?.intent).toEqual({ type: 'notebook_page', page: 'trip_plan' });
    expect(page.earlier).toBeNull();
    expect(page.later).toBeNull();
    expect(book('island:the_beacon').place).toBeUndefined();
    expect(book('unknown:old').place).toBeUndefined();
    expect(buildNotebookPanel(state, { page: 'trip_plan', card: true }, DEFAULT_KEY_BINDINGS).places).toBeUndefined();
  });
});
