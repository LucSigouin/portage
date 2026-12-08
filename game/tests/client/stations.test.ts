/**
 * The boat's menu and the stations on screen (Luc's list, Round 3; wave B, 2026-12-08):
 *
 * - B opens one panel: the canoe builder alone since wave B. The firebox, the workbench, the smoker and the forge
 *   left the canoe: made by hand, set down on the ground, each with its own menu on a card of C, as a camp's are.
 * - A crafting list never shows a recipe whose station is out of reach. One that only lacks materials stays.
 */
import { describe, expect, it } from 'vitest';
import {
  boatOpensOn, buildCanoeBuilderPanel, buildCraftingPanel, buildInterfaceModel,
} from '../../src/client/viewmodels/index.ts';
import type { PanelModel } from '../../src/client/viewmodels/index.ts';
import { createPanelState, reducePanels } from '../../src/client/panels.ts';
import type { BoatTabId, PanelState } from '../../src/client/panels.ts';
import { Session } from '../../src/client/session.ts';
import type { SessionSignal } from '../../src/client/session.ts';
import { ATTACHMENT_IDS, ISLANDS_BY_ID, PLACEABLE_IDS, QUEST_LIST, RECIPES, RECIPE_IDS } from '../../src/data/index.ts';
import type { AttachmentId, PlaceableId, QuestId, StationId } from '../../src/data/index.ts';
import { collectText } from '../../src/interface/dom.ts';
import type { ViewNode } from '../../src/interface/dom.ts';
import { BUILDER_ICON, STATION_ICONS, STATION_ICON_IDS, stationIcon } from '../../src/interface/stationicons.ts';
import { panelView } from '../../src/interface/views.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { addPlayer, dispatch, islandAt } from '../../src/sim/index.ts';
import type { GameState, PlayerState } from '../../src/sim/index.ts';
import { FakeStorage, build, floatCanoeAt, give, newGame, standOn, teleport, teleportToCamp } from '../support.ts';
import { craftMenus, craftRows, craftingPanel } from './craftmenus.ts';
import { standingBeside } from '../ashore-support.ts';

// The project has no Node types, and Vite hands a test an emptied stylesheet: read the file itself, as icons.test.ts does.
const fileSystemModule = 'node:fs';
const { readFileSync } = await import(/* @vite-ignore */ fileSystemModule) as { readFileSync: (path: URL, encoding: 'utf8') => string };
const stationsCss = readFileSync(new URL('../../src/interface/stations.css', import.meta.url), 'utf8');

const MID_LAKE = { x: -40, z: 1085 };
const CLOSE = { label: 'Close', intent: { type: 'close_panel' as const }, enabled: true, note: null };
/** The four camp things that are stations, with the station each is. */
const STATION_THINGS: [PlaceableId, StationId][] = [['firebox', 'fire'], ['workbench', 'bench'], ['smoker', 'smoker'], ['forge', 'forge']];

/** A ribbed canoe on open water with these parts built, player 0 aboard, the crew carrying all six camp things. */
function afloat(...attachmentIds: AttachmentId[]): GameState {
  const state = newGame();
  state.canoe.hullTier = 2;
  build(state, ...attachmentIds);
  for (const kind of PLACEABLE_IDS) state.keyItems[kind] = 1;
  floatCanoeAt(state, MID_LAKE.x, MID_LAKE.z);
  return state;
}

/** On Cabin Roofs (no camp), on foot, with these camp things set down beside player 0. */
function besideThings(...kinds: PlaceableId[]): GameState {
  const state = newGame();
  standOn(state, 'cabin_roofs');
  standingBeside(state, kinds);
  return state;
}

/** Puts a player on foot beside player 0. */
function besideHost(state: GameState, player: PlayerState): void {
  const host = state.players[0];
  Object.assign(player, { mode: 'foot', seat: null, islandId: host.islandId, position: { ...host.position, x: host.position.x - 0.5 } });
}

/** A game where every main quest before `questId` is done and `questId` has been given. */
function atQuest(state: GameState, questId: QuestId): GameState {
  for (const quest of QUEST_LIST) {
    if (quest.kind !== 'main') continue;
    if (quest.id === questId) {
      state.quests[quest.id].status = 'active';
      break;
    }
    state.quests[quest.id].status = 'completed';
  }
  return state;
}

const craftingIds = (state: GameState, playerId = 0): string[] =>
  buildCraftingPanel(state, playerId).stations.flatMap((station) => station.recipes).map((recipe) => recipe.recipeId);

const recipesOf = (stationId: StationId): string[] => RECIPE_IDS.filter((recipeId) => RECIPES[recipeId].station === stationId);

/** The hand recipes listed with only the stone knife on the belt: the six camp things wait for the hammer and saw. */
const knifeHands = (): string[] => recipesOf('hands').filter((recipeId) => RECIPES[recipeId].tools.every((toolId) => toolId === 'stone_knife'));

/** Every recipe on every menu the player can open where they stand: C, a camp's cards, the boat's stations (Round 4). */
const menuIds = (state: GameState, playerId = 0): string[] => craftRows(state, playerId).map((recipe) => recipe.recipeId);

const tabsOf = (state: GameState, playerId = 0, tab: BoatTabId = 'builder'): string[] =>
  buildCanoeBuilderPanel(state, playerId, tab).tabs.map((entry) => entry.tab);

/** The boat's panel as the whole interface model gives it, opened the way the session opens it. */
function boatPanel(state: GameState, playerId = 0, panels?: PanelState): Extract<PanelModel, { id: 'canoe_builder' }> {
  const opened = panels ?? reducePanels(createPanelState('game'), { type: 'open', panel: 'canoe_builder' },
    { canoeBeached: state.canoe.beached, boatOpensOn: boatOpensOn(state, playerId) }).state;
  const model = buildInterfaceModel({
    panels: opened, settings: createDefaultSettings(), game: state, playerId, paused: false, cameraYaw: 0, toasts: [], slots: [],
    latestSlot: null, currentSlot: null, now: 0, capture: null, bindingNotice: '', progressText: '', debug: null,
  });
  if (model.panel?.id !== 'canoe_builder') throw new Error('expected the boat\'s panel');
  return model.panel;
}

const find = (nodes: ViewNode[], test: (node: ViewNode) => boolean): ViewNode[] =>
  nodes.flatMap((node) => [...(test(node) ? [node] : []), ...find(node.children, test)]);
const hasClass = (name: string) => (node: ViewNode): boolean => node.classes.split(' ').includes(name);

describe('hidden, not greyed: a recipe whose station is out of reach is not listed', () => {
  it('lists only what hands can make on a beach with no station, and nothing marked "not in reach"', () => {
    const state = newGame();
    standOn(state, 'cabin_roofs');
    // With the knife on the belt every hand recipe it allows is listed (Round 4 hides one whose tool the crew does not own).
    give(state, 'stone_knife');
    expect(buildCraftingPanel(state).stations.map((station) => station.name)).toEqual(['Hands']);
    expect(craftingIds(state)).toEqual(knifeHands());
    expect(craftingIds(state)).not.toContain('pitch');
    const drawn = panelView({ ...buildCraftingPanel(state), title: 'Crafting', close: CLOSE });
    expect(collectText(drawn)).not.toMatch(/not in reach/i);
    expect(find(drawn, hasClass('iw-out-of-reach'))).toEqual([]);
    for (const name of ['Pitch', 'Plank', 'Smoked fish', 'Metal sheet']) expect(collectText(drawn), name).not.toContain(name);
  });

  it('lists a station\'s recipes once the station is in reach, on that station\'s own menu: a camp fire, then a firebox set down', () => {
    const state = newGame();
    give(state, 'stone_knife');
    standOn(state, 'home_knoll');
    expect(menuIds(state)).not.toContain('pitch');
    teleportToCamp(state, 'home_knoll');
    // Round 4: C lists the hands alone. The camp's fire and its bench each have a menu of their own, on a card of C.
    expect(buildCraftingPanel(state).stations.map((station) => station.name)).toEqual(['Hands']);
    expect(craftMenus(state).map((menu) => menu.name)).toEqual(['C: Hands', 'C: Campfire', 'C: Stump bench']);
    expect(craftMenus(state).map((menu) => menu.recipes.map((recipe) => recipe.recipeId))).toEqual([knifeHands(), recipesOf('fire'), recipesOf('bench')]);

    // Carried aboard it is no fire; set down, it has its own card in C, as a camp's fire has (wave B).
    const aboard = afloat();
    give(aboard, 'stone_knife');
    expect(menuIds(aboard)).not.toContain('pitch');
    const ashore = besideThings('firebox');
    give(ashore, 'stone_knife');
    expect(craftMenus(ashore).map((menu) => menu.name)).toEqual(['C: Hands', 'C: Firebox']);
    expect(menuIds(ashore)).toEqual([...knifeHands(), ...recipesOf('fire')]);
  });

  it('keeps a recipe that only lacks materials, with its crosses and its Make button off', () => {
    const state = newGame();
    standOn(state, 'home_knoll');
    teleportToCamp(state, 'home_knoll');
    const pitch = buildCraftingPanel(state, 0, undefined, 'fire').stations[0].recipes.find((recipe) => recipe.recipeId === 'pitch')!;
    expect(pitch.craft.enabled).toBe(false);
    expect(pitch.missingText).toBe('Needs 2 more spruce gum, 1 more driftwood');
    expect(pitch.inputs.map((input) => input.enough)).toEqual([false, false]);
    // And one that lacks only a tool, or only a survivor's word, stays too, at its station.
    expect(menuIds(state)).toEqual(expect.arrayContaining(['plank', 'sailcloth']));
  });

  it('never strands a quest: what an open quest needs from a station that is not here gets one line, with where to go', () => {
    const state = atQuest(newGame(), 'stop_the_leak');
    standOn(state, 'cabin_roofs');
    const beach = buildCraftingPanel(state);
    // "Stop the leak" asks for pitch, and pitch is cooked at a fire. No fire here: the recipe is not listed.
    expect(beach.stations.flatMap((station) => station.recipes).map((recipe) => recipe.recipeId)).not.toContain('pitch');
    expect(beach.elsewhere).toEqual([{
      stationId: 'fire', questText: 'For Stop the leak', text: 'Pitch needs a fire: any camp, or a firebox you make and set down.',
    }]);
    const drawn = panelView({ ...beach, title: 'Crafting', close: CLOSE });
    const lines = find(drawn, hasClass('iw-elsewhere'));
    expect(lines.length).toBe(1);
    expect(collectText(lines)).toContain('Pitch needs a fire');
    expect(find(lines, hasClass('iw-quest-mark')).map((mark) => mark.attributes.title)).toEqual(['For Stop the leak']);
    // The line is not a recipe: nothing to press.
    expect(find(lines, (node) => node.tag === 'button')).toEqual([]);

    // At a fire the recipe itself is back, on the campfire's menu, with its red !, and the line is gone.
    standOn(state, 'home_knoll');
    teleportToCamp(state, 'home_knoll');
    const camp = buildCraftingPanel(state);
    expect(buildCraftingPanel(state, 0, undefined, 'fire').stations[0].recipes.find((recipe) => recipe.recipeId === 'pitch')!.questText).toBe('For Stop the leak');
    expect(camp.elsewhere).toEqual([]);
    expect(find(panelView({ ...camp, title: 'Crafting', close: CLOSE }), hasClass('iw-elsewhere'))).toEqual([]);
  });

  it('writes no line for a station no open quest needs, nor for a recipe nobody has taught', () => {
    const state = newGame();
    standOn(state, 'cabin_roofs');
    // The first quest asks for nothing that is made at a station.
    expect(buildCraftingPanel(state).elsewhere).toEqual([]);
    // "Ribs and rails" asks for a saw and a hammer: the bench. One set down is named where it stands.
    atQuest(state, 'ribs_and_rails');
    expect(buildCraftingPanel(state).elsewhere).toEqual([{
      stationId: 'bench', questText: 'For Ribs and rails', text: 'Saw and hammer need a bench: the camp on First Fire, or a workbench you make and set down.',
    }]);
    standingBeside(state, ['workbench']);
    teleport(state, 'cabin_roofs', -330, 985);
    expect(buildCraftingPanel(state).elsewhere).toEqual([{
      stationId: 'bench', questText: 'For Ribs and rails', text: `Saw and hammer need a bench: the camp on First Fire, or your workbench on ${ISLANDS_BY_ID.cabin_roofs.name}.`,
    }]);
  });
});

describe('the boat\'s menu: the canoe builder alone', () => {
  it('shows the canoe builder alone, afloat or beached, with all six carried, and says where the stations went', () => {
    const state = afloat('cargo_rack', 'outrigger_port');
    const panel = buildCanoeBuilderPanel(state);
    expect(panel.tabs.map((tab) => [tab.tab, tab.label, tab.selected, tab.enabled])).toEqual([['builder', 'Canoe builder', true, true]]);
    expect(panel.station).toBeNull();
    expect(panel.stationsHint).toBe('The firebox, workbench, smoker, forge, planter and rain catcher are made by hand now (C) and set down ashore.');
    expect(boatOpensOn(state)).toBe('builder');
    // Afloat the builder says why nothing can be built, and still lists every part: the sixteen.
    expect(panel.blockedText).toBe('Beach the canoe to work on it.');
    expect(panel.attachments.length).toBe(ATTACHMENT_IDS.length);
    expect(ATTACHMENT_IDS).toHaveLength(16);
    expect(panel.attachments.map((entry) => entry.attachmentId)).not.toEqual(expect.arrayContaining(['firebox']));
    standOn(state, 'cabin_roofs');
    expect(tabsOf(state)).toEqual(['builder']);
    expect(boatPanel(state)).toMatchObject({ title: 'Canoe builder', station: null, blockedText: '' });
  });

  it('gives no card on B to a station set down beside the beached canoe', () => {
    const state = newGame();
    standOn(state, 'cabin_roofs');
    standingBeside(state, STATION_THINGS.map(([kind]) => kind));
    expect(tabsOf(state)).toEqual(['builder']);
    expect(boatOpensOn(state)).toBe('builder');
  });

  it('has a drawing of its own for each camp thing and for the builder', () => {
    expect([...STATION_ICON_IDS].sort()).toEqual([...PLACEABLE_IDS].sort());
    const drawings = [BUILDER_ICON, ...PLACEABLE_IDS.map((kind) => STATION_ICONS[kind])];
    expect(new Set(drawings).size).toBe(7);
    for (const drawing of drawings) {
      expect(drawing).toMatch(/^<svg class="iw-ico" viewBox="0 0 24 24"/);
      expect(drawing).toContain('class="iw-pen"');
      expect(drawing).toContain('class="iw-wash"');
      expect(drawing).not.toMatch(/animate|transition/);
    }
  });

  it('draws the builder\'s card above the body, named and marked open', () => {
    const state = afloat();
    const drawn = panelView({ ...buildCanoeBuilderPanel(state), title: 'Canoe builder', close: CLOSE });
    const cards = find(drawn, hasClass('iw-boat-tab'));
    expect(cards.map((card) => card.attributes['data-boat-tab'])).toEqual(['builder']);
    expect(cards.map((card) => collectText(find([card], hasClass('iw-label'))))).toEqual(['Canoe builder']);
    expect(cards.map((card) => card.attributes['aria-current'] ?? null)).toEqual(['page']);
    expect(find(cards, hasClass('iw-boat-ico'))[0].html).toBe(stationIcon('builder'));
    const sheet = drawn[0];
    const row = sheet.children.findIndex(hasClass('iw-boat-tabs'));
    expect(row).toBeGreaterThan(0);
    expect(sheet.children.findIndex(hasClass('iw-body'))).toBe(row + 1);
  });

  it('puts the red ! on the builder\'s card for a quest that wants the hull', () => {
    const state = atQuest(afloat(), 'stop_the_leak');
    state.canoe.hullTier = 0; // the leaky canoe: the patched hull is the next one, and the quest's
    expect(buildCanoeBuilderPanel(state).tabs.map((tab) => [tab.tab, tab.questText])).toEqual([['builder', 'For Stop the leak']]);
  });

  it('shows the canoe builder for a tab that is no station', () => {
    const state = afloat();
    for (const tab of ['builder', 'forge', 'cargo_rack'] as const) {
      const panel = buildCanoeBuilderPanel(state, 0, tab as BoatTabId);
      expect(panel.station, tab).toBeNull();
      expect(panel.tabs.find((entry) => entry.selected)!.tab, tab).toBe('builder');
    }
  });

  it('moves nothing in the row\'s styles', () => {
    expect(stationsCss.length).toBeGreaterThan(500);
    const rules = stationsCss.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(rules).not.toMatch(/transition|animation|@keyframes|transform/);
  });
});

describe('a station set down: its own card in C', () => {
  it('stands on open water: the afloat test point is no island', () => {
    expect(islandAt(MID_LAKE.x, MID_LAKE.z)).toBeNull();
  });

  for (const [kind, stationId] of STATION_THINGS) {
    it(`the ${kind}'s card lists its own recipes and nothing else`, () => {
      const state = besideThings(kind);
      const panel = craftingPanel(state, 0, stationId);
      expect(panel.stations.map((station) => station.recipes.map((recipe) => recipe.recipeId))).toEqual([recipesOf(stationId)]);
      expect(panel.doors.find((door) => door.selected)?.tab).toBe(stationId);
    });
  }

  for (const [kind, stationId, recipeId, inputs] of [
    ['firebox', 'fire', 'pitch', [['spruce_gum', 2], ['driftwood', 1]]],
    ['workbench', 'bench', 'hammer', [['scrap_metal', 2], ['driftwood', 1], ['rope', 1]]],
    ['smoker', 'smoker', 'smoked_fish', [['raw_fish', 1], ['driftwood', 1]]],
    ['forge', 'forge', 'metal_sheet', [['scrap_metal', 3], ['charcoal', 1]]],
  ] as const) {
    it(`the ${kind}'s Make button works for the host and for a guest who walks up, from their own pack`, () => {
      for (const who of ['host', 'guest'] as const) {
        const state = besideThings(kind);
        let player = state.players[0];
        if (who === 'guest') {
          player = addPlayer(state)!;
          besideHost(state, player);
        }
        const short = craftingPanel(state, player.id, stationId).stations[0].recipes.find((recipe) => recipe.recipeId === recipeId)!;
        expect(short.craft.enabled, who).toBe(false); // listed, short of materials
        for (const [itemId, count] of inputs) player.backpack.push({ itemId, count } as never);
        const row = craftingPanel(state, player.id, stationId).stations[0].recipes.find((recipe) => recipe.recipeId === recipeId)!;
        expect(row.craft, who).toMatchObject({ enabled: true, intent: { type: 'command', command: { type: 'craft', recipeId, count: 1 } } });
        if (row.craft.intent.type !== 'command') throw new Error('expected a command');
        expect(dispatch(state, row.craft.intent.command, player.id).ok, who).toBe(true);
      }
    });
  }

  it('draws its row as a camp fire\'s own menu draws it', () => {
    const placed = atQuest(besideThings('firebox'), 'stop_the_leak');
    give(placed, 'spruce_gum', 2);
    const atFirebox = craftingPanel(placed, 0, 'fire').stations[0].recipes.find((recipe) => recipe.recipeId === 'pitch')!;
    const camp = atQuest(newGame(), 'stop_the_leak');
    standOn(camp, 'home_knoll');
    teleportToCamp(camp, 'home_knoll');
    give(camp, 'spruce_gum', 2);
    const atCampfire = buildCraftingPanel(camp, 0, undefined, 'fire').stations[0].recipes.find((recipe) => recipe.recipeId === 'pitch')!;
    expect(atFirebox).toEqual(atCampfire);
    expect(atFirebox.questText).toBe('For Stop the leak');
  });

  it('is gone from C for a player who walked off, and only the hands are listed', () => {
    const state = besideThings('firebox', 'workbench');
    give(state, 'stone_knife');
    expect(craftMenus(state).map((menu) => menu.name)).toEqual(['C: Hands', 'C: Firebox', 'C: Workbench']);
    teleport(state, 'cabin_roofs', -330, 985);
    expect(craftMenus(state).map((menu) => menu.name)).toEqual(['C: Hands']);
    expect(buildCraftingPanel(state).stations.map((station) => station.name)).toEqual(['Hands']);
  });
});

describe('the session', () => {
  it('B afloat opens the canoe builder, the six carried; the builder\'s card again changes nothing and sounds nothing', () => {
    const session = new Session({ storage: new FakeStorage(), now: () => 1_000_000, randomSeed: () => 101 });
    const signals: SessionSignal[] = [];
    session.subscribe((signal) => signals.push(signal));
    session.newGame(0);
    const state = session.game!;
    state.canoe.hullTier = 2;
    for (const kind of PLACEABLE_IDS) state.keyItems[kind] = 1;
    floatCanoeAt(state, MID_LAKE.x, MID_LAKE.z);
    session.keyDown('KeyB');
    expect(session.panels).toMatchObject({ stack: ['canoe_builder'], boatTab: 'builder' });
    signals.length = 0;
    session.handleIntent({ type: 'select_boat_tab', tab: 'builder' });
    expect(signals).toEqual([]);
    expect(session.panels.boatTab).toBe('builder');
  });

  it('the panel machine still latches a tab it opened on', () => {
    const panels = reducePanels(createPanelState('game'), { type: 'toggle', panel: 'canoe_builder' }, { canoeBeached: false, boatOpensOn: 'builder' }).state;
    expect(panels).toMatchObject({ stack: ['canoe_builder'], boatTab: 'builder' });
  });
});
