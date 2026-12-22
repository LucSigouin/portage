/**
 * Pins on the page, without a DOM (Round 7): the pin on each recipe's and each canoe piece's row, and the cards at
 * the foot of the field notes, whole or folded to a line.
 */
import { describe, expect, it } from 'vitest';
import { buildCanoeBuilderPanel, buildCraftingPanel, buildHudModel } from '../../src/client/viewmodels/index.ts';
import type { UpgradePreview } from '../../src/client/panels.ts';
import type { PanelModel } from '../../src/client/viewmodels/index.ts';
import { collectText } from '../../src/interface/dom.ts';
import type { ViewNode } from '../../src/interface/dom.ts';
import { pinsFolded } from '../../src/interface/pins.ts';
import { notesView, panelView } from '../../src/interface/views.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { addPlayer, dispatch } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import { build, give, newGame, teleport } from '../support.ts';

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
// The list shows all rows together. The illustrated view shows only its selected piece.
const builderPage = (state: GameState, playerId = 0, guide: UpgradePreview = { id: 'hull-1', view: 'list' }): ViewNode[] => {
  const panel = buildCanoeBuilderPanel(state, playerId, 'builder', undefined, undefined, undefined, guide);
  return panelView({ ...frame, ...panel } as PanelModel);
};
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

  it('retires a finished tool from the notes but still lets its maker unpin it in Craft', () => {
    const state = newGame();
    give(state, 'stone', 2);
    give(state, 'driftwood', 1);
    give(state, 'fiber', 5);
    for (const recipeId of ['rope', 'stone_knife'] as const) {
      dispatch(state, { type: 'pin_recipe', recipeId, pinned: true });
    }
    expect(withClass(notes(state), 'iw-pin')).toHaveLength(2);
    expect(dispatch(state, { type: 'craft', recipeId: 'stone_knife' }).ok).toBe(true);
    expect(dispatch(state, { type: 'craft', recipeId: 'rope' }).ok).toBe(true);
    expect(withClass(notes(state), 'iw-pin').map((card) => card.attributes['data-pin'])).toEqual(['recipe:rope']);
    const unpin = { type: 'pin_recipe', recipeId: 'stone_knife', pinned: false } as const;
    expect(labelled(craftingPage(state), 'Unpin Stone knife')?.intent).toEqual({ type: 'command', command: unpin });
    expect(dispatch(state, unpin).ok).toBe(true);
    expect(labelled(craftingPage(state), 'Unpin Stone knife')).toBeUndefined();
    expect(labelled(craftingPage(state), 'Pin Stone knife')).toBeUndefined();
    expect(labelled(craftingPage(state), 'Unpin Rope')).toBeDefined();
  });

  it('is one player\'s own on a recipe: a crewmate\'s row stays empty', () => {
    const state = newGame();
    const mate = addPlayer(state)!;
    dispatch(state, { type: 'pin_recipe', recipeId: 'rope', pinned: true });
    expect(labelled(craftingPage(state, mate.id), 'Pin Rope')).toBeDefined();
  });

  it('is on the next hull and every unbuilt piece the crew has discovered', () => {
    const state = newGame();
    const mate = addPlayer(state)!;
    build(state, 'cargo_rack');
    const panel = buildCanoeBuilderPanel(state);
    const open = panel.attachments.filter(row => !row.built && row.id !== 'flag' && row.id !== 'figurehead');
    expect(labelled(builderPage(state), 'Pin Flag')).toBeUndefined();
    expect(labelled(builderPage(state), 'Pin Figurehead')).toBeUndefined();
    expect(labelled(builderPage(state, 0, { id: 'flag', view: 'on' }), 'Pin Flag')).toBeUndefined();
    give(state, 'signal_flag');
    expect(labelled(builderPage(state), 'Pin Flag')).toBeDefined();
    expect(labelled(builderPage(state, 0, { id: 'flag', view: 'on' }), 'Pin Flag')).toBeDefined();
    delete state.keyItems.signal_flag;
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
  it('uses one space beside the gum count for a clue or a bearing and keeps folded cards short', () => {
    const state = newGame(62148);
    teleport(state, 'supper_rock', 54.88, 715);
    give(state, 'driftwood', 1);
    dispatch(state, { type: 'pin_recipe', recipeId: 'pitch', pinned: true });
    const hints = () => withClass(notes(state), 'iw-pin-source').map(node => collectText([node]).trim());
    expect(hints()).toEqual(['Try the woods']);
    teleport(state, 'supper_rock', 69.92, 715);
    expect(hints()).toEqual(['19 m E']);
    teleport(state, 'supper_rock', 54.88, 715);
    for (const recipeId of ['rope', 'stone_knife'] as const) dispatch(state, { type: 'pin_recipe', recipeId, pinned: true });
    const folded = withClass(notes(state), 'iw-pin-folded');
    expect(folded).toHaveLength(3);
    expect(collectText(folded)).not.toContain('Try the woods');
    expect(hints()).toEqual([]);
  });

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
