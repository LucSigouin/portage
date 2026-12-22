import { describe, expect, it } from 'vitest';
import { applyCarry, carryOf, freshCarry, readCarry } from '../src/net/carry.ts';
import { readCommand } from '../src/net/messages.ts';
import { deserialize, serialize } from '../src/save/index.ts';
import { addPlayer, dispatch, quickSlotsOf } from '../src/sim/index.ts';
import type { ItemId } from '../src/data/index.ts';
import { newGame, standOn } from './support.ts';

const assign = (slot: number | null, itemId: ItemId | null) => ({ type: 'assign_quick', slot, itemId } as const);

describe('Quick slots', () => {
  it('moves a whole stack, swaps slots, replaces into the freed space and puts everything away', () => {
    const g = newGame(), p = g.players[0];
    const other = addPlayer(g)!;
    p.backpack = [{ itemId: 'berries', count: 2 }, { itemId: 'apple', count: 1 }];
    g.canoe.cargo = [{ itemId: 'clean_water', count: 3 }];
    expect(quickSlotsOf(g, p).every(s => !s.itemId)).toBe(true);
    expect(dispatch(g, assign(0, 'berries')).ok).toBe(true);
    expect(dispatch(g, assign(1, 'clean_water')).ok).toBe(true);
    expect(p.backpack).toEqual([{ itemId: 'apple', count: 1 }]);
    expect(g.canoe.cargo).toEqual([]);
    expect(dispatch(g, { type: 'move_quick', slot: 0, itemId: 'berries', to: 1 }).ok).toBe(true);
    expect(p.quickSlots).toEqual([{ itemId: 'clean_water', count: 3 }, { itemId: 'berries', count: 2 }, null, null, null]);
    expect(other.quickSlots).toBeUndefined();
    expect(dispatch(g, assign(1, 'apple')).ok).toBe(true);
    expect(p.backpack).toEqual([{ itemId: 'berries', count: 2 }]);
    expect(dispatch(g, { type: 'move_quick', slot: 0, itemId: 'clean_water', to: 'cargo' }).ok).toBe(true);
    expect(g.canoe.cargo).toEqual([{ itemId: 'clean_water', count: 3 }]);
    expect(dispatch(g, assign(null, null)).ok).toBe(true);
    expect(p.quickSlots).toBeUndefined();
    expect(p.backpack.map(s => s.count)).toEqual([2, 1]);
  });

  it('takes only the selected stack and keeps it ashore without spending a lookalike or another player’s last serving', () => {
    const g = newGame(), p = g.players[0];
    const other = addPlayer(g)!;
    p.backpack = [{ itemId: 'clean_water', count: 5 }];
    g.canoe.cargo = [{ itemId: 'clean_water', count: 6 }, { itemId: 'clean_water', count: 2 }];
    const take = { ...assign(4, 'clean_water'), from: 'cargo', index: 1 } as const;
    expect(dispatch(g, take).ok).toBe(true);
    expect(dispatch(g, take, other.id).ok).toBe(false);
    expect(g.canoe.cargo).toEqual([{ itemId: 'clean_water', count: 6 }]);
    standOn(g, 'home_knoll');
    g.canoe.position.x += 100;
    g.canoe.beached = false;
    const use = quickSlotsOf(g, p)[4].use!;
    expect(dispatch(g, { type: 'move_quick', slot: 4, itemId: 'clean_water', to: 'cargo' }).ok).toBe(false);
    expect(dispatch(g, use, other.id).ok).toBe(false);
    expect(dispatch(g, use).ok).toBe(true);
    expect(quickSlotsOf(g, p)[4].count).toBe(1);
    expect(dispatch(g, use).ok).toBe(true);
    expect(dispatch(g, use).ok).toBe(false);
    expect(p.quickSlots).toBeUndefined();
    expect(p.backpack[0].count).toBe(5);
  });

  it('keeps every serving when there is no room to clear the bar', () => {
    const g = newGame(), p = g.players[0];
    p.quickSlots = [{ itemId: 'berries', count: 3 }, { itemId: 'apple', count: 4 }, null, null, null];
    p.backpack = Array.from({ length: 8 }, () => ({ itemId: 'berries', count: 98 }));
    standOn(g, 'home_knoll');
    g.canoe.position.x += 100;
    g.canoe.beached = false;
    const before = JSON.stringify([p.backpack, p.quickSlots, g.canoe.cargo]);
    expect(dispatch(g, assign(null, null))).toMatchObject({ ok: false, reason: 'inventory_full' });
    expect(JSON.stringify([p.backpack, p.quickSlots, g.canoe.cargo])).toBe(before);
    expect(dispatch(g, assign(0, null)).ok).toBe(true);
    expect(p.quickSlots[0]).toBeNull();
    expect(p.backpack.reduce((n, s) => n + s.count, 0)).toBe(8 * 98 + 3);
  });

  it('restores old shortcuts from the personal pack just once, leaving the shared cargo alone', () => {
    const g = newGame();
    g.players[0].backpack = [{ itemId: 'berries', count: 4 }];
    g.canoe.cargo = [{ itemId: 'apple', count: 1 }];
    const old = JSON.parse(serialize(g, 123));
    old.state.players[0].quickSlots = ['apple', 'berries', null, null, null];
    const save = deserialize(JSON.stringify(old));
    expect(save.ok && save.state.players[0].quickSlots).toEqual([null, { itemId: 'berries', count: 4 }, null, null, null]);
    expect(save.ok && save.state.players[0].backpack).toEqual([]);
    expect(save.ok && save.state.canoe.cargo).toEqual(g.canoe.cargo);
  });

  it('survives saves, carries a guest’s own shortcuts and rejects malformed layouts', () => {
    const g = newGame();
    g.players[0].backpack = [{ itemId: 'stew', count: 1 }];
    expect(dispatch(g, assign(2, 'stew')).ok).toBe(true);
    const save = deserialize(serialize(g, 123));
    expect(save.ok && save.state.players[0].quickSlots).toEqual([null, null, { itemId: 'stew', count: 1 }, null, null]);
    const carry = carryOf(g.players[0], 7);
    const other = addPlayer(g)!;
    applyCarry(other, readCarry(carry)!);
    expect(other.quickSlots).toEqual(g.players[0].quickSlots);
    expect(other.quickSlots).not.toBe(g.players[0].quickSlots);
    expect(other.quickSlots?.[2]).not.toBe(g.players[0].quickSlots?.[2]);
    expect(other.backpack).toEqual([]);
    applyCarry(other, freshCarry());
    expect(other.quickSlots).toBeUndefined();
    for (const quickSlots of [[null], [{ itemId: 'stew', count: 100 }, null, null, null, null], ['stew', 'stew', null, null, null], ['stone', null, null, null, null], 'oops']) {
      expect(readCarry({ ...carry, quickSlots })).toBeNull();
      const edited = JSON.parse(serialize(g, 123));
      edited.state.players[0].quickSlots = quickSlots;
      const repaired = deserialize(JSON.stringify(edited));
      expect(repaired.ok && repaired.state.players[0].quickSlots).toBeUndefined();
      expect(repaired.ok && repaired.state.players[0].backpack).toEqual(g.players[0].backpack);
    }
    for (const cmd of [assign(5, 'stew'), assign(-1, null), assign(1, 'stone'), assign(null, 'stew')]) {
      expect(readCommand(cmd)).toBeNull();
      expect(dispatch(g, cmd).ok).toBe(false);
    }
  });
});
