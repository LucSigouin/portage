/**
 * Dense islands (wave B): the undergrowth's rules, checked from the game's own data and not from the code that places
 * it, on every island; the measured targets on three islands of different character; and the drawing.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ISLANDS, ISLANDS_BY_ID, NODES_BY_ISLAND, spotPosition } from '../../../src/data/index.ts';
import type { IslandDefinition } from '../../../src/data/index.ts';
import { bodyBlocked, keepOutCircles, terrainHeight } from '../../../src/sim/index.ts';
import { CAMP_CLEARING, LANDMARK_CLEARANCE } from '../../../src/sim/scatter.ts';
import { landingPath, walkable } from '../../../src/sim/country.ts';
import { scatterIsland } from '../../../src/sim/scatter.ts';
import { placementSolids } from '../../../src/sim/solids.ts';
import { floraMixFor } from '../../../src/data/flora.ts';
import { DENSE_MOST, DenseLayer, densePlacements } from '../../../src/look/soft/dense.ts';
import { growIsland } from '../../../src/look/soft/dense/grow.ts';
import type { DensePlacement } from '../../../src/look/soft/dense.ts';
import { KINDS } from '../../../src/look/soft/dense/kinds.ts';
import { characterOf } from '../../../src/look/soft/dense/character.ts';
import { densityOf } from '../../../src/look/soft/dense/measure.ts';
import { ModelLibrary } from '../../../src/look/soft/models.ts';

const placed = new Map<string, DensePlacement[]>();
const of = (island: IslandDefinition): DensePlacement[] => {
  let list = placed.get(island.id);
  if (!list) placed.set(island.id, (list = densePlacements(island)));
  return list;
};

/** What shows above the ground (or the water) where a thing stands, metres. */
const shown = (placement: DensePlacement): number => placement.y + KINDS[placement.kind].tallest * placement.scale - Math.max(terrainHeight(placement.x, placement.z), placement.kind === 'lily' ? -9 : 0);

describe('dense islands: play stays readable', () => {
  it('leaves the open ground open: only a short tuft or moss, never on the trodden way up, by a fire, by a landmark or in a solid', () => {
    let onOpen = 0;
    for (const island of ISLANDS) {
      const camp = island.camp ? spotPosition(island, island.camp.spot) : null;
      const isRing = (circle: { x: number; z: number; radius: number }): boolean => camp !== null && circle.x === camp.x && circle.z === camp.z && circle.radius === CAMP_CLEARING;
      const circles = keepOutCircles(island).filter((circle) => !isRing(circle));
      const landing = landingPath(island, 1);
      const end = camp ?? landingPath(island, 0);
      const fires = island.landmarks.filter((landmark) => landmark.kind === 'campfire' || landmark.kind === 'forge_hearth').map((landmark) => spotPosition(island, landmark.spot));
      const cores = island.landmarks.map((landmark) => ({ ...spotPosition(island, landmark.spot), radius: LANDMARK_CLEARANCE[landmark.kind] * 0.7 }));
      for (const placement of of(island)) {
        if (!circles.some((circle) => Math.hypot(circle.x - placement.x, circle.z - placement.z) < circle.radius)) continue;
        onOpen += 1;
        expect(['tuft', 'moss'], `${island.id} ${placement.kind} on open ground`).toContain(placement.kind);
        const length2 = (end.x - landing.x) ** 2 + (end.z - landing.z) ** 2 || 1;
        const share = Math.max(0, Math.min(1, ((placement.x - landing.x) * (end.x - landing.x) + (placement.z - landing.z) * (end.z - landing.z)) / length2));
        expect(Math.hypot(placement.x - (landing.x + (end.x - landing.x) * share), placement.z - (landing.z + (end.z - landing.z) * share))).toBeGreaterThanOrEqual(1.6);
        for (const fire of fires) expect(Math.hypot(fire.x - placement.x, fire.z - placement.z)).toBeGreaterThanOrEqual(3.5);
        for (const core of cores) expect(Math.hypot(core.x - placement.x, core.z - placement.z)).toBeGreaterThanOrEqual(core.radius);
        expect(bodyBlocked(placement.x, placement.z, 0.05)).toBe(false);
      }
    }
    expect(onOpen).toBeGreaterThan(500);
  });

  it('only ankle-deep cover in a camp\'s ring', () => {
    for (const island of ISLANDS) {
      if (!island.camp) continue;
      const camp = spotPosition(island, island.camp.spot);
      for (const placement of of(island)) {
        if (Math.hypot(camp.x - placement.x, camp.z - placement.z) >= CAMP_CLEARING) continue;
        expect(['grass', 'flowers', 'fern', 'moss', 'tuft']).toContain(placement.kind);
      }
    }
  });

  it('nothing on a node, and round a node or a boulder only low cover, so what is gathered reads from 10 m', () => {
    let low = 0;
    for (const island of ISLANDS) {
      const nodes = NODES_BY_ISLAND[island.id] ?? [];
      const boulders = scatterIsland(island, floraMixFor(island)).filter((placement) => placement.kind === 'boulder').flatMap((placement) => placementSolids(island.id, placement));
      for (const placement of of(island)) {
        const nodeGap = Math.min(Infinity, ...nodes.map((node) => Math.hypot(node.position.x - placement.x, node.position.z - placement.z)));
        expect(nodeGap, `${island.id} ${placement.kind} on a node`).toBeGreaterThanOrEqual(2.4);
        const byBoulder = boulders.some((boulder) => Math.hypot(boulder.x - placement.x, boulder.z - placement.z) < boulder.radius + 1.2);
        if (nodeGap < 4.5 || byBoulder) {
          low += 1;
          expect(shown(placement), `${island.id} ${placement.kind} would hide a thing gathered`).toBeLessThanOrEqual(0.32 + 1e-6);
        }
      }
    }
    expect(low).toBeGreaterThan(200);
  });

  it('nothing hard and taller than a step where the rules let a walker through', () => {
    let tall = 0;
    for (const island of ISLANDS) {
      for (const placement of of(island)) {
        if (!KINDS[placement.kind].hard || shown(placement) <= 0.32 + 1e-6) continue;
        tall += 1;
        expect(!walkable(placement.x, placement.z) || bodyBlocked(placement.x, placement.z, 0.02), `${island.id} ${placement.kind} at ${placement.x.toFixed(1)}, ${placement.z.toFixed(1)} stands ${shown(placement).toFixed(2)} m on open ground`).toBe(true);
      }
    }
    // The edge belt, the young trees at trunks and rocks in the bush are all of that kind: there are many.
    expect(tall).toBeGreaterThan(500);
  });

  it('lays fallen wood on open ground sunk, a step high at most: rotten logs in the moss', () => {
    let lying = 0;
    for (const island of ISLANDS) {
      for (const placement of of(island)) {
        if (placement.kind !== 'log' || !walkable(placement.x, placement.z) || bodyBlocked(placement.x, placement.z, 0.02)) continue;
        // A log bigger than a step lies here only sunk.
        if (KINDS.log.tallest * placement.scale > 0.4) lying += 1;
        expect(placement.y).toBeLessThan(terrainHeight(placement.x, placement.z));
        expect(shown(placement)).toBeLessThanOrEqual(0.32 + 1e-6);
      }
    }
    expect(lying).toBeGreaterThan(100);
  });

  it('is the same every time for an island, whatever was grown before it', () => {
    const first = densePlacements(ISLANDS_BY_ID.heron_marsh);
    densePlacements(ISLANDS_BY_ID.quarry_face);
    expect(densePlacements(ISLANDS_BY_ID.heron_marsh)).toEqual(first);
  });
});

describe('dense islands: full, and each its own', () => {
  // Wave A's numbers (main 4e613d4), measured by the same measure: things drawn per 100 m2 and the widest bare patch.
  const BEFORE: Record<string, number> = { home_knoll: 21.54, heron_marsh: 21.7, quarry_face: 24.02 };
  for (const id of Object.keys(BEFORE)) {
    it(`${id} (${characterOf(ISLANDS_BY_ID[id as keyof typeof ISLANDS_BY_ID])}): at least double wave A, no bare patch wider than 8 m`, () => {
      const island = ISLANDS_BY_ID[id as keyof typeof ISLANDS_BY_ID];
      const density = densityOf(island, of(island));
      expect(density.per100).toBeGreaterThanOrEqual(2 * BEFORE[id]);
      expect(density.barePatch).toBeLessThanOrEqual(8);
    });
  }

  it('draws every island whole: no island grows more than the cap keeps, so no strip loses its carpet', () => {
    for (const island of ISLANDS) expect(growIsland(island).placements.length, island.id).toBeLessThanOrEqual(DENSE_MOST);
  });

  it('reads each island\'s character from its data', () => {
    const expected: Record<string, string> = {
      blue_burn: 'burn', pylon_line: 'burn', scrapyard_bar: 'works', the_boathouse: 'works', boom_bay: 'works',
      heron_marsh: 'marsh', plane_bay: 'marsh', whistle_rock: 'marsh', birch_islet: 'birch', orchard_hill: 'meadow',
      cabin_roofs: 'clearing', steeple_rock: 'clearing', quarry_face: 'rock', fire_tower_ridge: 'rock', dads_lean_to: 'rock',
      the_beacon: 'rock', silo_twins: 'rock', truss_bridge: 'gravel', dam_crest: 'gravel', otter_rock: 'gravel',
      fogbound: 'gravel', wolf_sand: 'mossy', leaning_pine: 'mossy', home_knoll: 'woods', supper_rock: 'woods',
    };
    for (const island of ISLANDS) expect(characterOf(island), island.id).toBe(expected[island.id]);
  });

  it('grows what its character grows: fireweed on a burn, reeds by a marsh, stone and moss on rock, flowers in a meadow', () => {
    const share = (id: keyof typeof ISLANDS_BY_ID, kinds: string[]): number => {
      const list = of(ISLANDS_BY_ID[id]).filter((placement) => placement.kind !== 'tuft');
      return list.filter((placement) => kinds.includes(placement.kind)).length / list.length;
    };
    expect(share('blue_burn', ['fireweed'])).toBeGreaterThan(0.12);
    expect(share('heron_marsh', ['fireweed'])).toBeLessThan(0.01);
    expect(share('heron_marsh', ['reeds', 'sedge'])).toBeGreaterThan(0.25);
    expect(share('quarry_face', ['stone', 'pebble', 'moss', 'rock'])).toBeGreaterThan(0.3);
    expect(share('quarry_face', ['flowers'])).toBeLessThan(0.03);
    expect(share('orchard_hill', ['flowers'])).toBeGreaterThan(0.12);
    expect(share('birch_islet', ['fern'])).toBeGreaterThan(0.2);
  });
});

describe('dense islands: the drawing', () => {
  it('draws exactly what is in reach, whole near and thinning to nothing at the reach, from its filed cells', () => {
    const island = ISLANDS_BY_ID.home_knoll;
    const layer = new DenseLayer(new ModelLibrary([]), [{ definition: island }], null);
    const eye = new THREE.Vector3(island.center.x + 7, 3, island.center.z - 4);
    layer.setReach(110, 1);
    layer.update(eye);
    // The same count, worked out plainly: every placement against its kind's reach and the thinning.
    let expected = 0;
    for (const placement of densePlacements(island)) {
      const reach = 110 * KINDS[placement.kind].reach;
      const distance = Math.hypot(Math.fround(placement.x) - eye.x, Math.fround(placement.z) - eye.z);
      if (distance > reach) continue;
      const keep = Math.min(1, (1 - distance / reach) / 0.4);
      if (Math.fround(placement.roll) <= keep) expected += 1;
    }
    expect(layer.drawnCount).toBe(expected);
    expect(layer.drawnCount).toBeGreaterThan(3000);
    // Far from every island: nothing.
    layer.update(new THREE.Vector3(island.center.x + 3000, 3, island.center.z));
    expect(layer.drawnCount).toBe(0);
  });
});
