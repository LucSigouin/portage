import { describe, expect, it } from 'vitest';
import { MAIN_QUESTS, TUNING } from '../src/data/index.ts';
import { DADS_SPOT_QUESTS } from '../src/data/quests.ts';
import { GATE_END } from '../src/data/gate.ts';
import { waterPartAt } from '../src/bot/navigation.ts';
import { BOT_SEED, CAREFUL, CARELESS, HUMAN_TIME_FACTOR, createBotDriver, formatReport, runBot } from '../src/bot/bot.ts';
import type { BotReport } from '../src/bot/bot.ts';
import { FIXED_STEP, createGame, drainEvents, portageSpeed, step } from '../src/sim/index.ts';

const SEED = BOT_SEED;

/**
 * The careful bot's minutes of play, measured with the faster sail and portage, with and without
 * the side quests. The runs are deterministic: the same tree plays the same game to the step. A
 * pin is the measured number with room for what moves it when the game is retuned: the weather. A single run swings
 * by a quarter of an hour either way when anything shifts the clock (the line this file always held), so the main
 * line is pinned at 15 minutes either side. With the side quests on the run is twice as long, ten carries and five side
 * lakes besides, and swings further: one change to how long the bot rests before a carry (a minute or so a carry)
 * moved the six seeds by -26 to +28 minutes, each run meeting different weather after it. So 30 minutes either side.
 *
 * Measured again on 2026-12-21, with four canoe parts in the main line (feedback 62). It was already quicker than its pins
 * before them (79.7 on average when pinned, 67.4 that day); with them it is 64.7: the cargo rack comes four quests sooner.
 * And again the same day with the wind on the way to Bell Dock (feedback 63): 69.6 on average. Seed 3 now meets a storm on the
 * way to Fast water and sits it out, which is most of what moved.
 * Remeasured on 2026-12-22 with the 147 m shore trail at The Gate and ingredients held for stock food.
 */
// With Odile on the cove and the Button Carry at her former landing.
const MEASURED_MAIN_LINE: Record<number, number> = { 3: 64.6, 1: 63.6, 2: 89.6, 7: 77.0, 20: 76.9, 33: 69.8 };
const MEASURED_WITH_SIDE_QUESTS: Record<number, number> = { 3: 124.7, 1: 101.8, 2: 111.8, 7: 106.6, 20: 101.1, 33: 112.9 };
const MAIN_LINE_MARGIN = 15;
const SIDE_QUESTS_MARGIN = 30;

function expectCleanRun(report: BotReport): void {
  expect(report.stoppedBecause).toBeNull();
  expect(report.completed).toBe(true);
  expect(report.state.flags.beacon_lit).toBe(true);
  expect(report.fails).toBe(0);
  expect(report.quests.map((quest) => quest.questId)).toEqual(MAIN_QUESTS.map((quest) => quest.id));
  for (const quest of report.quests) {
    expect(quest.fails, quest.name).toBe(0);
    expect(quest.lowestHunger, `${quest.name} hunger`).toBeGreaterThan(0);
    expect(quest.lowestThirst, `${quest.name} thirst`).toBeGreaterThan(0);
    expect(quest.lowestEnergy, `${quest.name} energy`).toBeGreaterThan(0);
    expect(quest.highestWaterLevel, `${quest.name} water`).toBeLessThan(100);
  }
  const times = report.quests.map((quest) => quest.completedAtSeconds);
  expect([...times].sort((first, second) => first - second)).toEqual(times); // quests finish in order
}

describe('the headless bot', () => {
  // Was 65 to 180, printed and not pinned since the lake country (stage 3c); pinned again in stage 10 (wave 8):
  // measured 64.6 minutes on seed 3, 15 minutes either side (see MEASURED_MAIN_LINE).
  it('plays the main line to the Beacon on Standard without a single fail, within its measured range', () => {
    const report = runBot({ seed: SEED, difficulty: 'standard' });
    console.log(`\n${formatReport(report)}\n`);
    expectCleanRun(report);
    const minutes = report.totalSeconds / 60;
    expect(minutes).toBeGreaterThanOrEqual(MEASURED_MAIN_LINE[SEED]! - MAIN_LINE_MARGIN);
    expect(minutes).toBeLessThanOrEqual(MEASURED_MAIN_LINE[SEED]! + MAIN_LINE_MARGIN);
    // The switch is off by default: no side quest, only the carry at The Gate.
    expect(report.sideQuests).toEqual([]);
    for (const quest of DADS_SPOT_QUESTS) expect(report.state.quests[quest.id].status, quest.id).not.toBe('completed');
    // It really built the canoe up: both outriggers, sail, rudder, radio, lantern, long hull.
    expect(report.state.canoe.hullTier).toBe(3);
    for (const attachmentId of ['outrigger_port', 'outrigger_starboard', 'mast_sail', 'rudder', 'radio', 'lantern_mast', 'cargo_rack', 'fishing_rig', 'firebox', 'canopy'] as const) {
      expect(report.state.canoe.attachments, attachmentId).toContain(attachmentId);
    }
    expect(report.state.camp.map(piece => piece.station)).toEqual(expect.arrayContaining(['bench', 'smoker']));
    expect(report.distancePaddled).toBeGreaterThan(5000);
    expect(HUMAN_TIME_FACTOR).toBeGreaterThan(1);
  });

  it('does it on other seeds too: different loot and weather, same result', () => {
    const minutes: number[] = [];
    for (const seed of [1, 2, 7, 20, 33]) {
      const report = runBot({ seed });
      expectCleanRun(report);
      minutes.push(report.totalSeconds / 60);
    }
    console.log(`other seeds, minutes of play: ${minutes.map((value) => value.toFixed(1)).join(', ')}`);
    // Weather moves a single run by a quarter of an hour either way; the average holds the target. Was a mean of 65 to
    // 180 and each over 55 and under 180; pinned to the measured runs (mean of these five 67.4).
    const mean = minutes.reduce((sum, value) => sum + value, 0) / minutes.length;
    expect(mean).toBeGreaterThanOrEqual(57.4);
    expect(mean).toBeLessThanOrEqual(77.4);
    [1, 2, 7, 20, 33].forEach((seed, index) => {
      expect(minutes[index], `seed ${seed}`).toBeGreaterThanOrEqual(MEASURED_MAIN_LINE[seed]! - MAIN_LINE_MARGIN);
      expect(minutes[index], `seed ${seed}`).toBeLessThanOrEqual(MEASURED_MAIN_LINE[seed]! + MAIN_LINE_MARGIN);
    });
  });

  it('finishes on Relaxed as well', () => {
    expectCleanRun(runBot({ seed: SEED, difficulty: 'relaxed' }));
  });

  it('is repeatable: the same seed plays the same game', () => {
    const first = runBot({ seed: 5, untilQuest: 'steady_now' });
    const second = runBot({ seed: 5, untilQuest: 'steady_now' });
    expect(first.totalSeconds).toBe(second.totalSeconds);
    expect(first.state).toEqual(second.state);
  });
});

describe('a careless player', () => {
  it('is the same bot with worse habits, and the careful bot is the default', () => {
    expect(runBot({ seed: 5, untilQuest: 'stop_the_leak' }).state).toEqual(runBot({ seed: 5, untilQuest: 'stop_the_leak', habits: CAREFUL }).state);
    // Slow to eat and drink, late to bail, quick to spend energy, and given to lapses.
    expect(CARELESS.eatBelow).toBeLessThanOrEqual(TUNING.survival.lowMeterWarning);
    expect(CARELESS.drinkBelow).toBeLessThanOrEqual(TUNING.survival.lowMeterWarning);
    expect(CARELESS.bailAt).toBeGreaterThan(TUNING.canoe.swampWarningLevel);
    expect(CARELESS.bailUntil).toBeGreaterThan(CAREFUL.bailUntil);
    expect(CARELESS.powerUntil).toBeLessThan(TUNING.survival.lowMeterWarning);
    expect(CARELESS.hesitation).toBeGreaterThan(0);
    expect(CARELESS.detourEvery).toBeGreaterThan(0);
    expect(CARELESS.wanderEvery).toBeGreaterThan(0);
    expect(CARELESS.wasteEvery).toBeGreaterThan(0);
    expect(CARELESS.ignoresForecast).toBe(true);
  });

  it('still lights the Beacon on all six seeds: slower, under the warnings, failing now and then but never stuck', () => {
    const lines: string[] = [];
    let fails = 0;
    for (const seed of [BOT_SEED, 1, 2, 7, 20, 33]) {
      const report = runBot({ seed, habits: CARELESS, maximumSeconds: 6 * 3600 });
      expect(report.stoppedBecause, `seed ${seed}`).toBeNull();
      expect(report.completed, `seed ${seed}`).toBe(true);
      expect(report.quests.map((quest) => quest.questId)).toEqual(MAIN_QUESTS.map((quest) => quest.id));
      const minutes = report.totalSeconds / 60;
      const lowestEnergy = Math.min(...report.quests.map((quest) => quest.lowestEnergy));
      const lowestFed = Math.min(...report.quests.map((quest) => Math.min(quest.lowestHunger, quest.lowestThirst)));
      lines.push(`seed ${seed}: ${minutes.toFixed(1)} min, ${report.fails} fails, lowest energy ${lowestEnergy.toFixed(0)}, lowest hunger or thirst ${lowestFed.toFixed(0)}`);
      // It really played carelessly: its meters went under the warning line, where the careful bot's never go.
      expect(lowestEnergy, `seed ${seed} energy`).toBeLessThan(TUNING.survival.lowMeterWarning);
      expect(lowestFed, `seed ${seed} hunger and thirst`).toBeLessThan(TUNING.survival.lowMeterWarning);
      // It pays in time, not in a wall: under five hours, and a fail is an accident, not a habit.
      // Its runs swing with the weather it blunders into. Over thirty seeds it failed 0.6 to 0.8
      // times a run, 4 at the very worst, so the lines below are drawn well clear of that.
      expect(minutes, `seed ${seed} minutes`).toBeGreaterThan(70);
      expect(minutes, `seed ${seed} minutes`).toBeLessThan(300);
      expect(report.fails, `seed ${seed} fails`).toBeLessThanOrEqual(6);
      fails += report.fails;
    }
    console.log(`careless bot:\n${lines.join('\n')}`);
    expect(fails).toBeLessThanOrEqual(15);
  });

  it('is repeatable too: its lapses come from its own dice, seeded by the game', () => {
    const first = runBot({ seed: 5, untilQuest: 'a_proper_edge', habits: CARELESS });
    const second = runBot({ seed: 5, untilQuest: 'a_proper_edge', habits: CARELESS });
    expect(first.state).toEqual(second.state);
    expect(first.state).not.toEqual(runBot({ seed: 5, untilQuest: 'a_proper_edge' }).state);
  });
});

describe('the bot after a fail', () => {
  it('picks itself up: capsized mid-crossing, it wakes ashore, plans again and finishes the quest', () => {
    const state = createGame(BOT_SEED);
    const lines: string[] = [];
    // The first crossing: to Cabin Roofs for the hatchet head (bark no longer needs one: Home Knoll's birches give it).
    const driver = createBotDriver(state, { untilQuest: 'a_proper_edge', log: (line) => lines.push(line) });
    let swamped = false;
    for (let input = driver.next(); input !== null; input = driver.next()) {
      step(state, input, FIXED_STEP);
      drainEvents(state);
      // Out on the water between the islands, with the hull patched: fill it to the brim, once.
      if (!swamped && state.quests.a_proper_edge.status === 'active' && !state.canoe.beached
        && state.players[0].mode === 'canoe' && state.canoe.position.x < -120) {
        // Over the brim, so the can it is about to pick up cannot save it.
        state.canoe.waterLevel = TUNING.canoe.capsizeLevel + 5;
        swamped = true;
      }
      if (state.playedSeconds > 3600) break;
    }
    expect(swamped).toBe(true);
    expect(state.statistics.fails).toBe(1);
    expect(lines.some((line) => line.includes('washed ashore: picking up again'))).toBe(true);
    expect(driver.stoppedBecause).toBeNull();
    expect(state.quests.a_proper_edge.status).toBe('completed');
    expect(state.tools).toContain('hatchet');
  });
});

describe('the bot and the wild trees', () => {
  // Every tree and stone is a spot now (Luc's bugfix list, round 2), and the bot gathers from them as a player
  // would: Home Knoll's own birches give the bark, so the first crossing is for the hatchet head, not the bark.
  it('peels and scrapes the trees by its own camp for the leak, and never goes to Birch Islet for it', () => {
    const state = createGame(BOT_SEED);
    const driver = createBotDriver(state, { untilQuest: 'stop_the_leak' });
    const wild: string[] = [];
    const landedOn = new Set<string>();
    for (let input = driver.next(); input !== null; input = driver.next()) {
      step(state, input, FIXED_STEP);
      for (const event of drainEvents(state)) {
        if (event.type === 'node_depleted' && /\.(scatter|dressing)\./.test(event.nodeId)) wild.push(event.nodeId);
        if (event.type === 'landed' && event.islandId) landedOn.add(event.islandId);
      }
    }
    expect(driver.stoppedBecause).toBeNull();
    expect(state.quests.stop_the_leak.status).toBe('completed');
    expect(wild.length).toBeGreaterThan(0);
    expect(wild.every((nodeId) => nodeId.startsWith('home_knoll.'))).toBe(true);
    expect([...landedOn]).toEqual(['home_knoll']);
  });
});

describe('the bot on the side lakes (wave 8: it learns the carries)', () => {
  // One seed a test: a run with the side quests is twice a main line, and the unit suite's limit is per test.
  it.each([BOT_SEED, 1, 2, 7, 20, 33])('seed %i: takes Dad\'s five spots and his envelope over the carries besides the main line, without a fail', (seed) => {
    const report = runBot({ seed, sideQuests: true });
    expectCleanRun(report);
    // All six side quests, each once: the five spots, then the envelope with the fifth.
    expect(report.sideQuests.map((side) => side.questId).sort()).toEqual(DADS_SPOT_QUESTS.map((quest) => quest.id).sort());
    for (const quest of DADS_SPOT_QUESTS) expect(report.state.quests[quest.id].status, quest.id).toBe('completed');
    for (const keepsake of ['dads_spoon', 'berry_pail', 'chain_link', 'pilot_compass', 'dads_tin'] as const) {
      expect(report.state.keyItems[keepsake], keepsake).toBe(1);
    }
    // No canoe left on a side lake: it ends on the chain's water, set down, its crew aboard or beside it.
    expect(waterPartAt(report.state.canoe.position)).toBe(waterPartAt(GATE_END));
    expect(report.state.canoe.portagedBy).toEqual([]);
    const minutes = report.totalSeconds / 60;
    console.log(`seed ${seed} with the side quests: ${minutes.toFixed(1)} min (main line alone ${MEASURED_MAIN_LINE[seed]})`);
    expect(minutes).toBeGreaterThanOrEqual(MEASURED_WITH_SIDE_QUESTS[seed]! - SIDE_QUESTS_MARGIN);
    expect(minutes).toBeLessThanOrEqual(MEASURED_WITH_SIDE_QUESTS[seed]! + SIDE_QUESTS_MARGIN);
  });

  it('crosses a carry as a player does: lift, walk the trail under the canoe, set down, board; nothing jumps', () => {
    const state = createGame(BOT_SEED);
    // Up to the fifth main quest: the side trips start there, the two calm side lakes first (four carries).
    const driver = createBotDriver(state, { sideQuests: true, untilQuest: 'a_proper_edge' });
    const sent: string[] = [];
    let lastCanoe = { ...state.canoe.position };
    let lastPlayer = { ...state.players[0].position };
    let carriedSteps = 0;
    let biggestJump = 0;
    for (let input = driver.next(); input !== null; input = driver.next()) {
      step(state, input, FIXED_STEP);
      for (const event of drainEvents(state)) {
        if (event.type === 'portage_lifted' || event.type === 'portage_set_down' || event.type === 'washed_ashore') sent.push(event.type);
      }
      if (state.players[0].mode === 'portage') carriedSteps += 1;
      const canoeJump = Math.hypot(state.canoe.position.x - lastCanoe.x, state.canoe.position.z - lastCanoe.z);
      const playerJump = Math.hypot(state.players[0].position.x - lastPlayer.x, state.players[0].position.z - lastPlayer.z);
      biggestJump = Math.max(biggestJump, canoeJump, playerJump);
      lastCanoe = { ...state.canoe.position };
      lastPlayer = { ...state.players[0].position };
    }
    expect(driver.stoppedBecause).toBeNull();
    expect(state.quests.dads_spot_1.status).toBe('completed');
    expect(state.quests.dads_spot_2.status).toBe('completed');
    expect(state.quests.a_proper_edge.status).toBe('completed');
    // Across The Gate, then in and out of Hourglass Pond and Button Lake.
    expect(sent).toEqual(Array.from({ length: 5 }, () => ['portage_lifted', 'portage_set_down']).flat());
    // The trails are 245 and 233 m, each walked twice under the canoe at no more than the solo carry speed.
    expect(carriedSteps * FIXED_STEP).toBeGreaterThan((2 * (245 + 233)) / portageSpeed(1, 0));
    // Nothing is put anywhere by hand: no step moves the canoe or the player further than the rules ever do in one
    // step (a lift brings the hull's middle onto the lifter, at most the 3.2 m of the board's reach; boarding and
    // stepping out are within it too).
    expect(biggestJump).toBeLessThanOrEqual(TUNING.canoe.boardRange + 0.5);
  });
});
