/**
 * The 15 places on their seats in the lake country: the gate of the switch (stage 3 of the lake chain).
 *
 * The ground is `terrainHeight`, the game's own, never the lake files' functions, except where a check says
 * "agrees with the lake data".
 */
import { describe, expect, it } from 'vitest';
import { HULL_TIERS } from '../src/data/canoe.ts';
import { COUNTRY, SEATS, WORLD_ID, seatSlot } from '../src/data/country.ts';
import { NPCS } from '../src/data/dialogue.ts';
import { LAKE_BOX } from '../src/data/lakes.ts';
import { MAIN_QUESTS } from '../src/data/quests.ts';
import type { IslandId } from '../src/data/types.ts';
import { ISLANDS, ISLANDS_BY_ID, REGIONS, START, spotPosition } from '../src/data/world.ts';
import { placeAt, placeLanding, shoreGap } from '../src/sim/country.ts';
import { canWalk } from '../src/sim/foot.ts';
import { lakeGrid, landHeight, shoreDistance } from '../src/sim/lakes.ts';
import { createGame } from '../src/sim/step.ts';
import { baseRoughnessAt, currentAt, groundHeight, hullGrounding, landingBerth, regionAt, terrainHeight } from '../src/sim/world.ts';

/** mulberry32: the same points on every machine. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const DEEPEST_DRAFT = Math.max(...HULL_TIERS.map((tier) => tier.dimensions.draft));

/** Everything that stands at a place: its camp, its landmarks, its people. */
function furniture(placeId: IslandId): { what: string; x: number; z: number }[] {
  const definition = ISLANDS_BY_ID[placeId];
  const things = definition.landmarks.map((entry) => ({ what: `${placeId} ${entry.kind}`, ...spotPosition(definition, entry.spot) }));
  if (definition.camp) things.push({ what: `${placeId} camp`, ...spotPosition(definition, definition.camp.spot) });
  for (const person of Object.values(NPCS)) {
    if (person.islandId === placeId) things.push({ what: `${placeId} ${person.id}`, ...spotPosition(definition, person.spot) });
  }
  return things;
}

/** The ground a walker can reach from a point, by the game's own step rule, on a grid of `cell` metres out to `reach`. */
function walkable(fromX: number, fromZ: number, reach: number, cell = 1.5): (x: number, z: number) => boolean {
  const middle = Math.ceil(reach / cell);
  const size = middle * 2 + 1;
  const reached = new Uint8Array(size * size);
  const queue = [middle * size + middle];
  reached[queue[0]] = 1;
  for (let head = 0; head < queue.length; head += 1) {
    const index = queue[head];
    const column = index % size;
    const row = (index - column) / size;
    for (const [stepRow, stepColumn] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const otherRow = row + stepRow;
      const otherColumn = column + stepColumn;
      if (otherRow < 0 || otherRow >= size || otherColumn < 0 || otherColumn >= size) continue;
      const other = otherRow * size + otherColumn;
      if (reached[other]) continue;
      if (!canWalk(fromX + (column - middle) * cell, fromZ + (row - middle) * cell, fromX + (otherColumn - middle) * cell, fromZ + (otherRow - middle) * cell)) continue;
      reached[other] = 1;
      queue.push(other);
    }
  }
  return (x, z) => {
    const column = Math.round((x - fromX) / cell + middle);
    const row = Math.round((z - fromZ) / cell + middle);
    return column >= 0 && column < size && row >= 0 && row < size && reached[row * size + column] === 1;
  };
}

/** The water a canoe of the deepest draft can paddle to from the start, on a grid of 4 m over the whole box. */
const paddled = (() => {
  const cell = 4;
  const columns = Math.round((LAKE_BOX.eastX - LAKE_BOX.westX) / cell);
  const rows = Math.round((LAKE_BOX.southZ - LAKE_BOX.northZ) / cell);
  const cellOf = (x: number, z: number): number => {
    const column = Math.floor((x - LAKE_BOX.westX) / cell);
    const row = Math.floor((z - LAKE_BOX.northZ) / cell);
    return column < 0 || column >= columns || row < 0 || row >= rows ? -1 : row * columns + column;
  };
  const floats = (index: number): boolean => terrainHeight(LAKE_BOX.westX + ((index % columns) + 0.5) * cell, LAKE_BOX.northZ + (Math.floor(index / columns) + 0.5) * cell) < -(DEEPEST_DRAFT + 0.1);
  const reached = new Uint8Array(columns * rows);
  const start = cellOf(START.canoe.x, START.canoe.z);
  const queue = [start];
  reached[start] = 1;
  for (let head = 0; head < queue.length; head += 1) {
    const index = queue[head];
    const column = index % columns;
    for (const step of [1, -1, columns, -columns]) {
      const other = index + step;
      if (other < 0 || other >= reached.length || reached[other]) continue;
      if ((step === 1 && column === columns - 1) || (step === -1 && column === 0)) continue;
      if (!floats(other)) continue;
      reached[other] = 1;
      queue.push(other);
    }
  }
  return (x: number, z: number): boolean => {
    const index = cellOf(x, z);
    return index >= 0 && reached[index] === 1;
  };
})();

describe('the seats of the 15 places', () => {
  it('seats every place on its own slot of the layout Luc picked', () => {
    expect(COUNTRY.id).toBe('c');
    expect(WORLD_ID).toBe('lakes-c-1');
    expect(Object.keys(SEATS).sort()).toEqual(ISLANDS.map((definition) => definition.id).sort());
    const slots = ISLANDS.map((definition) => SEATS[definition.id].slot);
    expect(new Set(slots).size).toBe(15);
    for (const definition of ISLANDS) {
      const slot = seatSlot(definition.id);
      // On the main chain: a side lake is out of reach until the portage exists.
      expect(COUNTRY.mainLine, `${definition.id} on ${slot.waterId}`).toContain(slot.waterId);
      expect(definition.regionId).toBe(COUNTRY.waters.find((water) => water.id === slot.waterId)?.regionId);
    }
  });

  it('keeps every place whole on dry ground: its plan, its camp, its landmarks and its people', () => {
    for (const definition of ISLANDS) {
      for (let ring = 0; ring <= 10; ring += 1) {
        for (let turn = 0; turn < 48; turn += 1) {
          const angle = (turn / 48) * Math.PI * 2;
          const spot = spotPosition(definition, { along: (Math.cos(angle) * ring) / 10, across: (Math.sin(angle) * ring) / 10 });
          expect(terrainHeight(spot.x, spot.z), `${definition.id} at ${spot.x.toFixed(0)}, ${spot.z.toFixed(0)}`).toBeGreaterThan(0.1);
        }
      }
      for (const thing of furniture(definition.id)) {
        expect(terrainHeight(thing.x, thing.z), thing.what).toBeGreaterThan(0.3);
        expect(placeAt(thing.x, thing.z), thing.what).toBe(definition.id);
      }
    }
  });

  it('lets a walker reach every camp, landmark and person from the landing', () => {
    for (const definition of ISLANDS) {
      const landing = placeLanding(definition.id);
      const far = Math.max(...furniture(definition.id).map((thing) => Math.hypot(thing.x - landing.shore.x, thing.z - landing.shore.z)));
      const reached = walkable(landing.shore.x, landing.shore.z, far + 40);
      for (const thing of furniture(definition.id)) expect(reached(thing.x, thing.z), thing.what).toBe(true);
    }
  });

  it('gives every place a landing a canoe can reach from the start: a berth afloat, within 12 m of dry ground', () => {
    for (const definition of ISLANDS) {
      // Stepping ashore there is landing on the place: the quests' "land" steps read the place under the feet.
      const ashore = placeLanding(definition.id).shore;
      expect(placeAt(ashore.x, ashore.z), `${definition.id}: the place at its landing's shore`).toBe(definition.id);
      const landing = placeLanding(definition.id);
      expect(shoreGap(landing.approach.x, landing.approach.z), `${definition.id} approach`).toBeLessThan(0);
      expect(Math.abs(terrainHeight(landing.shore.x, landing.shore.z)), `${definition.id} shore`).toBeLessThan(0.1);
      expect(paddled(landing.approach.x, landing.approach.z), `${definition.id} approach by water`).toBe(true);
      for (let tier = 0; tier < HULL_TIERS.length; tier += 1) {
        const berth = landingBerth(definition.id, tier);
        expect(hullGrounding(berth.x, berth.z, berth.heading, tier), `${definition.id} berth, hull ${tier}`).toBeLessThanOrEqual(0);
        let dry = Infinity;
        for (let ahead = 0; ahead <= 14; ahead += 0.25) {
          if (terrainHeight(berth.x + Math.sin(berth.heading) * ahead, berth.z - Math.cos(berth.heading) * ahead) > 0) { dry = ahead; break; }
        }
        expect(dry, `${definition.id} berth to dry ground, hull ${tier}`).toBeLessThanOrEqual(12);
      }
      // Stepping out at the berth finds standing ground the walker can go on from.
      const berth = landingBerth(definition.id, 0);
      expect(Math.hypot(berth.x - landing.shore.x, berth.z - landing.shore.z), `${definition.id} berth to shore`).toBeLessThan(12);
    }
  });

  it('keeps the three tall places tall', () => {
    const tall: [IslandId, string, number][] = [['quarry_face', 'quarry_cut', 30], ['fire_tower_ridge', 'fire_tower', 26], ['the_beacon', 'radio_tower', 30]];
    for (const [placeId, kind, height] of tall) {
      const definition = ISLANDS_BY_ID[placeId];
      expect(SEATS[placeId].rise?.height).toBe(height);
      expect(terrainHeight(definition.center.x, definition.center.z), `${placeId} middle`).toBeGreaterThanOrEqual(height);
      const landmark = definition.landmarks.find((entry) => entry.kind === kind)!;
      const at = spotPosition(definition, landmark.spot);
      expect(groundHeight(at.x, at.z), `${placeId} ${kind}`).toBeGreaterThanOrEqual(height * 0.8);
    }
    // And no other place was lifted: a low place stays a shore.
    for (const definition of ISLANDS) {
      if (SEATS[definition.id].rise) continue;
      expect(terrainHeight(definition.center.x, definition.center.z), definition.id).toBeLessThan(4);
    }
  });

  it('keeps the main line in its order, south to north', () => {
    const stops: { what: string; z: number }[] = [];
    for (const quest of MAIN_QUESTS) {
      for (const objective of quest.objectives) {
        if (objective.type === 'land') stops.push({ what: objective.islandId, z: ISLANDS_BY_ID[objective.islandId].center.z });
        if (objective.type === 'enter_region') {
          const waters = COUNTRY.waters.filter((water) => water.kind === 'main' && water.regionId === objective.regionId);
          expect(waters.length, objective.regionId).toBeGreaterThan(0);
        }
      }
    }
    expect(stops.map((stop) => stop.what)).toEqual(['home_knoll', 'steeple_rock', 'fire_tower_ridge', 'the_beacon']);
    for (let index = 1; index < stops.length; index += 1) expect(stops[index].z, `${stops[index].what} north of ${stops[index - 1].what}`).toBeLessThan(stops[index - 1].z);
    // A lake's region is never calmer than the one south of it on the chain.
    const order = REGIONS.map((region) => region.id);
    const chain = COUNTRY.mainLine.map((id) => order.indexOf(COUNTRY.waters.find((water) => water.id === id)!.regionId));
    for (let index = 1; index < chain.length; index += 1) expect(chain[index]).toBeGreaterThanOrEqual(chain[index - 1]);
  });
});

describe('the ground of the lake country', () => {
  it('agrees with the lake data within 0.5 m on 5000 seeded points', () => {
    const random = seeded(3);
    let worst = 0;
    let nearShore = 0;
    for (let index = 0; index < 5000; index += 1) {
      const x = LAKE_BOX.westX + random() * (LAKE_BOX.eastX - LAKE_BOX.westX);
      const z = LAKE_BOX.northZ + random() * (LAKE_BOX.southZ - LAKE_BOX.northZ);
      const shore = shoreDistance(COUNTRY, x, z);
      if (Math.abs(shore) < 20) nearShore += 1;
      // A rise stands only on its own hill: the lake data knows nothing of it.
      const lifted = ISLANDS.some((definition) => SEATS[definition.id].rise
        && Math.hypot(x - definition.center.x, z - definition.center.z) < (SEATS[definition.id].rise?.radius ?? 0));
      if (lifted) continue;
      const error = Math.abs(terrainHeight(x, z) - landHeight(COUNTRY, x, z));
      if (error > worst) worst = error;
      expect(error, `at ${x.toFixed(1)}, ${z.toFixed(1)} (shore ${shore.toFixed(1)} m)`).toBeLessThanOrEqual(0.5);
      // Water is water and land is land, but for the last metre and a half at the waterline.
      if (shore < -1.5) expect(terrainHeight(x, z), `afloat at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(0);
      if (shore > 1.5) expect(terrainHeight(x, z), `ashore at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeGreaterThan(0);
    }
    expect(nearShore).toBeGreaterThan(200);
    console.log(`terrainHeight against landHeight on 5000 points: worst ${worst.toFixed(3)} m; ${nearShore} within 20 m of a shore`);
  });

  it('is continuous across every shore: no step at the waterline', () => {
    const random = seeded(11);
    let crossings = 0;
    let steepest = 0;
    for (let index = 0; index < 8000; index += 1) {
      const x = LAKE_BOX.westX + 100 + random() * (LAKE_BOX.eastX - LAKE_BOX.westX - 200);
      const z = LAKE_BOX.northZ + 100 + random() * (LAKE_BOX.southZ - LAKE_BOX.northZ - 200);
      const angle = random() * Math.PI * 2;
      let before = terrainHeight(x, z);
      for (let travelled = 0.25; travelled <= 12; travelled += 0.25) {
        const height = terrainHeight(x + Math.cos(angle) * travelled, z + Math.sin(angle) * travelled);
        if ((before < 0) !== (height < 0)) {
          crossings += 1;
          steepest = Math.max(steepest, Math.abs(height - before));
          expect(Math.abs(height - before), `across the shore near ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(0.15);
        }
        before = height;
      }
    }
    expect(crossings).toBeGreaterThan(150);
    console.log(`${crossings} shore crossings, the largest change over 0.25 m: ${steepest.toFixed(3)} m`);
  });

  it('floats a canoe wherever the lake data says a canoe can go', () => {
    const grid = lakeGrid(COUNTRY);
    let checked = 0;
    const shoals: string[] = [];
    for (let index = 0; index < grid.shore.length; index += 7) {
      // Water with 12 m of room each side: where the lake tests route a canoe.
      if (grid.clearance[index] < 12) continue;
      const x = LAKE_BOX.westX + ((index % grid.columns) + 0.5) * grid.cell;
      const z = LAKE_BOX.northZ + (Math.floor(index / grid.columns) + 0.5) * grid.cell;
      checked += 1;
      if (terrainHeight(x, z) >= -(DEEPEST_DRAFT + 0.1)) shoals.push(`${x}, ${z}: ${terrainHeight(x, z).toFixed(2)}`);
    }
    console.log(`${checked} cells of open water checked, ${shoals.length} too shallow for the deepest hull`);
    expect(shoals).toEqual([]);
    expect(checked).toBeGreaterThan(5000);
    expect(paddled(COUNTRY.goal.landing.x, COUNTRY.goal.landing.z), 'the goal by water from the start').toBe(true);
  });

  it('runs the current of a lake along its narrows: with the channel inside one, the lake\'s own bearing in open water', () => {
    let lakes = 0;
    for (const water of COUNTRY.waters) {
      const own = REGIONS.find((region) => region.id === water.regionId)!.current;
      const speed = Math.hypot(own.x, own.z);
      if (speed === 0) continue;
      lakes += 1;
      let channels = 0;
      for (const link of COUNTRY.links) {
        if (link.kind !== 'narrows' || (link.from !== water.id && link.to !== water.id)) continue;
        for (const [ax, az, , bx, bz] of link.pieces) {
          const length = Math.hypot(bx - ax, bz - az);
          const axis = { x: (bx - ax) / length, z: (bz - az) / length };
          let running = 0;
          for (let step = 0; step <= 40; step += 1) {
            const x = ax + ((bx - ax) * step) / 40;
            const z = az + ((bz - az) * step) / 40;
            const current = currentAt(x, z);
            const here = Math.hypot(current.x, current.z);
            expect(here, `${link.id} at ${x.toFixed(0)}, ${z.toFixed(0)}`).toBeLessThanOrEqual(speed + 1e-6);
            if (here < speed * 0.5) continue;
            running += 1;
            // Along the channel, not across it, and with the lake's own sense.
            expect(Math.abs(current.x * axis.z - current.z * axis.x) / here, `${link.id} at ${x.toFixed(0)}, ${z.toFixed(0)}: across the channel`).toBeLessThan(0.2);
            expect(current.x * own.x + current.z * own.z, `${link.id}: with the lake's sense`).toBeGreaterThanOrEqual(0);
          }
          expect(running, `${link.id}: points of its middle line where the current runs`).toBeGreaterThan(3);
          channels += 1;
        }
      }
      // A side lake is reached on foot: no narrows, so its current is its region's own everywhere.
      if (water.kind === 'main') expect(channels, `${water.id}: narrows with water of their own`).toBeGreaterThan(0);
    }
    expect(lakes).toBeGreaterThan(0);
    // Open water of the fast lake, far from both narrows, keeps the region's own current; a calm lake has none.
    const dam = ISLANDS_BY_ID.dam_crest.center;
    const berth = landingBerth('dam_crest', 0);
    const open = currentAt(berth.x, berth.z);
    const narrows = REGIONS.find((region) => region.id === 'narrows')!.current;
    expect(regionAt(dam.x, dam.z).id).toBe('narrows');
    expect(open.x).toBeCloseTo(narrows.x, 2);
    expect(open.z).toBeCloseTo(narrows.z, 2);
    expect(currentAt(START.canoe.x, START.canoe.z)).toEqual({ x: 0, z: 0 });
  });

  it('starts a new game afloat at the launch, in the leaky canoe, in calm water', () => {
    const state = createGame(1);
    expect(state.worldId).toBe(WORLD_ID);
    const { x, z } = state.canoe.position;
    expect(Math.hypot(x - COUNTRY.spawn.landing.x, z - COUNTRY.spawn.landing.z)).toBeLessThan(15);
    expect(state.canoe.hullTier).toBe(0);
    expect(state.canoe.beached).toBe(false);
    expect(hullGrounding(x, z, state.canoe.heading, 0)).toBeLessThan(-0.5);
    expect(regionAt(x, z).id).toBe('shallows');
    expect(baseRoughnessAt(x, z)).toBe(1);
    expect(paddled(x, z)).toBe(true);
  });
});
