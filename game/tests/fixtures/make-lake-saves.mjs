// Makes the lake country's save fixtures (`lake-seed<seed>-min<minute>.json`) again, from the game as it stands.
//
//   node --experimental-strip-types tests/fixtures/make-lake-saves.mjs          (from the game folder)
//
// It plays the headless bot on Standard from a new game and writes the save the game itself would write
// (`serialize(state, 0)`) the first step the played time passes each mark. Same seed, same build: same bytes.
// Make them again whenever a save would stop loading or stop being true to the world: a new `WORLD_ID` or
// `STATE_VERSION`, places or nodes moved (a saved player stands where the place was), or the bot's road changed.
// The island valley's fixtures (`save-*.json`, versions 1 to 4) are never made again: they stand for what players
// of the old world have in their browsers, and the tests hold that each one is refused.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const game = fileURLToPath(new URL('../..', import.meta.url));
const { createBotDriver } = await import(`${game}src/bot/bot.ts`);
const { serialize } = await import(`${game}src/save/index.ts`);
const { createGame, step, drainEvents, FIXED_STEP } = await import(`${game}src/sim/index.ts`);

/**
 * Seed, then the minutes of play to save at. As the bot plays today: seed 3 is afloat at 14 (early, the leaky hull, its
 * first crossing from Home Knoll) and at 32 (mid-game); seed 7 is ashore on Home Knoll at 12 and ashore far up the
 * chain, on Steeple Rock, at 57 (47 until the stations went ashore, wave B: the bot sets them down and takes them up). Two afloat, two ashore: if the bot's road changes, choose marks that keep both kinds.
 * (Until the bot was mended and the start moved to 100 m off Home Knoll's beach, seed 3 was afloat at 8 and at 30:
 * today it is ashore on Home Knoll from 0.7 to 13.1 minutes and ashore at the Boathouse from 25.5 to 30.2.)
 */
const MARKS = [[3, [14, 32]], [7, [12, 57]]];

for (const [seed, minutes] of MARKS) {
  const state = createGame(seed, { difficulty: 'standard' });
  const driver = createBotDriver(state);
  let next = 0;
  for (let input = driver.next(); input !== null && next < minutes.length; input = driver.next()) {
    step(state, input, FIXED_STEP);
    drainEvents(state);
    if (state.playedSeconds < minutes[next] * 60) continue;
    const name = `lake-seed${seed}-min${String(minutes[next]).padStart(3, '0')}.json`;
    writeFileSync(new URL(name, import.meta.url), serialize(state, 0));
    const done = Object.values(state.quests).filter((quest) => quest.status === 'completed').length;
    const player = state.players[0];
    console.log(`${name}: version ${state.version}, world ${state.worldId}, ${done} quests done, hull ${state.canoe.hullTier}, `
      + `${state.canoe.attachments.length} attachments, ${player.mode} at ${player.islandId ?? 'no place'}, canoe ${state.canoe.beached ? 'beached' : 'afloat'}`);
    next += 1;
  }
  if (next < minutes.length) {
    console.error(`seed ${seed}: the bot stopped at ${(state.playedSeconds / 60).toFixed(1)} min, before the ${minutes[next]} min mark`);
    process.exitCode = 1;
  }
}
