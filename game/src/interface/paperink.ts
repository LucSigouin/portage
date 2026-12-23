/**
 * The paper map's ink and wash: the list (`papermap.ts`) turned into layers of paths with their colours, in the look
 * of Luc's pick (`scratch/paper-map/out/ink-wash.png`). The game paints the layers on a hidden canvas (`chart.ts`,
 * `new Path2D(d)` for each).
 *
 * Bottom to top: the land's wash, green in the low ground going to bare cream on the hilltops; a pale beach rim; the
 * water's wash, a little deeper blue away from the shore; the shore drawn again and again out on the water; ripples;
 * the contours, every 2 m, in brown ink broken like a pen's; marsh tufts; the shore in black ink, twice; the forest,
 * small drawn spruces; the trails dashed in rust; the tents; the launch; the compass rose (no letters); the folds.
 *
 * Every path is in world metres (x east, z south). Widths are given in pixels of the game's sheet
 * (`SHEET_PIXELS_PER_METRE`) and turned into metres here, so the sheet is drawn at the size it was designed at.
 * No layer holds a word: text is never painted on the map (a place's name is written over it by the panel).
 */
import type { PaperLine, PaperMap, PaperSpot } from './papermap.ts';

/** Pixels of the game's hidden sheet to a metre of the world: 2200 by 3000 m is 1320 by 1800 pixels. */
export const SHEET_PIXELS_PER_METRE = 0.6;

const px = (pixels: number): number => pixels / SHEET_PIXELS_PER_METRE;

export interface InkLayer {
  /** What the layer is, for a test or a reader: never drawn. */
  part: string;
  /** SVG path data in metres. */
  d: string;
  fill?: string;
  fillRule?: 'evenodd' | 'nonzero';
  stroke?: string;
  /** Pen width, metres. */
  width?: number;
  /** Dashes, metres. */
  dash?: readonly number[];
  opacity?: number;
  /** A soft edge, metres of blur: the wash bleeding into the paper. A painter may leave it out. */
  soften?: number;
}

// --- Colours, sampled from Luc's pick ---------------------------------------------------

export const PAPER_COLOUR = '#ddd1b3';
const INK = '#2b2823';
const BROWN_INK = '#76623f';
const RUST = '#ad4a2c';
const CREAM = '#ece2c6';
/** Land, from the low green ground to the bare hilltops: colour stops by metres above the water. Green most of the way up. */
const LAND_STOPS: readonly (readonly [number, string])[] = [[0, '#b6b88b'], [6, '#bdbe93'], [14, '#c6c49d'], [20, '#d0cca8'], [25, '#dad3b4'], [30, '#e1d9bd'], [34, '#e5dcc2']];

function landColour(level: number): string {
  let index = 1;
  while (index < LAND_STOPS.length - 1 && LAND_STOPS[index]![0] < level) index += 1;
  const [lowLevel, low] = LAND_STOPS[index - 1]!;
  const [highLevel, high] = LAND_STOPS[index]!;
  const share = Math.max(0, Math.min(1, (level - lowLevel) / (highLevel - lowLevel)));
  const channel = (colour: string, at: number): number => parseInt(colour.slice(1 + at * 2, 3 + at * 2), 16);
  return `#${[0, 1, 2].map((at) => Math.round(channel(low, at) + (channel(high, at) - channel(low, at)) * share).toString(16).padStart(2, '0')).join('')}`;
}
const WATER = '#b2d0dc';
const WATER_DEEPS = ['#a7c9d8', '#9dc2d3', '#93bbce'];
const WATER_INK = '#5d89a6';
const FOREST_FILL = '#6f8656';
const FOREST_INK = '#2f3d27';
const MARSH_INK = '#56633a';

// --- Paths --------------------------------------------------------------------------------

const n = (value: number): string => (Math.round(value * 10) / 10).toString();

/**
 * A line as path data, rounded off by quadratic curves through the midpoints, so a hand drew it, not a grid.
 * `wobble` moves each point up to half that many metres either way, the same way every time: a hand's tremor.
 */
function lineData(line: PaperLine, least = 0, wobble = 0, salt = 0): string {
  const points = wobble > 0
    ? line.points.map((value, index) => value + (chance(index + salt * 7919, 31) - 0.5) * wobble)
    : line.points;
  const count = points.length / 2;
  if (count < 2) return '';
  if (least > 0) {
    let length = 0;
    for (let index = 2; index < points.length; index += 2) length += Math.hypot(points[index]! - points[index - 2]!, points[index + 1]! - points[index - 1]!);
    if (length < least) return '';
  }
  const x = (index: number): number => points[(index % count) * 2]!;
  const z = (index: number): number => points[(index % count) * 2 + 1]!;
  if (count < 3) return `M${n(x(0))} ${n(z(0))}L${n(x(1))} ${n(z(1))}`;
  if (line.closed) {
    let d = `M${n((x(0) + x(1)) / 2)} ${n((z(0) + z(1)) / 2)}`;
    for (let index = 1; index <= count; index += 1) d += `Q${n(x(index))} ${n(z(index))} ${n((x(index) + x(index + 1)) / 2)} ${n((z(index) + z(index + 1)) / 2)}`;
    return `${d}Z`;
  }
  let d = `M${n(x(0))} ${n(z(0))}`;
  for (let index = 1; index < count - 1; index += 1) d += `Q${n(x(index))} ${n(z(index))} ${n((x(index) + x(index + 1)) / 2)} ${n((z(index) + z(index + 1)) / 2)}`;
  return `${d}L${n(x(count - 1))} ${n(z(count - 1))}`;
}

const linesData = (lines: readonly PaperLine[], least = 0, wobble = 0): string =>
  lines.map((line, index) => lineData(line, least, wobble, index)).join('');

/** A fixed 0..1 number from a whole number and a salt: a hand's small unevenness, the same on every run. */
function chance(index: number, salt: number): number {
  let hash = Math.imul(index ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 0x632be5ab, 0xc2b2ae35);
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  hash ^= hash >>> 13;
  return ((hash >>> 0) % 10000) / 10000;
}

/** A small spruce, its foot at (x, z): three tiers, wider down, and its trunk. Metres. */
function spruce(spot: PaperSpot): { body: string; trunk: string } {
  const tall = px(16) * spot.size;
  const wide = px(4.2) * spot.size;
  const { x } = spot;
  const z = spot.z;
  const pts: [number, number][] = [
    [0, -tall], [wide * 0.42, -tall * 0.66], [wide * 0.22, -tall * 0.64], [wide * 0.72, -tall * 0.36], [wide * 0.38, -tall * 0.35],
    [wide, -tall * 0.06], [-wide, -tall * 0.06], [-wide * 0.38, -tall * 0.35], [-wide * 0.72, -tall * 0.36], [-wide * 0.22, -tall * 0.64],
    [-wide * 0.42, -tall * 0.66],
  ];
  const body = `M${pts.map(([dx, dz]) => `${n(x + dx)} ${n(z + dz)}`).join('L')}Z`;
  return { body, trunk: `M${n(x)} ${n(z - tall * 0.08)}L${n(x)} ${n(z + px(1.7) * spot.size)}` };
}

/** A ripple: a pen stroke that rises and falls once, like a wave drawn in one go, `size` metres long. */
function ripple(spot: PaperSpot): string {
  const half = spot.size * 0.5;
  const lift = px(1.1);
  return `M${n(spot.x - half)} ${n(spot.z)}q${n(half * 0.5)} ${n(-lift)} ${n(half)} 0t${n(half)} 0`;
}

/** A marsh tuft: three blades and the ground under them. */
function tuft(spot: PaperSpot): string {
  const { x, z } = spot;
  const u = px(1);
  return `M${n(x - 2 * u)} ${n(z)}l${n(-1.1 * u)} ${n(-3.2 * u)}M${n(x)} ${n(z)}l0 ${n(-4.2 * u)}M${n(x + 2 * u)} ${n(z)}l${n(1.1 * u)} ${n(-3.2 * u)}`
    + `M${n(x - 3.4 * u)} ${n(z + 0.9 * u)}l${n(6.8 * u)} 0`;
}

/** Metres on the sheet, shared with the lettering so it can clear the pole and hem. */
export const TENT_INK = { halfWidth: px(8), base: px(4), poleHeight: px(14.5), stroke: px(.9) } as const;

/** A tent at a camp: a rust ridge tent, its door open, a pole tip out of its peak. */
function tent(spot: PaperSpot): { body: string; door: string; pole: string; halo: string } {
  const u = px(1);
  const { x } = spot;
  const { base, halfWidth, poleHeight } = TENT_INK;
  const z = spot.z + base;
  return {
    halo: `M${n(x + 11 * u)} ${n(z - 5 * u)}A${n(11 * u)} ${n(11 * u)} 0 1 0 ${n(x - 11 * u)} ${n(z - 5 * u)}A${n(11 * u)} ${n(11 * u)} 0 1 0 ${n(x + 11 * u)} ${n(z - 5 * u)}Z`,
    body: `M${n(x)} ${n(z - 12 * u)}L${n(x + halfWidth)} ${n(z)}L${n(x - halfWidth)} ${n(z)}Z`,
    door: `M${n(x)} ${n(z - 7 * u)}L${n(x + 2.5 * u)} ${n(z)}L${n(x - 2.5 * u)} ${n(z)}Z`,
    pole: `M${n(x - 1.6 * u)} ${n(z - poleHeight)}L${n(x)} ${n(z - 12 * u)}L${n(x + 1.6 * u)} ${n(z - poleHeight)}`,
  };
}

/** The compass rose: eight points, the north one longest, each point half ink and half paper, two rings. No letters. */
function compassLayers(spot: PaperSpot): InkLayer[] {
  const { x, z } = spot;
  const reach = spot.size;
  const dark: string[] = [];
  const light: string[] = [];
  for (const [turn, length, waist] of [[45, 0.5, 0.08], [0, 1, 0.12]] as const) {
    for (let point = 0; point < 4; point += 1) {
      const angle = ((point * 90 + turn) * Math.PI) / 180;
      const tip = reach * length * (turn === 0 && point === 0 ? 1.12 : 1);
      const tipX = x + Math.sin(angle) * tip;
      const tipZ = z - Math.cos(angle) * tip;
      const side = (offset: number): [number, number] => [x + Math.sin(angle + offset) * reach * waist, z - Math.cos(angle + offset) * reach * waist];
      const [leftX, leftZ] = side(-Math.PI / 2);
      const [rightX, rightZ] = side(Math.PI / 2);
      dark.push(`M${n(x)} ${n(z)}L${n(leftX)} ${n(leftZ)}L${n(tipX)} ${n(tipZ)}Z`);
      light.push(`M${n(x)} ${n(z)}L${n(rightX)} ${n(rightZ)}L${n(tipX)} ${n(tipZ)}Z`);
    }
  }
  const ring = (radius: number): string =>
    `M${n(x + radius)} ${n(z)}A${n(radius)} ${n(radius)} 0 1 0 ${n(x - radius)} ${n(z)}A${n(radius)} ${n(radius)} 0 1 0 ${n(x + radius)} ${n(z)}Z`;
  // A small arrowhead past the north tip, where the old maps put a fleur.
  const top = z - reach * 1.12;
  const arrow = `M${n(x)} ${n(top - px(10))}L${n(x + px(3.5))} ${n(top - px(2))}L${n(x)} ${n(top - px(4))}L${n(x - px(3.5))} ${n(top - px(2))}Z`;
  return [
    { part: 'compass ground', d: ring(reach * 0.55), fill: PAPER_COLOUR, opacity: 0.55, soften: px(3) },
    { part: 'compass rings', d: ring(reach * 0.2) + ring(reach * 0.16), stroke: INK, width: px(0.8) },
    { part: 'compass paper', d: light.join(''), fill: CREAM, stroke: INK, width: px(0.7) },
    { part: 'compass ink', d: dark.join('') + arrow, fill: INK, stroke: INK, width: px(0.7) },
  ];
}

/**
 * The animals' outlines, side on, facing east, their feet (or a loon's waterline) at 0: points in pixels of the
 * sheet, joined in order. Drawn small and dark, as Luc's pick has them.
 */
const BEAST_SHAPES: readonly (readonly (readonly [number, number])[])[] = [
  // A loon, low on the water, its head up.
  [[-6.5, 0], [-6, -1.8], [-3, -3.1], [1.5, -3.2], [3.6, -2.6], [4.4, -4.9], [5.6, -6], [6.9, -5.7], [8.9, -5.1], [7.2, -4.6],
    [6.2, -4.2], [5.7, -1.8], [4.5, 0.2], [0, 0.6]],
  // A moose: the hump, the long legs, the head hung low, the broad antler.
  [[-9, -9], [-7.5, -13], [-3, -13.4], [3, -14.6], [6.3, -13.4], [7.2, -15.6], [6.4, -17.4], [8.3, -15.9], [9, -17.8], [9.8, -15.4],
    [11.4, -16.6], [10.4, -13.6], [12.4, -10.6], [12.6, -8.2], [11.3, -7.4], [9.7, -9.1], [7.2, -9.3], [6.4, -6.2], [6.5, 0], [5.2, 0],
    [4.6, -5.6], [-4.8, -5.6], [-5.4, 0], [-6.7, 0], [-7.2, -6.2], [-8.8, -7.2]],
  // A bear: round and heavy, short legs, a small ear.
  [[-8.6, 0], [-8.8, -5.6], [-7.6, -9.4], [-3.4, -10.6], [0.4, -11.8], [3.6, -10.6], [6, -9.9], [6.4, -11], [7.2, -10], [9.6, -8.1],
    [10.4, -6.6], [8, -5.8], [7.4, 0], [5.6, 0], [5.1, -4.2], [-3.8, -4.2], [-4.4, 0], [-6.4, 0], [-6.9, -3.6]],
  // A wolf: lean, the tail out behind, the ears up.
  [[-11.6, -3.4], [-9.5, -5.6], [-7.4, -6.6], [3.2, -6.9], [5.4, -8.1], [6.4, -9.9], [7, -8.6], [7.8, -9.8], [8.2, -8.2], [10.8, -7.2],
    [10.7, -6.2], [8.2, -5.8], [5.6, -5], [5, 0], [3.8, 0], [3.4, -4.4], [-5.2, -4.4], [-5.6, 0], [-6.8, 0], [-7, -5.4], [-9.4, -4.2]],
];

function shapeAt(shape: readonly (readonly [number, number])[], x: number, z: number, facing: number): string {
  return `M${shape.map(([dx, dz]) => `${n(x + px(dx) * facing)} ${n(z + px(dz))}`).join('L')}Z`;
}

/** Long uneven dashes, metres, so a long line breaks as a pen's does. */
const BROKEN = [px(16), px(1.6), px(7), px(2.4), px(26), px(1.8), px(10), px(3)];

/** The ink and wash map as layers, bottom first. Made once for a list, then the same array. */
export function paperInk(map: PaperMap): InkLayer[] {
  const kept = inks.get(map);
  if (kept) return kept;
  const { westX, eastX, northZ, southZ } = map;
  const sheet = `M${westX} ${northZ}H${eastX}V${southZ}H${westX}Z`;
  // The shore with a hand's tremor: the water's wash and the ink follow the same trembling line.
  const shore = linesData(map.shore, 0, 2.6);
  const layers: InkLayer[] = [];

  // The land: the lowest green over the whole sheet, then each band up a step paler, softened into each other.
  layers.push({ part: 'land wash', d: sheet, fill: landColour(0) });
  for (const contour of map.contours) {
    layers.push({ part: `land wash ${contour.level} m`, d: linesData(contour.lines), fill: landColour(contour.level), fillRule: 'evenodd', soften: px(1.6) });
  }

  // The wash dried unevenly: broad soft blotches, greener in some hollows and paler in others, over land and water.
  const blotsDark: string[] = [];
  const blotsPale: string[] = [];
  for (let blot = 0; blot < 220; blot += 1) {
    const x = westX + chance(blot, 61) * (eastX - westX);
    const z = northZ + chance(blot, 62) * (southZ - northZ);
    const wide = 40 + chance(blot, 63) * 120;
    const deep = wide * (0.5 + chance(blot, 64) * 0.5);
    const blob = `M${n(x + wide)} ${n(z)}A${n(wide)} ${n(deep)} 0 1 0 ${n(x - wide)} ${n(z)}A${n(wide)} ${n(deep)} 0 1 0 ${n(x + wide)} ${n(z)}Z`;
    (chance(blot, 65) < 0.5 ? blotsDark : blotsPale).push(blob);
  }
  layers.push({ part: 'wash, darker', d: blotsDark.join(''), fill: '#8e9a5c', opacity: 0.16, soften: px(14) });
  layers.push({ part: 'wash, paler', d: blotsPale.join(''), fill: '#f3ecd6', opacity: 0.22, soften: px(14) });

  // The beach: a pale rim along every shore, under the water's wash, so only its land half shows.
  layers.push({ part: 'beach', d: shore, stroke: '#f1ebd8', width: px(7), opacity: 0.95, soften: px(0.8) });

  // The water: one wash, deeper blue away from the shore.
  layers.push({ part: 'water wash', d: shore, fill: WATER, fillRule: 'evenodd', soften: px(0.6) });
  map.deeps.forEach((deep, index) => {
    layers.push({ part: `water deeps ${deep.room} m`, d: linesData(deep.lines), fill: WATER_DEEPS[index] ?? WATER_DEEPS[WATER_DEEPS.length - 1]!, fillRule: 'evenodd', opacity: 0.85, soften: px(3) });
  });
  // The shore drawn again on the water, fainter going out.
  map.waterlines.forEach((waterline, index) => {
    layers.push({ part: `waterline ${waterline.room} m`, d: linesData(waterline.lines, 30), stroke: WATER_INK, width: px(0.7), dash: BROKEN, opacity: 0.7 - index * 0.12 });
  });
  layers.push({ part: 'foam', d: shore, stroke: '#e3ebe6', width: px(2.2), opacity: 0.75 });
  layers.push({ part: 'ripples', d: map.ripples.map(ripple).join(''), stroke: WATER_INK, width: px(0.85), opacity: 0.75 });

  // The bank: the shore's line again and again up the land, fainter going in.
  map.banks.forEach((bank, bankIndex) => {
    layers.push({ part: `bank ${bank.room} m`, d: linesData(bank.lines, 30), stroke: BROWN_INK, width: px(0.6), dash: BROKEN, opacity: 0.75 - bankIndex * 0.13 });
  });
  // The lie of the land: the form lines, fine and broken, and over them the true contour every 10 m a little heavier.
  layers.push({ part: 'form lines', d: linesData(map.forms, 18), stroke: BROWN_INK, width: px(0.55), dash: BROKEN, opacity: 0.75 });
  const index = map.contours.filter((contour) => contour.level % 10 === 0);
  layers.push({ part: 'contours every 10 m', d: index.map((contour) => linesData(contour.lines, 25)).join(''), stroke: BROWN_INK, width: px(0.95), dash: BROKEN, opacity: 0.75 });

  layers.push({ part: 'marsh', d: map.tufts.map(tuft).join(''), stroke: MARSH_INK, width: px(0.7), opacity: 0.85 });

  // The shore in black ink: once whole, once again broken and heavier, so the line swells and thins like a hand's.
  layers.push({ part: 'shore', d: shore, stroke: INK, width: px(1.05), opacity: 0.9 });
  layers.push({ part: 'shore again', d: shore, stroke: INK, width: px(1.8), dash: [px(9), px(17), px(4), px(23), px(14), px(11), px(6), px(29)], opacity: 0.5 });

  // Stones along the shores.
  layers.push({ part: 'rocks', d: map.rocks.map((rock) => {
    const reach = px(1.3) * rock.size;
    return `M${n(rock.x + reach)} ${n(rock.z)}A${n(reach)} ${n(reach * 0.7)} 0 1 0 ${n(rock.x - reach)} ${n(rock.z)}A${n(reach)} ${n(reach * 0.7)} 0 1 0 ${n(rock.x + reach)} ${n(rock.z)}Z`;
  }).join(''), fill: '#9c968a', stroke: INK, width: px(0.4), opacity: 0.85 });

  // The forest, north to south so a nearer tree hides a farther one's foot; a few lighter so a stand is not one flat ink.
  const bodies: string[] = [];
  const lighter: string[] = [];
  const trunks: string[] = [];
  map.trees.forEach((tree, treeIndex) => {
    const { body, trunk } = spruce(tree);
    (chance(treeIndex, 11) < 0.3 ? lighter : bodies).push(body);
    trunks.push(trunk);
  });
  layers.push({ part: 'tree trunks', d: trunks.join(''), stroke: FOREST_INK, width: px(0.6) });
  layers.push({ part: 'trees', d: bodies.join(''), fill: FOREST_FILL, stroke: FOREST_INK, width: px(0.45), opacity: 0.92 });
  layers.push({ part: 'trees, lighter', d: lighter.join(''), fill: '#8a9c6a', stroke: FOREST_INK, width: px(0.45), opacity: 0.92 });

  // The animals: dark silhouettes, a loon with its ring on the water.
  const rings: string[] = [];
  const bodies2: string[] = [];
  for (const beast of map.beasts) {
    const shape = BEAST_SHAPES[beast.kind] ?? BEAST_SHAPES[0]!;
    // Half of them face west.
    const facing = chance(Math.round(beast.x * 3 + beast.z * 7), 41) < 0.5 ? -1 : 1;
    bodies2.push(shapeAt(shape, beast.x, beast.z, facing));
    if (beast.kind === 0) {
      const u = px(1);
      for (const [wide, deep] of [[7.5, 1.6], [10.5, 2.3]] as const) {
        rings.push(`M${n(beast.x - wide * u)} ${n(beast.z + 0.6 * u)}Q${n(beast.x)} ${n(beast.z + (0.6 + deep) * u)} ${n(beast.x + wide * u)} ${n(beast.z + 0.6 * u)}`);
      }
    }
  }
  layers.push({ part: 'loon rings', d: rings.join(''), stroke: WATER_INK, width: px(0.6), opacity: 0.8 });
  layers.push({ part: 'animals', d: bodies2.join(''), fill: '#2f2a24', stroke: '#2f2a24', width: px(0.3), opacity: 0.92 });

  if (map.falls) {
    const d = linesData(map.falls);
    layers.push({ part: 'falls', d, stroke: '#19546b', width: 17 });
    layers.push({ part: 'whitewater', d, stroke: '#fff9e4', width: 12, dash: [5, 3] });
  }
  if (map.dam) {
    const d = lineData(map.dam);
    layers.push({ part: 'beaver dam', d, stroke: BROWN_INK, width: 11 });
    layers.push({ part: 'sticks', d, stroke: '#c8955e', width: 6, dash: [5, 4] });
  }
  // The marks, in rust.
  const trails = linesData(map.trails);
  layers.push({ part: 'trail ground', d: trails, stroke: CREAM, width: px(5), opacity: 0.6 });
  layers.push({ part: 'trails', d: trails, stroke: RUST, width: px(2.2), dash: [px(6), px(4)] });
  // A continuous pale lane and timber ties distinguish the road from walkable portages.
  if (map.access) {
    const road = lineData(map.access.road);
    layers.push({ part: 'access road', d: road, stroke: BROWN_INK, width: 5.2, opacity: 0.86 });
    layers.push({ part: 'gravel', d: road, stroke: '#edcf98', width: 3.1 });
    layers.push({ part: 'timber crossing', d: lineData(map.access.bridge), stroke: '#665343', width: 6.2, dash: [1.8, 3.6] });
  }
  const tents = map.tents.map(tent);
  layers.push({ part: 'tent ground', d: tents.map((each) => each.halo).join(''), fill: CREAM, opacity: 0.6, soften: px(2) });
  layers.push({ part: 'tents', d: tents.map((each) => each.body).join(''), fill: RUST, stroke: INK, width: TENT_INK.stroke });
  layers.push({ part: 'tent doors', d: tents.map((each) => each.door).join(''), fill: CREAM });
  layers.push({ part: 'tent poles', d: tents.map((each) => each.pole).join(''), stroke: INK, width: TENT_INK.stroke });

  // The launch: a canoe drawn up at the start, in rust, with its paddle.
  {
    const { x, z } = map.launch;
    const u = px(1);
    layers.push({ part: 'launch ground', d: `M${n(x + 15 * u)} ${n(z)}A${n(15 * u)} ${n(15 * u)} 0 1 0 ${n(x - 15 * u)} ${n(z)}A${n(15 * u)} ${n(15 * u)} 0 1 0 ${n(x + 15 * u)} ${n(z)}Z`, fill: CREAM, opacity: 0.6, soften: px(2) });
    layers.push({ part: 'launch', d: `M${n(x - 12 * u)} ${n(z - 2 * u)}Q${n(x)} ${n(z + 8 * u)} ${n(x + 12 * u)} ${n(z - 2 * u)}Q${n(x)} ${n(z + 1.5 * u)} ${n(x - 12 * u)} ${n(z - 2 * u)}Z`, fill: RUST, stroke: INK, width: px(0.9) });
    layers.push({ part: 'launch paddle', d: `M${n(x - 4 * u)} ${n(z - 8 * u)}L${n(x + 5 * u)} ${n(z + 1 * u)}M${n(x - 5.5 * u)} ${n(z - 9.5 * u)}l${n(3 * u)} ${n(-1.6 * u)}`, stroke: INK, width: px(1) });
  }

  layers.push(...compassLayers(map.compass));

  // The folds: the sheet was folded in four. A pale crease with a shadow beside it.
  const middleX = (westX + eastX) / 2;
  const middleZ = (northZ + southZ) / 2;
  layers.push({ part: 'fold light', d: `M${middleX} ${northZ}V${southZ}M${westX} ${middleZ}H${eastX}`, stroke: '#f2ead6', width: px(1.6), opacity: 0.55 });
  layers.push({ part: 'fold shadow', d: `M${n(middleX + px(1.4))} ${northZ}V${southZ}M${westX} ${n(middleZ + px(1.4))}H${eastX}`, stroke: '#6d5a3c', width: px(0.9), opacity: 0.18 });

  // The sheet's edge, browned by handling.
  layers.push({ part: 'worn edge', d: sheet, stroke: '#8a7046', width: px(26), opacity: 0.35, soften: px(10) });
  layers.push({ part: 'edge', d: sheet, stroke: '#6b5434', width: px(2.5), opacity: 0.5 });

  inks.set(map, layers);
  return layers;
}

const inks = new WeakMap<PaperMap, InkLayer[]>();
