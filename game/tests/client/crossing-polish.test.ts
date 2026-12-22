import { describe, expect, it } from 'vitest';
import { canoeName } from '../../src/data/canoe-name.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { serialize, deserialize } from '../../src/save/index.ts';
import { bearingBetween, islandLanding, PUT_IN } from '../../src/sim/index.ts';
import { buildHudModel, buildCanoeBuilderPanel } from '../../src/client/viewmodels/index.ts';
import { newGame, standOn } from '../support.ts';

describe('the first crossing', () => {
  it('gives a relative correction with the bound keys, and clears it when aligned', () => {
    const state = newGame(3);
    const boat = state.canoe;
    const settings = createDefaultSettings();
    settings.controls.keyBindings.steerPort = ['KeyJ'];
    settings.controls.keyBindings.steerStarboard = ['KeyL'];
    const { shore } = islandLanding('home_knoll');
    state.quests.bail_out.progress = [1, 0];
    boat.beached = false;
    Object.assign(boat.lastBeached, PUT_IN.canoe);
    const x = (shore.x + PUT_IN.canoe.x) / 2, z = (shore.z + PUT_IN.canoe.z) / 2;
    Object.assign(boat.position, { x, z });
    const aim = bearingBetween(x, z, shore.x, shore.z);
    const tip = () => buildHudModel(state, settings, Math.PI).tracker!.tip;
    boat.heading = aim - 0.6;
    expect(tip()).toContain('right (L)');
    boat.heading = aim + 0.6;
    expect(tip()).toContain('left (J)');
    boat.heading = aim;
    expect(tip()).toContain('lean-to');
    settings.gameplay.hints = false;
    expect(tip()).toBe('');
  });

  it('distinguishes a stopped canoe and gives an on-water rest warning', () => {
    const state = newGame();
    Object.assign(state.canoe, { beached: false, speed: 0.01, waterLevel: 0 });
    state.canoe.position.x += 60;
    state.players[0].energy = 5;
    const hud = buildHudModel(state, createDefaultSettings(), 0);
    expect(hud.canoeLines[0].text).toBe('Stopped');
    expect(hud.hintWarning).toBe(true);
    expect(hud.hint).toContain('Rest your paddle');
  });

  it('counts only installed parts and suggests the next hull, even when previewing another section', () => {
    const state = newGame();
    standOn(state, 'cabin_roofs');
    state.canoe.hullTier = 2;
    state.canoe.attachments = ['flag'];
    const groups = () => buildCanoeBuilderPanel(state).upgrades!.groups;
    expect(groups()[0]).toMatchObject({fitted:3, complete:false, intent:{upgrade:{id:'hull-3'}}});
    expect(groups().find(g => g.label === 'Keepsakes')).toMatchObject({fitted:1,complete:false});
    state.canoe.attachments.push('figurehead');
    expect(groups().find(g => g.label === 'Keepsakes')).toMatchObject({fitted:2,complete:true});
  });

  it('keeps the crew name across a reload without modifying legacy saves', () => {
    const state = newGame();
    expect(canoeName(undefined)).toBe('');
    expect(canoeName('...')).toBe('');
    expect(canoeName('x'.repeat(50))).toHaveLength(24);
    expect(canoeName('  La   Vérendrye  ')).toBe('La Vérendrye');
    expect(canoeName('<>\u202e')).toBe('');
    const old = deserialize(serialize(state, 123));
    expect(old.ok && old.state.canoe.name).toBeUndefined();
    state.canoe.name = 'North Wind';
    const named = deserialize(serialize(state, 123));
    expect(named.ok && named.state.canoe.name).toBe('North Wind');
    expect(buildHudModel(state, createDefaultSettings(), 0).canoeLines[1].text).toBe('North Wind');
  });
});
