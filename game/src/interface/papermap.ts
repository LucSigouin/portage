/**
 * The paper map, as a list: everything the ink and wash map is made of, worked out from the lake data alone
 * (`data/lakes.ts`) and its pure functions (`sim/lakes.ts`). No drawing here, no canvas, no DOM, and no words: the
 * list holds numbers only, so nothing painted from it can name a place the crew has not visited. A place's name is
 * written on top by the panel, once it is earned.
 *
 * Two painters read the same list: the game (a hidden canvas, painted once, the map panel and the minimap are
 * windows onto it) and `tools/lake-preview.mjs` (an SVG). Everything is in metres of the world, north at -z.
 *
 * The hand's unevenness (where a tree stands, which ripple is skipped) comes from the layout's seed: the same list
 * on every run.
 */
import { LAKE_BOX } from '../data/lakes.ts';
import type { LakeLayout } from '../data/lakes.ts';
import { isMarsh, lakeGrid, lakeNoise, landHeight, shoreDistance, trailDistance } from '../sim/lakes.ts';

/** A line on the map: points as x, z pairs in metres. `closed` when it comes back to its start. */
export interface PaperLine { closed: boolean; points: number[] }
/** A small drawn mark at a spot. `size` scales it (1 is the plain size). */
export interface PaperSpot { x: number; z: number; size: number }

export interface PaperMap {
  /** The sheet: the country's box, metres. */
  westX: number; eastX: number; northZ: number; southZ: number;
  /** Where the land meets the water. */
  shore: PaperLine[];
  /** The water's deeper washes, lightest first: lines of equal room from the shore, metres (`depthRooms`). */
  deeps: { room: number; lines: PaperLine[] }[];
  /** The land's contour lines, every `CONTOUR_STEP` metres up from the water. */
  contours: { level: number; lines: PaperLine[] }[];
  /** Small drawn conifers, sorted north to south so a nearer one is drawn over a farther one. */
  trees: PaperSpot[];
  /** Marsh tufts in the low wet ground. */
  tufts: PaperSpot[];
  /** Short pen strokes on open water. `size` is the stroke's length, metres. */
  ripples: PaperSpot[];
  /** Walked trails, dashed: the portages (and whatever trails the lake data grows). */
  trails: PaperLine[];
  /** A tent at each place's camp. */
  tents: PaperSpot[];
  /** The launch: where the journey starts. */
  launch: PaperSpot;
}

/** Metres between two contour lines. */
export const CONTOUR_STEP = 5;
/** The contour levels drawn, metres above the water. */
export const CONTOUR_LEVELS = [5, 10, 15, 20, 25, 30] as const;
/** The water's washes: metres of room from the nearest shore at which each begins. */
export const DEPTH_ROOMS = [14, 38, 80] as const;

const SHORE_CELL = 5;
const HILL_CELL = 10;

/**
 * The lines where `field` crosses `level`, by marching squares, joined end to end into chains. `field` is `columns`
 * by `rows`, row by row from the north-west; sample (column, row) sits at the middle of its cell of `cell` metres.
 */
export function contourLines(
  field: ArrayLike<number>, columns: number, rows: number, level: number, cell: number, westX: number, northZ: number,
): PaperLine[] {
  const value = (column: number, row: number): number => field[row * columns + column]!;
  const segments: [number, number][] = [];
  const byEdge = new Map<number, number[]>();
  // An edge is numbered 2 * its north-west sample for the one running east, plus 1 for the one running south.
  const crossing = (edge: number): [number, number] => {
    const vertical = edge % 2 === 1;
    const index = (edge - (vertical ? 1 : 0)) / 2;
    const column = index % columns;
    const row = (index - column) / columns;
    const first = value(column, row);
    const second = vertical ? value(column, row + 1) : value(column + 1, row);
    const along = first === second ? 0.5 : (level - first) / (second - first);
    return vertical ? [column, row + along] : [column + along, row];
  };
  const add = (first: number, second: number): void => {
    const index = segments.length;
    segments.push([first, second]);
    for (const edge of [first, second]) {
      const list = byEdge.get(edge);
      if (list) list.push(index); else byEdge.set(edge, [index]);
    }
  };
  for (let row = 0; row < rows - 1; row += 1) {
    for (let column = 0; column < columns - 1; column += 1) {
      const top = 2 * (row * columns + column);
      const bottom = 2 * ((row + 1) * columns + column);
      const left = top + 1;
      const right = 2 * (row * columns + column + 1) + 1;
      const kind = (value(column, row) >= level ? 8 : 0) | (value(column + 1, row) >= level ? 4 : 0)
        | (value(column + 1, row + 1) >= level ? 2 : 0) | (value(column, row + 1) >= level ? 1 : 0);
      switch (kind) {
        case 1: case 14: add(left, bottom); break;
        case 2: case 13: add(bottom, right); break;
        case 3: case 12: add(left, right); break;
        case 4: case 11: add(top, right); break;
        case 6: case 9: add(top, bottom); break;
        case 7: case 8: add(top, left); break;
        case 5: add(top, left); add(bottom, right); break;
        case 10: add(top, right); add(left, bottom); break;
        default: break;
      }
    }
  }
  const used = new Uint8Array(segments.length);
  const lines: PaperLine[] = [];
  for (let start = 0; start < segments.length; start += 1) {
    if (used[start]) continue;
    used[start] = 1;
    const edges: number[] = [segments[start]![0], segments[start]![1]];
    for (const forward of [true, false]) {
      for (;;) {
        const tip = forward ? edges[edges.length - 1]! : edges[0]!;
        const next = (byEdge.get(tip) ?? []).find((index) => !used[index]);
        if (next === undefined) break;
        used[next] = 1;
        const other = segments[next]![0] === tip ? segments[next]![1] : segments[next]![0];
        if (forward) edges.push(other); else edges.unshift(other);
      }
    }
    const closed = edges.length > 3 && edges[0] === edges[edges.length - 1];
    const points: number[] = [];
    for (const edge of closed ? edges.slice(0, -1) : edges) {
      const [column, row] = crossing(edge);
      points.push(westX + (column + 0.5) * cell, northZ + (row + 0.5) * cell);
    }
    lines.push({ closed, points });
  }
  return lines;
}

const lists = new Map<string, PaperMap>();

/** Metres of forest left off round a camp that is not one of the layout's own slots. */
const CAMP_CLEARING = 40;

/**
 * The paper map of a layout, as a list. Worked out once (about a second), then the same object.
 *
 * `camps` is where the tents go. A layout has more slots for a place than the game seats places on (24 slots for
 * 15 places on the braid, and two places sit on slots of the game's own, `OWN_SLOTS` in `data/country.ts`), so the
 * game hands in its places' own spots. Left out, every slot of the layout gets a tent: the bare layout's picture.
 */
export function paperMap(layout: LakeLayout, camps: readonly { x: number; z: number }[] = layout.places): PaperMap {
  const key = `${layout.id}:${camps.map((camp) => `${camp.x},${camp.z}`).join(';')}`;
  const kept = lists.get(key);
  if (kept) return kept;
  const { westX, eastX, northZ, southZ } = LAKE_BOX;
  /** A fixed 0..1 number from two whole numbers: the hand's small unevenness, the same on every run. */
  const chance = (a: number, b: number): number => (lakeNoise(a * 7.31 + 0.5, b * 5.17 + 0.5, 1, layout.seed + 97) + 1) / 2;

  const grid = lakeGrid(layout, SHORE_CELL);
  const inward = Float32Array.from(grid.shore, (gap) => -gap);
  const shore = contourLines(inward, grid.columns, grid.rows, 0, SHORE_CELL, westX, northZ);
  const deeps = DEPTH_ROOMS.map((room) => ({ room, lines: contourLines(grid.clearance, grid.columns, grid.rows, room, SHORE_CELL, westX, northZ) }));

  const hillColumns = Math.round((eastX - westX) / HILL_CELL);
  const hillRows = Math.round((southZ - northZ) / HILL_CELL);
  const heights = new Float32Array(hillColumns * hillRows);
  for (let row = 0; row < hillRows; row += 1) {
    for (let column = 0; column < hillColumns; column += 1) {
      // The sheet's own edge counts as water, so every contour closes on the paper.
      const edge = row === 0 || column === 0 || row === hillRows - 1 || column === hillColumns - 1;
      heights[row * hillColumns + column] = edge ? -1 : landHeight(layout, westX + (column + 0.5) * HILL_CELL, northZ + (row + 0.5) * HILL_CELL);
    }
  }
  const contours = CONTOUR_LEVELS.map((level) => ({ level, lines: contourLines(heights, hillColumns, hillRows, level, HILL_CELL, westX, northZ) }));

  const ripples: PaperSpot[] = [];
  for (let z = northZ + 30; z < southZ; z += 34) {
    for (let x = westX + 30; x < eastX; x += 46) {
      const row = Math.round(z / 34);
      const column = Math.round(x / 46);
      const spotX = x + (chance(column, row) - 0.5) * 36;
      const spotZ = z + (chance(row, column + 50) - 0.5) * 24;
      if (chance(column + 9, row + 9) < 0.35 || shoreDistance(layout, spotX, spotZ) > -16) continue;
      ripples.push({ x: spotX, z: spotZ, size: 8 + chance(column + 3, row) * 12 });
    }
  }

  const tufts: PaperSpot[] = [];
  for (let z = northZ + 20; z < southZ; z += 13) {
    for (let x = westX + 20; x < eastX; x += 13) {
      const row = Math.round(z / 13);
      const column = Math.round(x / 13);
      const spotX = x + (chance(column, row + 200) - 0.5) * 11;
      const spotZ = z + (chance(row + 300, column) - 0.5) * 11;
      if (!isMarsh(layout, spotX, spotZ) || chance(column + 5, row + 400) < 0.25) continue;
      tufts.push({ x: spotX, z: spotZ, size: 1 });
    }
  }

  // Forest: thicker on the slopes, none on marsh, trails, camps or bare hilltops.
  const keepClear: [number, number, number][] = [
    ...layout.places.map((place): [number, number, number] => [place.x, place.z, place.room + 16]),
    ...camps.map((camp): [number, number, number] => [camp.x, camp.z, CAMP_CLEARING]),
    [layout.spawn.x, layout.spawn.z, 34], [layout.goal.x, layout.goal.z, 40],
  ];
  const trees: PaperSpot[] = [];
  for (let z = northZ + 14; z < southZ - 8; z += 21) {
    for (let x = westX + 12; x < eastX - 8; x += 21) {
      const row = Math.round(z / 21);
      const column = Math.round(x / 21);
      const spotX = x + (chance(column + 600, row) - 0.5) * 19;
      const spotZ = z + (chance(row, column + 700) - 0.5) * 19;
      if (shoreDistance(layout, spotX, spotZ) < 7) continue;
      const wood = 0.5 + 0.5 * lakeNoise(spotX, spotZ, 190, layout.seed + 71);
      const height = landHeight(layout, spotX, spotZ);
      const thin = height > 24 ? 0.5 : height < 1 ? 1 : 0.22;
      if (chance(column + 800, row + 800) < thin + (1 - wood) * 0.45) continue;
      if (isMarsh(layout, spotX, spotZ) || trailDistance(layout, spotX, spotZ) < 13) continue;
      if (keepClear.some(([clearX, clearZ, radius]) => Math.hypot(spotX - clearX, spotZ - clearZ) < radius)) continue;
      trees.push({ x: spotX, z: spotZ, size: 0.8 + chance(column, row + 900) * 0.55 });
    }
  }
  trees.sort((first, second) => first.z - second.z);

  const trails: PaperLine[] = [];
  for (const link of layout.links) {
    if (link.kind !== 'portage') continue;
    trails.push({ closed: false, points: link.path.flatMap((spot) => [spot.x, spot.z]) });
  }

  const map: PaperMap = {
    westX, eastX, northZ, southZ, shore, deeps, contours, trees, tufts, ripples, trails,
    tents: camps.map((camp) => ({ x: camp.x, z: camp.z, size: 1 })),
    launch: { x: layout.spawn.x, z: layout.spawn.z, size: 1 },
  };
  lists.set(key, map);
  return map;
}
