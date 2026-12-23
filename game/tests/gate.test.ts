import { describe, expect, it } from 'vitest';
import { findWaterPath } from '../src/bot/navigation.ts';
import { mainGoal } from '../src/client/viewmodels/compassmarks.ts';
import { buildMapPanel } from '../src/client/viewmodels/gamepanels.ts';
import { buildHudModel } from '../src/client/viewmodels/hud.ts';
import { GATE, GATE_CARRY, GATE_START, gateBow, gateCoordinates, gateLanding, gatePoint } from '../src/data/gate.ts';
import { createDefaultSettings } from '../src/settings/index.ts';
import { bodyBlocked, dispatch, islandLanding, terrainHeight } from '../src/sim/index.ts';
import { deserialize, serialize } from '../src/save/index.ts';
import { floatCanoeAt, newGame, run } from './support.ts';

describe('the first portage at The Gate', () => {
  it('closes the channel bank to bank, even to a fully fitted canoe', () => {
    for (let across = -GATE.halfSpan; across <= GATE.halfSpan; across += .25) {
      const { x, z } = gatePoint(gateBow(across), across);
      expect(terrainHeight(x, z)).toBeGreaterThan(0);
      expect(bodyBlocked(x, z)).toBe(true);
    }
    const from = islandLanding('home_knoll').approach;
    for (const id of ['birch_islet', 'cabin_roofs'] as const) {
      expect(findWaterPath(from, islandLanding(id).approach, { stability: 3, fogGear: true })).toBeNull();
    }
  });

  it('keeps the portage on the main quest card even without hints', () => {
    const state = newGame();
    const settings = createDefaultSettings();
    settings.gameplay.hints = false;
    const previous = state.quests.something_to_eat;
    for (const id of ['bail_out', 'first_haul', 'stop_the_leak'] as const) state.quests[id].status = 'completed';
    previous.status = 'active';
    previous.progress.fill(1);
    previous.progress[0] = 2;
    state.players[0].trackedQuestIds = ['something_to_eat'];
    run(state, {}, .3);
    const card = buildHudModel(state, settings, 0).tracker;
    expect(card?.questId).toBe('a_proper_edge');
    expect(card?.objectives[0]).toMatchObject({ text: 'Portage around the beaver dam at The Gate', done: false });
    expect(card?.tip).toBe('');
  });

  it.each([true, false])('preserves an older save and its hatchet progress, across = %s', across => {
    const state = newGame();
    for (const id of ['bail_out', 'first_haul', 'stop_the_leak', 'something_to_eat'] as const) state.quests[id].status = 'completed';
    const { shore } = gateLanding(across);
    state.canoe.position = { ...shore, y: 0 };
    state.canoe.beached = true;
    state.quests.a_proper_edge = { status: 'active', progress: [1, 0] };
    const loaded = deserialize(serialize(state, 1000));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    run(loaded.state, {}, .25);
    expect(loaded.state.quests.a_proper_edge.progress).toEqual([Number(across), 1, 0]);
  });

  it('blocks walking and jumping onto the logs from the bank', () => {
    const state = newGame();
    const start = gatePoint(gateBow(-GATE.halfSpan), -GATE.halfSpan - 7);
    const player = state.players[0];
    player.mode = 'foot';
    player.position = { ...start, y: terrainHeight(start.x, start.z) };
    const cameraYaw = Math.atan2(.28, -.96);
    run(state, { moveY: 1, cameraYaw }, 1.6);
    run(state, { moveY: 1, cameraYaw, jump: true }, 2);
    const { across } = gateCoordinates(player.position);
    expect(across).toBeGreaterThan(-GATE.halfSpan - 2);
    expect(across).toBeLessThan(-GATE.halfSpan);
  });

  it('stops a paddler at the logs and points back to the portage beach', () => {
    const state = newGame();
    const start = gatePoint(-30);
    const heading = Math.atan2(.96, .28);
    floatCanoeAt(state, start.x, start.z, heading);
    run(state, { paddle: 1 }, 14);
    expect(state.canoe.beached).toBe(true);
    expect(buildHudModel(state, createDefaultSettings(), heading).hint).toContain('Portage beach');
    expect(dispatch(state, { type: 'disembark' }).ok).toBe(false);
  });

  it.each([
    { crew: 1, reverse: false, tier: 0 },
    { crew: 4, reverse: false, tier: 1 },
    { crew: 1, reverse: true, tier: 3 },
    { crew: 4, reverse: false, tier: 3 },
    { crew: 4, reverse: true, tier: 3 },
  ])('carries around the dam with $crew aboard, reverse $reverse, tier $tier', ({ crew, reverse, tier }) => {
    const state = newGame(7, { crew });
    const settings = createDefaultSettings();
    settings.controls.keyBindings.portage = ['KeyG'];
    const { approach: start, heading } = gateLanding(reverse);
    const exit = gateLanding(!reverse);
    const trail = reverse ? [...GATE_CARRY.path].reverse() : GATE_CARRY.path;
    floatCanoeAt(state, start.x, start.z, heading);
    state.canoe.hullTier = tier;
    for (const id of ['bail_out', 'first_haul', 'stop_the_leak', 'something_to_eat'] as const) state.quests[id].status = 'completed';
    state.quests.a_proper_edge.status = 'active';
    state.players[0].trackedQuestIds = ['a_proper_edge'];
    const hud = () => buildHudModel(state, settings, heading);
    expect(hud().hint).toContain('Beaver dam');
    if (!reverse) {
      expect(mainGoal(state, 0)).toMatchObject(GATE_START);
      expect(hud().tracker?.objectives[0]).toMatchObject({ text: 'Portage around the beaver dam at The Gate', done: false });
      expect(hud().tracker?.tip).toContain('yellow canoe sign');
      expect(buildMapPanel(state).markers.some(m => m.kind === 'carry' && m.label.includes('The Gate'))).toBe(true);
    }
    run(state, { paddle: 1 }, 12);
    expect(state.canoe.beached).toBe(true);
    expect(gateCoordinates(state.canoe.position).along > 0).toBe(reverse);
    for (const player of state.players) expect(dispatch(state, { type: 'disembark' }, player.id).ok).toBe(true);
    expect(hud().hint).toContain('Press G');
    for (const player of state.players) expect(dispatch(state, { type: 'portage_lift' }, player.id).ok).toBe(true);
    expect(hud().hint).toContain('shore trail');
    if (!reverse) expect(mainGoal(state, 0)).toMatchObject(exit.shore);
    const leader = state.players[0];
    for (const target of trail) {
      for (let i = 0; i < 200; i++) {
        const dx = target.x - leader.position.x, dz = target.z - leader.position.z;
        if (Math.hypot(dx, dz) < 1.2) break;
        run(state, { moveY: 1, cameraYaw: Math.atan2(dx, -dz) }, .1);
      }
      expect(Math.hypot(target.x - leader.position.x, target.z - leader.position.z), JSON.stringify(target)).toBeLessThan(1.2);
    }
    const out = exit.heading + Math.PI;
    for (let i = 0; i < 50 && !hud().hint?.includes('Set the canoe down'); i++) {
      run(state, { moveY: 1, cameraYaw: out }, .1);
    }
    expect(hud().hint).toContain('Set the canoe down');
    if (!reverse) expect(state.quests.a_proper_edge.progress[0]).toBe(0);
    expect(dispatch(state, { type: 'portage_set_down' }).ok).toBe(true);
    for (const player of state.players) {
      if (player.id !== 0) expect(buildHudModel(state, settings, heading, player.id).hint).toContain('Board the canoe');
      expect(dispatch(state, { type: 'board' }, player.id).ok).toBe(true);
    }
    run(state, { paddle: 1 }, 8);
    expect(state.canoe.beached).toBe(false);
    expect(gateCoordinates(state.canoe.position).along > 0).toBe(!reverse);
    expect(hud().hint ?? '').not.toMatch(/dam|portage/i);
    expect(state.quests.a_proper_edge.progress[0]).toBe(1);
    if (!reverse) expect(hud().tracker?.tip).toContain('hunt shack');
    expect(state.flags.hourglass_fish).toBeFalsy();
  });
});
