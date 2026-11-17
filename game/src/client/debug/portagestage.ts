/**
 * `?shot=portage`: the canoe carried over a portage trail, for pictures of the look's part of the carry
 * (`look/portage.ts`). The rules for the carry are another branch's (map-s6), so this stage sets their one field,
 * `canoe.portagedBy`, by hand, through the same narrow cast the look reads it with.
 *
 * - Left alone: on the first portage trail (`COUNTRY.links`), 45% of the way along, facing along it toward the far lake.
 * - `&x=&z=&h=`: carried at that point, facing that bearing (a trail's end at a shore, say).
 * - `&crew=N` (2 to 4): the whole crew carries, the leader first. `&cast=` dresses them as for any staged shot.
 *
 * Every carrier stands where the look puts them (`planCarry`), so the camera follows the leader under the bow.
 */
import { characterOf } from '../../data/index.ts';
import { COUNTRY } from '../../data/country.ts';
import { HULL_TIERS } from '../../data/index.ts';
import { groundHeight } from '../../sim/index.ts';
import type { GameState } from '../../sim/index.ts';
import { makeHullShape } from '../../look/b2/canoe.js';
import { planCarry } from '../../look/portage.ts';
import { parseDebugParameters } from './parameters.ts';
import { addIdleCrew, stageShot } from './staging.ts';
import type { ShotAsk, StagedShot } from './staging.ts';

/** How far along the first portage trail the shot stands, as a share of its length. */
export const PORTAGE_SHOT_ALONG = 0.45;

/** A point a share of the way along a trail, and the bearing of the trail there. */
export function alongTrail(path: readonly { x: number; z: number }[], share: number): { x: number; z: number; heading: number } {
  const lengths = path.slice(1).map((point, index) => Math.hypot(point.x - path[index].x, point.z - path[index].z));
  let left = share * lengths.reduce((sum, length) => sum + length, 0);
  for (let index = 0; index < lengths.length; index += 1) {
    const [from, to] = [path[index], path[index + 1]];
    if (left <= lengths[index] || index === lengths.length - 1) {
      const part = Math.min(1, left / lengths[index]);
      return { x: from.x + (to.x - from.x) * part, z: from.z + (to.z - from.z) * part, heading: Math.atan2(to.x - from.x, -(to.z - from.z)) };
    }
    left -= lengths[index];
  }
  return { x: path[0].x, z: path[0].z, heading: 0 };
}

/** Put the canoe on the shoulders of `state`'s players, leader first, at a point. */
export function carryAt(state: GameState, point: { x: number; z: number; heading: number }): GameState {
  const canoe = state.canoe;
  canoe.position = { x: point.x, y: groundHeight(point.x, point.z), z: point.z };
  canoe.heading = point.heading;
  canoe.speed = 0;
  canoe.pitch = 0;
  canoe.roll = 0;
  canoe.beached = false;
  canoe.sailRaised = false;
  canoe.waterLevel = 0;
  (canoe as { portagedBy?: number[] }).portagedBy = state.players.slice(0, 4).map((player) => player.id);
  const plan = planCarry(point, point.heading, canoe.hullTier, makeHullShape(HULL_TIERS[canoe.hullTier].dimensions),
    state.players.slice(0, 4).map((player) => ({ id: player.id, character: characterOf(player) })), groundHeight);
  for (const carrier of plan.carriers) {
    const player = state.players.find((candidate) => candidate.id === carrier.id);
    if (!player) continue;
    player.mode = 'foot';
    player.seat = null;
    player.heading = point.heading;
    player.position = { x: carrier.x, y: carrier.y, z: carrier.z };
  }
  return state;
}

export function stagePortage(seed: number, ask: ShotAsk): StagedShot {
  const trail = COUNTRY.links.find((link) => link.kind === 'portage');
  const point = ask.point ?? (trail && trail.kind === 'portage' ? alongTrail(trail.path, PORTAGE_SHOT_ALONG) : { x: 0, z: 0, heading: 0 });
  const shot = stageShot('at', seed, { point });
  const state = shot.state as GameState;
  const crew = typeof location === 'undefined' ? 1 : parseDebugParameters(location.search).crew;
  addIdleCrew(state, crew);
  return { state: carryAt(state, point), panel: null, camera: { pitch: 0.36, distance: 9.5, yawOffset: 0.8 } };
}
