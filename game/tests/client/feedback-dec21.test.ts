/** The feedback of 2026-12-21, notes 60 (the map and the auto-paddle), 61 (the compass) and 67 (the stamps). */
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/client/app.ts';
import { createSilentAudio } from '../../src/client/contracts.ts';
import type { CompassMarkModel, GameInterface, InterfaceModel, WorldView } from '../../src/client/contracts.ts';
import { SEARCH_RING_METRES, SIDE_QUEST_NEAR_METRES } from '../../src/client/viewmodels/compassmarks.ts';
import { buildHudModel } from '../../src/client/viewmodels/index.ts';
import { itemInfo } from '../../src/client/viewmodels/iteminfo.ts';
import { CREW_MARKS, ITEMS, ITEM_IDS, NPCS } from '../../src/data/index.ts';
import { chipLanes } from '../../src/interface/chiplanes.ts';
import { STAMPS } from '../../src/interface/stamps.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { FIXED_STEP, dispatch, drainEvents, playerOf } from '../../src/sim/index.ts';
import { ISLANDS_BY_ID, spotPosition } from '../../src/data/index.ts';
import { placeLanding } from '../../src/sim/country.ts';
import type { GameState } from '../../src/sim/index.ts';
import { FakeStorage, floatCanoeAt, newGame, teleport } from '../support.ts';

const DEFAULT_SETTINGS = createDefaultSettings();
const marksOf = (state: GameState, playerId = 0): CompassMarkModel[] => buildHudModel(state, DEFAULT_SETTINGS, 0, playerId).compass.marks;
const markOf = (state: GameState, kind: CompassMarkModel['kind'], playerId = 0) => marksOf(state, playerId).filter((mark) => mark.kind === kind);

describe('the map over a moving canoe (feedback 60)', () => {
  function afloat() {
    const models: InterfaceModel[] = [];
    const worldView: WorldView = {
      mount: () => {}, resize: () => {}, applyGraphicsSettings: () => {}, showStage: () => {}, sync: () => {}, handleEvents: () => {}, render: () => {}, dispose: () => {},
    };
    const gameInterface: GameInterface = { mount: () => {}, update: (model) => void models.push(model), dispose: () => {} };
    const app = createApp({ worldView, gameInterface, audio: createSilentAudio(), storage: new FakeStorage(), now: () => 5000, randomSeed: () => 42 });
    const game = newGame();
    floatCanoeAt(game, 200, 1300, 0);
    drainEvents(game);
    app.session.adoptGame(game);
    app.frame(FIXED_STEP);
    const press = (code: string): void => { app.session.keyDown(code); app.session.keyUp(code); };
    const paddled = (seconds: number): number => {
      const before = game.statistics.distancePaddled;
      for (let time = 0; time < seconds; time += FIXED_STEP) app.frame(FIXED_STEP);
      return game.statistics.distancePaddled - before;
    };
    const chip = (): { keyLabel: string } | undefined => {
      const panel = models.at(-1)!.panel;
      return panel?.id === 'map' ? panel.paddling : undefined;
    };
    return { app, game, press, paddled, chip };
  }

  it('goes on paddling with the map open, and says so on the map', () => {
    const { app, press, paddled, chip } = afloat();
    press('KeyQ');
    paddled(3);
    press('KeyM');
    expect(app.session.isOpen('map')).toBe(true);
    expect(paddled(4)).toBeGreaterThan(5);
    expect(app.session.lastInput.paddle).toBe(1);
    expect(chip()).toEqual({ keyLabel: 'Q' });
  });

  it.each(['KeyQ', 'KeyW', 'KeyS'])('%s stops it with the map still open', (code) => {
    const { app, press, paddled, chip } = afloat();
    press('KeyQ');
    press('KeyM');
    paddled(1);
    press(code);
    paddled(FIXED_STEP);
    expect(app.session.input.autoPaddle).toBe(false);
    expect(app.session.lastInput.paddle).toBe(0);
    expect(app.session.isOpen('map')).toBe(true);
    expect(chip()).toBeUndefined();
  });

  it('only the map: a held key still does nothing under it, and the inventory still rests the paddle', () => {
    const { app, press, paddled } = afloat();
    press('KeyM');
    app.session.keyDown('KeyW');
    paddled(0.2);
    expect(app.session.lastInput.paddle).toBe(0);
    app.session.keyUp('KeyW');
    press('KeyM');
    press('KeyQ');
    press('Tab');
    paddled(0.2);
    expect(app.session.isOpen('inventory')).toBe(true);
    expect(app.session.lastInput.paddle).toBe(0);
  });
});

describe('the compass (feedback 61)', () => {
  it('shows every standing ping to the whole crew, in its player\'s colour', () => {
    const state = newGame(7, { crew: 2 });
    state.players[1]!.name = 'Ike';
    const { x, z } = playerOf(state, 0).position;
    expect(markOf(state, 'ping')).toEqual([]);
    expect(dispatch(state, { type: 'ping', x: Math.round(x), z: Math.round(z) - 210 }, 1).ok).toBe(true);
    const seen = markOf(state, 'ping')[0]!;
    expect(seen).toMatchObject({ id: 'ping-1', label: 'Ike’s ping', color: CREW_MARKS[1]!.toque });
    expect(seen.distanceText).toBe('210 m');
    expect(Math.abs(seen.relativeDegrees)).toBeLessThan(1);
    expect(markOf(state, 'ping', 1)[0]!.label).toBe('Your ping');
    dispatch(state, { type: 'clear_ping', playerId: 1 });
    expect(markOf(state, 'ping')).toEqual([]);
  });

  it('keeps the yellow ! on the main line while the card follows something else', () => {
    const state = newGame();
    state.players[0]!.trackedQuestIds = [];
    state.quests.odile_windfall = { status: 'ready', progress: [6] };
    state.discoveredIslands.push('orchard_hill');
    state.players[0]!.trackedQuestIds = ['odile_windfall'];
    expect(markOf(state, 'quest').map((mark) => mark.label)).toEqual(['Landing']);
    expect(markOf(state, 'side').map((mark) => mark.label)).toEqual(['Windfall']);
  });

  it('points at the map\'s own search ring, as "about", until the place is known, and goes out inside the ring', () => {
    const state = newGame();
    state.quests.bail_out.status = 'completed';
    state.quests.the_bellkeeper.status = 'active';
    const far = markOf(state, 'quest')[0]!;
    expect(far.label).toBe('The bell');
    expect(far.distanceText).toMatch(/^about /);
    // Craft anywhere: the ring is where the player already stands, and nothing is pointed at.
    const home = newGame();
    home.quests.bail_out.status = 'completed';
    home.quests.first_haul.status = 'active';
    const { shore } = placeLanding('home_knoll');
    teleport(home, 'home_knoll', shore.x, shore.z);
    expect(markOf(home, 'quest')).toEqual([]);
    expect(SEARCH_RING_METRES).toBe(140);
  });

  it('has one red ? at most: a survivor with something to ask, only when near, and unnamed until met', () => {
    const state = newGame();
    const odile = spotPosition(ISLANDS_BY_ID.orchard_hill, NPCS.odile.spot);
    expect(state.quests.odile_windfall.status).toBe('available');
    teleport(state, 'orchard_hill', odile.x + 8, odile.z + 8);
    state.discoveredIslands = state.discoveredIslands.filter((id) => id !== 'orchard_hill');
    expect(markOf(state, 'side').map((mark) => mark.label)).toEqual(['Look ashore']);
    state.discoveredIslands.push('orchard_hill');
    expect(markOf(state, 'side').map((mark) => mark.label)).toEqual(['Odile']);
    // Beside her there is nothing left to point at.
    teleport(state, 'orchard_hill', odile.x + 2, odile.z + 2);
    expect(markOf(state, 'side')).toEqual([]);
    floatCanoeAt(state, odile.x, odile.z + SIDE_QUEST_NEAR_METRES + 40, 0);
    expect(markOf(state, 'side')).toEqual([]);
  });

  it('never hangs two labels over each other', () => {
    const mark = (id: string, kind: CompassMarkModel['kind'], relativeDegrees: number, label: string): CompassMarkModel =>
      ({ id, kind, relativeDegrees, label, bearingDegrees: 0, distanceText: '640 m' });
    const spread = chipLanes([mark('quest', 'quest', -60, 'Bell Dock'), mark('ping-1', 'ping', 60, 'Ike’s ping')], 30);
    expect([...spread.values()]).toEqual([0, 0]);
    const heap = chipLanes([mark('canoe', 'canoe', 3, 'Canoe'), mark('ping-1', 'ping', 2, 'Ike’s ping'), mark('side', 'side', 1, 'Windfall'), mark('quest', 'quest', 0, 'Bell Dock')], 30);
    expect(Object.fromEntries(heap)).toEqual({ quest: 0, side: 1, 'ping-1': 2, canoe: 3 });
    // Behind you everything is pinned to the ends, where the labels slide inward.
    const behind = chipLanes([mark('quest', 'quest', 170, 'Bell Dock'), mark('side', 'side', 120, 'Windfall')], 30);
    expect(new Set(behind.values()).size).toBe(2);
  });
});

describe('the item card\'s stamps (feedback 67)', () => {
  it('stamps every item in the game, each sort with its own drawing', () => {
    for (const itemId of ITEM_IDS) expect(STAMPS[itemInfo(itemId).stamp], itemId).toMatch(/^<svg/);
    expect(new Set(Object.values(STAMPS)).size).toBe(6);
    const stamps = (['berries', 'jam', 'clean_water', 'driftwood', 'plank', 'hatchet', 'lens', 'carved_figurehead'] as const).map((id) => itemInfo(id).stamp);
    expect(stamps).toEqual(['food', 'food', 'drink', 'material', 'part', 'tool', 'key', 'key']);
    for (const itemId of ITEM_IDS) if (ITEMS[itemId].isDrink) expect(itemInfo(itemId).stamp, itemId).toBe('drink');
  });
});
