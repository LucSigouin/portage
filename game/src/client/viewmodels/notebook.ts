/**
 * Tom's notebook: the note card and the book (LORE.md, BUILD.md section 7 and section 10's "Note card and notebook").
 *
 * A jar runs 42 to 129 words and is the player's teacher, so it is read whole, never in a toast:
 *
 * - **The card.** The moment a jar is found the notebook opens on it, as one page: which jar of the 27, where it was
 *   left, the heading, every paragraph. The trip plan is the card at the start of a new game, before the paddle.
 * - **The book.** On its key (K) the notebook opens on the newest note found, with every page found listed beside
 *   it and the count: "4 of 27". Pages not found yet are blank lines with their number, so the gap shows.
 *
 * Dad's line is a page once the crew holds Dad's tin (`dads_tin`, an item the items leg brings): until then it is
 * neither listed nor counted. It is never one of the 27.
 */
import { BOTTLES, BOTTLE_IDS, NOTE_ORDER, noteOf } from '../../data/bottles.ts';
import type { NoteId } from '../../data/bottles.ts';
import type { BottleId } from '../../data/index.ts';
import type { KeyBindings } from '../../settings/index.ts';
import type { GameState } from '../../sim/index.ts';
import type { PanelState } from '../panels.ts';
import { keyLabel } from './format.ts';
import type { ButtonModel } from './types.ts';

/** Every jar there is: the "of 27". */
export const JAR_COUNT = BOTTLE_IDS.length;

export interface NotePageModel {
  id: NoteId;
  /** Above the heading: "Jar 4 of 27 · Pointer Landing", "Before the paddle", "In Dad's tin". */
  kicker: string;
  heading: string;
  /** Each paragraph of the note, as written. */
  paragraphs: string[];
}

export interface NoteIndexRow {
  id: NoteId;
  /** "4", or empty for the trip plan and Dad's line. */
  number: string;
  /** The heading once found. Empty while it is not. */
  label: string;
  found: boolean;
  current: boolean;
  /** Found and not the page open: turns to it. Null otherwise. */
  open: ButtonModel | null;
}

export interface NotebookPanelBody {
  id: 'notebook';
  /** The card a jar is found on, or the book of them all. */
  mode: 'card' | 'book';
  page: NotePageModel;
  /** "4 of 27 jars". */
  countText: string;
  /** The book's index, in reading order. Empty on the card. */
  index: NoteIndexRow[];
  /** The page before and after this one among those found. Null at either end, and on the card. */
  earlier: ButtonModel | null;
  later: ButtonModel | null;
  /** The card's way to the book, on this same page. Null in the book. */
  notebook: ButtonModel | null;
  /** "K: notebook", with the key as bound. Empty when the notebook has no key. */
  keyHint: string;
}

const DADS_TIN = 'dads_tin';

/** True once the crew holds Dad's tin: his line is a page from then on. */
export function dadsLineFound(state: GameState): boolean {
  return ((state.keyItems as Record<string, number | undefined>)[DADS_TIN] ?? 0) > 0;
}

/** True when this page is in the notebook: the trip plan always, a jar once found, Dad's line once the tin is held. */
export function noteFound(state: GameState, id: NoteId): boolean {
  if (id === 'trip_plan') return true;
  if (id === 'dads_line') return dadsLineFound(state);
  return state.bottlesFound.includes(id);
}

/** The pages found, in reading order. The trip plan is always the first. */
export function foundNotes(state: GameState): NoteId[] {
  return NOTE_ORDER.filter((id) => noteFound(state, id));
}

/** The note found last: the newest jar, or the trip plan when no jar is found yet. */
export function newestNote(state: GameState): NoteId {
  return state.bottlesFound.at(-1) ?? 'trip_plan';
}

const isJar = (id: NoteId): id is BottleId => id !== 'trip_plan' && id !== 'dads_line';

/** A jar's number, 1 to 27. */
export const jarNumber = (id: BottleId): number => BOTTLE_IDS.indexOf(id) + 1;

/** One page, whole. */
export function notePage(id: NoteId): NotePageModel {
  const note = noteOf(id);
  const kicker = id === 'trip_plan' ? 'Before the paddle' : id === 'dads_line' ? note.place
    : `Jar ${jarNumber(id)} of ${JAR_COUNT} · ${note.place}`;
  return { id, kicker, heading: note.name, paragraphs: note.text.split('\n\n') };
}

/** "4 of 27 jars": the jars found, never the trip plan or Dad's line. */
export function jarCountText(state: GameState): string {
  return `${state.bottlesFound.length} of ${JAR_COUNT} jars`;
}

const turnTo = (page: NoteId, label: string): ButtonModel => ({ label, intent: { type: 'notebook_page', page }, enabled: true, note: null });

/** The notebook's panel: the card, or the book. A page not found (a stale state) falls back to the newest found. */
export function buildNotebookPanel(
  state: GameState, notebook: PanelState['notebook'], keyBindings: KeyBindings,
): NotebookPanelBody & { title: string } {
  const wanted = notebook?.page ?? newestNote(state);
  const pageId = noteFound(state, wanted) ? wanted : newestNote(state);
  const card = notebook?.card === true;
  const key = keyBindings.notebook[0];
  const keyHint = key ? `${keyLabel(key)}: notebook` : '';
  const page = notePage(pageId);
  if (card) {
    return {
      id: 'notebook', mode: 'card',
      title: isJar(pageId) ? 'A jar from Tom' : 'Tom\'s trip plan',
      // The trip plan is no jar: its foot says where it goes when it is put away.
      page, countText: isJar(pageId) ? jarCountText(state) : 'Page one of your notebook', index: [], earlier: null, later: null,
      // The key is taught here, on the card the game opens by itself: the trip plan at the start, then every jar.
      notebook: { ...turnTo(pageId, 'Notebook'), note: key ? keyLabel(key) : null }, keyHint,
    };
  }
  const found = foundNotes(state);
  const at = found.indexOf(pageId);
  const index: NoteIndexRow[] = NOTE_ORDER
    // Dad's line is listed only once it is a page: it is not one of the 27, so an empty line for it would be a lie.
    .filter((id) => id !== 'dads_line' || dadsLineFound(state))
    .map((id) => {
      const has = noteFound(state, id);
      const current = id === pageId;
      return {
        id, number: isJar(id) ? String(jarNumber(id)) : '', label: has ? noteOf(id).name : '', found: has, current,
        open: has && !current ? turnTo(id, noteOf(id).name) : null,
      };
    });
  return {
    id: 'notebook', mode: 'book', title: 'Notebook',
    page, countText: jarCountText(state), index,
    earlier: at > 0 ? turnTo(found[at - 1]!, 'Earlier') : null,
    later: at >= 0 && at < found.length - 1 ? turnTo(found[at + 1]!, 'Later') : null,
    notebook: null, keyHint,
  };
}

/**
 * The trip plan as it stands over the start of a new game: the card, with a Close that puts it away. It is no panel:
 * nothing pauses and the keys are the game's, and the first stroke or step puts it away (`Session.tripPlan`).
 */
export function buildTripPlanCard(state: GameState, keyBindings: KeyBindings): Extract<import('./types.ts').PanelModel, { id: 'notebook' }> {
  const card = buildNotebookPanel(state, { page: 'trip_plan', card: true }, keyBindings);
  return { ...card, close: { label: 'Close', intent: { type: 'dismiss_note' }, enabled: true, note: null } };
}

/** The note a crewmate reads when someone else finds a jar: who, which, and where to read it. The finder gets the card. */
export function jarFoundByOtherText(finder: string, bottleId: BottleId, found: number): string {
  return `${finder} found a jar from Tom: ${BOTTLES[bottleId].name} (${found} of ${JAR_COUNT}). It is in the notebook.`;
}

/** The finder's own note, when the card could not open (a conversation or a menu was in the way). */
export function jarFoundText(bottleId: BottleId, found: number): string {
  return `A jar from Tom: ${BOTTLES[bottleId].name} (${found} of ${JAR_COUNT}). It is in the notebook.`;
}
