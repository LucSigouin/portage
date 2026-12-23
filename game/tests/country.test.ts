/**
 * `sim/country.ts` against the old names, on 5000 seeded points across the whole box.
 *
 * Stage 2 of the lake chain changes no behaviour: every answer the rules now take from `country` must be the very
 * number the island code gave. The old formulas are written out here, not imported, wherever the rules used to
 * work them out in place (discovery, the surf's open water, an island's area and shoreline).
 */
import { fallsBed } from '../src/data/falls.ts';
import { gateSurface } from '../src/data/gate.ts';
import { describe, expect, it } from 'vitest';
import { ISLANDS, ISLANDS_BY_ID, ISLAND_ARRIVAL_METRES, PLACES_BY_ID, TUNING, islandPlaceId, shoreDistance } from '../src/data/index.ts';
import { placeShoreDistance } from '../src/data/places.ts';
import { COUNTRY_BOX, groundOf, landingPath, placeAt, placeGround, placeLanding, placeNear, placeShoreGap, shoreGap } from '../src/sim/country.ts';
import { islandHectares, shoreLength } from '../src/sim/scatter.ts';
import { isAtPlace } from '../src/sim/places.ts';
import type { PlayerState } from '../src/sim/types.ts';
import { COUNTRY } from '../src/data/country.ts';
import { shoreDistance as lakeShoreDistance } from '../src/sim/lakes.ts';
import { islandAt, islandLanding, nearestIsland, terrainHeight } from '../src/sim/world.ts';

/** mulberry32: the same 5000 points on every machine. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const POINT_COUNT = 5000;
const half = TUNING.world.halfExtent;

/** Half the points anywhere in the box, half in the square 1.4 long radii round some island, so the shores are well covered. */
const POINTS: { x: number; z: number }[] = (() => {
  const random = seeded(20261115);
  const points: { x: number; z: number }[] = [];
  for (let index = 0; index < POINT_COUNT; index += 1) {
    if (index % 2 === 0) {
      points.push({ x: (random() * 2 - 1) * half, z: (random() * 2 - 1) * half });
    } else {
      const island = ISLANDS[Math.floor(random() * ISLANDS.length)];
      const reach = Math.max(island.radiusX, island.radiusZ) * 1.4;
      points.push({ x: island.center.x + (random() * 2 - 1) * reach, z: island.center.z + (random() * 2 - 1) * reach });
    }
  }
  return points;
})();

describe('the country gives the island world\'s own answers', () => {
  it('has 5000 points, on land and on water', () => {
    expect(POINTS).toHaveLength(POINT_COUNT);
    const ashore = POINTS.filter((point) => ISLANDS.some((island) => shoreDistance(island, point.x, point.z) === 0)).length;
    expect(ashore).toBeGreaterThan(500);
    expect(POINT_COUNT - ashore).toBeGreaterThan(500);
  });

  it('placeAt is islandAt and placeNear is nearestIsland', () => {
    for (const { x, z } of POINTS) {
      expect(placeAt(x, z)).toBe(islandAt(x, z));
      expect(placeNear(x, z)).toBe(nearestIsland(x, z));
    }
  });

  it('placeLanding is islandLanding', () => {
    for (const island of ISLANDS) expect(placeLanding(island.id)).toEqual(islandLanding(island.id));
  });

  it('landingPath runs from the middle through the landing to its deep water', () => {
    for (const island of ISLANDS) {
      expect(landingPath(island, 0)).toEqual(island.center);
      // Re-pinned at the switch (stage 3a): the landing is the lake data's, not the rim of the place's ellipse.
      const landing = islandLanding(island.id);
      expect(landingPath(island, 1)).toEqual(landing.shore);
      expect(landingPath(island, 1.5)).toEqual(landing.approach);
      expect(landing.approach).toEqual(island.approach);
      // The shore is the ground's own waterline, and the way up from it is a straight line to the middle.
      expect(Math.abs(terrainHeight(landing.shore.x, landing.shore.z))).toBeLessThan(0.05);
      expect(terrainHeight(landing.approach.x, landing.approach.z)).toBeLessThan(-0.3);
      for (const share of [0.88, 0.76]) {
        const spot = landingPath(island, share);
        expect(spot.x).toBeCloseTo(island.center.x + (landing.shore.x - island.center.x) * share, 9);
        expect(spot.z).toBeCloseTo(island.center.z + (landing.shore.z - island.center.z) * share, 9);
        expect(terrainHeight(spot.x, spot.z)).toBeGreaterThan(0);
      }
    }
  });

  it('the renamed placeShoreDistance is the old shoreDistance', () => {
    expect(shoreDistance).toBe(placeShoreDistance);
  });

  it('placeShoreGap is the old shore distance off a place, and above 0 on it', () => {
    const random = seeded(7);
    for (const { x, z } of POINTS) {
      const island = ISLANDS[Math.floor(random() * ISLANDS.length)];
      const old = shoreDistance(island, x, z);
      const gap = placeShoreGap(island.id, x, z);
      if (old > 0) expect(gap).toBe(-old);
      else expect(gap).toBeGreaterThanOrEqual(0);
    }
    for (const island of ISLANDS) {
      // The middle of a place is its short radius from the shore, and the rim is 0 from it.
      expect(placeShoreGap(island.id, island.center.x, island.center.z)).toBe(Math.min(island.radiusX, island.radiusZ));
      const rim = { x: island.center.x + Math.cos(island.rotation) * island.radiusX, z: island.center.z + Math.sin(island.rotation) * island.radiusX };
      expect(Math.abs(placeShoreGap(island.id, rim.x, rim.z))).toBeLessThan(1e-9);
    }
  });

  // Re-pinned at the switch (stage 3a): the shores are the lake country's, not the places' ellipses.
  it('shoreGap is the lake data\'s shore distance: above 0 ashore, below 0 afloat', () => {
    let afloat = 0;
    for (const { x, z } of POINTS) {
      const exact = lakeShoreDistance(COUNTRY, x, z);
      const gap = shoreGap(x, z);
      // Read by blend between nodes 4 m apart: true to a few metres, and never on the wrong side of a shore but at the waterline.
      expect(Math.abs(gap - exact), `at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(3);
      if (Math.abs(exact) > 3) expect(gap > 0).toBe(exact > 0);
      if (exact < -3) {
        const barrier = Math.max(gateSurface(x, z), fallsBed(x, z));
        if (barrier > -.5) expect(terrainHeight(x, z)).toBeCloseTo(barrier, 0);
        else {
          afloat += 1;
          expect(terrainHeight(x, z)).toBeLessThan(0);
        }
      }
      if (exact > 3) expect(terrainHeight(x, z)).toBeGreaterThan(0);
    }
    expect(afloat).toBeGreaterThan(300);
  });

  it('arriving at an island is the old test: within 40 m of its shore', () => {
    const random = seeded(11);
    for (const { x, z } of POINTS) {
      const island = ISLANDS[Math.floor(random() * ISLANDS.length)];
      const old = shoreDistance(ISLANDS_BY_ID[island.id], x, z) <= ISLAND_ARRIVAL_METRES;
      const player = { position: { x, y: 0, z }, mode: 'canoe' } as unknown as PlayerState;
      expect(isAtPlace(PLACES_BY_ID[islandPlaceId(island.id)], player)).toBe(old);
    }
  });

  it('placeGround holds the numbers the rules used to work out from the radii', () => {
    for (const island of ISLANDS) {
      const ground = placeGround(island.id);
      expect(ground).toEqual(groundOf(island));
      expect({ x: ground.x, z: ground.z }).toEqual(island.center);
      expect(ground.reach).toBe(Math.max(island.radiusX, island.radiusZ));
      expect(ground.halfAlong).toBe(island.radiusX);
      expect(ground.halfAcross).toBe(island.radiusZ);
      expect(ground.rotation).toBe(island.rotation);
      expect(ground.hectares).toBe((Math.PI * island.radiusX * island.radiusZ) / 10_000);
      expect(ground.shoreMetres).toBe(Math.PI * (3 * (island.radiusX + island.radiusZ) - Math.sqrt((3 * island.radiusX + island.radiusZ) * (island.radiusX + 3 * island.radiusZ))));
      expect(islandHectares(island)).toBe(ground.hectares);
      expect(shoreLength(island)).toBe(ground.shoreMetres);
    }
  });

  it('discovery and the surf read the same distances as before', () => {
    for (const { x, z } of POINTS) {
      for (const island of ISLANDS) {
        const ground = placeGround(island.id);
        // step.ts, discovery: the distance to the middle against the range plus the long radius.
        const oldDiscovered = Math.hypot(island.center.x - x, island.center.z - z) <= TUNING.world.discoverRange + Math.max(island.radiusX, island.radiusZ);
        expect(Math.hypot(ground.x - x, ground.z - z) <= TUNING.world.discoverRange + ground.reach).toBe(oldDiscovered);
      }
      // audio/layers.ts, open water: metres outside the nearest island's long radius.
      const island = ISLANDS_BY_ID[nearestIsland(x, z)];
      const oldOffshore = Math.hypot(x - island.center.x, z - island.center.z) - Math.max(island.radiusX, island.radiusZ);
      const ground = placeGround(placeNear(x, z));
      expect(Math.hypot(x - ground.x, z - ground.z) - ground.reach).toBe(oldOffshore);
    }
  });

  // Re-pinned at the switch (stage 3a).
  it('the box is the lake data\'s: 2200 m by 3000 m', () => {
    expect(COUNTRY_BOX).toEqual({ westX: -1100, eastX: 1100, northZ: -1500, southZ: 1500 });
  });
});
