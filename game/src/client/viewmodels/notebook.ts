/**
 * Tom's notebook: the note card and the book (LORE.md, BUILD.md section 7 and section 10's "Note card and notebook").
 *
 * A jar runs at most 130 words and is the player's teacher, so it is read whole, never in a toast:
 *
 * - **The card.** The moment a jar is found the notebook opens on it, as one page: which jar of the 27, where it was
 *   left, the heading, every paragraph. The trip plan is the card at the start of a new game, before the paddle.
 * - **The book.** On its key (K) the notebook opens on the newest note found, with every page found listed beside
 *   it and the count: "4 of 27". Pages not found yet are blank lines with their number, so the gap shows.
 *
 * Dad's line is a page once the crew holds Dad's tin (`dads_tin`, an item the items leg brings): until then it is
 * neither listed nor counted. It is never one of the 27.
 */
import { reunionNote, tripDay, tripDistance, tripLocation, visitedIslands, wildlife } from '../expedition.ts';
import type { Logbook } from '../expedition.ts';
import { BOTTLES, BOTTLE_IDS, JAR_HINTS, JAR_REACTIONS, NOTE_ORDER, noteOf } from '../../data/bottles.ts';
import type { NoteId } from '../../data/bottles.ts';
import { isPilotPage, PILOT_PAGES } from '../../data/pilot.ts';
import { arrivalWords } from './arrival.ts';
import type { ArrivalWords } from './arrival.ts';
import { recipeInputs } from '../../data/recipes.ts';
import { countAccessible, playerOf } from '../../sim/inventory.ts';
import { ITEMS, RECIPES } from '../../data/index.ts';
import type { BottleId, ItemId } from '../../data/index.ts';
import type { KeyBindings } from '../../settings/index.ts';
import type { GameState, PlayerId } from '../../sim/index.ts';
import { pinnedRecipesFor, recipePinToggle } from './pins.ts';
import { jarMilestone } from '../../sim/perks.ts';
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
  reaction?: string;
  fieldNote?: string;
  /** Bound key for the paint box beside the pilot's sketch. */
  paintKey?: string;
  milestone?: string;
  /** A drawing in the margin stays with the letter, independent of HUD pins. */
  recipe?: {
    name: string; item: ItemId; craftKey: string; pin?: ButtonModel;
    inputs: { itemId: ItemId; name: string; count: number }[];
  };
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
  /** In Places the current note is bookmarked until the player turns back. */
  openPlaces?: ButtonModel;
  openJournal?: ButtonModel;
  journal?: {
    mode: 'trip' | 'wildlife';
    turn: ButtonModel;
    stamps: (ArrivalWords & { jump: ButtonModel })[];
    numbers: { name: string; value: string }[];
    book: Logbook;
    reunion?: string;
    save: ButtonModel;
    location: string;
    shortcut: boolean;
  };
  place?: ArrivalWords;
  favourite?: ButtonModel;
  places?: ButtonModel[];
  placeBack?: ButtonModel;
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
  if (isPilotPage(id)) return state.flags[id] === true;
  return state.bottlesFound.includes(id);
}

/** Slip the pilot's pages inside the front cover only when found. */
function bookOrder(state: GameState): readonly NoteId[] {
  const pages = PILOT_PAGES.filter(id => noteFound(state, id));
  return pages.length ? ['trip_plan', ...pages, ...NOTE_ORDER.slice(1)] : NOTE_ORDER;
}

/** The pages found, in reading order. The trip plan is always the first. */
export function foundNotes(state: GameState): NoteId[] {
  return bookOrder(state).filter((id) => noteFound(state, id));
}

/** Open to the most recent find, even after leaving and returning. */
export function newestNote(state: GameState): NoteId {
  const last = state.lastPilotPage;
  if (last && last.jars === state.bottlesFound.length && isPilotPage(last.page) && noteFound(state, last.page)) return last.page;
  return state.bottlesFound.at(-1) ?? 'trip_plan';
}

const isJar = (id: NoteId): id is BottleId => id !== 'trip_plan' && id !== 'dads_line' && !isPilotPage(id);

/** A jar's number, 1 to 27. */
export const jarNumber = (id: BottleId): number => BOTTLE_IDS.indexOf(id) + 1;

/** One page, whole. */
export function notePage(id: NoteId): NotePageModel {
  const note = noteOf(id);
  const kicker = isPilotPage(id) ? '' : id === 'trip_plan' ? 'Before the paddle' : id === 'dads_line' ? note.place
    : `Jar ${jarNumber(id)} of ${JAR_COUNT} · ${note.place}`;
  return { id, kicker, heading: note.name, paragraphs: note.text.split('\n\n'),
    ...(id === 'trip_plan' && { fieldNote: 'Bail first. Aim for the lean-to and look for Tom’s jar on shore.' }),
    ...(isJar(id) && { reaction: JAR_REACTIONS[id], fieldNote: JAR_HINTS[id] }) };
}

/** "4 of 27 jars": the jars found, never the trip plan or Dad's line. */
export function jarCountText(state: GameState): string {
  return `${state.bottlesFound.length} of ${JAR_COUNT} jars`;
}

const turnTo = (page: NoteId, label: string): ButtonModel => ({ label, intent: { type: 'notebook_page', page }, enabled: true, note: null });

/** The notebook's panel: the card, or the book. A page not found (a stale state) falls back to the newest found. */
export function buildNotebookPanel(
  state: GameState, notebook: PanelState['notebook'], keyBindings: KeyBindings, playerId: PlayerId = 0, expedition?: Logbook,
): NotebookPanelBody & { title: string } {
  const wanted = notebook?.page ?? newestNote(state);
  const pageId = noteFound(state, wanted) ? wanted : newestNote(state);
  const card = notebook?.card === true;
  const key = keyBindings.notebook[0];
  const keyHint = key ? `${keyLabel(key)}: notebook` : '';
  const page = notePage(pageId);
  if (card && pageId === state.bottlesFound.at(-1)) page.milestone = jarMilestone(state.bottlesFound.length) ?? undefined;
  if (pageId === 'pilot_tin') {
    const builder = keyBindings.canoeBuilder[0];
    page.paintKey = builder ? keyLabel(builder) : '';
  }
  if (page.id === 'bottle_01') {
    const recipe = RECIPES.stone_knife;
    const key = keyBindings.craft[0];
    const player = playerOf(state, playerId);
    const have = (id: ItemId) => countAccessible(state, player, id);
    page.recipe = {
      name: recipe.name, item: recipe.output.itemId, craftKey: key ? keyLabel(key) : '',
      pin: state.tools.includes('stone_knife') ? undefined : recipePinToggle(pinnedRecipesFor(state, playerId), 'stone_knife').button,
      inputs: recipeInputs(recipe.id, have).map(({ itemId, count }) => ({
        itemId, count, name: itemId === 'driftwood' && !have(itemId) ? 'Any wood' : ITEMS[itemId].name,
      })),
    };
  }
  if (card) {
    return {
      id: 'notebook', mode: 'card',
      title: isJar(pageId) ? 'A jar from Tom' : pageId === 'trip_plan' ? 'Tom\'s trip plan' : page.heading,
      page, countText: isJar(pageId) ? jarCountText(state) : pageId === 'trip_plan' ? 'Page one of your notebook'
        : 'Filed in your notebook', index: [], earlier: null, later: null,
      // The key is taught here, on the card the game opens by itself: the trip plan at the start, then every jar.
      notebook: { ...turnTo(pageId, 'Notebook'), note: key ? keyLabel(key) : null }, keyHint,
    };
  }
  // Use the saved visit history, including landmarks and arrivals with the
  // automatic HUD turned off. Charting from afar is not a visit.
  const visits = (state.reachedPlaces ?? []).map(arrivalWords).filter((words): words is ArrivalWords => !!words).reverse();
  const place = visits.find(entry => entry.placeId === notebook?.placeId);
  const jump = (visit: ArrivalWords, label: string): ButtonModel => ({
    label, intent: { type: 'notebook_page', page: pageId, placeId: visit.placeId }, enabled: true, note: null,
  });
  const journalButton = (mode: 'trip' | 'wildlife'): ButtonModel => ({
    label: mode === 'trip' ? 'Our trip' : 'Field guide',
    intent: { type: 'notebook_page', page: pageId, journal: mode }, enabled: true, note: null,
  });
  if (notebook?.journal) {
    const book = expedition ?? { sightings: [], favourites: [], since: tripDay(state), fish: 0, temporary: true };
    const mode = notebook.journal;
    const nights = tripDay(state) - 1;
    const islands = visitedIslands(state);
    return {
      id: 'notebook', mode: 'book', title: mode === 'trip' ? 'Our trip' : 'Field guide', page, index: [],
      countText: mode === 'trip' ? 'Day ' + tripDay(state) : book.sightings.length + ' of ' + Object.keys(wildlife).length + ' species',
      journal: {
        mode, book, reunion: reunionNote(state), turn: journalButton(mode === 'trip' ? 'wildlife' : 'trip'),
        shortcut: !Object.values(keyBindings).flat().includes('KeyP'),
        location: tripLocation(state, playerId),
        stamps: visits.slice().reverse().map(visit => ({ ...visit, jump: jump(visit, visit.title) })),
        numbers: [
          { name: 'Paddled', value: tripDistance(state.statistics.distancePaddled) },
          { name: 'On foot', value: tripDistance(state.statistics.distanceWalked) },
          { name: nights === 1 ? 'Night out' : 'Nights out', value: String(nights) },
          { name: islands === 1 ? 'Island visited' : 'Islands visited', value: String(islands) },
          { name: 'Fish caught', value: String(book.fish) },
          { name: 'Jars found', value: String(state.bottlesFound.length) },
        ],
        save: { label: 'Save postcard', intent: { type: 'save_postcard' }, enabled: true, note: null },
      },
      placeBack: turnTo(pageId, 'Notes'), earlier: null, later: null, notebook: null, keyHint,
    };
  }
  if (place) {
    return {
      id: 'notebook', mode: 'book', title: 'Notebook', page, index: [],
      countText: visits.length === 1 ? '1 place visited' : `${visits.length} places visited`,
      favourite: {
        label: expedition?.favourites.includes(place.placeId) ? 'Remove favourite' : 'Mark favourite',
        intent: { type: 'favourite_place', placeId: place.placeId }, enabled: true, note: null,
      },
      openJournal: journalButton('trip'), place, places: visits.map(visit => jump(visit, visit.title)), placeBack: turnTo(pageId, 'Notes'),
      earlier: null, later: null, notebook: null, keyHint,
    };
  }
  const found = foundNotes(state);
  const at = found.indexOf(pageId);
  const index: NoteIndexRow[] = bookOrder(state)
    // Dad's line is listed only once it is a page: it is not one of the 27, so an empty line for it would be a lie.
    .filter((id) => id !== 'dads_line' || dadsLineFound(state))
    .map((id) => {
      const has = noteFound(state, id);
      const current = id === pageId;
      return {
        id, number: isJar(id) ? String(jarNumber(id)) : '', label: has ? id === 'dads_line' ? 'Dad’s letter' : noteOf(id).name : '', found: has, current,
        open: has && !current ? turnTo(id, noteOf(id).name) : null,
      };
    });
  return {
    id: 'notebook', mode: 'book', title: 'Notebook',
    page, countText: jarCountText(state), index,
    openJournal: journalButton('trip'),
    openPlaces: visits.length ? jump(visits[0], 'Places') : undefined,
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
