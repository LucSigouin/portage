import { ITEMS } from '../data/items.ts';
import { TUNING } from '../data/tuning.ts';
import type { ItemId } from '../data/types.ts';
import { addToStacks, cargoAccessible, slotsOf, stacksOf } from './inventory.ts';
import { failure, success } from './crafting.ts';
import type { Command, CommandResult, Container, GameState, ItemStack, PlayerState } from './types.ts';

export const QUICK_SLOT_COUNT = 5;
const isSupply = (value: unknown): value is ItemId =>
  typeof value === 'string' && Object.hasOwn(ITEMS, value) && !!ITEMS[value as ItemId].edible;

export function validQuickSlot(slot: unknown, item: unknown): boolean {
  if (slot === null) return item === null;
  return typeof slot === 'number' && Number.isInteger(slot) && slot >= 0 && slot < QUICK_SLOT_COUNT && (item === null || isSupply(item));
}

function supplyStack(stack: unknown): stack is ItemStack {
  return !!stack && typeof stack === 'object' && Object.keys(stack).length === 2
    && 'itemId' in stack && isSupply(stack.itemId) && 'count' in stack && typeof stack.count === 'number'
    && Number.isInteger(stack.count) && stack.count > 0 && stack.count <= TUNING.inventory.stackSize;
}

export function validQuickSlots(raw: unknown): raw is (ItemStack | null)[] {
  return Array.isArray(raw) && raw.length === QUICK_SLOT_COUNT && raw.every(s => s === null || supplyStack(s));
}

/** Old shortcuts had no items of their own. Move matching personal stacks once.
 * A shared canoe is left alone on load, including when two players saved the same shortcut. */
export function restoreQuickSlots(raw: unknown, backpack: ItemStack[]): (ItemStack | null)[] | null {
  if (validQuickSlots(raw)) return raw.map(s => s && { ...s });
  if (!Array.isArray(raw) || raw.length !== QUICK_SLOT_COUNT || !Array.isArray(backpack)) return null;
  const ids = raw.filter(id => id !== null);
  if (!ids.every(isSupply) || new Set(ids).size !== ids.length) return null;
  return raw.map(id => {
    if (!id) return null;
    const index = backpack.findIndex(s => supplyStack(s) && s.itemId === id);
    return index < 0 ? null : backpack.splice(index, 1)[0];
  });
}

/** Clear on copies. If an entire stack or the whole bar cannot fit, keep both inventories unchanged. */
function putAway(state: GameState, player: PlayerState, slot: number | null, to?: Container): CommandResult {
  const quick = player.quickSlots;
  if (!quick) return success();
  const near = cargoAccessible(state, player);
  if (to === 'cargo' && !near) return failure('not_at_canoe');
  const pack = player.backpack.map(s => ({ ...s }));
  const cargo = state.canoe.cargo.map(s => ({ ...s }));
  for (const [i, stack] of quick.entries()) {
    if (!stack || (slot !== null && slot !== i)) continue;
    let left = stack.count;
    if (to !== 'cargo') left = addToStacks(pack, slotsOf(state, 'backpack'), stack.itemId, left);
    if (left && to !== 'backpack' && near) left = addToStacks(cargo, slotsOf(state, 'cargo'), stack.itemId, left);
    if (left) return failure('inventory_full');
  }
  if (to !== 'cargo') player.backpack = pack;
  if (to !== 'backpack' && near) state.canoe.cargo = cargo;
  if (slot !== null) quick[slot] = null;
  if (slot === null || !quick.some(Boolean)) delete player.quickSlots;
  return success();
}

export function assignQuick(state: GameState, player: PlayerState, command: Extract<Command, { type: 'assign_quick' }>): CommandResult {
  const { slot, itemId, from, index } = command;
  if (!validQuickSlot(slot, itemId)) return failure('invalid_amount');
  if (slot === null || itemId === null) return putAway(state, player, slot);
  const container = from ?? (player.backpack.some(s => s.itemId === itemId) ? 'backpack' : 'cargo');
  if (container === 'cargo' && !cargoAccessible(state, player)) return failure('not_at_canoe');
  const stacks = stacksOf(state, player, container);
  const at = index ?? stacks.findIndex(s => s.itemId === itemId);
  const stack = stacks[at];
  if (!Number.isInteger(at) || !stack || stack.itemId !== itemId || !supplyStack(stack)) return failure('item_not_held');
  const quick = player.quickSlots ??= Array<ItemStack | null>(QUICK_SLOT_COUNT).fill(null);
  const old = quick[slot];
  // The vacated space always fits the previous supply, even with a completely full pack.
  if (old) stacks[at] = old;
  else stacks.splice(at, 1);
  quick[slot] = stack;
  return success();
}

export function moveQuick(state: GameState, player: PlayerState, command: Extract<Command, { type: 'move_quick' }>): CommandResult {
  const { slot, itemId, to } = command;
  const quick = player.quickSlots;
  if (!validQuickSlot(slot, itemId) || quick?.[slot]?.itemId !== itemId) return failure('item_not_held');
  if (to === 'backpack' || to === 'cargo') return putAway(state, player, slot, to);
  if (!validQuickSlot(to, itemId)) return failure('invalid_amount');
  [quick[slot], quick[to]] = [quick[to], quick[slot]];
  return success();
}

interface QuickSlot {
  itemId: ItemId | null;
  count: number;
  use: Extract<Command, { type: 'use_quick' }> | null;
}

const empty: QuickSlot = Object.freeze({ itemId: null, count: 0, use: null });
const emptyBar: readonly QuickSlot[] = Array(QUICK_SLOT_COUNT).fill(empty);

export function quickSlotsOf(_state: GameState, player: PlayerState): readonly QuickSlot[] {
  return player.quickSlots?.map((stack, slot): QuickSlot => stack
    ? { itemId: stack.itemId, count: stack.count, use: { type: 'use_quick', slot, itemId: stack.itemId } }
    : empty) ?? emptyBar;
}
