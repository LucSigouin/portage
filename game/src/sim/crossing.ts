/**
 * The rules of the authored crossing (`data/crossing.ts`): when the loons go quiet, the wind that follows, and Tom's
 * old paddle. One number is kept, `GameState.loonsQuietAt`, on the game's own clock, so every screen in a crew sees
 * the same wind and a paused game holds it still. The wind is the weather's own wind, turned and raised: the sail,
 * the trees and the sound follow it by themselves.
 */
import { CROSSING, TOMS_PADDLE } from '../data/crossing.ts';
import { TUNING } from '../data/tuning.ts';
import { WEATHER } from '../data/weather.ts';
import { shoreGap } from './country.ts';
import { emit, hasAttachment } from './inventory.ts';
import type { GameState, PlayerState } from './types.ts';
import { baseRoughnessAt, bearingDifference } from './world.ts';

const WIND_FROM = CROSSING.quietSeconds;
const WIND_FULL = WIND_FROM + CROSSING.riseSeconds;
const WIND_DROPS = WIND_FULL + CROSSING.blowSeconds;
const WIND_OVER = WIND_DROPS + CROSSING.dropSeconds;

const share = (value: number): number => Math.max(0, Math.min(1, value));

/** Seconds since the loons went quiet, or null before that. */
export function crossingSeconds(state: GameState): number | null {
  return state.loonsQuietAt === undefined ? null : Math.max(0, state.time - state.loonsQuietAt);
}

export type CrossingBeat = 'quiet' | 'wind' | null;

export function crossingBeat(state: GameState): CrossingBeat {
  const since = crossingSeconds(state);
  if (since === null || since >= WIND_OVER) return null;
  return since < WIND_FROM ? 'quiet' : 'wind';
}

/** How exposed the canoe is, 0 in the lee of a shore to 1 on open water. */
export function openness(x: number, z: number): number {
  return share((-shoreGap(x, z) - CROSSING.lee) / (CROSSING.open - CROSSING.lee));
}

/** How hard the wind blows on the canoe where it is now, 0 to 1. */
export function squallLevel(state: GameState): number {
  const since = crossingSeconds(state);
  if (since === null || since <= WIND_FROM || since >= WIND_OVER || state.canoe.beached) return 0;
  const { x, z } = state.canoe.position;
  const { water } = CROSSING;
  if (Math.hypot(x - water.x, z - water.z) > water.radius) return 0;
  const blowing = since < WIND_FULL ? (since - WIND_FROM) / CROSSING.riseSeconds
    : since > WIND_DROPS ? (WIND_OVER - since) / CROSSING.dropSeconds : 1;
  return blowing * openness(x, z);
}

/** The roughness the wind adds to the water under the canoe. Folded into the storm level (`weather.ts`). */
export const squallRoughness = (state: GameState): number => CROSSING.roughness * squallLevel(state);

/** The wind's shove on the canoe, metres per second along the way it blows. */
export const squallPush = (state: GameState): number => CROSSING.push * squallLevel(state);

/**
 * Water over the side a second, once the wind has had its say: a canoe steady enough for this lake takes no more from
 * the wind above the cap. What the lake itself throws in, on a hull not built for it, is not the wind's and stays.
 */
export function floodUnderSquall(state: GameState, flood: number, stability: number): number {
  if (flood <= 0 || state.canoe.waterLevel < CROSSING.swampCap || state.weather.kind === 'storm' || squallLevel(state) === 0) return flood;
  const { x, z } = state.canoe.position;
  return Math.max(0, baseRoughnessAt(x, z) - stability) * TUNING.canoe.floodPerSecondPerExcess;
}

/** True where a canoe coming out of the channel would hear the loons stop. */
function atTheMouth(state: GameState): boolean {
  const { position, heading, beached, speed } = state.canoe;
  const { mouth } = CROSSING;
  return !beached && speed > 0.5 && Math.hypot(position.x - mouth.x, position.z - mouth.z) < mouth.radius
    && Math.abs(bearingDifference(heading, CROSSING.outBearing)) < CROSSING.outSpread;
}

/** A hull that can take the wind, and no storm on the way to do it instead. */
function fitToCross(state: GameState): boolean {
  const { kind, nextKind, secondsRemaining } = state.weather;
  return (hasAttachment(state, 'outrigger_port') || hasAttachment(state, 'outrigger_starboard'))
    && kind !== 'storm' && (nextKind !== 'storm' || secondsRemaining > WIND_OVER);
}

/** One step of the crossing. Cheap: a few numbers until the crew is at the mouth, and nothing once it is over. */
export function stepCrossing(state: GameState, deltaSeconds: number): void {
  const { weather } = state;
  if (state.loonsQuietAt === undefined) {
    if (atTheMouth(state) && fitToCross(state)) state.loonsQuietAt = state.time;
    return;
  }
  const since = state.time - state.loonsQuietAt;
  const passed = (mark: number): boolean => since >= mark && since - deltaSeconds < mark;
  if (passed(WIND_FROM)) {
    weather.windTarget = Math.max(weather.windTarget, CROSSING.windSpeed);
    weather.windTurn = bearingDifference(CROSSING.windBearing, weather.windDirection);
  } else if (passed(WIND_DROPS)) {
    const { minimumWind, maximumWind } = WEATHER[weather.kind];
    weather.windTarget = (minimumWind + maximumWind) / 2;
  }
}

/** Are the loons of the channel calling close by, silent, or as they are anywhere? For the sound. */
export function loonsNow(state: GameState): 'usual' | 'near' | 'quiet' {
  if (crossingBeat(state) !== null) return 'quiet';
  const { mouth, loonsHeardMetres } = CROSSING;
  const { x, z } = state.canoe.position;
  return state.loonsQuietAt === undefined && fitToCross(state)
    && Math.hypot(x - mouth.x, z - mouth.z) < loonsHeardMetres ? 'near' : 'usual';
}

// --- Tom's old paddle -------------------------------------------------------------

/** Metres from the canoe to the paddle when it can be taken from here, or null. Nobody can walk to that pine. */
export function paddleInReach(state: GameState, player: PlayerState): number | null {
  if (state.flags.toms_paddle || player.mode !== 'canoe') return null;
  const { x, z } = state.canoe.position;
  const distance = Math.hypot(TOMS_PADDLE.x - x, TOMS_PADDLE.z - z);
  return distance <= TOMS_PADDLE.reach ? distance : null;
}

export function takePaddle(state: GameState, player: PlayerState): boolean {
  if (paddleInReach(state, player) === null) return false;
  state.flags.toms_paddle = true;
  emit(state, { type: 'paddle_found' }, player);
  return true;
}

/** What a power stroke costs with the paddle aboard, as a share of what it did. */
export const strokeEffort = (state: GameState): number => state.flags.toms_paddle ? 1 - TOMS_PADDLE.effortSaved : 1;
