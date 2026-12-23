import { describe, expect, it } from 'vitest';
import { ISLANDS, ITEM_IDS, MAIN_QUESTS, NODE_IDS, RECIPE_IDS } from '../src/data/index.ts';
import type { IslandId } from '../src/data/index.ts';
import { regionAt } from '../src/sim/index.ts';
import { placeLanding } from '../src/sim/country.ts';
import { CARRIES, findWaterPath, routeLength, canCarryTo, carryBetween, getCarryAccess, getIslandAccess, waterPartAt } from '../src/bot/navigation.ts';
import { GATE_CARRY } from '../src/data/gate.ts';
import { DADS_SPOT_QUESTS } from '../src/data/quests.ts';
import { ISLANDS_BY_ID, START } from '../src/data/world.ts';
import { analyseReach, findSolvabilityProblems, loadGameData } from '../src/analysis/solvability.ts';

describe('the valley, from its real geometry', () => {
  it('lets the crew repair and sleep at Birch Point, then paddle north through Chopping Block to the depot', () => {
    expect(ISLANDS_BY_ID.birch_islet.camp).toMatchObject({ stations: ['fire'], sleep: true });
    const stops = ['birch_islet', 'cabin_roofs', 'the_boathouse'] as const;
    const canoe = { stability: 1, fogGear: false };
    for (const [index, id] of stops.slice(1).entries()) {
      const from = placeLanding(stops[index]).approach;
      const to = placeLanding(id).approach;
      expect(to.z).toBeLessThan(from.z);
      const path = findWaterPath(from, to, canoe);
      if (!path) throw new Error('No crossing to ' + id);
      // Neither leg should require going around a peninsula or retracing the narrows.
      expect(routeLength(from, path)).toBeLessThan(1.25 * Math.hypot(to.x - from.x, to.z - from.z));
    }
  });

  it('needs stability 1 in the Shallows, 2 in the Reach, 3 in the Narrows, and fog gear for the Beacon', () => {
    const access = getIslandAccess();
    const need = (islandId: keyof typeof access) => [access[islandId].stability, access[islandId].fogGear];
    for (const islandId of ['home_knoll', 'cabin_roofs', 'birch_islet', 'orchard_hill', 'the_boathouse'] as const) expect(need(islandId), islandId).toEqual([1, false]);
    // Silo Twins and Heron Marsh were Reach islands (stability 2). On the lake country the Reach's lake (the waist) has
    // three slots and all three are taken, so Gull Rock sits in the calm south braid, region shallows: stability 1.
    // Supper Rock took Heron Marsh's seat there (the side lakes, wave 7).
    for (const islandId of ['silo_twins', 'supper_rock'] as const) expect(need(islandId), islandId).toEqual([1, false]);
    // The side lakes' places are reached over a carry, never by water from the start: the bot's flood (it does not
    // portage yet, wave 8) finds none of them. The analysis adds them over their carries (`analysis/carries.ts`).
    for (const islandId of ['heron_marsh', 'blue_burn', 'boom_bay', 'plane_bay', 'leaning_pine'] as const) expect(access[islandId], islandId).toBeUndefined();
    const carried = loadGameData().islandAccess;
    const over = (islandId: keyof typeof carried) => [carried[islandId].stability, carried[islandId].fogGear];
    // Hourglass Pond and Button Lake are calm, off the calm south braid; Sliver Lake is chop off the Reach; Fishhook
    // is fast water off the north braid; Rabbit Ears is fog off the top lake.
    expect(['heron_marsh', 'blue_burn', 'boom_bay', 'plane_bay', 'leaning_pine'].map((islandId) => over(islandId as IslandId)))
      .toEqual([[1, false], [1, false], [2, false], [3, false], [3, true]]);
    for (const islandId of ['steeple_rock', 'pylon_line', 'scrapyard_bar'] as const) expect(need(islandId), islandId).toEqual([2, false]);
    for (const islandId of ['quarry_face', 'fire_tower_ridge', 'dam_crest'] as const) expect(need(islandId), islandId).toEqual([3, false]);
    // The Beacon's lake is past a narrows 47 m wide at its thinnest: a chart cut too coarse to pass it said no hull
    // reached the Beacon at all.
    expect(need('the_beacon')).toEqual([3, true]);
    // The bridge was a Narrows island landed on from the Reach. It has a seat of its own on the Reach's side of that
    // narrows now, and is a Reach place in the data too: the quest asks for its crystal before any hull takes the Narrows.
    expect(need('truss_bridge')).toEqual([2, false]);
    // A place's region in the data is the region of the water at its landing: the gates below go by the first, a canoe by the second.
    for (const island of ISLANDS) expect(regionAt(placeLanding(island.id).approach.x, placeLanding(island.id).approach.z).id, island.id).toBe(island.regionId);
  });
});

describe('solvability', () => {
  const data = loadGameData();

  it('finds no problem in the shipped tables', () => {
    expect(findSolvabilityProblems(data)).toEqual([]);
  });

  it('can obtain every item, craft every recipe, build every attachment and hull, reach every island', () => {
    const reach = analyseReach(data);
    expect([...reach.items].sort()).toEqual([...ITEM_IDS].sort());
    expect([...reach.recipes].sort()).toEqual([...RECIPE_IDS].sort());
    expect(reach.attachments.size).toBe(19);
    expect(reach.hullTier).toBe(3);
    // 25 since the side lakes (wave 7): their five places over the carries.
    expect(reach.islands.size).toBe(25);
    expect(reach.stations).toEqual(new Set(['hands', 'fire', 'bench', 'forge', 'smoker']));
    expect(reach.completedQuests.size).toBe(data.quests.length);
    expect(reach.stability).toBe(3);
    expect(reach.fogGear).toBe(true);
  });

  it('completes the main line in order with only what is reachable by then', () => {
    for (const quest of MAIN_QUESTS) {
      const byThen = analyseReach(data, { lastMainQuest: quest.order - 1 });
      // Nothing after this quest has completed yet...
      expect(MAIN_QUESTS.filter((later) => later.order >= quest.order && byThen.completedQuests.has(later.id))).toEqual([]);
      // ...and one more step of the line completes exactly this quest.
      const after = analyseReach(data, { lastMainQuest: quest.order });
      expect(after.completedQuests.has(quest.id), quest.id).toBe(true);
    }
  });

  it('gates each region with gear found before it', () => {
    const shallowsOnly = analyseReach(data, { allowedRegions: ['shallows'] });
    expect(shallowsOnly.stability).toBeGreaterThanOrEqual(2);
    expect(shallowsOnly.attachments.has('outrigger_port')).toBe(true);
    expect(shallowsOnly.fogGear).toBe(false);
    expect(shallowsOnly.items.has('wrench')).toBe(false); // Tink is in the Reach
    expect(shallowsOnly.attachments.has('radio')).toBe(false); // the crystal is on the bridge, and the bridge is in the Reach
    const beforeNarrows = analyseReach(data, { allowedRegions: ['shallows', 'reach'] });
    expect(beforeNarrows.stability).toBe(3);
    // Was false: the bridge counted as a Narrows island, though a Reach hull always landed on it. It is a Reach place
    // now by its seat and its region, so the radio is had before the Narrows, as the main line always asked
    // (quest 10 builds it, quest 11 takes the Narrows). What the Reach alone must not give is the Beacon.
    expect(beforeNarrows.attachments.has('radio')).toBe(true);
    expect(beforeNarrows.islands.has('the_beacon')).toBe(false);
    const beforeFog = analyseReach(data, { allowedRegions: ['shallows', 'reach', 'narrows'] });
    expect(beforeFog.fogGear).toBe(true);
    expect(beforeFog.islands.has('the_beacon')).toBe(false);
  });

  it('cannot reach the Reach on a bare canoe', () => {
    const noOutriggers = loadGameData();
    noOutriggers.attachments = noOutriggers.attachments.filter((attachment) => !attachment.id.startsWith('outrigger'));
    const reach = analyseReach(noOutriggers);
    expect(reach.stability).toBe(1);
    expect(reach.islands.has('steeple_rock')).toBe(false);
    expect(reach.completedQuests.has('steady_now')).toBe(false);
  });
});

describe('the analysis has teeth: broken tables are caught', () => {
  it('catches a recipe the main line needs going missing', () => {
    const broken = loadGameData();
    broken.recipes = broken.recipes.filter((recipe) => recipe.id !== 'plank');
    const problems = findSolvabilityProblems(broken);
    expect(problems).toContain('item plank cannot be obtained');
    expect(problems).toContain('hull tier 2 cannot be built');
    expect(problems).toContain('main quest 6 (ribs_and_rails): "Rib the hull" cannot be done when the quest starts');
    expect(problems).toContain('quest the_beacon cannot be completed');
  });

  it('catches outriggers that add no stability', () => {
    const broken = loadGameData();
    for (const attachment of broken.attachments) attachment.stabilityBonus = 0;
    const problems = findSolvabilityProblems(broken);
    expect(problems).toContain('main quest 7 (steady_now): "Cross into Whitecap Lake" cannot be done when the quest starts');
    expect(problems).toContain('region reach needs stability 2, but only stability 1 without fog gear can be had before it');
    expect(problems).toContain('island steeple_rock cannot be reached');
  });

  it('catches a region that needs something found only beyond it', () => {
    const broken = loadGameData();
    // Move the radio crystal to The Cairn: the fog would need a radio built from a part inside the fog.
    const hut = broken.nodes.find((node) => node.id === NODE_IDS.signalHut)!;
    hut.islandId = 'the_beacon';
    const problems = findSolvabilityProblems(broken);
    expect(problems).toContain('item radio_crystal cannot be obtained');
    expect(problems).toContain('region fog needs stability 3 and fog gear, but only stability 3 without fog gear can be had before it');
    expect(problems).toContain('island the_beacon cannot be reached');
  });

  it('catches a tool gate with no tool, a station with no home, and a unique find in short supply', () => {
    const noKnife = loadGameData();
    noKnife.recipes = noKnife.recipes.filter((recipe) => recipe.id !== 'stone_knife');
    expect(findSolvabilityProblems(noKnife)).toContain('item birch_bark cannot be obtained');

    const noForge = loadGameData();
    delete noForge.campCosts.forge;
    for (const island of noForge.islands) if (island.camp) island.camp.stations = island.camp.stations.filter((station) => station !== 'forge');
    const forgeProblems = findSolvabilityProblems(noForge);
    expect(forgeProblems).toContain('recipe hardware cannot be crafted');
    expect(forgeProblems).toContain('hull tier 3 cannot be built');

    const greedy = loadGameData();
    greedy.attachments.find((attachment) => attachment.id === 'map_table')!.cost.push({ itemId: 'lens', count: 1 });
    expect(findSolvabilityProblems(greedy)).toContain('only 1 lens exist in the valley but 2 are needed');

    const taught = loadGameData();
    for (const npc of taught.npcs) {
      for (const node of Object.values(npc.nodes)) {
        for (const option of node.options) option.effects = option.effects?.filter((effect) => effect.type !== 'set_flag');
      }
    }
    expect(findSolvabilityProblems(taught)).toContain('recipe sailcloth cannot be crafted');
  });
});

describe('the side lakes, over their carries (wave 8: the bot and the solver read one table)', () => {
  const SIDE_PLACES = ['heron_marsh', 'blue_burn', 'boom_bay', 'plane_bay', 'leaning_pine'] as const;

  it('finds the five side places from the real geometry: the chain\'s water up to a carry, the side lake past it', () => {
    const carried = getCarryAccess();
    expect(Object.keys(carried).sort()).toEqual([...SIDE_PLACES].sort());
    // Hourglass and Button are calm, Sliver is chop, Fishhook fast water, Rabbit Ears fog.
    expect(SIDE_PLACES.map((placeId) => [carried[placeId]!.stability, carried[placeId]!.fogGear]))
      .toEqual([[1, false], [1, false], [2, false], [3, false], [3, true]]);
    expect(canCarryTo('leaning_pine', { stability: 3, fogGear: false })).toBe(false);
    expect(canCarryTo('leaning_pine', { stability: 3, fogGear: true })).toBe(true);
    expect(canCarryTo('boom_bay', { stability: 1, fogGear: false })).toBe(false);
    // Each carry joins the chain's water to one side lake, and the way between two side lakes goes back over the first.
    const landing = (placeId: IslandId) => placeLanding(placeId).approach;
    expect(carryBetween(START.canoe, landing('heron_marsh'))).toMatchObject({ link: GATE_CARRY, forward: true });
    expect(carryBetween(landing('birch_islet'), landing('heron_marsh'))).toMatchObject({ link: { id: 'c-p1' }, forward: true });
    expect(carryBetween(landing('heron_marsh'), landing('home_knoll'))).toMatchObject({ link: { id: 'c-p1' }, forward: false });
    expect(carryBetween(landing('heron_marsh'), landing('blue_burn'))).toMatchObject({ link: { id: 'c-p1' }, forward: false });
    expect(carryBetween(landing('home_knoll'), landing('the_beacon'))).toMatchObject({ link: GATE_CARRY, forward: true });
    expect(carryBetween(landing('birch_islet'), landing('home_knoll'))).toMatchObject({ link: GATE_CARRY, forward: false });
    const parts = new Set(CARRIES.map((link) => waterPartAt(link.path[link.path.length - 1]!)));
    expect(parts.size).toBe(5);
    expect(parts.has(waterPartAt(START.canoe))).toBe(false);
  });

  it('finishes every side quest over the carries, and the whole main line without the optional carries', () => {
    const sideIds = DADS_SPOT_QUESTS.map((quest) => quest.id);
    const carried = analyseReach(loadGameData());
    for (const questId of sideIds) expect(carried.completedQuests.has(questId), questId).toBe(true);
    const skipped = loadGameData({ carries: false });
    for (const placeId of SIDE_PLACES) expect(skipped.islandAccess[placeId], placeId).toBeUndefined();
    const without = analyseReach(skipped);
    for (const quest of MAIN_QUESTS) expect(without.completedQuests.has(quest.id), quest.id).toBe(true);
    for (const questId of sideIds) expect(without.completedQuests.has(questId), questId).toBe(false);
    // Without the side carries the solver says so, quest by quest: Dad's spots and his envelope, and nothing of the main line.
    const problems = findSolvabilityProblems(skipped);
    for (const questId of sideIds) expect(problems, questId).toContain(`quest ${questId} cannot be completed`);
    expect(problems.filter((problem) => problem.startsWith('main quest'))).toEqual([]);
  });
});
