/**
 * Tom's notes (lore build, leg 1, the notes part): the 27 jars, the trip plan and Dad's line as BUILD.md section 7
 * writes them, the card a jar opens on the moment it is found, and the notebook (K) that reads every one again.
 */
import { describe, expect, it } from 'vitest';
import { BOTTLES, BOTTLE_IDS, JAR_HINTS, JAR_REACTIONS, DADS_LINE, NOTE_ORDER, TRIP_PLAN, noteOf } from '../../src/data/bottles.ts';
import { createPanelState, reducePanels, topPanel } from '../../src/client/panels.ts';
import { Session } from '../../src/client/session.ts';
import type { SessionSignal } from '../../src/client/session.ts';
import {
  JAR_COUNT, buildInterfaceModel, buildNotebookPanel, foundNotes, newestNote, notePage, toastForEvent, toastsForPlayer,
} from '../../src/client/viewmodels/index.ts';
import type { InterfaceModelInput } from '../../src/client/viewmodels/index.ts';
import { DEFAULT_KEY_BINDINGS, cloneKeyBindings, createDefaultSettings } from '../../src/settings/index.ts';
import { FIXED_STEP, NEUTRAL_INPUT, addPlayer } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import { FakeStorage, newGame, standOn, teleportToNode } from '../support.ts';

/** Words as a reader counts them: a hyphen makes two ("rip-saw", "Thirty-one"). */
const wordsIn = (text: string): number => text.split(/[\s—-]+/).filter((word) => /[A-Za-z0-9]/.test(word)).length;

/** Portage Lore Entries, jar by jar: heading, where it is left, and its count of words. */
const AS_WRITTEN: [string, string, number][] = [
  ['Learn it Here', 'First Fire', 107], ['All Birch', 'Birch Point', 65], ['The Hatchet Head', 'Chopping Block', 44],
  ['The Depot', 'Pointer Landing', 68], ['Dad’s Spot #1', 'Trout Dam', 88], ['Cook the Fish', 'Supper Rock', 56],
  ['Slate Sky', 'Gull Rock', 71], ['Dad’s Spot #2', 'The Blue Burn', 76], ['At Odile’s', 'Odile\'s Clearing', 76],
  ['No Float', 'Bell Dock', 64], ['Windbound', 'Windbound Rock', 85], ['Tink’s Smithy', 'Camp Nine', 71],
  ['Dad’s Spot #3', 'Boom Bay', 76], ['If there is Another Jar', 'Last Calm', 75], ['It didn’t Work', 'Drying Rocks', 71],
  ['Set Lines', 'Otter Rock', 65], ['A Night in the Open', 'The Diggings', 75], ['Dad’s Spot #4', 'Plane Bay', 105],
  ['The Tower', 'Tower Landing', 88], ['Into the Fog', 'Fogbound', 78], ['Dad’s Spot #5', 'Leaning Pine', 68],
  ['Wolf Tracks', 'Wolf Sand', 63], ['Thirty Times', 'Dad\'s Lean-To', 94], ['Thirty One', 'The Cairn', 27],
  ['The Reef', 'Whistle Rock', 41], ['Last Coals', 'Whistle Rock', 33], ['Find Dad', 'Whistle Rock', 10],
];

/** Words of the flooded valley: none may be in a note (Luc: "drop the flooded world idea"). */
const FLOOD_WORDS = /\b(flood\w*|drown\w*|sunken|submerged|silo|pylon|dam wall|gatehouse|valley|Beacon|bottle|mailbox|crest)\b/i;

const settings = createDefaultSettings();
const keys = settings.controls.keyBindings;

function withJars(state: GameState, ...numbers: number[]): GameState {
  state.bottlesFound = numbers.map((number) => BOTTLE_IDS[number - 1]!);
  return state;
}

describe('the 27 jars', () => {
  it('are 27, numbered up the chain, each heading and place as written', () => {
    expect(BOTTLE_IDS).toHaveLength(27);
    expect(JAR_COUNT).toBe(27);
    expect(BOTTLE_IDS.map((id) => [BOTTLES[id].name, BOTTLES[id].place])).toEqual(AS_WRITTEN.map(([name, place]) => [name, place]));
    expect(BOTTLE_IDS).toEqual(Array.from({ length: 27 }, (_, index) => `bottle_${String(index + 1).padStart(2, '0')}`));
  });

  it('run 130 words or fewer, each with its own word count, with only the final note signed T.', () => {
    for (const [index, id] of BOTTLE_IDS.entries()) {
      const words = wordsIn(BOTTLES[id].text);
      expect(words, id).toBe(AS_WRITTEN[index]![2]);
      expect(words, id).toBeLessThanOrEqual(130);
      expect(BOTTLES[id].text.endsWith(' T.'), id).toBe(id === 'bottle_27');
    }
  });

  it('keep their paragraphs: a blank line between, no paragraph empty, no stray space', () => {
    expect(BOTTLES.bottle_04.text.split('\n\n')).toHaveLength(2);
    expect(BOTTLES.bottle_26.text.split('\n\n')).toHaveLength(1);
    for (const id of BOTTLE_IDS) {
      for (const paragraph of BOTTLES[id].text.split('\n\n')) {
        expect(paragraph.trim(), id).toBe(paragraph);
        expect(paragraph.length, id).toBeGreaterThan(0);
        expect(paragraph, id).not.toMatch(/\s{2}|\n/);
      }
    }
  });

  it('say nothing of the flooded world, and neither do the trip plan and Dad\'s line', () => {
    for (const note of [...BOTTLE_IDS.map((id) => BOTTLES[id]), TRIP_PLAN, DADS_LINE]) {
      expect(`${note.name} ${note.place} ${note.text}`, note.name).not.toMatch(FLOOD_WORDS);
    }
  });

  it('has the trip plan and Dad\'s line word for word, and neither is one of the 27', () => {
    const [memory, leaks] = TRIP_PLAN.text.split('\n\n');
    expect(memory).toContain('setup run');
    expect(leaks).toContain('use a bucket or something to bail it out');
    expect(DADS_LINE.text).toContain('I hope you’re together.');
    expect(DADS_LINE.text).toContain('41 in a day.\n\nLove,\nDad');
    expect(NOTE_ORDER).toHaveLength(29);
    expect(NOTE_ORDER[0]).toBe('trip_plan');
    // Kept in the notebook after jar 21, Leaning Pine, where the tin is.
    expect(NOTE_ORDER.indexOf('dads_line')).toBe(NOTE_ORDER.indexOf('bottle_21') + 1);
    expect(noteOf('bottle_21').place).toBe(DADS_LINE.place);
  });
});

describe('the card and the book', () => {
  it('shows a found jar whole on its card: which of the 27, where, the heading, every paragraph, the count', () => {
    const state = withJars(newGame(), 1, 2, 3, 4);
    const card = buildNotebookPanel(state, { page: 'bottle_04', card: true }, keys);
    expect(card).toMatchObject({ mode: 'card', title: 'A jar from Tom', countText: '4 of 27 jars', index: [], earlier: null, later: null });
    expect(card.page).toEqual({
      id: 'bottle_04', kicker: 'Jar 4 of 27 · Pointer Landing', heading: 'The Depot', paragraphs: BOTTLES.bottle_04.text.split('\n\n'), reaction: JAR_REACTIONS.bottle_04, fieldNote: JAR_HINTS.bottle_04,
    });
    expect(card.page.paragraphs.join(' ')).toContain('reinforce my canoe.');
    expect(card.notebook).toMatchObject({ label: 'Notebook', note: 'K', intent: { type: 'notebook_page', page: 'bottle_04' } });
    expect(card.keyHint).toBe('K: notebook');
  });

  it('lists all 27 in the book, the found by name and the rest as blank numbered lines, and turns among the found only', () => {
    const state = withJars(newGame(), 1, 2, 5, 11);
    const book = buildNotebookPanel(state, undefined, keys);
    expect(book.mode).toBe('book');
    expect(book.countText).toBe('4 of 27 jars');
    // The newest found, when nothing else was asked for.
    expect(book.page.id).toBe('bottle_11');
    expect(book.index).toHaveLength(28);
    expect(book.index[0]).toMatchObject({ id: 'trip_plan', number: '', label: 'The Trip Plan', found: true });
    expect(book.index.filter((row) => row.found).map((row) => row.id)).toEqual(['trip_plan', 'bottle_01', 'bottle_02', 'bottle_05', 'bottle_11']);
    const missing = book.index.find((row) => row.id === 'bottle_03')!;
    expect(missing).toMatchObject({ number: '3', label: '', found: false, open: null });
    // A jar not found gives nothing away: its words are on no row and in no button.
    expect(JSON.stringify(book)).not.toContain(BOTTLES.bottle_03.name);
    expect(book.index.find((row) => row.current)!.open).toBeNull();
    expect(book.earlier).toMatchObject({ intent: { page: 'bottle_05' } });
    expect(book.later).toBeNull();
    const first = buildNotebookPanel(state, { page: 'trip_plan', card: false }, keys);
    expect(first.earlier).toBeNull();
    expect(first.later).toMatchObject({ intent: { page: 'bottle_01' } });
  });

  it('keeps Dad\'s line out until the crew holds his tin, then has it after jar 21, never counted among the 27', () => {
    const state = withJars(newGame(), 20, 21);
    expect(foundNotes(state)).toEqual(['trip_plan', 'bottle_20', 'bottle_21']);
    expect(buildNotebookPanel(state, undefined, keys).index.some((row) => row.id === 'dads_line')).toBe(false);
    (state.keyItems as Record<string, number>).dads_tin = 1;
    expect(foundNotes(state)).toEqual(['trip_plan', 'bottle_20', 'bottle_21', 'dads_line']);
    const book = buildNotebookPanel(state, { page: 'dads_line', card: false }, keys);
    expect(book.page).toMatchObject({ kicker: 'Leaning Pine', heading: 'The note on the back of the photo in Dad’s Tin' });
    expect(book.countText).toBe('2 of 27 jars');
    expect(book.index.map((row) => row.id).indexOf('dads_line')).toBe(book.index.map((row) => row.id).indexOf('bottle_21') + 1);
  });

  it('falls back to the newest found when asked for a page not found, and to the trip plan with none', () => {
    const state = newGame();
    expect(newestNote(state)).toBe('trip_plan');
    expect(buildNotebookPanel(state, { page: 'bottle_09', card: false }, keys).page.id).toBe('trip_plan');
    expect(notePage('trip_plan').kicker).toBe('Before the paddle');
  });

  it('names the notebook key as it is bound, and says nothing of a key when it has none', () => {
    const bindings = cloneKeyBindings(DEFAULT_KEY_BINDINGS);
    bindings.notebook = ['KeyO'];
    expect(buildNotebookPanel(newGame(), undefined, bindings).keyHint).toBe('O: notebook');
    bindings.notebook = [];
    expect(buildNotebookPanel(newGame(), undefined, bindings).keyHint).toBe('');
  });
});

describe('the notebook in the panels', () => {
  const context = { canoeBeached: true };
  const inGame = () => reducePanels(createPanelState(), { type: 'show_screen', screen: 'game' }, context).state;

  it('opens on a card, turns into the book on a page, and opens as the book on the newest by its key', () => {
    let state = reducePanels(inGame(), { type: 'show_note', page: 'bottle_04', card: true }, context).state;
    expect(topPanel(state)).toBe('notebook');
    expect(state.notebook).toEqual({ page: 'bottle_04', card: true });
    state = reducePanels(state, { type: 'select_note_page', page: 'bottle_04' }, context).state;
    expect(state.notebook).toEqual({ page: 'bottle_04', card: false });
    state = reducePanels(state, { type: 'toggle', panel: 'notebook' }, context).state;
    expect(topPanel(state)).toBeNull();
    state = reducePanels(state, { type: 'toggle', panel: 'notebook' }, context).state;
    expect(topPanel(state)).toBe('notebook');
    expect(state.notebook).toBeUndefined();
  });

  it('takes the place of another panel on the keys, and says nothing when a conversation is in the way', () => {
    const inventory = reducePanels(inGame(), { type: 'open', panel: 'inventory' }, context).state;
    expect(reducePanels(inventory, { type: 'show_note', page: 'bottle_01', card: true }, context).state.stack).toEqual(['notebook']);
    const talking = reducePanels(inGame(), { type: 'sync_dialogue', open: true }, context).state;
    const result = reducePanels(talking, { type: 'show_note', page: 'bottle_01', card: true }, context);
    expect(result.state).toBe(talking);
    expect(result.effects).toEqual([]);
  });
});

function harness(): { session: Session; signals: SessionSignal[] } {
  let seed = 100;
  const session = new Session({ storage: new FakeStorage(), now: () => 1_000_000, randomSeed: () => (seed += 1) });
  const signals: SessionSignal[] = [];
  session.subscribe((signal) => signals.push(signal));
  return { session, signals };
}

const frame = (session: Session): void => void session.advance(FIXED_STEP, 0);

/** The jars read out loud, and whose they are. */
const read = (signals: SessionSignal[]): string[] => signals.flatMap((signal) =>
  signal.type === 'voice' && signal.line.kind === 'jar' ? [`${signal.line.own ? 'own' : 'theirs'} ${signal.line.id}`] : []);

describe('a jar found, and the trip plan', () => {
  it('opens the jar on its card for the one who found it, and the notebook has it after', () => {
    const { session, signals } = harness();
    session.adoptGame(newGame());
    const game = session.game!;
    standOn(game, 'home_knoll');
    teleportToNode(game, 'home_knoll.bottle');
    session.keyDown('KeyF');
    session.keyUp('KeyF');
    frame(session);
    expect(game.bottlesFound).toEqual(['bottle_01']);
    expect(session.panels.stack).toEqual(['notebook']);
    expect(session.panels.notebook).toEqual({ page: 'bottle_01', card: true });
    // Alone, the card stops the game, as every sheet does.
    expect(session.paused).toBe(true);
    session.handleIntent({ type: 'notebook_page', page: 'bottle_01' });
    expect(session.panels.notebook).toEqual({ page: 'bottle_01', card: false });
    session.handleIntent({ type: 'close_panel' });
    expect(session.panels.stack).toEqual([]);
    expect(read(signals)).toEqual(['own bottle_01']);
  });

  it('starts the local jar even when another find opens its page in the same frame', () => {
    const { session, signals } = harness();
    session.adoptGame(newGame());
    session.game!.bottlesFound.push('bottle_18');
    session.game!.flags.pilot_tin = true;
    session.game!.events.push(
      { type: 'bottle_found', bottleId: 'bottle_18', playerId: 0 },
      { type: 'pilot_read', page: 'pilot_tin', playerId: 0 },
    );
    frame(session);
    expect(session.panels.notebook?.page).toBe('pilot_tin');
    expect(read(signals)).toEqual(['own bottle_18']);
  });

  it('reads a crewmate’s jar to this player too, and leaves its card to them (feedback 66)', () => {
    const { session, signals } = harness();
    session.adoptGame(newGame());
    session.game!.events.push({ type: 'bottle_found', bottleId: 'bottle_02', playerId: 1 });
    frame(session);
    expect(read(signals)).toEqual(['theirs bottle_02']);
    expect(session.panels.stack).toEqual([]);
  });

  it('opens Dad\'s line on its card for the one who takes Dad\'s tin at Leaning Pine (the side lakes)', () => {
    const { session } = harness();
    session.adoptGame(newGame());
    const game = session.game!;
    standOn(game, 'leaning_pine');
    teleportToNode(game, 'leaning_pine.dads_tin');
    session.keyDown('KeyF');
    session.keyUp('KeyF');
    frame(session);
    expect(game.keyItems.dads_tin).toBe(1);
    expect(session.panels.stack).toEqual(['notebook']);
    expect(session.panels.notebook).toEqual({ page: 'dads_line', card: true });
    // A crewmate's tin is theirs to read: this screen opens nothing.
    const other = harness().session;
    other.adoptGame(newGame());
    other.game!.events.push({ type: 'item_gained', itemId: 'dads_tin', count: 1, container: 'key_items', playerId: 1 });
    frame(other);
    expect(other.panels.stack).toEqual([]);
  });

  it('opens no card while a driver plays: nobody would close it', () => {
    const { session } = harness();
    session.adoptGame(newGame());
    session.attachDriver({ next: () => ({ ...NEUTRAL_INPUT }) });
    session.game!.events.push({ type: 'bottle_found', bottleId: 'bottle_02', playerId: 0 });
    frame(session);
    expect(session.panels.stack).toEqual([]);
  });

  it('says where the jar is when a conversation is in the way of its card', () => {
    const { session, signals } = harness();
    session.adoptGame(newGame());
    session.game!.players[0]!.dialogue = { npcId: 'odile', nodeId: 'start' } as never;
    session.game!.bottlesFound = ['bottle_03'];
    session.game!.events.push({ type: 'bottle_found', bottleId: 'bottle_03', playerId: 0 });
    frame(session);
    expect(session.panels.stack).not.toContain('notebook');
    expect(signals.some((signal) => signal.type === 'notice' && signal.text === 'A jar from Tom: The Hatchet Head (1 of 27). It is in the notebook.')).toBe(true);
  });

  it('stands the trip plan over a new game until the first stroke, with nothing paused and no panel open', () => {
    const { session } = harness();
    session.newGame(0);
    expect(session.tripPlan).toBe(true);
    expect(session.panels.stack).toEqual([]);
    expect(session.paused).toBe(false);
    // Bailing first is what it asks for: the card stays up.
    session.keyDown('KeyR');
    frame(session);
    session.keyUp('KeyR');
    expect(session.tripPlan).toBe(true);
    session.keyDown('KeyW');
    frame(session);
    session.keyUp('KeyW');
    expect(session.tripPlan).toBe(false);
  });

  it('puts the trip plan away by its Close or by any panel, and opens the notebook at it from its own button', () => {
    const closed = harness().session;
    closed.newGame(0);
    closed.handleIntent({ type: 'dismiss_note' });
    expect(closed.tripPlan).toBe(false);
    const opened = harness().session;
    opened.newGame(0);
    opened.handleIntent({ type: 'notebook_page', page: 'trip_plan' });
    expect(opened.tripPlan).toBe(false);
    expect(opened.panels.stack).toEqual(['notebook']);
    expect(opened.panels.notebook).toEqual({ page: 'trip_plan', card: false });
    // A loaded game never shows it: it is once, at the start.
    const loaded = harness().session;
    loaded.adoptGame(newGame());
    expect(loaded.tripPlan).toBe(false);
  });

  it('puts the trip plan in the interface model only while it stands, as the card with its own Close', () => {
    const { session } = harness();
    session.newGame(0);
    const input = (tripPlan: boolean): InterfaceModelInput => ({
      panels: session.panels, settings, game: session.game, paused: false, cameraYaw: 0, toasts: [], slots: [], latestSlot: null,
      currentSlot: 0, now: 0, capture: null, bindingNotice: '', progressText: '', debug: null, tripPlan,
    });
    const note = buildInterfaceModel(input(true)).note!;
    expect(note).toMatchObject({ id: 'notebook', mode: 'card', title: 'Tom\'s trip plan', countText: 'Page one of your notebook' });
    expect(note.page.heading).toBe('The Trip Plan');
    expect(note.close.intent).toEqual({ type: 'dismiss_note' });
    expect(buildInterfaceModel(input(false)).note).toBeNull();
  });
});

describe('a jar in a crew', () => {
  it('is a note for everyone but the finder, by the finder\'s name, and the finder gets no note', () => {
    const state = newGame();
    addPlayer(state);
    state.players[1]!.name = 'Sam';
    state.bottlesFound = ['bottle_01', 'bottle_02'];
    const event = { type: 'bottle_found' as const, bottleId: 'bottle_02' as const, playerId: 1 };
    expect(toastForEvent(event, state, 1)).toBeNull();
    const heard = toastsForPlayer([event], state, 0);
    expect(heard).toHaveLength(1);
    expect(heard[0]!.text).toBe('Sam found a jar from Tom: All Birch (2 of 27). It is in the notebook.');
    expect(heard[0]!.said).toEqual(['Sam']);
  });

  it('alone, is no note at all: the card says it', () => {
    const state = withJars(newGame(), 1);
    expect(toastsForPlayer([{ type: 'bottle_found', bottleId: 'bottle_01', playerId: 0 }], state, 0)).toEqual([]);
  });
});
