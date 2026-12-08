import type { AttachmentId, ItemAmount, RecipeId, StationId, ToolId } from '../data/types.ts';
import { ATTACHMENTS, HULL_TIERS } from '../data/canoe.ts';
import { RECIPES } from '../data/recipes.ts';
import {
  atCanoe, campInReach, emit, emptyMissing, exchangeItems, hasMissing, hasTool, itemsShort, spendItems,
} from './inventory.ts';
import { cargoAtPlacedStation, placedStationsInReach } from './placed.ts';
import { notifyCrafted, updateQuests } from './quests.ts';
import { afterBuilt } from './pins.ts';
import type { CommandResult, GameState, Missing, PlayerState } from './types.ts';

export const success = (gained: ItemAmount[] = [], spent: ItemAmount[] = []): CommandResult => ({ ok: true, gained, spent });

export const failure = (reason: Extract<CommandResult, { ok: false }>['reason'], missing: Missing | null = null): CommandResult =>
  ({ ok: false, reason, missing });

/** Crafting stations in reach: hands, the camp you stand in, and the camp things set down within reach (`placed.ts`). */
export function accessibleStations(state: GameState, player: PlayerState): StationId[] {
  const stations: StationId[] = ['hands'];
  for (const station of campStationsOf(player)) if (!stations.includes(station)) stations.push(station);
  for (const station of placedStationsInReach(state, player)) if (!stations.includes(station)) stations.push(station);
  return stations;
}

/** The stations of the camp a player stands in. */
function campStationsOf(player: PlayerState): StationId[] {
  return campInReach(player)?.camp?.stations ?? [];
}

/**
 * Whether the cargo counts toward a recipe made at this station. By hand and at a camp, as ever (aboard, beside the
 * canoe, or anywhere on the place it is landed at). At a camp thing set down on the ground only what the player
 * carries counts, and the cargo only while the canoe is beached a few steps away (wave B: "you need to bring
 * resources to the workbench").
 */
export function cargoCountsAt(state: GameState, player: PlayerState, station: StationId): boolean {
  if (station === 'hands' || campStationsOf(player).includes(station)) return true;
  // No such station here at all: the cargo counts as it always did, so the line names the station alone.
  if (!placedStationsInReach(state, player).includes(station)) return true;
  return cargoAtPlacedStation(state, player);
}

function toolsShort(state: GameState, tools: ToolId[]): ToolId[] {
  return tools.filter((toolId) => !hasTool(state, toolId));
}

/** What crafting a recipe `times` over still needs. Empty when it can be made. */
export function recipeMissing(state: GameState, player: PlayerState, recipeId: RecipeId, times = 1): Missing {
  const recipe = RECIPES[recipeId];
  const missing = emptyMissing();
  if (recipe.requiresFlag && !state.flags[recipe.requiresFlag]) missing.flag = recipe.requiresFlag;
  if (!accessibleStations(state, player).includes(recipe.station)) missing.station = recipe.station;
  missing.tools = toolsShort(state, recipe.tools);
  missing.items = itemsShort(state, player, recipe.inputs, times, cargoCountsAt(state, player, recipe.station));
  return missing;
}

/** How many times a recipe can be made from what is in reach. */
export function craftableCount(state: GameState, player: PlayerState, recipeId: RecipeId): number {
  const blocked = recipeMissing(state, player, recipeId, 0);
  if (hasMissing(blocked)) return 0;
  let count = 0;
  const cargo = cargoCountsAt(state, player, RECIPES[recipeId].station);
  while (count < 99 && itemsShort(state, player, RECIPES[recipeId].inputs, count + 1, cargo).length === 0) count += 1;
  return count;
}

export function craft(state: GameState, player: PlayerState, recipeId: RecipeId, times: number): CommandResult {
  const recipe = RECIPES[recipeId];
  if (!recipe) return failure('unknown_id');
  if (!Number.isInteger(times) || times < 1) return failure('invalid_amount');
  const missing = recipeMissing(state, player, recipeId, times);
  if (missing.flag) return failure('recipe_locked', missing);
  if (hasMissing(missing)) return failure('missing_requirements', missing);
  const spent = recipe.inputs.map((input) => ({ itemId: input.itemId, count: input.count * times }));
  const gained = [{ itemId: recipe.output.itemId, count: recipe.output.count * times }];
  if (!exchangeItems(state, player, spent, gained, cargoCountsAt(state, player, recipe.station))) return failure('inventory_full');
  state.statistics.itemsCrafted += gained[0].count;
  if (recipe.station === 'smoker') state.statistics.smokedCount += gained[0].count;
  emit(state, { type: 'crafted', recipeId, count: times }, player);
  notifyCrafted(state, recipe.output.itemId, gained[0].count);
  updateQuests(state, player);
  return success(gained, spent);
}

/** Why the canoe cannot be worked on right now, or null. */
function builderBlocked(state: GameState, player: PlayerState): CommandResult | null {
  if (!state.canoe.beached) return failure('canoe_not_beached');
  if (!atCanoe(state, player)) return failure('not_at_canoe');
  return null;
}

/** What the next hull tier still needs, or null at the last tier. */
export function hullUpgradeMissing(state: GameState, player: PlayerState): Missing | null {
  const next = HULL_TIERS[state.canoe.hullTier + 1];
  if (!next) return null;
  const missing = emptyMissing();
  missing.tools = toolsShort(state, next.tools);
  missing.items = itemsShort(state, player, next.cost);
  return missing;
}

export function upgradeHull(state: GameState, player: PlayerState): CommandResult {
  const next = HULL_TIERS[state.canoe.hullTier + 1];
  if (!next) return failure('hull_at_maximum');
  const blocked = builderBlocked(state, player);
  if (blocked) return blocked;
  const missing = hullUpgradeMissing(state, player)!;
  if (hasMissing(missing)) return failure('missing_requirements', missing);
  spendItems(state, player, next.cost);
  state.canoe.hullTier = next.tier;
  emit(state, { type: 'hull_upgraded', tier: next.tier, builtBy: player.id });
  afterBuilt(state);
  updateQuests(state, player);
  return success([], next.cost);
}

/** What building an attachment still needs. Empty when it can be built. */
export function attachmentMissing(state: GameState, player: PlayerState, attachmentId: AttachmentId): Missing {
  const definition = ATTACHMENTS[attachmentId];
  const missing = emptyMissing();
  if (state.canoe.hullTier < definition.minimumHullTier) missing.hullTier = definition.minimumHullTier;
  missing.attachments = definition.requiresAttachments.filter((required) => !state.canoe.attachments.includes(required));
  missing.tools = toolsShort(state, definition.tools);
  missing.items = itemsShort(state, player, definition.cost);
  return missing;
}

export function buildAttachment(state: GameState, player: PlayerState, attachmentId: AttachmentId): CommandResult {
  const definition = ATTACHMENTS[attachmentId];
  if (!definition) return failure('unknown_id');
  if (state.canoe.attachments.includes(attachmentId)) return failure('already_built');
  const blocked = builderBlocked(state, player);
  if (blocked) return blocked;
  const missing = attachmentMissing(state, player, attachmentId);
  if (hasMissing(missing)) return failure('missing_requirements', missing);
  spendItems(state, player, definition.cost);
  state.canoe.attachments.push(attachmentId);
  emit(state, { type: 'attachment_built', attachmentId, builtBy: player.id });
  afterBuilt(state);
  updateQuests(state, player);
  return success([], definition.cost);
}
