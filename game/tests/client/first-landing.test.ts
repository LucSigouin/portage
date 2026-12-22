import { describe, expect, it } from 'vitest';
import { HULL_TIERS, RECIPES } from '../../src/data/index.ts';
import { CAMP_NAMES, CAMP_PACK_RANGE, CAMP_STATIONS } from '../../src/data/camp.ts';
import type { IslandId } from '../../src/data/index.ts';
import { approachingDepot, benchHint, benchStep } from '../../src/client/camp-guide.ts';
import type { FrameInfo } from '../../src/client/contracts.ts';
import { buildHudModel, buildNotebookPanel } from '../../src/client/viewmodels/index.ts';
import { boatOpensOn } from '../../src/client/viewmodels/stations.ts';
import { CampSites, campSites } from '../../src/look/camp-sites.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { CAMP_COSTS, FIXED_STEP, NEUTRAL_INPUT, dispatch, landingBerth, selectCamp, step } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import { give, newGame, teleportToNode } from '../support.ts';

describe('the first strokes from an afloat start', () => {
  it('hands the controls to the paddle on the very frame the gauge reads ten', () => {
    const state = newGame(3);
    const settings = createDefaultSettings();
    const keys = settings.controls.keyBindings;
    keys.bail = ['KeyJ'];
    keys.paddle = ['KeyI'];
    const hud = () => buildHudModel(state, settings, 0);
    expect(hud()).toMatchObject({ hint: 'Hold J to bail.', water: { value: 30 } });
    while (state.canoe.waterLevel > 10 && state.tick < 600) {
      const before = hud();
      expect(before.water.value).toBeGreaterThan(10);
      expect(before.hint).toBe('Hold J to bail.');
      step(state, { ...NEUTRAL_INPUT, bail: true }, FIXED_STEP);
    }
    expect(state.tick * FIXED_STEP).toBeCloseTo(7.28, 2);
    expect(hud()).toMatchObject({ water: { value: 10 }, hint: 'Release J, then hold I to paddle.' });
    expect(state.quests.bail_out.progress).toEqual([1, 0]);
    step(state, NEUTRAL_INPUT, FIXED_STEP);
    expect(hud().hint).toBe('Hold I to paddle.');
    while (!state.canoe.beached && state.tick < 3600) step(state, { ...NEUTRAL_INPUT, paddle: 1 }, FIXED_STEP);
    expect(state.canoe.beached).toBe(true);
    expect(state.canoe.lastBeached?.islandId).toBe('home_knoll');
    expect(state.canoe.waterLevel).toBeCloseTo(18, 0);
    expect(state.quests.bail_out.progress).toEqual([1, 0]);
  });

  it('keeps credit if a leak raises the water again before the next quest poll', () => {
    // Start a fraction above the threshold. One tick brings the level
    // just under, the next tick puts it back over if the player releases.
    const state = newGame();
    state.canoe.waterLevel = 10.044;
    step(state, { ...NEUTRAL_INPUT, bail: true }, FIXED_STEP);
    expect(state.tick % 10).toBe(1);
    expect(state.canoe.waterLevel).toBeLessThan(10);
    step(state, NEUTRAL_INPUT, FIXED_STEP);
    expect(state.canoe.waterLevel).toBeGreaterThan(10);
    expect(state.quests.bail_out.progress).toEqual([1, 0]);
  });
});

const frame: FrameInfo = { frameSeconds: 0, elapsedSeconds: 0, simulatedSeconds: 0, paused: false, panelOpen: false, trackedQuestTarget: null };
const settings = createDefaultSettings(), keys = settings.controls.keyBindings;
const hint = (s: GameState) => benchHint(s, s.players[0], keys);
const nextCampStep = (s: GameState) => benchStep(s, s.players[0]);
const sites = (s: GameState) => campSites(s, s.players[0], frame);

function moor(s: GameState, id: IslandId) {
  const { x, z, heading } = landingBerth(id, s.canoe.hullTier);
  s.canoe.position = { x, y: 0, z };
  s.players[0].position = { x, y: 0, z };
  s.players[0].heading = s.canoe.heading = heading;
}
function land(s: GameState, id: IslandId) {
  moor(s, id);
  expect(dispatch(s, { type: 'disembark' }).ok).toBe(true);
  expect(s.players[0].islandId).toBe(id);
}
function patched() {
  const s = newGame(3);
  s.canoe.hullTier = 1;
  give(s, 'stone_knife');
  for (const id of ['bail_out','first_haul','stop_the_leak','something_to_eat'] as const) s.quests[id].status = 'completed';
  return s;
}
function afterSleep() {
  const s = patched();
  land(s, 'home_knoll');
  s.quests.a_proper_edge.status = 'active';
  return s;
}
function depotApproach() {
  const s = patched();
  give(s, 'hatchet');
  s.quests.a_proper_edge.status = 'completed';
  s.quests.ribs_and_rails.status = 'active';
  moor(s, 'the_boathouse');
  return s;
}

describe('First Fire', () => {
  it('does not ask for a second camp on arrival, and keeps the knife with Tom’s note without taking a pin', () => {
    const s = newGame();
    land(s, 'home_knoll');
    s.quests.bail_out.status = 'completed';
    s.quests.first_haul.status = 'active';
    expect(nextCampStep(s)).toBeNull();
    for (const recipeId of ['rope','pitch','charcoal'] as const) dispatch(s, { type: 'pin_recipe', recipeId, pinned: true });
    teleportToNode(s, 'home_knoll.bottle');
    const hud = buildHudModel(s, settings, 0);
    expect(hud.prompt?.text).toBe('Read Tom’s note');
    expect(hud.hint).toBeNull();
    expect(hud.pins).toHaveLength(3);
    expect(dispatch(s, { type: 'scavenge' }).ok).toBe(true);
    expect(s.bottlesFound).toContain('bottle_01');
    const custom = createDefaultSettings().controls.keyBindings;
    custom.craft = ['KeyV'];
    for (const card of [true,false]) {
      const model = buildNotebookPanel(s, { card, page: 'bottle_01' }, custom);
      expect(model.page.recipe).toMatchObject({ item: 'stone_knife', name: RECIPES.stone_knife.name, craftKey: 'V', inputs: RECIPES.stone_knife.inputs });
    }
    expect(buildNotebookPanel(s, { page: 'trip_plan', card: false }, keys).page.recipe).toBeUndefined();
    expect(buildHudModel(s, settings, 0).pins.map((p) => p.key)).toEqual(hud.pins.map((p) => p.key));
  });

  it('offers a bench after sleep, then packs only within reach, leaving Chopping Block to the hatchet', () => {
    const s = afterSleep(), player = s.players[0];
    expect(nextCampStep(s)).toBe('offer');
    expect(hint(s)).toContain('3 driftwood and 2 cattail fiber');
    expect(boatOpensOn(s)).toBe('camp');
    for (const item of CAMP_COSTS.bench) give(s, item.itemId, item.count, 'cargo');
    expect(dispatch(s, { type: 'build_camp', station: 'bench' }).ok).toBe(true);
    expect(nextCampStep(s)).toBe('pack');
    const home = { ...player.position };
    player.position.x = s.camp[0].position!.x + CAMP_PACK_RANGE + .1;
    expect(nextCampStep(s)).toBeNull();
    player.position = home;
    expect(dispatch(s, { type: 'pack_camp' }).ok).toBe(true);
    expect(nextCampStep(s)).toBeNull();
    expect(dispatch(s, { type: 'board' }).ok).toBe(true);
    expect(buildHudModel(s, settings, 0).canoeLines.map((line) => line.text)).toContain('Workbench');
    land(s, 'cabin_roofs');
    expect(nextCampStep(s)).toBeNull();
    expect(sites(s)).toEqual([]);
    expect(buildHudModel(s, settings, 0).hint ?? '').not.toMatch(/unpack/i);
  });
});

describe('Pointer Landing', () => {
  it('guides a local build through the blade, tools, missing planks and fitting the ribs, then stops', () => {
    const s = depotApproach(), player = s.players[0];
    expect(approachingDepot(s, player)).toBe(true);
    expect(sites(s)).toHaveLength(1);
    land(s, 'the_boathouse');
    expect(nextCampStep(s)).toBe('build');
    expect(hint(s)).toContain('Gather');
    for (const item of CAMP_COSTS.bench) give(s, item.itemId, item.count, 'cargo');
    expect(hint(s)).toContain('enough');
    expect(boatOpensOn(s)).toBe('camp');
    const [site] = sites(s);
    expect(dispatch(s, { type: 'build_camp', station: 'bench' }).ok).toBe(true);
    expect(s.camp[0].position).toEqual(site);
    expect(sites(s)).toEqual([]);
    expect(hint(s)).toContain('shed wall');
    give(s,'pry_bar');
    expect(hint(s)).toContain('tool chest');
    give(s,'saw_blade');
    expect(hint(s)).toContain('make the saw');
    give(s,'saw');
    expect(hint(s)).toContain('make the hammer');
    give(s,'hammer');
    give(s,'plank',3,'cargo');
    expect(hint(s)).toContain('5 more planks');
    give(s,'plank',5,'cargo');
    expect(nextCampStep(s)).toBe('finish');
    for (const item of HULL_TIERS[2].cost) if (item.itemId !== 'plank') give(s, item.itemId, item.count, 'cargo');
    expect(nextCampStep(s)).toBe('fit');
    expect(boatOpensOn(s)).toBe('builder');
    expect(dispatch(s, { type: 'upgrade_hull' }).ok).toBe(true);
    expect(nextCampStep(s)).toBeNull();
    expect(hint(s)).toBeNull();
  });

  it('previews all five stations, renders their real positions on the ground and unpacks them there', () => {
    const s = depotApproach(), player = s.players[0];
    s.camp = CAMP_STATIONS.map((station) => ({ station, owner: 0, islandId: null, position: null, heading: 0 }));
    const names = buildHudModel(s,settings,0).canoeLines.map((line) => line.text).join(' ');
    for (const station of CAMP_STATIONS) expect(names).toContain(CAMP_NAMES[station]);
    const landing = { ...frame, offerUnpack: true };
    const marks = new CampSites();
    marks.sync(s, player, frame);
    expect(sites(s)).toHaveLength(CAMP_STATIONS.length);
    expect(marks.marker).toEqual(sites(s)[0]);
    land(s, 'the_boathouse');
    expect(nextCampStep(s)).toBe('unpack');
    const plan = selectCamp(s);
    const quiet = { ...settings, gameplay: { ...settings.gameplay, hints: false } };
    expect(buildHudModel(s, quiet, 0).hint).toBeNull();
    expect(campSites(s, player, { ...landing, hints: false })).toEqual([]);
    expect(campSites(s, player, { ...landing, panelOpen: true })).toEqual([]);
    expect(campSites(s, player, { ...frame, shoreCampOpen: true, hints: false })).toEqual(campSites(s, player, landing));
    expect(plan.preview).toHaveLength(CAMP_STATIONS.length);
    expect(campSites(s, player, landing)).toEqual(plan.preview.map((p) => p.position));
    marks.sync(s, player, landing);
    expect(marks.marker).toBeNull();
    const geometry = marks.mesh.geometry, stroke = geometry.getAttribute('position');
    expect(geometry.drawRange.count).toBe(geometry.index!.count);
    const centres = new Set<number>();
    for (let i = 0; i < stroke.count; i++) {
      const slot = Math.floor(i * CAMP_STATIONS.length / stroke.count);
      const site = plan.preview[slot].position;
      const x = stroke.getX(i), z = stroke.getZ(i);
      const radius = Math.hypot(x - site.x, z - site.z);
      if (radius < .001) centres.add(slot);
      expect(radius).toBeLessThan(1.17);
      expect(stroke.getY(i) - nearGroundAt(x,z)).toBeCloseTo(.043, 2);
    }
    expect(centres.size).toBe(CAMP_STATIONS.length);
    marks.sync(s, player, { ...landing, offerUnpack: false });
    expect(marks.mesh.visible).toBe(false);
    expect(dispatch(s, { type: 'unpack_camp' }).ok).toBe(true);
    expect(s.camp).toEqual(plan.preview);
    marks.sync(s, player, landing);
    expect(marks.mesh.visible).toBe(false);
    geometry.dispose();
  });

  it('keeps a bench left behind distinct from a crew station already on this beach', () => {
    const s = depotApproach();
    s.camp = [{ owner: 0, station: 'bench', islandId: 'home_knoll', position: { x: 32, z: 41 }, heading: 0 }];
    expect(sites(s)).toEqual([]);
    land(s, 'the_boathouse');
    expect(nextCampStep(s)).toBe('away');
    expect(hint(s)).toContain('First Fire');
    s.camp[0].islandId = 'cabin_roofs';
    expect(benchHint(s, s.players[0], { ...keys, map: ['KeyJ'] })).toBe('Workbench at Chopping Block · Map (J)');
    s.camp.push({ owner: 1, station: 'bench', islandId: 'the_boathouse', position: { ...s.players[0].position }, heading: 0 });
    expect(nextCampStep(s)).toBe('find');
    give(s, 'saw_blade');
    expect(nextCampStep(s)).toBe('craft');
    s.camp[1].position!.x += 12;
    expect(nextCampStep(s)).toBe('nearby');
    expect(sites(s)).toEqual([]);
  });
});
