/**
 * `sim/country.ts` against the old names, on 5000 seeded points across the whole box.
 *
 * Stage 2 of the lake chain changes no behaviour: every answer the rules now take from `country` must be the very
 * number the island code gave. The old formulas are written out here, not imported, wherever the rules used to
 * work them out in place (discovery, the surf's open water, an island's area and shoreline).
 */
import { describe, expect, it } from 'vitest';
import { ISLANDS, ISLANDS_BY_ID, ISLAND_ARRIVAL_METRES, PLACES_BY_ID, TUNING, islandPlaceId, shoreDistance, spotPosition } from '../src/data/index.ts';
import { placeShoreDistance } from '../src/data/places.ts';
import { COUNTRY_BOX, groundOf, landingPath, placeAt, placeGround, placeLanding, placeNear, placeShoreGap, shoreGap } from '../src/sim/country.ts';
import { islandHectares, shoreLength } from '../src/sim/scatter.ts';
import { isAtPlace } from '../src/sim/places.ts';
import type { PlayerState } from '../src/sim/types.ts';
import { islandAt, islandLanding, nearestIsland } from '../src/sim/world.ts';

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
      expect(landingPath(island, 1)).toEqual(spotPosition(island, island.landing));
      expect(landingPath(island, 1)).toEqual(islandLanding(island.id).shore);
      expect(landingPath(island, 1.5)).toEqual(islandLanding(island.id).approach);
      // scatter.ts, the lane kept clear of trees: the old spots at 0.88 and 0.76 of the landing.
      for (const share of [0.88, 0.76]) {
        expect(landingPath(island, share)).toEqual(spotPosition(island, { along: island.landing.along * share, across: island.landing.across * share }));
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

  it('shoreGap is minus the old distance to the nearest island afloat, and 0 or more ashore', () => {
    for (const { x, z } of POINTS) {
      const old = Math.min(...ISLANDS.map((island) => shoreDistance(island, x, z)));
      const gap = shoreGap(x, z);
      if (old > 0) expect(gap).toBe(-old);
      else {
        expect(gap).toBeGreaterThanOrEqual(0);
        expect(placeAt(x, z)).not.toBeNull();
      }
    }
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

  it('the box is the old square, 1500 m each way', () => {
    expect(COUNTRY_BOX).toEqual({ westX: -half, eastX: half, northZ: -half, southZ: half });
  });
});
