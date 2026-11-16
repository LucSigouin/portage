/**
 * The valley as a round chart: what the map panel (M) and the minimap draw.
 *
 * The chart is worked out once, from the rules' own ground (`terrainHeight`), so every island's outline and the
 * lake's shores are the real ones: the line where the ground meets the water, traced on a grid of samples
 * (marching squares). It never changes during a game. There is no fog over it (save version 6): the whole country
 * shows from the start. The old painter (`interface/chart.ts`) still asks for a mask one byte a cell until the
 * paper map replaces it, and `seenCells` hands it one that hides nothing.
 */
import { REGIONS } from '../../data/index.ts';
import { pingColour, standingPings, terrainHeight } from '../../sim/index.ts';
import { countryRegion, shoreGap } from '../../sim/country.ts';
import type { RegionId } from '../../data/index.ts';
import type { GameState, PlayerId } from '../../sim/index.ts';

/**
 * The painter's coarse lattice (40 m cells): the cells the lakes' names are placed on. It was the fog of war's grid
 * (`sim/fog.ts`, gone with save version 6), and keeps its numbers so the old painter draws as it did. Not state.
 */
const FOG = { minimumX: -1360, minimumZ: -1720, cellMetres: 40, columns: 68, rows: 86 } as const;

/** The round chart: a circle over the valley, north up. It holds the whole lake but the far corners of the Shallows. */
export const CHART = { centerX: 0, centerZ: -25, radius: 1650 } as const;

/** Metres between two samples of the ground. Five or six to the smallest island's width. */
export const CHART_SAMPLE_METRES = 8;

/** Lines drawn under the water round every shore, like an old chart's soundings: metres below the surface. */
export const DEPTH_LINES = [1.2, 3] as const;

export interface ChartGeometry {
  /** The square the samples cover: its west and north edges and its side, metres. The circle sits inside it. */
  minimumX: number;
  minimumZ: number;
  sideMetres: number;
  /** Samples per side, and metres between two of them. */
  samples: number;
  sampleMetres: number;
  /** The ground height at every sample, metres (negative under water), row by row from the north-west corner. */
  heights: Float32Array;
  /** Where the ground meets the water, as segments: x1, z1, x2, z2 for each, metres. */
  shore: Float32Array;
  /** The depth lines (`DEPTH_LINES`), as segments like the shore. */
  depths: Float32Array;
  /** Where one region of water meets the next, across the lake: z, and the lake's width there. */
  regionEdges: { z: number; minimumX: number; maximumX: number }[];
  /** The fog grid, as the rules keep it (`FOG`). */
  fog: { minimumX: number; minimumZ: number; cellMetres: number; columns: number; rows: number };
  /** One byte a fog cell: 1 where its middle is on the lake, the water the crew can travel. */
  lakeCells: Uint8Array;
}

/**
 * The pieces of the line where `values` crosses `level`, by marching squares, as segments x1, z1, x2, z2 in
 * metres. `values` is `samples` by `samples`, row by row from (`minimumX`, `minimumZ`), `step` metres apart.
 * A cell whose corners alternate (a saddle) is split by the value at its middle.
 */
export function contourSegments(
  values: Float32Array, samples: number, minimumX: number, minimumZ: number, step: number, level: number,
): Float32Array {
  const out: number[] = [];
  const at = (column: number, row: number): number => values[row * samples + column]! - level;
  // Where the line crosses between two corners, as a share of the way from the first.
  const cross = (first: number, second: number): number => (first === second ? 0.5 : first / (first - second));
  for (let row = 0; row < samples - 1; row += 1) {
    for (let column = 0; column < samples - 1; column += 1) {
      const northWest = at(column, row);
      const northEast = at(column + 1, row);
      const southEast = at(column + 1, row + 1);
      const southWest = at(column, row + 1);
      const index = (northWest > 0 ? 8 : 0) | (northEast > 0 ? 4 : 0) | (southEast > 0 ? 2 : 0) | (southWest > 0 ? 1 : 0);
      if (index === 0 || index === 15) continue;
      const x = minimumX + column * step;
      const z = minimumZ + row * step;
      // The four edges' crossing points: north, east, south, west.
      const north = (): [number, number] => [x + cross(northWest, northEast) * step, z];
      const east = (): [number, number] => [x + step, z + cross(northEast, southEast) * step];
      const south = (): [number, number] => [x + cross(southWest, southEast) * step, z + step];
      const west = (): [number, number] => [x, z + cross(northWest, southWest) * step];
      const segment = (first: [number, number], second: [number, number]): void => {
        out.push(first[0], first[1], second[0], second[1]);
      };
      const middleHigh = (northWest + northEast + southEast + southWest) / 4 > 0;
      switch (index) {
        case 1: case 14: segment(west(), south()); break;
        case 2: case 13: segment(south(), east()); break;
        case 3: case 12: segment(west(), east()); break;
        case 4: case 11: segment(north(), east()); break;
        case 6: case 9: segment(north(), south()); break;
        case 7: case 8: segment(west(), north()); break;
        case 5:
          // North-east and south-west high.
          if (middleHigh) { segment(west(), north()); segment(south(), east()); } else { segment(north(), east()); segment(west(), south()); }
          break;
        case 10:
          // North-west and south-east high.
          if (middleHigh) { segment(north(), east()); segment(west(), south()); } else { segment(west(), north()); segment(south(), east()); }
          break;
        default:
      }
    }
  }
  return Float32Array.from(out);
}

let chart: ChartGeometry | null = null;

/** The valley's chart. Worked out on first use (some tens of milliseconds) and kept. */
export function valleyChart(): ChartGeometry {
  if (chart) return chart;
  const sideMetres = CHART.radius * 2;
  const samples = Math.ceil(sideMetres / CHART_SAMPLE_METRES) + 1;
  const minimumX = CHART.centerX - CHART.radius;
  const minimumZ = CHART.centerZ - CHART.radius;
  const heights = new Float32Array(samples * samples);
  for (let row = 0; row < samples; row += 1) {
    const z = minimumZ + row * CHART_SAMPLE_METRES;
    for (let column = 0; column < samples; column += 1) {
      heights[row * samples + column] = terrainHeight(minimumX + column * CHART_SAMPLE_METRES, z);
    }
  }
  const contour = (level: number): Float32Array => contourSegments(heights, samples, minimumX, minimumZ, CHART_SAMPLE_METRES, level);
  const depthParts = DEPTH_LINES.map((depth) => contour(-depth));
  const depths = new Float32Array(depthParts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of depthParts) {
    depths.set(part, offset);
    offset += part.length;
  }
  const lakeCells = new Uint8Array(FOG.columns * FOG.rows);
  for (let row = 0; row < FOG.rows; row += 1) {
    for (let column = 0; column < FOG.columns; column += 1) {
      const x = FOG.minimumX + (column + 0.5) * FOG.cellMetres;
      const z = FOG.minimumZ + (row + 0.5) * FOG.cellMetres;
      lakeCells[row * FOG.columns + column] = terrainHeight(x, z) < 0 ? 1 : 0;
    }
  }
  // No line between regions: a region was a band of the valley between two lines of z, and is a lake now. Two
  // lakes meet at a narrows, which the shore's own line already draws.
  const regionEdges: ChartGeometry['regionEdges'] = [];
  chart = {
    minimumX, minimumZ, sideMetres, samples, sampleMetres: CHART_SAMPLE_METRES, heights,
    shore: contour(0), depths, regionEdges,
    fog: { minimumX: FOG.minimumX, minimumZ: FOG.minimumZ, cellMetres: FOG.cellMetres, columns: FOG.columns, rows: FOG.rows },
    lakeCells,
  };
  return chart;
}

const EVERY_CELL = new Uint8Array(FOG.columns * FOG.rows).fill(1);

/**
 * The mask the old painter draws under: every cell shown, always the same array. Nothing is hidden any more: this
 * goes with the old painter when the paper map lands (stage 7a).
 */
export function seenCells(): Uint8Array {
  return EVERY_CELL;
}

/** The share of the lake the crew has seen, 0 to 1. */
export function lakeSeenShare(cells: Uint8Array): number {
  const lake = valleyChart().lakeCells;
  let total = 0;
  let seen = 0;
  for (let cell = 0; cell < lake.length; cell += 1) {
    if (!lake[cell]) continue;
    total += 1;
    if (cells[cell]) seen += 1;
  }
  return total > 0 ? seen / total : 0;
}

// --- Pings ---------------------------------------------------------------------------------

/** A spot a crewmate marked for the crew: a mark on the map and the minimap, in that player's colour. */
export interface ChartPingModel {
  playerId: PlayerId;
  /** Where, in world metres. */
  x: number;
  z: number;
  /** The player's toque colour, `#rrggbb`: the colour the crew list and the compass know them by. */
  color: string;
}

let lastPings: unknown = null;
let lastPingModels: ChartPingModel[] = [];
const NO_PINGS: ChartPingModel[] = [];

/**
 * The pings standing, for the chart. The same array comes back while the state's list is the same one
 * (the rules replace it, they never change it in place), so whoever draws it can tell that nothing changed.
 */
export function chartPings(state: GameState): ChartPingModel[] {
  const source: unknown = state.pings;
  if (source === undefined) return NO_PINGS;
  if (source === lastPings) return lastPingModels;
  lastPings = source;
  lastPingModels = standingPings(state).map((ping) => ({
    playerId: ping.playerId, x: ping.x, z: ping.z, color: pingColour(ping.playerId),
  }));
  return lastPingModels;
}

/** One region's lake on the chart: the fog's cells that are its water, how far it runs, and where its name goes. */
export interface RegionLake {
  /** One for each of the fog's cells whose middle is water of this region. */
  cells: Uint8Array;
  /** The lake's northmost and southmost water, metres. */
  northZ: number;
  southZ: number;
  /** The middle of its widest water (the cell furthest from any shore): where its name goes on a chart seen whole. */
  labelX: number;
  labelZ: number;
  /** For each of the fog's cells that is this lake's water, metres from its middle to the nearest shore. 0 elsewhere. */
  rooms: Float32Array;
}

/** A name's box on the chart, world metres: its middle and its whole width and height. */
export interface NameBox { x: number; z: number; wide: number; tall: number }

/** The area two name boxes share, square metres: 0 when they do not meet. */
export function nameOverlap(first: NameBox, second: NameBox): number {
  const across = (first.wide + second.wide) / 2 - Math.abs(first.x - second.x);
  const down = (first.tall + second.tall) / 2 - Math.abs(first.z - second.z);
  return across > 0 && down > 0 ? across * down : 0;
}

/**
 * Where a region's name is written: on water of its lake that the crew has seen, where it lies least over the names
 * already on the chart (`taken`: the places', the regions' before it), and of those spots the widest water. `seen` is
 * the crew's chart, one byte a fog cell, or null for a chart shown whole. `clear` says it lies over no name at all:
 * with little water seen and a place close by there may be no such spot, and then the least covered one takes it.
 * Null when none of the lake's water has been seen: nothing is written on blank paper.
 */
export function regionNameSpot(lake: RegionLake, seen: Uint8Array | null, size: { wide: number; tall: number }, taken: readonly NameBox[]): { x: number; z: number; clear: boolean } | null {
  let best = -1;
  let bestCovered = Infinity;
  for (let cell = 0; cell < lake.cells.length; cell += 1) {
    if (!lake.cells[cell] || (seen && !seen[cell])) continue;
    // Nothing beats a spot that is clear and on wider water.
    if (bestCovered === 0 && lake.rooms[cell] <= lake.rooms[best]) continue;
    const box = { x: FOG.minimumX + ((cell % FOG.columns) + 0.5) * FOG.cellMetres, z: FOG.minimumZ + (Math.floor(cell / FOG.columns) + 0.5) * FOG.cellMetres, ...size };
    let covered = 0;
    for (const name of taken) covered += nameOverlap(box, name);
    if (covered < bestCovered || (covered === bestCovered && lake.rooms[cell] > lake.rooms[best])) {
      best = cell;
      bestCovered = covered;
    }
  }
  if (best < 0) return null;
  return {
    x: FOG.minimumX + ((best % FOG.columns) + 0.5) * FOG.cellMetres,
    z: FOG.minimumZ + (Math.floor(best / FOG.columns) + 0.5) * FOG.cellMetres,
    clear: bestCovered === 0,
  };
}

let regionLakes: Map<RegionId, RegionLake> | null = null;

/**
 * Each region as the lake country has it: the water that is that region's (`countryRegion`), not a band of z across
 * a valley. Worked out once, on the fog's own cells, so "has anyone seen this lake" is a walk of two arrays.
 */
export function regionLake(regionId: RegionId): RegionLake {
  if (!regionLakes) {
    regionLakes = new Map();
    const widest = new Map<RegionId, number>();
    for (const region of REGIONS) {
      regionLakes.set(region.id, {
        cells: new Uint8Array(FOG.columns * FOG.rows), northZ: Infinity, southZ: -Infinity, labelX: 0, labelZ: 0,
        rooms: new Float32Array(FOG.columns * FOG.rows),
      });
    }
    for (let row = 0; row < FOG.rows; row += 1) {
      for (let column = 0; column < FOG.columns; column += 1) {
        const x = FOG.minimumX + (column + 0.5) * FOG.cellMetres;
        const z = FOG.minimumZ + (row + 0.5) * FOG.cellMetres;
        const room = -shoreGap(x, z);
        if (room <= 0) continue;
        const id = countryRegion(x, z);
        const lake = regionLakes.get(id)!;
        lake.cells[row * FOG.columns + column] = 1;
        lake.rooms[row * FOG.columns + column] = room;
        lake.northZ = Math.min(lake.northZ, z - FOG.cellMetres / 2);
        lake.southZ = Math.max(lake.southZ, z + FOG.cellMetres / 2);
        if (room > (widest.get(id) ?? 0)) {
          widest.set(id, room);
          lake.labelX = x;
          lake.labelZ = z;
        }
      }
    }
  }
  return regionLakes.get(regionId)!;
}
