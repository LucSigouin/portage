import { searchAreas } from './searchareas.ts';
/** The in-game panels: inventory, crafting, canoe builder, quest log, map and dialogue. */
import {
  ATTACHMENTS, HULL_TIERS, ISLANDS, ISLANDS_BY_ID, ITEMS, NPCS, QUESTS, QUEST_LIST, RECIPE_IDS, RECIPES, STATIONS, STOCK_FOOD_IDS,
  characterOf, isStackable,
} from '../../data/index.ts';
import { recipeInputs } from '../../data/recipes.ts';
import type { AttachmentId, ItemAmount, ItemId, StationId } from '../../data/index.ts';
import {
  MAXIMUM_TRACKED, selectActiveQuests, selectBuildOptions, selectCanoeStats, selectCraftableRecipes, selectDialogue,
  selectInventory, selectMap, selectQuestLog, selectTimeOfDay, selectWeather,
} from '../../sim/index.ts';
import { islandCharted, pingColour, playerOf, standingPings } from '../../sim/index.ts';
import type { Command, GameState, InventoryView, ItemStack, Missing, PlayerId, QuestView, RecipeAvailability } from '../../sim/index.ts';
import type { InterfaceIntent } from '../intents.ts';
import type { BoatTabId, PanelState } from '../panels.ts';
import { FINISHES, FINISH_IDS } from '../../data/finishes.ts';
import type { FinishId } from '../../data/finishes.ts';
import { hasFinish } from '../../sim/index.ts';
import { perkText, questPerk, recipeYield } from '../../sim/perks.ts';
import { nextStep, stepActions } from './questguide.ts';
import { COUNTRY } from '../../data/country.ts';
import { GATE_START, GATE_END, beforeGate } from '../../data/gate.ts';
import { carryLead } from './portage.ts';
import { questCardText } from './questwords.ts';
import { boatStationOf, boatStationsHint, buildBoatTabs, stationAbout } from './stations.ts';
import { CAMP_NAMES } from '../../data/camp.ts';
import { upgradeBook } from './upgrades.ts';
import { campBearing, campButton, shoreCampModel } from './shorecamp.ts';
import { buildCraftDoors, buildCraftNotes, craftRestText, craftTabName, craftTabShown, fireFacing, handRecipesShown } from './handcraft.ts';
import type { CraftTabId } from './handcraft.ts';
import { buildPinToggle, pinnedRecipesFor, recipePinToggle } from './pins.ts';
import { DEFAULT_KEY_BINDINGS } from '../../settings/index.ts';
import type { KeyBindings } from '../../settings/index.ts';
import { FLAG_SOURCES, SLEEP_FROM_TEXT, bearingDegrees, capitalise, cardinalName, distanceText, itemName, needsText, primaryKey, recipeOutputText } from './format.ts';
import { crewElsewhere, crewName, crewTag, objectiveRows } from './hud.ts';
import { LAKE_BOX } from '../../data/lakes.ts';
import { placeGround } from '../../sim/country.ts';
import type { IslandId } from '../../data/index.ts';
import type {
  BuildRowModel, ButtonModel, CostRowModel, MapCampModel, MapIslandModel, MapMarkerModel, MapMarkModel, NeedChipModel, PanelModel, PlaceHandModel,
  QuestRowModel, RecipeRowModel,
} from './types.ts';

type PanelBody<Id extends PanelModel['id']> = Omit<Extract<PanelModel, { id: Id }>, 'title' | 'close'>;

const command = (value: Command): InterfaceIntent => ({ type: 'command', command: value });

const button = (label: string, intent: InterfaceIntent, enabled = true, note: string | null = null): ButtonModel => ({
  label, intent, enabled, note,
});

/** How many of an item the player can use right now: backpack, plus cargo when it is in reach. */
function countInReach(inventory: InventoryView, state: GameState, itemId: ItemId): number {
  if (ITEMS[itemId].category === 'tool') return inventory.tools.includes(itemId as never) ? 1 : 0;
  if (!isStackable(itemId)) return state.keyItems[itemId] ?? 0;
  const count = (stacks: ItemStack[]): number =>
    stacks.filter((stack) => stack.itemId === itemId).reduce((sum, stack) => sum + stack.count, 0);
  return count(inventory.backpack) + (inventory.cargoAccessible ? count(inventory.cargo) : 0);
}

function costRows(costs: readonly ItemAmount[], inventory: InventoryView, state: GameState): CostRowModel[] {
  return costs.map(({ itemId, count }) => {
    const have = countInReach(inventory, state, itemId);
    return { itemId, name: itemName(itemId), have, need: count, enough: have >= count };
  });
}

/**
 * What is missing that no item chip shows, as chips: the hull, another part, a survivor's word, and the station when
 * `withStation` (the crafting panel leaves it out: the station's own heading says it is not in reach).
 */
export function needChips(missing: Missing | null, withStation: boolean): NeedChipModel[] {
  if (!missing) return [];
  const chips: NeedChipModel[] = [];
  if (withStation && missing.station) chips.push({ kind: 'station', name: STATIONS[missing.station].name });
  if (missing.hullTier !== null) chips.push({ kind: 'hull', name: HULL_TIERS[missing.hullTier].name });
  for (const attachmentId of missing.attachments) chips.push({ kind: 'attachment', name: ATTACHMENTS[attachmentId].name });
  if (missing.flag) chips.push({ kind: 'person', name: capitalise(FLAG_SOURCES[missing.flag]) });
  return chips;
}

/** What the crew's open quests still ask to be made, built or fitted, each with "For <quest name>". */
export interface QuestWants {
  items: Map<ItemId, string>;
  attachments: Map<AttachmentId, string>;
  hullTiers: Map<number, string>;
}

/**
 * What the open quests still ask for, for the red ! in the crafting panel and the canoe builder (Luc's bugfix list,
 * line 19). Only quests the crew has been given and not finished ("active"), and only their steps not yet done. A quest
 * not yet open, one ready to hand in, one done, and a step already done ask for nothing. Quests are the crew's
 * (`state.quests` is shared): every crewmate sees the same marks.
 */
export function questWants(state: GameState): QuestWants {
  const wants: QuestWants = { items: new Map(), attachments: new Map(), hullTiers: new Map() };
  const want = <Key>(into: Map<Key, string>, key: Key, text: string): void => {
    if (!into.has(key)) into.set(key, text);
  };
  for (const quest of selectActiveQuests(state)) {
    if (quest.status !== 'active') continue;
    const text = `For ${quest.name}`;
    QUESTS[quest.questId].objectives.forEach((objective, index) => {
      if (quest.objectives[index]?.done) return;
      switch (objective.type) {
        case 'have_item':
        case 'deliver':
          want(wants.items, objective.itemId, text);
          break;
        case 'have_tool':
          want(wants.items, objective.toolId as ItemId, text);
          break;
        case 'craft':
          for (const itemId of objective.itemIds) want(wants.items, itemId, text);
          break;
        case 'stock':
          for (const itemId of [...STOCK_FOOD_IDS, 'clean_water' as ItemId]) want(wants.items, itemId, text);
          break;
        case 'smoke':
          for (const recipeId of RECIPE_IDS) if (RECIPES[recipeId].station === 'smoker') want(wants.items, RECIPES[recipeId].output.itemId, text);
          break;
        case 'hull':
          want(wants.hullTiers, objective.tier, text);
          break;
        case 'attachment':
          want(wants.attachments, objective.attachmentId, text);
          break;
        default:
      }
    });
  }
  return wants;
}

// --- Inventory -----------------------------------------------------------------

// The inventory panel has its own module.
export { buildInventoryPanel } from './inventory.ts';

// --- Crafting ------------------------------------------------------------------

const STATION_ORDER: readonly StationId[] = ['hands', 'fire', 'bench', 'smoker', 'forge'];

/**
 * Where dirty water comes from, for a recipe that is short of it. It grows nowhere and no node gives it: it is
 * scooped with the bailing can, standing at the water or aboard, and the button for that is in the inventory.
 * (A button on the recipe's own row would be refused at a camp fire: the fire is inland, and scooping needs the water.)
 */
const scoopText = (bindings: KeyBindings): string => `Scoop it at the water, from the inventory (${primaryKey(bindings, 'inventory')}).`;

/** One recipe's row, for the crafting panel and for a station's menu on the boat. */
function recipeRow(
  entry: RecipeAvailability, inventory: InventoryView, state: GameState, wants: QuestWants, bindings: KeyBindings,
  pinned: readonly RecipeRowModel['recipeId'][],
): RecipeRowModel {
  const recipe = RECIPES[entry.recipeId];
  const inputs = recipeInputs(entry.recipeId, id => countInReach(inventory, state, id));
  const costs = costRows(inputs, inventory, state);
  if (entry.missing.handleWood) {
    const wood = costs.find(cost => cost.itemId === 'driftwood');
    if (wood) wood.name = 'Any wood';
  }
  const missingText = entry.needsSpace ? `Free a supply slot (${primaryKey(bindings, 'inventory')}).` : entry.known ? needsText(entry.missing) : 'A survivor teaches this';
  return {
    recipeId: recipe.id,
    itemId: entry.known ? recipe.output.itemId : null,
    name: entry.known ? recipe.name : 'Unknown recipe',
    description: entry.known ? recipe.description : '',
    outputText: entry.known ? recipeOutputText(recipe.name, recipe.output.itemId, recipeYield(state, recipe.id).count) : '',
    known: entry.known,
    inputs: entry.known && !entry.alreadyOwned ? [
      ...costs,
      ...recipe.tools.map((toolId) => ({
        itemId: toolId, name: `${itemName(toolId)} (tool)`, have: inventory.tools.includes(toolId) ? 1 : 0, need: 1,
        enough: inventory.tools.includes(toolId),
      })),
    ] : [],
    missingText,
    needs: entry.known && !entry.alreadyOwned ? needChips(entry.missing, false) : [],
    questText: entry.known ? wants.items.get(recipe.output.itemId) ?? '' : '',
    sourceText: entry.needsSpace ? missingText : entry.known && entry.missing.items.some((item) => item.itemId === 'dirty_water') ? scoopText(bindings) : '',
    craft: button(entry.alreadyOwned ? 'On crew belt' : entry.needsSpace ? 'No room' : 'Make', command({ type: 'craft', recipeId: recipe.id, count: 1 }),
      entry.craftable, entry.alreadyOwned ? null : missingText || null),
    craftAll: entry.maximumCount > 1
      ? button(`Make ${entry.maximumCount}`, command({ type: 'craft', recipeId: recipe.id, count: entry.maximumCount }))
      : null,
    pin: entry.known && (!entry.alreadyOwned || pinned.includes(recipe.id)) ? recipePinToggle(pinned, recipe.id) : null,
  };
}

/**
 * The crafting panel (key C) lists hand crafts only (Luc, Round 4: "The craft menu with c should only show you what
 * you can craft without the benchs/tools"). A recipe that needs a station is in its station's menu: the boat's (key
 * B), or, for a station of the camp the player stands in, the menu `tab` names, opened from its card in the row
 * (`doors`) or with the interact key at the station. A hand recipe that needs a tool is listed once the crew owns
 * the tool. A recipe that only lacks materials stays. What an open quest needs and the list does not show gets one
 * line (`elsewhere`). `bindings` are the keys as they are bound now, for the words that name one.
 */
export function buildCraftingPanel(
  state: GameState, playerId: PlayerId = 0, bindings: KeyBindings = DEFAULT_KEY_BINDINGS, tab: CraftTabId = 'hands', sitting = false,
): PanelBody<'crafting'> & { title?: string } {
  const inventory = selectInventory(state, playerId);
  const availability = selectCraftableRecipes(state, playerId);
  const wants = questWants(state);
  const shown = craftTabShown(state, playerId, tab);
  const hands = shown === 'hands';
  const entries = hands ? handRecipesShown(availability) : availability.filter((entry) => RECIPES[entry.recipeId].station === shown);
  return {
    id: 'crafting',
    campButton: campButton(state, playerId),
    ...(hands ? {} : { title: craftTabName(state, playerId, shown) }),
    tab: shown,
    about: hands ? '' : stationAbout(shown),
    doors: buildCraftDoors(state, playerId, shown, wants),
    stations: [{
      name: STATIONS[shown].name,
      recipes: entries.map((entry) => recipeRow(entry, inventory, state, wants, bindings, pinnedRecipesFor(state, playerId))),
    }],
    elsewhere: hands ? buildCraftNotes(state, playerId, availability, STATION_ORDER, wants, bindings) : [],
    fireRest: shown === 'fire' && fireFacing(state, playerId) !== undefined
      ? button(sitting ? 'Stand up' : 'Sit by the fire', { type: 'toggle_fire_rest' }) : undefined,
    restText: hands ? craftRestText(state, playerId, entries.length, STATION_ORDER, bindings) : '',
  };
}

// --- Canoe builder ---------------------------------------------------------------

const BUILD_BLOCKED_TEXT = {
  canoe_not_beached: 'Beach the canoe to work on it.',
  not_at_canoe: 'Walk to the canoe to work on it.',
} as const;

function buildRow(
  id: BuildRowModel['id'],
  name: string,
  description: string,
  costs: readonly ItemAmount[],
  built: boolean,
  buildable: boolean,
  missing: Missing,
  intent: InterfaceIntent,
  blockedText: string,
  state: GameState,
  inventory: InventoryView,
  questText: string,
): BuildRowModel {
  const missingText = built ? '' : needsText(missing);
  const job = id === 'hull' && state.canoe.hullTier === 0 ? 'patch' : id === 'radio' ? 'radio' : null;
  if (job && buildable) intent = { type: 'prepare_build', kind: job };
  return {
    id, name, description, built,
    costs: built ? [] : costRows(costs, inventory, state),
    missingText,
    needs: built ? [] : needChips(missing, true),
    questText: built ? '' : questText,
    build: built ? null : button('Build', intent, buildable, missingText || blockedText || null),
    pin: built ? null : buildPinToggle(state, id),
  };
}

/** The menu of the station a boat tab stands for: its recipes and nothing else. Null for the canoe builder's own tab. */
function boatStation(
  state: GameState, playerId: PlayerId, tab: BoatTabId, inventory: InventoryView, wants: QuestWants, bindings: KeyBindings,
): PanelBody<'canoe_builder'>['station'] {
  const entry = boatStationOf(state, playerId, tab);
  if (!entry) return null;
  const name = ATTACHMENTS[entry.attachmentId].name;
  return {
    attachmentId: entry.attachmentId,
    name,
    about: stationAbout(entry.station),
    // The canoe left, or the player walked off, with this menu open: it says so and lists nothing it cannot make.
    blockedText: entry.inReach ? '' : `Walk to the canoe to use the ${name.toLowerCase()}.`,
    recipes: entry.inReach
      ? selectCraftableRecipes(state, playerId).filter((recipe) => RECIPES[recipe.recipeId].station === entry.station)
        .map((recipe) => recipeRow(recipe, inventory, state, wants, bindings, pinnedRecipesFor(state, playerId)))
      : [],
  };
}

/**
 * The boat's panel (key B). `tab` is the menu it shows: the canoe builder, or a station built on the canoe (then
 * `station` carries that station's recipes, and the panel takes the station's name). A tab that is no station built
 * on this canoe shows the canoe builder.
 */
export function buildCanoeBuilderPanel(
  state: GameState, playerId: PlayerId = 0, tab: BoatTabId = 'builder', bindings: KeyBindings = DEFAULT_KEY_BINDINGS,
  preview?: FinishId, campAim?: PanelState['campAim'], upgrade?: PanelState['upgrade'], guest = false,
): PanelBody<'canoe_builder'> & { title?: string } {
  const options = selectBuildOptions(state, playerId);
  const inventory = selectInventory(state, playerId);
  const stats = selectCanoeStats(state);
  const blockedText = options.blockedReason ? BUILD_BLOCKED_TEXT[options.blockedReason] : '';
  const nextHull = options.hull ? HULL_TIERS[options.hull.tier] : null;
  const wants = questWants(state);
  const station = boatStation(state, playerId, tab, inventory, wants, bindings);
  const current = state.canoe.finish ?? 'pines';
  const selected = preview ?? current;
  const unlocked = hasFinish(state, selected);
  const design = FINISHES[selected];
  const hint = selected === 'pilot' && !state.flags.pilot_log
    ? 'The ranger still remembers the last flight into Plane Bay.' : design.hint;
  const hull = options.hull && nextHull
    ? buildRow('hull', `Hull: ${nextHull.name}`, nextHull.description,
      [...nextHull.cost, ...nextHull.tools.map((toolId) => ({ itemId: toolId as ItemId, count: 1 }))],
      false, options.hull.buildable, options.hull.missing, command({ type: 'upgrade_hull' }), blockedText, state, inventory,
      wants.hullTiers.get(options.hull.tier) ?? '')
    : null;
  const attachments = options.attachments.map((entry) => {
    const definition = ATTACHMENTS[entry.attachmentId];
    if (definition.cosmetic && !entry.built && entry.missing.items.length) {
      const clue = entry.attachmentId === 'flag'
        ? 'A flash of red once flew above a fishing outpost.'
        : 'Someone at the logging camp carves cedar through the long winters.';
      return {
        id: entry.attachmentId, name: definition.name, description: clue, built: false,
        costs: [], needs: [], missingText: '', questText: '', build: null, pin: null,
      };
    }
    return buildRow(entry.attachmentId, definition.name, definition.description,
      [...definition.cost, ...definition.tools.map((toolId) => ({ itemId: toolId as ItemId, count: 1 }))],
      entry.built, entry.buildable, entry.missing,
      command({ type: 'build_attachment', attachmentId: entry.attachmentId }), blockedText, state, inventory,
      wants.attachments.get(entry.attachmentId) ?? '');
  });
  const rest = selectTimeOfDay(state, playerId).sleepBlocked;
  const asleep = playerOf(state, playerId).asleep;
  return {
    id: 'canoe_builder', hullTier: stats.hullTier,
    sleep: asleep ? button('Get up', command({ type: 'wake' }))
      : rest === 'no_bed_in_reach' ? null
      : button('Sleep', command({ type: 'sleep' }), !rest, rest ? 'After ' + SLEEP_FROM_TEXT + ' or when tired' : null),
    ...(station ? { title: station.name } : tab === 'camp' ? { title: 'Shore camp' } : tab === 'paint' ? { title: 'Canoe paint' } : {}),
    tabs: buildBoatTabs(state, playerId, station ? station.attachmentId : tab === 'camp' || tab === 'paint' ? tab : 'builder', wants),
    paintButton: button('Paint', { type: 'select_boat_tab', tab: 'paint' }, true),
    paint: tab === 'paint' ? {
      canoeName: state.canoe.name ?? '', canName: !guest && !blockedText,
      tier: state.canoe.hullTier, parts: [...state.canoe.attachments], selected, name: design.name, legend: design.legend,
      hint: !unlocked ? hint : blockedText || (current === selected
        ? 'Choose another design to try it on your canoe.' : 'All crew members will see this design. You can change it again on shore.'),
      fitted: stats.hullName + (state.canoe.attachments.includes('mast_sail') ? ' · Sail raised for display' : ' · Fit a sail to show the emblem'),
      apply: button(current === selected ? 'On the canoe' : unlocked ? `Apply ${design.name}` : 'Locked',
        command({ type: 'paint_canoe', finish: selected }), current !== selected && unlocked && !blockedText),
      choices: FINISH_IDS.map(id => ({
        id, name: FINISHES[id].name, locked: !hasFinish(state, id), worn: current === id,
        intent: { type: 'select_boat_tab', tab: 'paint', preview: id },
      })),
    } : null,
    campButton: campButton(state, playerId),
    camp: tab === 'camp' ? shoreCampModel(state, playerId, bindings, (items) => costRows(items, inventory, state), campAim) : null,
    station,
    stationsHint: boatStationsHint(state, playerId),
    blockedText,
    statLines: [
      `${stats.hullName} (hull ${stats.hullTier} of ${HULL_TIERS.length - 1})`,
      `Stability ${stats.stability}: safe in roughness ${stats.stability} or less`,
      `Cargo ${stats.cargoUsed} / ${stats.cargoSlots} stacks`,
      `Paddle ${stats.paddleSpeed.toFixed(1)} m/s, power stroke ${stats.powerStrokeSpeed.toFixed(1)} m/s${stats.hasSail ? `, sail up to ${stats.sailMaximumSpeed} m/s` : ''}`,
      stats.leakPerSecond > 0 ? 'Leaks while afloat' : 'Hull is tight',
      stats.canCrossFog ? 'Fitted for the fog' : 'Cannot cross the fog yet',
    ],
    hull, attachments,
    upgrades: station || tab === 'paint' || tab === 'camp' ? null
      : upgradeBook(stats.hullTier, hull, attachments, upgrade, amounts => costRows(amounts, inventory, state)),
  };
}

// --- Quest log -------------------------------------------------------------------

const STATUS_TEXT: Record<QuestView['status'], string> = {
  locked: 'Locked', available: 'On offer', active: 'Active', ready: 'Ready to hand in', completed: 'Done',
};

/** The note on a Track button the card has no room for. */
export const TRACKING_FULL_NOTE = `${MAXIMUM_TRACKED} on the card`;

function questRow(state: GameState, playerId: PlayerId, quest: QuestView, cardFull: boolean, keys: KeyBindings, hints: boolean): QuestRowModel {
  const step = nextStep(state, playerId, quest, keys);
  // The offer tells players what the perk does. A gift for the canoe stays a surprise until hand-in.
  const rewards = quest.status === 'completed' ? [] : QUESTS[quest.questId].rewards.items;
  const known = rewards.filter(({ itemId }) => itemId !== 'signal_flag' && itemId !== 'carved_figurehead');
  const giver = quest.giver ? NPCS[quest.giver].name : null;
  const trackable = quest.status === 'active' || quest.status === 'ready';
  return {
    questId: quest.questId,
    name: quest.name,
    description: questCardText(quest.questId, quest.description, quest.status === 'completed'),
    kind: quest.kind,
    statusText: STATUS_TEXT[quest.status],
    done: quest.status === 'completed',
    tracked: quest.tracked,
    giverText: giver ? (quest.status === 'available' ? `Ask ${giver}` : `For ${giver}`) : '',
    objectives: objectiveRows(quest),
    perk: questPerk(state, quest.questId),
    tip: hints && step ? step.tip : '',
    actions: step ? stepActions(state, playerId, step) : [],
    rewards: known.map(({ itemId, count }) => ({ itemId, name: itemName(itemId), count })),
    surprise: known.length < rewards.length,
    // On the card: a press takes it off. Off it: a press puts it on, while the card has room.
    track: !trackable ? null
      : quest.tracked ? button('Untrack', command({ type: 'track_quest', questId: quest.questId, tracked: false }))
      : button('Track', command({ type: 'track_quest', questId: quest.questId }), !cardFull, cardFull ? TRACKING_FULL_NOTE : null),
  };
}

/** The quest log of one player: the quests are the crew's, the Track buttons this player's own. */
export function buildQuestLogPanel(
  state: GameState, playerId: PlayerId = 0, keys: KeyBindings = DEFAULT_KEY_BINDINGS, hints = true,
): PanelBody<'quest_log'> {
  const log = selectQuestLog(state, playerId);
  const cardFull = log.filter((quest) => quest.tracked && (quest.status === 'active' || quest.status === 'ready')).length >= MAXIMUM_TRACKED;
  const rows = log.map((quest) => questRow(state, playerId, quest, cardFull, keys, hints));
  // Only clues and counts reach the view. Group related mysteries so the first
  // page never becomes a list of identical requests to visit the same person.
  const visible = new Set(log.map(q => q.questId));
  const carry = carryLead(state, playerOf(state, playerId));
  const leads = new Map<string, number>();
  for (const quest of QUEST_LIST) {
    if (quest.kind !== 'side' || visible.has(quest.id)) continue;
    const giver = quest.giver;
    let clue: string;
    if (giver) {
      const npc = NPCS[giver];
      const known = log.some(q => q.giver === giver) || (giver === 'wren' && state.flags.wren_taught_sailcloth);
      const where = islandCharted(state, npc.islandId) ? 'at ' + ISLANDS_BY_ID[npc.islandId].name
        : giver === 'odile' ? 'among the apple trees' : giver === 'wren' ? 'by the outpost bell' : 'at the logging camp';
      clue = !known ? 'Find ' + npc.name + ' ' + where + '.'
        : state.quests[quest.id].status === 'available' ? 'Speak to ' + npc.name + ' again.'
        : giver === 'wren' ? 'Finish Wren’s sailing lesson.' : 'Keep helping ' + npc.name + '.';
    } else {
      switch (quest.id) {
        case 'dads_spot_1':
          clue = carry || state.flags.hourglass_fish
            ? 'Follow the red fish sign to Hourglass Pond. Look below the dam at first light.'
            : 'Portage to the smaller lakes.';
          break;
        case 'ten_bottles': clue = 'Look for glass glinting beside a fire.'; break;
        case 'full_rack': clue = 'Try preserving food over smoke.'; break;
        case 'every_last_one': clue = 'Watch for floats on deep water.'; break;
        case 'dads_envelope': clue = 'What did Dad leave behind?'; break;
        default: clue = 'Portage to the smaller lakes.';
      }
    }
    leads.set(clue, (leads.get(clue) ?? 0) + 1);
  }
  const open = (row: QuestRowModel): boolean => !row.done;
  return {
    id: 'quest_log',
    leads: [...leads].map(([clue, count]) => ({ clue, count })),
    groups: [
      { heading: 'Main line', quests: rows.filter((row) => row.kind === 'main' && open(row)) },
      { heading: 'Side quests', quests: rows.filter((row) => row.kind === 'side' && open(row)) },
      { heading: 'Done', quests: rows.filter((row) => row.done) },
    ].filter((group) => group.quests.length > 0),
  };
}

// --- Map -------------------------------------------------------------------------

/**
 * The paper map's sheet in world metres, north up: the whole country (`LAKE_BOX`, 2200 m by 3000 m), portrait. Every
 * share on the map panel is of this box. (Was the square round the old round chart, 3300 m a side.)
 */
export const MAP_BOUNDS = {
  minimumX: LAKE_BOX.westX, maximumX: LAKE_BOX.eastX,
  minimumZ: LAKE_BOX.northZ, maximumZ: LAKE_BOX.southZ,
} as const;

const mapLeft = (x: number): number => (x - MAP_BOUNDS.minimumX) / (MAP_BOUNDS.maximumX - MAP_BOUNDS.minimumX);
const mapTop = (z: number): number => (z - MAP_BOUNDS.minimumZ) / (MAP_BOUNDS.maximumZ - MAP_BOUNDS.minimumZ);

/** A name's box on the sheet, world metres: its middle and its whole width and height. */
export interface NameBox { x: number; z: number; wide: number; tall: number }

/** The area two name boxes share, square metres: 0 when they do not meet. */
export function nameOverlap(first: NameBox, second: NameBox): number {
  const across = (first.wide + second.wide) / 2 - Math.abs(first.x - second.x);
  const down = (first.tall + second.tall) / 2 - Math.abs(first.z - second.z);
  return across > 0 && down > 0 ? across * down : 0;
}

/**
 * How much of the sheet a place's name covers, world metres, reckoned for the map at 1366 by 768 (the sheet 518 px
 * tall, 5.8 m a pixel, the root 14.5 px) from the style sheet (the hand font at 0.8 rem, about 5.6 px a letter): a
 * letter, the line with its pen stroke, the bearing's line under it with the map table. `below` is how far under the place's middle its name hangs, `margin` the paper kept
 * clear at the sheet's edge.
 */
export const PLACE_NAME = { letter: 36, tall: 92, bearing: 62, below: 70, margin: 40 } as const;

/** The box a place's name takes, written at (x, z), with room for the bearing's line. */
export const placeNameBox = (name: string, x: number, z: number): NameBox =>
  ({ x, z, wide: name.length * PLACE_NAME.letter, tall: PLACE_NAME.tall + PLACE_NAME.bearing });

let nameSpots: Map<IslandId, { x: number; z: number }> | null = null;

/** Where a name may go instead, in its own heights down and widths across, nearest first. */
const NAME_NUDGES: readonly (readonly [number, number])[] = (() => {
  const nudges: [number, number][] = [];
  for (const down of [0, 1, -1.7, 2, -2.7, 3, -3.7]) for (const across of [0, 0.35, -0.35, 0.7, -0.7, 0.3, -0.3]) nudges.push([down, across]);
  return nudges.sort((first, second) => Math.hypot(first[0], first[1] * 3) - Math.hypot(second[0], second[1] * 3));
})();

/**
 * Where each place's name is written, worked out once for all fifteen, so a name never moves when another is
 * written: under its place, or the nearest spot below, above or beside that is clear of the names placed before it
 * (north first), always on the paper.
 */
export function placeNameSpot(islandId: IslandId): { x: number; z: number } {
  if (!nameSpots) {
    nameSpots = new Map();
    const taken: NameBox[] = [];
    const order = [...ISLANDS].sort((first, second) => placeMiddleOf(first.id).z - placeMiddleOf(second.id).z);
    for (const island of order) {
      const middle = placeMiddleOf(island.id);
      const home = placeNameBox(island.name, middle.x, middle.z + PLACE_NAME.below);
      const fit = (box: NameBox): NameBox => {
        const halfWide = box.wide / 2 + PLACE_NAME.margin;
        const halfTall = box.tall / 2 + PLACE_NAME.margin;
        return {
          ...box,
          x: Math.min(LAKE_BOX.eastX - halfWide, Math.max(LAKE_BOX.westX + halfWide, box.x)),
          z: Math.min(LAKE_BOX.southZ - halfTall, Math.max(LAKE_BOX.northZ + halfTall, box.z)),
        };
      };
      let best = fit(home);
      let bestCover = Infinity;
      for (const [down, across] of NAME_NUDGES) {
        const box = fit({ ...home, x: home.x + across * home.wide, z: home.z + down * home.tall });
        const cover = taken.reduce((sum, other) => sum + nameOverlap(box, other), 0);
        if (cover < bestCover) {
          best = box;
          bestCover = cover;
        }
        if (cover === 0) break;
      }
      taken.push(best);
      nameSpots.set(island.id, { x: best.x, z: best.z });
    }
  }
  return nameSpots.get(islandId)!;
}

/** A fixed 0..1 number from a place's id and a salt: the same scribble every time. */
function handChance(islandId: string, salt: number): number {
  let hash = 2166136261 ^ salt;
  for (let index = 0; index < islandId.length; index += 1) hash = Math.imul(hash ^ islandId.charCodeAt(index), 16777619);
  hash = Math.imul(hash ^ (hash >>> 13), 0x5bd1e995);
  return ((hash ^ (hash >>> 15)) >>> 0) / 4294967296;
}

/**
 * The hand a place's name is written in: a slight lean, each letter a little off the line and turned, a short pen
 * stroke under it. Fixed for the place (from its id), so it is the same scribble on every map and every screen.
 */
export function placeHand(islandId: IslandId, name: string): PlaceHandModel {
  return {
    tilt: Math.round((handChance(islandId, 1) - 0.5) * 70) / 10,
    letters: [...name].map((letter, index) => ({
      letter,
      rise: Math.round((handChance(islandId, 100 + index) - 0.5) * 16) / 100,
      turn: Math.round((handChance(islandId, 200 + index) - 0.5) * 90) / 10,
    })),
    strokeTilt: Math.round((handChance(islandId, 2) - 0.5) * 50) / 10,
    strokeLength: Math.round((0.55 + handChance(islandId, 3) * 0.35) * 100) / 100,
  };
}

/** A place's middle as the map shows it: its ground's (`placeGround`), as `selectMap` gives it. */
const placeMiddleOf = (islandId: IslandId): { x: number; z: number } => ({ x: placeGround(islandId).x, z: placeGround(islandId).z });

/**
 * The map of one player: the paper map of the whole country (painted by the interface), the names of the places
 * the crew has found, scribbled on, and the marks: the player, the canoe, the camp, the survivors, the open quests'
 * places, the crewmates.
 */
export function buildMapPanel(state: GameState, playerId: PlayerId = 0, cameraYaw?: number): PanelBody<'map'> {
  const map = selectMap(state, playerId);
  const player = playerOf(state, playerId);
  const walking = player.mode !== 'canoe';
  // A walker can look around without turning their body. The compass and
  // the next forward step both follow the view. A canoe follows its bow.
  const heading = walking ? cameraYaw ?? player.heading : state.canoe.heading;
  const course = !walking ? 'Bow ' + cardinalName(heading)
    : cameraYaw === undefined ? 'Facing ' + cardinalName(heading)
    : 'Looking ' + cardinalName(heading, 8);
  const time = selectTimeOfDay(state, playerId);
  const weather = selectWeather(state);
  const width = MAP_BOUNDS.maximumX - MAP_BOUNDS.minimumX;
  const height = MAP_BOUNDS.maximumZ - MAP_BOUNDS.minimumZ;
  const islands: MapIslandModel[] = map.islands.filter((island) => island.discovered).map((island) => {
    const spot = placeNameSpot(island.islandId);
    return {
      islandId: island.islandId,
      name: island.name,
      left: mapLeft(island.position.x),
      top: mapTop(island.position.z),
      width: (Math.max(island.radiusX, island.radiusZ) * 2) / width,
      height: (Math.max(island.radiusX, island.radiusZ) * 2) / height,
      rotationDegrees: Math.round((island.rotation * 180) / Math.PI),
      bearingText: island.bearing !== null && island.distance !== null
        ? `${cardinalName(island.bearing)}, ${distanceText(island.distance)}`
        : '',
      nameLeft: mapLeft(spot.x),
      nameTop: mapTop(spot.z),
      hand: placeHand(island.islandId, island.name),
    };
  });
  const areas = searchAreas(selectActiveQuests(state, playerId));
  const markers: MapMarkerModel[] = map.markers.filter(marker =>
    marker.kind !== 'quest' || !areas.some(area => area.id === marker.questId)
  ).map((marker) => ({
    kind: marker.kind, label: marker.label, left: mapLeft(marker.position.x), top: mapTop(marker.position.z),
    headingDegrees: marker.kind === 'player' ? bearingDegrees(heading) : undefined,
    bearingText: marker.kind === 'player' ? course
      : marker.kind === 'canoe' || marker.kind === 'respawn' ? campBearing(player.position, marker.position) : undefined,
  }));
  const carryingOut = player.mode === 'portage' && state.quests.a_proper_edge.status === 'active'
    && !state.quests.a_proper_edge.progress[0];
  const gate = !carryingOut && beforeGate(player.position) ? GATE_START : GATE_END;
  if (Math.hypot(player.position.x - gate.x, player.position.z - gate.z) < 160 || state.quests.first_haul.status === 'completed') {
    markers.push({ kind: 'carry', label: 'The Gate · Portage', left: mapLeft(gate.x), top: mapTop(gate.z),
      bearingText: campBearing(player.position, gate) });
  }
  const carry = carryLead(state, player);
  if (carry) markers.push({
    kind: 'carry', label: carry.label, left: mapLeft(carry.point.x), top: mapTop(carry.point.z),
    bearingText: carry.bearing,
  });
  // Near the divide, label the trailhead on the crew's side of the ridge.
  const ridge = COUNTRY.links.find(link => link.id === 'c-p6');
  if (ridge?.kind === 'portage') {
    for (const [end, label] of [[ridge.path[0], 'Uphill portage to Fishhook'], [ridge.path[ridge.path.length - 1], 'Portage to Button']] as const) {
      if (Math.hypot(player.position.x - end.x, player.position.z - end.z) > 180) continue;
      markers.push({ kind: 'carry', label, left: mapLeft(end.x), top: mapTop(end.z), bearingText: campBearing(player.position, end) });
    }
  }
  // Crewmates who are somewhere else, each at their own place and in their own colour.
  for (const { player } of crewElsewhere(state, playerId)) {
    markers.push({
      kind: 'crew', left: mapLeft(player.position.x), top: mapTop(player.position.z),
      ...crewTag(player), crewIndex: state.players.indexOf(player),
    });
  }
  return {
    id: 'map', paddler: characterOf(player),
    fullChart: map.fullChart,
    areas: areas.map(area => ({
      id: area.id, main: area.main, label: area.label,
      left: mapLeft(area.x), top: mapTop(area.z), width: (area.main ? 280 : 260) / width,
    })),
    // The count names nothing: how many places the crew has found, of how many there are. The map table writes a
    // name on sight, not all at once (Luc's ruling), so it adds only that it is aboard. No water is named: a water
    // gets no name until the lore gives it one (Luc's ruling on names, 2026-11-15).
    summary: `${islands.length} of ${ISLANDS.length} places found${map.fullChart ? ', map table aboard' : ''}`,
    islands,
    markers,
    margin: {
      place: walking ? islands.find((island) => island.islandId === player.islandId)?.name ?? 'On shore' : 'In the canoe',
      conditions: `Day ${time.day} · ${time.clock} · ${weather.name}`,
      weather: weather.kind, night: time.isNight,
    },
    camps: mapCamps(state, playerId),
    marks: mapMarks(state, playerId),
    markHint: MAP_MARK_HINT,
  };
}

/** One pin per island, placed on an actual station. Favour the reader’s own
 * workbench. Packing the last station removes the pin for the entire crew. */
export function mapCamps(state: GameState, playerId: PlayerId = 0): MapCampModel[] {
  if (!state.camp.length) return [];
  const from = playerOf(state, playerId).position;
  const camps: MapCampModel[] = [];
  for (const island of ISLANDS) {
    if (!islandCharted(state, island.id)) continue;
    const gear = state.camp.flatMap(({ islandId, position, owner, station }) =>
      islandId === island.id && position ? [{ ...position, owner, station }] : []);
    if (!gear.length) continue;

    const owners = [...new Set(gear.map((piece) => piece.owner))];
    const mine = gear.filter((piece) => piece.owner === playerId);
    const kit = mine.length ? mine : gear;
    const anchor = kit.find((piece) => piece.station === 'bench') ?? kit[0]!;
    const ownerName = (id: PlayerId) => id === playerId ? 'You' : crewName(state, id);
    camps.push({
      islandId: island.id, name: island.name,
      left: mapLeft(anchor.x), top: mapTop(anchor.z), bearingText: campBearing(from, anchor),
      owners: owners.map((id) => ({
        id, name: ownerName(id),
        stations: gear.filter((piece) => piece.owner === id).map((piece) => CAMP_NAMES[piece.station]).join(', '),
      })),
      pieces: gear.map(({ x, z, station, owner }) => ({
        left: mapLeft(x), top: mapTop(z), label: CAMP_NAMES[station] + ' · ' + ownerName(owner),
      })),
    });
  }
  return camps;
}

/** The line on the map panel that says the chart takes clicks (the master review, finding 4). */
export const MAP_MARK_HINT = 'Click the map to mark a spot for the crew. Click a mark to take it down.';

/** The marks standing, in player order, each named for the one who reads the map: "Your mark", "Sam's mark". */
export function mapMarks(state: GameState, playerId: PlayerId = 0): MapMarkModel[] {
  return standingPings(state).map((ping) => ({
    playerId: ping.playerId,
    label: ping.playerId === playerId ? 'Your mark' : `${crewName(state, ping.playerId)}'s mark`,
    color: pingColour(ping.playerId),
  }));
}

// --- Dialogue --------------------------------------------------------------------

export function buildDialoguePanel(state: GameState, playerId: PlayerId = 0): PanelBody<'dialogue'> | null {
  const dialogue = selectDialogue(state, playerId);
  if (!dialogue) return null;
  return {
    id: 'dialogue',
    speaker: dialogue.name,
    text: dialogue.text,
    options: dialogue.options.map((option) =>
      button(option.text, command({ type: 'choose_dialogue_option', optionIndex: option.index }), true,
        option.offer ? 'Crew perk · ' + perkText(option.offer) : null)),
  };
}
