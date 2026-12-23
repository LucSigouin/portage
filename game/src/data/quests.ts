import type { FlagId, IslandId, ItemAmount, ItemId, NpcId, ObjectiveDefinition, QuestDefinition, QuestId } from './types.ts';
import { NODES } from './nodes.ts';
import { TUNING } from './tuning.ts';

const amount = (itemId: ItemId, count: number): ItemAmount => ({ itemId, count });

/**
 * Call B of the lore (`scratch/map/lore/LORE.md`, the top; the words are BUILD.md sections 4 and 5): a card
 * names a place by Tom's description until that place's name is on the crew's paper map, then by its name. The map's
 * own rule says when (`sim/charted.ts`): a landing, or sight with the map table aboard. So the card and the map never
 * disagree.
 *
 * In a card's words a place is written `{place:<islandId>|<before>|<after>}`, and a water `{water:<water>|<before>|<after>}`.
 * A water has no name of its own on the map, so it is named once any place on it is (`WATER_PLACES`). The quest's
 * `description` and each objective's `text` hold the after form, so anything that reads them raw reads a whole
 * sentence; `QUEST_WORDS` keeps the forms, and `questWords` in `sim/quests.ts` picks between them for a crew.
 */
const PLACE_WORD = /\{(place|water):([a-z_]+)\|([^|{}]*)\|([^|{}]*)\}/g;

/** The waters a card can name, and the places on each whose name on the map names the water too. */
export const WATER_PLACES = {
  whitecap: ['steeple_rock', 'pylon_line', 'scrapyard_bar'],
} as const satisfies Record<string, readonly IslandId[]>;

export type WaterName = keyof typeof WATER_PLACES;

/** Fill a card's place words: `named` says whether a place (or a water) has its name on the map. */
export function fillPlaceWords(words: string, named: (kind: 'place' | 'water', id: string) => boolean): string {
  return words.replace(PLACE_WORD, (_whole, kind: 'place' | 'water', id: string, before: string, after: string) =>
    (named(kind, id) ? after : before));
}

/** Every place word in a card's words, in order. */
export function placeWordsOf(words: string): { kind: 'place' | 'water'; id: string; before: string; after: string }[] {
  return [...words.matchAll(PLACE_WORD)].map((match) => ({
    kind: match[1] as 'place' | 'water', id: match[2]!, before: match[3]!, after: match[4]!,
  }));
}

const afterForm = (words: string): string => fillPlaceWords(words, () => true);

/** A quest's words with their place words kept: the description, then each objective's text, in order. */
export interface QuestWords {
  description: string;
  objectives: string[];
}

export const QUEST_WORDS = {} as Record<QuestId, QuestWords>;

/**
 * A line a quest ends on, shown when it is handed in or done (BUILD.md section 10: "Dad's envelope" ends on "Thirty-one
 * stones. Thirty-two next year."). Quests had no closing words before; Dad's envelope is the first (wave 7).
 */
export const QUEST_CLOSING_LINES: Partial<Record<QuestId, string>> = {
  dads_envelope: 'Thirty-one stones. Thirty-two next year.',
};

/** Keep a quest's forms and return its definition with the after forms, which is what reads raw. */
function withWords(definition: QuestDefinition): QuestDefinition {
  QUEST_WORDS[definition.id] = {
    description: definition.description,
    objectives: definition.objectives.map((objective) => objective.text),
  };
  return {
    ...definition,
    description: afterForm(definition.description),
    objectives: definition.objectives.map((objective) => ({ ...objective, text: afterForm(objective.text) })),
  };
}

function mainQuest(
  order: number,
  id: QuestId,
  name: string,
  description: string,
  objectives: ObjectiveDefinition[],
  rewardItems: ItemAmount[] = [],
  rewardFlags: FlagId[] = [],
): QuestDefinition {
  return withWords({
    id, name, description, iconId: `quest_${id}`, kind: 'main', order, giver: null,
    requiresQuests: [], autoStart: true, autoComplete: true, hiddenUntilProgress: false,
    objectives, rewards: { items: rewardItems, flags: rewardFlags },
  });
}

function sideQuest(
  id: QuestId,
  name: string,
  giver: NpcId | null,
  description: string,
  objectives: ObjectiveDefinition[],
  rewardItems: ItemAmount[],
  requiresQuests: QuestId[] = [],
): QuestDefinition {
  const collection = giver === null;
  return withWords({
    id, name, description, iconId: `quest_${id}`, kind: 'side', order: 0, giver,
    requiresQuests, autoStart: collection, autoComplete: collection, hiddenUntilProgress: collection,
    objectives, rewards: { items: rewardItems, flags: [] },
  });
}

/**
 * Steps that came into a quest after games were saved with it: where they went in. A saved game keeps one count a step,
 * so its row is one short (`fitQuestProgress`, `sim/quests.ts`). Tom came in with wave 7. The four canoe parts came in on
 * Luc's word of 2026-12-21: "building your canoe upgrades and stuff should be main quests and need to do it to carry on".
 */
export const STEPS_ADDED: Partial<Record<QuestId, number>> = {
  a_proper_edge: 0, the_beacon: 2, ribs_and_rails: 4, steady_now: 1, voices: 5, through_the_narrows: 2,
};

/** The main line, in order, south to north (BUILD.md section 4). It is also the tutorial. */
export const MAIN_QUESTS: QuestDefinition[] = [
  mainQuest(1, 'bail_out', 'Bail out',
    'Dad’s canoe has been dry ten years and it is filling. Bail, then get ashore at Tom’s first camp, {place:home_knoll|the lean-to across the bay|First Fire}.',
    [
      { type: 'bail', waterAtMost: TUNING.canoe.firstBailLevel, text: 'Bail the canoe nearly dry' },
      { type: 'land', islandId: 'home_knoll', text: 'Land at {place:home_knoll|the lean-to across the bay|First Fire}' },
    ],
    [amount('berries', 4), amount('clean_water', 2)]),
  mainQuest(2, 'first_haul', 'An edge first',
    'Tom’s first jar says it: everything starts with an edge. Gather what the camp offers and make a knife.',
    [
      { type: 'have_item', itemId: 'driftwood', count: 3, usedIn: 'stone_knife', text: 'Gather driftwood' },
      { type: 'have_item', itemId: 'fiber', count: 4, usedIn: 'stone_knife', text: 'Pull cattail fiber' },
      { type: 'have_tool', toolId: 'stone_knife', text: 'Make a stone knife (2 stones)' },
    ],
    [amount('rope', 1)]),
  mainQuest(3, 'stop_the_leak', 'Stop the leak',
    // Any birch gives bark, so the card names Birch Point as the place thick with birch, not as the only place. BUILD.md
    // section 4 says First Fire has no birch; the data says it has a few (`tests/quest-words.test.ts` holds both facts).
    'Gum from the spruce, bark from any birch. {place:birch_islet|The white point through the narrows|Birch Point} is thick with them. Cook pitch and patch the seams.',
    [
      { type: 'have_item', itemId: 'spruce_gum', count: 4, usedIn: 'pitch', text: 'Scrape spruce gum' },
      { type: 'have_item', itemId: 'birch_bark', count: 3, text: 'Peel birch bark, plenty on {place:birch_islet|the white point|Birch Point}' },
      { type: 'craft', itemIds: ['pitch'], count: 2, text: 'Cook pitch at the campfire' },
      { type: 'hull', tier: 1, text: 'Patch the hull' },
    ],
    [amount('cooked_fish', 1)]),
  mainQuest(4, 'something_to_eat', 'Something to eat',
    'A hot supper and a dry bed would do me good. Forage for roots, boil water, cook a meal and get some sleep.',
    [
      { type: 'have_item', itemId: 'cattail_root', count: 2, text: 'Forage cattail roots' },
      { type: 'craft', itemIds: ['clean_water'], count: 1, text: 'Boil water' },
      { type: 'craft', itemIds: ['roast_roots', 'cooked_fish', 'stew'], count: 1, text: 'Cook a meal' },
      { type: 'sleep', text: 'Sleep at the lean-to' },
    ]),
  mainQuest(5, 'a_proper_edge', 'A proper edge',
    'A beaver dam blocks The Gate. Carry the canoe along the shore trail and launch beyond the dam. Tom left a hatchet head in the chopping block at {place:cabin_roofs|the fallen-in hunt shack up the west shore|Chopping Block}. Give it a handle.',
    [
      { type: 'portage_gate', text: 'Portage around the beaver dam at The Gate' },
      { type: 'have_item', itemId: 'hatchet_head', count: 1, madeInto: { toolId: 'hatchet' }, text: 'Find the hatchet head at {place:cabin_roofs|the hunt shack|Chopping Block}' },
      { type: 'have_tool', toolId: 'hatchet', text: 'Make the hatchet' },
    ]),
  mainQuest(6, 'ribs_and_rails', 'Ribs and rails',
    '{place:the_boathouse|The old depot up the west fork|Pointer Landing} has a pry bar and a saw blade. With planks, the canoe takes new ribs.',
    [
      { type: 'have_tool', toolId: 'pry_bar', text: 'Get a pry bar at {place:the_boathouse|the old depot|Pointer Landing} or make one at a bench' },
      { type: 'have_tool', toolId: 'saw', text: 'Find the saw blade and build the saw' },
      { type: 'have_tool', toolId: 'hammer', text: 'Make a hammer' },
      { type: 'hull', tier: 2, text: 'Rib the hull' },
      { type: 'attachment', attachmentId: 'cargo_rack', text: 'Build the cargo rack' },
    ],
    [amount('nails', 4)]),
  mainQuest(7, 'steady_now', 'Steady now',
    '{water:whitecap|The big lake past the bend|Whitecap Lake} will swamp a bare canoe. Tom crossed with no float. Do not.',
    [
      { type: 'attachment', attachmentId: 'outrigger_port', text: 'Build the port outrigger' },
      { type: 'attachment', attachmentId: 'fishing_rig', text: 'Build the fishing rig' },
      { type: 'enter_region', regionId: 'reach', text: 'Cross into {water:whitecap|the big lake|Whitecap Lake}' },
    ]),
  mainQuest(8, 'the_bellkeeper', 'The bell',
    'Someone keeps a bell at {place:steeple_rock|an outpost dock just west of the bend’s mouth|Bell Dock}. Whoever rings it saw your brother.',
    [
      { type: 'land', islandId: 'steeple_rock', text: 'Land at {place:steeple_rock|the outpost dock|Bell Dock}' },
      { type: 'talk', npcId: 'wren', text: 'Meet Wren' },
      { type: 'have_item', itemId: 'sailcloth', count: 2, madeInto: { attachmentId: 'mast_sail' }, text: 'Sew sailcloth' },
    ]),
  mainQuest(9, 'catch_the_wind', 'Catch the wind',
    'Tom sailed the last mile on his tarp. Step a mast and hang a rudder.',
    [
      { type: 'attachment', attachmentId: 'mast_sail', text: 'Build the mast and sail' },
      { type: 'attachment', attachmentId: 'rudder', text: 'Build the rudder' },
    ]),
  mainQuest(10, 'voices', 'Three clicks',
    'Tink hears three clicks on her set some nights, from the north. A radio aboard would hold them. The only crystal is in {place:scrapyard_bar|the old logging camp’s office|Camp Nine’s office}.',
    [
      { type: 'talk', npcId: 'tink', text: 'Meet Tink {place:scrapyard_bar|at the logging camp on the west shore|at Camp Nine}' },
      { type: 'have_item', itemId: 'copper_coil', count: 1, madeInto: { attachmentId: 'radio' }, text: 'Strip a copper coil' },
      { type: 'have_item', itemId: 'battery', count: 1, madeInto: { attachmentId: 'radio' }, text: 'Find a battery' },
      { type: 'have_item', itemId: 'radio_crystal', count: 1, madeInto: { attachmentId: 'radio' }, text: 'Find the radio crystal in {place:scrapyard_bar|the logging camp’s office|Camp Nine’s office}' },
      { type: 'hull', tier: 3, text: 'Build the long hull' },
      { type: 'attachment', attachmentId: 'firebox', text: 'Build the firebox' },
      { type: 'attachment', attachmentId: 'radio', text: 'Build the radio' },
    ]),
  mainQuest(11, 'through_the_narrows', 'Fast water',
    'Tom ran the fast water with one float. A second float for the standing waves, a lamp for the fog, and a bearing from {place:fire_tower_ridge|the fire tower on the fast lake’s east shore|Tower Landing}.',
    [
      { type: 'attachment', attachmentId: 'outrigger_starboard', text: 'Build the starboard outrigger' },
      { type: 'attachment', attachmentId: 'lantern_mast', text: 'Build the lantern mast' },
      { type: 'attachment', attachmentId: 'canopy', text: 'Build the canopy' },
      { type: 'land', islandId: 'fire_tower_ridge', text: 'Land {place:fire_tower_ridge|below the fire tower|at Tower Landing}' },
      { type: 'have_item', itemId: 'beacon_bearing', count: 1, text: 'Take a bearing from the sighting table' },
    ]),
  // Keep all four progress slots so a crew midway through a saved journey can finish it.
  mainQuest(12, 'the_beacon', 'Bring him home',
    'Tom is somewhere in the fog, keying three clicks at dusk. Stock the canoe, follow the clicks to {place:whistle_rock|the rock they come from|Whistle Rock}, and light Dad’s signal fire at {place:the_beacon|the cairn on the top shore|The Cairn}.',
    [
      { type: 'stock', stockFood: 6, cleanWater: 6, text: 'Stock 6 food that keeps and 6 clean water in the cargo' },
      { type: 'land', islandId: 'whistle_rock', text: '{place:whistle_rock|Follow the clicks to their rock|Land on Whistle Rock}' },
      { type: 'talk', npcId: 'tom', text: 'Find Tom' },
      { type: 'talk', npcId: 'dad', text: 'Light Dad’s signal fire at {place:the_beacon|the cairn|The Cairn}' },
    ],
    [], ['dad_found', 'beacon_lit']),
];

/** The jars standing in the country: 27 since the side lakes' five were placed (wave 7). */
export const JARS_PLACED = NODES.filter((node) => node.typeId === 'message_bottle').length;

const COUNT_WORDS: Record<number, string> = { 22: 'twenty-two', 23: 'twenty-three', 24: 'twenty-four', 25: 'twenty-five', 26: 'twenty-six', 27: 'twenty-seven' };
const countWord = (count: number): string => COUNT_WORDS[count] ?? String(count);

/** The nine side quests kept from before the lore (BUILD.md section 5, "The nine kept"). */
export const SIDE_QUESTS: QuestDefinition[] = [
  sideQuest('odile_windfall', 'Windfall', 'odile',
    'Odile cannot reach the high branches any more. Bring her apples.',
    [{ type: 'deliver', itemId: 'apple', count: 6, text: 'Bring Odile 6 apples' }],
    [amount('seeds', 4), amount('glass_jar', 2)]),
  sideQuest('odile_something_sweet', 'Something sweet', 'odile',
    'Odile’s jars are empty. She would like two filled.',
    [{ type: 'deliver', itemId: 'jam', count: 2, text: 'Bring Odile 2 jars of jam' }],
    [amount('glass_jar', 3), amount('cloth', 2)], ['odile_windfall']),
  sideQuest('odile_garden_afloat', 'A garden afloat', 'odile',
    'Odile wants to know her seeds are growing somewhere. Build the planter.',
    [{ type: 'attachment', attachmentId: 'planter', text: 'Build the planter' }],
    [amount('seeds', 4), amount('dried_apple', 2)], ['odile_windfall']),
  sideQuest('wren_bell_rope', 'The bell rope', 'wren',
    'The bell rope has frayed through. Wren needs four good lengths.',
    [{ type: 'deliver', itemId: 'rope', count: 4, text: 'Bring Wren 4 rope' }],
    [amount('signal_flag', 1), amount('cloth', 3)], ['the_bellkeeper']),
  sideQuest('tink_hot_work', 'Hot work', 'tink',
    'Bring Tink fuel and scrap. She’ll teach you to make twice as much hardware per batch.',
    [
      { type: 'deliver', itemId: 'charcoal', count: 4, text: 'Bring Tink 4 charcoal' },
      { type: 'deliver', itemId: 'scrap_metal', count: 6, text: 'Bring Tink 6 scrap metal' },
    ],
    []),
  sideQuest('tink_heavy_lifting', 'Heavy lifting', 'tink',
    'Tink wants to see a winch that works. Build one and haul something up.',
    [
      { type: 'attachment', attachmentId: 'winch', text: 'Build the winch' },
      { type: 'caches', count: 1, text: 'Haul up a sunk load' },
    ],
    [amount('carved_figurehead', 1), amount('hardware', 2)], ['tink_hot_work']),
  // "Find all twenty-seven", as the lore has it. The count is the jars there are, so the words and the count can never
  // drift apart: 22 until the side lakes' five were placed, 27 since (wave 7).
  sideQuest('ten_bottles', 'Every jar', null,
    `Tom leaves a jar at every fire. Find all ${countWord(JARS_PLACED)}.`,
    [{ type: 'bottles', count: JARS_PLACED, text: 'Find Tom’s jars' }],
    [amount('smoked_fish', 4), amount('steel_cable', 1)]),
  sideQuest('full_rack', 'A full rack', null,
    'A smoker is only earning its keep when every hook is full.',
    [{ type: 'smoke', count: 8, text: 'Smoke 8 fish or apples' }],
    [amount('charcoal', 6), amount('glass_jar', 2)]),
  sideQuest('every_last_one', 'What the lake took', null,
    'Four floats mark four sunk loads. Bring up all of them.',
    [{ type: 'caches', count: 4, text: 'Haul up every sunk load' }],
    [amount('battery', 1), amount('copper_coil', 1), amount('hardware', 4)]),
];

/**
 * Dad's envelope: his five spots, each on a side lake over its carry (BUILD.md section 5, "Six new"). No giver: each
 * starts by itself and stays hidden until its first step is done, as `ten_bottles` does. A spot's reward is its
 * keepsake, found there; the envelope gives smoked fish and ends on its closing line (`QUEST_CLOSING_LINES`). None of
 * them is asked by the main line: the game finishes with every one skipped (`tests/side-lakes.test.ts`).
 */
export const DADS_SPOT_QUESTS: QuestDefinition[] = [
  sideQuest('dads_spot_1', 'Below the dam', null,
    'From Dad’s envelope: “Hourglass, below the dam, first light.”',
    [
      { type: 'land', islandId: 'heron_marsh', text: '{place:heron_marsh|Find the dam on the pond|Land at Trout Dam}' },
      { type: 'have_item', itemId: 'dads_spoon', count: 1, text: 'Find Dad’s spoon' },
    ],
    []),
  sideQuest('dads_spot_2', 'The burn', null,
    'From Dad’s envelope: “Button, the burn. Bring the pail home full.”',
    [
      { type: 'land', islandId: 'blue_burn', text: '{place:blue_burn|Find the old burn|Land at The Blue Burn}' },
      { type: 'have_item', itemId: 'berry_pail', count: 1, text: 'Find Dad’s berry pail' },
    ],
    []),
  sideQuest('dads_spot_3', 'The boom ground', null,
    'From Dad’s envelope: “Sliver, the boom ground, the pike under the logs.”',
    [
      { type: 'land', islandId: 'boom_bay', text: '{place:boom_bay|Find the boom ground|Land at Boom Bay}' },
      { type: 'have_item', itemId: 'chain_link', count: 1, text: 'Find the link Tom left' },
    ],
    []),
  sideQuest('dads_spot_4', 'The yellow plane', null,
    'From Dad’s envelope: “Fishhook, the yellow plane.”',
    [
      { type: 'land', islandId: 'plane_bay', text: '{place:plane_bay|Find the yellow plane|Land at Plane Bay}' },
      { type: 'have_item', itemId: 'pilot_compass', count: 1, text: 'Find the pilot’s compass' },
    ],
    []),
  sideQuest('dads_spot_5', 'The leaning pine', null,
    'From Dad’s envelope: “Rabbit Ears, the leaning pine, you will know.”',
    [
      { type: 'land', islandId: 'leaning_pine', text: '{place:leaning_pine|Find the leaning pine|Land at Leaning Pine}' },
      { type: 'have_item', itemId: 'dads_tin', count: 1, text: 'Find Dad’s tin' },
    ],
    []),
  sideQuest('dads_envelope', 'Dad’s envelope', null,
    'Five spots on the back of an envelope, in Dad’s hand. Tom checked every one.',
    [
      { type: 'have_item', itemId: 'dads_spoon', count: 1, text: 'Dad’s spoon' },
      { type: 'have_item', itemId: 'berry_pail', count: 1, text: 'Dad’s berry pail' },
      { type: 'have_item', itemId: 'chain_link', count: 1, text: 'The boom chain link' },
      { type: 'have_item', itemId: 'pilot_compass', count: 1, text: 'The pilot’s compass' },
      { type: 'have_item', itemId: 'dads_tin', count: 1, text: 'Dad’s tin' },
    ],
    [amount('smoked_fish', 4)]),
];

export const QUEST_LIST: QuestDefinition[] = [...MAIN_QUESTS, ...SIDE_QUESTS, ...DADS_SPOT_QUESTS];

export const QUESTS: Record<QuestId, QuestDefinition> = Object.fromEntries(
  QUEST_LIST.map((definition) => [definition.id, definition]),
) as Record<QuestId, QuestDefinition>;

export const QUEST_IDS: QuestId[] = QUEST_LIST.map((definition) => definition.id);
