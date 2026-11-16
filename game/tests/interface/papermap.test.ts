/**
 * The paper map as a list (`interface/papermap.ts`): what the ink and wash map is painted from.
 * The rule that matters most: the list holds no text at all, so nothing painted from it can name a place.
 */
import { describe, expect, it } from 'vitest';
import { COUNTRY } from '../../src/data/country.ts';
import { ISLANDS } from '../../src/data/index.ts';
import { CONTOUR_LEVELS, DEPTH_ROOMS, contourLines, paperMap } from '../../src/interface/papermap.ts';
import { isMarsh, shoreDistance } from '../../src/sim/lakes.ts';

/** Every leaf of a value, with the road to it. */
function leaves(value: unknown, road: string, out: { road: string; value: unknown }[]): void {
  if (Array.isArray(value)) { value.forEach((item, index) => leaves(item, `${road}[${index}]`, out)); return; }
  if (typeof value === 'object' && value !== null) { for (const [key, item] of Object.entries(value)) leaves(item, `${road}.${key}`, out); return; }
  out.push({ road, value });
}

describe('the paper map, as a list', () => {
  // As the game will ask for it: a tent at each of its 15 places, not at each of the layout's 24 slots.
  const camps = ISLANDS.map((island) => island.center);
  const map = paperMap(COUNTRY, camps);

  it('holds no text at all: every leaf is a finite number or a yes or no', () => {
    const found: { road: string; value: unknown }[] = [];
    leaves(map, 'map', found);
    expect(found.length).toBeGreaterThan(10000);
    const odd = found.filter(({ value }) => !(typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))));
    expect(odd.slice(0, 5)).toEqual([]);
    // And no key of it is a place's name or id either: the keys are the list's own few words.
    const keys = new Set(found.map(({ road }) => road.replace(/\[\d+\]/g, '')));
    for (const place of ISLANDS) for (const key of keys) expect(key.includes(place.id) || key.includes(place.name), `${key} names ${place.id}`).toBe(false);
    expect(JSON.stringify(map)).not.toMatch(/[A-Za-z]{3,}":"|"[A-Za-z ]+"(?!:)/);
  });

  it('lists the whole country: shore, deeps, contours every 5 m, trees, tufts, ripples, trails, a tent a place, the launch', () => {
    expect(map.shore.length).toBeGreaterThan(0);
    expect(map.deeps.map((wash) => wash.room)).toEqual([...DEPTH_ROOMS]);
    expect(map.contours.map((contour) => contour.level)).toEqual([...CONTOUR_LEVELS]);
    for (const contour of map.contours.slice(0, 3)) expect(contour.lines.length, `${contour.level} m`).toBeGreaterThan(0);
    expect(map.trees.length).toBeGreaterThan(1000);
    expect(map.tufts.length).toBeGreaterThan(0);
    expect(map.ripples.length).toBeGreaterThan(100);
    expect(map.tents).toHaveLength(15);
    expect(map.tents.map((tent) => ({ x: tent.x, z: tent.z }))).toEqual(camps.map((camp) => ({ x: camp.x, z: camp.z })));
    // The bare layout's picture (the tool's): a tent at every slot.
    expect(paperMap(COUNTRY).tents).toHaveLength(COUNTRY.places.length);
    expect(map.trails).toHaveLength(COUNTRY.links.filter((link) => link.kind === 'portage').length);
    expect(map.trails.length).toBeGreaterThan(0);
    expect({ x: map.launch.x, z: map.launch.z }).toEqual({ x: COUNTRY.spawn.x, z: COUNTRY.spawn.z });
    console.log(`paper map: ${map.shore.length} shore lines, ${map.deeps.map((wash) => wash.lines.length).join('/')} deep lines, `
      + `${map.contours.map((contour) => contour.lines.length).join('/')} contours, ${map.trees.length} trees, ${map.tufts.length} tufts, `
      + `${map.ripples.length} ripples, ${map.trails.length} trails, ${map.tents.length} tents`);
  });

  it('puts every mark where it belongs: trees on dry land clear of the shore, tufts on marsh, ripples on open water, all on the sheet', () => {
    for (const tree of map.trees) expect(shoreDistance(COUNTRY, tree.x, tree.z)).toBeGreaterThanOrEqual(7);
    for (const tuft of map.tufts) expect(isMarsh(COUNTRY, tuft.x, tuft.z)).toBe(true);
    for (const ripple of map.ripples) expect(shoreDistance(COUNTRY, ripple.x, ripple.z)).toBeLessThanOrEqual(-16);
    for (const spot of [...map.trees, ...map.tufts, ...map.ripples, ...map.tents, map.launch]) {
      expect(spot.x).toBeGreaterThanOrEqual(map.westX);
      expect(spot.x).toBeLessThanOrEqual(map.eastX);
      expect(spot.z).toBeGreaterThanOrEqual(map.northZ);
      expect(spot.z).toBeLessThanOrEqual(map.southZ);
    }
    // North to south, so a nearer tree is drawn over a farther one.
    for (let index = 1; index < map.trees.length; index += 1) expect(map.trees[index]!.z).toBeGreaterThanOrEqual(map.trees[index - 1]!.z);
  });

  it('is worked out once: the same list every time it is asked for', () => {
    expect(paperMap(COUNTRY, ISLANDS.map((island) => island.center))).toBe(map);
  });

  it('traces a closed line round a bump, to the metre', () => {
    // A cone 30 high in the middle of a 21 by 21 field of 10 m cells, falling 3 a cell: the 10 m line is a ring
    // 66.7 m out, well inside the field (a line that reaches the field's edge is cut there, and is not closed).
    const size = 21;
    const field = new Float32Array(size * size);
    for (let row = 0; row < size; row += 1) for (let column = 0; column < size; column += 1) field[row * size + column] = 30 - Math.hypot(column - 10, row - 10) * 3;
    const lines = contourLines(field, size, size, 10, 10, 0, 0);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.closed).toBe(true);
    for (let index = 0; index < lines[0]!.points.length; index += 2) {
      expect(Math.hypot(lines[0]!.points[index]! - 105, lines[0]!.points[index + 1]! - 105)).toBeGreaterThan(64.5);
      expect(Math.hypot(lines[0]!.points[index]! - 105, lines[0]!.points[index + 1]! - 105)).toBeLessThan(67.5);
    }
  });
});
