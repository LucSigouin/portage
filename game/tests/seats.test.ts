/**
 * The 25 places on their seats in the lake country: the gate of the switch (stage 3 of the lake chain), and the
 * lore's places since (`scratch/map/lore/BUILD.md`, section 1). Five stand on side lakes, reached over a carry
 * (wave 7): there "by water from the start" reads "by water from the carry's far end".
 *
 * The ground is `terrainHeight`, the game's own, never the lake files' functions, except where a check says
 * "agrees with the lake data".
 */
import { describe, expect, it } from 'vitest';
import { HULL_TIERS } from '../src/data/canoe.ts';
import { COUNTRY, SEATS, WORLD_ID, seatSlot } from '../src/data/country.ts';
import { MAIN_CARRIES, fallsBed } from '../src/data/falls.ts';
import { trailLanding, gateSurface } from '../src/data/gate.ts';
import { NPCS } from '../src/data/dialogue.ts';
import { LAKE_BOX } from '../src/data/lakes.ts';
import { NODES_BY_ISLAND } from '../src/data/nodes.ts';
import { MAIN_QUESTS } from '../src/data/quests.ts';
import type { IslandId } from '../src/data/types.ts';
import { ISLANDS, ISLANDS_BY_ID, REGIONS, START, spotPosition } from '../src/data/world.ts';
import { PAD_NONE, PLACE_SKIRT_METRES, countryTerraces, placeAt, placeLanding, shoreGap } from '../src/sim/country.ts';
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

/**
 * The water a canoe of the deepest draft can paddle to from the start (or from `from`), on a grid of 4 m over the
 * whole box, keeping to water no rougher than `roughest`.
 */
const paddledWithin = (roughest: number, from: { x: number; z: number } = START.canoe) => {
  const cell = 4;
  const columns = Math.round((LAKE_BOX.eastX - LAKE_BOX.westX) / cell);
  const rows = Math.round((LAKE_BOX.southZ - LAKE_BOX.northZ) / cell);
  const cellOf = (x: number, z: number): number => {
    const column = Math.floor((x - LAKE_BOX.westX) / cell);
    const row = Math.floor((z - LAKE_BOX.northZ) / cell);
    return column < 0 || column >= columns || row < 0 || row >= rows ? -1 : row * columns + column;
  };
  const floats = (index: number): boolean => {
    const x = LAKE_BOX.westX + ((index % columns) + 0.5) * cell;
    const z = LAKE_BOX.northZ + (Math.floor(index / columns) + 0.5) * cell;
    return terrainHeight(x, z) < -(DEEPEST_DRAFT + 0.1) && baseRoughnessAt(x, z) <= roughest + 1e-6;
  };
  const reached = new Uint8Array(columns * rows);
  const start = cellOf(from.x, from.z);
  expect(floats(start), `the flood starts afloat at ${from.x.toFixed(0)}, ${from.z.toFixed(0)}`).toBe(true);
  const queue = [start];
  reached[start] = 1;
  // Flood a main carry's far side only after reaching its take-out.
  // The gate and portage tests walk both trails under the canoe.
  const carries = new Map(MAIN_CARRIES.map(link => {
    const near = trailLanding(link, false).approach, far = trailLanding(link, true).approach;
    return [cellOf(near.x, near.z), cellOf(far.x, far.z)];
  }));
  for (let head = 0; head < queue.length; head += 1) {
    const index = queue[head];
    const column = index % columns;
    const putIn = carries.get(index);
    if (putIn !== undefined && !reached[putIn] && floats(putIn)) {
      reached[putIn] = 1;
      queue.push(putIn);
    }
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
};

/** Any water at all a canoe reaches from the start. */
const paddled = paddledWithin(Infinity);

/** The side lakes' places (wave 7): each on a side lake, reached over the carry whose far end is on its water. */
const SIDE_PLACES = ISLANDS.filter((definition) => COUNTRY.waters.find((water) => water.id === seatSlot(definition.id).waterId)?.kind === 'side')
  .map((definition) => definition.id);

/** The carry to a side place's lake. */
const carryTo = (placeId: IslandId) => {
  const carry = COUNTRY.links.find((link) => link.kind === 'portage' && link.to === seatSlot(placeId).waterId);
  if (!carry || carry.kind !== 'portage') throw new Error(`no carry to ${placeId}`);
  return carry;
};

/** The deepest hull's water nearest a point (a carry's end is on land): the first afloat on rings of 2 m, out to 60 m. */
function afloatNear(point: { x: number; z: number }): { x: number; z: number } {
  for (let radius = 0; radius <= 60; radius += 2) {
    for (let turn = 0; turn < 36; turn += 1) {
      const x = point.x + Math.cos((turn * Math.PI) / 18) * radius;
      const z = point.z + Math.sin((turn * Math.PI) / 18) * radius;
      // The middle of the flood's 4 m cell that holds the point, so the flood starts on a cell it counts as afloat.
      const middle = {
        x: LAKE_BOX.westX + (Math.floor((x - LAKE_BOX.westX) / 4) + 0.5) * 4,
        z: LAKE_BOX.northZ + (Math.floor((z - LAKE_BOX.northZ) / 4) + 0.5) * 4,
      };
      if (terrainHeight(middle.x, middle.z) < -(DEEPEST_DRAFT + 0.1)) return middle;
    }
  }
  throw new Error(`no water near ${point.x}, ${point.z}`);
}

/** The water a canoe set down at a side place's carry end reaches, any roughness: its own lake. */
const SIDE_WATER = new Map(SIDE_PLACES.map((placeId) => [placeId, paddledWithin(Infinity, afloatNear(carryTo(placeId).path.at(-1)!))]));

/** By water from the start, or for a side place from its carry's far end. */
const byWater = (placeId: IslandId): ((x: number, z: number) => boolean) => SIDE_WATER.get(placeId) ?? paddled;

describe('the seats of the 25 places', () => {
  it('seats every place on its own slot of the layout Luc picked', () => {
    expect(COUNTRY.id).toBe('c');
    expect(WORLD_ID).toBe('lakes-c-7');
    expect(Object.keys(SEATS).sort()).toEqual(ISLANDS.map((definition) => definition.id).sort());
    const slots = ISLANDS.map((definition) => SEATS[definition.id].slot);
    expect(new Set(slots).size).toBe(25);
    // One place on each of the five side lakes (BUILD.md section 1, "after stage 6").
    expect(SIDE_PLACES.sort()).toEqual(['blue_burn', 'boom_bay', 'heron_marsh', 'leaning_pine', 'plane_bay']);
    expect(SIDE_PLACES.map((placeId) => seatSlot(placeId).id).sort()).toEqual(['c-19', 'c-20', 'c-21', 'c-22', 'c-23']);
    expect(SEATS.supper_rock.slot).toBe('c-03');
    // The Cairn stands on the top of the lake, the goal of the layout.
    expect(SEATS.the_beacon.slot).toBe('goal');
    expect(seatSlot('the_beacon')).toMatchObject({ x: COUNTRY.goal.x, z: COUNTRY.goal.z, landing: COUNTRY.goal.landing });
    for (const definition of ISLANDS) {
      const slot = seatSlot(definition.id);
      // On the main chain, or on a side lake a carry goes to from the main chain.
      if (SIDE_PLACES.includes(definition.id)) expect(COUNTRY.mainLine, `${definition.id}: its carry`).toContain(carryTo(definition.id).from);
      else expect(COUNTRY.mainLine, `${definition.id} on ${slot.waterId}`).toContain(slot.waterId);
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
      // A place with nothing standing on it (Gull Rock, Last Calm, the lore's bare rocks) has nothing to walk to.
      const far = Math.max(0, ...furniture(definition.id).map((thing) => Math.hypot(thing.x - landing.shore.x, thing.z - landing.shore.z)));
      const reached = walkable(landing.shore.x, landing.shore.z, far + 40);
      for (const thing of furniture(definition.id)) expect(reached(thing.x, thing.z), thing.what).toBe(true);
    }
  });

  it('keeps every place within reach of the hull the old valley asked for', () => {
    // The roughest water on the way to each landing. The quests hand out steadier hulls in the old order, so a place
    // that was reached across calm water (1) or open water (2) must not now lie behind rougher water: Last Calm is the
    // last water one float holds (the lore), and Camp Nine holds the radio's crystal, wanted before any hull takes the
    // fast water (3).
    // A side place (wave 7) is judged at its carry's near end, on the main chain: past the carry the side lake is its own
    // water (its region's roughness, the lake's rule). Trout Dam went from the big island (2) to Hourglass Pond, carried
    // from Wishbone Lake's calm water (1).
    const hulls: Record<IslandId, number> = {
      home_knoll: 1, cabin_roofs: 1, birch_islet: 1, orchard_hill: 1, the_boathouse: 1,
      steeple_rock: 2, silo_twins: 2, pylon_line: 2, scrapyard_bar: 2, heron_marsh: 1, truss_bridge: 2,
      quarry_face: 3, fire_tower_ridge: 3, dam_crest: 3, the_beacon: 3,
      otter_rock: 3, fogbound: 3, wolf_sand: 3, dads_lean_to: 3, whistle_rock: 3,
      supper_rock: 1, blue_burn: 1, boom_bay: 2, plane_bay: 3, leaning_pine: 3,
    };
    const within = [1, 2, 3].map((roughest) => paddledWithin(roughest));
    for (const definition of ISLANDS) {
      const side = SIDE_PLACES.includes(definition.id);
      const at = side ? afloatNear(carryTo(definition.id).path[0]) : placeLanding(definition.id).approach;
      expect(within[hulls[definition.id] - 1](at.x, at.z), `${definition.id}: ${side ? 'its carry ' : ''}by water no rougher than ${hulls[definition.id]}`).toBe(true);
      if (side) expect(within[hulls[definition.id] - 2]?.(at.x, at.z) ?? false, `${definition.id}: not calmer`).toBe(false);
    }
  });

  it('puts every gathering node where it can be used: on dry ground of its place a walker reaches, or afloat off its landing', () => {
    let onFoot = 0;
    let afloat = 0;
    for (const definition of ISLANDS) {
      const landing = placeLanding(definition.id);
      const nodes = NODES_BY_ISLAND[definition.id] ?? [];
      // Whistle Rock has no node: there is nothing to gather on it.
      const far = Math.max(0, ...nodes.map((node) => Math.hypot(node.position.x - landing.shore.x, node.position.z - landing.shore.z)));
      const reached = walkable(landing.shore.x, landing.shore.z, far + 40);
      for (const node of nodes) {
        const { x, z } = node.position;
        if (node.reach === 'canoe') {
          afloat += 1;
          // Water for the deepest hull with room to turn, on the water a canoe reaches from the start, in sight of the landing.
          expect(terrainHeight(x, z), `${node.id}: depth`).toBeLessThan(-0.8);
          expect(shoreGap(x, z), `${node.id}: off the shore`).toBeLessThan(-12);
          expect(byWater(definition.id)(x, z), `${node.id}: by water from the start`).toBe(true);
          expect(Math.hypot(x - landing.approach.x, z - landing.approach.z), `${node.id}: from its landing`).toBeLessThan(100);
          continue;
        }
        onFoot += 1;
        // Rods and reeds stand on the low bank. Their dry approaches are
        // exercised separately against both the terrain and the drawn mesh.
        const lowBank = node.typeId === 'fishing_spot' || node.typeId === 'cattail_stand';
        expect(terrainHeight(x, z), `${node.id}: dry`).toBeGreaterThan(lowBank ? 0.2 : 0.3);
        expect(placeAt(x, z), `${node.id}: its place`).toBe(definition.id);
        expect(reached(x, z), `${node.id}: a walker from the landing`).toBe(true);
      }
    }
    expect(afloat).toBe(4);
    // The lore's places (`BUILD.md`, section 2): 177 on the 15, now 181 on the 20. Gull Rock gave 12 for 4, Windbound
    // Rock 8 for 7, Last Calm 6 for 4, Drying Rocks 7 for 5 and the Cairn 6 for 1; Camp Nine took 5 more (17); the five
    // new places bring 17. Lore fix 1 seated Tom's jars by section 7: 22 where 10 stood, so 193. The side lakes (wave
    // 7) bring 35: Dad's spoon at Trout Dam, and at Supper Rock 5, The Blue Burn 8, Boom Bay 6, Plane Bay 6 and
    // Leaning Pine 4, each with its jar: 228.
    expect(onFoot).toBe(228);
  });

  it('gives every place a landing a canoe can reach from the start: a berth afloat, within 12 m of dry ground', () => {
    for (const definition of ISLANDS) {
      // Stepping ashore there is landing on the place: the quests' "land" steps read the place under the feet.
      const ashore = placeLanding(definition.id).shore;
      expect(placeAt(ashore.x, ashore.z), `${definition.id}: the place at its landing's shore`).toBe(definition.id);
      const landing = placeLanding(definition.id);
      expect(shoreGap(landing.approach.x, landing.approach.z), `${definition.id} approach`).toBeLessThan(0);
      expect(Math.abs(terrainHeight(landing.shore.x, landing.shore.z)), `${definition.id} shore`).toBeLessThan(0.1);
      expect(byWater(definition.id)(landing.approach.x, landing.approach.z), `${definition.id} approach by water`).toBe(true);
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
    // Dad's Lean-To stands on the rise The Beacon had (`data/country.ts`); The Cairn is on bare rock at the water.
    const tall: [IslandId, string, number][] = [['quarry_face', 'quarry_cut', 30], ['fire_tower_ridge', 'fire_tower', 26], ['dads_lean_to', 'lean_to', 30]];
    for (const [placeId, kind, height] of tall) {
      const definition = ISLANDS_BY_ID[placeId];
      expect(SEATS[placeId].rise?.height).toBe(height);
      expect(terrainHeight(definition.center.x, definition.center.z), `${placeId} middle`).toBeGreaterThanOrEqual(height);
      const landmark = definition.landmarks.find((entry) => entry.kind === kind)!;
      const at = spotPosition(definition, landmark.spot);
      expect(groundHeight(at.x, at.z), `${placeId} ${kind}`).toBeGreaterThanOrEqual(height * 0.8);
    }
    // And no other place was lifted: a low place stands on the lake country's own ground. (Stage 3a pinned "under 4 m"
    // when every low place sat on its slot at the water. A place with room stands inland, where the country's own
    // ground is higher: 5.9 m under Cabin Roofs, 8.0 m under Orchard Hill. So the check is the true one, nothing
    // added to the lake data's ground, and no low place higher than the old valley's tallest low island, 10 m.)
    for (const definition of ISLANDS) {
      if (SEATS[definition.id].rise) continue;
      const { x, z } = definition.center;
      // A pad levels the yard of a place to the ground under its biggest landmark (`countryTerraces`), so a middle
      // that lies on a pad or its bank stands between the lake data's own ground there and its own ground under one
      // of the place's landmarks: levelled, and still nothing added (measured: Cabin Roofs 5.9 m to 7.0 m, the ground
      // under its first cabin; Orchard Hill 8.0 m to 9.5 m, the ground under its orchard). Off a pad: the old check.
      const own = landHeight(COUNTRY, x, z);
      if (onTerrace(x, z)) {
        const grounds = [own, ...definition.landmarks.map((landmark) => { const at = spotPosition(definition, landmark.spot); return landHeight(COUNTRY, at.x, at.z); })];
        expect(terrainHeight(x, z), `${definition.id}: levelled, nothing added`).toBeGreaterThan(Math.min(...grounds) - 0.5);
        expect(terrainHeight(x, z), `${definition.id}: levelled, nothing added`).toBeLessThan(Math.max(...grounds) + 0.5);
      } else expect(Math.abs(terrainHeight(x, z) - own), `${definition.id}: nothing added`).toBeLessThan(0.5);
      expect(terrainHeight(x, z), definition.id).toBeLessThan(10);
    }
  });

  it('gives every place the room it had: its old plan, cut only where its ground is an islet or a hill', () => {
    // Half sizes along and across, metres. The old valley's rows (git show 8b59613:game/src/data/world.ts) unless a reason is given.
    const plans: Record<IslandId, [number, number]> = {
      home_knoll: [58, 46], cabin_roofs: [46, 36], birch_islet: [42, 40], orchard_hill: [72, 56], the_boathouse: [52, 36],
      steeple_rock: [46, 46],
      // Islet c-i8, 0.5 ha: 62 by 36 does not fit. The lore lets this place go.
      silo_twins: [20, 22],
      // Islet c-i4, 0.44 ha: its ridge was 95 long. The lore keeps the struck rock on this islet.
      pylon_line: [32, 26],
      // The bar was 82 long: 72 is what lies dry behind c-07 before the ground climbs.
      scrapyard_bar: [72, 40],
      // The marsh was 76 by 60: island c-i1 holds a round 60.
      heron_marsh: [60, 60],
      // A bridge deck 160 long and a dam 150 long, both let go by the lore: cut to the land behind their slots.
      truss_bridge: [17, 60], dam_crest: [72, 15],
      // The three tall places stand on rises that stage 3a sized: 100 by 38, 95 by 48 and 150 by 110 in the old valley.
      // The third was The Beacon's: Dad's Lean-To has its seat and its plan.
      quarry_face: [45, 38], fire_tower_ridge: [40, 40], dads_lean_to: [55, 55],
      // The lore's new places had no island: each plan from a survey of its seat
      // (`scratch/map/lore-build/places/tools/survey.ts`). Islet c-i7 holds 20; the goal's flat shore 16 m
      // west along it; c-17 and c-18 hold more than a camp-less place needs.
      otter_rock: [20, 20], the_beacon: [16, 16], fogbound: [30, 24], wolf_sand: [36, 26],
      // Islet c-i5 is 14.5 m from its middle to the water at its narrowest: the one plan under 15.
      whistle_rock: [14, 14],
      // The side lakes' places (wave 7), each plan whole as surveyed
      // (`scratch/map/wave7/side-lakes/tools/survey.ts`). Trout Dam keeps the round 60 it had on the big island.
      supper_rock: [36, 30], blue_burn: [50, 40], boom_bay: [44, 26], plane_bay: [44, 30], leaning_pine: [34, 28],
    };
    for (const definition of ISLANDS) {
      expect([definition.radiusX, definition.radiusZ], definition.id).toEqual(plans[definition.id]);
      // Never the 8 m of an islet's slot again: a plan a camp, its nodes and its trees can share.
      expect(Math.min(definition.radiusX, definition.radiusZ), definition.id).toBeGreaterThanOrEqual(definition.id === 'whistle_rock' ? 14 : 15);
    }
  });

  it('keeps every place to its own ground: no plan runs into another, and the way up from the landing is dry', () => {
    const beaches: string[] = [];
    for (const definition of ISLANDS) {
      // Every point of the plan is this place's and no other's.
      for (let ring = 1; ring <= 10; ring += 1) {
        for (let turn = 0; turn < 48; turn += 1) {
          const angle = (turn / 48) * Math.PI * 2;
          const spot = spotPosition(definition, { along: (Math.cos(angle) * ring) / 10, across: (Math.sin(angle) * ring) / 10 });
          expect(placeAt(spot.x, spot.z), `${definition.id} at ${spot.x.toFixed(0)}, ${spot.z.toFixed(0)}`).toBe(definition.id);
        }
      }
      // And the plans stand apart by more than both their skirts, so the ground between two places is neither's by a coin toss.
      for (const other of ISLANDS) {
        if (other.id <= definition.id) continue;
        const apart = Math.hypot(other.center.x - definition.center.x, other.center.z - definition.center.z)
          - Math.max(definition.radiusX, definition.radiusZ) - Math.max(other.radiusX, other.radiusZ);
        expect(apart, `${definition.id} and ${other.id}`).toBeGreaterThan(2 * PLACE_SKIRT_METRES);
      }
      // The straight way from the landing's shore to the middle: dry at every metre, each step one a walker can take.
      const shore = placeLanding(definition.id).shore;
      const length = Math.hypot(definition.center.x - shore.x, definition.center.z - shore.z);
      // The plan reaches to within a beach of the water: nobody walks a field to get to a camp.
      // A tall place stands farther back: its hill must not move a shore (the quarry's plan begins 48 m from the water).
      const beach = length - Math.max(definition.radiusX, definition.radiusZ);
      beaches.push(`${definition.id} ${beach.toFixed(0)}`);
      expect(beach, `${definition.id}: from the shore to the plan`).toBeLessThan(SEATS[definition.id].rise ? 60 : 25);
      for (let travelled = 1; travelled <= length; travelled += 1) {
        const x = shore.x + ((definition.center.x - shore.x) * travelled) / length;
        const z = shore.z + ((definition.center.z - shore.z) * travelled) / length;
        const before = { x: shore.x + ((definition.center.x - shore.x) * (travelled - 1)) / length, z: shore.z + ((definition.center.z - shore.z) * (travelled - 1)) / length };
        expect(terrainHeight(x, z), `${definition.id}: the way up, ${travelled} m in`).toBeGreaterThan(0);
        // A tall place's straight way climbs its hill and, at the quarry, meets a cut bench 57 m in: there the walk
        // check above (a flood by the game's own step rule) is what holds that a way round exists.
        if (!SEATS[definition.id].rise) expect(canWalk(before.x, before.z, x, z), `${definition.id}: the way up, ${travelled} m in`).toBe(true);
      }
    }
    console.log(`from the landing's shore to the plan's long radius, metres (under 0: the plan reaches past the shore line's foot): ${beaches.join(', ')}`);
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
    // The last landing is Whistle Rock, where the clicks come from (wave 6, BUILD.md section 4); the cairn is the node after it.
    expect(stops.map((stop) => stop.what)).toEqual(['home_knoll', 'steeple_rock', 'fire_tower_ridge', 'whistle_rock']);
    for (let index = 1; index < stops.length; index += 1) expect(stops[index].z, `${stops[index].what} north of ${stops[index - 1].what}`).toBeLessThan(stops[index - 1].z);
    // A lake's region is never calmer than the one south of it on the chain.
    const order = REGIONS.map((region) => region.id);
    const chain = COUNTRY.mainLine.map((id) => order.indexOf(COUNTRY.waters.find((water) => water.id === id)!.regionId));
    for (let index = 1; index < chain.length; index += 1) expect(chain[index]).toBeGreaterThanOrEqual(chain[index - 1]);
  });
});

/** True on a terrace's flat or its bank: where a pad has moved the ground. */
function onTerrace(x: number, z: number): boolean {
  return countryTerraces().some((terrace) => terrace.discs.some((disc) => Math.hypot(x - disc.x, z - disc.z) < disc.radius + terrace.blend));
}

describe('the ground of the lake country', () => {
  it('agrees with the lake data within 0.5 m on 5000 seeded points', () => {
    const random = seeded(3);
    let worst = 0;
    let nearShore = 0;
    let padded = 0;
    for (let index = 0; index < 5000; index += 1) {
      const x = LAKE_BOX.westX + random() * (LAKE_BOX.eastX - LAKE_BOX.westX);
      const z = LAKE_BOX.northZ + random() * (LAKE_BOX.southZ - LAKE_BOX.northZ);
      const shore = shoreDistance(COUNTRY, x, z);
      if (Math.abs(shore) < 20) nearShore += 1;
      // A rise stands only on its own hill: the lake data knows nothing of it.
      const lifted = ISLANDS.some((definition) => SEATS[definition.id].rise
        && Math.hypot(x - definition.center.x, z - definition.center.z) < (SEATS[definition.id].rise?.radius ?? 0));
      if (lifted) continue;
      // A pad stands only under a landmark or a camp, with its bank round it (`countryTerraces`): the lake data knows
      // nothing of it either. What a pad may do to the ground has its own check, below.
      if (onTerrace(x, z)) { padded += 1; continue; }
      // Include the rock shelves and the beaver dam above the lake bed.
      const shelf = Math.max(gateSurface(x, z), fallsBed(x, z));
      const error = Math.abs(terrainHeight(x, z) - Math.max(shelf, landHeight(COUNTRY, x, z)));
      if (error > worst) worst = error;
      expect(error, `at ${x.toFixed(1)}, ${z.toFixed(1)} (shore ${shore.toFixed(1)} m)`).toBeLessThanOrEqual(0.5);
      // Water is water and land is land, but for the last metre and a half at the waterline.
      if (shore < -1.5 && shelf < -.5) expect(terrainHeight(x, z), `afloat at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(0);
      if (shore > 1.5) expect(terrainHeight(x, z), `ashore at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeGreaterThan(0);
    }
    expect(nearShore).toBeGreaterThan(200);
    // The pads are a small part of the country: 26 of the 5000 points measured (0.5 %), so the check above still
    // holds the ground to the lake data everywhere else.
    expect(padded).toBeLessThan(50);
    console.log(`terrainHeight against landHeight on 5000 points: worst ${worst.toFixed(3)} m; ${nearShore} within 20 m of a shore; ${padded} on a pad or its bank, left out`);
  });

  it('levels the ground under every landmark and every camp, and moves no waterline for it', () => {
    const terraces = countryTerraces();
    // Every landmark that is not fitted to a slope by its own drawing, and every camp, stands on a flat disc.
    let stood = 0;
    for (const definition of ISLANDS) {
      const spots = definition.landmarks
        .filter((landmark) => !PAD_NONE.includes(landmark.kind))
        .map((landmark) => ({ name: landmark.kind as string, ...spotPosition(definition, landmark.spot) }));
      if (definition.camp) spots.push({ name: 'camp', ...spotPosition(definition, definition.camp.spot) });
      for (const spot of spots) {
        const here = terrainHeight(spot.x, spot.z);
        // Level to a centimetre for 2 m all round: what a walker and a fire ring stand on.
        for (let bearing = 0; bearing < 12; bearing += 1) {
          const x = spot.x + Math.cos((bearing * Math.PI) / 6) * 2;
          const z = spot.z + Math.sin((bearing * Math.PI) / 6) * 2;
          expect(Math.abs(terrainHeight(x, z) - here), `${definition.id} ${spot.name}`).toBeLessThan(0.01);
        }
        expect(here, `${definition.id} ${spot.name} is dry`).toBeGreaterThan(1);
        stood += 1;
      }
    }
    // 29 landmarks that take a pad and the 6 camps. It was 30 and 6; the lore's places made it 23 and 6: they took two
    // cabin roofs, two silos, three pylons, the keeper's hut and the Beacon's fire, and Dad's Lean-To brought its
    // lean-to and its fire (and the camp The Beacon had). The merge seated six more that take a pad: the beaver lodge,
    // the struck pine, the blaze, the drying rack, the ranger's hut and the red canoe. The dam now shares
    // the lodge's pool. The side lakes (wave 7) brought six: Supper Rock's campfire, bedroll and camp,
    // the burn's snags, the boom logs and the bush plane (the leaning pine stands on its bank as it is, `PAD_NONE`).
    expect(stood).toBe(45); // Birch Point adds the camp, its fire and its lean-to.
    // No waterline moves: within 6 m of a shore, on either side, the ground is the lake data's own, to the lattice's
    // blend (the same 0.5 m the check above allows), on every node of every terrace's box.
    let byShore = 0;
    for (const terrace of terraces) {
      for (const disc of terrace.discs) {
        const reach = disc.radius + terrace.blend;
        for (let x = Math.ceil((disc.x - reach) / 4) * 4; x <= disc.x + reach; x += 4) {
          for (let z = Math.ceil((disc.z - reach) / 4) * 4; z <= disc.z + reach; z += 4) {
            if (Math.abs(shoreDistance(COUNTRY, x, z)) > 6) continue;
            byShore += 1;
            expect(terrainHeight(x, z), `${x}, ${z}`).toBeCloseTo(landHeight(COUNTRY, x, z), 3);
          }
        }
      }
    }
    expect(byShore).toBeGreaterThan(50);
    console.log(`pads: ${terraces.length} terraces under ${stood} landmarks and camps; ${byShore} nodes within 6 m of a shore unmoved; banks ${terraces.map((terrace) => terrace.blend.toFixed(0)).join(' ')} m`);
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

  it('floats a canoe throughout the open lakes except at the falls and beaver dam', () => {
    const grid = lakeGrid(COUNTRY);
    let checked = 0;
    const shoals: string[] = [];
    for (let index = 0; index < grid.shore.length; index += 7) {
      // Water with 12 m of room each side: where the lake tests route a canoe.
      if (grid.clearance[index] < 12) continue;
      const x = LAKE_BOX.westX + ((index % grid.columns) + 0.5) * grid.cell;
      const z = LAKE_BOX.northZ + (Math.floor(index / grid.columns) + 0.5) * grid.cell;
      checked += 1;
      const shelf = Math.max(gateSurface(x, z), fallsBed(x, z));
      if (shelf >= -(DEEPEST_DRAFT + 0.1)) {
        expect(terrainHeight(x, z)).toBeCloseTo(shelf, 0);
      } else if (terrainHeight(x, z) >= -(DEEPEST_DRAFT + 0.1)) shoals.push(`${x}, ${z}: ${terrainHeight(x, z).toFixed(2)}`);
    }
    console.log(`${checked} cells of open water checked, ${shoals.length} too shallow for the deepest hull`);
    expect(shoals).toEqual([]);
    expect(checked).toBeGreaterThan(5000);
    expect(paddled(COUNTRY.goal.landing.x, COUNTRY.goal.landing.z), 'the goal via both main carries').toBe(true);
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

  // It was "within 15 m of the lake data's launch" (`COUNTRY.spawn`). The launch is 226 m from Home Knoll's landing
  // with the bow on a bare shore: a new player who paddled straight in without bailing beached after 94 s with 83.6%
  // water aboard (the bot's builder, 3c: `tests/balance.test.ts` allows 75, the canoe goes under at 100). The start is
  // 100 m off the first camp's beach now, bow to it, as on the islands: still the bottom lake (the launch's own water,
  // 264 m from it), with room to turn.
  it('starts a new game afloat in the bottom lake, 100 m off the first camp\'s beach with the bow to it, in the leaky canoe, in calm water', () => {
    const state = createGame(1);
    expect(state.worldId).toBe(WORLD_ID);
    const { x, z } = state.canoe.position;
    const beach = placeLanding('home_knoll').shore;
    const off = Math.hypot(beach.x - x, beach.z - z);
    expect(off).toBeGreaterThan(95);
    expect(off).toBeLessThan(105);
    // Bow to the beach, within 3 degrees.
    const bearing = Math.atan2(beach.x - x, -(beach.z - z));
    expect(Math.abs(Math.atan2(Math.sin(bearing - state.canoe.heading), Math.cos(bearing - state.canoe.heading)))).toBeLessThan(0.05);
    // Room to turn: 20 m of water every way (measured 47 m to the nearest shore).
    expect(-shoreGap(x, z)).toBeGreaterThan(40);
    for (let step = 0; step < 36; step += 1) {
      const angle = (step / 36) * Math.PI * 2;
      expect(hullGrounding(x + Math.cos(angle) * 20, z + Math.sin(angle) * 20, angle, 0), `afloat 20 m off at ${step * 10} degrees`).toBeLessThan(-0.5);
    }
    // The bottom lake: the water the lake data launches on, the first of the main line.
    expect(seatSlot('home_knoll').waterId).toBe(COUNTRY.spawn.waterId);
    expect(COUNTRY.spawn.waterId).toBe(COUNTRY.mainLine[0]);
    expect(Math.hypot(x - COUNTRY.spawn.landing.x, z - COUNTRY.spawn.landing.z)).toBeLessThan(300);
    expect(state.canoe.hullTier).toBe(0);
    expect(state.canoe.beached).toBe(false);
    expect(hullGrounding(x, z, state.canoe.heading, 0)).toBeLessThan(-0.5);
    expect(regionAt(x, z).id).toBe('shallows');
    expect(baseRoughnessAt(x, z)).toBe(1);
    expect(paddled(x, z)).toBe(true);
  });
});
