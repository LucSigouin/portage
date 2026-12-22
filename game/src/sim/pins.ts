/**
 * Pins: a recipe or a canoe piece kept on the screen with what it still needs
 * (Luc's play testers, Round 7: "pin recipes is a must", "if someone pins a
 * canoe build it shows for everyone").
 *
 * A pinned recipe is one player's own (`PlayerState.pinnedRecipeIds`), like
 * the quests on their card. A pinned canoe piece is the crew's
 * (`GameState.pinnedBuilds`): the canoe is everyone's, so everyone sees what
 * the crew is saving for, and anyone may pin one or take one down.
 *
 * Both lists are optional in the state: a save from before pins has neither,
 * and reads as nothing pinned. Read them with `pinnedRecipesOf` and
 * `pinnedBuildsOf`, never raw.
 */
import type { AttachmentId, HullTierId, RecipeId } from '../data/types.ts';
import { ATTACHMENTS, HULL_TIERS } from '../data/canoe.ts';
import { RECIPES } from '../data/recipes.ts';
import type { GameState, PinnedBuild, PlayerState } from './types.ts';

/** A canoe piece that can be pinned: an attachment, or a hull tier to build up to. */
export type BuildPiece = AttachmentId | HullTierId;

/** A player's own pins: three cards is what fits under the quest card. A fourth drops the oldest. */
export const MAXIMUM_PINNED_RECIPES = 3;
/** The crew's pinned canoe pieces. A third drops the oldest. */
export const MAXIMUM_PINNED_BUILDS = 2;

export type PinRefusal = 'unknown_id' | 'already_built' | 'finish_locked';

const own = (table: object, id: unknown): boolean => typeof id === 'string' && Object.hasOwn(table, id);

/** The hull tier of that name, or undefined. */
export const hullTierOf = (piece: string) => HULL_TIERS.find((tier) => tier.id === piece);

/** True when `piece` names an attachment or a hull tier. */
export const isBuildPiece = (piece: unknown): piece is BuildPiece =>
  typeof piece === 'string' && (own(ATTACHMENTS, piece) || hullTierOf(piece) !== undefined);

/** True when the canoe already has that piece: the attachment is on, or the hull is that tier or better. */
export function isBuilt(state: GameState, piece: BuildPiece): boolean {
  const tier = hullTierOf(piece);
  if (tier) return state.canoe.hullTier >= tier.tier;
  return state.canoe.attachments.includes(piece as AttachmentId);
}

/** This player's pinned recipes, oldest first. An old save has none. */
export const pinnedRecipesOf = (player: PlayerState): RecipeId[] => player.pinnedRecipeIds ?? [];

// Older trips could pin the flag and figurehead before finding them.
function lockedCosmetic(state: GameState, piece: BuildPiece): boolean {
  const part = ATTACHMENTS[piece as AttachmentId];
  return !!part?.cosmetic && part.cost.some(({ itemId, count }) => (state.keyItems[itemId] ?? 0) < count);
}

/** The crew's pinned canoe pieces still to build, oldest first. An old save has none. */
export const pinnedBuildsOf = (state: GameState): PinnedBuild[] =>
  (state.pinnedBuilds ?? []).filter((pin) => !isBuilt(state, pin.piece) && !lockedCosmetic(state, pin.piece));

/**
 * Pin a recipe for one player (`pinned` true) or take it down. Pinning one
 * already pinned, or taking down one that is not, changes nothing and is no
 * error. A new pin frees completed tool slots before the oldest active
 * recipe can be displaced. Until then, a saved tool pin can be removed by hand.
 */
export function pinRecipe(
  player: PlayerState, recipeId: RecipeId, pinned: boolean, toolOwned: (id: RecipeId) => boolean,
): PinRefusal | null {
  if (!own(RECIPES, recipeId)) return 'unknown_id';
  const list = pinnedRecipesOf(player);
  if (!pinned) {
    player.pinnedRecipeIds = list.filter((id) => id !== recipeId);
    return null;
  }
  if (list.includes(recipeId)) return null;
  if (toolOwned(recipeId)) return 'already_built';
  const active = list.filter((id) => !toolOwned(id));
  player.pinnedRecipeIds = [...active, recipeId].slice(-MAXIMUM_PINNED_RECIPES);
  return null;
}

/**
 * Pin a canoe piece for the whole crew, or take it down: anyone's pin, not
 * only the one who put it up. A piece the canoe already has cannot be pinned.
 * A pin over the limit drops the oldest.
 */
export function pinBuild(state: GameState, player: PlayerState, piece: BuildPiece, pinned: boolean): PinRefusal | null {
  if (!isBuildPiece(piece)) return 'unknown_id';
  const list = pinnedBuildsOf(state);
  if (!pinned) {
    state.pinnedBuilds = list.filter((pin) => pin.piece !== piece);
    return null;
  }
  if (isBuilt(state, piece)) return 'already_built';
  if (lockedCosmetic(state, piece)) return 'finish_locked';
  if (list.some((pin) => pin.piece === piece)) return null;
  state.pinnedBuilds = [...list, { piece, by: player.id }].slice(-MAXIMUM_PINNED_BUILDS);
  return null;
}

/** A piece was just built: its pin comes down. Called by the builder's rules (`crafting.ts`). */
export function afterBuilt(state: GameState): void {
  if (state.pinnedBuilds) state.pinnedBuilds = pinnedBuildsOf(state);
}
