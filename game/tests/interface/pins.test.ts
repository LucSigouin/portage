/**
 * Pins on the page, without a DOM (Round 7): the pin on each recipe's and each canoe piece's row, and the cards at
 * the foot of the field notes, whole or folded to a line.
 */
import { describe, expect, it } from 'vitest';
import { buildCanoeBuilderPanel, buildCraftingPanel, buildHudModel } from '../../src/client/viewmodels/index.ts';
import type { PanelModel } from '../../src/client/viewmodels/index.ts';
import { collectText } from '../../src/interface/dom.ts';
import type { ViewNode } from '../../src/interface/dom.ts';
import { pinsFolded } from '../../src/interface/pins.ts';
import { notesView, panelView } from '../../src/interface/views.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { addPlayer, dispatch } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import { build, give, newGame } from '../support.ts';

const settings = createDefaultSettings();
const frame = { title: 'Panel', close: { label: 'Close', intent: { type: 'close_panel' as const }, enabled: true, note: null } };

function all(nodes: ViewNode[], into: ViewNode[] = []): ViewNode[] {
  for (const node of nodes) {
    into.push(node);
    all(node.children, into);
  }
  return into;
}
const withClass = (nodes: ViewNode[], name: string): ViewNode[] => all(nodes).filter((node) => node.classes.split(' ').includes(name));
const pinButtons = (nodes: ViewNode[]): ViewNode[] => withClass(nodes, 'iw-pin-btn');
const labelled = (nodes: ViewNode[], label: string): ViewNode | undefined => pinButtons(nodes).find((node) => node.attributes['aria-label'] === label);

const craftingPage = (state: GameState, playerId = 0): ViewNode[] =>
  panelView({ ...frame, ...buildCraftingPanel(state, playerId) } as PanelModel);
const builderPage = (state: GameState, playerId = 0): ViewNode[] =>
  panelView({ ...frame, ...buildCanoeBuilderPanel(state, playerId) } as PanelModel);
const notes = (state: GameState, playerId = 0): ViewNode[] => notesView(buildHudModel(state, settings, 0, playerId));

describe('the pin on a row', () => {
  it('is on every recipe under C: empty, then filled once pinned, and a press sends the other way', () => {
    const state = newGame();
    const rows = buildCraftingPanel(state).stations.flatMap((station) => station.recipes);
    expect(rows.length).toBeGreaterThan(0);
    expect(pinButtons(craftingPage(state))).toHaveLength(rows.filter((row) => row.known).length);
    const before = labelled(craftingPage(state), 'Pin Rope')!;
    expect(before.tag).toBe('button');
    expect(before.attributes['aria-pressed']).toBe('false');
    expect(before.intent).toEqual({ type: 'command', command: { type: 'pin_recipe', recipeId: 'rope', pinned: true } });
    dispatch(state, { type: 'pin_recipe', recipeId: 'rope', pinned: true });
    const after = labelled(craftingPage(state), 'Unpin Rope')!;
    expect(after.attributes['aria-pressed']).toBe('true');
    expect(after.intent).toEqual({ type: 'command', command: { type: 'pin_recipe', recipeId: 'rope', pinned: false } });
    expect(labelled(craftingPage(state), 'Pin Rope')).toBeUndefined();
  });

  it('is one player\'s own on a recipe: a crewmate\'s row stays empty', () => {
    const state = newGame();
    const mate = addPlayer(state)!;
    dispatch(state, { type: 'pin_recipe', recipeId: 'rope', pinned: true });
    expect(labelled(craftingPage(state, mate.id), 'Pin Rope')).toBeDefined();
  });

  it('is on the next hull and on every piece not built yet in the builder, and is the crew\'s', () => {
    const state = newGame();
    const mate = addPlayer(state)!;
    build(state, 'cargo_rack');
    const panel = buildCanoeBuilderPanel(state);
    const open = panel.attachments.filter((row) => !row.built);
    expect(panel.attachments.find((row) => row.id === 'cargo_rack')).toMatchObject({ built: true, pin: null });
    expect(pinButtons(builderPage(state))).toHaveLength(open.length + 1);
    expect(labelled(builderPage(state), 'Pin Patched canoe')!.intent)
      .toEqual({ type: 'command', command: { type: 'pin_build', piece: 'patched_canoe', pinned: true } });
    dispatch(state, { type: 'pin_build', piece: 'canopy', pinned: true }, mate.id);
    // Pinned by the crewmate: filled on this player's row too, and this player may take it down.
    const mine = labelled(builderPage(state, 0), 'Unpin Canopy')!;
    expect(mine.attributes['aria-pressed']).toBe('true');
    expect(mine.intent).toEqual({ type: 'command', command: { type: 'pin_build', piece: 'canopy', pinned: false } });
  });
});

describe('the pin cards on the field notes', () => {
  it('are not there with nothing pinned', () => {
    expect(withClass(notes(newGame()), 'iw-pins')).toHaveLength(0);
  });

  it('write the name, have and need a line, and what else is missing', () => {
    const state = newGame();
    state.players[0]!.backpack = [];
    state.tools = state.tools.filter((toolId) => toolId !== 'stone_knife');
    give(state, 'driftwood', 1);
    dispatch(state, { type: 'pin_recipe', recipeId: 'hatchet', pinned: true });
    const cards = withClass(notes(state), 'iw-pin');
    expect(cards).toHaveLength(1);
    expect(cards[0]!.classes).not.toContain('iw-pin-folded');
    const text = collectText(cards);
    expect(text).toContain('Hatchet');
    expect(text).toMatch(/Driftwood\s+1 \/ 1/);
    expect(text).toMatch(/Rope\s+0 \/ 1/);
    expect(text).toContain('Needs a stone knife.');
    expect(withClass(cards, 'iw-ready')).toHaveLength(0);
  });

  it('show a tick and the word when everything is there', () => {
    const state = newGame();
    give(state, 'fiber', 3);
    dispatch(state, { type: 'pin_recipe', recipeId: 'rope', pinned: true });
    const cards = withClass(notes(state), 'iw-pin');
    expect(withClass(cards, 'iw-ready')).toHaveLength(1);
    expect(collectText(cards)).toContain('ready');
  });

  it('fold to one line each when quests and pins are more than three', () => {
    expect(pinsFolded(1, 2)).toBe(false);
    expect(pinsFolded(3, 1)).toBe(true);
    expect(pinsFolded(1, 3)).toBe(true);
    const state = newGame();
    state.players[0]!.backpack = [];
    for (const recipeId of ['rope', 'pitch', 'charcoal'] as const) dispatch(state, { type: 'pin_recipe', recipeId, pinned: true });
    const folded = withClass(notes(state), 'iw-pin-folded');
    expect(folded).toHaveLength(3);
    // One line: no list of ingredients, the name and what is short.
    expect(withClass(folded, 'iw-objectives')).toHaveLength(0);
    expect(collectText([folded[0]!])).toMatch(/Rope\s+Needs 3 cattail fiber/);
    dispatch(state, { type: 'pin_recipe', recipeId: 'charcoal', pinned: false });
    expect(withClass(notes(state), 'iw-pin-folded')).toHaveLength(0);
    expect(withClass(notes(state), 'iw-pin')).toHaveLength(2);
  });

  it('show the crew\'s canoe piece to a crewmate who did not pin it', () => {
    const state = newGame();
    const mate = addPlayer(state)!;
    dispatch(state, { type: 'pin_build', piece: 'cargo_rack', pinned: true });
    const text = collectText(withClass(notes(state, mate.id), 'iw-pin'));
    expect(text).toContain('Cargo rack');
    expect(text).toContain('Pinned by');
  });
});
