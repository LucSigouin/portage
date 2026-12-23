/**
 * The paper map, as a list: everything the ink and wash map is made of, worked out from the lake data alone
 * (`data/lakes.ts`) and its pure functions (`sim/lakes.ts`). No drawing here, no canvas, no DOM, and no words: the
 * list holds numbers only, so nothing painted from it can name a place the crew has not visited. A place's name is
 * written on top by the panel, once it is earned.
 *
 * The game paints the list on a hidden canvas, once, and the map panel is a window onto it. Everything is in metres
 * of the world, north at -z.
 *
 * The hand's unevenness (where a tree stands, which ripple is skipped) comes from the layout's seed: the same list
 * on every run.
 */
import { MAIN_CARRIES, FALLS, fallsPoint } from '../data/falls.ts';
import { bypasses } from '../data/river.ts';
import { LAKE_BOX } from '../data/lakes.ts';
import type { LakeLayout } from '../data/lakes.ts';
import { PUT_IN } from '../data/putin.ts';
import { ROAD, BRIDGE, roadCentre } from '../data/road.ts';
import { GATE, gateBow, gatePoint } from '../data/gate.ts';
import { COUNTRY } from '../data/country.ts';
import { ISLANDS, spotPosition } from '../data/world.ts';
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
  /**
   * Form lines: the lines a hand draws over the land to show its lie, finer than the contours and livelier, every
   * `FORM_STEP` metres of the ground's height with a strong roll added (`lakeNoise`), so a knoll gets its rings and
   * the flats their swirls as on Luc's pick (about 10 m apart on the ground). They are the look of the ground, not a survey: the true heights are
   * `contours`.
   */
  forms: PaperLine[];
  /** Small stones and rocks along the shores, on the land side. */
  rocks: PaperSpot[];
  /**
   * Animals drawn on the map, plain silhouettes, as on Luc's pick: `kind` is one of `BEAST_KINDS` by its index (a
   * number, so the list holds no word). Loons on open water, the others on open ground.
   */
  beasts: { kind: number; x: number; z: number }[];
  /** Pen lines on the land that follow the shore in, the hand going round the water's edge again on the bank. */
  banks: { room: number; lines: PaperLine[] }[];
  /** Pen lines in the water that follow the shore out, like a hand drawing the water's edge again and again. */
  waterlines: { room: number; lines: PaperLine[] }[];
  /** Small drawn conifers, sorted north to south so a nearer one is drawn over a farther one. */
  trees: PaperSpot[];
  /** Marsh tufts in the low wet ground. */
  tufts: PaperSpot[];
  /** Short pen strokes on open water. `size` is the stroke's length, metres. */
  ripples: PaperSpot[];
  /** Walked trails, dashed: the portages, and the camp trails when the lake data has them (`layout.trails`). */
  trails: PaperLine[];
  dam?: PaperLine;
  falls?: PaperLine[];
  /** A tent at each place's camp. */
  tents: PaperSpot[];
  /** The launch: where the journey starts. */
  launch: PaperSpot;
  access?: { road: PaperLine; bridge: PaperLine };
  /** The compass rose, in the corner of the sheet with the most dry land and nothing of note: `size` is its reach, metres. */
  compass: PaperSpot;
}

/**
 * Metres between two contour lines. Two, so a hill of 30 m carries fifteen rings, as the hills of Luc's pick do
 * (`scratch/paper-map/out/ink-wash.png`). Was 5 (six rings to the highest hill).
 */
export const CONTOUR_STEP = 2;
/** The contour levels drawn, metres above the water: every `CONTOUR_STEP` to the country's highest ground (34 m). */
export const CONTOUR_LEVELS: readonly number[] = Array.from({ length: 17 }, (_, index) => (index + 1) * CONTOUR_STEP);
/** The shore drawn again out on the water, metres of room from the shore. */
export const WATERLINE_ROOMS = [5, 11, 19, 30] as const;
/** The shore drawn again up the bank, metres inland. */
export const BANK_ROOMS = [5, 11, 18, 27] as const;
/** Metres between two form lines. */
export const FORM_STEP = 1;
/** The animals drawn, by index in `beasts[].kind`. */
export const BEAST_KINDS = ['loon', 'moose', 'bear', 'wolf'] as const;
/** The compass rose's reach, metres. */
export const COMPASS_REACH = 130;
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

/**
 * Where the compass rose goes: of the four corners of the sheet, the one whose rose would lie most over dry land and
 * least near a camp or the launch. Its middle is `COMPASS_REACH` and a margin in from both edges.
 */
function compassSpot(layout: LakeLayout, camps: readonly { x: number; z: number }[]): PaperSpot {
  const { westX, eastX, northZ, southZ } = LAKE_BOX;
  const inset = COMPASS_REACH + 40;
  let best: PaperSpot = { x: westX + inset, z: southZ - inset, size: COMPASS_REACH };
  let bestScore = -Infinity;
  // South-west first: where Luc's pick has it, and the winner of a tie.
  for (const [x, z] of [[westX + inset, southZ - inset], [eastX - inset, southZ - inset], [westX + inset, northZ + inset], [eastX - inset, northZ + inset]] as const) {
    let dry = 0;
    for (let step = 0; step < 64; step += 1) {
      const angle = (step / 64) * Math.PI * 2 * 5;
      const reach = (COMPASS_REACH * (step + 1)) / 64;
      if (shoreDistance(layout, x + Math.sin(angle) * reach, z + Math.cos(angle) * reach) > 0) dry += 1;
    }
    // Away from the camps, the launch and every place of the layout: a place's name is written beside it.
    const crowded = [...camps, layout.spawn].some((spot) => Math.hypot(spot.x - x, spot.z - z) < COMPASS_REACH + 30)
      || layout.places.some((place) => Math.hypot(place.x - x, place.z - z) < COMPASS_REACH + 330) ? 64 : 0;
    const score = dry - crowded;
    if (score > bestScore) {
      bestScore = score;
      best = { x, z, size: COMPASS_REACH };
    }
  }
  return best;
}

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

  // The lake generator's generic starting point predates the playable landing.
  const kettle = layout.id === COUNTRY.id;
  const launch = kettle ? PUT_IN.canoe : layout.spawn;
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
  const rolled = new Float32Array(heights.length);
  for (let row = 0; row < hillRows; row += 1) {
    for (let column = 0; column < hillColumns; column += 1) {
      const index = row * hillColumns + column;
      const height = heights[index]!;
      const x = westX + (column + 0.5) * HILL_CELL;
      const z = northZ + (row + 0.5) * HILL_CELL;
      // Water and the sheet's edge stay below every line; the roll fades in up the first metre of land.
      // Half the true rise and a strong roll, so the knolls get their rings as a hand draws them, not a survey.
      rolled[index] = height <= 0.3 ? -1 : 0.9 * height + Math.min(1, height) * (9 * lakeNoise(x, z, 130, layout.seed + 5) + 6 * lakeNoise(x, z, 60, layout.seed + 6));
    }
  }
  const forms: PaperLine[] = [];
  for (let level = FORM_STEP; level < 52; level += FORM_STEP) {
    forms.push(...contourLines(rolled, hillColumns, hillRows, level, HILL_CELL, westX, northZ));
  }

  const ripples: PaperSpot[] = [];
  for (let z = northZ + 20; z < southZ; z += 22) {
    for (let x = westX + 20; x < eastX; x += 30) {
      const row = Math.round(z / 22);
      const column = Math.round(x / 30);
      const spotX = x + (chance(column, row) - 0.5) * 24;
      const spotZ = z + (chance(row, column + 50) - 0.5) * 16;
      if (chance(column + 9, row + 9) < 0.3 || shoreDistance(layout, spotX, spotZ) > -12) continue;
      ripples.push({ x: spotX, z: spotZ, size: 7 + chance(column + 3, row) * 13 });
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

  const banks = BANK_ROOMS.map((room) => ({ room, lines: contourLines(grid.shore, grid.columns, grid.rows, room, SHORE_CELL, westX, northZ) }));
  const waterlines = WATERLINE_ROOMS.map((room) => ({ room, lines: contourLines(grid.clearance, grid.columns, grid.rows, room, SHORE_CELL, westX, northZ) }));
  const compass = compassSpot(layout, camps);

  // Forest: thicker on the slopes, none on marsh, trails, camps, bare hilltops or under the compass rose.
  const keepClear: [number, number, number][] = [
    [compass.x, compass.z, compass.size + 10],
    ...layout.places.map((place): [number, number, number] => [place.x, place.z, place.room + 16]),
    ...camps.map((camp): [number, number, number] => [camp.x, camp.z, CAMP_CLEARING]),
    [launch.x, launch.z, 34], [layout.goal.x, layout.goal.z, 40],
  ];
  const trees: PaperSpot[] = [];
  for (let z = northZ + 14; z < southZ - 8; z += 21) {
    for (let x = westX + 12; x < eastX - 8; x += 21) {
      const row = Math.round(z / 21);
      const column = Math.round(x / 21);
      const spotX = x + (chance(column + 600, row) - 0.5) * 19;
      const spotZ = z + (chance(row, column + 700) - 0.5) * 19;
      if (shoreDistance(layout, spotX, spotZ) < 7) continue;
      // Stands and openings: two rolls of the land's wood, one broad and one close, so the trees come in clumps.
      const wood = 0.5 + 0.35 * lakeNoise(spotX, spotZ, 190, layout.seed + 71) + 0.25 * lakeNoise(spotX, spotZ, 60, layout.seed + 73);
      const height = landHeight(layout, spotX, spotZ);
      const thin = height > 24 ? 0.45 : height < 1 ? 1 : 0.12;
      if (chance(column + 800, row + 800) < thin + (1 - wood) * 0.95) continue;
      if (isMarsh(layout, spotX, spotZ) || trailDistance(layout, spotX, spotZ) < 13) continue;
      if (keepClear.some(([clearX, clearZ, radius]) => Math.hypot(spotX - clearX, spotZ - clearZ) < radius)) continue;
      trees.push({ x: spotX, z: spotZ, size: 0.8 + chance(column, row + 900) * 0.55 });
    }
  }
  trees.sort((first, second) => first.z - second.z);

  // Rocks: every few metres along each shore, now and then a stone just ashore.
  const rocks: PaperSpot[] = [];
  let rockCount = 0;
  for (const line of shore) {
    for (let index = 0; index + 3 < line.points.length; index += 2) {
      rockCount += 1;
      if (chance(rockCount, 1201) > 0.09) continue;
      const x = line.points[index]!;
      const z = line.points[index + 1]!;
      // Step a metre or two inland, across the shore's line.
      const alongX = line.points[index + 2]! - x;
      const alongZ = line.points[index + 3]! - z;
      const length = Math.hypot(alongX, alongZ) || 1;
      for (const side of [1, -1]) {
        const rockX = x - (alongZ / length) * side * 2.2;
        const rockZ = z + (alongX / length) * side * 2.2;
        if (shoreDistance(layout, rockX, rockZ) > 0.5) {
          rocks.push({ x: rockX, z: rockZ, size: 0.6 + chance(rockCount, 1301) * 0.9 });
          break;
        }
      }
    }
  }

  // Animals: loons out on the open water, and on open ground a moose, a bear or a wolf, well apart from each other,
  // from every camp, trail and the launch. A scan of the sheet in a fixed order, so the same animals every run.
  const beasts: { kind: number; x: number; z: number }[] = [];
  const clear = (x: number, z: number, apart: number): boolean =>
    beasts.every((beast) => Math.hypot(beast.x - x, beast.z - z) > apart)
    && keepClear.every(([clearX, clearZ, radius]) => Math.hypot(x - clearX, z - clearZ) > radius + 40)
    && trailDistance(layout, x, z) > 40;
  for (let z = northZ + 120; z < southZ - 120; z += 37) {
    for (let x = westX + 120; x < eastX - 120; x += 41) {
      const row = Math.round(z / 37);
      const column = Math.round(x / 41);
      if (chance(column + 1500, row + 1500) > 0.2) continue;
      const room = -shoreDistance(layout, x, z);
      if (room > 45) {
        if (clear(x, z, 260)) beasts.push({ kind: 0, x, z });
      } else if (room < -60 && !isMarsh(layout, x, z) && landHeight(layout, x, z) < 26 && clear(x, z, 420)) {
        beasts.push({ kind: 1 + Math.floor(chance(column + 1700, row) * 3), x, z });
      }
    }
  }

  const trails: PaperLine[] = [];
  for (const link of kettle ? [...layout.links, ...MAIN_CARRIES, ...bypasses] : layout.links) {
    if (link.kind !== 'portage') continue;
    trails.push({ closed: false, points: link.path.flatMap((spot) => [spot.x, spot.z]) });
  }
  // The camp trails up the hills (the bush rule's, stage 4: `LakeLayout.trails`), read when the data has them.
  for (const trail of (layout as { trails?: readonly { path: readonly { x: number; z: number }[] }[] }).trails ?? []) {
    trails.push({ closed: false, points: trail.path.flatMap((spot) => [spot.x, spot.z]) });
  }

  const map: PaperMap = {
    westX, eastX, northZ, southZ, shore, deeps, contours, forms, rocks, beasts, banks, waterlines, trees, tufts, ripples, trails,
    tents: camps.map((camp) => ({ x: camp.x, z: camp.z, size: 1 })),
    launch: { x: launch.x, z: launch.z, size: 1 },
    compass,
  };
  if (kettle) {
    map.falls = FALLS.map(f => {
      const points: number[] = [];
      for (let i = -6; i <= 6; i++) {
        const p = fallsPoint(f, Math.sin(i * 1.2) * 2, f.span * i / 6);
        points.push(p.x, p.z);
      }
      return { closed: false, points };
    });
    const logs: number[] = [];
    for (let across = -GATE.halfSpan; across <= GATE.halfSpan; across += 5) {
      const point = gatePoint(gateBow(across), across);
      logs.push(point.x, point.z);
    }
    map.dam = { closed: false, points: logs };
    const points: number[] = [];
    for (let z = ROAD.start; z < ROAD.stop; z += 4) points.push(roadCentre(z), z);
    points.push(roadCentre(ROAD.stop), ROAD.stop);
    map.access = {
      road: { closed: false, points },
      bridge: { closed: false, points: [BRIDGE.x, BRIDGE.north, BRIDGE.x, BRIDGE.south] },
    };
  }
  lists.set(key, map);
  return map;
}

/**
 * The game's own paper map: the country (`data/country.ts`), with a tent at each place that has a camp, where its
 * fire is (`spotPosition` of its camp). Six of the fifteen places have one; the rest get nothing drawn for them.
 */
export function gamePaperMap(): PaperMap {
  return paperMap(COUNTRY, GAME_CAMPS);
}

const GAME_CAMPS: readonly { x: number; z: number }[] = ISLANDS
  .filter((island) => island.camp !== null)
  .map((island) => spotPosition(island, island.camp!.spot));
