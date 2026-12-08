/**
 * Every number Tom's jars give, held to the tables it comes from (BUILD.md section 11).
 *
 * A jar is the player's teacher: "two pitch and three sheets of bark", "a float is two logs, four planks...". Each line
 * below writes the jar's words from the data (the recipe's counts, the canoe's bill, the tuning) and asks that the jar
 * says exactly that. Change a recipe and its jar goes red here, with the words it should now say.
 */
import { describe, expect, it } from 'vitest';
import { BOTTLES } from '../src/data/bottles.ts';
import { ATTACHMENTS, HULL_TIERS, LOOT_TABLES, PLACEABLES, QUESTS, RECIPES, TUNING, WEATHER } from '../src/data/index.ts';
import type { BottleId, ItemAmount, ItemId, RecipeId } from '../src/data/index.ts';
import { LAKE_SPOTS } from '../src/data/lakespots.ts';

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
/** A count in words, as Tom writes it. */
const word = (count: number): string => {
  const written = WORDS[count];
  if (written === undefined) throw new Error(`no word for ${count}`);
  return written;
};

/** How many of an item a bill asks for. Zero when it asks for none. */
const countOf = (bill: readonly ItemAmount[], itemId: ItemId): number => bill.find((amount) => amount.itemId === itemId)?.count ?? 0;
const itemsOf = (bill: readonly ItemAmount[]): ItemId[] => bill.map((amount) => amount.itemId).sort();
const recipe = (id: RecipeId) => RECIPES[id];

/** The jar says these words, as written here from the data (any capital at the start of a sentence aside). */
function says(jar: BottleId, words: string): void {
  const text = BOTTLES[jar].text.toLowerCase();
  expect(text, `${jar} should say "${words}"`).toContain(words.toLowerCase());
}

describe('jar 1, First Fire, and jar 25, Whistle Rock: the knife, pitch and the patch', () => {
  it('the knife: two stones, a stick of driftwood, two cattail leaves', () => {
    const bill = recipe('stone_knife').inputs;
    expect(itemsOf(bill)).toEqual(['driftwood', 'fiber', 'stone']);
    expect(countOf(bill, 'driftwood')).toBe(1);
    says('bottle_01', `an edge first: ${word(countOf(bill, 'stone'))} stones, a stick of driftwood, ${word(countOf(bill, 'fiber'))} cattail leaves to bind it.`);
  });

  it('pitch: two lumps of gum and a stick of driftwood, over the fire', () => {
    const pitch = recipe('pitch');
    expect(itemsOf(pitch.inputs)).toEqual(['driftwood', 'spruce_gum']);
    expect(countOf(pitch.inputs, 'driftwood')).toBe(1);
    expect(pitch.station).toBe('fire');
    expect(pitch.output).toEqual({ itemId: 'pitch', count: 1 });
    says('bottle_01', `cook ${word(countOf(pitch.inputs, 'spruce_gum'))} lumps of gum black over the fire with a stick of driftwood and you have pitch.`);
  });

  it('the patch: two pitch and three sheets of bark, and the same in jar 25', () => {
    const patched = HULL_TIERS[1]!;
    expect(patched.id).toBe('patched_canoe');
    expect(itemsOf(patched.cost)).toEqual(['birch_bark', 'pitch']);
    const pitch = word(countOf(patched.cost, 'pitch'));
    const bark = word(countOf(patched.cost, 'birch_bark'));
    says('bottle_01', `${pitch} pitch and ${bark} sheets of bark closes both seams for good.`);
    says('bottle_25', `${pitch} pitch, ${bark} bark.`);
  });
});

describe('jar 2, Chopping Block: the hatchet and rope', () => {
  it('a stick of driftwood, one rope, your knife', () => {
    const hatchet = recipe('hatchet');
    expect(itemsOf(hatchet.inputs)).toEqual(['driftwood', 'hatchet_head', 'rope']);
    expect(countOf(hatchet.inputs, 'driftwood')).toBe(1);
    expect(hatchet.tools).toEqual(['stone_knife']);
    says('bottle_02', `a stick of driftwood for the handle, ${word(countOf(hatchet.inputs, 'rope'))} rope to lash it, your knife to shape it.`);
  });

  it('rope is three cattail leaves', () => {
    expect(itemsOf(recipe('rope').inputs)).toEqual(['fiber']);
    says('bottle_02', `rope is ${word(countOf(recipe('rope').inputs, 'fiber'))} cattail leaves twisted.`);
  });
});

describe('jar 3, Birch Point: two or three sheets a tree', () => {
  it('as many as a birch gives', () => {
    const [bark] = LOOT_TABLES.birch_bark.guaranteed;
    expect(bark!.itemId).toBe('birch_bark');
    says('bottle_03', `${word(bark!.minimum)} or ${word(bark!.maximum)} sheets a tree.`);
  });
});

describe('jar 4, Pointer Landing: planks and the ribbed hull', () => {
  it('one log gives you two planks', () => {
    const plank = recipe('plank');
    expect(plank.inputs).toEqual([{ itemId: 'log', count: 1 }]);
    says('bottle_04', `one log gives you ${word(plank.output.count)} planks.`);
  });

  it('she carries half as much again after the ribs', () => {
    const [patched, ribbed] = [HULL_TIERS[1]!, HULL_TIERS[2]!];
    expect(ribbed.id).toBe('ribbed_canoe');
    expect(ribbed.cargoSlots / patched.cargoSlots).toBe(1.5);
    says('bottle_04', 'she carries half as much again after.');
  });
});

describe('jar 5, Trout Dam: the rod and the fish', () => {
  it('two sticks of driftwood, a rope and a bent nail, and your knife', () => {
    const rod = recipe('fishing_rod');
    expect(itemsOf(rod.inputs)).toEqual(['driftwood', 'nails', 'rope']);
    expect([countOf(rod.inputs, 'rope'), countOf(rod.inputs, 'nails')]).toEqual([1, 1]);
    expect(rod.tools).toEqual(['stone_knife']);
    says('bottle_05', `a rod is ${word(countOf(rod.inputs, 'driftwood'))} sticks of driftwood, a rope and a bent nail, and you need your knife to make it.`);
  });

  it('three fish a spot', () => {
    expect(LOOT_TABLES.fishing_spot.guaranteed).toEqual([{ itemId: 'raw_fish', minimum: 3, maximum: 3 }]);
    says('bottle_05', `${word(LOOT_TABLES.fishing_spot.guaranteed[0]!.minimum)} fish a spot`);
  });
});

describe('jar 6, Supper Rock: well fed', () => {
  it('belly and water three parts full, and the paddling costs you half', () => {
    expect(TUNING.survival.wellFedAtLeast).toBe(75);
    expect(TUNING.survival.wellFedEnergyCostShare).toBe(0.5);
    says('bottle_06', 'keep your belly and your water both three parts full and the paddling costs you half.');
  });
});

describe('jar 7, Gull Rock: the slate sky', () => {
  it('about a minute and a half of warning', () => {
    expect(TUNING.weather.stormWarningSeconds).toBe(90);
    says('bottle_07', 'you get about a minute and a half of it.');
  });

  it('every lake one step rougher', () => {
    expect(WEATHER.storm.roughnessBonus).toBe(1);
    says('bottle_07', 'every lake gets one step rougher at once');
  });
});

describe('jar 8, The Blue Burn: jam', () => {
  it('four handfuls boiled down in a jar', () => {
    const jam = recipe('jam');
    expect(itemsOf(jam.inputs)).toEqual(['berries', 'glass_jar']);
    expect(countOf(jam.inputs, 'glass_jar')).toBe(1);
    expect(jam.station).toBe('fire');
    says('bottle_08', `${word(countOf(jam.inputs, 'berries'))} handfuls boiled down in a jar is jam`);
  });
});

describe('jar 9, Odile\'s Clearing: never before seven unless beat', () => {
  it('sleep from seven in the evening, or when worn down', () => {
    expect(TUNING.time.sleepFromHour).toBe(19);
    expect(TUNING.time.sleepWhenEnergyAtMost).toBe(50);
    says('bottle_09', `i never drop off before ${word(TUNING.time.sleepFromHour - 12)} unless i am beat.`);
  });
});

describe('jar 10, Bell Dock: a float', () => {
  it('two logs, four planks, two rope and four nails, with the saw and the hammer, and the same both sides', () => {
    const port = ATTACHMENTS.outrigger_port;
    expect(ATTACHMENTS.outrigger_starboard.cost).toEqual(port.cost);
    expect(itemsOf(port.cost)).toEqual(['log', 'nails', 'plank', 'rope']);
    expect([...port.tools].sort()).toEqual(['hammer', 'saw']);
    const [logs, planks, rope, nails] = (['log', 'plank', 'rope', 'nails'] as const).map((itemId) => word(countOf(port.cost, itemId)));
    says('bottle_10', `a float is ${logs} logs, ${planks} planks, ${rope} rope and ${nails} nails, with the saw and the hammer.`);
  });
});

describe('jar 11, Windbound Rock: water in the hull', () => {
  it('a third slower by the time she is full', () => {
    const loss = TUNING.canoe.waterloggedSpeedLoss;
    expect(Math.abs(loss - 1 / 3)).toBeLessThan(0.02);
    says('bottle_11', 'a third slower by the time she is full');
  });
});

describe('jar 12, Camp Nine: the seam, the sail and charcoal', () => {
  it('three cloth and two cattail leaves, at a bench', () => {
    const seam = recipe('sailcloth');
    expect(itemsOf(seam.inputs)).toEqual(['cloth', 'fiber']);
    expect(seam.station).toBe('bench');
    says('bottle_12', `${word(countOf(seam.inputs, 'cloth'))} cloth, ${word(countOf(seam.inputs, 'fiber'))} cattail leaves for thread, at a bench.`);
  });

  it('two of those, two logs, three rope and two nails, with the hammer and the hatchet', () => {
    const mast = ATTACHMENTS.mast_sail;
    expect(itemsOf(mast.cost)).toEqual(['log', 'nails', 'rope', 'sailcloth']);
    expect([...mast.tools].sort()).toEqual(['hammer', 'hatchet']);
    const [cloth, logs, rope, nails] = (['sailcloth', 'log', 'rope', 'nails'] as const).map((itemId) => word(countOf(mast.cost, itemId)));
    says('bottle_12', `${cloth} of those, ${logs} logs, ${rope} rope and ${nails} nails is a mast and sail, put up with the hammer and the hatchet.`);
  });

  it('one log smothered in the fire makes two', () => {
    const charcoal = recipe('charcoal');
    expect(charcoal.inputs).toEqual([{ itemId: 'log', count: 1 }]);
    expect(charcoal.station).toBe('fire');
    says('bottle_12', `one log smothered in the fire makes ${word(charcoal.output.count)}.`);
  });
});

describe('jar 16, Otter Rock: the fishing rig', () => {
  it('one plank, two rope and a length of wire, with the hammer and your rod', () => {
    const rig = ATTACHMENTS.fishing_rig;
    expect(itemsOf(rig.cost)).toEqual(['plank', 'rope', 'wire']);
    expect(countOf(rig.cost, 'wire')).toBe(1);
    expect([...rig.tools].sort()).toEqual(['fishing_rod', 'hammer']);
    says('bottle_16', `${word(countOf(rig.cost, 'plank'))} plank, ${word(countOf(rig.cost, 'rope'))} rope and a length of wire makes a proper rig on the gunwale, put on with the hammer and your rod`);
  });
});

describe('jar 17, The Diggings: the firebox', () => {
  it('six stone, four clay and two scrap, with the hammer', () => {
    const firebox = PLACEABLES.firebox;
    expect(itemsOf(firebox.cost)).toEqual(['clay', 'scrap_metal', 'stone']);
    expect(firebox.tools).toEqual(['hammer']);
    const [stone, clay, scrap] = (['stone', 'clay', 'scrap_metal'] as const).map((itemId) => word(countOf(firebox.cost, itemId)));
    says('bottle_17', `${stone} stone, ${clay} clay and ${scrap} scrap, with the hammer, is a firebox: a fire you carry with you and set down anywhere`);
  });
});

describe('jar 19, Tower Landing: stock and the lamp', () => {
  it('six of food that keeps and six of clean water', () => {
    const stock = QUESTS.the_beacon.objectives.find((objective) => objective.type === 'stock');
    expect(stock).toBeDefined();
    if (stock?.type !== 'stock') return;
    says('bottle_19', `${word(stock.stockFood)} of food that keeps and ${word(stock.cleanWater)} of clean water.`);
  });

  it('a log, a jar, a tin can, two wire and a pitch, with the hammer', () => {
    const lamp = ATTACHMENTS.lantern_mast;
    expect(itemsOf(lamp.cost)).toEqual(['glass_jar', 'log', 'pitch', 'tin_can', 'wire']);
    for (const itemId of ['log', 'glass_jar', 'tin_can', 'pitch'] as const) expect(countOf(lamp.cost, itemId), itemId).toBe(1);
    expect(lamp.tools).toEqual(['hammer']);
    says('bottle_19', `a log, a jar, a tin can, ${word(countOf(lamp.cost, 'wire'))} wire and a pitch to burn, put up with the hammer.`);
  });
});

describe('jar 20, Fogbound: the carry forty yards east', () => {
  it('starts about forty yards east of the landing, along the shore', () => {
    const spots = LAKE_SPOTS.c;
    const landing = spots.places.find((place) => place.id === 'c-18')!.landing;
    const carry = spots.portages.find((portage) => portage.id === 'c-p5')!.path[0]!;
    const [east, south] = [carry.x - landing.x, carry.z - landing.z];
    const yards = Math.hypot(east, south) / 0.9144;
    expect(yards).toBeGreaterThan(35);
    expect(yards).toBeLessThan(55);
    // East, more than any other way (north is -z, east is +x).
    expect(east).toBeGreaterThan(Math.abs(south));
    says('bottle_20', 'the carry to the tarn starts forty yards east along this shore.');
  });
});

describe('jar 22, Wolf Sand: the night and the fire', () => {
  it('dark from ten until six', () => {
    expect(TUNING.time.nightStartHour).toBe(22);
    expect(TUNING.time.dawnHour).toBe(6);
    says('bottle_22', `it is ${word(TUNING.time.nightStartHour - 12)} at night. dark until ${word(TUNING.time.dawnHour)}`);
  });

  it('eight steps from the fire warm, nine not', () => {
    const range = TUNING.survival.shelterRange;
    says('bottle_22', `${word(range)} steps from the fire i am warm. ${word(range + 1)}, i am not.`);
  });
});
