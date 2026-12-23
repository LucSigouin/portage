/**
 * The lore's words, wave 6 (`scratch/map/lore/BUILD.md` sections 4, 5, 6, 8, 9 and 10):
 *
 * - every main card in both forms, as written, and each place word true to its place;
 * - a card reads Tom's description of a place until the crew's map names it, then its name (call B), so the card and
 *   the map never disagree; a water is named once any place on it is;
 * - the radio marks only where the three clicks come from, Whistle Rock;
 * - a quest can close on a line (the mechanism: "Dad's envelope" is the first to use it, later);
 * - and not one word of the flooded world is left in what a player reads from the data or the screens' models.
 */
import { describe, expect, it } from 'vitest';
import { CAST, CHARACTER_IDS } from '../src/data/cast.ts';
import { ATTACHMENTS, HULL_TIERS } from '../src/data/canoe.ts';
import { BOTTLES, DADS_LINE, TRIP_PLAN } from '../src/data/bottles.ts';
import { NPCS } from '../src/data/dialogue.ts';
import { ITEMS, STATIONS } from '../src/data/items.ts';
import { NODES, NODE_TYPES } from '../src/data/nodes.ts';
import { PLACES } from '../src/data/places.ts';
import {
  JARS_PLACED, MAIN_QUESTS, QUESTS, QUEST_CLOSING_LINES, QUEST_LIST, QUEST_WORDS, WATER_PLACES, placeWordsOf,
} from '../src/data/quests.ts';
import { RECIPES } from '../src/data/recipes.ts';
import type { IslandId, QuestId } from '../src/data/types.ts';
import { ISLANDS, ISLANDS_BY_ID, REGIONS } from '../src/data/world.ts';
import { questCardText, questCompleteText } from '../src/client/viewmodels/questwords.ts';
import { toastForEvent } from '../src/client/viewmodels/toasts.ts';
import { questWords, selectMap, selectQuestLog } from '../src/sim/index.ts';
import { build, floatCanoeAt, newGame, run, standOn } from './support.ts';

// The project has no Node type definitions, so the file reader is loaded by name at run time.
const fileSystemModule = 'node:fs';
const { readFileSync } = await import(/* @vite-ignore */ fileSystemModule) as { readFileSync: (path: URL, encoding: 'utf8') => string };

/** BUILD.md section 4: name, then the card before its place is named and after. One form where the card names none. */
const MAIN_CARDS: Record<string, [string, string, string]> = {
  bail_out: ['Bail out',
    'Dad’s canoe has been dry ten years and it is filling. Bail, then get ashore at Tom’s first camp, the lean-to across the bay.',
    'Dad’s canoe has been dry ten years and it is filling. Bail, then get ashore at Tom’s first camp, First Fire.'],
  first_haul: ['An edge first',
    'Tom’s first jar says it: everything starts with an edge. Gather what the camp offers and make a knife.',
    'Tom’s first jar says it: everything starts with an edge. Gather what the camp offers and make a knife.'],
  stop_the_leak: ['Stop the leak',
    'Gum from the spruce, bark from any birch. The white point through the narrows is thick with them. Cook pitch and patch the seams.',
    'Gum from the spruce, bark from any birch. Birch Point is thick with them. Cook pitch and patch the seams.'],
  something_to_eat: ['Something to eat',
    'A hot supper and a dry bed would do me good. Forage for roots, boil water, cook a meal and get some sleep.',
    'A hot supper and a dry bed would do me good. Forage for roots, boil water, cook a meal and get some sleep.'],
  a_proper_edge: ['A proper edge',
    'A beaver dam blocks The Gate. Carry the canoe along the shore trail and launch beyond the dam. Tom left a hatchet head in the chopping block at the fallen-in hunt shack up the west shore. Give it a handle.',
    'A beaver dam blocks The Gate. Carry the canoe along the shore trail and launch beyond the dam. Tom left a hatchet head in the chopping block at Chopping Block. Give it a handle.'],
  ribs_and_rails: ['Ribs and rails',
    'The old depot up the west fork has a pry bar and a saw blade. With planks, the canoe takes new ribs.',
    'Pointer Landing has a pry bar and a saw blade. With planks, the canoe takes new ribs.'],
  steady_now: ['Steady now',
    'The big lake past the bend will swamp a bare canoe. Tom crossed with no float. Do not.',
    'Whitecap Lake will swamp a bare canoe. Tom crossed with no float. Do not.'],
  the_bellkeeper: ['The bell',
    'Someone keeps a bell at an outpost dock just west of the bend’s mouth. Whoever rings it saw your brother.',
    'Someone keeps a bell at Bell Dock. Whoever rings it saw your brother.'],
  catch_the_wind: ['Catch the wind',
    'Tom sailed the last mile on his tarp. Step a mast and hang a rudder.',
    'Tom sailed the last mile on his tarp. Step a mast and hang a rudder.'],
  voices: ['Three clicks',
    'Tink hears three clicks on her set some nights, from the north. A radio aboard would hold them. The only crystal is in the old logging camp’s office.',
    'Tink hears three clicks on her set some nights, from the north. A radio aboard would hold them. The only crystal is in Camp Nine’s office.'],
  through_the_narrows: ['Fast water',
    'Tom ran the fast water with one float. A second float for the standing waves, a lamp for the fog, and a bearing from the fire tower on the fast lake’s east shore.',
    'Tom ran the fast water with one float. A second float for the standing waves, a lamp for the fog, and a bearing from Tower Landing.'],
  the_beacon: ['Bring him home',
    'Tom is somewhere in the fog, keying three clicks at dusk. Stock the canoe, follow the clicks to the rock they come from, and light Dad’s signal fire at the cairn on the top shore.',
    'Tom is somewhere in the fog, keying three clicks at dusk. Stock the canoe, follow the clicks to Whistle Rock, and light Dad’s signal fire at The Cairn.'],
};

/** A crew that has named nothing, and one that has named everywhere. */
const unnamed = () => {
  const state = newGame();
  state.discoveredIslands = [];
  return state;
};
const allNamed = () => {
  const state = newGame();
  state.discoveredIslands = ISLANDS.map((island) => island.id);
  return state;
};

describe('the twelve main cards, both forms (BUILD.md section 4)', () => {
  it('keeps the ids and the order, and reads every name and card as written', () => {
    expect(MAIN_QUESTS.map((quest) => quest.id)).toEqual(Object.keys(MAIN_CARDS));
    const before = unnamed();
    const after = allNamed();
    for (const quest of MAIN_QUESTS) {
      const [name, cardBefore, cardAfter] = MAIN_CARDS[quest.id]!;
      expect(quest.name, quest.id).toBe(name);
      expect(questWords(before, quest.id).description, `${quest.id} before`).toBe(cardBefore);
      expect(questWords(after, quest.id).description, `${quest.id} after`).toBe(cardAfter);
      // What reads the data raw reads the after form, a whole sentence with no braces.
      expect(quest.description).toBe(cardAfter);
      for (const objective of quest.objectives) expect(objective.text).not.toMatch(/[{}|]/);
    }
  });

  it('gives the objective lines BUILD.md writes, before and after', () => {
    const lines = (quest: QuestId) => [questWords(unnamed(), quest).objectives, questWords(allNamed(), quest).objectives];
    expect(lines('bail_out')).toEqual([
      ['Bail the canoe nearly dry', 'Land at the lean-to across the bay'],
      ['Bail the canoe nearly dry', 'Land at First Fire'],
    ]);
    expect(lines('voices')[0]).toEqual(['Meet Tink at the logging camp on the west shore', 'Strip a copper coil', 'Find a battery',
      'Find the radio crystal in the logging camp’s office', 'Build the long hull', 'Build the firebox', 'Build the radio']);
    expect(lines('through_the_narrows').map((form) => form[3])).toEqual(['Land below the fire tower', 'Land at Tower Landing']);
    expect(lines('the_beacon')).toEqual([
      ['Stock 6 food that keeps and 6 clean water in the cargo', 'Follow the clicks to their rock', 'Find Tom', 'Light Dad’s signal fire at the cairn'],
      ['Stock 6 food that keeps and 6 clean water in the cargo', 'Land on Whistle Rock', 'Find Tom', 'Light Dad’s signal fire at The Cairn'],
    ]);
    // The clicks come from Whistle Rock: the landing step goes there now, not to the cairn.
    expect(QUESTS.the_beacon.objectives[1]).toMatchObject({ type: 'land', islandId: 'whistle_rock' });
  });

  it('names each place by its own name after, and never before', () => {
    let count = 0;
    for (const quest of QUEST_LIST) {
      const words = QUEST_WORDS[quest.id];
      for (const text of [words.description, ...words.objectives]) {
        for (const word of placeWordsOf(text)) {
          count += 1;
          const name = word.kind === 'place'
            ? ISLANDS_BY_ID[word.id as IslandId]?.name
            : word.id === 'whitecap' ? 'Whitecap Lake' : undefined;
          expect(name, `${quest.id}: ${word.kind} ${word.id}`).toBeDefined();
          expect(word.after, `${quest.id} after`).toContain(name!);
          expect(word.before, `${quest.id} before`).not.toContain(name!);
          expect(word.before.length, `${quest.id} before`).toBeGreaterThan(0);
        }
      }
    }
    // 21 on the main cards and the nine kept; the five spot quests of Dad's envelope add one each (wave 7).
    expect(count).toBe(26);
  });
});

describe('a card and the map never disagree (call B)', () => {
  it('turns a place word when the crew lands there, and not before', () => {
    const state = newGame();
    expect(questWords(state, 'a_proper_edge').objectives[1]).toBe('Find the hatchet head at the hunt shack');
    standOn(state, 'cabin_roofs');
    run(state, {}, 0.5);
    expect(state.discoveredIslands).toContain('cabin_roofs');
    expect(questWords(state, 'a_proper_edge').objectives[1]).toBe('Find the hatchet head at Chopping Block');
  });

  it('turns it on sight with the map table aboard, as the map names it (jar 11 is true)', () => {
    const state = newGame();
    const point = ISLANDS_BY_ID.birch_islet;
    expect(state.discoveredIslands).not.toContain('birch_islet');
    build(state, 'map_table');
    const ground = selectMap(state).islands.find((island) => island.islandId === 'birch_islet')!.position;
    floatCanoeAt(state, ground.x, ground.z + 120);
    run(state, {}, 0.5);
    expect(state.discoveredIslands, point.name).toContain('birch_islet');
    expect(questWords(state, 'stop_the_leak').description).toContain('Birch Point is thick with them');
  });

  it('names a water once any place on it is named, and the log shows the words the crew has earned', () => {
    const state = unnamed();
    state.quests.steady_now.status = 'active';
    const card = () => selectQuestLog(state).find((quest) => quest.questId === 'steady_now')!;
    expect(card().description).toBe(MAIN_CARDS.steady_now![1]);
    expect(card().objectives[2]!.text).toBe('Cross into the big lake');
    expect(WATER_PLACES.whitecap).toEqual(['steeple_rock', 'pylon_line', 'scrapyard_bar']);
    for (const islandId of WATER_PLACES.whitecap) {
      state.discoveredIslands = [islandId];
      expect(card().objectives[2]!.text, islandId).toBe('Cross into Whitecap Lake');
    }
    state.discoveredIslands = ['home_knoll', 'birch_islet', 'heron_marsh'];
    expect(card().objectives[2]!.text).toBe('Cross into the big lake');
  });
});

describe('the radio marks where the clicks come from', () => {
  it('marks Whistle Rock alone, with its own mark until Dad\'s fire is lit', () => {
    const state = unnamed();
    const radioMarks = () => selectMap(state).markers.filter((marker) => marker.kind === 'quest' && marker.questId === null);
    expect(radioMarks()).toEqual([]);
    build(state, 'radio');
    expect(radioMarks().map((marker) => [marker.islandId, marker.label])).toEqual([['whistle_rock', 'Three clicks']]);
    // Not another quest's place it has not seen: Bell Dock, far off and unnamed, stays unmarked.
    for (const quest of Object.values(state.quests)) quest.status = 'completed';
    state.quests.the_bellkeeper.status = 'active';
    const questMarks = () => selectMap(state).markers.filter((marker) => marker.kind === 'quest').map((marker) => marker.islandId);
    expect(questMarks()).toEqual(['whistle_rock']);
    state.quests.the_bellkeeper.status = 'completed';
    // A quest's own mark there takes its place: one mark, the quest's.
    state.quests.the_beacon.status = 'active';
    state.quests.the_beacon.progress = [12, 0, 0];
    const atRock = () => selectMap(state).markers.filter((marker) => marker.islandId === 'whistle_rock' && marker.kind === 'quest');
    expect(atRock().map((marker) => marker.questId)).toEqual(['the_beacon']);
    state.quests.the_beacon.status = 'completed';
    state.flags.beacon_lit = true;
    expect(radioMarks()).toEqual([]);
  });
});

describe('a quest can close on a line', () => {
  it('has one, Dad\'s envelope\'s, and says it after the quest is done when one is given', () => {
    // BUILD.md section 5 and 10: the envelope ends on Dad's count of the cairn's stones (the side lakes, wave 7).
    expect(QUEST_CLOSING_LINES).toEqual({ dads_envelope: 'Thirty-one stones. Thirty-two next year.' });
    expect(questCompleteText('dads_envelope')).toBe('Quest complete: Dad’s envelope. Thirty-one stones. Thirty-two next year.');
    expect(questCompleteText('bail_out')).toBe('Quest complete: Bail out');
    const state = newGame();
    QUEST_CLOSING_LINES.bail_out = 'Thirty-one stones. Thirty-two next year.';
    try {
      expect(questCompleteText('bail_out')).toBe('Quest complete: Bail out. Thirty-one stones. Thirty-two next year.');
      expect(toastForEvent({ type: 'quest_completed', questId: 'bail_out' }, state)).toMatchObject({
        text: 'Quest complete: Bail out. Thirty-one stones. Thirty-two next year.',
      });
      expect(questCardText('bail_out', 'Words.', false)).toBe('Words.');
      expect(questCardText('bail_out', 'Words.', true)).toBe('Words. Thirty-one stones. Thirty-two next year.');
    } finally {
      delete QUEST_CLOSING_LINES.bail_out;
    }
    expect(questCardText('bail_out', 'Words.', true)).toBe('Words.');
  });
});

describe('the side quests kept (BUILD.md section 5)', () => {
  it('reads as written, and asks for every jar there is', () => {
    const words = (id: QuestId) => [QUESTS[id].name, QUESTS[id].description, ...QUESTS[id].objectives.map((objective) => objective.text)];
    expect(words('tink_heavy_lifting')).toEqual(['Heavy lifting', 'Tink wants to see a winch that works. Build one and haul something up.', 'Build the winch', 'Haul up a sunk load']);
    expect(words('every_last_one')).toEqual(['What the lake took', 'Four floats mark four sunk loads. Bring up all of them.', 'Haul up every sunk load']);
    // All 27 since the side lakes' five were placed (wave 7): the words read twenty-seven by themselves, as BUILD.md has them.
    expect(JARS_PLACED).toBe(27);
    expect(words('ten_bottles')).toEqual(['Every jar', 'Tom leaves a jar at every fire. Find all twenty-seven.', 'Find Tom’s jars']);
    expect(QUESTS.ten_bottles.objectives[0]).toMatchObject({ type: 'bottles', count: JARS_PLACED });
  });
});

describe('the people and the coats (BUILD.md section 8)', () => {
  it('gives Wren and Tink a word about Tom, and each coat who they are to him', () => {
    expect(NPCS.wren.nodes.tom!.text).toBe('Red canoe, no float. I rang for him too. He said he would wave on his way back down. That was the 23rd. Nobody has waved.');
    expect(NPCS.wren.nodes.hub!.options.map((option) => option.text)).toContain('Did you see my brother?');
    expect(NPCS.tink.nodes.tom!.text).toBe('Red canoe. Wren helped him build one float. I told him he’d need two. He was gone before I was up.');
    expect(NPCS.tink.nodes.hub!.options.map((option) => option.text)).toContain('Did my brother come by?');
    expect(NPCS.odile.description).toBe('Has run the same trapline for fifty years. Knew your father.');
    expect(CHARACTER_IDS.map((id) => CAST[id].friend)).toEqual([
      'Paddled bow for Tom the summer they were nineteen.',
      'Tom’s neighbour up the road. Taught both brothers to read a track.',
      'Fished with Dad for twenty years.',
      'Tom’s apprentice on the framing crew. First to say “I’m coming.”',
    ]);
  });
});

/** The flood's words (BUILD.md section 9, the search it ran), and the two places a ruled line may use one. */
const FLOOD_WORDS = /\b(flood(ed|s)?|valley|drown(ed|ing)?|wrecks?|steeple|scrapyard|silos?|pylons?|bridge|quarry|orchard|marina|attic|belfry|vestry|high water|the water came|sunken|bottles?(?![[.])|home knoll|cabin roofs|bellkeeper|boathouse|high ridge)\b/i;
/** The old place names, by their capitals: "the fog" and "the narrows" are weather and a lake word now. */
const FLOOD_NAMES = /\b(Beacon|the Fog|the Narrows|the Reach)\b/;
const RULED = [/^Into the Fog$/, /like a drowned cat/g, /\bfloods (the canoe|any hull)\b/g, /'[^']*\.ts'/g];
const clean = (text: string): string => RULED.reduce((words, rule) => words.replace(rule, ''), text);
const flooded = (text: string): boolean => FLOOD_WORDS.test(clean(text)) || FLOOD_NAMES.test(clean(text));

/** Every string in a value, however deep. Ids carry `_` and so never match a word above. */
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const entry of value) strings(entry, out);
  else if (value && typeof value === 'object') for (const entry of Object.values(value)) strings(entry, out);
  return out;
}

describe('plain wilderness: no flood word left (BUILD.md section 9)', () => {
  it('in any word the data gives a player', () => {
    const data = {
      QUEST_LIST, QUEST_WORDS, NPCS, ITEMS, RECIPES, HULL_TIERS, ATTACHMENTS, NODE_TYPES, NODES, PLACES, REGIONS, ISLANDS,
      CAST, BOTTLES, TRIP_PLAN, DADS_LINE, STATIONS,
    };
    const found = Object.entries(data).flatMap(([table, value]) =>
      strings(value).filter((text) => flooded(text) && !/^[a-z0-9_.:]+$/.test(text)).map((text) => `${table}: ${text}`));
    expect(found).toEqual([]);
  });

  it('in any string the screens\' models write', () => {
    const files = ['menus', 'toasts', 'format', 'gamepanels', 'inventory', 'hud', 'cast', 'notebook', 'arrival', 'stations', 'handcraft']
      .map((name) => `src/client/viewmodels/${name}.ts`).concat(['src/client/session.ts']);
    const found: string[] = [];
    for (const file of files) {
      const code = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
        .replace(/\s\/\/ .*$/gm, '');
      for (const literal of code.match(/'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g) ?? []) {
        if (flooded(literal)) found.push(`${file}: ${literal}`);
      }
    }
    expect(found).toEqual([]);
  });
});
