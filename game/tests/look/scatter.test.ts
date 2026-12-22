/**
 * Scatter and presets: seeded, chosen by data, on the rules engine's ground,
 * and clear of everything the game needs.
 */
import { describe, expect, it } from 'vitest';
import { CAMP_LAYOUTS, ISLANDS, ISLANDS_BY_ID } from '../../src/data/index.ts';
import { placeLanding, shoreGap } from '../../src/sim/country.ts';
import { CAMP_CLEARING, CAMP_FURNITURE_CLEARING, LANE_HALF_WIDTH } from '../../src/sim/scatter.ts';
import { FIRST_LEAN_TO, PUT_IN, terrainHeight } from '../../src/sim/index.ts';
import { PRESETS, floraFor, presetIdFor } from '../../src/look/presets.ts';
import { VARIANTS, keepOutCircles, scatterIsland } from '../../src/look/scatter.ts';

const TREES = ['spruce', 'pine', 'birch'];

describe('region presets', () => {
  it('picks a preset for every island from its data', () => {
    const chosen = Object.fromEntries(ISLANDS.map((island) => [island.id, presetIdFor(island)]));
    expect(chosen).toMatchObject({
      home_knoll: 'knoll', heron_marsh: 'marsh', scrapyard_bar: 'gravel', quarry_face: 'granite',
      // The lore's places: Dad's Lean-To has The Beacon's ridge; The Cairn is low rock; the dam and the bridge, the
      // two works, are Drying Rocks and Last Calm; Whistle Rock's peak is under 2.6 m (the fewest trees).
      dads_lean_to: 'ridge', the_beacon: 'knoll', dam_crest: 'knoll', truss_bridge: 'gravel', whistle_rock: 'marsh',
    });
    for (const island of ISLANDS) expect(PRESETS[chosen[island.id]]).toBeDefined();
  });

  it('bends the flora by what stands on the island', () => {
    expect(floraFor(ISLANDS_BY_ID.birch_islet).birch).toBeGreaterThan(floraFor(ISLANDS_BY_ID.home_knoll).birch);
  });
});

describe('scatter', () => {
  it('frames the lean-to from the first island without a trunk across its entrance', () => {
    const island = ISLANDS_BY_ID.home_knoll;
    const camp = scatterIsland(island, floraFor(island));
    const dx = PUT_IN.knee.x - FIRST_LEAN_TO.x, dz = PUT_IN.knee.z - FIRST_LEAN_TO.z;
    const span = Math.hypot(dx, dz);
    for (const tree of camp.filter((item) => TREES.includes(item.kind))) {
      const x = tree.x - FIRST_LEAN_TO.x, z = tree.z - FIRST_LEAN_TO.z;
      const depth = (x * dx + z * dz) / span;
      if (depth > 0 && depth < span) expect(Math.abs(x * dz - z * dx) / span).toBeGreaterThan(2.4);
    }
    // A save records the gathered pine by this index.
    expect(camp[52].kind).toBe('pine');
  });

  it('gives the same placements every time', () => {
    for (const island of ISLANDS.slice(0, 4)) expect(scatterIsland(island, floraFor(island))).toEqual(scatterIsland(island, floraFor(island)));
  });

  it('stands every tree on dry ground, at the rules engine\'s height, clear of what the game needs', () => {
    let trees = 0;
    for (const island of ISLANDS) {
      const circles = keepOutCircles(island);
      for (const placement of scatterIsland(island, floraFor(island))) {
        expect(placement.y).toBe(terrainHeight(placement.x, placement.z));
        expect(placement.variant).toBeLessThan(VARIANTS[placement.kind]);
        if (!TREES.includes(placement.kind)) continue;
        trees += 1;
        expect(placement.y).toBeGreaterThan(0.5);
        for (const circle of circles) expect(Math.hypot(circle.x - placement.x, circle.z - placement.z)).toBeGreaterThanOrEqual(circle.radius);
      }
    }
    // Enough to read as boreal country, few enough to hold the frame rate. Re-pinned 2026-11-15 from "over 400": the
    // 15 islands held 17.7 ha, and the 15 plans on the mainland hold 9.5 ha (the Beacon's island alone was 5.2 ha and
    // its plan is 0.95), so the same scatter stands 360 trees. What the old number held is thickness, and that is
    // held by the hectare now: over 400 on 17.7 ha was 22.6 a hectare, and a plan carries over 30 (37.9 measured).
    // The woods between the places are stage 4's, and are not counted here.
    const hectares = ISLANDS.reduce((sum, island) => sum + (Math.PI * island.radiusX * island.radiusZ) / 10000, 0);
    expect(hectares).toBeGreaterThan(9);
    expect(trees / hectares).toBeGreaterThan(30);
    expect(trees).toBeGreaterThan(340);
    expect(trees).toBeLessThan(1600);
  });

  it('makes every camp a clearing with the way up from the landing open, and trees standing round it', () => {
    const lines: string[] = [];
    const rounds: [string, number][] = [];
    for (const island of ISLANDS) {
      const grown = scatterIsland(island, floraFor(island)).filter((placement) => TREES.includes(placement.kind) || placement.kind === 'boulder' || placement.kind === 'scrub');
      const trees = grown.filter((placement) => TREES.includes(placement.kind));
      const shore = placeLanding(island.id).shore;
      const layout = CAMP_LAYOUTS[island.id];
      // The way up: from the shore to the fire, or to the middle of a place with no camp.
      const end = layout ? layout.fire : island.center;
      const length = Math.hypot(end.x - shore.x, end.z - shore.z);
      let nearestToWay = Infinity;
      for (const placement of grown) {
        const along = Math.max(0, Math.min(1, ((placement.x - shore.x) * (end.x - shore.x) + (placement.z - shore.z) * (end.z - shore.z)) / (length * length)));
        nearestToWay = Math.min(nearestToWay, Math.hypot(placement.x - (shore.x + (end.x - shore.x) * along), placement.z - (shore.z + (end.z - shore.z) * along)));
      }
      // The lane is a row of circles: between two of them it is a hair narrower than at one.
      expect(nearestToWay, `${island.id}: the nearest thing to the way up`).toBeGreaterThanOrEqual(LANE_HALF_WIDTH * 0.9);
      if (!layout) { lines.push(`${island.id} way ${length.toFixed(0)} m, nearest ${nearestToWay.toFixed(1)}`); continue; }
      for (const placement of grown) {
        expect(Math.hypot(placement.x - layout.fire.x, placement.z - layout.fire.z), `${island.id}: from the fire`).toBeGreaterThanOrEqual(CAMP_CLEARING);
        for (const thing of layout.landmarks) expect(Math.hypot(placement.x - thing.x, placement.z - thing.z), `${island.id}: from its ${thing.kind}`).toBeGreaterThanOrEqual(CAMP_FURNITURE_CLEARING);
      }
      // And it is a clearing in a wood, not a field: trees stand within 20 m past the clearing's edge.
      const round = trees.filter((placement) => Math.hypot(placement.x - layout.fire.x, placement.z - layout.fire.z) < CAMP_CLEARING + 20).length;
      lines.push(`${island.id} way ${length.toFixed(0)} m, nearest ${nearestToWay.toFixed(1)}, ${round} trees round the camp`);
      // A bare place is bare by its preset (Scrapyard Bar is a gravel bar, 14 trees a hectare: 3 stand round its forge).
      if (floraFor(island).treesPerHectare >= 30) rounds.push([island.id, round]);
    }
    console.log(lines.join('\n'));
    for (const [placeId, round] of rounds) expect(round, `${placeId}: trees round the camp`).toBeGreaterThanOrEqual(6);
  });

  it('keeps reeds in the shallows and boulders at the waterline', () => {
    const island = ISLANDS_BY_ID.heron_marsh;
    const placements = scatterIsland(island, floraFor(island));
    const reeds = placements.filter((placement) => placement.kind === 'reed');
    expect(reeds.length).toBeGreaterThan(10);
    for (const reed of reeds) expect(reed.y).toBeGreaterThanOrEqual(-0.9), expect(reed.y).toBeLessThanOrEqual(0.2);
    // Two kinds of boulder (`sim/scatter.ts`): the shore ring's, astride the waterline, and the stones that bring a
    // place back to its island's count, up the beach or on its dry ground. Trout Dam's three were all under a metre
    // until the lore's landmarks were seated in the merge; measured since: two astride the water (0.0 m from the shore,
    // -0.11 and -0.06 m) and one 23 m inland at 1.38 m. None stands in the water past astride it. On Hourglass Pond (the
    // side lakes, wave 7), measured: one astride (1.0 m up the shore at 0.10 m), one 12.9 m up the beach at 1.22 m and
    // one on the plan's high ground, 84 m in at 6.85 m.
    const boulders = placements.filter((placement) => placement.kind === 'boulder');
    const astride = boulders.filter((boulder) => Math.abs(boulder.y) < 1 && Math.abs(shoreGap(boulder.x, boulder.z)) < 3);
    expect(astride.length).toBeGreaterThanOrEqual(1);
    for (const boulder of boulders) {
      if (astride.includes(boulder)) continue;
      expect(shoreGap(boulder.x, boulder.z), 'up the beach or inland').toBeGreaterThan(0);
      expect(boulder.y, 'on dry ground').toBeGreaterThan(0);
    }
  });
});
