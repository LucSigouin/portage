import { describe, expect, it } from 'vitest';
import { grantItems } from '../../src/sim/inventory.ts';
import { createApp } from '../../src/client/app.ts';
import { createSilentAudio } from '../../src/client/contracts.ts';
import type { IslandId } from '../../src/data/index.ts';
import { CAMP_STATIONS, dispatch, groundHeight, landingBerth, selectCamp, unpackStep } from '../../src/sim/index.ts';
import { buildCanoeBuilderPanel } from '../../src/client/viewmodels/index.ts';
import { craftDoorKind, craftTabName } from '../../src/client/viewmodels/handcraft.ts';
import { cardinalName } from '../../src/client/viewmodels/format.ts';
import type { GameState } from '../../src/sim/index.ts';
import { FakeStorage, give, newGame, run, teleport, teleportToNode } from '../support.ts';

function client() {
  const app = createApp({
    audio: createSilentAudio(), storage: new FakeStorage(),
    gameInterface: { mount() {}, update() {}, dispose() {} },
    worldView: {
      mount() {}, resize() {}, applyGraphicsSettings() {}, showStage() {}, sync() {},
      handleEvents() {}, render() {}, canoeBounds: () => null, dispose() {},
    },
  });
  const state = newGame(3);
  state.quests.bail_out.status = 'completed';
  state.canoe.hullTier = 1;
  state.camp = [{ station: 'fire', owner: 0, heading: 0, position: null, islandId: null }];
  app.session.adoptGame(state);
  const hud = () => {
    app.frame(0);
    return app.lastModel!.hud!;
  };
  return { app, state, player: state.players[0], hud };
}

/** Disembark for the actual landing event, then step out of Board range. */
function land(state: GameState, island: IslandId, inland = 4) {
  const player = state.players[0];
  const { x, z, heading } = landingBerth(island, state.canoe.hullTier);
  Object.assign(state.canoe, { position: { x, y: 0, z }, heading, beached: true });
  Object.assign(player, { position: { x, y: 0, z }, heading, mode: 'canoe', islandId: null, seat: 0 });
  expect(dispatch(state, { type: 'disembark' }).ok).toBe(true);
  player.position.x += Math.sin(heading) * inland;
  player.position.z -= Math.cos(heading) * inland;
  player.position.y = groundHeight(player.position.x, player.position.z);
}

describe('the unpack reminder', () => {
  it('can use and retrieve a workbench from just beyond the named part of First Fire', () => {
    const state = newGame(3);
    const player = state.players[0];
    land(state, 'home_knoll');
    teleport(state, 'home_knoll', -259, 1295.82);
    player.heading = 1.28;
    give(state, 'driftwood', 3);
    give(state, 'fiber', 2);
    expect(dispatch(state, { type: 'build_camp', station: 'bench' }).ok).toBe(true);
    teleport(state, 'home_knoll', -253.83, 1294.21);
    run(state, {}, .4);
    expect(player.islandId).toBeNull();
    const camp = () => buildCanoeBuilderPanel(state, 0, 'camp').camp!;
    expect(camp().location).toBe('On shore');
    expect(camp().pack.enabled).toBe(true);
    expect(selectCamp(state).options.find(o => o.station === 'bench')).toMatchObject({ inReach: true, packable: true });
    expect(craftTabName(state, 0, 'bench')).toBe('Workbench');
    expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(true);
    expect(camp().marks.filter(mark => !mark.planned)).toHaveLength(0);
    expect(camp().unpack.enabled).toBe(false);
    expect(camp().actionNote).toMatch(/^Walk /);
    expect(state.camp[0].position).toBeNull();
  });

  it('draws the travelling fire as a campfire at a landing without a permanent one', () => {
    const { state, player } = client();
    land(state, 'cabin_roofs');
    expect(dispatch(state, { type: 'unpack_camp' }).ok).toBe(true);
    expect(craftDoorKind(state, player.id, 'fire')).toBe('campfire');
    expect(craftTabName(state, player.id, 'fire')).toBe('Campfire');
  });

  it('gives a direction on the camp page, then replaces it with a full preview when the walker arrives', () => {
    const { state, player } = client();
    state.camp = CAMP_STATIONS.map(station => ({ station, owner: player.id, position: null, islandId: null, heading: 0 }));
    land(state, 'fire_tower_ridge', 0);
    const camp = () => buildCanoeBuilderPanel(state, player.id, 'camp').camp!;
    const { heading, metres } = unpackStep(state, player)!;
    const note = `Walk ${metres} m ${cardinalName(heading, 8)} to find room to unpack.`;
    expect(camp()).toMatchObject({ actionNote: note, unpack: { enabled: false } });
    player.connected = false;
    expect(camp().actionNote).toBe('Rejoin the crew first.');
    player.connected = true;
    expect(camp().actionNote).toBe(note);
    player.heading = heading;
    const p = player.position;
    p.x += Math.sin(heading) * metres;
    p.z -= Math.cos(heading) * metres;
    p.y = groundHeight(p.x, p.z);
    expect(camp()).toMatchObject({ actionNote: 'All 5 stations fit here.', unpack: { enabled: true } });
    expect(camp().marks.filter(m => m.planned)).toHaveLength(CAMP_STATIONS.length);
  });

  it('explains a refit only when the preview changes mixed station facings', () => {
    const { state, player } = client();
    land(state, 'cabin_roofs', 0);
    state.camp = [];
    for (const station of ['fire', 'bench'] as const) {
      const site = selectCamp(state).options.find(o => o.station === station)!.preview!;
      state.camp.push(site);
    }
    state.camp[1].heading += Math.PI;
    expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(true);
    const camp = () => buildCanoeBuilderPanel(state, player.id, 'camp').camp!;
    expect(camp().actionNote).toBe('All 2 stations fit here.');
    // A pack wider than the clearing must use the alternate group.
    state.camp[1].offset!.x = 16;
    const adjusted = camp();
    const fronts = adjusted.marks.filter(m => m.planned).map(m => m.front);
    expect(fronts).toHaveLength(2);
    expect(fronts[1]).toBe(fronts[0]);
    expect(adjusted.actionNote).toBe(`Layout adjusted to fit. Both face ${fronts[0]}.`);
    state.camp[1].heading = state.camp[0].heading + 2 * Math.PI;
    expect(camp().actionNote).toBe('All 2 stations fit here.');
    state.camp[1].heading += Math.PI;
    player.connected = false;
    expect(camp().actionNote).toBe('Rejoin the crew first.');
  });

  it('shows the bound key at a clear first landing, yields to interaction and expires', () => {
    const { app, state, hud } = client();
    const settings = app.session.settings;
    settings.controls.keyBindings.canoeBuilder = ['KeyU'];
    app.session.updateSettings(settings);
    land(state, 'home_knoll');
    expect(selectCamp(state).unpackBlocked).toBeNull();
    expect(hud().hint).toMatch(/Shore camp \(U\).*unpack/i);
    app.session.keyDown('KeyU');
    app.session.keyUp('KeyU');
    app.frame(0);
    expect(app.lastModel!.panel).toMatchObject({ id: 'canoe_builder', title: 'Shore camp', camp: { unpack: { enabled: true } } });
    app.session.keyDown('Escape');
    app.session.keyUp('Escape');
    app.session.settings.gameplay.hints = false;
    expect(hud().hint).toBeNull();
    app.session.settings.gameplay.hints = true;
    state.playedSeconds += 30;
    expect(hud().hint).toBeNull();
    land(state, 'birch_islet');
    expect(hud().hint).toMatch(/unpack/i);
    teleportToNode(state, 'birch_islet.bottle');
    expect(hud().prompt).not.toBeNull();
    expect(hud().hint).toBeNull();
  });

  it('waits for a valid clearing and a stop, even if a blocked unpack was tried', () => {
    const { state, player, hud } = client();
    land(state, 'fire_tower_ridge');
    expect(selectCamp(state).unpackBlocked).not.toBeNull();
    expect(dispatch(state, { type: 'unpack_camp' }).ok).toBe(false);
    expect(hud().prompt).toBeNull();
    expect(hud().hint).toBeNull();
    player.heading += Math.PI;
    expect(selectCamp(state).unpackBlocked).toBeNull();
    player.running = true;
    expect(hud().hint).toBeNull();
    player.running = false;
    player.gait = { speed: 2, x: player.position.x, z: player.position.z };
    expect(hud().hint).toBeNull();
    player.gait.speed = 0;
    expect(hud().hint).toMatch(/unpack/i);
    // This direction fits a fire but not the full camp.
    for (const station of ['bench', 'smoker', 'forge'] as const) {
      state.camp.push({ station, owner: 0, heading: 0, position: null, islandId: null });
    }
    expect(selectCamp(state).unpackBlocked).not.toBeNull();
    expect(hud().hint).toBeNull();
  });

  it('stays quiet just after packing and on the way to the hatchet', () => {
    const { state, hud } = client();
    state.camp = [];
    land(state, 'home_knoll');
    const site = selectCamp(state).options.find((option) => option.station === 'fire')!.preview!;
    state.camp.push(site);
    expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(true);
    expect(hud().prompt).toBeNull();
    expect(hud().hint).toBeNull();
    state.quests.a_proper_edge.status = 'active';
    state.camp.push({ station: 'bench', owner: 0, heading: 0, position: null, islandId: null });
    land(state, 'cabin_roofs', 3);
    expect(hud().prompt).toBeNull();
    expect(selectCamp(state).unpackBlocked).toBeNull();
    expect(hud().hint).toBeNull();
  });

  it('clears the depot guide after packing and still previews the camp on demand', () => {
    const { state, hud, app } = client();
    state.quests.ribs_and_rails.status = 'active';
    state.camp.push({ station: 'bench', owner: 0, heading: 0, position: null, islandId: null });
    land(state, 'the_boathouse', 0);
    expect(hud().hint).toContain('unpack your workbench');
    expect(dispatch(state, { type: 'unpack_camp' }).ok).toBe(true);
    hud();
    expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(true);
    expect(hud().hint).toBeNull();
    app.session.keyDown('KeyB');
    app.session.keyUp('KeyB');
    hud();
    expect(app.lastModel!.panel).toMatchObject({ title: 'Shore camp', camp: { unpack: { enabled: true } } });
    app.session.keyDown('Escape');
    app.session.keyUp('Escape');
    expect(hud().hint).toBeNull();
  });

  it('learns only from the local unpack, stays quiet after repacking and keeps the depot guide brief', () => {
    const { state, hud } = client();
    land(state, 'home_knoll');
    state.events.push({ type: 'camp_changed', action: 'unpack', stations: ['fire'], playerId: 1 });
    expect(hud().hint).toMatch(/unpack/i);
    expect(dispatch(state, { type: 'unpack_camp' }).ok).toBe(true);
    hud();
    expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(true);
    land(state, 'birch_islet');
    expect(selectCamp(state).unpackBlocked).toBeNull();
    expect(hud().prompt).toBeNull();
    expect(hud().hint).toBeNull();
    state.camp.push({ station: 'bench', owner: 0, heading: 0, position: null, islandId: null });
    state.quests.ribs_and_rails.status = 'active';
    land(state, 'the_boathouse');
    expect(hud().hint).toContain('unpack your workbench');
    state.playedSeconds += 15;
    expect(hud().hint).toBeNull();
  });
});

describe('a first look at Shore camp', () => {
  function ready() {
    const ctx = client();
    const { state, player, app } = ctx;
    state.camp = [];
    state.quests.first_haul.status = 'active';
    state.canoe.hullTier = 0;
    teleport(state, 'home_knoll', -274, 1302);
    app.session.settings.controls.keyBindings.canoeBuilder = ['KeyU'];
    app.session.updateSettings(app.session.settings);
    const wood = () => grantItems(state, player, [{ itemId: 'driftwood', count: 3 }]);
    give(state, 'fiber', 3);
    return { ...ctx, wood };
  }

  it('uses an empty hint line once after gathering enough, and follows the binding', () => {
    const { hud, state, wood } = ready();
    teleport(state, 'home_knoll', -271.44, 1306.30);
    expect(hud().prompt?.text).toContain('Driftwood');
    expect(dispatch(state, { type: 'scavenge' }).ok).toBe(true);
    expect(hud().hint).toBe('Shore camp (U) · Preview a workbench.');
    state.playedSeconds += 9;
    expect(hud().hint).toBeNull();
    wood();
    expect(hud().hint).toBeNull();
  });

  it('retires the hint on a visit to camp and leaves the knife quest unchanged', () => {
    const { app, hud, state, wood } = ready();
    wood();
    expect(hud().hint).toContain('Shore camp');
    app.session.keyDown('KeyU');
    app.session.keyUp('KeyU');
    hud();
    expect(app.session.panels.boatTab).toBe('camp');
    app.session.keyDown('Escape');
    app.session.keyUp('Escape');
    expect(hud().hint).toBeNull();
    expect(state.quests.first_haul.status).toBe('active');
    expect(state.camp).toEqual([]);
  });

  it.each(['muted', 'unbound', 'prompt', 'short', 'crew', 'later', 'built'])('stays out of the way (%s)', (which) => {
    const { app, state, hud, wood, player } = ready();
    if (which === 'muted') app.session.settings.gameplay.hints = false;
    if (which === 'unbound') app.session.settings.controls.keyBindings.canoeBuilder = [];
    if (which === 'prompt') teleportToNode(state, 'home_knoll.bottle');
    if (which === 'short') player.backpack = [];
    if (which === 'later') state.quests.first_haul.status = 'completed';
    if (which === 'built') state.camp.push({ owner: 0, station: 'bench', position: null, islandId: null, heading: 0 });
    wood();
    if (which === 'crew') for (const event of state.events) event.playerId = 1;
    expect(hud().hint).toBeNull();
  });
});
