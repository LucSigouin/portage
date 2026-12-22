/**
 * The last act's staged shots (wave 7), for pictures of Tom, the fire and the plane:
 *
 * - `?shot=tom`: on Whistle Rock at dusk, two and a half metres from Tom on the landing's side, facing him, the red canoe beside him.
 * - `?shot=fire`: at the cairn at dusk, 30 s after Dad's fire was lit: roaring, the smoke standing up.
 * - `?shot=plane`: the same, 3 s before the plane is over the fire, coming at the viewer.
 * - `?shot=ending`: the ending card, the fire burning behind it.
 *
 * The crew has done quest 11 (the bot plays it) and the rest is set by hand: stocked, Tom found, the fire lit at a
 * chosen moment on the clock (`beaconLitAt`), the signal wood used up, as the rules leave them.
 */
import { NODES_BY_ID, NODE_IDS, NPCS, spotPosition, ISLANDS_BY_ID } from '../../data/index.ts';
import { LAST_ACT } from '../../data/lastact.ts';
import { drainEvents, freeSpotNear } from '../../sim/index.ts';
import type { GameState } from '../../sim/index.ts';
import { beachAt, gameAfterQuest, setClock, setWeather, teleport } from './staging.ts';
import type { StagedShot } from './staging.ts';
import type { ShotName } from './parameters.ts';

/** Stand on foot `away` metres from a point, on its clearest side, facing it. */
function standFacing(state: GameState, islandId: Parameters<typeof teleport>[1], target: { x: number; z: number }, away: number, toward: { x: number; z: number }): void {
  const dx = toward.x - target.x;
  const dz = toward.z - target.z;
  const length = Math.hypot(dx, dz) || 1;
  const want = { x: target.x + (dx / length) * away, z: target.z + (dz / length) * away };
  const stand = freeSpotNear(want.x, want.z, 2) ?? want;
  teleport(state, islandId, stand.x, stand.z);
  state.players[0].heading = Math.atan2(target.x - stand.x, -(target.z - stand.z));
}

export function stageLastAct(name: ShotName, seed: number): StagedShot {
  const state = gameAfterQuest(seed, 'through_the_narrows');
  setWeather(state, 'clear');
  setClock(state, 19.4);
  state.flags.tom_found = true;
  state.quests.the_beacon.progress = [12, 1, 1, 0];
  if (name === 'tom') {
    beachAt(state, 'whistle_rock');
    const island = ISLANDS_BY_ID.whistle_rock;
    const tom = spotPosition(island, NPCS.tom.spot);
    // Coming up from the landing, as a player finds him: he looks your way, the canoe beside him.
    standFacing(state, 'whistle_rock', tom, 2.4, spotPosition(island, island.landing));
    drainEvents(state);
    return { state, panel: null, camera: { pitch: 0.16, distance: 3.6, yawOffset: 0.5 } };
  }
  // The fire, lit a while ago by the clock: the quest done, the wood used up, as the rules leave them.
  const since = name === 'plane' ? LAST_ACT.planeOverSeconds - 3 : name === 'ending' ? LAST_ACT.endingCardSeconds + 1 : 30;
  state.quests.the_beacon = { status: 'completed', progress: [12, 1, 1, 1] };
  state.flags.dad_found = true;
  state.flags.beacon_lit = true;
  state.beaconLitAt = state.time - since;
  if (since >= LAST_ACT.planeOverSeconds) state.flags.plane_passed = true;
  state.nodes[NODE_IDS.beaconLamp] = { readyAt: [null], leftover: [] };
  beachAt(state, 'the_beacon');
  const fire = NODES_BY_ID[NODE_IDS.beaconLamp].position;
  const landing = spotPosition(ISLANDS_BY_ID.the_beacon, ISLANDS_BY_ID.the_beacon.landing);
  // Far enough back to see the column whole; for the plane, close, as a player who just lit it stands.
  standFacing(state, 'the_beacon', fire, name === 'plane' ? 9 : 26, landing);
  drainEvents(state);
  return { state, panel: name === 'ending' ? 'credits' : null, camera: { pitch: name === 'plane' ? 0.02 : 0.12, distance: 7.5, yawOffset: 0.25 } };
}
