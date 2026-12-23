/**
 * The route slip, the 27 jars and the note on the back of Dad’s photo.
 * Jar numbers are save IDs. Birch Point stays 2 and Chopping Block stays 3.
 * The two voices share a recording, with the reply printed in the margin.
 */
import type { BottleDefinition, BottleId, NoteDefinition } from './types.ts';
import { isPilotPage, PILOT_NOTES } from './pilot.ts';
import type { PilotPage } from './pilot.ts';

export type NoteId = BottleId | 'trip_plan' | 'dads_line' | PilotPage;

const bottle = (number: number, name: string, place: string, text: string): BottleDefinition => {
  const id = `bottle_${String(number).padStart(2, '0')}` as BottleId;
  return { id, name, place, text, iconId: 'item_message_bottle' };
};

/** Departure pencilled on the front of Tom’s route slip, separate from the recorded letter. */
export const TRIP_DATES = 'Left August 20';

/** Shown once at the start, before the paddle, and the notebook's first page. Not a jar, not counted. */
export const TRIP_PLAN: NoteDefinition = {
  name: 'The Trip Plan',
  place: 'On the shed door',
  text: 'I guess dad’s responsibilities are ours now… I’ll never forget the first time he took us on a “setup run” - it felt like I went to another planet. We must have been such a burden to drag around while he did all that work. At least I don’t have to drag you around while I try my hand at my first one.\n\nIf you’re going to use dad’s canoe when you come up next year, just remember it’s been sitting around dry for a while and probably has a few leaks. We both know you won’t make it to the next island swimming so use a bucket or something to bail it out as you go.',
};

/** On a note card when the crew takes Dad's tin at Leaning Pine, and kept in the notebook after jar 21. Not a jar. */
export const DADS_LINE: NoteDefinition = {
  name: 'The note on the back of the photo in Dad’s Tin',
  place: 'Leaning Pine',
  text: 'I hope you two don’t find this right away. It’d be fun to look back on in ten, maybe 20 years. If you do, though, I hope you’re together. And I hope you bring it back for your mom. She was real’ mad I stole this picture from her scrapbook. I hope you both know how much I love you. Our family was the only thing I ever cared about more than this lake. I know the old tradition at the cairn was silly, and the setup runs were long, but those were the best ways I could think of showing you boys how much this place meant to me. I hope it ended up meaning something to you, too.\n\nP.S. Don’t forget who the record-holder still is. I know even if you’re reading this 20 years from now neither of you will have beaten 41 in a day.\n\nLove,\nDad',
};

const BOTTLE_LIST: BottleDefinition[] = [
  // home_knoll, seat c-01
  bottle(1, 'Learn it Here', 'First Fire',
    'Here it is! Dad’s old base camp. It feels wrong being here without him, but he always called it the “family camp”. It’s too bad you couldn’t get down here on time, but at least it’ll give me a chance to get things set up.\n\nI have to fix my canoe before I continue. Even just in that short row across the bay, I could feel the water building up at my feet. Has it been that long? I remember this thing being in way better shape… I need a knife to get some of this birch peeled off, then I can work on patching this up.'),
  // birch_islet, seat c-06
  bottle(2, 'All Birch', 'Birch Point',
    'How nice is this place? “These trees might be the softest, but they’re the toughest on the lake.” I get it now, all these years later… Scrape up as much bark as you need. These suckers regrow fast.\n\nShould I go up North to the lake..? Maybe on the way back down. I do want to do some more fishing before I go back home.'),
  // cabin_roofs, seat s-03
  bottle(3, 'The Hatchet Head', 'Chopping Block',
    'I may as well keep some notes for next year. Dad left all sorts of old tools for us to use.\n\nThere’s a hatchet head in the chopping block you can have; I’m more than happy with mine. It just needs a new handle.'),
  // the_boathouse, seat c-05
  bottle(4, 'The Depot', 'Pointer Landing',
    'This place looked a lot shinier when we were kids, huh? Well, at least there’s still a few leftover toys from back when this place was still running. If you need some tools, you should be able to find one or two usable pieces here.\n\nSpeaking of tools: remind me, when you come up, to reinforce my canoe. I can’t build any upgrades on such a flimsy hull.'),
  // heron_marsh, seat c-19
  bottle(5, 'Dad’s Spot #1', 'Trout Dam',
    'Remember when dad used to pretend to lie to mom and “sneak us out fishing”? Anything to get us out of the house without a fuss, I suppose. I do the same thing with my kids now. “Sneak them out for a walk around the neighborhood” so they can burn off some energy. Jenny’s always happy when I do.\n\nI found dad’s lucky spoon on the cedar and caught a monster. Left it tucked in the cedar for us to use together once you make it up here.'),
  // supper_rock, seat c-03
  bottle(6, 'Cook the Fish', 'Supper Rock',
    'How did dad ever get us here on the first day when we were kids? Was he hurrying through it? He didn’t seem rushed, to me.\n\nOne thing I do know: the fish always tastes good after a long day on the water. Remember the boost of energy we used to get from dad’s fish stew?'),
  // silo_twins, seat c-24
  bottle(7, 'Slate Sky', 'Gull Rock',
    'From now on, I need to keep my eyes on the sky. How could I forget the lesson dad hammered into our heads the most? I saw the signs of the storm coming, but I guess I got cocky and forgot.\n\nLike dad always said: once the skies start to get heavy, you’ve got nothing but seconds to steady. Good thing I could settle in here and nap under the Canopy.'),
  // blue_burn, seat c-20
  bottle(8, 'Dad’s Spot #2', 'The Blue Burn',
    'I just made some jam, and it tastes just like dad’s. Times change, but the berries here never will. Don’t forget the stains you used to get in your pants. Eat berries while you play, bring jam on the road. Or… The water, I guess. I left two jars so you can bring some home next year.\n\nWatch out for the bears, too. They seem friendly enough, but there are cubs so don’t get too close.'),
  // orchard_hill, seat c-04
  bottle(9, 'At Odile’s', 'Odile\'s Clearing',
    'Oh, boy… Maybe I could have used your help after all. Thank goodness for Odile. She still remembered me and she let me stay the night. Good place to wash up if the next storm ends up taking me.\n\nShe even said we’re both welcome back next year if we want to make an evening of it. We’ll have to bring her some goodies, too. She has lots of cool stuff and loves to make trades.'),
  // steeple_rock, seat s-02
  bottle(10, 'No Float', 'Bell Dock',
    'Wren! Boy, I missed Wren. She rang out her bell twice when she saw my canoe approaching. I think she used to say that meant good luck, right?\n\nIt must have, because my little canoe was struggling against these choppy waves. She helped me build a float to help me get up North, though. It should be enough to keep me going, for now.'),
  // pylon_line, seat c-08
  bottle(11, 'Windbound', 'Windbound Rock',
    'I. Am. Tired. Three hours grinding with a canoe half full of lake. Water in the hull makes you slower: a LOT slower by the time it’s full. Bailing over paddling, always. I should listen when I’m given advice.\n\nIt rained an hour and I drank what ran off the tarp. At least I don’t have to boil it. The rock under this pine is sticking to my knife. Lightning does that. Remember Dad kept a piece of this stuff for his little map board?'),
  // scrapyard_bar, seat c-07
  bottle(12, 'Tink’s Smithy', 'Camp Nine',
    'Sailed the last mile here on my tarp. Good thing Wren taught us to sew when she babysat, huh? With no rudder, though, it only runs downwind for now.\n\nTink keeps the smithy. She’ll show you the forge next year, if you ask nicely. Everything she makes starts as charcoal. So cool! She said I’ll need a longer hull to keep going North, though. The water’s gotten rough over the years.'),
  // boom_bay, seat c-22
  bottle(13, 'Dad’s Spot #3', 'Boom Bay',
    '“Easy on the wood, the pike are under the logs." He never said there was half a mile of cable lying here too. Line enough to lift a truck. I couldn’t get it out without a wrench, though.\n\nWith that cable, some bolts, and some wood, we could build a winch on the bow. There are still a few floats tied over sunk loads here and there. I don’t think anyone’s ever coming back for those.'),
  // truss_bridge, seat s-01
  bottle(14, 'If there is Another Jar', 'Last Calm',
    'This is the last water one float will hold. Past here the current runs south from the top end, so it fights you all the way up. East of the island is the Chute, tight and quick. West is the Wide Side, longer, with more room to turn. Either way is trouble with one float.\n\nWren said two. Tink said two. I’m just going to try the Chute with one - I’m way behind schedule already.'),
  // dam_crest, seat c-10
  bottle(15, 'It didn’t Work', 'Drying Rocks',
    'It didn’t work. The water stands up in the Chute and comes in over the side faster than you can throw it out. One float is not enough. This is why I never caught as many fish as you did. You rush for results, but you end up with nothing.\n\nI lost a boot, my food, my fishing rod… I definitely have as much water as I used to, I guess.'),
  // otter_rock, seat c-14
  bottle(16, 'Set Lines', 'Otter Rock',
    'I fish or I go hungry. Tied two set lines off this rock last night, slept on the island, and there were fish on them when I woke up. “A set line fishes on its own.” Thanks pops. I should have been building these every night.\n\nThe otters eat better than I do, too… I’m going to stay one more night and switch fishing spots.'),
  // quarry_face, seat c-12
  bottle(17, 'A Night in the Open', 'The Diggings',
    'Tink told me somebody dug here for mica and went home poor. All the stone you could want, and Tink said the hoist still has its cable.\n\nYou can do a lot more than I realized with stone and clay. I’m adding a firebox in the canoe: to cook on and to sit by when there is no camp available. I spent last night on wet rock with my back to the wind. Never again.'),
  // plane_bay, seat c-21
  bottle(18, 'Dad’s Spot #4', 'Plane Bay',
    '"The yellow plane." The pilot walked out fine in 1961. Dad said so every time. Rough little lake for a dead end. The wind funnels down the tail of it and whips by the end.\n\nThere is a battery and a coil in that engine - next year I’m bringing a wrench. Apparently Tink puts a fresh battery in it every spring, just in case. I’m glad I have Dad\'s little hand radio, though. I still key it three times at dusk, every dusk, just like he used to. Nobody is near enough to hear it, but it just feels like he’s here when I do.'),
  // fire_tower_ridge, seat c-11
  bottle(19, 'The Tower', 'Tower Landing',
    'I climbed in at sunset. You can see the whole chain from up here! And north-west there’s almost a crown of fog over the cairn. I took a bearing off the sighting table and scratched it on the rail for you.\n\nI am one or two days from the top with Dad\'s stone in my pocket. I’m not going to rush it, but man am I excited to get going. I think I’ll make one of dad’s old makeshift candles and leave before the sun comes up.'),
  // fogbound, seat c-18
  bottle(20, 'Into the Fog', 'Fogbound',
    'I went into deep fog four times. Five? Each time I held the bow “dead north” and each time I came out in the Long Narrows with the sun on the wrong side. Is this why dad always made us both act like headlights back in the day? Am I in a pirate movie right now?\n\nA lit lamp in the canoe is probably as good as a headlight, so that’s what I’m going to set up next.'),
  // leaning_pine, seat c-23
  bottle(21, 'Dad’s Spot #5', 'Leaning Pine',
    'Dad\'s last “secret” spot: "Rabbit Ears, leaning pine. Every fish in here is mine"\n\nThere is a tin under the roots. A photo of you and me on the cairn, you about six, me about 9, holding your hood so you wouldn’t fall off. A line in dad’s hand and a smile on his face. There’s a note on the back. I left it for you to read.'),
  // wolf_sand, seat c-17
  bottle(22, 'Wolf Tracks', 'Wolf Sand',
    'Wolf tracks the size of my hand, all down the beach. They sang out last night from over here. They want nothing to do with us, though. Dad said any day you hear them is a good day.\n\nWolves aren’t the issue up here. It’s just so cold… It’s like a whole different season up on the North End of the lake sometimes.'),
  // dads_lean_to, seat c-15
  bottle(23, 'Thirty Times', 'Dad\'s Lean-To',
    'His initials are on the ridge pole, thirty times. I counted probably 5 times to be sure. I cut mine under them, with the year. For some reason, unconsciously, I left a space next to them for yours…\n\nThat’s okay. There’s still lots of room to add more. We’ll be back.\n\nI think I’ll set the stone at sunset. Until then, I think I’ll just have a beer, make some stew, and listen to the sound of the lake like dad used to do.\n\nI’m glad I came, even if it was by myself.'),
  // the_beacon, seat goal
  bottle(24, 'Thirty One', 'The Cairn',
    'Dad\'s last stone is on top. Thirty-one now.\n\nI think I’ll start a new pile before I leave tomorrow. Dad’s looks good the way it is.'),
  // whistle_rock, seat c-16
  bottle(25, 'The Reef', 'Whistle Rock',
    'Well, off we go. The trip downstream should be a lot quicker than the way up. The reef might take me for a ride, but I think I can handle it. I made it all the way up here, didn’t I?'),
  // whistle_rock, seat c-16
  bottle(26, 'Last Coals', 'Whistle Rock',
    'Burned the last of the driftwood. Line in the water, one perch, cooked it on the last coals. Boiled a pot while I still had a flame. The radio\'s light is going orange.'),
  // whistle_rock, seat c-16
  bottle(27, 'Find Dad', 'Whistle Rock',
    'I have a lot of notes for next year. T.'),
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
  if (isPilotPage(id)) return PILOT_NOTES[id];
  return BOTTLES[id];
}

/** Practical reminders on the same page, outside the letter and its recording. */
export const JAR_HINTS: Partial<Record<BottleId, string>> = {
  bottle_01: 'Melt two lumps of spruce gum with one stick of driftwood over the fire for one pitch. Both seams need two pitch and three sheets of birch bark.',
  bottle_02: 'Peel two or three sheets of bark per birch with the stone knife. Check the spruce for gum.',
  bottle_03: 'Cut a handle from driftwood, a log or a plank with the stone knife. Lash the head on with one rope made from three cattail leaves.',
  bottle_04: 'Use the pry bar on the wall to get the saw blade from the tool chest. One log makes two planks. New ribs add half as much cargo space again. The portage starts south of here, along the shore.',
  bottle_05: 'A rod is two sticks of driftwood, a rope and a bent nail, and you need your knife to make it. Look for rings on the water. Three fish a spot.',
  bottle_06: 'Boil lake water and cook the fish at the fire. Keep hunger and thirst at 75 or higher to halve the energy spent paddling.',
  bottle_07: 'Slate sky gives you about a minute and a half of warning. Every lake gets one step rougher at once. Wait out the storm by a fire.',
  bottle_08: 'Four handfuls boiled down in a jar is jam. Like smoked fish, jam keeps on the water.',
  bottle_09: 'Sleep from seven in the evening, or earlier if your energy is at 50 or below. If you capsize, you wake up at your last landing.',
  bottle_10: 'A float is two logs, four planks, two rope and four nails, with the saw and the hammer. Take two floats into the fast water.',
  bottle_11: 'A canoe full of water moves a third slower. Bail to get your speed back.',
  bottle_12: 'For sailcloth, use three cloth, two cattail leaves for thread, at a bench. Two of those, two logs, three rope and two nails make a mast and sail. Use the hammer and the hatchet. One log smothered in the fire makes two charcoal.',
  bottle_14: 'Follow the arrows on the map. Ride the Chute to Tower Landing, then turn around the point into the Long Narrows. The Wide Side runs back toward Last Calm. You can’t paddle against the current.',
  bottle_16: 'One plank, two rope and a length of wire make a fishing rig. Fit it with the hammer and your rod. It lets you fish from the canoe.',
  bottle_17: 'Six stone, four clay and two scrap make a firebox. Fit it with the hammer.',
  bottle_19: 'Stock six of food that keeps and six of clean water. A lamp needs a log, a jar, a tin can, two wire and a pitch to burn. Fit it with the hammer.',
  bottle_20: 'The portage to the tarn starts forty yards east along this shore.',
  bottle_22: 'Dark from ten at night until six in the morning. Stay within eight steps of a fire to keep warm.',
  bottle_25: 'To patch both seams, use two pitch, three bark.',
};

/** The player's private margin notes. Readable out of order, including in a shared notebook. */
export const JAR_REACTIONS: Record<BottleId, string> = {
  bottle_01: 'You still call it the family camp. I thought that was just Dad.',
  bottle_02: 'I can hear him saying it in my head. I can hear you doing his voice, too.',
  bottle_03: 'You can keep yours. This one’s got dad’s initials under the rust.',
  bottle_04: 'He used to let us sit in the pointer boat while he counted nails. You always got to steer.',
  bottle_05: 'You really have softened up since you met Jenny. You never let me use it when we were kids.',
  bottle_06: 'You’d go back for thirds. Dad would say he’d already eaten, but… Well, I know better now. The pot wasn’t THAT big.',
  bottle_07: 'I remember those clouds. Dad would make us count the seconds between the flash and the thunder.',
  bottle_08: 'I used to eat them faster than you could pick them. No wonder our pails were both empty all the time.',
  bottle_09: 'I bet she could tell which of us it was just by the way you knocked at the door.',
  bottle_10: 'Wren always felt like family, in some weird way. She and mom are so close, they really feel like sisters.',
  bottle_11: 'That stone also held our grocery list to the fridge for years. I’d forgotten where it came from.',
  bottle_12: '“Next year.” Every time I read it, I want to tell you I’m already here.',
  bottle_13: 'I can still feel those logs rolling under my boots. You’d stand at the far end and dare me to cross.',
  bottle_14: 'Tom, why do you always have to learn lessons the hard way?',
  bottle_15: 'What is he using for his other foot?',
  bottle_16: 'Good. He’s eating. I can stop worrying about that for a minute.',
  bottle_17: 'We slept on that rock with mom and dad one year. Mom gave me her sweater to put under my head.',
  bottle_18: 'You always wanted to be just like him. I’ll be listening.',
  bottle_19: 'I guess I should have known you’d take the stone. You don’t know I’m here, do you?',
  bottle_20: 'He’s been around this lake more times than I have. He got turned around how many times? I bet it’s six or seven.',
  bottle_21: 'I thought you were just pulling my hair. You were always a bit protective though, weren’t you?',
  bottle_22: 'When we were little you’d howl back. Dad always made you give them a solo so he could get some peace.',
  bottle_23: 'Good thing I still have this knife. Thanks for leaving a space, big bro.',
  bottle_24: 'Thirty-one. I’d give anything to have been there when you put it down.',
  bottle_25: 'Oh no…',
  bottle_26: 'I’m close, aren’t I?',
  bottle_27: 'Move over a bit, Tom. Let me sit with you.',
};
