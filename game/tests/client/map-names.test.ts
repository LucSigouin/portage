/**
 * The names on the map panel (the review of stage 3, fix 8): a region's name is written only on water of its own lake
 * that the crew has seen, it keeps off the places' names and the other regions', and the count says "places".
 */
import { describe, expect, it } from 'vitest';
import { ISLANDS, REGIONS } from '../../src/data/index.ts';
import { countryRegion, shoreGap } from '../../src/sim/country.ts';
import { revealAround } from '../../src/sim/fog.ts';
import { CHART, regionLake, regionNameSpot, seenCells, valleyChart } from '../../src/client/viewmodels/chart.ts';
import type { NameBox } from '../../src/client/viewmodels/chart.ts';
import { PLACE_NAME, WATER_NAME, buildMapPanel, placeNameBox } from '../../src/client/viewmodels/gamepanels.ts';
import type { GameState } from '../../src/sim/index.ts';
import { openWater } from '../country-support.ts';
import { newGame } from '../support.ts';

const side = CHART.radius * 2;
const spotOf = (shown: { labelLeft: number; labelTop: number }): { x: number; z: number } => ({
  x: CHART.centerX - CHART.radius + shown.labelLeft * side, z: CHART.centerZ - CHART.radius + shown.labelTop * side,
});
const cellOf = (point: { x: number; z: number }): number => {
  const fog = valleyChart().fog;
  return Math.floor((point.z - fog.minimumZ) / fog.cellMetres) * fog.columns + Math.floor((point.x - fog.minimumX) / fog.cellMetres);
};
const meet = (first: NameBox, second: NameBox): boolean =>
  Math.abs(first.x - second.x) < (first.wide + second.wide) / 2 && Math.abs(first.z - second.z) < (first.tall + second.tall) / 2;
/** Every found place's name box and every written region's, as the panel has them. */
function boxes(state: GameState): { places: NameBox[]; waters: { name: string; box: NameBox }[] } {
  const map = buildMapPanel(state);
  const places = ISLANDS.filter((island) => state.discoveredIslands.includes(island.id))
    .map((island) => placeNameBox({ position: island.center, radiusX: island.radiusX, radiusZ: island.radiusZ }, map.fullChart));
  const waters = map.regions.filter((region) => region.seen).map((region) => ({ name: region.name, box: { ...spotOf(region), ...WATER_NAME } }));
  return { places, waters };
}

describe('the names on the map panel', () => {
  it('writes a region\'s name only on water of its lake that has been seen', () => {
    const state = newGame();
    const seen = seenCells(state.seen);
    const shallows = regionLake('shallows');
    // The trap this was: the Shallows' widest water is not seen at the start, and the name was written there.
    expect(seen[cellOf({ x: shallows.labelX, z: shallows.labelZ })], 'the widest water of the Shallows is unseen at the start').toBe(0);
    const map = buildMapPanel(state);
    expect(map.regions.map((region) => region.seen)).toEqual([true, false, false, false]);
    const spot = spotOf(map.regions[0]);
    expect(seen[cellOf(spot)]).toBe(1);
    expect(shallows.cells[cellOf(spot)]).toBe(1);
    expect(countryRegion(spot.x, spot.z)).toBe('shallows');
    expect(shoreGap(spot.x, spot.z)).toBeLessThan(0);

    // Sight of a little of the Reach, far from its widest water: its name goes on what was seen of it.
    const reach = regionLake('reach');
    let far = -1;
    for (let cell = 0; cell < reach.cells.length; cell += 1) {
      if (!reach.cells[cell]) continue;
      const fog = valleyChart().fog;
      const point = { x: fog.minimumX + ((cell % fog.columns) + 0.5) * fog.cellMetres, z: fog.minimumZ + (Math.floor(cell / fog.columns) + 0.5) * fog.cellMetres };
      const away = Math.hypot(point.x - reach.labelX, point.z - reach.labelZ);
      if (far < 0 || away > far) { far = away; revealPoint = point; }
    }
    expect(far).toBeGreaterThan(400);
    revealAround(state, revealPoint.x, revealPoint.z);
    const after = buildMapPanel(state);
    expect(after.regions[1].seen).toBe(true);
    const reachSpot = spotOf(after.regions[1]);
    const seenAfter = seenCells(state.seen);
    expect(seenAfter[cellOf({ x: reach.labelX, z: reach.labelZ })], 'the Reach\'s widest water is still unseen').toBe(0);
    expect(seenAfter[cellOf(reachSpot)]).toBe(1);
    expect(reach.cells[cellOf(reachSpot)]).toBe(1);
    // A lake nobody has seen has no spot at all.
    expect(regionNameSpot(regionLake('fog'), seenAfter, WATER_NAME, [])).toBeNull();
  });

  it('keeps every region\'s name off the places\' names and off each other, at the start, half way and on the whole chart', () => {
    const start = newGame();
    const half = newGame();
    for (const island of ISLANDS.slice(0, 8)) {
      half.discoveredIslands.push(island.id);
      revealAround(half, island.center.x, island.center.z);
    }
    for (const region of REGIONS) revealAround(half, openWater(region.id).x, openWater(region.id).z);
    half.discoveredIslands = [...new Set(half.discoveredIslands)];
    const whole = newGame();
    whole.discoveredIslands = ISLANDS.map((island) => island.id);
    whole.canoe.attachments.push('map_table');
    const report: string[] = [];
    const detail: string[] = [];
    for (const [title, state, written] of [['start', start, 1], ['half', half, 4], ['whole', whole, 4]] as const) {
      const { places, waters } = boxes(state);
      expect(waters.length, title).toBe(written);
      let hits = 0;
      for (const water of waters) {
        for (const place of places) if (meet(water.box, place)) { hits += 1; detail.push(`${title}: ${water.name} at ${water.box.x},${water.box.z} over a place name at ${place.x},${place.z}`); }
        for (const other of waters) if (other !== water && meet(water.box, other.box)) { hits += 1; detail.push(`${title}: ${water.name} over ${other.name}`); }
      }
      report.push(`${title}: ${places.length} place names, ${waters.length} water names, ${hits} overlaps`);
      expect(hits, `${title}: ${detail.join('; ')}`).toBe(0);
    }
    console.log(`map names: ${report.join('; ')}`);
    // The rule itself: a name box in the way moves the spot; with a name over every cell the least covered takes it, marked.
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

  it('counts places, not islands', () => {
    expect(buildMapPanel(newGame()).summary).toMatch(new RegExp(`^1 of ${ISLANDS.length} places charted, \\d+% of the lake seen$`));
  });
});

let revealPoint = { x: 0, z: 0 };
