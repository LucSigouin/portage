/**
 * The pin cards (Round 7): have and need for each ingredient, a missing tool or station in plain words, a clear
 * "ready", who pinned a crew's canoe piece, and what a canoe piece counts when the player is up the beach.
 */
import { describe, expect, it } from 'vitest';
import { NODES_BY_ID, NODES_BY_ISLAND } from '../../src/data/index.ts';
import { wildNodesOn } from '../../src/sim/gathering.ts';
import { addPlayer, dispatch, setPlayerName } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import { buildPinCards } from '../../src/client/viewmodels/pins.ts';
import { buildHudModel } from '../../src/client/viewmodels/index.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { createRig } from '../net/rig.ts';
import { give, newGame, standOn, teleport, teleportToCamp } from '../support.ts';

const pin = (state: GameState, recipeId: 'rope' | 'pitch' | 'hatchet' | 'charcoal' | 'stone_knife', playerId = 0) =>
  dispatch(state, { type: 'pin_recipe', recipeId, pinned: true }, playerId);

describe('nearby supplies on the field notes', () => {
  it('gives a clue at Supper Rock, then the real spruce pin, then neither once there is enough gum', () => {
    const state = newGame(62148);
    teleport(state, 'supper_rock', 54.88, 715);
    pin(state, 'pitch');
    const gum = () => buildPinCards(state)[0].lines.find(line => line.name === 'Spruce gum')!;
    expect(gum().clue).toBe('Try the woods');
    expect(gum().source).toBeUndefined();
    // A placed spruce comes into reach of the pin before the closer wild trees do.
    teleport(state, 'supper_rock', 60, 715);
    expect(gum().clue).toBeUndefined();
    expect(gum().source?.nodeId).toBe('supper_rock.spruce.1');
    teleport(state, 'supper_rock', 69.92, 715);
    expect(gum().clue).toBeUndefined();
    expect(gum().source).toEqual({ nodeId: 'supper_rock.scatter.16', bearing: '19 m E' });
    teleport(state, 'supper_rock', 87.96, 712.60);
    expect(gum().source?.bearing).toBe('Here');
    expect(dispatch(state, { type: 'scavenge' }).ok).toBe(true);
    teleport(state, 'supper_rock', 54.88, 715);
    expect(gum().done).toBe(true);
    expect(gum().source).toBeUndefined();
    expect(gum().clue).toBeUndefined();
  });

  it('checks the selected tool, cooldowns, leftovers and travel mode before suggesting the woods', () => {
    const state = newGame();
    teleport(state, 'supper_rock', 54.88, 715);
    pin(state, 'pitch');
    pin(state, 'charcoal');
    const clues = () => buildPinCards(state).flatMap(card => card.lines.filter(line => line.clue).map(line => line.name));
    expect(clues()).toEqual(['Spruce gum']);
    give(state, 'hatchet');
    state.players[0].selectedTool = 'hatchet';
    expect(clues()).toEqual(['Log']);
    state.players[0].mode = 'canoe';
    expect(clues()).toEqual([]);
    state.players[0].mode = 'foot';
    state.players[0].selectedTool = null;
    for (const { definition } of wildNodesOn('supper_rock')) {
      state.nodes[definition.id] = { readyAt: definition.actions.map(() => state.time + 60), leftover: [] };
    }
    expect(clues()).toEqual([]);
    state.nodes['supper_rock.scatter.16'].leftover.push({ itemId: 'spruce_gum', count: 1 });
    expect(clues()).toEqual([]);
  });

  it('only suggests the woods for a pinned hull when the crew can peel bark', () => {
    const state = newGame();
    standOn(state, 'home_knoll');
    dispatch(state, { type: 'pin_build', piece: 'patched_canoe', pinned: true });
    const bark = () => buildPinCards(state)[0].lines.find(line => line.name === 'Birch bark')!;
    expect(bark().clue).toBeUndefined();
    give(state, 'stone_knife');
    expect(bark().clue).toBe('Try the woods');
    expect(bark().source).toBeUndefined();
  });

  it('guides a walker at the clay bank to real stone and clears the pin after gathering', () => {
    const state = newGame();
    standOn(state, 'home_knoll');
    const player = state.players[0];
    Object.assign(player.position, { x: -239.67, z: 1355.39 });
    player.backpack = [];
    pin(state, 'stone_knife');
    const stone = () => buildPinCards(state)[0].lines.find(line => line.name === 'Stone')!;
    const outcrops = NODES_BY_ISLAND.home_knoll.filter(node => node.typeId === 'stone_outcrop');
    const source = stone().source!;
    expect(outcrops.map(node => node.id)).toContain(source.nodeId);
    expect(source.bearing).toBe('25 m SW');
    expect(stone().clue).toBeUndefined();
    for (const node of outcrops) state.nodes[node.id] = { readyAt: [state.time + 100], leftover: [] };
    expect(stone().source).toBeUndefined();
    expect(stone().clue).toBe('Try a boulder');
    state.nodes[source.nodeId].leftover.push({ itemId: 'stone', count: 1 });
    expect(stone().source).toEqual(source);
    expect(stone().clue).toBeUndefined();
    give(state, 'stone', 2);
    expect(stone().source).toBeUndefined();
    expect(stone().clue).toBeUndefined();
  });

  it('points at a nearby wild spruce instead of sending the player across First Fire', () => {
    const state = newGame();
    standOn(state, 'home_knoll');
    const player = state.players[0];
    Object.assign(player.position, { x: -269, z: 1342 });
    player.backpack = [];
    pin(state, 'pitch');
    const gum = () => buildPinCards(state)[0].lines.find(line => line.name === 'Spruce gum')!.source;
    const tree = NODES_BY_ID[gum()!.nodeId];
    expect(tree.name).toBe('Spruce');
    expect(Math.hypot(tree.position.x + 269, tree.position.z - 1342)).toBeLessThan(23);
    expect(tree.id).toMatch(/\.(scatter|dressing)\./);
    state.nodes[tree.id] = { readyAt: [state.time + 50, state.time + 50], leftover: [] };
    expect(gum()?.nodeId).not.toBe(tree.id);
  });

  it('keeps the boulder pin outside the named clearing, then clears it on collection', () => {
    const state = newGame();
    standOn(state, 'home_knoll');
    const player = state.players[0];
    Object.assign(player.position, { x: -253.73, z: 1294.24 });
    player.islandId = null;
    player.backpack = [];
    pin(state, 'stone_knife');
    const stone = () => buildPinCards(state)[0].lines.find(line => line.name === 'Stone')!.source;
    expect(stone()?.nodeId).toBe('home_knoll.scatter.106');
    expect(dispatch(state, { type: 'scavenge' }).ok).toBe(true);
    expect(stone()).toBeUndefined();
  });

  it('follows the selected spruce action and the individual player’s pin', () => {
    const state = newGame(6, { crew: 2 });
    standOn(state, 'home_knoll');
    const tree = NODES_BY_ISLAND.home_knoll.find(node => node.typeId === 'spruce')!;
    Object.assign(state.players[0].position, tree.position);
    state.players[0].backpack = [];
    give(state, 'hatchet');
    pin(state, 'pitch');
    const gum = () => buildPinCards(state)[0].lines.find(line => line.name === 'Spruce gum')!;
    expect(gum().source).toEqual({ nodeId: tree.id, bearing: 'Here' });
    expect(buildPinCards(state, 1)).toEqual([]);
    state.players[0].selectedTool = 'hatchet';
    expect(gum().source).toBeUndefined();
    state.players[0].selectedTool = null;
    state.nodes[tree.id] = { readyAt: [0, 0], leftover: [{ itemId: 'log', count: 1 }] };
    expect(gum().source?.nodeId).not.toBe(tree.id);
  });

  it('never promises a locked crate or a chance drop on a shared canoe pin', () => {
    const state = newGame();
    standOn(state, 'cabin_roofs');
    const crate = NODES_BY_ISLAND.cabin_roofs.find(node => node.typeId === 'crate')!;
    Object.assign(state.players[0].position, crate.position);
    state.players[0].backpack = [];
    state.canoe.cargo = [];
    dispatch(state, { type: 'pin_build', piece: 'cargo_rack', pinned: true });
    const line = (item: string) => buildPinCards(state)[0].lines.find(line => line.name === item)!;
    expect(line('Nails').source?.nodeId).not.toBe(crate.id);
    expect(line('Nails').clue).toBeUndefined();
    give(state, 'pry_bar');
    expect(line('Nails').source).toEqual({ nodeId: crate.id, bearing: 'Here' });
    expect(line('Rope').source?.nodeId).not.toBe(crate.id);
    expect(line('Rope').clue).toBeUndefined();
  });
});

describe('a pinned recipe\'s card', () => {
  it('says what the player has and what the recipe needs, line by line', () => {
    const state = newGame();
    state.players[0]!.backpack = [];
    give(state, 'fiber', 2);
    pin(state, 'rope');
    const [card] = buildPinCards(state);
    expect(card).toMatchObject({
      key: 'recipe:rope', kind: 'recipe', name: 'Rope', ready: false, by: null, notes: [], short: 'Needs 1 cattail fiber',
      unpin: { type: 'pin_recipe', recipeId: 'rope', pinned: false },
    });
    expect(card!.lines).toEqual([{ name: 'Cattail fiber', have: 2, need: 3, progressText: '2 / 3', done: false }]);
  });

  it('is ready when everything is there, and writes more than enough as it is', () => {
    const state = newGame();
    state.players[0]!.backpack = [];
    give(state, 'fiber', 7);
    pin(state, 'rope');
    const [card] = buildPinCards(state);
    expect(card).toMatchObject({ ready: true, short: 'Ready', notes: [] });
    expect(card!.lines[0]).toMatchObject({ progressText: '7 / 3', done: true });
  });

  it('names a missing tool and a missing station in plain words, and is not ready with the materials alone', () => {
    const state = newGame();
    state.players[0]!.backpack = [];
    state.tools = state.tools.filter((toolId) => toolId !== 'stone_knife');
    for (const itemId of ['hatchet_head', 'driftwood', 'rope'] as const) give(state, itemId, 1);
    pin(state, 'hatchet');
    expect(buildPinCards(state)[0]).toMatchObject({ ready: false, notes: ['Needs a stone knife.'], short: 'Needs a stone knife' });
    give(state, 'stone_knife');
    expect(buildPinCards(state)[0]).toMatchObject({ ready: true, notes: [] });

    // Pitch is made at a fire: away from one the card says so, at a camp's fire it does not.
    const away = newGame();
    away.players[0]!.backpack = [];
    give(away, 'spruce_gum', 2);
    give(away, 'driftwood', 1);
    standOn(away, 'cabin_roofs');
    away.players[0]!.position.x += 400;
    pin(away, 'pitch');
    expect(buildPinCards(away)[0]).toMatchObject({ ready: false, notes: ['Needs a fire.'] });
    teleportToCamp(away, 'home_knoll');
    expect(buildPinCards(away)[0]).toMatchObject({ ready: true, notes: [] });
  });

  it('hides shared belt tools on both HUDs while keeping private recipes and crew builds', () => {
    const rig = createRig({ game: newGame() });
    const guest = rig.join('Sam');
    expect(rig.settle()).toBe(true);
    guest.link.sendCommand({ type: 'pin_build', piece: 'cargo_rack', pinned: true });
    guest.link.sendCommand({ type: 'pin_recipe', recipeId: 'pitch', pinned: true });
    guest.link.sendCommand({ type: 'pin_recipe', recipeId: 'hatchet', pinned: true });
    pin(rig.game, 'rope');
    pin(rig.game, 'hatchet');
    rig.run(0.5);
    expect(rig.settle()).toBe(true);
    const hostPins = () => buildPinCards(rig.game).map((card) => card.key);
    const guestPins = () => buildPinCards(guest.link.truth!, 1).map((card) => card.key);
    expect(hostPins()).toContain('recipe:hatchet');
    expect(guestPins()).toContain('recipe:hatchet');
    give(rig.game, 'hatchet');
    expect(rig.settle()).toBe(true);
    expect(hostPins()).toEqual(['build:cargo_rack', 'recipe:rope']);
    expect(guestPins()).toEqual(['build:cargo_rack', 'recipe:pitch']);
    for (const recipeId of ['rope', 'charcoal'] as const) {
      guest.link.sendCommand({ type: 'pin_recipe', recipeId, pinned: true });
    }
    rig.run(0.5);
    expect(rig.settle()).toBe(true);
    expect(guestPins()).toEqual(['build:cargo_rack', 'recipe:pitch', 'recipe:rope', 'recipe:charcoal']);
    expect(hostPins()).toEqual(['build:cargo_rack', 'recipe:rope']);
  });

  it('is on the HUD of the one who pinned it, and on nobody else\'s', () => {
    const state = newGame();
    const mate = addPlayer(state)!;
    pin(state, 'rope', mate.id);
    const settings = createDefaultSettings();
    expect(buildHudModel(state, settings, 0, mate.id).pins.map((card) => card.key)).toEqual(['recipe:rope']);
    expect(buildHudModel(state, settings, 0, 0).pins).toEqual([]);
  });
});

describe('a pinned canoe piece\'s card', () => {
  it('counts the backpack and the cargo, also up the beach where the cargo is out of reach', () => {
    const state = newGame();
    state.players[0]!.backpack = [];
    state.canoe.cargo = [];
    state.canoe.hullTier = 2;
    give(state, 'hammer');
    give(state, 'plank', 1);
    give(state, 'plank', 2, 'cargo');
    dispatch(state, { type: 'pin_build', piece: 'cargo_rack', pinned: true });
    standOn(state, 'cabin_roofs');
    state.players[0]!.position.x += 400;
    const [card] = buildPinCards(state);
    expect(card).toMatchObject({ key: 'build:cargo_rack', kind: 'build', name: 'Cargo rack', ready: false, by: null });
    expect(card!.lines.find((line) => line.name === 'Plank')).toEqual({ name: 'Plank', have: 3, need: 4, progressText: '3 / 4', done: false });
    expect(card!.short).toBe('Needs 1 plank, 2 rope, 2 nails');
  });

  it('names the tool, the hull and the piece that must come first', () => {
    const state = newGame();
    state.tools = state.tools.filter((toolId) => toolId !== 'hammer');
    dispatch(state, { type: 'pin_build', piece: 'plank_chest', pinned: true });
    dispatch(state, { type: 'pin_build', piece: 'ribbed_canoe', pinned: true });
    const [chest, hull] = buildPinCards(state);
    expect(chest!.notes).toContain('Needs the cargo rack first.');
    expect(chest!.notes).toContain('Needs a hammer.');
    expect(hull).toMatchObject({ name: 'Ribbed canoe', notes: ['Needs a hammer.', 'Needs the patched canoe first.'] });
  });

  it('shows on every crewmate\'s HUD, before their own recipes, and says who pinned it', () => {
    const state = newGame();
    const mate = addPlayer(state)!;
    setPlayerName(state, mate.id, 'Wren');
    dispatch(state, { type: 'pin_build', piece: 'cargo_rack', pinned: true }, mate.id);
    pin(state, 'rope');
    const settings = createDefaultSettings();
    expect(buildHudModel(state, settings, 0, 0).pins.map((card) => [card.key, card.by])).toEqual([['build:cargo_rack', 'Pinned by Wren'], ['recipe:rope', null]]);
    expect(buildHudModel(state, settings, 0, mate.id).pins.map((card) => card.key)).toEqual(['build:cargo_rack']);
  });
});

describe('quest items on build pins', () => {
  it('counts the radio crystal and gifts even though they live outside cargo', () => {
    const state = newGame();
    for (const [piece, item] of [['radio', 'radio_crystal'], ['flag', 'signal_flag'], ['figurehead', 'carved_figurehead']] as const) {
      give(state, item);
      expect(dispatch(state, { type: 'pin_build', piece, pinned: true }).ok).toBe(true);
      const lines = buildPinCards(state).at(-1)!.lines;
      expect(lines.filter(line => line.done)).toHaveLength(1);
    }
  });

  it('keeps locked cosmetics off the HUD, including old pins and direct commands', () => {
    const state = newGame();
    state.pinnedBuilds = [{ piece: 'flag', by: 0 }, { piece: 'figurehead', by: 0 }];
    expect(buildPinCards(state)).toEqual([]);
    expect(dispatch(state, { type: 'pin_build', piece: 'figurehead', pinned: true }).ok).toBe(false);
    dispatch(state, { type: 'pin_build', piece: 'patched_canoe', pinned: true });
    expect(state.pinnedBuilds).toEqual([{ piece: 'patched_canoe', by: 0 }]);
  });
});
