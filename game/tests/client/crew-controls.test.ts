import { describe, expect, it } from 'vitest';
import { buildInventoryPanel } from '../../src/client/viewmodels/inventory.ts';
import { buildCanoeBuilderPanel } from '../../src/client/viewmodels/gamepanels.ts';
import { readCommand } from '../../src/net/index.ts';
import { dispatch, drainEvents, eventsFor, selectInteractable, bodyBlocked } from '../../src/sim/index.ts';
import { createRig } from '../net/rig.ts';
import { dockPoint } from '../../src/sim/dock.ts';
import { bellAt } from '../../src/look/bell.ts';
import { resolveEventCue } from '../../src/audio/cues.ts';
import { floatCanoeAt, newGame, teleport } from '../support.ts';

describe('Eating and drinking from one stack', () => {
  it('keeps single servings and fills only the guest, using only the exact cargo slot they chose', () => {
    const s = newGame(7, { crew: 2 });
    const [host, guest] = s.players;
    guest.mode = 'canoe';
    guest.hunger = 75;
    guest.thirst = 12;
    guest.backpack = [{ itemId: 'apple', count: 20 }];
    s.canoe.cargo = [{ itemId: 'apple', count: 99 }, { itemId: 'apple', count: 7 }];
    const actions = buildInventoryPanel(s, 1).cargo.slots[1].buttons;
    expect(actions[0].label).toBe('Eat');
    const intent = actions.find(action => action.label === 'Eat until full')?.intent;
    if (intent?.type !== 'command') throw Error('missing eat action');
    const command = readCommand(intent.command)!;
    expect(command).toEqual({ type: 'consume_stack', from: 'cargo', slot: 1, itemId: 'apple' });
    expect(dispatch(s, command, 1)).toMatchObject({ ok: true, spent: [{ itemId: 'apple', count: 4 }] });
    expect(guest.hunger).toBe(100);
    expect(guest.thirst).toBe(24);
    expect(guest.backpack[0].count).toBe(20);
    expect(host.hunger).toBe(80);
    expect(s.canoe.cargo.map(x => x.count)).toEqual([99, 3]);
    expect(buildInventoryPanel(s, 1).cargo.slots[1].buttons[1].enabled).toBe(false);
    expect(dispatch(s, command, 1).ok).toBe(false);
    expect(s.canoe.cargo[1].count).toBe(3);
    expect(drainEvents(s).filter(e => e.type === 'ate')).toEqual([{ type: 'ate', itemId: 'apple', playerId: 1 }]);
  });

  it('stops at the end of a stack and applies thirst and energy per serving', () => {
    const s = newGame();
    floatCanoeAt(s, 0, 0);
    const p = s.players[0];
    p.thirst = 12;
    p.energy = 32;
    p.backpack = [{ itemId: 'dirty_water', count: 3 }];
    s.canoe.cargo = [{ itemId: 'dirty_water', count: 2 }];
    const button = buildInventoryPanel(s).backpack.slots[0].buttons.find(b => b.label === 'Drink until full')!;
    if (button?.intent.type !== 'command') throw Error('missing drink action');
    expect(dispatch(s, button.intent.command).ok).toBe(true);
    expect(p.thirst).toBe(57);
    expect(p.energy).toBe(1);
    expect(p.backpack).toEqual([]);
    expect(s.canoe.cargo[0].count).toBe(2);
  });

  it('rejects inaccessible, stale or malformed requests, even when the pack has the same item', () => {
    const s = newGame();
    const cmd = { type: 'consume_stack', from: 'cargo', slot: 0, itemId: 'apple' } as const;
    s.players[0].backpack = [{ itemId: 'apple', count: 5 }];
    s.canoe.cargo = [{ itemId: 'apple', count: 12 }];
    teleport(s, 'steeple_rock', 2000, 3000);
    expect(dispatch(s, cmd).ok).toBe(false);
    expect(buildInventoryPanel(s).cargo.slots[0].buttons.find(b => b.label === 'Eat until full')?.enabled).toBe(false);
    floatCanoeAt(s, 0, 0);
    s.canoe.cargo[0].itemId = 'berries';
    expect(dispatch(s, cmd).ok).toBe(false);
    expect(dispatch(s, cmd, 9).ok).toBe(false);
    expect(s.players[0].backpack[0].count).toBe(5);
    for (const extra of [{ from:'other' }, { slot:-1 }, { slot:.1 }, { playerId:0 }, { count:90 }, { itemId:'__proto__' }]) {
      expect(readCommand({ ...cmd, ...extra })).toBeNull();
    }
  });
});

describe('Bell Dock', () => {
  it('offers a single pull from the boards, audible to the whole crew, with no scheduled toll rewards', () => {
    const s = newGame(4, { crew: 2 });
    const command = { type: 'ring_bell' } as const;
    expect(readCommand(command)).toEqual(command);
    expect(readCommand({ ...command, playerId: 1 })).toBeNull();
    expect(dispatch(s, command).ok).toBe(false);
    const here = dockPoint(0, 1.25);
    expect(bodyBlocked(here.x, here.z)).toBe(false);
    teleport(s, 'steeple_rock', here.x, here.z);
    expect(selectInteractable(s)).toMatchObject({ prompt: 'Ring the bell', command });
    expect(dispatch(s, command).ok).toBe(true);
    const ring = eventsFor(drainEvents(s), 1).find(event => event.type === 'bell_rung')!;
    expect(resolveEventCue(ring, { state: s })?.cue).toBe('bell_pull');
    expect(s.flags.wren_heard).toBeFalsy();
    expect(bellAt(20, false, .35).swing).not.toBe(0);
    expect(bellAt(20, true, .35).swing).toBe(0);
    expect(bellAt(20, false, 2)).toEqual(bellAt(20, false));
  });
});

describe('Crew commands on the wire', () => {
  it('applies the guest’s fill once and lets both screens hear their pull on the rope', () => {
    const rig = createRig();
    const guest = rig.join('Sal');
    rig.run(.6);
    const member = rig.game.players[1];
    member.thirst = 18;
    rig.game.canoe.cargo = [{ itemId: 'clean_water', count: 7 }];
    rig.run(.25);
    guest.link.sendCommand({ type: 'consume_stack', itemId: 'clean_water', from: 'cargo', slot: 0 });
    rig.run(.4);
    expect(rig.settle()).toBe(true);
    expect(member.thirst).toBeGreaterThan(99);
    expect(guest.link.view()?.canoe.cargo[0].count).toBe(4);
    const post = dockPoint(0, 1.25);
    Object.assign(member, { mode: 'foot', seat: null, islandId: 'steeple_rock', position: { ...post, y: 0 } });
    rig.run(.4);
    guest.link.sendCommand({ type: 'ring_bell' });
    rig.run(.4);
    expect(rig.settle()).toBe(true);
    for (const events of [rig.hostEvents, guest.events]) {
      expect(events.filter(e => e.type === 'bell_rung')).toHaveLength(1);
    }
  });
});

describe('Canoe Builder', () => {
  it('checks only fully fitted groups, including all four hull tiers', () => {
    const state = newGame();
    const complete = () => buildCanoeBuilderPanel(state).upgrades!.groups.filter(g => g.complete).map(g => g.label);
    expect(complete()).toEqual([]);
    state.canoe.hullTier = 2;
    state.canoe.attachments = ['outrigger_port', 'outrigger_starboard', 'mast_sail', 'firebox'];
    expect(complete()).toEqual([]);
    state.canoe.attachments.push('rudder');
    expect(complete()).toEqual(['Sailing']);
    state.canoe.hullTier = 3;
    expect(complete()).toEqual(['Hull', 'Sailing']);
  });
});
