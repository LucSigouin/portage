/**
 * Tom, your brother, on Whistle Rock (LORE.md ending A; BUILD.md section 8 for every line), and the last act's two rules:
 * when Dad's fire was lit, and the bush plane passing over it once (`sim/lastact.ts`, `data/lastact.ts`).
 */
import { describe, expect, it } from 'vitest';
import { ISLANDS_BY_ID, MAIN_QUESTS, NPCS, spotPosition } from '../src/data/index.ts';
import { LAST_ACT } from '../src/data/lastact.ts';
import { deserialize, serialize } from '../src/save/index.ts';
import { bodyBlocked, dispatch, drainEvents, selectDialogue, selectMap, terrainHeight } from '../src/sim/index.ts';
import type { GameState } from '../src/sim/index.ts';
import { build, give, newGame, run, standOn, teleport } from './support.ts';
import { talkToTom, tomSpot } from './tom-support.ts';

/** A crew at the last quest with everything but Tom and the fire done: on Whistle Rock, stocked. */
function atTheLastQuest(): GameState {
  const state = newGame();
  for (const quest of MAIN_QUESTS.slice(0, 11)) state.quests[quest.id].status = 'completed';
  state.quests.the_beacon.status = 'active';
  state.canoe.hullTier = 3;
  build(state, 'outrigger_port', 'outrigger_starboard', 'lantern_mast', 'radio');
  give(state, 'smoked_fish', 6, 'cargo');
  give(state, 'clean_water', 6, 'cargo');
  standOn(state, 'whistle_rock');
  run(state, {}, 0.5);
  drainEvents(state);
  return state;
}

function lightSignalFire(state: GameState): ReturnType<typeof drainEvents> {
  standOn(state, 'the_beacon');
  const dad = spotPosition(ISLANDS_BY_ID.the_beacon, NPCS.dad.spot);
  teleport(state, 'the_beacon', dad.x, dad.z + 1.8);
  drainEvents(state);
  expect(dispatch(state, { type: 'talk', npcId: 'dad' }).ok).toBe(true);
  expect(state.flags.dad_found).toBe(true);
  expect(selectDialogue(state)?.npcId).toBe('dad');
  expect(selectDialogue(state)?.text).toContain('If you ever need help, boys');
  dispatch(state, { type: 'end_dialogue' });
  return drainEvents(state);
}

describe('Tom', () => {
  it('is the build sheet’s Tom: on Whistle Rock, his description, his entries in order', () => {
    const tom = NPCS.tom;
    expect(tom).toMatchObject({ id: 'tom', name: 'Tom', iconId: 'npc_tom', islandId: 'whistle_rock' });
    expect(tom.description).toBe('Your brother. A broken ankle, a holed canoe, and a lot of notes for next year.');
    expect(tom.entries).toEqual([
      { condition: { flags: ['beacon_lit'] }, nodeId: 'after' },
      { condition: { notFlags: ['tom_found'] }, nodeId: 'meet' },
      { nodeId: 'hub' },
    ]);
    // Every node and every answer, word for word (BUILD.md section 8, "Tom").
    const said = Object.fromEntries(Object.values(tom.nodes).map((node) => [node.id, [node.text, ...node.options.map((option) => `${option.text} -> ${option.next}`)]]));
    expect(said).toEqual({
      meet: ['You. In Dad’s canoe. I would get up but the ankle says no. Do not look at my canoe, I know. Did you eat? Sit.', 'What happened? -> what'],
      what: ['Reef. I knew the way, so I did not look. Bow split, I went in to the knee and the ankle went. Four days of perch and three clicks a night. Your set is the first thing that ever answered.', 'We are getting you home. -> fire'],
      fire: ['Remember the signal fire Dad laid at the cairn? Light it for me. The pilot will see the smoke.', 'Back soon. -> null'],
      hub: ['Light Dad’s fire at the cairn, top shore. I’ll keep the loon company.', 'On my way. -> null'],
      after: ['They saw it. They will come down for me in the morning. Sit a minute.', 'How is the ankle? -> ankle', 'Tell me about the trip. -> trip', 'I will paddle a while. -> null'],
      ankle: ['Splinted with a paddle shaft. A carpenter’s splint, so at least it is square.', 'Good. -> after'],
      trip: ['Day 2 I ate a perch raw to see if I could. Day 4 I crossed the big lake with no float because I had read about floats. Day 5 I ran the Chute because it was noon. Day 9 I knew the way. Write that down for next year.', 'Next year we go together. -> next'],
      next: ['Next year we go together. You carry.', 'Deal. -> after'],
    });
    expect(tom.nodes.meet.options[0].effects).toEqual([{ type: 'set_flag', flag: 'tom_found' }]);
  });

  it('sits by the red canoe on dry, level rock, up from the landing', () => {
    const island = ISLANDS_BY_ID.whistle_rock;
    const spot = tomSpot();
    const canoe = spotPosition(island, island.landmarks.find((landmark) => landmark.kind === 'red_canoe')!.spot);
    expect(Math.hypot(spot.x - canoe.x, spot.z - canoe.z), 'by the canoe').toBeLessThan(2.5);
    // He watches the landing: nothing stands in the 4 m toward it (the first spot had him staring into his own hull).
    const landing = spotPosition(island, island.landing);
    const toward = Math.hypot(landing.x - spot.x, landing.z - spot.z);
    for (let along = 1; along <= 4; along += 0.25) {
      expect(bodyBlocked(spot.x + ((landing.x - spot.x) / toward) * along, spot.z + ((landing.z - spot.z) / toward) * along), `clear ${along} m toward the landing`).toBe(false);
    }
    const height = terrainHeight(spot.x, spot.z);
    expect(height, 'dry').toBeGreaterThan(0.5);
    for (let way = 0; way < 8; way += 1) {
      const angle = (way / 8) * Math.PI * 2;
      expect(Math.abs(terrainHeight(spot.x + Math.cos(angle) * 0.8, spot.z + Math.sin(angle) * 0.8) - height), 'level under him').toBeLessThan(0.12);
    }
  });

  it('meets you once: "What happened?" finds him (tom_met, once), then the fire is his word until it is lit', () => {
    const state = atTheLastQuest();
    expect(state.flags.tom_found).toBeUndefined();
    const opened = talkToTom(state, false);
    expect(opened).toContainEqual(expect.objectContaining({ type: 'dialogue_opened', npcId: 'tom' }));
    expect(selectDialogue(state)?.text).toMatch(/^You\. In Dad’s canoe\./);
    expect(state.quests.the_beacon.progress[2], 'Find Tom').toBe(1);
    dispatch(state, { type: 'choose_dialogue_option', optionIndex: 0 });
    const found = drainEvents(state);
    expect(found.filter((event) => event.type === 'tom_met')).toHaveLength(1);
    expect(state.flags.tom_found).toBe(true);
    expect(selectDialogue(state)?.text).toMatch(/^Reef\./);
    dispatch(state, { type: 'choose_dialogue_option', optionIndex: 0 });
    expect(selectDialogue(state)?.text).toMatch(/^Remember the signal fire Dad laid/);
    dispatch(state, { type: 'choose_dialogue_option', optionIndex: 0 });
    expect(state.players[0].dialogue).toBeNull();
    // Again: the short word, and no second meeting.
    const again = talkToTom(state, false);
    expect(selectDialogue(state)?.text).toBe('Light Dad’s fire at the cairn, top shore. I’ll keep the loon company.');
    expect(again.some((event) => event.type === 'tom_met')).toBe(false);
  });

  it('is on the map once found, not before', () => {
    const state = atTheLastQuest();
    state.discoveredIslands.push('whistle_rock');
    const tomOnMap = (): boolean => selectMap(state).markers.some((marker) => marker.kind === 'survivor' && marker.label === 'Tom');
    expect(tomOnMap()).toBe(false);
    talkToTom(state);
    expect(tomOnMap()).toBe(true);
  });

  it('has his after words once the fire is lit, and the trip told for next year', () => {
    const state = atTheLastQuest();
    talkToTom(state);
    lightSignalFire(state);
    expect(state.flags.beacon_lit).toBe(true);
    talkToTom(state, false);
    expect(selectDialogue(state)?.text).toBe('They saw it. They will come down for me in the morning. Sit a minute.');
    dispatch(state, { type: 'choose_dialogue_option', optionIndex: 1 });
    expect(selectDialogue(state)?.text).toMatch(/Write that down for next year\.$/);
    dispatch(state, { type: 'choose_dialogue_option', optionIndex: 0 });
    expect(selectDialogue(state)?.text).toBe('Next year we go together. You carry.');
  });
});

describe('the last act', () => {
  it('remembers Dad by the fire without marking him as a survivor', () => {
    const state = atTheLastQuest();
    talkToTom(state);
    lightSignalFire(state);
    state.discoveredIslands.push('the_beacon');
    expect(selectMap(state).markers.some(marker => marker.kind === 'survivor' && marker.islandId === 'the_beacon')).toBe(false);
    expect(dispatch(state, { type: 'talk', npcId: 'dad' }).ok).toBe(true);
    expect(selectDialogue(state)?.text).toContain('One stone every summer, boys');
    expect(drainEvents(state).some(event => event.type === 'game_completed')).toBe(false);
  });

  it('keeps when the fire was lit, and the plane passes over it once, on the clock, for the whole crew', () => {
    const state = atTheLastQuest();
    talkToTom(state);
    const lit = lightSignalFire(state);
    expect(lit.map((event) => event.type)).toContain('game_completed');
    expect(state.beaconLitAt).toBe(state.time);
    const litAt = state.time;
    // Nothing before its time.
    const early = run(state, {}, LAST_ACT.planeOverSeconds - 1);
    expect(early.some((event) => event.type === 'plane_passed')).toBe(false);
    expect(state.flags.plane_passed).toBeUndefined();
    const over = run(state, {}, 2);
    expect(over.filter((event) => event.type === 'plane_passed')).toHaveLength(1);
    expect(state.flags.plane_passed).toBe(true);
    expect(state.time - litAt).toBeGreaterThanOrEqual(LAST_ACT.planeOverSeconds);
    // Once: never again, and the lighting time stays as it was.
    const later = run(state, {}, 30);
    expect(later.some((event) => event.type === 'plane_passed')).toBe(false);
    expect(state.beaconLitAt).toBe(litAt);
  });

  it('keeps its clock through a save, and a fire lit before the plane was built brings no plane', () => {
    const state = atTheLastQuest();
    talkToTom(state);
    lightSignalFire(state);
    run(state, {}, 5);
    const loaded = deserialize(serialize(state, 0));
    expect(loaded.ok).toBe(true);
    const back = (loaded as { ok: true; state: GameState }).state;
    expect(back.beaconLitAt).toBe(state.beaconLitAt);
    expect(run(back, {}, LAST_ACT.planeOverSeconds).some((event) => event.type === 'plane_passed')).toBe(true);

    const older = atTheLastQuest();
    older.flags.beacon_lit = true;
    expect(run(older, {}, LAST_ACT.planeOverSeconds + 5).some((event) => event.type === 'plane_passed')).toBe(false);
    expect(older.flags.plane_passed).toBeUndefined();
  });

  it('times the card after the pass, the pass after the fire has caught', () => {
    expect(LAST_ACT.smokeSeconds).toBeLessThan(LAST_ACT.catchSeconds);
    // The smoke stands up before the plane comes out of the murk: it is what the plane answers.
    expect(LAST_ACT.smokeSeconds).toBeLessThan(LAST_ACT.planeOverSeconds + LAST_ACT.planeFrom);
    expect(LAST_ACT.catchSeconds).toBeLessThan(LAST_ACT.planeOverSeconds);
    expect(LAST_ACT.endingCardSeconds).toBeGreaterThan(LAST_ACT.planeOverSeconds);
    expect(LAST_ACT.endingCardSeconds).toBeLessThan(LAST_ACT.planeOverSeconds + LAST_ACT.planeTo);
  });
});

describe('a game saved before Tom', () => {
  it('has its three Bring-him-home steps fitted to four: Find Tom slots in third, the fire keeps its count', () => {
    const state = newGame();
    for (const quest of MAIN_QUESTS.slice(0, 11)) state.quests[quest.id].status = 'completed';
    state.quests.the_beacon = { status: 'active', progress: [12, 1, 0] };
    run(state, {}, 0.5);
    expect(state.quests.the_beacon.progress).toEqual([12, 1, 0, 0]);
    expect(state.quests.the_beacon.progress.every(Number.isFinite)).toBe(true);
  });
});
