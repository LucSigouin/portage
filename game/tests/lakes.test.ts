import { describe, expect, it } from 'vitest';
import { LAKE_LAYOUTS } from '../src/data/lakes.ts';
import type { LakeLayout, LakePiece } from '../src/data/lakes.ts';
import { isMarsh, lakeGrid, landHeight, shoreDistance } from '../src/sim/lakes.ts';
import {
  PADDLE_SPEED, checkBox, checkCounts, checkMainLine, checkPaddle, checkPlaces, checkPortages, checkSideLakes, checkSides, checkWidth,
  fingerprint, portageLength, routeMetres, widthOfMainLine,
} from './lakes-support.ts';

/** A copy of a layout with something changed: the broken maps the checks must catch. */
function broken(layout: LakeLayout, change: (copy: { -readonly [Key in keyof LakeLayout]: LakeLayout[Key] }) => void): LakeLayout {
  const copy = structuredClone(layout) as { -readonly [Key in keyof LakeLayout]: LakeLayout[Key] };
  change(copy);
  return copy;
}

const portages = (layout: LakeLayout) => layout.links.filter((link) => link.kind === 'portage');
const middle = (piece: LakePiece): [number, number] => [(piece[0] + piece[3]) / 2, (piece[1] + piece[4]) / 2];

describe('the layouts', () => {
  it('are the braid alone', () => {
    expect(LAKE_LAYOUTS.map((layout) => layout.id)).toEqual(['c']);
  });
});

describe.each(LAKE_LAYOUTS.map((layout) => [layout.id, layout] as const))('lake layout %s', (_id, layout) => {
  it('goes from the spawn to the goal by water, through every main lake in order', () => {
    expect(checkMainLine(layout)).toEqual([]);
    // Broken: a dam of land across the last main lake.
    const last = layout.waters.find((water) => water.id === layout.mainLine[layout.mainLine.length - 2])!;
    const [x, z] = middle(last.pieces[0]);
    const dammed = broken(layout, (copy) => { copy.islands = [...copy.islands, { id: 'dam', waterId: last.id, pieces: [[x - 600, z, 60, x + 600, z, 60]] }]; });
    expect(checkMainLine(dammed).join('\n')).toContain('no water from the spawn to the goal');
    // Broken: the main line written in the wrong order.
    const shuffled = broken(layout, (copy) => { copy.mainLine = [copy.mainLine[0], copy.mainLine[2], copy.mainLine[1], ...copy.mainLine.slice(3)]; });
    expect(checkMainLine(shuffled).join('\n')).toContain('the main line says');
  });

  it('keeps the main line at least 20 m wide', () => {
    expect(checkWidth(layout)).toEqual([]);
    expect(widthOfMainLine(layout)).toBeGreaterThanOrEqual(20);
    // Broken: a wall across a main lake with a 12 m gap in it.
    const lake = layout.waters.find((water) => water.id === layout.mainLine[1])!;
    const [x, z] = middle(lake.pieces[0]);
    const pinched = broken(layout, (copy) => {
      copy.seed = layout.seed;
      copy.islands = [...copy.islands,
        { id: 'wall-west', waterId: lake.id, pieces: [[x - 700, z, 24, x - 30, z, 24]] },
        { id: 'wall-east', waterId: lake.id, pieces: [[x + 30, z, 24, x + 700, z, 24]] }];
    });
    expect(checkWidth(pinched).join('\n')).toContain('pinches under 20 m');
  });

  it('has side lakes no canoe can paddle to, each with a portage', () => {
    expect(checkSideLakes(layout)).toEqual([]);
    // Broken: a channel dug along the first portage.
    const trail = portages(layout)[0];
    const first = trail.path[0];
    const last = trail.path[trail.path.length - 1];
    const dug = broken(layout, (copy) => {
      copy.links = [...copy.links, { id: 'dug', kind: 'narrows', from: trail.from, to: trail.to, pieces: [[first.x, first.z, 40, last.x, last.z, 40]] }];
    });
    expect(checkSideLakes(dug).join('\n')).toMatch(/is reached by water from the main line|joins the main line/);
    // Broken: the portage taken away.
    const cut = broken(layout, (copy) => { copy.links = copy.links.filter((link) => link.id !== trail.id); });
    expect(checkSideLakes(cut).join('\n')).toContain('has no portage');
  });

  it('has portages that are all land, end at a shore, with short approaches and one long ridge crossing', () => {
    expect(checkPortages(layout)).toEqual([]);
    const trail = portages(layout)[0];
    const change = (path: (points: { x: number; z: number }[]) => { x: number; z: number }[]): LakeLayout => broken(layout, (copy) => {
      copy.links = copy.links.map((link) => (link.id === trail.id && link.kind === 'portage' ? { ...link, path: path(link.path.map((spot) => ({ ...spot }))) } : link));
    });
    const water = layout.waters.find((lake) => lake.id === trail.to)!;
    const [x, z] = middle(water.pieces[0]);
    // Broken: the trail runs on into the lake.
    expect(checkPortages(change((points) => [...points, { x, z }])).join('\n')).toContain('is wet at');
    // Broken: the trail stops short of the far shore.
    expect(checkPortages(change((points) => points.slice(0, 2))).join('\n')).toContain('ends more than 10 m from');
    // Broken: the trail wanders for half a kilometre.
    expect(checkPortages(change((points) => [points[0], { x: points[0].x, z: points[0].z + 300 }, ...points.slice(1)])).join('\n')).toContain('m long');
  });

  it('puts the side lakes at the sides', () => {
    expect(checkSides(layout)).toEqual([]);
    // Broken: a side lake moved 1400 m north of its portage.
    const trail = portages(layout)[0];
    const moved = broken(layout, (copy) => {
      copy.waters = copy.waters.map((water) => (water.id === trail.to ? { ...water, pieces: water.pieces.map((piece) => [piece[0], piece[1] - 1400, piece[2], piece[3], piece[4] - 1400, piece[5]] as LakePiece) } : water));
    });
    expect(checkSides(moved).join('\n')).toContain('m up or down from');
  });

  it('has 5 main lakes, 4 side lakes, 18 places and 6 islands or more', () => {
    expect(checkCounts(layout)).toEqual([]);
    expect(checkCounts(broken(layout, (copy) => { copy.places = copy.places.slice(0, 17); })).join('\n')).toContain('17 places');
    expect(checkCounts(broken(layout, (copy) => { copy.islands = copy.islands.slice(0, 5); })).join('\n')).toContain('5 islands');
    expect(checkCounts(broken(layout, (copy) => { copy.waters = copy.waters.filter((water) => !copy.mainLine.slice(4).includes(water.id)); })).join('\n')).toContain('4 main lakes');
    const sides = layout.waters.filter((water) => water.kind === 'side');
    expect(checkCounts(broken(layout, (copy) => { copy.waters = copy.waters.filter((water) => !sides.slice(3).includes(water) && !sides.slice(3).some((side) => side.id === water.id)); })).join('\n')).toContain('3 side lakes');
  });

  it('gives every place dry room and a landing a canoe can reach from its lake', () => {
    expect(checkPlaces(layout)).toEqual([]);
    const place = layout.places[0];
    // Broken: the place moved onto its own landing, in the water.
    const sunk = broken(layout, (copy) => { copy.places = [{ ...place, x: place.landing.x, z: place.landing.z }, ...copy.places.slice(1)]; });
    expect(checkPlaces(sunk).join('\n')).toContain('has no dry room');
    // Broken: the landing moved up onto the place, on land.
    const beached = broken(layout, (copy) => { copy.places = [{ ...place, landing: { x: place.x, z: place.z } }, ...copy.places.slice(1)]; });
    expect(checkPlaces(beached).join('\n')).toContain('lands on');
    // Broken: the landing on another lake.
    const other = layout.places.find((candidate) => candidate.waterId !== place.waterId && layout.waters.find((water) => water.id === candidate.waterId)!.kind === 'side')!;
    const astray = broken(layout, (copy) => { copy.places = [{ ...place, landing: other.landing }, ...copy.places.slice(1)]; });
    expect(checkPlaces(astray).join('\n')).toMatch(/lands on|cannot reach its landing/);
  });

  it('stays inside the world box with 60 m of land at the edge', () => {
    expect(checkBox(layout)).toEqual([]);
    // Broken: a bay dug out to the east edge.
    const flooded = broken(layout, (copy) => {
      copy.waters = copy.waters.map((water, index) => (index === 0 ? { ...water, pieces: [...water.pieces, [900, water.pieces[0][1], 60, 1080, water.pieces[0][1], 60] as LakePiece] } : water));
    });
    expect(checkBox(flooded).join('\n')).toContain('of the edge of the box');
  });

  it('is a 17 to 23 minute paddle from spawn to goal', () => {
    const metres = routeMetres(layout);
    const trails = portages(layout);
    console.log(`layout ${layout.id} (${layout.name}): paddle ${(metres / 1000).toFixed(2)} km, ${(metres / PADDLE_SPEED / 60).toFixed(1)} min at ${PADDLE_SPEED} m/s; `
      + `narrowest ${widthOfMainLine(layout).toFixed(0)} m; ${layout.waters.filter((water) => water.kind === 'main').length} main lakes, `
      + `${layout.waters.filter((water) => water.kind === 'side').length} side lakes, ${trails.length} portages `
      + `(${trails.map((trail) => portageLength(trail.path).toFixed(0)).join(', ')} m), ${layout.islands.length} islands, ${layout.places.length} places`);
    expect(checkPaddle(layout)).toEqual([]);
    expect(metres).toBeGreaterThanOrEqual(3200);
    expect(metres).toBeLessThanOrEqual(4500);
    // Broken: the goal moved to the middle of the map.
    const lake = layout.waters.find((water) => water.id === layout.mainLine[2])!;
    const [x, z] = middle(lake.pieces[0]);
    const short = broken(layout, (copy) => { copy.goal = { ...copy.goal, landing: { x, z } }; });
    expect(checkPaddle(short).join('\n')).toContain('km');
  });

  it('gives the same numbers on every run', () => {
    expect(fingerprint(layout)).toBe(fingerprint(structuredClone(layout)));
    const first = lakeGrid(layout, 20);
    const second = lakeGrid(layout, 20);
    expect(Array.from(first.shore)).toEqual(Array.from(second.shore));
    expect(shoreDistance(layout, 12.5, -40.25)).toBe(shoreDistance(layout, 12.5, -40.25));
    expect(landHeight(layout, 300.5, 700.25)).toBe(landHeight(layout, 300.5, 700.25));
    // Another seed is another shore: the fingerprint is not a constant.
    expect(fingerprint(broken(layout, (copy) => { copy.seed += 1; }))).not.toBe(fingerprint(layout));
  });

  it('has a ragged shore: no straight run or clean arc of 60 m', () => {
    // Follow the first shore met coming down from the north, every 5 m across the map, to the centimetre.
    // A straight run has no bend, a clean arc bends one way only: every 60 m of shore must bend both ways.
    // Only shore within about 45 degrees of east-west is judged, where this walk follows it truly.
    const shoreline: (number | null)[] = [];
    for (let x = -1040; x <= 1040; x += 5) {
      let z = -1500;
      while (z < 1500 && shoreDistance(layout, x, z) > 0) z += 4;
      if (z >= 1500) { shoreline.push(null); continue; }
      let land = z - 4;
      let water = z;
      for (let round = 0; round < 10; round += 1) {
        const half = (land + water) / 2;
        if (shoreDistance(layout, x, half) > 0) land = half; else water = half;
      }
      shoreline.push((land + water) / 2);
    }
    let runs = 0;
    let dull = 0;
    for (let start = 0; start + 12 < shoreline.length; start += 1) {
      const run = shoreline.slice(start, start + 13);
      if (run.some((z, index) => z === null || (index > 0 && Math.abs(z - (run[index - 1] as number)) > 6))) continue;
      runs += 1;
      const bends = (run as number[]).slice(1, -1).map((z, index) => (run[index] as number) - 2 * z + (run[index + 2] as number));
      const bothWays = bends.some((bend) => bend > 0.05) && bends.some((bend) => bend < -0.05);
      if (!bothWays) dull += 1;
    }
    expect(runs).toBeGreaterThan(30);
    expect(dull).toBe(0);
    // Broken: the same walk along a shore with no wobble in it, a plain arc, finds the dull runs.
    const arc: number[] = [];
    for (let x = -30; x <= 30; x += 5) arc.push(Math.sqrt(200 * 200 - x * x));
    const arcBends = arc.slice(1, -1).map((z, index) => arc[index] - 2 * z + arc[index + 2]);
    expect(arcBends.some((bend) => bend > 0.05) && arcBends.some((bend) => bend < -0.05)).toBe(false);
  });

  it('has ground that fits the picture: lake bed, low shores, hills to about 30 m, low carries except the Button–Fishhook ridge', () => {
    let highest = -Infinity;
    let deepest = Infinity;
    let marsh = 0;
    for (let z = -1490; z < 1500; z += 20) {
      for (let x = -1090; x < 1100; x += 20) {
        const height = landHeight(layout, x, z);
        const shore = shoreDistance(layout, x, z);
        expect(height > 0, `${x}, ${z}`).toBe(shore > 0);
        if (shore > 0 && shore < 5) expect(height).toBeLessThan(1.5);
        if (isMarsh(layout, x, z)) { marsh += 1; expect(height).toBeLessThan(6); }
        highest = Math.max(highest, height);
        deepest = Math.min(deepest, height);
      }
    }
    expect(highest).toBeGreaterThan(22);
    expect(highest).toBeLessThan(36);
    expect(deepest).toBeGreaterThanOrEqual(-4.5);
    expect(deepest).toBeLessThan(-3);
    expect(marsh).toBeGreaterThan(20);
    for (const trail of portages(layout)) {
      const elevations = trail.path.map(spot => landHeight(layout, spot.x, spot.z));
      if (trail.id === 'c-p6') {
        expect(elevations[0]).toBeLessThan(1.5);
        expect(elevations[4]).toBeGreaterThan(24);
        expect(elevations[6]).toBeLessThan(1.5);
        for (let i = 1; i < elevations.length; i++) expect(elevations[i] > elevations[i - 1]).toBe(i <= 4);
      } else expect(Math.max(...elevations)).toBeLessThanOrEqual(2.4);
    }
  });
});
