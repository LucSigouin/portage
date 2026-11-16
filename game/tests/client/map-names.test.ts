/**
 * The names on the map panel. Luc's ruling on names (2026-11-15): the whole country shows from the start, a place's
 * name is written only once the crew has visited it, and a water gets no name until the lore gives it one. So no
 * region's name is written at all, whatever the crew has found, and the count names nothing.
 *
 * Before save version 6 this file held "a region's name is written only on water of its lake the crew has seen"
 * (the review of stage 3, fix 8). The fog of war is gone, so there is no "seen" to write a name by. The rule that
 * placed a name clear of the others (`regionNameSpot`) is still held below: it lives until the paper map (stage 7a).
 */
import { describe, expect, it } from 'vitest';
import { ISLANDS, REGIONS } from '../../src/data/index.ts';
import { regionLake, regionNameSpot, valleyChart } from '../../src/client/viewmodels/chart.ts';
import { PLACE_NAME, WATER_NAME, buildMapPanel } from '../../src/client/viewmodels/gamepanels.ts';
import { newGame } from '../support.ts';

const cellOf = (point: { x: number; z: number }): number => {
  const fog = valleyChart().fog;
  return Math.floor((point.z - fog.minimumZ) / fog.cellMetres) * fog.columns + Math.floor((point.x - fog.minimumX) / fog.cellMetres);
};

describe('the names on the map panel', () => {
  it('writes no water\'s name: at the start, half way, and with every place found and a map table aboard', () => {
    const start = newGame();
    const half = newGame();
    half.discoveredIslands = [...new Set([...half.discoveredIslands, ...ISLANDS.slice(0, 8).map((island) => island.id)])];
    const whole = newGame();
    whole.discoveredIslands = ISLANDS.map((island) => island.id);
    whole.canoe.attachments.push('map_table');
    for (const [title, state] of [['start', start], ['half', half], ['whole', whole]] as const) {
      const regions = buildMapPanel(state).regions;
      expect(regions.length, title).toBe(REGIONS.length);
      // Was 1, 4 and 4 names written (start, half, whole): the names went with the fog. None until the lore names a water.
      expect(regions.filter((region) => region.seen).length, title).toBe(0);
    }
  });

  it('names a place only once the crew has visited it', () => {
    const state = newGame();
    const first = buildMapPanel(state).islands.map((island) => island.name);
    expect(first).toEqual([ISLANDS.find((island) => island.id === state.discoveredIslands[0])!.name]);
    const next = ISLANDS.find((island) => !state.discoveredIslands.includes(island.id))!;
    expect(JSON.stringify(buildMapPanel(state))).not.toContain(next.name);
    state.discoveredIslands.push(next.id);
    expect(buildMapPanel(state).islands.map((island) => island.name)).toContain(next.name);
  });

  it('still places a name clear of the names in its way (the rule the paper map will take over)', () => {
    const lake = regionLake('shallows');
    const free = regionNameSpot(lake, null, WATER_NAME, [])!;
    expect({ x: free.x, z: free.z }).toEqual({ x: lake.labelX, z: lake.labelZ });
    const moved = regionNameSpot(lake, null, WATER_NAME, [{ x: free.x, z: free.z, wide: PLACE_NAME.wide, tall: PLACE_NAME.tall }])!;
    expect(moved.clear).toBe(true);
    expect(Math.hypot(moved.x - free.x, moved.z - free.z)).toBeGreaterThan(40);
    const crowded = regionNameSpot(lake, null, WATER_NAME, [{ x: free.x, z: free.z, wide: 10000, tall: 10000 }])!;
    expect(crowded.clear).toBe(false);
    expect(lake.cells[cellOf(crowded)]).toBe(1);
    // Least covered: the far end of the lake from the name in the way, not under its middle.
    expect(Math.hypot(crowded.x - free.x, crowded.z - free.z)).toBeGreaterThan(400);
  });

  it('counts the places found and names none of the rest', () => {
    // Was "1 of 15 places charted, N% of the lake seen": there is no share of the lake to see any more.
    expect(buildMapPanel(newGame()).summary).toBe(`1 of ${ISLANDS.length} places found`);
  });
});
