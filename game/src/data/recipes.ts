import type { FlagId, ItemAmount, ItemId, RecipeDefinition, RecipeId, StationId, ToolId } from './types.ts';

const amount = (itemId: ItemId, count: number): ItemAmount => ({ itemId, count });

function recipe(
  id: RecipeId,
  name: string,
  station: StationId,
  inputs: ItemAmount[],
  output: ItemAmount,
  description: string,
  tools: ToolId[] = [],
  requiresFlag: FlagId | null = null,
): RecipeDefinition {
  return { id, name, description, iconId: `item_${output.itemId}`, station, tools, inputs, output, requiresFlag };
}

const RECIPE_LIST: RecipeDefinition[] = [
  // hands
  recipe('stone_knife', 'Stone knife', 'hands',
    [amount('stone', 2), amount('driftwood', 1), amount('fiber', 2)], amount('stone_knife', 1),
    'Bind the stone to driftwood, a log or a plank.'),
  recipe('rope', 'Rope', 'hands',
    [amount('fiber', 3)], amount('rope', 1),
    'Twist cattail fiber into three-strand cord.'),
  recipe('hatchet', 'Hatchet', 'hands',
    [amount('hatchet_head', 1), amount('driftwood', 1), amount('rope', 1)], amount('hatchet', 1),
    'Whittle a handle from driftwood, a log or a plank.', ['stone_knife']),
  recipe('fishing_rod', 'Fishing rod', 'hands',
    [amount('driftwood', 2), amount('rope', 1), amount('nails', 1)], amount('fishing_rod', 1),
    'A pole, a line, and a nail bent into a hook.', ['stone_knife']),
  // fire
  recipe('pitch', 'Pitch', 'fire',
    [amount('spruce_gum', 2), amount('driftwood', 1)], amount('pitch', 1),
    'Melt spruce gum until it runs black.'),
  recipe('charcoal', 'Charcoal', 'fire',
    [amount('log', 1)], amount('charcoal', 2),
    'Smother a burning log and wait.'),
  recipe('charcoal_from_driftwood', 'Charcoal from driftwood', 'fire',
    [amount('driftwood', 3)], amount('charcoal', 1),
    'Driftwood chars thin, but it chars.'),
  recipe('clean_water', 'Boil water', 'fire',
    [amount('dirty_water', 1)], amount('clean_water', 1),
    'A rolling boil makes lake water safe.'),
  recipe('cooked_fish', 'Cooked fish', 'fire',
    [amount('raw_fish', 1)], amount('cooked_fish', 1),
    'Skewer it, turn it once.'),
  recipe('roast_roots', 'Roast roots', 'fire',
    [amount('cattail_root', 2)], amount('roast_roots', 1),
    'Bury the roots in the coals.'),
  recipe('stew', 'Stew', 'fire',
    [amount('raw_fish', 1), amount('mushroom', 1), amount('cattail_root', 1), amount('clean_water', 1)], amount('stew', 1),
    'Everything in the pot. The best meal on the water.'),
  recipe('jam', 'Jam', 'fire',
    [amount('berries', 4), amount('glass_jar', 1)], amount('jam', 1),
    'Boil berries down and seal the jar.'),
  // bench
  recipe('saw', 'Saw', 'bench',
    [amount('saw_blade', 1), amount('driftwood', 1), amount('nails', 2)], amount('saw', 1),
    'Fit the blade to a frame.', ['stone_knife']),
  recipe('hammer', 'Hammer', 'bench',
    [amount('scrap_metal', 2), amount('driftwood', 1), amount('rope', 1)], amount('hammer', 1),
    'Lash the iron to driftwood, a log or a plank.'),
  recipe('pry_bar', 'Pry bar', 'bench',
    [amount('scrap_metal', 2), amount('wire', 1)], amount('pry_bar', 1),
    'A bent iron bar with a wire grip. Opens crates and the depot’s tool chest.', ['hammer']),
  recipe('plank', 'Plank', 'bench',
    [amount('log', 1)], amount('plank', 2),
    'Rip a log into two boards.', ['saw']),
  recipe('sailcloth', 'Sailcloth', 'bench',
    [amount('cloth', 3), amount('fiber', 2)], amount('sailcloth', 1),
    'Wren’s flat seam, doubled over.', [], 'wren_taught_sailcloth'),
  // smoker
  recipe('smoked_fish', 'Smoked fish', 'smoker',
    [amount('raw_fish', 1), amount('driftwood', 1)], amount('smoked_fish', 1),
    'Dry the fish over low smoke for the crossing.'),
  recipe('dried_apple', 'Dried apple', 'smoker',
    [amount('apple', 2), amount('driftwood', 1)], amount('dried_apple', 1),
    'Slice into rings and dry over the smoke.'),
  // forge
  recipe('metal_sheet', 'Metal sheet', 'forge',
    [amount('scrap_metal', 3), amount('charcoal', 1)], amount('metal_sheet', 1),
    'Heat the scrap and beat it flat.'),
  recipe('hardware', 'Hardware', 'forge',
    [amount('scrap_metal', 1), amount('nails', 2), amount('charcoal', 1)], amount('hardware', 2),
    'Bolts and brackets from whatever is left.'),
  // Wren teaches sailcloth in the Reach. A crew can make this before meeting Tink, without stripping machinery.
  recipe('wrench', 'Wrench', 'forge',
    [amount('scrap_metal', 2), amount('hardware', 1), amount('sailcloth', 1)], amount('wrench', 1),
    'Forge a pair of jaws and wrap the grip in Wren’s sailcloth.', ['hammer']),
];

export const RECIPES: Record<RecipeId, RecipeDefinition> = Object.fromEntries(
  RECIPE_LIST.map((definition) => [definition.id, definition]),
) as Record<RecipeId, RecipeDefinition>;

export const RECIPE_IDS: RecipeId[] = RECIPE_LIST.map((definition) => definition.id);

/** Only a handle may use spare lumber. The order is also the spending priority. */
export const HANDLE_WOOD: readonly ItemId[] = ['driftwood', 'log', 'plank'];

export function woodenHandle(recipeId: RecipeId): boolean {
  return recipeId === 'stone_knife' || recipeId === 'hatchet' || recipeId === 'hammer';
}

/** Keep the canonical driftwood input for an empty pack so pins can still find a source. */
export function recipeInputs(recipeId: RecipeId, have: (id: ItemId) => number): ItemAmount[] {
  const inputs = RECIPES[recipeId].inputs;
  if (!woodenHandle(recipeId)) return inputs;
  const wood = HANDLE_WOOD.find(id => have(id) > 0);
  if (!wood || wood === 'driftwood') return inputs;
  return inputs.map(item => item.itemId === 'driftwood' ? { itemId: wood, count: item.count } : item);
}
