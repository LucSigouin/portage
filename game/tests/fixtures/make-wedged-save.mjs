// Makes `wedged-lake-cabin-roofs.json` again: a walker lodged in a corner of a roof at Cabin Roofs on the lake country.
//
//   node --experimental-strip-types tests/fixtures/make-wedged-save.mjs          (from the game folder)
//
// The island valley's `wedged-cabin-roofs.json` (the bot's own play, seed 3 at 17.6 minutes) is refused on the lake
// country, and the cabins stand elsewhere, on one level terrace. This one is made by the rules, not by the bot: a new
// game (seed 7), the canoe beached at Cabin Roofs' landing, the player stood by the east cabin's roof where its
// outline makes an inside corner and walked into it for two seconds with the keys held (`PUSH`). Where they stop is
// the save. The corner was found by `scratch/portage/map/s3e/tools/wedge3.ts` (24 such corners round the three roofs);
// the tests hold that it still holds a walker. Make it again when the roofs move or their outline is printed again.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const game = fileURLToPath(new URL('../..', import.meta.url));
const { serialize } = await import(`${game}src/save/index.ts`);
const { solidIndex, bodyBlocked } = await import(`${game}src/sim/solids.ts`);
const { createGame, step, drainEvents, landingBerth, terrainHeight, NEUTRAL_INPUT, FIXED_STEP } = await import(`${game}src/sim/index.ts`);

/** The keys held into the corner, and the corner in the east roof's own frame is found from this start beside it. */
export const PUSH = { moveX: 0.71, moveY: 0.71, cameraYaw: 0 };
const roofs = solidIndex().footprints.filter((footprint) => footprint.kind === 'cabin_roof' && footprint.islandId === 'cabin_roofs');
// The easternmost roof; the pocket is the free point beside it with solid on the most bearings toward `PUSH`.
const roof = roofs.reduce((east, next) => (next.x > east.x ? next : east));
const berthOf = (state) => landingBerth('cabin_roofs', state.canoe.hullTier);
/** A new game with the canoe beached at Cabin Roofs and the player walked from a point into the push for two seconds. */
function walkedIn(x, z) {
  const state = createGame(7, { difficulty: 'standard' });
  const berth = berthOf(state);
  Object.assign(state.canoe, { position: { x: berth.x, y: 0, z: berth.z }, heading: berth.heading, speed: 0, beached: true, waterLevel: 0, lastBeached: { ...berth, islandId: 'cabin_roofs' } });
  Object.assign(state.players[0], { mode: 'foot', seat: null, islandId: 'cabin_roofs', position: { x, y: terrainHeight(x, z), z } });
  state.weather.secondsRemaining = 99999;
  for (let count = 0; count < 120; count += 1) step(state, { ...NEUTRAL_INPUT, ...PUSH }, FIXED_STEP);
  drainEvents(state);
  return state;
}
/** How far a second more of the push moves the walker. */
function slips(state) {
  const corner = { ...state.players[0].position };
  const probe = structuredClone(state);
  for (let count = 0; count < 60; count += 1) step(probe, { ...NEUTRAL_INPUT, ...PUSH }, FIXED_STEP);
  return Math.hypot(probe.players[0].position.x - corner.x, probe.players[0].position.z - corner.z);
}

// The first free point beside the roof, row by row, with solid 6 cm off on the push's own bearing and 67 degrees to each
// side of it (an inside corner facing the push), from which the walk-in ends within half a metre and held.
let made = null;
const bearing = Math.atan2(PUSH.moveX, PUSH.moveY);
for (let dx = -8; dx <= 8 && !made; dx += 0.05) {
  for (let dz = -8; dz <= 8 && !made; dz += 0.05) {
    const x = roof.x + dx, z = roof.z + dz;
    if (bodyBlocked(x, z)) continue;
    if (![-3, -2, -1, 0, 1, 2, 3].every((turn) => bodyBlocked(x + Math.sin(bearing + turn * Math.PI / 8) * 0.06, z - Math.cos(bearing + turn * Math.PI / 8) * 0.06))) continue;
    const state = walkedIn(x, z);
    const { position } = state.players[0];
    if (Math.hypot(position.x - x, position.z - z) > 0.5 || slips(state) >= 0.01) continue;
    made = { state, start: { x, z } };
  }
}
if (!made) throw new Error('no inside corner at the east roof holds this push: find one with s3e/tools/wedge3.ts');
const { state, start } = made;
const corner = state.players[0].position;
writeFileSync(new URL('wedged-lake-cabin-roofs.json', import.meta.url), serialize(state, 0));
console.log(`wedged-lake-cabin-roofs.json: version ${state.version}, world ${state.worldId}, on foot at ${corner.x.toFixed(4)}, ${corner.z.toFixed(4)} (started ${start.x.toFixed(2)}, ${start.z.toFixed(2)}), a second more of the push moves ${slips(state).toFixed(4)} m`);
