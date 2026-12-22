import { recipeYield } from './perks.ts';
import type { AttachmentId, ItemAmount, RecipeId, StationId, ToolId } from '../data/types.ts';
import { ATTACHMENTS, ATTACHMENT_IDS, HULL_TIERS } from '../data/canoe.ts';
import { RECIPES, recipeInputs, woodenHandle } from '../data/recipes.ts';
import { ITEMS } from '../data/items.ts';
import {
  atCanoe, campInReach, countAccessible, emit, emptyMissing, exchangeItems, hasMissing, hasTool, itemsShort, outputFits, portableInReach, spendItems,
} from './inventory.ts';
import { notifyCrafted, updateQuests } from './quests.ts';
import { afterBuilt } from './pins.ts';
import type { CommandResult, GameState, Missing, PlayerState } from './types.ts';

export const success = (gained: ItemAmount[] = [], spent: ItemAmount[] = []): CommandResult => ({ ok: true, gained, spent });

export const failure = (reason: Extract<CommandResult, { ok: false }>['reason'], missing: Missing | null = null): CommandResult =>
  ({ ok: false, reason, missing });

/** Crafting stations in reach: hands, the camp you stand in, and the canoe's attachments. */
export function accessibleStations(state: GameState, player: PlayerState): StationId[] {
  const stations: StationId[] = ['hands'];
  const camp = campInReach(player);
  if (camp?.camp) {
    for (const station of camp.camp.stations) if (!stations.includes(station)) stations.push(station);
  }
  for (const piece of state.camp) {
    if (piece.station !== 'bed' && portableInReach(player, piece) && !stations.includes(piece.station)) stations.push(piece.station);
  }
  if (atCanoe(state, player)) {
    for (const attachmentId of state.canoe.attachments) {
      const station = ATTACHMENTS[attachmentId].station;
      if (station && !stations.includes(station)) stations.push(station);
    }
  }
  return stations;
}

/** A crafting attachment built on the canoe, and whether one player can use it right now. */
export interface CanoeStation {
  attachmentId: AttachmentId;
  station: StationId;
  /** True aboard, afloat or beached, and on foot beside the canoe. */
  inReach: boolean;
}

/** The firebox can be used afloat or from beside the canoe. */
export function canoeStations(state: GameState, player: PlayerState): CanoeStation[] {
  const inReach = atCanoe(state, player);
  const stations: CanoeStation[] = [];
  for (const attachmentId of ATTACHMENT_IDS) {
    const station = ATTACHMENTS[attachmentId].station;
    if (station && state.canoe.attachments.includes(attachmentId)) stations.push({ attachmentId, station, inReach });
  }
  return stations;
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
  const inputs = recipeInputs(recipeId, id => countAccessible(state, player, id));
  missing.items = itemsShort(state, player, inputs, times);
  if (woodenHandle(recipeId) && missing.items.some(item => item.itemId === 'driftwood')) missing.handleWood = true;
  return missing;
}

/** The crew needs only one copy of a tool, whether found, given or made. */
export function toolAlreadyOwned(state: GameState, recipeId: RecipeId): boolean {
  const { itemId } = RECIPES[recipeId].output;
  return ITEMS[itemId].category === 'tool' && hasTool(state, itemId as ToolId);
}

/** How many times a recipe can be made from what is in reach. */
export function craftableCount(state: GameState, player: PlayerState, recipeId: RecipeId): number {
  if (ITEMS[RECIPES[recipeId].output.itemId].category === 'tool') {
    return toolAlreadyOwned(state, recipeId) || hasMissing(recipeMissing(state, player, recipeId)) ? 0 : 1;
  }
  const blocked = recipeMissing(state, player, recipeId, 0);
  if (hasMissing(blocked)) return 0;
  let count = 0;
  while (count < 99 && itemsShort(state, player, RECIPES[recipeId].inputs, count + 1).length === 0) count += 1;
  const { inputs } = RECIPES[recipeId];
  const output = recipeYield(state, recipeId);
  while (count > 0 && !outputFits(state, player, inputs, output, count)) count -= 1;
  return count;
}

export function craft(state: GameState, player: PlayerState, recipeId: RecipeId, times: number): CommandResult {
  const recipe = RECIPES[recipeId];
  if (!recipe) return failure('unknown_id');
  if (!Number.isInteger(times) || times < 1) return failure('invalid_amount');
  if (toolAlreadyOwned(state, recipeId)) return failure('already_built');
  if (times > 1 && ITEMS[recipe.output.itemId].category === 'tool') return failure('invalid_amount');
  const missing = recipeMissing(state, player, recipeId, times);
  if (missing.flag) return failure('recipe_locked', missing);
  if (hasMissing(missing)) return failure('missing_requirements', missing);
  const inputs = recipeInputs(recipeId, id => countAccessible(state, player, id));
  const spent = inputs.map((input) => ({ itemId: input.itemId, count: input.count * times }));
  const output = recipeYield(state, recipeId);
  const gained = [{ itemId: output.itemId, count: output.count * times }];
  if (!exchangeItems(state, player, spent, gained)) return failure('inventory_full');
  state.statistics.itemsCrafted += gained[0].count;
  if (recipe.station === 'smoker') state.statistics.smokedCount += gained[0].count;
  // This batch can itself unlock a bonus. Remember any extra yield at the time of crafting.
  emit(state, { type: 'crafted', recipeId, count: times, ...(output.count !== recipe.output.count && { produced: gained[0].count }) }, player);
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
  // Turn the beached hull over to seal the two seams. Rain can still fill it later.
  if (next.tier === 1) {
    state.canoe.waterLevel = 0;
    state.canoe.swampWarned = false;
  }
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
