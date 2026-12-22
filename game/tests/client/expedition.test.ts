import { describe, expect, it } from 'vitest';
import { ExpeditionLog, tripDistance } from '../../src/client/expedition.ts';
import { buildNotebookPanel } from '../../src/client/viewmodels/notebook.ts';
import { Session } from '../../src/client/session.ts';
import { EXPEDITION_PREFIX } from '../../src/storagekeys.ts';
import { DEFAULT_KEY_BINDINGS } from '../../src/settings/index.ts';
import { createGame } from '../../src/sim/index.ts';
import { NODES } from '../../src/data/nodes.ts';
import { FakeStorage } from '../support.ts';

describe('expedition journal', () => {
  it('records first sightings and rig and rod catches, without transfers or duplicated signs', () => {
    const state = createGame(101);
    const storage = new FakeStorage();
    const log = new ExpeditionLog(storage);
    log.start(state, 1);
    state.reachedPlaces = ['island:home_knoll'];
    const before = JSON.stringify(state);
    log.toggleFavourite(state, 'island:home_knoll');
    log.toggleFavourite(state, 'island:not_visited');
    log.observe(state, 0, 'loon');
    log.observe(state, 0, 'loon');
    log.observe(state, 0, 'otter');
    log.record([
      { type: 'node_depleted', nodeId: NODES.find(node => node.typeId === 'fishing_spot')!.id },
      { type: 'fish_caught' },
      { type: 'item_gained', itemId: 'raw_fish', container: 'cargo', count: 1 },
    ]);
    log.save();
    expect(JSON.stringify(state)).toEqual(before);
    const again = new ExpeditionLog(storage);
    again.start(state, 1);
    expect(again.book.sightings.map(row => row.kind)).toEqual(['loon', 'otter']);
    expect(again.book.fish).toBe(4);
    expect(again.book.favourites).toEqual(['island:home_knoll']);
    again.start(state, 2);
    expect(again.book.fish).toBe(0);
    expect(again.book.favourites).toEqual([]);
    again.start(createGame(909), 1);
    expect(again.book.sightings).toEqual([]);
  });

  it('does not inherit notes when restarting the same seed or deleting a slot', () => {
    const storage = new FakeStorage();
    const session = () => new Session({storage, randomSeed: () => 122});
    const a = session();
    a.newGame(0);
    a.expedition.observe(a.game!, 0, 'otter');
    a.saveNow();
    const b = session();
    b.loadGame(0);
    expect(b.expedition.book.sightings[0].kind).toBe('otter');
    b.newGame(0);
    expect(b.expedition.book.sightings).toEqual([]);
    session().deleteSave(0);
    expect(storage.getItem(EXPEDITION_PREFIX + '0')).toBeNull();
  });

  it('survives corrupt notes and storage failure without losing the live book', () => {
    const storage = new FakeStorage();
    storage.setItem(EXPEDITION_PREFIX + '0', '{');
    const state = createGame(2);
    const log = new ExpeditionLog(storage);
    log.start(state, 0);
    log.observe(state, 0, 'heron');
    storage.failWrites = true;
    log.save();
    expect(log.book.temporary).toBe(true);
    expect(log.book.sightings[0].kind).toBe('heron');
    storage.failWrites = false;
    log.save();
    expect(log.book.temporary).toBe(false);
  });

  it('reveals Tom’s sketch after meeting him and only uses a place on the way there', () => {
    const state = createGame(203);
    const journal = () => buildNotebookPanel(state, { page: 'trip_plan', card: false, journal: 'trip' },
      DEFAULT_KEY_BINDINGS).journal!;
    state.reachedPlaces = ['island:home_knoll', 'island:birch_islet', 'island:whistle_rock'];
    expect(journal().reunion).toBeUndefined();
    state.flags.tom_found = true;
    expect(journal().reunion).toContain('Birch Point');
    state.reachedPlaces = ['island:home_knoll', 'island:whistle_rock', 'island:birch_islet'];
    expect(journal().reunion).toContain('First Fire');
    state.reachedPlaces = undefined;
    state.canoe.name = 'The Minnow';
    expect(journal().reunion).toContain('The Minnow');
  });

  it('keeps the reading place through the expedition, field guide and island pages', () => {
    const session = new Session({storage: new FakeStorage()});
    session.newGame(0);
    const state = session.game!;
    state.reachedPlaces = ['island:home_knoll', 'island:birch_islet'];
    state.statistics.distancePaddled = 1243;
    const book = () => buildNotebookPanel(state, session.panels.notebook, DEFAULT_KEY_BINDINGS, 0, session.expedition.book);
    session.handleIntent({type: 'notebook_page', page: 'trip_plan'});
    session.handleIntent(book().openJournal!.intent);
    const log = book().journal!;
    expect(log.numbers[0].value).toBe('1.2 km');
    expect(tripDistance(672.2)).toBe('672 m');
    expect(log.numbers[3].value).toBe('2');
    expect(log.stamps.map(p => p.placeId)).toEqual(state.reachedPlaces);
    session.handleIntent(log.turn.intent);
    expect(book().journal?.mode).toBe('wildlife');
    session.handleIntent(book().journal!.turn.intent);
    session.handleIntent(book().journal!.stamps[0].jump.intent);
    expect(book().place?.title).toBe('First Fire');
    session.handleIntent(book().favourite!.intent);
    expect(book().favourite!.label).toBe('Remove favourite');
    session.handleIntent(book().favourite!.intent);
    expect(session.expedition.book.favourites).toEqual([]);
    session.handleIntent(book().openJournal!.intent);
    session.handleIntent(book().placeBack!.intent);
    expect(book().page.id).toBe('trip_plan');
    expect(book().journal).toBeUndefined();
  });
});
