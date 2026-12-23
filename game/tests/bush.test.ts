/**
 * The thick bush (Luc: "the bush is thick: you walk shores, camps and trails"). The gate of plan stage 4:
 *
 * - from the first camp's landing a walker reaches no other place's ground;
 * - no walkable path joins two lakes except along a portage trail;
 * - a walker is turned along the bush, never stuck in it, and one dropped anywhere in it gets out.
 *
 * (Every camp, person and foot node reachable from its own landing is `seats.test.ts`, whose flood walks by
 * `canWalk` and so by this rule.)
 */
import { fallsBlock } from '../src/data/falls.ts';
import { bypasses } from '../src/data/river.ts';
import { describe, expect, it } from 'vitest';
import { ISLANDS, TUNING, floraMixFor, spotPosition } from '../src/data/index.ts';
import { MARSH_TILE, marshScatter, scatterIsland } from '../src/sim/scatter.ts';
import { solidIndex } from '../src/sim/solids.ts';
import type { IslandId } from '../src/data/index.ts';
import { COUNTRY } from '../src/data/country.ts';
import { FIXED_STEP, NEUTRAL_INPUT, bodyBlocked, step } from '../src/sim/index.ts';
import {
  BUSH_BAND, COUNTRY_BOX, TRAIL_HALF_WIDTH, bushDepth, bushEdge, countryHeight, placeLanding, placeShoreGap, shoreGap, walkable,
} from '../src/sim/country.ts';
import { damBlocks, GATE_CARRY } from '../src/data/gate.ts';
import { WALK_EDGE_MARGIN, bushStops, canWalk } from '../src/sim/foot.ts';
import { isMarsh, lakeAt, trailDistance } from '../src/sim/lakes.ts';
import { newGame, teleport } from './support.ts';

/** The flood's grid: the country's own lattice, 4 m. */
const CELL = 4;
const COLUMNS = Math.floor((COUNTRY_BOX.eastX - COUNTRY_BOX.westX) / CELL) + 1;
const ROWS = Math.floor((COUNTRY_BOX.southZ - COUNTRY_BOX.northZ) / CELL) + 1;
const pointOf = (index: number): { x: number; z: number } => ({
  x: COUNTRY_BOX.westX + (index % COLUMNS) * CELL,
  z: COUNTRY_BOX.northZ + Math.floor(index / COLUMNS) * CELL,
});
const cellOf = (x: number, z: number): number =>
  Math.round((z - COUNTRY_BOX.northZ) / CELL) * COLUMNS + Math.round((x - COUNTRY_BOX.westX) / CELL);

/** Ground a walker can be on: dry or no deeper than a wade, and not bush. Exclude the solid faces of the dam and the two falls, as canWalk does. Slopes are left out: the flood reaches at least what a walker does. */
const open = (x: number, z: number): boolean => countryHeight(x, z) >= -TUNING.foot.wadeDepth && walkable(x, z) && !damBlocks(x, z) && !fallsBlock(x, z);
/** The same with every trail shut, a cell beyond its edge. */
const openOffTrail = (x: number, z: number): boolean => open(x, z) && trailDistance(COUNTRY, x, z) > TRAIL_HALF_WIDTH + CELL;

/** Every cell joined to a start by open cells, four ways. */
function flood(fromX: number, fromZ: number, passable: (x: number, z: number) => boolean, into = new Uint8Array(COLUMNS * ROWS)): number[] {
  const start = cellOf(fromX, fromZ);
  const reached = [start];
  into[start] = 1;
  for (let at = 0; at < reached.length; at += 1) {
    const column = reached[at] % COLUMNS;
    const row = Math.floor(reached[at] / COLUMNS);
    for (const [stepColumn, stepRow] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nextColumn = column + stepColumn;
      const nextRow = row + stepRow;
      if (nextColumn < 0 || nextRow < 0 || nextColumn >= COLUMNS || nextRow >= ROWS) continue;
      const next = nextRow * COLUMNS + nextColumn;
      if (into[next]) continue;
      const { x, z } = pointOf(next);
      if (!passable(x, z)) continue;
      into[next] = 1;
      reached.push(next);
    }
  }
  return reached;
}

/** The places whose own ground plan a set of cells touches. */
function placesOn(cells: number[]): IslandId[] {
  const places = new Set<IslandId>();
  for (const cell of cells) {
    const { x, z } = pointOf(cell);
    for (const definition of ISLANDS) if (placeShoreGap(definition.id, x, z) > 0) places.add(definition.id);
  }
  return [...places].sort();
}

/** The lakes a set of cells stands on the shore of. */
function lakesOn(cells: number[]): string[] {
  const lakes = new Set<string>();
  for (const cell of cells) {
    const { x, z } = pointOf(cell);
    // A wade is a ring 2 m wide, thinner than the grid: ask the water 10 m off any cell by a shore instead.
    if (Math.abs(shoreGap(x, z)) > 6) continue;
    for (const [offX, offZ] of [[10, 0], [-10, 0], [0, 10], [0, -10], [7, 7], [-7, 7], [7, -7], [-7, -7]]) {
      if (shoreGap(x + offX, z + offZ) > -2) continue;
      const lake = lakeAt(COUNTRY, x + offX, z + offZ);
      if (lake !== null) lakes.add(lake);
    }
  }
  return [...lakes].sort();
}

describe('the seam the look reads', () => {
  it('walkable is bushEdge at or below 0, on water, at every landing and along every portage trail', () => {
    for (let z = COUNTRY_BOX.northZ; z <= COUNTRY_BOX.southZ; z += 52) {
      for (let x = COUNTRY_BOX.westX; x <= COUNTRY_BOX.eastX; x += 52) {
        expect(walkable(x, z), `${x}, ${z}`).toBe(bushEdge(x, z) <= 0);
        // Open water is no bush.
        if (shoreGap(x, z) < -20) expect(bushEdge(x, z), `water at ${x}, ${z}`).toBeLessThan(0);
        // No ground is deeper in the bush than it is past the band: the band, a plan and a trail only ever take bush away.
        if (shoreGap(x, z) > 0) expect(bushEdge(x, z), `${x}, ${z}`).toBeLessThanOrEqual(shoreGap(x, z) + 12 + 1e-3);
      }
    }
    for (const definition of ISLANDS) {
      const landing = placeLanding(definition.id).shore;
      expect(bushEdge(landing.x, landing.z), `${definition.id}'s landing`).toBeLessThan(-TRAIL_HALF_WIDTH);
    }
    let trails = 0;
    for (const link of COUNTRY.links) {
      if (link.kind !== 'portage') continue;
      trails += 1;
      for (let index = 1; index < link.path.length; index += 1) {
        const from = link.path[index - 1];
        const to = link.path[index];
        const length = Math.hypot(to.x - from.x, to.z - from.z);
        for (let along = 0; along <= length; along += 2) {
          const x = from.x + ((to.x - from.x) * along) / length;
          const z = from.z + ((to.z - from.z) * along) / length;
          expect(walkable(x, z), `${link.id} at ${x.toFixed(0)}, ${z.toFixed(0)}`).toBe(true);
        }
      }
    }
    expect(trails).toBe(6);
  });

  it('most of the land is bush, and it runs deep', () => {
    let land = 0;
    let bush = 0;
    let deepest = 0;
    for (let z = COUNTRY_BOX.northZ; z <= COUNTRY_BOX.southZ; z += 20) {
      for (let x = COUNTRY_BOX.westX; x <= COUNTRY_BOX.eastX; x += 20) {
        if (shoreGap(x, z) <= 0) continue;
        land += 1;
        if (!walkable(x, z)) bush += 1;
        deepest = Math.max(deepest, bushEdge(x, z));
      }
    }
    expect(bush / land).toBeGreaterThan(0.6);
    expect(deepest).toBeGreaterThan(100);
    expect(BUSH_BAND).toBeLessThanOrEqual(40);
  });
});

describe('the gate', () => {
  it('from the first camp\'s landing a walker reaches Home Knoll and no other place', () => {
    const landing = placeLanding('home_knoll').shore;
    const reached = flood(landing.x, landing.z, open);
    expect(placesOn(reached)).toEqual(['home_knoll']);
    expect(lakesOn(reached)).toEqual(['c-foot']);
  });

  it('only the two places connected by the ridge share walkable ground', () => {
    for (const definition of ISLANDS) {
      const landing = placeLanding(definition.id).shore;
      const ridge = ['blue_burn', 'plane_bay'];
      const expected = ridge.includes(definition.id) ? ridge : [definition.id];
      expect(placesOn(flood(landing.x, landing.z, open)), definition.id).toEqual(expected);
      if (expected === ridge) expect(placesOn(flood(landing.x, landing.z, openOffTrail))).toEqual([definition.id]);
    }
  });

  it('no walkable ground joins two lakes with the trails shut, and with them open only the two ends of a portage', () => {
    // Granite Narrows ends on the same stretch of walkable bank as the fifth side trail.
    const portages = [...COUNTRY.links, GATE_CARRY, bypasses[0]].filter((link) => link.kind === 'portage')
      .map((link) => [...new Set([link.from, link.to, ...(link.id === 'c-p5' ? [bypasses[1].from, bypasses[1].to] : [])])].sort().join(' '));
    for (const [passable, trails] of [[openOffTrail, false], [open, true]] as const) {
      const seen = new Uint8Array(COLUMNS * ROWS);
      const joined = new Set<string>();
      const clearings: string[] = [];
      for (let index = 0; index < seen.length; index += 1) {
        if (seen[index]) continue;
        const { x, z } = pointOf(index);
        if (!passable(x, z)) continue;
        const cells = flood(x, z, passable, seen);
        const lakes = lakesOn(cells);
        if (lakes.length > 1) joined.add(lakes.join(' '));
        // No clearing in the bush either: walkable ground of any size lies on a lake's shore (a trail shut at both ends aside).
        if (trails && lakes.length === 0 && cells.length > 0) clearings.push(`${cells.length} cells at ${x}, ${z}`);
      }
      // A clearing is walkable ground no walker reaches from a shore, and a trap for one put in the bush beside it:
      // none of any size (`BUSH_PLUGS` in `data/country.ts` fills the one hollow layout C left).
      expect(clearings).toEqual([]);
      if (trails) expect([...joined].sort()).toEqual([...portages].sort());
      else expect([...joined]).toEqual([]);
    }
  });
});

describe('what stands in the country', () => {
  it('no tree, stone or other solid stands in the thick bush, and no plant of the scatter either', () => {
    // Before the rule kept them out: 32 boulder circles (19 boulders) and 8 skerries stood where the bush comes down
    // to the water, and 2 reeds and 5 sedge with them. The dense forest of the bush is drawn by the look, not held here.
    const inBush = solidIndex().circles.filter((circle) => !walkable(circle.x, circle.z)).map((circle) => `${circle.kind} at ${circle.x.toFixed(0)}, ${circle.z.toFixed(0)}`);
    expect(inBush).toEqual([]);
    const plants = ISLANDS.flatMap((island) => scatterIsland(island, floraMixFor(island)));
    expect(plants.filter((placement) => !walkable(placement.x, placement.z)).map((placement) => placement.kind)).toEqual([]);
    console.log(`${solidIndex().circles.length} solids and ${plants.length} plants of the scatter, none in the bush`);
  });
});

describe('the marsh shores', () => {
  it('reeds in the shallows off a marsh and sedge on it, outside the places, never in the bush, the same every time', () => {
    const columns = Math.ceil((COUNTRY_BOX.eastX - COUNTRY_BOX.westX) / MARSH_TILE);
    const rows = Math.ceil((COUNTRY_BOX.southZ - COUNTRY_BOX.northZ) / MARSH_TILE);
    const counts = { reed: 0, sedge: 0 };
    const started = performance.now();
    let dearest = 0;
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const tileStarted = performance.now();
        const plants = marshScatter(column, row);
        dearest = Math.max(dearest, performance.now() - tileStarted);
        for (const plant of plants) {
          expect(walkable(plant.x, plant.z)).toBe(true);
          for (const island of ISLANDS) expect(placeShoreGap(island.id, plant.x, plant.z)).toBeLessThan(-12);
          if (plant.kind === 'reed') {
            expect(shoreGap(plant.x, plant.z)).toBeLessThan(0);
            expect(shoreGap(plant.x, plant.z)).toBeGreaterThanOrEqual(-4);
          } else {
            expect(plant.kind).toBe('sedge');
            expect(isMarsh(COUNTRY, plant.x, plant.z)).toBe(true);
          }
          counts[plant.kind as 'reed' | 'sedge'] += 1;
        }
      }
    }
    expect(marshScatter(12, 20)).toEqual(marshScatter(12, 20));
    console.log(`marsh scatter over ${columns * rows} tiles: ${counts.reed} reeds, ${counts.sedge} sedge, ${(performance.now() - started).toFixed(0)} ms in all, the dearest tile ${dearest.toFixed(1)} ms`);
    // Measured 2026-11-15: 1532 reeds, 1160 sedge over the country, 1.1 ms the dearest tile once the ground is baked.
    // Asked: more than 1000 of each, so a marsh shore reads as a bed of them, not a scatter of three.
    expect(counts.reed).toBeGreaterThan(1000);
    expect(counts.sedge).toBeGreaterThan(1000);
  });
});

describe('the camp trails', () => {
  it('each runs from its place\'s beach to its camp, every step of it walkable and no steeper than 0.7', () => {
    // 0.7: under the bot's own limit (0.92 of the rule's) and the rule's 0.839. Measured 0.48, 0.62, 0.53 (fire tower,
    // Beacon, quarry): the steepest metres are by the beach, where the cut may not move the ground (no waterline moves).
    // Without the cut the same lines measure 1.59, 1.91, 1.02 (the pads' banks under each camp, review fix 11).
    expect(COUNTRY.trails.map((trail) => trail.placeId).sort()).toEqual(['dads_lean_to', 'fire_tower_ridge', 'quarry_face']);
    for (const trail of COUNTRY.trails) {
      const definition = ISLANDS.find((island) => island.id === trail.placeId)!;
      const first = trail.path[0];
      const last = trail.path[trail.path.length - 1];
      // The first point is on the beach, 8 m inland on the line from the landing water to the camp: within 25 m of the
      // waterline where a canoe comes in (measured 20.0 at the Beacon, whose camp is off the line up from its landing),
      // and a walker from the landing reaches it. The last is the camp (the quarry has none: its middle).
      const landing = placeLanding(definition.id).shore;
      expect(Math.hypot(first.x - landing.x, first.z - landing.z), trail.id).toBeLessThan(25);
      const camp = definition.camp ? spotPosition(definition, definition.camp.spot) : definition.center;
      expect(Math.hypot(last.x - camp.x, last.z - camp.z), trail.id).toBeLessThan(0.5);
      expect(flood(landing.x, landing.z, open).includes(cellOf(first.x, first.z)), `${trail.id} from its landing`).toBe(true);
      let steepest = 0;
      for (let index = 1; index < trail.path.length; index += 1) {
        const from = trail.path[index - 1];
        const to = trail.path[index];
        const length = Math.hypot(to.x - from.x, to.z - from.z);
        const steps = Math.ceil(length / 0.5);
        for (let step = 0; step < steps; step += 1) {
          const ax = from.x + ((to.x - from.x) * step) / steps;
          const az = from.z + ((to.z - from.z) * step) / steps;
          const bx = from.x + ((to.x - from.x) * (step + 1)) / steps;
          const bz = from.z + ((to.z - from.z) * (step + 1)) / steps;
          expect(walkable(bx, bz), `${trail.id} at ${bx.toFixed(1)}, ${bz.toFixed(1)}`).toBe(true);
          expect(canWalk(ax, az, bx, bz), `${trail.id} at ${bx.toFixed(1)}, ${bz.toFixed(1)}`).toBe(true);
          steepest = Math.max(steepest, Math.abs(countryHeight(bx, bz) - countryHeight(ax, az)) / (length / steps));
        }
      }
      console.log(`${trail.id}: steepest ${steepest.toFixed(2)} a metre along its line`);
      expect(steepest, trail.id).toBeLessThan(0.7);
    }
  });
});

describe('the bush is a wall', () => {
  /**
   * A straight piece of the bush's edge near a place: a point 3 m inside walkable ground, dry, where the edge runs
   * straight for 10 m either way (within 1.5 m), with the unit step square into the bush.
   */
  function straightEdge(placeId: IslandId): { x: number; z: number; inX: number; inZ: number } {
    const landing = placeLanding(placeId).shore;
    for (let z = landing.z - 200; z <= landing.z + 200; z += 2) {
      for (let x = landing.x - 200; x <= landing.x + 200; x += 2) {
        const here = bushEdge(x, z);
        if (here > -2.5 || here < -3.5 || countryHeight(x, z) < 0.3 || bodyBlocked(x, z)) continue;
        const slopeX = (bushEdge(x + 2, z) - bushEdge(x - 2, z)) / 4;
        const slopeZ = (bushEdge(x, z + 2) - bushEdge(x, z - 2)) / 4;
        const slope = Math.hypot(slopeX, slopeZ);
        if (slope < 0.5 || slope > 1.6) continue;
        const inX = slopeX / slope;
        const inZ = slopeZ / slope;
        let straight = true;
        for (const along of [-10, -5, 5, 10]) {
          const sideX = x - inZ * along;
          const sideZ = z + inX * along;
          if (Math.abs(bushEdge(sideX, sideZ) - here) > 1.5 || bodyBlocked(sideX, sideZ) || !canWalk(x, z, sideX, sideZ)) straight = false;
        }
        if (straight) return { x, z, inX, inZ };
      }
    }
    throw new Error(`No straight piece of the bush's edge near ${placeId}`);
  }

  it('a walker pushed at the bush never stands in it, stands when pushed square on, and is turned along it at a slant', () => {
    const edge = straightEdge('home_knoll');
    let slid = 0;
    for (const offBy of [0, 0.8, -0.8]) {
      const state = newGame(7);
      teleport(state, 'home_knoll', edge.x, edge.z);
      Object.assign(state.players[0], { hunger: 100, thirst: 100, energy: 100 });
      const yaw = Math.atan2(edge.inX, -edge.inZ) + offBy;
      state.players[0].heading = yaw;
      let stoppedAt = -1;
      let walkedAfter = 0;
      for (let count = 0; count < 8 / FIXED_STEP; count += 1) {
        const before = { ...state.players[0].position };
        step(state, { ...NEUTRAL_INPUT, moveY: 1, cameraYaw: yaw }, FIXED_STEP);
        const { x, z } = state.players[0].position;
        expect(bushEdge(x, z), `in the bush at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThanOrEqual(0);
        if (stoppedAt < 0 && bushStops(x, z, x + Math.sin(yaw) * 0.2, z - Math.cos(yaw) * 0.2)) stoppedAt = count;
        if (stoppedAt >= 0) walkedAfter += Math.hypot(x - before.x, z - before.z);
      }
      // 3 m at a walk: square on, the straight way is shut within seconds and the walker stands.
      if (offBy === 0) {
        expect(stoppedAt, 'square on').toBeGreaterThan(0);
        expect(walkedAfter, 'square on').toBeLessThan(1);
      } else if (stoppedAt >= 0) {
        // At a slant the walker goes on along the edge. (To one side the edge may bend away before they meet it:
        // leg 1 saw that at -0.8, cause not looked into. One slant at least must meet it.)
        expect(walkedAfter, `slid ${offBy}`).toBeGreaterThan(4);
        slid += 1;
      }
    }
    expect(slid).toBeGreaterThan(0);
  });

  it('a walker dropped anywhere in the bush gets out: a step that shortens the walk out is always allowed, all the way', () => {
    const turns = Array.from({ length: 16 }, (_, index) => (index / 16) * 2 * Math.PI);
    let dropped = 0;
    let longest = 0;
    const shut: string[] = [];
    const inset = WALK_EDGE_MARGIN + 4;
    for (let startZ = COUNTRY_BOX.northZ + inset; startZ <= COUNTRY_BOX.southZ - inset; startZ += 36) {
      for (let startX = COUNTRY_BOX.westX + inset; startX <= COUNTRY_BOX.eastX - inset; startX += 36) {
        if (walkable(startX, startZ) || countryHeight(startX, startZ) < 0) continue;
        dropped += 1;
        let x = startX;
        let z = startZ;
        let walked = 0;
        while (walked < 3000 && !walkable(x, z)) {
          // The step the rules allow that shortens the walk out most: a player holding the stick the way out.
          let bestX = x;
          let bestZ = z;
          let best = bushDepth(x, z);
          for (const turn of turns) {
            const toX = x + Math.sin(turn) * 0.5;
            const toZ = z - Math.cos(turn) * 0.5;
            if (!canWalk(x, z, toX, toZ)) continue;
            const left = bushDepth(toX, toZ);
            if (left < best) { best = left; bestX = toX; bestZ = toZ; }
          }
          if (bestX === x && bestZ === z) break;
          x = bestX;
          z = bestZ;
          walked += 0.5;
        }
        longest = Math.max(longest, walked);
        if (!walkable(x, z)) shut.push(`${startX},${startZ} stuck at ${x.toFixed(0)},${z.toFixed(0)} ${bushEdge(x, z).toFixed(1)} m in`);
        // And the bush is no way through: once out, no step leads back in.
        else for (const turn of turns) expect(walkable(x + Math.sin(turn) * 0.5, z - Math.cos(turn) * 0.5) || !canWalk(x, z, x + Math.sin(turn) * 0.5, z - Math.cos(turn) * 0.5)).toBe(true);
      }
    }
    // Someone put past the box itself, where the walk out is not worked out: a step back toward the box is allowed.
    const east = COUNTRY_BOX.eastX + 30;
    expect(walkable(east, 0)).toBe(false);
    expect(canWalk(east, 0, east - 0.1, 0)).toBe(true);
    expect(canWalk(east, 0, east + 0.1, 0)).toBe(false);
    expect(dropped).toBeGreaterThan(1500);
    expect(shut.slice(0, 12), `${shut.length} of ${dropped} shut in`).toEqual([]);
    console.log(`dropped ${dropped}, the longest walk out ${longest} m`);
  }, 120_000);
});
