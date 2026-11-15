// A top-down picture of one lake layout, in the ink and wash look, drawn only from the
// data (src/data/lakes.ts) and the pure functions (src/sim/lakes.ts).
//
//   node game/tools/lake-preview.mjs --layout a --out /abs/path/a.svg
//
// 1100 x 1500 units, two metres to the unit, north at the top. No scripts, no words,
// no letters, no numbers on it.
import { writeFileSync } from 'node:fs';
import { LAKE_BOX, LAKE_LAYOUTS_BY_ID } from '../src/data/lakes.ts';
import { isMarsh, lakeGrid, lakeNoise, landHeight, shoreDistance, trailDistance } from '../src/sim/lakes.ts';

const argument = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 && process.argv[at + 1] ? process.argv[at + 1] : fallback;
};
const layout = LAKE_LAYOUTS_BY_ID[argument('layout', '')];
const out = argument('out', '');
if (!layout || !out) {
  console.error('Usage: node lake-preview.mjs --layout <a|b|c> --out <file.svg>');
  process.exit(1);
}

const PAPER = '#f3ebd9';
const INK = '#2e2a24';
const RUST = '#b5502f';
const WIDTH = 1100;
const HEIGHT = 1500;
const UNIT = 0.5; // picture units per metre
const px = (x) => (x - LAKE_BOX.westX) * UNIT;
const pz = (z) => (z - LAKE_BOX.northZ) * UNIT;
const f = (value) => (Math.round(value * 10) / 10).toString();

/** A fixed 0..1 number from two whole numbers: the hand's small unevenness, the same on every run. */
const chance = (a, b) => (lakeNoise(a * 7.31 + 0.5, b * 5.17 + 0.5, 1, layout.seed + 97) + 1) / 2;

// --- Contour lines by marching squares ----------------------------------------

/** Lines where `field` crosses `level`, as chains of [x, z] in metres. `at(column, row)` gives the sample's place. */
function contours(field, columns, rows, level, cell) {
  const value = (column, row) => field[row * columns + column];
  const segments = [];
  const byEdge = new Map();
  const crossing = (edge) => {
    const vertical = edge % 2 === 1;
    const index = (edge - (vertical ? 1 : 0)) / 2;
    const column = index % columns;
    const row = (index - column) / columns;
    const a = value(column, row);
    const b = vertical ? value(column, row + 1) : value(column + 1, row);
    const along = a === b ? 0.5 : (level - a) / (b - a);
    return vertical ? [column, row + along] : [column + along, row];
  };
  const add = (first, second) => {
    const index = segments.length;
    segments.push([first, second]);
    for (const edge of [first, second]) { if (!byEdge.has(edge)) byEdge.set(edge, []); byEdge.get(edge).push(index); }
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
  const chains = [];
  for (let start = 0; start < segments.length; start += 1) {
    if (used[start]) continue;
    used[start] = 1;
    const edges = [segments[start][0], segments[start][1]];
    for (const forward of [true, false]) {
      for (;;) {
        const tip = forward ? edges[edges.length - 1] : edges[0];
        const next = (byEdge.get(tip) ?? []).find((index) => !used[index]);
        if (next === undefined) break;
        used[next] = 1;
        const other = segments[next][0] === tip ? segments[next][1] : segments[next][0];
        if (forward) edges.push(other); else edges.unshift(other);
      }
    }
    const closed = edges.length > 3 && edges[0] === edges[edges.length - 1];
    const points = (closed ? edges.slice(0, -1) : edges).map((edge) => {
      const [column, row] = crossing(edge);
      return [LAKE_BOX.westX + (column + 0.5) * cell, LAKE_BOX.northZ + (row + 0.5) * cell];
    });
    chains.push({ closed, points });
  }
  return chains;
}

/** A smooth path through a chain: the pen rounds the corners of the grid. */
function pathOf(chains, least = 0) {
  let d = '';
  for (const { closed, points } of chains) {
    if (points.length < Math.max(3, least)) continue;
    const at = (index) => points[(index + points.length) % points.length];
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (closed) {
      const first = mid(at(-1), at(0));
      d += `M${f(px(first[0]))} ${f(pz(first[1]))}`;
      for (let index = 0; index < points.length; index += 1) {
        const to = mid(at(index), at(index + 1));
        d += `Q${f(px(at(index)[0]))} ${f(pz(at(index)[1]))} ${f(px(to[0]))} ${f(pz(to[1]))}`;
      }
      d += 'Z';
    } else {
      d += `M${f(px(points[0][0]))} ${f(pz(points[0][1]))}`;
      for (let index = 1; index < points.length - 1; index += 1) {
        const to = mid(points[index], points[index + 1]);
        d += `Q${f(px(points[index][0]))} ${f(pz(points[index][1]))} ${f(px(to[0]))} ${f(pz(to[1]))}`;
      }
      d += `L${f(px(points[points.length - 1][0]))} ${f(pz(points[points.length - 1][1]))}`;
    }
  }
  return d;
}

// --- The fields -----------------------------------------------------------------

const grid = lakeGrid(layout, 5);
const shoreLines = contours(grid.shore.map((value) => -value), grid.columns, grid.rows, 0, 5);
const shallows = contours(grid.clearance, grid.columns, grid.rows, 14, 5);
const deeps = contours(grid.clearance, grid.columns, grid.rows, 38, 5);
const deepest = contours(grid.clearance, grid.columns, grid.rows, 80, 5);

const HILL_CELL = 10;
const hillColumns = Math.round((LAKE_BOX.eastX - LAKE_BOX.westX) / HILL_CELL);
const hillRows = Math.round((LAKE_BOX.southZ - LAKE_BOX.northZ) / HILL_CELL);
const heights = new Float32Array(hillColumns * hillRows);
for (let row = 0; row < hillRows; row += 1) {
  for (let column = 0; column < hillColumns; column += 1) {
    const edge = row === 0 || column === 0 || row === hillRows - 1 || column === hillColumns - 1;
    heights[row * hillColumns + column] = edge ? -1 : landHeight(layout, LAKE_BOX.westX + (column + 0.5) * HILL_CELL, LAKE_BOX.northZ + (row + 0.5) * HILL_CELL);
  }
}
const levels = [5, 10, 15, 20, 25, 30].map((level) => ({ level, chains: contours(heights, hillColumns, hillRows, level, HILL_CELL) }));

// --- The drawing ----------------------------------------------------------------

const parts = [];
parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">`);
parts.push(`<rect width="${WIDTH}" height="${HEIGHT}" fill="${PAPER}"/>`);

// The land: an olive wash, paler on the high ground, as if the brush ran dry on the hilltops.
parts.push(`<rect width="${WIDTH}" height="${HEIGHT}" fill="#bfc191" opacity="0.85"/>`);
const washes = [[5, '#c9c99c', 0.7], [10, '#d3d0a6', 0.7], [15, '#dcd6b1', 0.7], [20, '#e6debf', 0.75], [25, '#eee6cc', 0.8]];
for (const [level, colour, opacity] of washes) {
  parts.push(`<path d="${pathOf(levels.find((entry) => entry.level === level).chains)}" fill="${colour}" fill-rule="evenodd" opacity="${opacity}"/>`);
}
// Uneven wash: a few big soft blots, darker and lighter, so the land is not one flat colour.
for (let blot = 0; blot < 26; blot += 1) {
  const x = chance(blot, 1) * WIDTH;
  const y = chance(blot, 2) * HEIGHT;
  const dark = chance(blot, 3) > 0.5;
  parts.push(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(60 + chance(blot, 4) * 110)}" ry="${f(50 + chance(blot, 5) * 90)}" transform="rotate(${f(chance(blot, 6) * 180)} ${f(x)} ${f(y)})" fill="${dark ? '#8f9a62' : PAPER}" opacity="${dark ? 0.13 : 0.16}"/>`);
}

// Contour lines every 5 m, brown, the fifth of them a little heavier.
for (const { level, chains } of levels) {
  parts.push(`<path d="${pathOf(chains, 5)}" fill="none" stroke="#7c5a36" stroke-width="${level % 10 === 0 ? 1 : 0.7}" opacity="${level % 10 === 0 ? 0.75 : 0.6}" stroke-linejoin="round"/>`);
}

// The water: a pale blue-green wash, darker in the deeps, with a light rim along the shore.
const shorePath = pathOf(shoreLines);
parts.push(`<path d="${shorePath}" fill="#b9d6d1" fill-rule="evenodd"/>`);
parts.push(`<path d="${pathOf(shallows)}" fill="#a6cbcb" fill-rule="evenodd" opacity="0.8"/>`);
parts.push(`<path d="${pathOf(deeps)}" fill="#8fbcc3" fill-rule="evenodd" opacity="0.75"/>`);
parts.push(`<path d="${pathOf(deepest)}" fill="#7aacb9" fill-rule="evenodd" opacity="0.6"/>`);

// Ripples: short pen strokes on open water.
let ripples = '';
for (let z = LAKE_BOX.northZ + 30; z < LAKE_BOX.southZ; z += 34) {
  for (let x = LAKE_BOX.westX + 30; x < LAKE_BOX.eastX; x += 46) {
    const row = Math.round(z / 34);
    const column = Math.round(x / 46);
    const spotX = x + (chance(column, row) - 0.5) * 36;
    const spotZ = z + (chance(row, column + 50) - 0.5) * 24;
    if (chance(column + 9, row + 9) < 0.35 || shoreDistance(layout, spotX, spotZ) > -16) continue;
    const length = 4 + chance(column + 3, row) * 6;
    ripples += `M${f(px(spotX) - length / 2)} ${f(pz(spotZ))}q${f(length / 2)} ${f(-0.9)} ${f(length)} 0`;
  }
}
parts.push(`<path d="${ripples}" fill="none" stroke="#4f8291" stroke-width="0.6" opacity="0.5" stroke-linecap="round"/>`);

// Marsh tufts in the low wet ground, and reeds standing in the water beside them.
let tufts = '';
for (let z = LAKE_BOX.northZ + 20; z < LAKE_BOX.southZ; z += 13) {
  for (let x = LAKE_BOX.westX + 20; x < LAKE_BOX.eastX; x += 13) {
    const row = Math.round(z / 13);
    const column = Math.round(x / 13);
    const spotX = x + (chance(column, row + 200) - 0.5) * 11;
    const spotZ = z + (chance(row + 300, column) - 0.5) * 11;
    if (!isMarsh(layout, spotX, spotZ) || chance(column + 5, row + 400) < 0.25) continue;
    const cx = px(spotX);
    const cy = pz(spotZ);
    tufts += `M${f(cx - 2.2)} ${f(cy)}l-1.1 -3.2M${f(cx)} ${f(cy)}l0 -4.2M${f(cx + 2.2)} ${f(cy)}l1.1 -3.2M${f(cx - 3.4)} ${f(cy + 0.9)}l6.8 0`;
  }
}
parts.push(`<path d="${tufts}" fill="none" stroke="#5d6b3e" stroke-width="0.7" opacity="0.85" stroke-linecap="round"/>`);

// The shoreline: dark ink, drawn twice, the second pass broken, so the line swells and thins like a hand's.
parts.push(`<path d="${shorePath}" fill="none" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round" opacity="0.9"/>`);
parts.push(`<path d="${shorePath}" fill="none" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="9 17 4 23 14 11 6 29" opacity="0.55"/>`);

// Forest: small drawn conifers, thicker on the slopes, none on marsh, trails, camps or bare hilltops.
const keepClear = [...layout.places.map((place) => [place.x, place.z, place.room + 16]), [layout.spawn.x, layout.spawn.z, 34], [layout.goal.x, layout.goal.z, 40]];
const trees = [];
for (let z = LAKE_BOX.northZ + 14; z < LAKE_BOX.southZ - 8; z += 21) {
  for (let x = LAKE_BOX.westX + 12; x < LAKE_BOX.eastX - 8; x += 21) {
    const row = Math.round(z / 21);
    const column = Math.round(x / 21);
    const spotX = x + (chance(column + 600, row) - 0.5) * 19;
    const spotZ = z + (chance(row, column + 700) - 0.5) * 19;
    const shore = shoreDistance(layout, spotX, spotZ);
    if (shore < 7) continue;
    const wood = 0.5 + 0.5 * lakeNoise(spotX, spotZ, 190, layout.seed + 71);
    const height = landHeight(layout, spotX, spotZ);
    const thin = height > 24 ? 0.5 : height < 1 ? 1 : 0.22;
    if (chance(column + 800, row + 800) < thin + (1 - wood) * 0.45) continue;
    if (isMarsh(layout, spotX, spotZ) || trailDistance(layout, spotX, spotZ) < 13) continue;
    if (keepClear.some(([clearX, clearZ, radius]) => Math.hypot(spotX - clearX, spotZ - clearZ) < radius)) continue;
    trees.push([px(spotX), pz(spotZ), 0.8 + chance(column, row + 900) * 0.55]);
  }
}
trees.sort((a, b) => a[1] - b[1]);
let treeFill = '';
let treeInk = '';
for (const [x, y, size] of trees) {
  const half = 2.5 * size;
  const tall = 7.4 * size;
  treeFill += `M${f(x)} ${f(y - tall)}L${f(x + half)} ${f(y - tall * 0.3)}L${f(x + half * 0.5)} ${f(y - tall * 0.34)}L${f(x + half * 1.25)} ${f(y)}L${f(x - half * 1.25)} ${f(y)}L${f(x - half * 0.5)} ${f(y - tall * 0.34)}L${f(x - half)} ${f(y - tall * 0.3)}Z`;
  treeInk += `M${f(x)} ${f(y)}l0 ${f(1.6 * size)}`;
}
parts.push(`<path d="${treeFill}" fill="#55683f" stroke="#2f3a26" stroke-width="0.45" stroke-linejoin="round" opacity="0.92"/>`);
parts.push(`<path d="${treeInk}" fill="none" stroke="#2f3a26" stroke-width="0.6"/>`);

// --- The marks, in rust ---------------------------------------------------------

// Portage trails: dashed.
for (const link of layout.links) {
  if (link.kind !== 'portage') continue;
  const points = link.path.map((spot) => [px(spot.x), pz(spot.z)]);
  let d = `M${f(points[0][0])} ${f(points[0][1])}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const to = index === points.length - 2 ? points[index + 1] : [(points[index][0] + points[index + 1][0]) / 2, (points[index][1] + points[index + 1][1]) / 2];
    d += `Q${f(points[index][0])} ${f(points[index][1])} ${f(to[0])} ${f(to[1])}`;
  }
  parts.push(`<path d="${d}" fill="none" stroke="${PAPER}" stroke-width="5.5" stroke-linecap="round" opacity="0.75"/>`);
  parts.push(`<path d="${d}" fill="none" stroke="${RUST}" stroke-width="2.3" stroke-dasharray="6.5 4.5" stroke-linecap="round"/>`);
  for (const [x, y] of [points[0], points[points.length - 1]]) parts.push(`<circle cx="${f(x)}" cy="${f(y)}" r="2.6" fill="${RUST}" stroke="${INK}" stroke-width="0.6"/>`);
}

// A tent at each place.
for (const place of layout.places) {
  const x = px(place.x);
  const y = pz(place.z) + 5;
  parts.push(`<circle cx="${f(x)}" cy="${f(y - 5)}" r="11.5" fill="${PAPER}" opacity="0.7"/>`);
  parts.push(`<path d="M${f(x)} ${f(y - 13)}L${f(x + 8.5)} ${f(y)}L${f(x - 8.5)} ${f(y)}Z" fill="${RUST}" stroke="${INK}" stroke-width="0.9" stroke-linejoin="round"/>`);
  parts.push(`<path d="M${f(x)} ${f(y - 7.5)}L${f(x + 2.6)} ${f(y)}L${f(x - 2.6)} ${f(y)}Z" fill="${PAPER}"/>`);
  parts.push(`<path d="M${f(x - 1.6)} ${f(y - 15.5)}L${f(x)} ${f(y - 13)}L${f(x + 1.6)} ${f(y - 15.5)}" fill="none" stroke="${INK}" stroke-width="0.9" stroke-linecap="round"/>`);
}

// The launch: a canoe drawn up at the spawn, with a ring round it.
{
  const x = px(layout.spawn.x);
  const y = pz(layout.spawn.z);
  parts.push(`<circle cx="${f(x)}" cy="${f(y)}" r="17" fill="${PAPER}" opacity="0.8"/>`);
  parts.push(`<circle cx="${f(x)}" cy="${f(y)}" r="17" fill="none" stroke="${RUST}" stroke-width="1.6" stroke-dasharray="3 3"/>`);
  parts.push(`<path d="M${f(x - 13)} ${f(y - 2)}Q${f(x)} ${f(y + 9)} ${f(x + 13)} ${f(y - 2)}Q${f(x)} ${f(y + 1.5)} ${f(x - 13)} ${f(y - 2)}Z" fill="${RUST}" stroke="${INK}" stroke-width="0.9" stroke-linejoin="round"/>`);
  parts.push(`<path d="M${f(x - 4)} ${f(y - 9)}L${f(x + 5)} ${f(y + 1)}M${f(x - 5.5)} ${f(y - 10.5)}l3 -1.6" fill="none" stroke="${INK}" stroke-width="1.1" stroke-linecap="round"/>`);
}

// The beacon: a tower with a fire on it at the goal, with rays.
{
  const x = px(layout.goal.x);
  const y = pz(layout.goal.z) + 8;
  parts.push(`<circle cx="${f(x)}" cy="${f(y - 12)}" r="21" fill="${PAPER}" opacity="0.8"/>`);
  parts.push(`<path d="M${f(x - 6.5)} ${f(y)}L${f(x - 3.5)} ${f(y - 16)}L${f(x + 3.5)} ${f(y - 16)}L${f(x + 6.5)} ${f(y)}Z" fill="${RUST}" stroke="${INK}" stroke-width="0.9" stroke-linejoin="round"/>`);
  parts.push(`<path d="M${f(x - 5.5)} ${f(y - 16)}l11 0M${f(x - 5.2)} ${f(y - 7)}l10.4 0" fill="none" stroke="${INK}" stroke-width="1"/>`);
  parts.push(`<path d="M${f(x)} ${f(y - 26)}Q${f(x + 5)} ${f(y - 20)} ${f(x)} ${f(y - 16.5)}Q${f(x - 5)} ${f(y - 20)} ${f(x)} ${f(y - 26)}Z" fill="${RUST}" stroke="${INK}" stroke-width="0.7"/>`);
  let rays = '';
  for (const angle of [-150, -120, -90, -60, -30]) {
    const cos = Math.cos((angle * Math.PI) / 180);
    const sin = Math.sin((angle * Math.PI) / 180);
    rays += `M${f(x + cos * 9)} ${f(y - 21 + sin * 9)}L${f(x + cos * 15)} ${f(y - 21 + sin * 15)}`;
  }
  parts.push(`<path d="${rays}" fill="none" stroke="${RUST}" stroke-width="1.5" stroke-linecap="round"/>`);
}

// The compass rose, no letters: the long point is north.
{
  const x = 96;
  const y = HEIGHT - 110;
  parts.push(`<circle cx="${x}" cy="${y}" r="62" fill="${PAPER}" opacity="0.82"/>`);
  parts.push(`<circle cx="${x}" cy="${y}" r="40" fill="none" stroke="${INK}" stroke-width="0.8"/>`);
  parts.push(`<circle cx="${x}" cy="${y}" r="36" fill="none" stroke="${INK}" stroke-width="0.4"/>`);
  const star = (reach, waist, turn) => {
    let d = '';
    for (let point = 0; point < 4; point += 1) {
      const angle = ((point * 90 + turn) * Math.PI) / 180;
      const length = point === 0 && turn === 0 ? reach * 1.45 : reach;
      const tipX = x + Math.sin(angle) * length;
      const tipY = y - Math.cos(angle) * length;
      const leftX = x + Math.sin(angle - Math.PI / 4) * waist;
      const leftY = y - Math.cos(angle - Math.PI / 4) * waist;
      const rightX = x + Math.sin(angle + Math.PI / 4) * waist;
      const rightY = y - Math.cos(angle + Math.PI / 4) * waist;
      d += `M${f(x)} ${f(y)}L${f(leftX)} ${f(leftY)}L${f(tipX)} ${f(tipY)}Z`;
      parts.push(`<path d="M${f(x)} ${f(y)}L${f(rightX)} ${f(rightY)}L${f(tipX)} ${f(tipY)}Z" fill="${PAPER}" stroke="${INK}" stroke-width="0.7" stroke-linejoin="round"/>`);
    }
    parts.push(`<path d="${d}" fill="${INK}" stroke="${INK}" stroke-width="0.7" stroke-linejoin="round"/>`);
  };
  star(26, 6, 45);
  star(40, 8, 0);
  parts.push(`<path d="M${x} ${y - 60}L${x} ${y - 74}M${x - 4} ${y - 68}L${x} ${y - 75}L${x + 4} ${y - 68}" fill="none" stroke="${INK}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>`);
}

// The edge of the sheet.
parts.push(`<rect x="0" y="0" width="${WIDTH}" height="${HEIGHT}" fill="none" stroke="${PAPER}" stroke-width="22"/>`);
parts.push(`<rect x="11" y="11" width="${WIDTH - 22}" height="${HEIGHT - 22}" fill="none" stroke="${INK}" stroke-width="1.1"/>`);
parts.push(`<rect x="15" y="15" width="${WIDTH - 30}" height="${HEIGHT - 30}" fill="none" stroke="${INK}" stroke-width="0.4"/>`);
parts.push('</svg>');

const svg = parts.join('\n');
for (const banned of ['<text', '<tspan', '<script', '<title', '<desc', 'font']) {
  if (svg.includes(banned)) { console.error(`The picture has ${banned} in it.`); process.exit(1); }
}
writeFileSync(out, `${svg}\n`);
console.log(`${out}: ${(svg.length / 1024).toFixed(0)} KB, ${trees.length} trees, ${layout.places.length} tents, ${layout.links.filter((link) => link.kind === 'portage').length} trails`);
