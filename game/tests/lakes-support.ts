/**
 * The checks every lake layout must pass, each as a function that returns what is wrong
 * (an empty list means the check holds). `lakes.test.ts` runs them on the real layouts and
 * on copies broken on purpose, so each check is seen to fail.
 */
import { LAKE_BOX, LAKE_EDGE_MARGIN } from '../src/data/lakes.ts';
import type { LakeLayout, LakePoint, LakeWater } from '../src/data/lakes.ts';
import {
  lakeAt, lakeCell, lakeCellPoint, lakeGrid, narrowestWidth, nearestWaterCell, reachableWater, shoreDistance, waterRoute,
} from '../src/sim/lakes.ts';
import type { LakeGrid } from '../src/sim/lakes.ts';

/** Paddle speed, metres per second: `TUNING.paddle` today. */
export const PADDLE_SPEED = 3.2;
/** A canoe needs this much water on each side: 20 m wide, measured to the middle of a 5 m land cell. */
export const TURNING_ROOM = 12.5;

const grids = new Map<LakeLayout, LakeGrid>();
export function gridOf(layout: LakeLayout): LakeGrid {
  let grid = grids.get(layout);
  if (!grid) { grid = lakeGrid(layout, 5); grids.set(layout, grid); }
  return grid;
}

export function waterCentre(water: LakeWater): LakePoint {
  let x = 0;
  let z = 0;
  for (const piece of water.pieces) { x += (piece[0] + piece[3]) / 2; z += (piece[1] + piece[4]) / 2; }
  return { x: x / water.pieces.length, z: z / water.pieces.length };
}

const mains = (layout: LakeLayout): LakeWater[] => layout.waters.filter((water) => water.kind === 'main');
const sides = (layout: LakeLayout): LakeWater[] => layout.waters.filter((water) => water.kind === 'side');

/** The main waters in the order the shortest paddle from spawn to goal first enters them. */
export function routeOrder(layout: LakeLayout): string[] {
  const grid = gridOf(layout);
  const route = waterRoute(grid, layout.spawn.landing, layout.goal.landing, 0);
  const order: string[] = [];
  for (const cell of route?.cells ?? []) {
    const spot = lakeCellPoint(grid, cell);
    const water = lakeAt(layout, spot.x, spot.z);
    if (water && !order.includes(water)) order.push(water);
  }
  return order;
}

export function checkMainLine(layout: LakeLayout): string[] {
  const problems: string[] = [];
  const grid = gridOf(layout);
  if (!waterRoute(grid, layout.spawn.landing, layout.goal.landing, 0)) problems.push('no water from the spawn to the goal');
  const order = routeOrder(layout);
  const wanted = mains(layout).map((water) => water.id);
  if (order.join(' > ') !== layout.mainLine.join(' > ')) problems.push(`the paddle goes ${order.join(' > ')}, the main line says ${layout.mainLine.join(' > ')}`);
  for (const id of wanted) if (!layout.mainLine.includes(id)) problems.push(`main lake ${id} is not on the main line`);
  if (layout.spawn.waterId !== layout.mainLine[0]) problems.push('the spawn is not on the first main lake');
  if (layout.goal.waterId !== layout.mainLine[layout.mainLine.length - 1]) problems.push('the goal is not on the last main lake');
  // South to north: the spawn's lake is the southmost water, the goal's the northmost, the goal far north of the spawn.
  const south = Math.max(...layout.waters.map((water) => Math.max(...water.pieces.map((piece) => Math.max(piece[1] + piece[2], piece[4] + piece[5])))));
  const north = Math.min(...layout.waters.map((water) => Math.min(...water.pieces.map((piece) => Math.min(piece[1] - piece[2], piece[4] - piece[5])))));
  const reach = (id: string, pick: (...values: number[]) => number, sign: number): number =>
    pick(...(layout.waters.find((water) => water.id === id)?.pieces ?? []).map((piece) => pick(piece[1] + sign * piece[2], piece[4] + sign * piece[5])));
  if (reach(layout.spawn.waterId, Math.max, 1) < south) problems.push('the spawn is not on the southmost lake');
  if (reach(layout.goal.waterId, Math.min, -1) > north) problems.push('the goal is not on the northmost lake');
  if (layout.spawn.z < 1100) problems.push(`the spawn is not at the bottom (z ${layout.spawn.z})`);
  if (layout.goal.z > -1100) problems.push(`the goal is not at the top (z ${layout.goal.z})`);
  if (shoreDistance(layout, layout.spawn.x, layout.spawn.z) <= 0) problems.push('the spawn mark is in the water');
  // A launch on the south shore: the water lies north of the mark.
  if (layout.spawn.landing.z >= layout.spawn.z) problems.push('the launch is not on a south shore');
  return problems;
}

export function widthOfMainLine(layout: LakeLayout): number {
  return narrowestWidth(gridOf(layout), layout.spawn.landing, layout.goal.landing);
}

export function checkWidth(layout: LakeLayout): string[] {
  const grid = gridOf(layout);
  const end = nearestWaterCell(grid, layout.goal.landing.x, layout.goal.landing.z, TURNING_ROOM);
  const wide = end >= 0 && reachableWater(grid, layout.spawn.landing.x, layout.spawn.landing.z, TURNING_ROOM)[end] === 1;
  return wide ? [] : [`the main line pinches under 20 m (narrowest ${widthOfMainLine(layout).toFixed(1)} m)`];
}

export function checkSideLakes(layout: LakeLayout): string[] {
  const problems: string[] = [];
  const grid = gridOf(layout);
  const reached = reachableWater(grid, layout.spawn.landing.x, layout.spawn.landing.z, 0);
  const lakeOfCell = (index: number): string | null => { const spot = lakeCellPoint(grid, index); return lakeAt(layout, spot.x, spot.z); };
  const wet = new Set<string>();
  for (let index = 0; index < reached.length; index += 37) if (reached[index]) { const id = lakeOfCell(index); if (id) wet.add(id); }
  for (const side of sides(layout)) {
    if (wet.has(side.id)) problems.push(`side lake ${side.id} is reached by water from the main line`);
    const centre = waterCentre(side);
    const cell = nearestWaterCell(grid, centre.x, centre.z, 0, 150);
    if (cell < 0) problems.push(`side lake ${side.id} has no water`);
    else if (reached[cell]) problems.push(`side lake ${side.id} joins the main line`);
    const trails = layout.links.filter((link) => link.kind === 'portage' && (link.from === side.id || link.to === side.id));
    if (trails.length === 0) problems.push(`side lake ${side.id} has no portage`);
  }
  for (const main of mains(layout)) if (!wet.has(main.id)) problems.push(`main lake ${main.id} is not reached by water from the spawn`);
  return problems;
}

export function portageLength(path: readonly LakePoint[]): number {
  let metres = 0;
  for (let index = 1; index < path.length; index += 1) metres += Math.hypot(path[index].x - path[index - 1].x, path[index].z - path[index - 1].z);
  return metres;
}

export function checkPortages(layout: LakeLayout): string[] {
  const problems: string[] = [];
  for (const link of layout.links) {
    if (link.kind !== 'portage') continue;
    const length = portageLength(link.path);
    // The direct Button–Fishhook gap alone exceeds 400 m.
    const ridge = link.id === 'c-p6';
    if (ridge ? length < 400 || length > 475 : length < 60 || length > 250) problems.push(`${link.id} is ${length.toFixed(0)} m long`);
    for (let index = 1; index < link.path.length; index += 1) {
      const from = link.path[index - 1];
      const to = link.path[index];
      const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z));
      for (let step = 0; step <= steps; step += 1) {
        const x = from.x + ((to.x - from.x) * step) / steps;
        const z = from.z + ((to.z - from.z) * step) / steps;
        if (shoreDistance(layout, x, z) <= 0) { problems.push(`${link.id} is wet at ${x.toFixed(0)}, ${z.toFixed(0)}`); break; }
      }
    }
    // Each end within 10 m of the shore of its own water.
    const ends: [LakePoint, string][] = [[link.path[0], link.from], [link.path[link.path.length - 1], link.to]];
    for (const [end, waterId] of ends) {
      let found = false;
      for (let turn = 0; turn < 24 && !found; turn += 1) {
        const angle = (turn / 24) * Math.PI * 2;
        for (let reach = 1; reach <= 10 && !found; reach += 1) found = lakeAt(layout, end.x + Math.cos(angle) * reach, end.z + Math.sin(angle) * reach) === waterId;
      }
      if (!found) problems.push(`${link.id} ends more than 10 m from ${waterId}`);
    }
  }
  return problems;
}

/** The x of the main line at a given z: where the shortest paddle from spawn to goal crosses it. */
export function mainLineX(layout: LakeLayout, z: number): number {
  const grid = gridOf(layout);
  const route = waterRoute(grid, layout.spawn.landing, layout.goal.landing, 0);
  let best = 0;
  let bestGap = Infinity;
  for (const cell of route?.cells ?? []) {
    const spot = lakeCellPoint(grid, cell);
    if (Math.abs(spot.z - z) < bestGap) { bestGap = Math.abs(spot.z - z); best = spot.x; }
  }
  return best;
}

export function checkSides(layout: LakeLayout): string[] {
  const problems: string[] = [];
  for (const side of sides(layout)) {
    const centre = waterCentre(side);
    for (const link of layout.links) {
      if (link.kind !== 'portage' || (link.from !== side.id && link.to !== side.id)) continue;
      const start = link.to === side.id ? link.path[0] : link.path[link.path.length - 1];
      const across = Math.abs(centre.x - mainLineX(layout, start.z));
      const along = Math.abs(centre.z - start.z);
      if (across <= along) problems.push(`side lake ${side.id} is ${across.toFixed(0)} m to the side and ${along.toFixed(0)} m up or down from ${link.id}`);
    }
  }
  return problems;
}

export function checkCounts(layout: LakeLayout): string[] {
  const problems: string[] = [];
  if (mains(layout).length < 5) problems.push(`${mains(layout).length} main lakes`);
  if (sides(layout).length < 4) problems.push(`${sides(layout).length} side lakes`);
  if (layout.places.length < 18) problems.push(`${layout.places.length} places`);
  if (layout.islands.length < 6) problems.push(`${layout.islands.length} islands`);
  const ids = [...layout.waters, ...layout.links, ...layout.islands, ...layout.places].map((thing) => thing.id);
  if (new Set(ids).size !== ids.length) problems.push('an id is used twice');
  for (const island of layout.islands) {
    const middle = { x: (island.pieces[0][0] + island.pieces[0][3]) / 2, z: (island.pieces[0][1] + island.pieces[0][4]) / 2 };
    let dry = false;
    for (let stepX = -40; stepX <= 40 && !dry; stepX += 8) for (let stepZ = -40; stepZ <= 40 && !dry; stepZ += 8) dry = shoreDistance(layout, middle.x + stepX, middle.z + stepZ) > 4;
    if (!dry) problems.push(`island ${island.id} is under water`);
  }
  return problems;
}

export function checkPlaces(layout: LakeLayout): string[] {
  const problems: string[] = [];
  const grid = gridOf(layout);
  const reachedFrom = new Map<string, Uint8Array>();
  for (const place of layout.places) {
    const water = layout.waters.find((lake) => lake.id === place.waterId);
    if (!water) { problems.push(`${place.id} belongs to no water`); continue; }
    for (let ring = 0; ring <= 4; ring += 1) {
      let wet = false;
      for (let turn = 0; turn < 24 && !wet; turn += 1) {
        const angle = (turn / 24) * Math.PI * 2;
        wet = shoreDistance(layout, place.x + Math.cos(angle) * place.room * (ring / 4), place.z + Math.sin(angle) * place.room * (ring / 4)) <= 0;
      }
      if (wet) { problems.push(`${place.id} has no dry room of ${place.room} m`); break; }
    }
    if (place.room < 6) problems.push(`${place.id} has a room of only ${place.room} m`);
    if (lakeAt(layout, place.landing.x, place.landing.z) !== place.waterId) problems.push(`${place.id} lands on ${lakeAt(layout, place.landing.x, place.landing.z)}, not ${place.waterId}`);
    const walk = Math.hypot(place.landing.x - place.x, place.landing.z - place.z);
    if (walk > place.room + 70) problems.push(`${place.id} is ${walk.toFixed(0)} m from its landing`);
    let reached = reachedFrom.get(water.id);
    if (!reached) {
      const centre = waterCentre(water);
      const start = lakeCellPoint(grid, nearestWaterCell(grid, centre.x, centre.z, 8, 250));
      reached = reachableWater(grid, start.x, start.z, 0);
      reachedFrom.set(water.id, reached);
    }
    const cell = lakeCell(grid, place.landing.x, place.landing.z);
    if (cell < 0 || !reached[cell]) problems.push(`${place.id}: a canoe cannot reach its landing from ${water.id}`);
  }
  return problems;
}

export function checkBox(layout: LakeLayout): string[] {
  const problems: string[] = [];
  const grid = gridOf(layout);
  const edge = Math.ceil(LAKE_EDGE_MARGIN / grid.cell);
  let wet = 0;
  for (let row = 0; row < grid.rows; row += 1) {
    for (let column = 0; column < grid.columns; column += 1) {
      const inside = row >= edge && row < grid.rows - edge && column >= edge && column < grid.columns - edge;
      if (!inside && grid.shore[row * grid.columns + column] < 0) wet += 1;
    }
  }
  if (wet > 0) problems.push(`${wet} water cells within ${LAKE_EDGE_MARGIN} m of the edge of the box`);
  const points: LakePoint[] = [layout.spawn, layout.goal, ...layout.places, ...layout.links.flatMap((link) => (link.kind === 'portage' ? link.path : []))];
  for (const spot of points) {
    if (spot.x < LAKE_BOX.westX || spot.x > LAKE_BOX.eastX || spot.z < LAKE_BOX.northZ || spot.z > LAKE_BOX.southZ) problems.push(`a mark at ${spot.x}, ${spot.z} is outside the box`);
  }
  return problems;
}

export function routeMetres(layout: LakeLayout): number {
  return waterRoute(gridOf(layout), layout.spawn.landing, layout.goal.landing, 3)?.metres ?? 0;
}

export function checkPaddle(layout: LakeLayout): string[] {
  const metres = routeMetres(layout);
  return metres >= 3200 && metres <= 4500 ? [] : [`the paddle from spawn to goal is ${(metres / 1000).toFixed(2)} km`];
}

/** A fingerprint of the functions over a layout: the same on every run. */
export function fingerprint(layout: LakeLayout): string {
  let sum = 0;
  for (let z = LAKE_BOX.northZ + 20; z < LAKE_BOX.southZ; z += 97) {
    for (let x = LAKE_BOX.westX + 20; x < LAKE_BOX.eastX; x += 89) sum += shoreDistance(layout, x, z) * 0.001 + (lakeAt(layout, x, z)?.length ?? 0);
  }
  return `${sum.toFixed(6)} ${routeMetres(layout).toFixed(3)}`;
}
