/**
 * The pin cards on the HUD (Round 7): each pinned recipe and each pinned canoe piece, with what the player has
 * and what is still missing.
 *
 * - A recipe counts what this player can use where they stand, the way the crafting list counts: their backpack,
 *   and the cargo when the canoe is in reach.
 * - A canoe piece counts this player's backpack and the cargo wherever they stand. It is built at the canoe, where
 *   both are in reach, so ashore the card says what the crew will have when this player walks back, not a number
 *   that drops to nothing a few steps up the beach.
 * - A tool, a station, a smaller hull or an earlier piece that is missing is said in plain words under the counts.
 */
import { ATTACHMENTS, HULL_TIERS, ITEMS, RECIPES, STATIONS } from '../../data/index.ts';
import type { AttachmentId, ItemAmount, RecipeId, ToolId } from '../../data/index.ts';
import { accessibleStations } from '../../sim/crafting.ts';
import { countAccessible, countInStacks, hasTool } from '../../sim/inventory.ts';
import { hullTierOf, pinnedBuildsOf, pinnedRecipesOf, playerOf } from '../../sim/index.ts';
import type { BuildPiece, Command, GameState, PlayerId, PlayerState } from '../../sim/index.ts';
import { FLAG_SOURCES } from './format.ts';
import { crewName } from './hud.ts';
import type { ButtonModel } from './types.ts';

/** One ingredient of a pinned thing: "Plank", "2 / 4". */
export interface PinLineModel {
  name: string;
  have: number;
  need: number;
  /** "2 / 4". What the player has is written as it is, also when it is more than enough. */
  progressText: string;
  done: boolean;
}

export interface PinCardModel {
  /** Unique on the card: `recipe:rope`, `build:cargo_rack`. */
  key: string;
  kind: 'recipe' | 'build';
  name: string;
  lines: PinLineModel[];
  /** What is missing besides materials, one plain sentence each: "Needs a hammer.", "Needs a fire." */
  notes: string[];
  /** True when everything is there: the materials, the tools, the station. */
  ready: boolean;
  /** A crew's canoe piece: "Pinned by Wren". Null for a recipe, and when playing alone. */
  by: string | null;
  /** The card folded to one line: "Ready", or what is still short ("2 plank, a hammer"). */
  short: string;
  /** Takes this pin down. */
  unpin: Command;
}

/** When the HUD's card is this full (quests plus pins), every pin folds to one line. */
export const PIN_FOLD_OVER = 3;

const article = (word: string): string => (/^[aeiou]/i.test(word) ? `an ${word}` : `a ${word}`);

function lines(cost: readonly ItemAmount[], have: (itemId: ItemAmount['itemId']) => number): PinLineModel[] {
  return cost.map(({ itemId, count }) => {
    const held = have(itemId);
    return { name: ITEMS[itemId].name, have: held, need: count, progressText: `${held} / ${count}`, done: held >= count };
  });
}

const toolNotes = (state: GameState, tools: readonly ToolId[]): string[] =>
  tools.filter((toolId) => !hasTool(state, toolId)).map((toolId) => article(ITEMS[toolId].name.toLowerCase()));

function card(
  key: string, kind: PinCardModel['kind'], name: string, pinLines: PinLineModel[], needs: string[], by: string | null, unpin: Command,
): PinCardModel {
  const ready = needs.length === 0 && pinLines.every((line) => line.done);
  const short = [
    ...pinLines.filter((line) => !line.done).map((line) => `${line.need - line.have} ${line.name.toLowerCase()}`),
    ...needs,
  ];
  return {
    key, kind, name, lines: pinLines, notes: needs.map((need) => `Needs ${need}.`), ready, by,
    short: ready ? 'Ready' : `Needs ${short.join(', ')}`, unpin,
  };
}

function recipeCard(state: GameState, player: PlayerState, recipeId: keyof typeof RECIPES): PinCardModel {
  const recipe = RECIPES[recipeId];
  const needs = toolNotes(state, recipe.tools);
  if (!accessibleStations(state, player).includes(recipe.station)) needs.push(article(STATIONS[recipe.station].name.toLowerCase()));
  if (recipe.requiresFlag && !state.flags[recipe.requiresFlag]) needs.push(FLAG_SOURCES[recipe.requiresFlag]);
  return card(
    `recipe:${recipeId}`, 'recipe', recipe.name,
    lines(recipe.inputs, (itemId) => countAccessible(state, player, itemId)), needs, null,
    { type: 'pin_recipe', recipeId, pinned: false },
  );
}

function buildCard(state: GameState, player: PlayerState, piece: BuildPiece, by: PlayerId): PinCardModel {
  const tier = hullTierOf(piece);
  const definition = tier ?? ATTACHMENTS[piece as AttachmentId];
  const needs = toolNotes(state, definition.tools);
  if (tier) {
    // A hull is built one tier at a time: the one before it comes first.
    if (state.canoe.hullTier < tier.tier - 1) needs.push(`the ${HULL_TIERS[tier.tier - 1]!.name.toLowerCase()} first`);
  } else {
    const attachment = ATTACHMENTS[piece as AttachmentId];
    if (state.canoe.hullTier < attachment.minimumHullTier) needs.push(`the ${HULL_TIERS[attachment.minimumHullTier]!.name.toLowerCase()} first`);
    for (const required of attachment.requiresAttachments) {
      if (!state.canoe.attachments.includes(required)) needs.push(`the ${ATTACHMENTS[required].name.toLowerCase()} first`);
    }
  }
  const have = (itemId: ItemAmount['itemId']): number => countInStacks(player.backpack, itemId) + countInStacks(state.canoe.cargo, itemId);
  return card(
    `build:${piece}`, 'build', definition.name, lines(definition.cost, have), needs,
    state.players.length > 1 ? `Pinned by ${crewName(state, by)}` : null,
    { type: 'pin_build', piece, pinned: false },
  );
}

/** This player's pin cards: the crew's canoe pieces first (everyone's card starts the same), then their own recipes. */
export function buildPinCards(state: GameState, playerId: PlayerId = 0): PinCardModel[] {
  const player = playerOf(state, playerId);
  return [
    ...pinnedBuildsOf(state).map((pin) => buildCard(state, player, pin.piece, pin.by)),
    ...pinnedRecipesOf(player).map((recipeId) => recipeCard(state, player, recipeId)),
  ];
}

/** The pin on a row: its button, and whether the row's thing is pinned now. */
export interface PinToggleModel {
  /** "Pin Rope" or "Unpin Rope": what a press does. */
  button: ButtonModel;
  pinned: boolean;
}

const toggle = (name: string, pinned: boolean, command: Command): PinToggleModel => ({
  button: { label: `${pinned ? 'Unpin' : 'Pin'} ${name}`, intent: { type: 'command', command }, enabled: true, note: null },
  pinned,
});

/** The pin on a recipe's row, for the player whose pinned recipes are `pinned`. */
export const recipePinToggle = (pinned: readonly RecipeId[], recipeId: RecipeId): PinToggleModel => {
  const isPinned = pinned.includes(recipeId);
  return toggle(RECIPES[recipeId].name, isPinned, { type: 'pin_recipe', recipeId, pinned: !isPinned });
};

/** The pin on a canoe piece's row in the builder. The hull's row stands for the next hull tier. */
export function buildPinToggle(state: GameState, row: AttachmentId | 'hull'): PinToggleModel | null {
  const piece: BuildPiece | undefined = row === 'hull' ? HULL_TIERS[state.canoe.hullTier + 1]?.id : row;
  if (!piece) return null;
  const isPinned = pinnedBuildsOf(state).some((pin) => pin.piece === piece);
  const name = hullTierOf(piece)?.name ?? ATTACHMENTS[piece as AttachmentId].name;
  return toggle(name, isPinned, { type: 'pin_build', piece, pinned: !isPinned });
}

/** The pinned recipes of one player, for the rows of a crafting list. */
export const pinnedRecipesFor = (state: GameState, playerId: PlayerId): RecipeId[] => pinnedRecipesOf(playerOf(state, playerId));
