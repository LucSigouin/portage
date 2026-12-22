import { isPilotPage } from '../data/pilot.ts';
import type { PilotPage } from '../data/pilot.ts';
import { TUNING } from '../data/tuning.ts';
import type { IslandId, LandmarkKind } from '../data/types.ts';
import { ISLANDS_BY_ID, spotPosition } from '../data/world.ts';
import { failure, success } from './crafting.ts';
import { earnFinish } from './finishes.ts';
import { emit } from './inventory.ts';
import type { CommandResult, GameState, PlayerState } from './types.ts';

/** Metres in the placed landmark's frame. The wreck's list and the
 * offset of the veranda are baked into the model, as in data/nodes.ts.
 * The outward normal keeps a reader on the right side of the object. */
function at(islandId: IslandId, kind: LandmarkKind, dx: number, dy: number, dz: number, nx: number, nz: number) {
  const island = ISLANDS_BY_ID[islandId];
  const place = island.landmarks.find(l => l.kind === kind)!;
  const origin = spotPosition(island, place.spot);
  const yaw = -(island.rotation + place.bearing);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return {
    islandId, origin, x: origin.x + dx * c + dz * s, height: dy, z: origin.z - dx * s + dz * c,
    normalX: nx * c + nz * s, normalZ: -nx * s + nz * c,
  };
}

export const PILOT_SPOTS = {
  pilot_log: at('fire_tower_ridge', 'ranger_hut', .65, .825, -1.619, 0, -1),
  pilot_tin: at('plane_bay', 'bush_plane', -1.13, 1.56, 1.01, -1, .15),
} as const;

export function pageOnIsland(id: IslandId | null): PilotPage | null {
  if (id === 'fire_tower_ridge') return 'pilot_log';
  if (id === 'plane_bay') return 'pilot_tin';
  return null;
}

/** A filed page is read in the book from then on. Leave the action
 * key free for the engine and Dad's compass cache. */
export function pilotReach(state: GameState, player: PlayerState, page: PilotPage): number | null {
  const spot = PILOT_SPOTS[page];
  if (state.flags[page] || player.mode !== 'foot' || player.islandId !== spot.islandId) return null;
  const dx = player.position.x - spot.x, dz = player.position.z - spot.z;
  if (dx * spot.normalX + dz * spot.normalZ < -.2) return null;
  const distance = Math.hypot(dx, dz);
  return distance <= TUNING.foot.nodeRange ? distance : null;
}

export function readPilot(state: GameState, player: PlayerState, page: PilotPage): CommandResult {
  if (!isPilotPage(page)) return failure('unknown_id');
  if (pilotReach(state, player, page) === null) return failure('nothing_in_reach');
  if (page === 'pilot_tin') earnFinish(state, 'pilot');
  else state.flags.pilot_log = true;
  state.lastPilotPage = { page, jars: state.bottlesFound.length };
  emit(state, { type: 'pilot_read', page }, player);
  return success();
}
