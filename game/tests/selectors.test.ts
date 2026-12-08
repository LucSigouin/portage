import { describe, expect, it } from 'vitest';
import { ISLANDS, TUNING } from '../src/data/index.ts';
import { RADIO_MARK_LABEL } from '../src/sim/selectors.ts';
import { placeGround } from '../src/sim/country.ts';
import {
  selectCanoeStats, selectInventory, selectMap, selectMeters, selectRespawnPoint, selectWeather,
} from '../src/sim/index.ts';
import { build, floatCanoeAt, give, newGame, run, standOn } from './support.ts';

describe('canoe stats', () => {
  it('reports the hull as it is', () => {
    const state = newGame();
    expect(selectCanoeStats(state)).toMatchObject({
      hullTier: 0, hullName: 'Leaky canoe', stability: 1, roughnessHere: 1, cargoSlots: 8, cargoUsed: 0,
      paddleSpeed: 3.2, powerStrokeSpeed: 4.2, sailMaximumSpeed: 5, hasSail: false, leakPerSecond: 0.25,
      floodPerSecond: 0, bailPerSecond: 3, canCrossFog: false, stations: [],
    });
    state.canoe.hullTier = 3;
    build(state, 'outrigger_port', 'outrigger_starboard', 'cargo_rack', 'mast_sail', 'rudder', 'lantern_mast', 'radio');
    // Carried camp things are no station on the canoe (wave B): the canoe carries none.
    state.keyItems.firebox = 1;
    state.keyItems.workbench = 1;
    give(state, 'plank', 20, 'cargo');
    give(state, 'plank', 10, 'cargo');
    expect(selectCanoeStats(state)).toMatchObject({
      hullTier: 3, hullName: 'Long canoe', stability: 3, cargoSlots: 22, cargoUsed: 2, hasSail: true,
      leakPerSecond: 0, canCrossFog: true, stations: [], turnRate: TUNING.canoe.rudderTurnRate,
    });
  });
});

describe('map', () => {
  it('starts with Home Knoll and writes a place on the map as the crew lands there', () => {
    const state = newGame();
    const map = selectMap(state);
    expect(map.fullChart).toBe(false);
    expect(map.islands).toHaveLength(ISLANDS.length);
    expect(map.islands.filter((island) => island.discovered).map((island) => island.islandId)).toEqual(['home_knoll']);
    expect(map.islands[0].bearing).toBeNull();
    state.canoe.hullTier = 1;
    floatCanoeAt(state, 150, 1000);
    // Was: coming near wrote the name. Without a map table only a landing does (Luc's ruling, `tests/visited.test.ts`).
    expect(run(state, { paddle: 1 }, 1).some((event) => event.type === 'island_discovered')).toBe(false);
    standOn(state, 'birch_islet');
    const events = run(state, {}, 1);
    expect(events).toContainEqual({ type: 'island_discovered', islandId: 'birch_islet' });
    expect(selectMap(state).islands.find((island) => island.islandId === 'birch_islet')!.discovered).toBe(true);
    expect(selectMap(state).islands.find((island) => island.islandId === 'steeple_rock')!.discovered).toBe(false);
  });

  it('marks the player, the canoe when ashore, the respawn point and quest targets', () => {
    const state = newGame();
    const afloat = selectMap(state).markers.map((marker) => marker.kind);
    expect(afloat).toContain('player');
    expect(afloat).toContain('respawn');
    expect(afloat).not.toContain('canoe');
    expect(selectMap(state).markers.find((marker) => marker.kind === 'quest')).toMatchObject({ islandId: 'home_knoll', questId: 'bail_out' });
    standOn(state, 'home_knoll');
    expect(selectMap(state).markers.find((marker) => marker.kind === 'canoe')).toMatchObject({ islandId: 'home_knoll' });
  });

  it('shows quest markers on unfound places only where the radio hears the clicks, and bearings with the map table', () => {
    const state = newGame();
    state.quests.bail_out.status = 'completed';
    state.quests.the_bellkeeper.status = 'active';
    state.players[0].trackedQuestIds = ['the_bellkeeper'];
    const questMarkers = () => selectMap(state).markers.filter((marker) => marker.kind === 'quest').map((marker) => marker.islandId);
    expect(questMarkers()).not.toContain('steeple_rock');
    build(state, 'radio');
    // Was: the radio marked every quest's place. It hears three clicks and marks where they come from: Whistle Rock,
    // with its own mark while no quest is there yet (BUILD.md section 10).
    expect(questMarkers()).toEqual(['whistle_rock']);
    expect(selectMap(state).markers.find((marker) => marker.islandId === 'whistle_rock')).toMatchObject({ label: RADIO_MARK_LABEL, questId: null });
    expect(selectMap(state).markers.some((marker) => marker.kind === 'survivor')).toBe(false);
    build(state, 'map_table');
    // Was: the table charted every island at once and showed all three survivors. Luc's ruling (2026-11-15): it
    // writes a name only as the canoe comes in sight of a place, never all at once (`tests/visited.test.ts`).
    expect(selectMap(state).islands.filter((island) => island.discovered)).toHaveLength(1);
    state.discoveredIslands = ISLANDS.map((island) => island.id);
    const chart = selectMap(state);
    expect(chart.fullChart).toBe(true);
    expect(chart.markers.filter((marker) => marker.kind === 'survivor').map((marker) => marker.label)).toEqual(['Odile', 'Wren', 'Tink']);
    const steeple = chart.islands.find((island) => island.islandId === 'steeple_rock')!;
    // Steeple Rock's middle was (40, 250), almost due north of the island valley's start (a bearing under 0.1). It is
    // seated on the Reach's shore now: the chart must give the true distance and bearing to its ground from the player.
    const rock = placeGround('steeple_rock');
    const from = state.players[0].position;
    expect(steeple.distance).toBeCloseTo(Math.hypot(rock.x - from.x, rock.z - from.z), 6);
    expect(steeple.distance!).toBeGreaterThan(300);
    expect(steeple.bearing!).toBeCloseTo(Math.atan2(rock.x - from.x, -(rock.z - from.z)), 6);
    expect(Math.abs(steeple.bearing!)).toBeLessThan(Math.PI / 2); // still to the north: the chain runs north
  });
});

describe('hud', () => {
  it('reports meters, shelter and warnings', () => {
    const state = newGame();
    state.canoe.waterLevel = 75;
    state.players[0].thirst = 10;
    expect(selectMeters(state)).toMatchObject({
      hunger: 80, thirst: 10, energy: 90, energyCap: 100, waterLevel: 75, sheltered: false,
      low: { hunger: false, thirst: true, energy: false, swamping: true },
    });
  });

  it('reports inventory, respawn and weather', () => {
    const state = newGame();
    give(state, 'driftwood', 3);
    expect(selectInventory(state)).toMatchObject({
      backpack: [{ itemId: 'driftwood', count: 3 }], backpackSlots: 8, cargoSlots: 8, cargoAccessible: true,
      tools: ['bailing_can'], selectedTool: null, stations: ['hands'], stackSize: 99,
    });
    expect(selectRespawnPoint(state)).toMatchObject({ islandId: 'home_knoll', mobile: false });
    expect(selectWeather(state)).toMatchObject({ kind: 'clear', name: 'Clear', raining: false, stormLevel: 0 });
    expect(selectWeather(state).secondsUntilChange).toBe(TUNING.weather.firstWeatherSeconds);
  });
});
