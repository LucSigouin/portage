import type {
  AttachmentId, BottleId, IslandId, ItemId, LandmarkKind, LootEntry, LootTable, LootTableId, NodeActionDefinition,
  NodeDefinition, NodeId, NodeTypeDefinition, NodeTypeId, QuestId, ToolId,
} from './types.ts';
import { TUNING } from './tuning.ts';
import { ISLANDS_BY_ID, QUARRY_WINCH, SIGNAL_FIRE_SPOT, spotPosition } from './world.ts';

const entry = (itemId: ItemId, minimum: number, maximum = minimum): LootEntry => ({ itemId, minimum, maximum });
const weighted = (itemId: ItemId, minimum: number, maximum: number, weight: number) => ({ itemId, minimum, maximum, weight });

function table(id: LootTableId, guaranteed: LootEntry[], rolls = 0, pool: LootTable['pool'] = []): LootTable {
  return { id, guaranteed, rolls, pool };
}

const LOOT_TABLE_LIST: LootTable[] = [
  table('driftwood_pile', [entry('driftwood', 3, 4)]),
  table('cattail_stand', [entry('fiber', 3, 4), entry('cattail_root', 1, 2)]),
  table('berry_bush', [entry('berries', 4, 6)]),
  table('apple_tree', [entry('apple', 3, 5)]),
  table('mushroom_log', [entry('mushroom', 2, 3)]),
  table('birch_bark', [entry('birch_bark', 2, 3)]),
  table('spruce_gum', [entry('spruce_gum', 2, 3)]),
  table('spruce_logs', [entry('log', 3)]),
  table('stone_outcrop', [entry('stone', 3, 4)]),
  table('clay_bank', [entry('clay', 3, 4)]),
  table('crate', [entry('nails', 3, 5)], 2, [
    weighted('cloth', 1, 2, 3), weighted('rope', 1, 1, 2), weighted('tin_can', 1, 1, 2),
    weighted('glass_jar', 1, 1, 2), weighted('wire', 1, 2, 2), weighted('scrap_metal', 1, 2, 2),
    weighted('seeds', 1, 2, 1),
  ]),
  table('attic', [entry('cloth', 2, 3), entry('nails', 1, 2)], 2, [
    weighted('glass_jar', 1, 1, 3), weighted('tin_can', 1, 1, 2), weighted('rope', 1, 1, 2),
    weighted('seeds', 1, 2, 2), weighted('wire', 1, 1, 1), weighted('cloth', 1, 1, 2),
  ]),
  table('shed', [entry('rope', 1, 2), entry('glass_jar', 1), entry('scrap_metal', 1, 2)], 2, [
    weighted('nails', 2, 3, 3), weighted('wire', 1, 2, 2), weighted('tin_can', 1, 1, 2), weighted('cloth', 1, 1, 1),
  ]),
  table('junk_heap', [entry('scrap_metal', 2, 3), entry('tin_can', 1)], 2, [
    weighted('wire', 1, 2, 3), weighted('nails', 1, 3, 3), weighted('glass_jar', 1, 1, 2), weighted('cloth', 1, 1, 1),
  ]),
  table('boat_wreck', [entry('scrap_metal', 1, 2), entry('rope', 1, 2), entry('nails', 2, 3)], 1, [
    weighted('cloth', 1, 2, 2), weighted('wire', 1, 1, 2), weighted('tin_can', 1, 1, 1),
  ]),
  table('machinery_motor', [entry('copper_coil', 1), entry('wire', 1, 2)]),
  table('machinery_transformer', [entry('copper_coil', 1), entry('wire', 2, 3)]),
  table('machinery_cable_spool', [entry('steel_cable', 1), entry('wire', 1, 2)]),
  table('machinery_generator', [entry('battery', 1)], 1, [weighted('wire', 1, 2, 2), weighted('scrap_metal', 1, 2, 2)]),
  table('machinery_crusher', [entry('steel_cable', 1), entry('scrap_metal', 2, 3)]),
  // The yellow plane's engine at Plane Bay (BUILD.md section 2): Tink swaps its battery every spring.
  table('machinery_plane_engine', [entry('battery', 1), entry('copper_coil', 1), entry('wire', 1, 2)]),
  table('rain_barrel', [entry('clean_water', 2, 3)]),
  table('garden_bed', [entry('seeds', 2, 3), entry('berries', 2, 3)]),
  table('fishing_spot', [entry('raw_fish', 3)]),
  table('message_bottle', []),
  table('beacon_lamp', []),
  // unique caches
  table('cache_hatchet_head', [entry('hatchet_head', 1), entry('cloth', 2), entry('nails', 2)]),
  table('cache_pry_bar', [entry('pry_bar', 1), entry('rope', 2)]),
  table('cache_saw_blade', [entry('saw_blade', 1), entry('nails', 4)]),
  table('cache_lens', [entry('lens', 1), entry('cloth', 2)]),
  table('cache_lodestone', [entry('lodestone', 1)]),
  table('cache_radio_crystal', [entry('radio_crystal', 1), entry('wire', 2)]),
  table('cache_beacon_bearing', [entry('beacon_bearing', 1)]),
  // Dad's five spots, one keepsake each (BUILD.md section 6).
  table('cache_dads_spoon', [entry('dads_spoon', 1)]),
  table('cache_berry_pail', [entry('berry_pail', 1), entry('glass_jar', 2)]),
  table('cache_chain_link', [entry('chain_link', 1)]),
  table('cache_pilot_compass', [entry('pilot_compass', 1)]),
  table('cache_dads_tin', [entry('dads_tin', 1)]),
  table('wreck_tackle_locker', [entry('steel_cable', 1), entry('hardware', 2), entry('nails', 4)]),
  table('wreck_engine_bay', [entry('battery', 1), entry('copper_coil', 1), entry('wire', 3)]),
  table('wreck_galley', [entry('metal_sheet', 2), entry('glass_jar', 2), entry('jam', 2)]),
  table('wreck_sail_locker', [entry('cloth', 4), entry('rope', 3), entry('hardware', 2)]),
];

export const LOOT_TABLES: Record<LootTableId, LootTable> = Object.fromEntries(
  LOOT_TABLE_LIST.map((definition) => [definition.id, definition]),
);

interface ActionOptions {
  tool?: ToolId;
  attachment?: AttachmentId;
  questGate?: QuestId;
  energyCost?: number;
  /** Refilled by rain, not by the clock (`sim/rainfill.ts`). */
  fillsWithRain?: true;
}

/** An action that comes back after `TUNING.nodes.refillSeconds`, and one that never does. */
const REFILLS = true;
const NEVER = false;
/** Every refilling action's wait, in days: one number for all of them, from the tuning. */
const REFILL_DAYS = TUNING.nodes.refillSeconds / TUNING.time.daySeconds;

function action(
  verb: string,
  seconds: number,
  lootTableId: LootTableId,
  refills: boolean,
  options: ActionOptions = {},
): NodeActionDefinition {
  return {
    verb, seconds, lootTableId, respawnDays: refills ? REFILL_DAYS : null,
    tool: options.tool ?? null,
    attachment: options.attachment ?? null,
    questGate: options.questGate ?? null,
    energyCost: options.energyCost ?? 0,
    ...(options.fillsWithRain ? { fillsWithRain: true as const } : {}),
  };
}

function nodeType(
  id: NodeTypeId,
  name: string,
  description: string,
  actions: NodeActionDefinition[],
  reach: 'foot' | 'canoe' = 'foot',
): NodeTypeDefinition {
  return { id, name, description, iconId: `node_${id}`, reach, actions };
}

const NODE_TYPE_LIST: NodeTypeDefinition[] = [
  nodeType('driftwood_pile', 'Driftwood pile', 'Bleached wood stacked by the spring ice.',
    [action('Gather', 2, 'driftwood_pile', REFILLS)]),
  nodeType('cattail_stand', 'Cattail stand', 'Leaves for cord, roots for the fire.',
    [action('Pull', 3, 'cattail_stand', REFILLS)]),
  nodeType('berry_bush', 'Berry bush', 'Low blueberry scrub on the open rock.',
    [action('Pick', 2.5, 'berry_bush', REFILLS)]),
  nodeType('apple_tree', 'Apple tree', 'An old tree somebody planted, the good fruit high up.',
    [action('Pick', 3, 'apple_tree', REFILLS)]),
  nodeType('mushroom_log', 'Mushroom log', 'A rotting trunk ringed with brown caps.',
    [action('Pick', 2, 'mushroom_log', REFILLS)]),
  nodeType('birch', 'Birch', 'White bark that peels in sheets. Bring a knife.',
    [action('Peel', 3, 'birch_bark', REFILLS, { tool: 'stone_knife' })]),
  nodeType('spruce', 'Spruce', 'Gum by hand. Logs if you have the hatchet out.',
    [
      action('Scrape gum', 2.5, 'spruce_gum', REFILLS),
      action('Chop', 5, 'spruce_logs', REFILLS, { tool: 'hatchet', energyCost: 5 }),
    ]),
  nodeType('stone_outcrop', 'Stone outcrop', 'Frost-split granite. Loose pieces come away by hand.',
    [action('Break', 3, 'stone_outcrop', REFILLS, { energyCost: 2 })]),
  nodeType('clay_bank', 'Clay bank', 'A seam of grey clay exposed in the bank.',
    [action('Dig', 3, 'clay_bank', REFILLS, { energyCost: 2 })]),
  nodeType('crate', 'Crate', 'A supply crate, nailed shut.',
    [action('Pry open', 3, 'crate', REFILLS, { tool: 'pry_bar' })]),
  nodeType('attic', 'Supply loft', 'Cloth and nails kept above the snow on four cedar posts.',
    [action('Search', 4, 'attic', REFILLS)]),
  nodeType('shed', 'Shed', 'Shelves of things someone meant to fix.',
    [action('Search', 4, 'shed', REFILLS)]),
  nodeType('junk_heap', 'Camp dump', 'Stove parts, cans, a bedspring.',
    [action('Pick over', 3, 'junk_heap', REFILLS)]),
  nodeType('boat_wreck', 'Old pointer boat', 'A drive boat rotting on the shore, good for parts.',
    [action('Strip', 4, 'boat_wreck', REFILLS)]),
  nodeType('machinery', 'Machinery', 'Seized solid, but the parts inside are fine.',
    [action('Strip', 5, 'machinery_motor', REFILLS, { tool: 'wrench', energyCost: 3 })]),
  nodeType('rain_barrel', 'Rain barrel', 'Roof water, clean enough to drink.',
    [action('Fill up', 2, 'rain_barrel', REFILLS, { fillsWithRain: true })]),
  nodeType('garden_bed', 'Garden bed', 'A raised bed gone wild.',
    [action('Harvest', 3, 'garden_bed', REFILLS)]),
  nodeType('fishing_spot', 'Fishing spot', 'Rings on the water where perch are feeding.',
    [action('Fish', 8, 'fishing_spot', REFILLS, { tool: 'fishing_rod' })]),
  nodeType('wreck_buoy', 'Float', 'A faded float tied to something heavy below.',
    [action('Haul up', 8, 'wreck_tackle_locker', NEVER, { attachment: 'winch' })], 'canoe'),
  nodeType('message_bottle', 'Jar', 'A jam jar under a flat stone, paper inside.',
    [action('Open', 1, 'message_bottle', NEVER)]),
  nodeType('cache', 'Cache', 'Put away carefully by somebody who meant to come back.',
    [action('Search', 4, 'cache_hatchet_head', NEVER)]),
  nodeType('beacon_lamp', 'Signal fire', 'Dry spruce, laid ready and never lit.',
    [action('Light', 6, 'beacon_lamp', NEVER, { questGate: 'the_beacon' })]),
];

export const NODE_TYPES: Record<NodeTypeId, NodeTypeDefinition> = Object.fromEntries(
  NODE_TYPE_LIST.map((definition) => [definition.id, definition]),
) as Record<NodeTypeId, NodeTypeDefinition>;

interface PlacementOverrides {
  id?: string;
  name?: string;
  description?: string;
  iconId?: string;
  lootTableId?: LootTableId;
  tool?: ToolId | null;
  bottleId?: BottleId;
}

const placed: NodeDefinition[] = [];
const counters: Record<string, number> = {};

function resolve(
  islandId: IslandId,
  typeId: NodeTypeId,
  position: { x: number; z: number },
  overrides: PlacementOverrides,
): void {
  const type = NODE_TYPES[typeId];
  const counterKey = `${islandId}.${typeId}`;
  counters[counterKey] = (counters[counterKey] ?? 0) + 1;
  const actions = type.actions.map((definition, index) => ({
    ...definition,
    lootTableId: index === 0 && overrides.lootTableId ? overrides.lootTableId : definition.lootTableId,
    tool: index === 0 && overrides.tool !== undefined ? overrides.tool : definition.tool,
  }));
  placed.push({
    id: overrides.id ? `${islandId}.${overrides.id}` : `${counterKey}.${counters[counterKey]}`,
    typeId,
    name: overrides.name ?? type.name,
    description: overrides.description ?? type.description,
    iconId: overrides.iconId ?? type.iconId,
    islandId,
    position,
    reach: type.reach,
    actions,
    bottleId: overrides.bottleId ?? null,
  });
}

/** Place a node at an island-local spot (fractions of the island radii). */
function place(islandId: IslandId, typeId: NodeTypeId, along: number, across: number, overrides: PlacementOverrides = {}): void {
  resolve(islandId, typeId, spotPosition(ISLANDS_BY_ID[islandId], { along, across }), overrides);
}

/**
 * Place a node in open water off a place's landing: `out` metres straight out from the landing's water, away from the
 * place's middle, and `across` metres along the shore (to the right, looking out). The landing's water is the one
 * point of a place the lake data promises is afloat, so a buoy follows its place to any seat.
 */
function placeAfloat(islandId: IslandId, typeId: NodeTypeId, out: number, across: number, overrides: PlacementOverrides = {}): void {
  const { center, approach } = ISLANDS_BY_ID[islandId];
  const span = Math.hypot(approach.x - center.x, approach.z - center.z) || 1;
  const outX = (approach.x - center.x) / span;
  const outZ = (approach.z - center.z) / span;
  resolve(islandId, typeId, { x: approach.x + outX * out - outZ * across, z: approach.z + outZ * out + outX * across }, overrides);
}

/**
 * Place a node by a landmark of its place, in the landmark's own frame as the look draws it (`look/world/kit.ts`,
 * `siteAt`): `x` to its right, `z` behind it (its front is -z), metres. So a node stays at the thing drawn for it (the
 * plane's cockpit, the spool under the coffee can) wherever the landmark is turned.
 */
function placeByLandmark(islandId: IslandId, typeId: NodeTypeId, kind: LandmarkKind, x: number, z: number, overrides: PlacementOverrides = {}): void {
  const definition = ISLANDS_BY_ID[islandId];
  const landmark = definition.landmarks.find((entry) => entry.kind === kind);
  if (!landmark) throw new Error(`No ${kind} at ${islandId}`);
  const at = spotPosition(definition, landmark.spot);
  const turn = -(landmark.bearing + definition.rotation);
  resolve(islandId, typeId, { x: at.x + x * Math.cos(turn) + z * Math.sin(turn), z: at.z - x * Math.sin(turn) + z * Math.cos(turn) }, overrides);
}

/**
 * The four floats over sunk loads (`BUILD.md`, section 2b), metres off each one's landing (`placeAfloat`): each in
 * 3 m of water or more, a wreck's open water.
 */
const FLOATS = {
  // Off Pointer Landing's skids, along the shore: 4.1 m of water.
  driveChest: { out: 12, across: 40 },
  // Off Bell Dock: 4.4 m.
  outboard: { out: 10, across: 10 },
  // Off Camp Nine's landing: its shore shelves, so 40 m out for 3.6 m.
  cookCrate: { out: 40, across: 20 },
  // Off Tower Landing, into the top of the Chute: 4.5 m.
  tomsPack: { out: 10, across: -30 },
} as const;

/** Tom's jar at a place: its node is `<place>.bottle`, or `<place>.<jar>` where a place holds more than one. */
const bottle = (islandId: IslandId, along: number, across: number, bottleId: BottleId, id = 'bottle'): void =>
  place(islandId, 'message_bottle', along, across, { id, bottleId });

// --- Calm water: Kettle Lake and Wishbone Lake --------------------------------------
// Each place as `scratch/map/lore/BUILD.md`, section 2, has it. The jars are after the places.

// Fishing spots use the natural bank beyond the island plan. Each rod's
// nodeYaw puts the float over water and leaves the stakes on dry ground.
// The original clearings stay in sim/scatter.ts for existing saves.

// First Fire
place('home_knoll', 'driftwood_pile', 0.11, -1.315);
place('home_knoll', 'driftwood_pile', 0.55, -0.5);
place('home_knoll', 'driftwood_pile', 0.7, 0.2);
place('home_knoll', 'cattail_stand', 0.154, -1.538);
place('home_knoll', 'cattail_stand', -0.225, -1.347);
place('home_knoll', 'stone_outcrop', 0.3, -0.1);
place('home_knoll', 'stone_outcrop', -0.25, 0.1);
place('home_knoll', 'spruce', 0.1, 0.35);
place('home_knoll', 'spruce', -0.2, 0.5);
place('home_knoll', 'spruce', 0.4, 0.5);
place('home_knoll', 'spruce', -0.45, 0.3);
place('home_knoll', 'berry_bush', 0.5, 0.05);
place('home_knoll', 'berry_bush', -0.45, -0.25);
place('home_knoll', 'mushroom_log', 0.0, 0.62);
place('home_knoll', 'clay_bank', 0.75, -0.25);
place('home_knoll', 'rain_barrel', -0.18, -0.3);
place('home_knoll', 'fishing_spot', 0.273, -1.632);


// The scored stump outside the hunt shack, turned with its front door.
placeByLandmark('cabin_roofs', 'cache', 'cabin_roof', 3.9, -3.8, {
  id: 'attic_chest', name: 'Chopping block', lootTableId: 'cache_hatchet_head',
  description: 'A hatchet head sunk in the block, its handle rotted off.',
});
place('cabin_roofs', 'attic', 0.1, 0.25);
place('cabin_roofs', 'attic', 0.35, -0.3);
place('cabin_roofs', 'junk_heap', -0.55, 0.3);
place('cabin_roofs', 'driftwood_pile', 1.075, 0.739);
place('cabin_roofs', 'crate', -0.1, -0.6);
place('cabin_roofs', 'cattail_stand', 1.035, 0.449);
place('cabin_roofs', 'garden_bed', 0.05, -0.15);
place('cabin_roofs', 'rain_barrel', 0.45, 0.05);


// Birch Point
place('birch_islet', 'birch', -0.35, -0.1);
place('birch_islet', 'birch', -0.05, -0.4);
place('birch_islet', 'birch', 0.1, 0.1);
place('birch_islet', 'birch', -0.2, 0.4);
place('birch_islet', 'spruce', 0.45, -0.2);
place('birch_islet', 'spruce', 0.4, 0.35);
place('birch_islet', 'driftwood_pile', -1.063, 0.535);
place('birch_islet', 'berry_bush', 0.15, -0.65);
place('birch_islet', 'mushroom_log', 0.1, 0.6);
place('birch_islet', 'stone_outcrop', 0.65, 0.05);
place('birch_islet', 'cattail_stand', -1.17, 0.359);


// Odile's Clearing
place('orchard_hill', 'apple_tree', -0.3, -0.1);
place('orchard_hill', 'apple_tree', -0.45, 0.15);
place('orchard_hill', 'apple_tree', -0.15, 0.25);
place('orchard_hill', 'apple_tree', -0.05, -0.3);
place('orchard_hill', 'berry_bush', 0.45, -0.2);
place('orchard_hill', 'berry_bush', 0.55, 0.1);
place('orchard_hill', 'garden_bed', 0.25, -0.1);
place('orchard_hill', 'garden_bed', 0.3, 0.08);
place('orchard_hill', 'spruce', -0.6, -0.3);
place('orchard_hill', 'spruce', -0.7, 0.05);
place('orchard_hill', 'spruce', -0.55, 0.45);
place('orchard_hill', 'clay_bank', 0.2, 0.7);
place('orchard_hill', 'cattail_stand', 1.016, 0.745);
place('orchard_hill', 'shed', 0.02, 0.12);
place('orchard_hill', 'driftwood_pile', 1.027, 0.603);


// Pointer Landing: the log drive's old depot.
place('the_boathouse', 'cache', 0.1, -0.1, {
  id: 'tool_rack', name: 'Shed wall', lootTableId: 'cache_pry_bar',
  description: 'One tool still hangs on its nail: a pry bar.',
});
place('the_boathouse', 'cache', 0.3, 0.15, {
  id: 'locker', name: 'Tool chest', lootTableId: 'cache_saw_blade', tool: 'pry_bar',
  description: 'A drive company chest, padlocked. The pry bar will argue with it.',
});
place('the_boathouse', 'crate', -0.25, 0.3);
place('the_boathouse', 'crate', 0.5, -0.25);
place('the_boathouse', 'shed', -0.1, -0.35);
place('the_boathouse', 'boat_wreck', -1.282, 0.447);
place('the_boathouse', 'boat_wreck', -0.965, -0.57);
place('the_boathouse', 'junk_heap', 0.0, 0.55);
place('the_boathouse', 'cattail_stand', -1.08, -0.37);
place('the_boathouse', 'cattail_stand', -0.85, -0.925);
place('the_boathouse', 'driftwood_pile', -1.228, 0.572);
place('the_boathouse', 'driftwood_pile', 0.75, -0.1);
place('the_boathouse', 'fishing_spot', -0.936, -0.73);
place('the_boathouse', 'clay_bank', 0.2, -0.7);

placeAfloat('the_boathouse', 'wreck_buoy', FLOATS.driveChest.out, FLOATS.driveChest.across, {
  name: 'Drive chest float', lootTableId: 'wreck_tackle_locker',
  description: 'Marks the drive company’s tool chest, lost off the skids.',
});

// Trout Dam, on Hourglass Pond over the Hourglass Carry. Two fishing spots below the dam, and Dad's spoon on the cedar.
place('heron_marsh', 'cattail_stand', -1.188, -0.136);
place('heron_marsh', 'cattail_stand', -0.991, 0.601);
place('heron_marsh', 'cattail_stand', -1.219, -0.225);
place('heron_marsh', 'cattail_stand', -1.192, -0.409);
place('heron_marsh', 'cattail_stand', -1.124, 0.152);
place('heron_marsh', 'mushroom_log', -0.1, 0.1);
place('heron_marsh', 'mushroom_log', 0.3, -0.5);
place('heron_marsh', 'berry_bush', -0.15, -0.6);
place('heron_marsh', 'berry_bush', 0.2, 0.15);
place('heron_marsh', 'fishing_spot', -1.207, -0.308);
place('heron_marsh', 'fishing_spot', -1.132, 0.235);
place('heron_marsh', 'clay_bank', 0.7, 0.1);
place('heron_marsh', 'clay_bank', -0.4, 0.6);
place('heron_marsh', 'driftwood_pile', -1.021, 0.263);
place('heron_marsh', 'driftwood_pile', 0.0, -0.3);
place('heron_marsh', 'boat_wreck', -1.182, -0.54);
place('heron_marsh', 'spruce', 0.05, -0.05);
place('heron_marsh', 'spruce', -0.35, 0.3);
place('heron_marsh', 'cache', -0.5, -0.68, {
  id: 'dads_spoon', name: 'Dad’s spoon', lootTableId: 'cache_dads_spoon',
  description: 'A red and white spoon on a cedar twig.',
});

// Supper Rock: a fire ring under a white pine, on the big island's west shore.
place('supper_rock', 'driftwood_pile', 0.446, 0.987);
place('supper_rock', 'stone_outcrop', 0.5, 0.3);
place('supper_rock', 'mushroom_log', -0.35, -0.3);
place('supper_rock', 'berry_bush', 0.3, -0.35);
place('supper_rock', 'spruce', -0.1, -0.55);

// Gull Rock: a bare islet. Its machines and the case went to Camp Nine.
place('silo_twins', 'driftwood_pile', 0.808, 0.383);
place('silo_twins', 'stone_outcrop', -0.2, -0.35);
place('silo_twins', 'fishing_spot', 1.481, -0.809);

// The Blue Burn, on Button Lake: blueberries between the snags, and Dad's pail on the jack pine.
place('blue_burn', 'berry_bush', -0.4, -0.1);
place('blue_burn', 'berry_bush', -0.2, -0.45);
place('blue_burn', 'berry_bush', 0.5, 0.1);
place('blue_burn', 'berry_bush', -0.15, 0.25);
place('blue_burn', 'mushroom_log', 0.45, -0.45);
place('blue_burn', 'driftwood_pile', -0.24, 1.28);
place('blue_burn', 'stone_outcrop', 0.4, 0.45);
place('blue_burn', 'cache', -0.6, -0.4, {
  id: 'berry_pail', name: 'Lard pail', lootTableId: 'cache_berry_pail',
  description: 'A pail hanging from a jack pine, two jars in it.',
});

// --- Open water: Whitecap Lake ------------------------------------------------------

// Bell Dock: the fly-in fishing outpost.
place('steeple_rock', 'attic', 0.0, -0.12, {
  name: 'Outpost storeroom', description: 'Life jackets, spare line, and a great deal of curtain.',
});
place('steeple_rock', 'spruce', -0.5, -0.2);
place('steeple_rock', 'spruce', 0.5, -0.3);
place('steeple_rock', 'stone_outcrop', -0.4, 0.3);
place('steeple_rock', 'stone_outcrop', 0.3, -0.6);
place('steeple_rock', 'berry_bush', 0.55, 0.2);
place('steeple_rock', 'driftwood_pile', -0.161, 1.014);
place('steeple_rock', 'crate', 0.45, 0.55);
place('steeple_rock', 'rain_barrel', -0.15, 0.25);
place('steeple_rock', 'cattail_stand', 0.219, 1.092);

placeAfloat('steeple_rock', 'wreck_buoy', FLOATS.outboard.out, FLOATS.outboard.across, {
  name: 'Outboard float', lootTableId: 'wreck_engine_bay',
  description: 'Marks the outpost’s outboard, lost off the dock.',
});

// Windbound Rock: one pine, split by lightning. The transformer went to Camp Nine, the cable spool to Boom Bay.
place('pylon_line', 'cache', 0.55, 0.15, {
  id: 'struck_rock', name: 'Lightning-struck rock', lootTableId: 'cache_lodestone',
  description: 'A blackened boulder under the split pine. Your knife swings toward it.',
});
place('pylon_line', 'stone_outcrop', 0.3, 0.2);
place('pylon_line', 'stone_outcrop', -0.3, -0.1);
place('pylon_line', 'driftwood_pile', -0.985, -0.254);
place('pylon_line', 'driftwood_pile', -0.2, 0.5);
place('pylon_line', 'fishing_spot', -1.148, 0.361);

// Camp Nine: a logging camp, forty years quiet. It gains Gull Rock's machines and case, Windbound Rock's transformer
// and Last Calm's signal hut, each as a thing a logging camp leaves behind.
place('scrapyard_bar', 'junk_heap', -0.3, 0.1);
place('scrapyard_bar', 'junk_heap', -0.55, -0.2);
place('scrapyard_bar', 'junk_heap', -0.1, -0.45);
place('scrapyard_bar', 'junk_heap', 0.05, 0.45);
place('scrapyard_bar', 'machinery', -0.45, 0.4, {
  name: 'Cook shack generator', lootTableId: 'machinery_generator',
  description: 'A diesel generator behind the cook shack. Tink has not got round to it.',
});
place('scrapyard_bar', 'machinery', -0.7, 0.1, {
  name: 'Jammer winch', lootTableId: 'machinery_cable_spool',
  description: 'The jammer that loaded the trucks. A full drum of cable.',
});
place('scrapyard_bar', 'crate', 0.15, -0.2);
place('scrapyard_bar', 'crate', 0.6, -0.3);
place('scrapyard_bar', 'boat_wreck', 1.18, 0.296);
place('scrapyard_bar', 'clay_bank', 0.7, 0.3);
place('scrapyard_bar', 'driftwood_pile', 1.174, 0.458);
place('scrapyard_bar', 'spruce', -0.2, 0.25, {
  name: 'Lone spruce', description: 'The one tree Tink will not let anybody cut. She says she likes the shade.',
});
place('scrapyard_bar', 'machinery', -0.3, -0.25, {
  name: 'Light plant', lootTableId: 'machinery_motor',
  description: 'The camp’s light plant, still bolted to its skid.',
});
place('scrapyard_bar', 'machinery', 0.0, -0.1, {
  name: 'Crawler tractor', lootTableId: 'machinery_generator',
  description: 'A crawler tractor sunk to its tracks in moss. The battery box is dry.',
});
place('scrapyard_bar', 'cache', -0.38, 0.22, {
  id: 'cruiser_case', name: 'Timber cruiser’s case', lootTableId: 'cache_lens', tool: 'pry_bar',
  description: 'A brass-cornered case on the cook shack shelf, swollen shut.',
});
place('scrapyard_bar', 'machinery', 0.3, -0.45, {
  name: 'Truck on its rims', lootTableId: 'machinery_transformer',
  description: 'A camp truck on four flat tires. Copper in the starter, wire everywhere.',
});
// Where the tote road leaves the camp, on its inland side.
place('scrapyard_bar', 'cache', -0.82, -0.05, {
  id: 'camp_office', name: 'Camp office', lootTableId: 'cache_radio_crystal', tool: 'pry_bar',
  description: 'The camp office. Its door is rusted shut, and its dead radio set is inside.',
});
placeAfloat('scrapyard_bar', 'wreck_buoy', FLOATS.cookCrate.out, FLOATS.cookCrate.across, {
  name: 'Cook’s crate float', lootTableId: 'wreck_galley',
  description: 'Marks a cook’s crate that went in off the landing, pantry and all.',
});

// Last Calm: a flat rock on the Draw, the last water one float holds.
place('truss_bridge', 'driftwood_pile', 0.949, 1.118);
place('truss_bridge', 'stone_outcrop', -0.2, 0.3);
place('truss_bridge', 'spruce', 0.2, -0.1);
place('truss_bridge', 'spruce', -0.15, -0.4);

// Boom Bay, on Sliver Lake: the boom ground. The spool gives the cable a winch needs; the chain link is on its can.
// The spool is drawn 4 m right of the timbers' middle and 4.6 m behind (`look/world/wilds.ts`, `boom_logs`): the cable
// at one end of it, the can at the other.
placeByLandmark('boom_bay', 'machinery', 'boom_logs', 5.8, 4.6, {
  name: 'Boom cable spool', lootTableId: 'machinery_cable_spool',
  description: 'Half a mile of drive cable, sunk in the gravel.',
});
placeByLandmark('boom_bay', 'cache', 'boom_logs', 2.2, 4.6, {
  id: 'chain_link', name: 'Coffee can', lootTableId: 'cache_chain_link',
  description: 'A can on the cable spool, a link of chain on its lid.',
});
place('boom_bay', 'driftwood_pile', -0.55, 0.45);
place('boom_bay', 'driftwood_pile', 0.6, 0.4);
place('boom_bay', 'stone_outcrop', -0.35, -0.4);
place('boom_bay', 'fishing_spot', -0.269, 2.174);

// --- Fast water: Quickwater -----------------------------------------------------------

// Drying Rocks: bare granite and a drying rack. No camp.
place('dam_crest', 'driftwood_pile', -1.12, 1.135);
place('dam_crest', 'stone_outcrop', -0.2, -0.1);
place('dam_crest', 'berry_bush', 0.2, 0.15);
place('dam_crest', 'spruce', 0.45, -0.1);

// Otter Rock: a tiny islet, deep water all round. Two fishing spots.
place('otter_rock', 'fishing_spot', -0.869, 0.972);
place('otter_rock', 'fishing_spot', 0.502, 1.103);
place('otter_rock', 'driftwood_pile', 0.492, 0.742);

// The Diggings: a prospector's pit under a cliff.
place('quarry_face', 'stone_outcrop', -0.5, 0.0);
place('quarry_face', 'stone_outcrop', -0.2, 0.1);
place('quarry_face', 'stone_outcrop', 0.1, -0.1);
place('quarry_face', 'stone_outcrop', 0.4, 0.1);
// A step inland of the fishing spot: on the quarry's plan of 45 by 38 the two stood 2.94 m apart at 0.75, -0.15,
// under the 3 m that tells two spots apart (the old island was longer).
place('quarry_face', 'clay_bank', 0.72, -0.12);
place('quarry_face', 'clay_bank', 0.7, 0.25);
placeByLandmark('quarry_face', 'machinery', 'quarry_cut', QUARRY_WINCH.x, QUARRY_WINCH.z, {
  name: 'Prospector’s hoist', lootTableId: 'machinery_crusher',
  description: 'A rusted hoist over the pit, its cable still rigged.',
});
place('quarry_face', 'shed', 0.3, -0.05);
place('quarry_face', 'spruce', -0.35, -0.1);
place('quarry_face', 'spruce', -0.65, 0.1);
place('quarry_face', 'spruce', 0.0, 0.15);
place('quarry_face', 'fishing_spot', 2.286, -0.394);


// Tower Landing: a fire tower on the ridge, and a ranger's hut.
place('fire_tower_ridge', 'cache', 0.05, 0.0, {
  id: 'lookout', name: 'Sighting table', lootTableId: 'cache_beacon_bearing',
  description: 'The table at the top of the ladder, its brass ring still turning. Line it up on the grey lid to the north-west.',
});
place('fire_tower_ridge', 'spruce', -0.3, 0.1);
place('fire_tower_ridge', 'spruce', -0.15, -0.15);
place('fire_tower_ridge', 'spruce', 0.25, 0.12);
place('fire_tower_ridge', 'spruce', 0.45, -0.1);
place('fire_tower_ridge', 'spruce', 0.6, 0.1);
place('fire_tower_ridge', 'berry_bush', -0.65, 0.15);
place('fire_tower_ridge', 'berry_bush', -0.4, -0.2);
// Beyond the first switchback, leaving the flat beside the sign free for camp.
place('fire_tower_ridge', 'mushroom_log', -0.992, -0.706);
place('fire_tower_ridge', 'mushroom_log', 0.3, -0.15);
place('fire_tower_ridge', 'rain_barrel', -0.1, 0.1);
place('fire_tower_ridge', 'shed', 0.12, 0.14);
place('fire_tower_ridge', 'fishing_spot', -2.044, -0.234);

placeAfloat('fire_tower_ridge', 'wreck_buoy', FLOATS.tomsPack.out, FLOATS.tomsPack.across, {
  name: 'Tom’s pack float', lootTableId: 'wreck_sail_locker',
  description: 'Tom’s throw-line float. His big pack is under it, in the fast water.',
});

// Plane Bay, on Fishhook Lake: the yellow plane in the reeds. The engine gives a battery and a coil to a wrench;
// the compass is on the pilot's seat.
// The engine under the cowl at the nose (-z), the cockpit at the cabin's right-hand door (`look/world/wilds.ts`).
placeByLandmark('plane_bay', 'machinery', 'bush_plane', 0.2, -6, {
  name: 'The plane’s engine', lootTableId: 'machinery_plane_engine',
  description: 'A radial engine, nose down in the reeds. Tink swaps its battery every spring.',
});
placeByLandmark('plane_bay', 'cache', 'bush_plane', 1.6, -2, {
  id: 'pilot_compass', name: 'Cockpit', lootTableId: 'cache_pilot_compass',
  description: 'The pilot’s seat. A brass compass lies on it.',
});
place('plane_bay', 'cattail_stand', 0.289, 1.106);
place('plane_bay', 'cattail_stand', -0.184, 1.404);
place('plane_bay', 'mushroom_log', 0.35, -0.4);
place('plane_bay', 'driftwood_pile', -0.381, 1.262);

// --- Fog: Hush Lake --------------------------------------------------------------------

// Fogbound: a gravel landing at the end of the east arm.
place('fogbound', 'driftwood_pile', 0.499, 0.943);
place('fogbound', 'stone_outcrop', -0.4, 0.3);
place('fogbound', 'spruce', 0.1, -0.4);
place('fogbound', 'cattail_stand', -0.443, 1.372);

// Wolf Sand: the only sand beach on the chain.
place('wolf_sand', 'driftwood_pile', -0.362, 1.397);
place('wolf_sand', 'cattail_stand', 0.272, 1.311);
place('wolf_sand', 'mushroom_log', 0.4, -0.3);
place('wolf_sand', 'spruce', -0.3, -0.4);
place('wolf_sand', 'spruce', 0.1, -0.6);

// Leaning Pine, on Rabbit Ears: Dad's tin under the roots of the pine that leans over the tarn.
// Among the bared roots on the bank side (the pine leans out the other way).
placeByLandmark('leaning_pine', 'cache', 'leaning_pine', 1.2, 1.8, {
  id: 'dads_tin', name: 'Tobacco tin', lootTableId: 'cache_dads_tin',
  description: 'Under the roots of the leaning pine.',
});
place('leaning_pine', 'berry_bush', -0.45, 0.1);
place('leaning_pine', 'mushroom_log', -0.2, -0.45);
place('leaning_pine', 'stone_outcrop', 0.45, -0.2);

// Dad's Lean-To: the last camp, on the ridge below the cairn.
place('dads_lean_to', 'spruce', -0.3, 0.4);
place('dads_lean_to', 'stone_outcrop', 0.2, 0.2);
place('dads_lean_to', 'berry_bush', -0.2, 0.62);
place('dads_lean_to', 'mushroom_log', 0.262, 0.396);
place('dads_lean_to', 'driftwood_pile', 0.29, 1.707);

// The Cairn: Dad's signal wood, laid ready by the cairn.
place('the_beacon', 'beacon_lamp', SIGNAL_FIRE_SPOT.along, SIGNAL_FIRE_SPOT.across, { id: 'lamp' });

// Whistle Rock: nothing to gather. The fishing line is Tom's.

// --- Tom's jars (`BUILD.md`, section 7) ------------------------------------------------
// All 27, one at each place and three on Whistle Rock: by the fire ring at a camp (6.5 m out, so
// standing anywhere 3 m round the fire still offers "Cook at the fire", and 5.5 m clear of the camp's bench and beds),
// else 7 m above the landing on the walk up from the canoe, and at The Cairn by the cairn ("Jar is on the cairn", jar
// 23). Each probed on this tree: dry ground, 3.5 m from any other spot, a 1 m body clear of every solid and footprint,
// off the docks, the pit, the dam and the beds, walkable from the landing. The five that waited for the carries came
// with their places in wave 7: 6 Supper Rock, 8 The Blue Burn, 13 Boom Bay, 18 Plane Bay, 21 Leaning Pine.
// `tests/data.test.ts` holds each jar to its note's place.
// On the lean-to side of the track. The walker can read it from the
// middle of the path without the pack or the back of a hat hiding it.
bottle('home_knoll', 0.018, -0.64, 'bottle_01');
bottle('birch_islet', -0.805, 0.08, 'bottle_02'); // Birch Point, by the fire
bottle('cabin_roofs', 1.01, 0.11, 'bottle_03'); // Chopping Block, above the landing
bottle('the_boathouse', -1.08, 0, 'bottle_04'); // Pointer Landing, above the landing
bottle('heron_marsh', -1.05, 0, 'bottle_05'); // Trout Dam, above the landing
bottle('supper_rock', 0.05, 0.62, 'bottle_06'); // Supper Rock, by the fire
bottle('silo_twins', 1.02, 0, 'bottle_07'); // Gull Rock, above the landing
bottle('blue_burn', 0, 1.3, 'bottle_08'); // The Blue Burn, above the landing
bottle('orchard_hill', 0.38, 0.36, 'bottle_09'); // Odile's Clearing, by the fire
bottle('steeple_rock', 0.08, 0.59, 'bottle_10'); // Bell Dock, by the fire
bottle('pylon_line', -0.98, 0, 'bottle_11'); // Windbound Rock, above the landing
bottle('scrapyard_bar', 0.43, 0.04, 'bottle_12'); // Camp Nine, by the forge's fire
bottle('boom_bay', 0, 1.3, 'bottle_13'); // Boom Bay, on the bar above the landing
bottle('truss_bridge', 0, 1.06, 'bottle_14'); // Last Calm, above the landing
bottle('dam_crest', -1.08, 0, 'bottle_15'); // Drying Rocks, above the landing
bottle('otter_rock', 0, 1.1, 'bottle_16'); // Otter Rock, above the landing
bottle('quarry_face', 1.91, 0, 'bottle_17'); // The Diggings, above the landing
bottle('plane_bay', 0, 1.2, 'bottle_18'); // Plane Bay, above the landing
bottle('fire_tower_ridge', -0.544, 0.106, 'bottle_19'); // Tower Landing, on level ground by the last bend, 4.6 m from the fire
bottle('fogbound', 0, 1, 'bottle_20'); // Fogbound, above the landing
bottle('leaning_pine', 0, 1.2, 'bottle_21'); // Leaning Pine, above the landing
bottle('wolf_sand', 0, 1.21, 'bottle_22'); // Wolf Sand, above the landing
bottle('dads_lean_to', 0.01, 0.67, 'bottle_23'); // Dad's Lean-To, by the fire
bottle('the_beacon', 0.15, -0.04, 'bottle_24'); // The Cairn, at the cairn's foot
bottle('whistle_rock', 0, 1.07, 'bottle_25'); // Whistle Rock, above the landing, three in a row
bottle('whistle_rock', -0.29, 1.07, 'bottle_26', 'bottle_26');
bottle('whistle_rock', 0.29, 1.07, 'bottle_27', 'bottle_27');

/** Every placed scavenge node in the valley. */
export const NODES: NodeDefinition[] = placed;

/**
 * The wild trees and stones (Luc's bugfix list, round 2: "Any tree/collectable on island should be able to
 * count/usable"): each kind and what F does at one. A kind gives what its scavenge spot gives, with the same words,
 * tools and refill. Where they stand is the scatter's (`sim/scatter.ts`) and the crags of the look's dressing
 * (`sim/solids.ts`); `sim/gathering.ts` turns each into a spot with its own id, kept in the state only once used.
 *
 * Left as scenery, on purpose: scrub (no berries drawn on it; free food everywhere would end hunger), reeds and
 * sedge (they stand at or in the water, hundreds a shore, and would take F from the canoe; the cattail stands give
 * fibre), skerries and drowned snags (in the water, out of reach on foot), and the great pine over Home Knoll's camp
 * (the knoll's landmark).
 */
export type WildKind = 'spruce' | 'pine' | 'birch' | 'boulder' | 'crag';

export interface WildKindDefinition {
  /** The spot kind it works like: its sound and icon. */
  typeId: NodeTypeId;
  name: string;
  description: string;
  actions: NodeActionDefinition[];
}

export const WILD_KINDS: Record<WildKind, WildKindDefinition> = {
  spruce: { typeId: 'spruce', name: 'Spruce', description: NODE_TYPES.spruce.description, actions: NODE_TYPES.spruce.actions },
  // The game's gum is spruce gum: a pine gives its logs alone.
  pine: {
    typeId: 'spruce', name: 'Pine', description: 'Straight grain, no gum worth scraping. Logs if you have the hatchet out.',
    actions: NODE_TYPES.spruce.actions.filter((definition) => definition.tool === 'hatchet'),
  },
  birch: { typeId: 'birch', name: 'Birch', description: NODE_TYPES.birch.description, actions: NODE_TYPES.birch.actions },
  boulder: {
    typeId: 'stone_outcrop', name: 'Boulder', description: 'A frost-split boulder at the water. Loose pieces come away by hand.',
    actions: NODE_TYPES.stone_outcrop.actions,
  },
  crag: {
    typeId: 'stone_outcrop', name: 'Crag', description: 'Broken granite on the high ground. Loose pieces come away by hand.',
    actions: NODE_TYPES.stone_outcrop.actions,
  },
};

const PLACED_BY_ID: Record<string, NodeDefinition> = Object.fromEntries(
  placed.map((definition) => [definition.id, definition]),
);

/** Finds a wild tree or stone by id. The rules hand it over (`sim/gathering.ts`): the data never imports the rules. */
let findWild: ((nodeId: NodeId) => NodeDefinition | undefined) | null = null;

export function resolveWildNodesWith(finder: (nodeId: NodeId) => NodeDefinition | undefined): void {
  findWild = finder;
}

/**
 * Every spot by id: the placed ones, and the wild trees and stones too, found when asked, so the screen, the sound
 * and the toasts name a used tree like any spot. Listing it (`Object.keys`, `Object.values`) gives the placed ones.
 */
export const NODES_BY_ID: Record<string, NodeDefinition> = new Proxy(PLACED_BY_ID, {
  get(target, key, receiver) {
    if (typeof key === 'string' && !Object.hasOwn(target, key) && findWild) {
      const wild = findWild(key);
      if (wild) return wild;
    }
    return Reflect.get(target, key, receiver);
  },
  has(target, key) {
    return Reflect.has(target, key) || (typeof key === 'string' && findWild !== null && findWild(key) !== undefined);
  },
});

export const NODES_BY_ISLAND: Record<IslandId, NodeDefinition[]> = Object.fromEntries(
  Object.keys(ISLANDS_BY_ID).map((islandId) => [islandId, placed.filter((definition) => definition.islandId === islandId)]),
) as Record<IslandId, NodeDefinition[]>;

/** Node ids the quests and the bot refer to by name. */
export const NODE_IDS = {
  quarryHoist: 'quarry_face.machinery.1',
  atticChest: 'cabin_roofs.attic_chest',
  toolRack: 'the_boathouse.tool_rack',
  locker: 'the_boathouse.locker',
  surveyorCase: 'scrapyard_bar.cruiser_case',
  struckRock: 'pylon_line.struck_rock',
  signalHut: 'scrapyard_bar.camp_office',
  lookout: 'fire_tower_ridge.lookout',
  beaconLamp: 'the_beacon.lamp',
} as const;
