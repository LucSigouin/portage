/**
 * The bench's `list()`: everything that can be asked for, read from the game's own tables. Nothing here is a
 * hand-kept copy of a table: a place, item, quest or animal added to the game shows up here by itself.
 *
 * Two lists are written here because the game keeps no table of them: the cards that stand over the play without
 * being panels (`CARDS`), and the scenes (`scenes.ts`). Each says so where it is written.
 */
import {
  ATTACHMENTS, ATTACHMENT_IDS, BOTTLE_IDS, CAST, CHARACTER_IDS, HULL_TIERS, ISLANDS, ITEMS, ITEM_IDS, LOOT_TABLES, MAIN_QUESTS,
  NODES, NODE_TYPES, NPCS, NPC_IDS, PLACES, QUESTS, QUEST_LIST, RECIPES, RECIPE_IDS, REGIONS, STATIONS, TOOL_IDS, WEATHER, WEATHER_KINDS,
} from '../data/index.ts';
import type { NodeTypeId } from '../data/index.ts';
import type { QuestId, StationId } from '../data/index.ts';
import { COUNTRY } from '../data/country.ts';
import { PANEL_RULES, SETTINGS_TABS } from '../client/panels.ts';
import type { PanelId } from '../client/panels.ts';
import { ANIMAL_KINDS } from '../look/animals/habits.ts';
import { SCENE_NAMES } from './scenes.ts';

/**
 * The screens a player can meet that are no panel of `PANEL_RULES` (the game keeps no table of these, so they are
 * written here): the lobby and the plain play view, and the cards that stand over the play.
 */
export const CARDS = [
  'lobby', 'play', 'trip_plan', 'arrival', 'jar_card', 'built_view', 'vote', 'ending',
] as const;
export type CardId = typeof CARDS[number];

/** Panels opened by the rules or by the session, never by a menu line: `open()` reaches them the way play does. */
const PANEL_SCREENS = Object.keys(PANEL_RULES) as PanelId[];

/** Every screen `open()` takes: each panel, the settings tabs and each survivor's conversation, and the cards. */
export function screenIds(): string[] {
  const screens: string[] = [];
  for (const panel of PANEL_SCREENS) {
    if (panel === 'dialogue') for (const npcId of NPC_IDS) screens.push(`dialogue:${npcId}`);
    else if (panel === 'settings') {
      screens.push('settings');
      for (const tab of SETTINGS_TABS) screens.push(`settings:${tab}`);
    } else screens.push(panel);
  }
  // Each of Tom's jars on its own card, as the finder reads it (`jar_card` alone: the first jar not yet found).
  return [...screens, ...CARDS, ...BOTTLE_IDS.map((jarId) => `jar_card:${jarId}`)];
}

/** The carries (portage trails) of the country, from its links: `goto:<id>` carries the canoe along one. */
export function carryIds(): string[] {
  return COUNTRY.links.filter((link) => link.kind === 'portage').map((link) => link.id);
}

/**
 * What lies on the ground to be taken: one node of each kind the world holds (`NODE_TYPES`), the first of its kind
 * in `NODES`. The game draws no dropped stack (a drop is gone, `sim/takeback.ts`), so these are the items' shapes on
 * the ground.
 */
export function groundThings(): { type: NodeTypeId; name: string; node: string; island: string; gives: string[] }[] {
  const things: { type: NodeTypeId; name: string; node: string; island: string; gives: string[] }[] = [];
  for (const type of Object.keys(NODE_TYPES) as NodeTypeId[]) {
    const node = NODES.find((entry) => entry.typeId === type);
    if (!node) continue;
    const gives = [...new Set(node.actions.flatMap((action) => {
      const table = LOOT_TABLES[action.lootTableId];
      return table ? [...table.guaranteed, ...table.pool].map((entry) => entry.itemId) : [];
    }))];
    things.push({ type, name: node.name, node: node.id, island: node.islandId, gives });
  }
  return things;
}

/** A quest's steps: 0 is the moment it is given, `n` (its objective count) the moment it is done. */
export function questSteps(questId: QuestId): number {
  return QUESTS[questId].objectives.length;
}

export interface BenchList {
  places: { id: string; name: string; kind: 'island' | 'landmark'; region: string }[];
  lakes: { id: string; kind: string; region: string }[];
  regions: { id: string; name: string }[];
  items: { id: string; name: string; category: string }[];
  recipes: { id: string; name: string; station: StationId }[];
  stations: { id: StationId; name: string }[];
  canoeParts: { hulls: { tier: number; id: string; name: string }[]; attachments: { id: string; name: string; minimumHullTier: number }[] };
  animals: string[];
  /** `hidden`: the quest starts by itself with the game and shows in the log only from its first progress. */
  quests: { id: QuestId; name: string; kind: 'main' | 'side'; order: number; giver: string | null; hidden: boolean; steps: { step: number; text: string }[] }[];
  screens: string[];
  weathers: string[];
  characters: { id: string; name: string }[];
  /** The portage trails: `goto:<id>` carries the canoe along one. */
  carries: { id: string; from: string; to: string }[];
  /** The tools, each drawn in the hand when held (`hold:<id>`). */
  tools: { id: string; name: string }[];
  /** One node of each kind lying in the world: the items' shapes on the ground (`goto:<node>`). */
  ground: ReturnType<typeof groundThings>;
  survivors: { id: string; name: string; place: string }[];
  jars: string[];
  hours: number[];
  scenes: string[];
  /** What the game does not have, so no verb pretends to. */
  missing: string[];
}

/** Everything that can be asked for. Ids are the game's own. */
export function list(): BenchList {
  const regionName = (id: string): string => REGIONS.find((region) => region.id === id)?.name ?? id;
  return {
    places: PLACES.map((place) => {
      const island = ISLANDS.find((entry) => entry.id === place.islandId);
      return { id: place.kind === 'island' ? place.islandId : place.id, name: place.name, kind: place.kind, region: regionName(island?.regionId ?? '') };
    }),
    lakes: COUNTRY.waters.map((water) => ({ id: water.id, kind: water.kind, region: regionName(water.regionId) })),
    regions: REGIONS.map((region) => ({ id: region.id, name: region.name })),
    items: ITEM_IDS.map((id) => ({ id, name: ITEMS[id].name, category: ITEMS[id].category })),
    recipes: RECIPE_IDS.map((id) => ({ id, name: RECIPES[id].name, station: RECIPES[id].station })),
    stations: (Object.keys(STATIONS) as StationId[]).map((id) => ({ id, name: STATIONS[id].name })),
    canoeParts: {
      hulls: HULL_TIERS.map((hull) => ({ tier: hull.tier, id: hull.id, name: hull.name })),
      attachments: ATTACHMENT_IDS.map((id) => ({ id, name: ATTACHMENTS[id].name, minimumHullTier: ATTACHMENTS[id].minimumHullTier })),
    },
    animals: [...ANIMAL_KINDS],
    quests: [...MAIN_QUESTS, ...QUEST_LIST.filter((quest) => quest.kind !== 'main')].map((quest) => ({
      id: quest.id, name: quest.name, kind: quest.kind, order: quest.order, giver: quest.giver, hidden: Boolean(quest.hiddenUntilProgress),
      steps: [
        { step: 0, text: 'given' },
        ...quest.objectives.map((objective, index) => ({ step: index + 1, text: `done: ${objective.text}` })),
      ],
    })),
    screens: screenIds(),
    weathers: [...WEATHER_KINDS],
    characters: CHARACTER_IDS.map((id) => ({ id, name: CAST[id].name })),
    carries: COUNTRY.links.flatMap((link) => (link.kind === 'portage' ? [{ id: link.id, from: link.from, to: link.to }] : [])),
    tools: TOOL_IDS.map((id) => ({ id, name: ITEMS[id].name })),
    ground: groundThings(),
    survivors: NPC_IDS.map((id) => ({ id, name: NPCS[id].name, place: NPCS[id].islandId })),
    jars: [...BOTTLE_IDS],
    hours: Array.from({ length: 24 }, (_, hour) => hour),
    scenes: [...SCENE_NAMES],
    missing: [
      'season: the game has no seasons',
      `weather names come from WEATHER (${WEATHER_KINDS.map((kind) => WEATHER[kind].name).join(', ')}); no other kinds exist`,
      'lakes have no names in the game\'s tables: they are listed by their water id in data/country.ts',
      'animals live in the look only (look/animals), at fixed homes: spawn() takes you to one, it does not make one',
    ],
  };
}

/** Each place id `goto()` takes: the islands, then the landmarks that are places of their own (`data/places.ts`). */
export function placeIds(): string[] {
  return PLACES.map((place) => (place.kind === 'island' ? place.islandId : place.id));
}
