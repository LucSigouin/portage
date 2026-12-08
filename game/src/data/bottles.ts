/**
 * Tom's notes: the trip plan, the 27 jars he left up the chain, and Dad's line in the tin. The words are LORE.md's
 * and BUILD.md's section 7, as written: a jar runs 130 words or fewer and teaches what went wrong for him there.
 * Each jar's paragraphs are joined by a blank line; the note card shows each as its own paragraph.
 *
 * Where a jar is left (`place`) is the place's name in the lore. Five of them wait for the carries (stage 6:
 * Supper Rock, The Blue Burn, Boom Bay, Plane Bay, Leaning Pine): their words are kept, and the place comes later.
 * Which node holds which jar is `data/nodes.ts`'s, by `bottle(<island>, along, across, 'bottle_NN')`.
 */
import type { BottleDefinition, BottleId, NoteDefinition } from './types.ts';

/** A page of Tom's notebook: a jar, the trip plan, or Dad's line. */
export type NoteId = BottleId | 'trip_plan' | 'dads_line';

const bottle = (number: number, name: string, place: string, text: string): BottleDefinition => {
  const id = `bottle_${String(number).padStart(2, '0')}` as BottleId;
  return { id, name, place, text, iconId: 'item_message_bottle' };
};

/** Shown once at the start, before the paddle, and the notebook's first page. Not a jar, not counted. */
export const TRIP_PLAN: NoteDefinition = {
  name: 'Trip plan',
  place: 'On the shed door',
  text: 'TRIP PLAN. Tom, solo, red canoe. Up the chain to the cairn on the top lake and back. 5 days. I leave a jar under the fire stone at every camp, same as Dad did. If I am overdue, follow the jars.\n\nIf you are reading this in Dad\'s cedar canoe: it has been dry ten years and it will leak along both seams. Bail before you paddle. It takes water slow, but it never stops, and a full canoe goes over. T.',
};

/** On a note card when the crew takes Dad's tin at Leaning Pine, and kept in the notebook after jar 21. Not a jar. */
export const DADS_LINE: NoteDefinition = {
  name: 'In Dad\'s tin',
  place: 'Leaning Pine',
  text: 'Boys. Whichever of you finds this, bring the other one next time. Dad.',
};

const BOTTLE_LIST: BottleDefinition[] = [
  // home_knoll, seat c-01: 103 words
  bottle(1, 'Learn it here', 'First Fire',
    'Day 1. Made it here at dusk. This is Dad\'s first camp and it has everything, so learn it here.\n\nAn edge first: two stones, a stick of driftwood, two cattail leaves to bind it. With a knife you can peel birch. Gum comes off a spruce with your bare hands. Cook two lumps of gum black over the fire with a stick of driftwood and you have pitch. Two pitch and three sheets of bark closes both seams for good. That is how Dad fixed the cedar canoe every spring. I am writing it down for next year, when you come. T.'),
  // cabin_roofs, seat c-02: 79 words
  bottle(2, 'The hatchet head', 'Chopping Block',
    'Day 1, evening. Walked over for firewood. Somebody left a hatchet head sunk in the block, handle rotted clean off. The steel is good under the rust. I have my own axe so I left it for you.\n\nA stick of driftwood for the handle, one rope to lash it, your knife to shape it. Rope is three cattail leaves twisted. A spruce gives gum to anybody but it only gives logs to a hatchet. Mind the porcupine. T.'),
  // birch_islet, seat c-06: 75 words
  bottle(3, 'All birch', 'Birch Point',
    'Day 2. Through the Gate by eight. This point is all birch. Any birch gives bark, but here you fill your arms in a minute. Two or three sheets a tree.\n\nPine is no use for gum, do not waste a morning on it. Spruce only. And a tree you have stripped is ready again by the time you have paddled the lake and come back, so take what you need and move on. T.'),
  // the_boathouse, seat c-05: 127 words
  bottle(4, 'The depot', 'Pointer Landing',
    'Day 2. The drive company\'s old depot. A pry bar still hangs on the wall and it opens the tool chest, and any crate you find from here north. In the chest is a rip-saw blade in oilcloth.\n\nTake the blade back to the stump at First Fire and frame it there. Then one log gives you two planks. Dad\'s canoe wants new ribs before anything gets bolted to her: planks, nails, a little rope. She carries half as much again after.\n\nThe carry to Hourglass Pond starts on this same shore, two hundred yards back south. Dad\'s blaze is still on the cedar. A carry is one trip: leave everything in the canoe and lift. The more you have aboard, the slower you walk. T.'),
  // heron_marsh, seat c-19: 72 words
  bottle(5, 'Dad\'s spot one', 'Trout Dam',
    'Day 2. Dad\'s spot number one. "Hourglass, below the dam, first light." He was right, as usual.\n\nA rod is two sticks of driftwood, a rope and a bent nail, and you need your knife to make it. Look for rings on the water: the heron stands where they are. Three fish a spot, then let it rest.\n\nI left Dad\'s spoon on the cedar. I caught mine. You catch yours. T.'),
  // supper_rock, seat c-03: 125 words
  bottle(6, 'Cook the fish', 'Supper Rock',
    'Day 2, night. I ate a perch raw this afternoon to see if I could. I could. Then I lay on this rock for two hours wishing I had not. Cook the fish. And do not drink the lake straight, it took the legs out from under me worse than the perch did. Boil it and it is the best drink there is.\n\nThe pot is the thing: a fish, a mushroom, a cattail root and a cup of boiled water makes a stew that feeds you and waters you both. Keep your belly and your water both three parts full and the paddling costs you half. I felt that today, after supper, and I could have gone to the top of the lake. T.'),
  // silo_twins, seat c-24: 112 words
  bottle(7, 'Slate sky', 'Gull Rock',
    'Day 3. Wrote this one late, at Odile\'s, and paddled it back here because here is where I was stupid.\n\nThe sky went the colour of slate over the Broad Arm and I kept going. That colour is your warning and you get about a minute and a half of it. Then the wind doubles and every lake gets one step rougher at once: calm water turns to chop, chop to standing waves. Get ashore when the sky goes slate. Sit by a fire until it passes. A storm you sit out by a fire costs you nothing. A storm you paddle through takes the whole day out of your arms. T.'),
  // blue_burn, seat c-20: 103 words
  bottle(8, 'Dad\'s spot two', 'The Blue Burn',
    'Day 3. Dad\'s spot number two, the burn on Button Lake. Blueberries like gravel on a road. There is a bear working the far side with a cub. She looked at me, I looked at her, and we each kept to our half.\n\nA handful of berries is a snack. Four handfuls boiled down in a jar is jam, and jam is food that keeps. So is a fish hung in smoke. Fresh food fills you today. Kept food gets you across a lake you cannot stop on. Dad\'s pail is on the jack pine with two jars in it. Fill them. T.'),
  // orchard_hill, seat c-04: 107 words
  bottle(9, 'At Odile\'s', 'Odile\'s Clearing',
    'Day 3, night. Storm caught me a half mile out and I came in with the canoe half full and my teeth going. Odile has run this trapline fifty years. She knew Dad. She fed me and did not ask.\n\nIf you pass, bring her something and she will pretend not to want it. She has more jars than sense and she will trade them. Sleep here if the hour is late. I want a bed under me, and I never drop off before seven unless I am beat. Remember where you slept. If the lake dumps you, that is the shore you wake up on. T.'),
  // steeple_rock, seat s-02: 119 words
  bottle(10, 'No float', 'Bell Dock',
    'Day 4. Wren rings the bell morning and night, so anybody out in the murk can find the dock. Her radio died in the June lightning and the plane is not due until the first of September. Nobody here can call anybody.\n\nShe watched me cross from the Elbow with no float and said nothing until I landed. Then she said plenty. The hills open to the west and the wind comes through the gap. The chop comes over the side of a bare canoe faster than you can bail. A float is two logs, four planks, two rope and four nails, with the saw and the hammer. Remember the list. Up north you will want a second. T.'),
  // pylon_line, seat c-08: 129 words
  bottle(11, 'Windbound', 'Windbound Rock',
    'Day 4. Windbound. Three hours on this rock with a canoe half full of lake.\n\nWater in the hull makes you slow, a third slower by the time she is full, so you bail to get speed back and not only to stay up. Bailing wears you out less than hard paddling does.\n\nIt rained an hour and I drank what ran off the tarp. Rain is the one water you need not boil. A cloth funnel on the canoe would catch it.\n\nThe rock under this pine pulls at my knife. Lightning does that. Dad kept a piece on his map board. With the board aboard he named a place on the map the minute he saw it from the water. Without it, not until he landed. T.'),
  // scrapyard_bar, seat c-07: 126 words
  bottle(12, 'Tink\'s smithy', 'Camp Nine',
    'Day 4, night. Sailed the last mile here on my tarp. Wren\'s seam: three cloth, two cattail leaves for thread, at a bench. Two of those, two logs, three rope and two nails is a mast and sail, put up with the hammer and the hatchet. With no rudder she only runs downwind. With one she reaches across the wind. Nothing sails straight into it.\n\nTink keeps the smithy. She will show you the forge if you do not step on her left pile. Everything she makes starts as charcoal: one log smothered in the fire makes two. She says the top lake wants a longer hull than mine, sheathed at the bow. I said next year. Her spare wrench takes the old machines apart. T.'),
  // boom_bay, seat c-22: 90 words
  bottle(13, 'Dad\'s spot three', 'Boom Bay',
    'Day 5, early. Dad\'s spot number three: "Sliver, the boom ground, the pike under the logs." He never said there was half a mile of cable lying here too. Line enough to lift a truck. I could not carry it. A wrench will free a length.\n\nWith that cable, bolts, planks and a log you can build a winch on the long hull\'s bow, and a winch lifts what sank. You will see floats tied over sunk loads here and there. Somebody always means to come back for them. T.'),
  // truss_bridge, seat s-01: 105 words
  bottle(14, 'If there is a second jar', 'Last Calm',
    'Day 5, noon. This is the last water one float will hold. Past here the lake runs south from the top, so the current fights you all the way up and carries you all the way home. East of the island is the Chute, tight and quick. West is the Wide Side, longer, with room to turn. Neither is kind. Both want two floats.\n\nI have one float. Wren said two. Tink said two. I am going to try the Chute with one because it is noon and I am a day behind. If there is a second jar past this one, it worked. T.'),
  // dam_crest, seat c-10: 129 words
  bottle(15, 'It did not work', 'Drying Rocks',
    'Day 5, night. It did not work.\n\nThe water stands up in the Chute and comes in over the side faster than you can throw it out. One float is not enough. Two. Write it on your arm. She rolled and the lake took half of everything I had in her: the food barrel, the big pack. It sets you down on the shore hours later, cold and stupid.\n\nI tied my throw-line float to the pack before I lost my grip on it. It is down there in the Chute. I have the canoe, the small pack, Dad\'s stone, and one boot. So this note is not for next year any more. If you are reading it, you came looking. I am sorry. Keep going north. T.'),
  // otter_rock, seat c-14: 98 words
  bottle(16, 'Set lines', 'Otter Rock',
    'Day 6, dawn. No barrel, so I fish or I go hungry. Tied two set lines off this rock last night, slept on the island, and there were fish on them when I paddled over. A line in the water fishes while you sleep. One plank, two rope and a length of wire makes a proper rig on the gunwale, put on with the hammer and your rod, and it works any time the canoe is pulled up. I should have built one on day 1.\n\nThe otters eat better than I do. Watch where they dive. T.'),
  // quarry_face, seat c-12: 97 words
  bottle(17, 'A night in the open', 'The Diggings',
    'Day 6. Somebody dug here for mica and went home poor. All the stone you could want, and Tink says the hoist still has its cable.\n\nStone and clay matter more than I thought. Six stone, four clay and two scrap, with the hammer, is a firebox: a fire you carry with you and set down anywhere, to cook on and to sit by when there is no camp. I spent last night on wet rock with my back to the wind. A night in the open drains you. A night by a fire gives it back. T.'),
  // plane_bay, seat c-21: 122 words
  bottle(18, 'Dad\'s spot four', 'Plane Bay',
    'Day 6. I walked the east shore looking for my barrel and found the carry instead. Dad\'s spot number four: "Fishhook, the yellow plane." The pilot walked out fine in 1961. Dad said so every time. Rough little lake for a dead end. The wind funnels down the tail and the waves stand up.\n\nThere is a battery and a coil in that engine for anyone with a wrench. Tink puts a fresh battery in it every spring, in case. If you built a set already, they are spares. I carry Dad\'s little hand radio and I will key it three times at dusk, every dusk. Nobody is near enough to hear it. If you built a set, you might be. T.'),
  // fire_tower_ridge, seat c-11: 127 words
  bottle(19, 'The tower', 'Tower Landing',
    'Day 6, night. Climbed it at sunset. You can see the whole chain from up here. And north-west there is a grey lid sitting on the top lake. Fog. The cairn is under it. I took a bearing off the sighting table and scratched it on the rail for you.\n\nI am due home tomorrow. I am one day from the top with Dad\'s stone in my pocket. I am going on.\n\nIf you follow: stock the canoe first. Six of food that keeps and six of clean water. And a lamp on a pole at the bow. A log, a jar, a tin can, two wire and a pitch to burn, put up with the hammer. I only have a candle in a jar. T.'),
  // fogbound, seat c-18: 106 words
  bottle(20, 'Into the fog', 'Fogbound',
    'Day 7. I went into the fog four times. Each time I held the bow dead north and each time I came out in the Long Narrows with the sun on the wrong side. You cannot steer by what you cannot see. The fifth time I followed the shore by hand and fetched up here.\n\nA candle is not a light. The carry to the tarn starts forty yards east along this shore. The cairn is north, and a bit west, across the open middle. Keep your lamp lit at night: Dad said a lit lamp in the canoe is as good as a fire. T.'),
  // leaning_pine, seat c-23: 65 words
  bottle(21, 'Dad\'s spot five', 'Leaning Pine',
    'Day 8. The fog lifted at noon, all at once. Dad\'s last spot: "Rabbit Ears, the leaning pine, you will know."\n\nThere is a tin under the roots. A photo of you and me on the cairn, you about six, me holding your hood so you would not fall off. And one line in his hand. I left it for you to read yourself. T.'),
  // wolf_sand, seat c-17: 78 words
  bottle(22, 'Wolf tracks', 'Wolf Sand',
    'Day 8, afternoon. Wolf tracks the size of my hand, all down the beach, fresh. They sang last night from over here. They want nothing to do with us. Dad said the day you hear them is a good day.\n\nIt is not the wolves up here. It is ten at night. Dark until six, and colder every minute you are away from a fire. Eight steps from the fire I am warm. Nine, I am not. T.'),
  // dads_lean_to, seat c-15: 61 words
  bottle(23, 'Thirty times', 'Dad\'s Lean-To',
    'Day 8, night. His initials are on the ridge pole thirty times. I cut mine under them, and yours, with the year, because you should have been here and next year you will be.\n\nI set the stone at sunset. Jar is on the cairn. I am going to sleep in Dad\'s lean-to and go home in the morning. T.'),
  // the_beacon, seat goal: 61 words
  bottle(24, 'Thirty-one', 'The Cairn',
    'Day 8, sunset. Dad\'s stone is on top. Thirty-one now.\n\nHe always laid a fire here and never lit it. Three fires, or one big one with green boughs on it, is a call for help that a plane can see from forty miles. Wren\'s plane crosses on the first. I am not going to need it. Home tomorrow. T.'),
  // whistle_rock, seat c-16: 67 words
  bottle(25, 'The reef', 'Whistle Rock',
    'Day 9. Left at first light, in fog, because I knew the way. I did not know the reef. Bow split on it. I got her onto this rock and broke my ankle doing it.\n\nHere is the joke. I know exactly how to fix this canoe. Two pitch, three bark. There is not a birch or a spruce on this rock and I cannot walk. T.'),
  // whistle_rock, seat c-16: 42 words
  bottle(26, 'Last coals', 'Whistle Rock',
    'Day 10. Burned the last of the driftwood. Line in the water, one perch, cooked it on the last coals. Boiled a pot while I had flame. Three whistles at dawn, three clicks at dusk. The radio\'s light is going orange. T.'),
  // whistle_rock, seat c-16: 58 words
  bottle(27, 'Light Dad\'s fire', 'Whistle Rock',
    'Day 11. If you got this far you patched Dad\'s canoe, crossed the big lake, ran the fast water with two floats and found a rock in a fog. I could not have done it. I did not do it.\n\nLight Dad\'s fire. Then come and sit down. I have a lot of notes for next year. T.'),
];

export const BOTTLES: Record<BottleId, BottleDefinition> = Object.fromEntries(
  BOTTLE_LIST.map((definition) => [definition.id, definition]),
) as Record<BottleId, BottleDefinition>;

export const BOTTLE_IDS: BottleId[] = BOTTLE_LIST.map((definition) => definition.id);

/** The notebook's pages in reading order: the trip plan, jars 1 to 21, Dad's line, jars 22 to 27. */
export const NOTE_ORDER: readonly NoteId[] = [
  'trip_plan', ...BOTTLE_IDS.slice(0, 21), 'dads_line', ...BOTTLE_IDS.slice(21),
];

/** The words of any page. */
export function noteOf(id: NoteId): NoteDefinition {
  if (id === 'trip_plan') return TRIP_PLAN;
  if (id === 'dads_line') return DADS_LINE;
  return BOTTLES[id];
}
