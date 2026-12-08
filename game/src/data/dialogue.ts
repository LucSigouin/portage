import type { DialogueNode, DialogueOption, NpcDefinition, NpcId, QuestId, QuestStatus } from './types.ts';

const node = (id: string, text: string, options: DialogueOption[]): DialogueNode => ({ id, text, options });

const nodes = (list: DialogueNode[]): Record<string, DialogueNode> =>
  Object.fromEntries(list.map((entry) => [entry.id, entry]));

const whenQuest = (questId: QuestId, ...statuses: QuestStatus[]) => ({ quests: [{ questId, statuses }] });

const goodbye = (text: string): DialogueOption => ({ text, next: null });

const ODILE: NpcDefinition = {
  id: 'odile',
  name: 'Odile',
  description: 'Has run the same trapline for fifty years. Knew your father.',
  iconId: 'npc_odile',
  islandId: 'orchard_hill',
  spot: { along: 0.18, across: 0.22 },
  entries: [
    { condition: { notFlags: ['odile_gave_welcome'] }, nodeId: 'meet' },
    { nodeId: 'hub' },
  ],
  nodes: nodes([
    node('meet',
      'Well. Another canoe. The last one through was a red one, a week ago, and it has not come back down, so you will forgive me for staring. Sit. You look like you have been eating cattails.',
      [{
        text: 'I have been eating cattails.',
        next: 'welcome',
        effects: [{ type: 'set_flag', flag: 'odile_gave_welcome' }, { type: 'give_items', items: [{ itemId: 'apple', count: 4 }] }],
      }]),
    node('welcome',
      'Then take these. Russets. Ugly, but they keep. The good fruit is up in the crowns where I cannot get at it any more.',
      [{ text: 'Thank you.', next: 'hub' }]),
    node('hub',
      'My husband planted these trees the year we came. They do not know he is gone. They flower, they set, they drop. Somebody ought to be here for it.',
      [
        { text: 'Why do you stay out here?', next: 'stay' },
        { text: 'Did my brother come through here?', next: 'beacon' },
        { text: 'Can I help with the apples?', next: 'windfall_offer', condition: whenQuest('odile_windfall', 'available') },
        {
          text: 'I brought your apples.', next: 'windfall_done', condition: whenQuest('odile_windfall', 'ready'),
          effects: [{ type: 'turn_in_quest', questId: 'odile_windfall' }],
        },
        { text: 'Those empty jars on the sill?', next: 'sweet_offer', condition: whenQuest('odile_something_sweet', 'available') },
        {
          text: 'Two jars of jam, as asked.', next: 'sweet_done', condition: whenQuest('odile_something_sweet', 'ready'),
          effects: [{ type: 'turn_in_quest', questId: 'odile_something_sweet' }],
        },
        { text: 'Could your seeds grow where I camp?', next: 'garden_offer', condition: whenQuest('odile_garden_afloat', 'available') },
        {
          text: 'The planter is set down. Come and see.', next: 'garden_done', condition: whenQuest('odile_garden_afloat', 'ready'),
          effects: [{ type: 'turn_in_quest', questId: 'odile_garden_afloat' }],
        },
        goodbye('I should get back on the water.'),
      ]),
    node('stay',
      'Fifty winters on this line. My daughter was born in that cabin. When my husband died they wanted me in town, and I found I had nowhere else I wanted to be.',
      [{ text: 'That is a reason.', next: 'hub' }]),
    node('beacon',
      'Red canoe. Came in out of the storm like a drowned cat and fixed my chair without being asked. That was his father all over. He went north in the morning. I counted the days. You are late. Past the Elbow the wind gets at you. Your father never crossed it without a float.',
      [{ text: 'Then I had better build one.', next: 'hub' }]),
    node('windfall_offer',
      'You can climb, I suppose. Six apples from the high branches and I will find you something from the seed tins. Jars too. I have more jars than sense.',
      [
        { text: 'Six apples. Done.', next: 'hub', effects: [{ type: 'accept_quest', questId: 'odile_windfall' }] },
        { text: 'Another time.', next: 'hub' },
      ]),
    node('windfall_done',
      'Look at that. Not a bruise. Here, seed for whatever you can make grow, and jars for whatever you can make keep.',
      [{ text: 'Glad to help.', next: 'hub' }]),
    node('sweet_offer',
      'Empty since the spring. I used to put up forty jars a summer. Berries, a fire, a jar and patience. Bring me two and I will know someone still has the knack.',
      [
        { text: 'Two jars of jam. I will try.', next: 'hub', effects: [{ type: 'accept_quest', questId: 'odile_something_sweet' }] },
        { text: 'Not just now.', next: 'hub' },
      ]),
    node('sweet_done',
      'Set properly, too. You did not rush it. Take the spare jars, and the good cloth from the linen press. I am not making curtains.',
      [{ text: 'It will be a sail before long.', next: 'hub' }]),
    node('garden_offer',
      'Earth is earth. A box, some clay in the bottom so it holds water, and seed. Make one, set it down wherever you camp, and I will sleep easier knowing the line carries on.',
      [
        { text: 'I will make a planter.', next: 'hub', effects: [{ type: 'accept_quest', questId: 'odile_garden_afloat' }] },
        { text: 'When I have the deck for it.', next: 'hub' },
      ]),
    node('garden_done',
      'A garden wherever you pitch your camp. My mother would have had words. Here, more seed, and apple rings for the trip.',
      [{ text: 'I will look after them.', next: 'hub' }]),
  ]),
};

const WREN: NpcDefinition = {
  id: 'wren',
  name: 'Wren',
  description: 'Keeps a fly-in fishing outpost, shut for the season. Rings the dock bell morning and night.',
  iconId: 'npc_wren',
  islandId: 'steeple_rock',
  spot: { along: -0.12, across: 0.5 },
  entries: [
    { condition: { notFlags: ['wren_taught_sailcloth'] }, nodeId: 'meet' },
    { nodeId: 'hub' },
  ],
  nodes: nodes([
    node('meet',
      'You came across the big lake in that? With one float? I watched you the whole way and rang the bell twice for luck. You want a sail. Paddling this water is how people get tired, and tired is how people get wet.',
      [{
        text: 'Can you show me how to make one?',
        next: 'taught',
        effects: [
          { type: 'set_flag', flag: 'wren_taught_sailcloth' },
          { type: 'set_flag', flag: 'wren_gave_cloth' },
          { type: 'give_items', items: [{ itemId: 'cloth', count: 4 }] },
        ],
      }]),
    node('taught',
      'Three widths of cloth, laid double. Cattail fiber for thread, flat seam, pulled tight enough to hum. Do it at a bench or you will sew it to your knee. Here, the outpost’s spare curtains. They were only keeping the dust company.',
      [{ text: 'A flat seam. Got it.', next: 'hub' }]),
    node('hub',
      'Bell’s rung. All is well. Or well enough.',
      [
        { text: 'Why keep ringing?', next: 'ringing' },
        { text: 'Did you see my brother?', next: 'tom' },
        { text: 'What is north of here?', next: 'north' },
        { text: 'That bell rope looks rough.', next: 'rope_offer', condition: whenQuest('wren_bell_rope', 'available') },
        {
          text: 'Four lengths of rope for the bell.', next: 'rope_done', condition: whenQuest('wren_bell_rope', 'ready'),
          effects: [{ type: 'turn_in_quest', questId: 'wren_bell_rope' }],
        },
        goodbye('Fair winds, Wren.'),
      ]),
    node('tom',
      'Red canoe, no float. I rang for him too. He said he would wave on his way back down. That was the 23rd. Nobody has waved.',
      [{ text: 'He will.', next: 'hub' }]),
    node('ringing',
      'Because a bell carries four miles over water. If one person out in the murk hears it and thinks, somebody is on the dock, then it is worth the rope. You heard it. So there.',
      [{ text: 'I did hear it.', next: 'hub' }]),
    node('north',
      'Camp Nine, up the west shore. Tink winters there and can build anything except a tidy pile. Past her the lake squeezes into the Draw, and past the Draw the water runs. It stands up in there. One float will not do. And past that, the fog. I have watched boats paddle into it and come back out an hour later swearing they never turned.',
      [{ text: 'So I need a light. And something to steer by.', next: 'hub' }]),
    node('rope_offer',
      'It is down to three strands and a prayer. If it parts, the dock loses its bell. Four lengths of good rope and I can splice a new one. I have a pennant you can fly for it. Red. You will be seen.',
      [
        { text: 'Four lengths. I will bring them.', next: 'hub', effects: [{ type: 'accept_quest', questId: 'wren_bell_rope' }] },
        { text: 'When I can spare it.', next: 'hub' },
      ]),
    node('rope_done',
      'Good hard lay, too. Listen to that tomorrow, it will ring clean. The pennant is yours. Fly it off the stern so I can pick you out.',
      [{ text: 'I will fly it.', next: 'hub' }]),
  ]),
};

const TINK: NpcDefinition = {
  id: 'tink',
  name: 'Tink',
  description: 'A prospector who winters at Camp Nine. Runs its smithy, and has a use for every bolt in the place.',
  iconId: 'npc_tink',
  islandId: 'scrapyard_bar',
  spot: { along: 0.25, across: -0.1 },
  entries: [
    { condition: { notFlags: ['tink_gave_wrench'] }, nodeId: 'meet' },
    { nodeId: 'hub' },
  ],
  nodes: nodes([
    node('meet',
      'Do not step on the left pile, that is the good pile. You are the one Wren has been ringing about. Sail up already? Then you are after something harder. Go on.',
      [{
        text: 'Wren says boats come back out of the fog. My brother went in.',
        next: 'wrench',
        effects: [{ type: 'set_flag', flag: 'tink_gave_wrench' }, { type: 'give_items', items: [{ itemId: 'wrench', count: 1 }] }],
      }]),
    node('wrench',
      'Then you need to hear where you are going. Some nights I get three clicks on my set, a gap, three clicks. From north. Somebody is keying a hand radio. I think you know who. A crystal set would hold it. Coil from a motor, a battery, wire, and a galena crystal. The only crystal I know of is in the dead set in the camp office, where the tote road leaves the camp. Door is rusted shut, so bring a bar. Take my spare wrench. The forge is yours to use, mind the left pile.',
      [{ text: 'Coil, battery, wire, crystal.', next: 'hub' }]),
    node('hub',
      'Everything here was something. Most of it can be something again.',
      [
        { text: 'How did you end up here?', next: 'here' },
        { text: 'Did my brother come by?', next: 'tom' },
        { text: 'Tell me about the radio again.', next: 'radio' },
        { text: 'Could I have a forge of my own?', next: 'hot_offer', condition: whenQuest('tink_hot_work', 'available') },
        {
          text: 'Charcoal and scrap, as agreed.', next: 'hot_done', condition: whenQuest('tink_hot_work', 'ready'),
          effects: [{ type: 'turn_in_quest', questId: 'tink_hot_work' }],
        },
        { text: 'What is under those floats on the water?', next: 'lifting_offer', condition: whenQuest('tink_heavy_lifting', 'available') },
        {
          text: 'The winch works. I hauled one up.', next: 'lifting_done', condition: whenQuest('tink_heavy_lifting', 'ready'),
          effects: [{ type: 'turn_in_quest', questId: 'tink_heavy_lifting' }],
        },
        goodbye('Back to it, then.'),
      ]),
    node('tom',
      'Red canoe. I sold him nails for one float and told him two. He built it here that night by lamplight and was gone before I was up.',
      [{ text: 'He never listens.', next: 'hub' }]),
    node('here',
      'I came up to prospect forty years ago and the camp shut the year after. Nobody came back for the gear, so I stayed with it. Somebody has to keep the batteries charged.',
      [{ text: 'Fair enough.', next: 'hub' }]),
    node('radio',
      'Long hull first, a set needs a dry shack on the stern. Coil from any motor with the wrench. Battery from the generator or the crawler. Wire is everywhere. The crystal is the hard one: the camp office, door rusted shut. Bring a bar.',
      [{ text: 'Long hull, then the shack.', next: 'hub' }]),
    node('hot_offer',
      'My old bellows are hanging on the jammer. I will part with them for fuel and stock: four charcoal, six scrap. Then stone and clay, set it down on good ground, and you are a blacksmith.',
      [
        { text: 'Four charcoal, six scrap. Deal.', next: 'hub', effects: [{ type: 'accept_quest', questId: 'tink_hot_work' }] },
        { text: 'Let me think about it.', next: 'hub' },
      ]),
    node('hot_done',
      'That will see me through the month. Bellows are yours. Oil the leather or I will hear about it.',
      [{ text: 'I will oil the leather.', next: 'hub' }]),
    node('lifting_offer',
      'Loads. Four that I know of, gone to the bottom: a chest off the depot skids, Wren’s outboard, a cook’s crate off our own landing, and now your brother’s pack in the fast water. Floats on every one. Build a winch on that long bow, bring one up, and show me. I have been carving something for whoever manages it.',
      [
        { text: 'A winch. I will show you.', next: 'hub', effects: [{ type: 'accept_quest', questId: 'tink_heavy_lifting' }] },
        { text: 'One thing at a time.', next: 'hub' },
      ]),
    node('lifting_done',
      'Ha! Straight up, no fouling. Here. Cedar, took me the winter. A loon, because they are the only ones up here who never complain.',
      [{ text: 'She goes on the bow.', next: 'hub' }]),
  ]),
};

/**
 * Tom, your brother (LORE.md ending A, BUILD.md section 8): on Whistle Rock by the red canoe, the ankle splinted with a
 * paddle shaft. Every line is the build sheet's, word for word. He sits on one spot like everyone else, beside the canoe
 * with a clear look down to the landing (`tests/tom.test.ts` holds the spot to dry, level ground with that view).
 */
const TOM: NpcDefinition = {
  id: 'tom',
  name: 'Tom',
  description: 'Your brother. A broken ankle, a holed canoe, and a lot of notes for next year.',
  iconId: 'npc_tom',
  islandId: 'whistle_rock',
  spot: { along: 0.3, across: 0.32 },
  entries: [
    { condition: { flags: ['beacon_lit'] }, nodeId: 'after' },
    { condition: { notFlags: ['tom_found'] }, nodeId: 'meet' },
    { nodeId: 'hub' },
  ],
  nodes: nodes([
    node('meet',
      'You. In Dad’s canoe. I would get up but the ankle says no. Do not look at my canoe, I know. Did you eat? Sit.',
      [{ text: 'What happened?', next: 'what', effects: [{ type: 'set_flag', flag: 'tom_found' }] }]),
    node('what',
      'Reef. I knew the way, so I did not look. Bow split, I went in to the knee and the ankle went. Four days of perch and three clicks a night. Your set is the first thing that ever answered.',
      [{ text: 'We are getting you home.', next: 'fire' }]),
    node('fire',
      'Not in that. Light Dad’s fire first. It is laid at the cairn on the top shore, and his stone is on top. The plane crosses on the first. One big smoky fire and they come down. Go on. I am not going anywhere.',
      [{ text: 'Back soon.', next: null }]),
    node('hub',
      'Fire first. The cairn, top shore. I will keep the loon company.',
      [{ text: 'On my way.', next: null }]),
    node('after',
      'They saw it. They will come down for me in the morning. Sit a minute.',
      [
        { text: 'How is the ankle?', next: 'ankle' },
        { text: 'Tell me about the trip.', next: 'trip' },
        { text: 'I will paddle a while.', next: null },
      ]),
    node('ankle',
      'Splinted with a paddle shaft. A carpenter’s splint, so at least it is square.',
      [{ text: 'Good.', next: 'after' }]),
    node('trip',
      'Day 2 I ate a perch raw to see if I could. Day 4 I crossed the big lake with no float because I had read about floats. Day 5 I ran the Chute because it was noon. Day 9 I knew the way. Write that down for next year.',
      [{ text: 'Next year we go together.', next: 'next' }]),
    node('next',
      'Next year we go together. You carry.',
      [{ text: 'Deal.', next: 'after' }]),
  ]),
};

export const NPCS: Record<NpcId, NpcDefinition> = { odile: ODILE, wren: WREN, tink: TINK, tom: TOM };

export const NPC_IDS: NpcId[] = ['odile', 'wren', 'tink', 'tom'];
