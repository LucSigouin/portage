import { riverVelocity } from './river.ts';
import { bonus } from './perks.ts';
import { ATTACHMENTS, HULL_TIERS } from '../data/canoe.ts';
import type { IslandId } from '../data/types.ts';
import { ISLANDS } from '../data/world.ts';
import { TUNING } from '../data/tuning.ts';
import { WEATHER } from '../data/weather.ts';
import { floodUnderSquall, squallPush } from './crossing.ts';
import { emit, hasAttachment } from './inventory.ts';
import { countryWayOut, oneWayCurrent, placeShoreGap } from './country.ts';
import type { GameState, PlayerState, StepInput } from './types.ts';
import {
  bearingDifference, currentAt, hullGrounding, islandAt, islandLanding, nearestIsland, regionAt, terrainHeight, waterRoughnessAt,
  waveGradient, waveHeight,
} from './world.ts';

/** Metres the hull must move off the spot it grounded on before it counts as afloat. */
const LAUNCH_CLEARANCE = 0.75;

const clamp = (value: number, minimum: number, maximum: number): number =>
  value < minimum ? minimum : value > maximum ? maximum : value;

/** Stability: 1 for the bare hull, plus attachment bonuses (the outriggers). */
export function canoeStability(state: GameState): number {
  let stability: number = TUNING.canoe.baseStability;
  for (const attachmentId of state.canoe.attachments) stability += ATTACHMENTS[attachmentId].stabilityBonus;
  return stability;
}

/** True when the canoe carries what the fog wall demands: lantern mast and radio. */
export function canCrossFog(state: GameState): boolean {
  return hasAttachment(state, 'lantern_mast') && hasAttachment(state, 'radio');
}

/**
 * How well the sail pulls on a heading, 0 to 1. Without a rudder it only
 * pulls downwind. With one it holds a reach (`rudderReachShare` across the wind), fades evenly from there to
 * `rudderCloseShare` at the edge of the dead zone, and stalls inside it.
 */
export function sailFactor(heading: number, windDirection: number, hasRudder: boolean): number {
  const offWind = Math.abs(bearingDifference(heading, windDirection));
  const downwind = Math.max(0, Math.cos(offWind));
  if (!hasRudder) return downwind;
  const deadZoneEdge = Math.PI - TUNING.canoe.noGoAngle;
  if (offWind > deadZoneEdge) return 0;
  const across = Math.PI / 2;
  if (offWind <= across) return TUNING.canoe.rudderReachShare + (1 - TUNING.canoe.rudderReachShare) * downwind;
  // Closer to the wind than across it: the draw fades out toward the dead zone.
  const closeness = (offWind - across) / (deadZoneEdge - across);
  return TUNING.canoe.rudderReachShare + (TUNING.canoe.rudderCloseShare - TUNING.canoe.rudderReachShare) * closeness;
}

/** Water coming over the side per second at the canoe's position. */
export function floodRate(state: GameState): number {
  const roughness = waterRoughnessAt(state.canoe.position.x, state.canoe.position.z, state.weather.stormLevel);
  const stability = canoeStability(state);
  return floodUnderSquall(state, Math.max(0, roughness - stability) * TUNING.canoe.floodPerSecondPerExcess, stability);
}

/**
 * A hull grounded this close to a place's ground, or to its landing, is beached at that place, metres. Under the
 * narrowest water of the country (47 m), so a hull on one bank is never beached at a place on the other.
 */
export const BEACH_AT_PLACE_METRES = 40;

/**
 * The place a hull grounded at (x, z) is beached at, or null on a shore between places. A place's own ground, its
 * skirt and the way up from its landing (`islandAt`), and a little way along the shore on either side: a place set
 * back from the water has its camp further from its beach than the skirt, and a crew that lands 30 m down the
 * shore has still landed there (its cargo is in reach from the camp, `canoeLandedHere`).
 */
export function beachPlace(x: number, z: number): IslandId | null {
  const at = islandAt(x, z);
  if (at !== null) return at;
  const near = nearestIsland(x, z);
  if (placeShoreGap(near, x, z) >= -BEACH_AT_PLACE_METRES) return near;
  let best: IslandId | null = null;
  let bestAway = BEACH_AT_PLACE_METRES;
  for (const place of ISLANDS) {
    const shore = islandLanding(place.id).shore;
    const away = Math.hypot(shore.x - x, shore.z - z);
    if (away <= bestAway) { bestAway = away; best = place.id; }
  }
  return best;
}

/**
 * Mark the canoe as resting on the ground and remember where. Any shore will do: the beach carries the name of the
 * place it is at (`beachPlace`), and no name (null) on a shore between places. It is found again by its x and z.
 */
export function beachCanoe(state: GameState): void {
  const canoe = state.canoe;
  const wasBeached = canoe.beached;
  canoe.beached = true;
  canoe.speed = 0;
  const islandId = beachPlace(canoe.position.x, canoe.position.z);
  canoe.lastBeached = { x: canoe.position.x, z: canoe.position.z, heading: canoe.heading, islandId };
  if (!wasBeached) emit(state, { type: 'canoe_beached', islandId });
}

/** Settle the hull's height and tilt onto the water or the ground. */
export function settleCanoe(state: GameState, deltaSeconds: number): void {
  const canoe = state.canoe;
  const { x, z } = canoe.position;
  const roughness = waterRoughnessAt(x, z, state.weather.stormLevel);
  const surface = waveHeight(x, z, state.time, roughness);
  const keel = terrainHeight(x, z) + HULL_TIERS[canoe.hullTier].dimensions.draft;
  const blend = Math.min(1, TUNING.canoe.buoyancyResponse * deltaSeconds);
  canoe.position.y += (Math.max(surface, keel) - canoe.position.y) * blend;
  if (canoe.beached) {
    canoe.pitch += (0 - canoe.pitch) * blend;
    canoe.roll += (0 - canoe.roll) * blend;
    return;
  }
  const gradient = waveGradient(x, z, state.time, roughness);
  const forwardX = Math.sin(canoe.heading);
  const forwardZ = -Math.cos(canoe.heading);
  const alongSlope = gradient.x * forwardX + gradient.z * forwardZ;
  const acrossSlope = gradient.x * -forwardZ + gradient.z * forwardX;
  canoe.pitch += (Math.atan(alongSlope) - canoe.pitch) * blend;
  canoe.roll += (Math.atan(acrossSlope) - canoe.roll) * blend;
}

/** Velocity over the ground before collision. The HUD uses this same speed in one-way water. */
export function canoeVelocity(state: GameState) {
  const { canoe } = state;
  const flow = canoe.beached ? null : oneWayCurrent(canoe.position.x, canoe.position.z);
  let velocityX = Math.sin(canoe.heading) * canoe.speed;
  let velocityZ = -Math.cos(canoe.heading) * canoe.speed;
  if (!canoe.beached) {
    const current = flow ?? currentAt(canoe.position.x, canoe.position.z);
    const drift = state.weather.windSpeed * TUNING.canoe.windDriftShare + squallPush(state);
    velocityX += current.x + Math.sin(state.weather.windDirection) * drift;
    velocityZ += current.z - Math.cos(state.weather.windDirection) * drift;
    // Remove only the upstream part of the combined stroke, sail, momentum and wind.
    // A crew can hold position, turn, or ferry across the stream.
    if (flow) {
      const along = velocityX * flow.x + velocityZ * flow.z;
      if (along < 0) {
        const share = along / (flow.x * flow.x + flow.z * flow.z);
        velocityX -= share * flow.x;
        velocityZ -= share * flow.z;
      }
    }
  }
  return { velocityX, velocityZ, flow };
}

/** Someone aboard and what they are doing with their hands this step. */
export interface CrewMember {
  player: PlayerState;
  input: StepInput;
}

/**
 * One fixed step of the canoe with `crew` aboard, in id order. It moves for
 * whoever is in it: every bailer bails at the full rate, the strongest stroke
 * sets the pace and each other paddler adds a quarter of their own, and the
 * steering is everyone's added up.
 */
export function stepCanoe(state: GameState, crew: readonly CrewMember[], deltaSeconds: number): void {
  const canoe = state.canoe;
  const tuning = TUNING.canoe;
  const hull = HULL_TIERS[canoe.hullTier];

  const strokes: number[] = [];
  let steer = 0;
  canoe.bailing = false;
  for (const { player, input } of crew) {
    const canExert = player.energy >= TUNING.survival.minimumEnergyToExert;
    // Bailing takes both hands.
    player.bailing = input.bail && canoe.waterLevel > 0 && canExert;
    if (player.bailing) {
      canoe.bailing = true;
      canoe.waterLevel = Math.max(0, canoe.waterLevel - tuning.bailPerSecond * deltaSeconds);
    }
    const paddle = player.bailing ? 0 : clamp(input.paddle, -1, 1);
    player.paddling = paddle !== 0;
    const powerStroke = input.powerStroke && paddle > 0 && canExert;
    player.exerting = player.bailing || powerStroke;
    player.running = false;
    if (paddle !== 0) {
      strokes.push(paddle >= 0
        ? paddle * (powerStroke ? tuning.powerStrokeSpeed : tuning.paddleSpeed * (1 + bonus(state, 'dads_spot_4'))) * hull.speedMultiplier
        : paddle * tuning.backPaddleSpeed);
    }
    steer += input.steer;
  }
  // Strongest stroke first; ties keep id order.
  strokes.sort((first, second) => Math.abs(second) - Math.abs(first));
  let paddleSpeed = strokes.length > 0 ? strokes[0] : 0;
  for (let index = 1; index < strokes.length; index += 1) paddleSpeed += strokes[index] * tuning.extraPaddlerShare;
  const crewScale = 1 + tuning.extraPaddlerShare * Math.max(0, strokes.length - 1);

  // The fog wall: without a light and a signal every heading bends back out.
  const region = regionAt(canoe.position.x, canoe.position.z);
  const lost = region.fogWall && !canCrossFog(state);
  if (lost && !canoe.lostInFog) emit(state, { type: 'fog_turned_back' });
  canoe.lostInFog = lost;

  // Target speed from paddle and sail.
  const sailBoost = 1 + bonus(state, 'wren_bell_rope');
  let targetSpeed = paddleSpeed;
  if (lost) targetSpeed = Math.abs(targetSpeed);
  if (canoe.sailRaised && hasAttachment(state, 'mast_sail')) {
    const factor = sailFactor(canoe.heading, state.weather.windDirection, hasAttachment(state, 'rudder'));
    targetSpeed += factor > 0 ? state.weather.windSpeed * tuning.sailDrivePerWind * sailBoost * factor : -tuning.luffingDragSpeed;
  }
  // The sail tops out at its own limit. A crew paddling hard may beat it.
  targetSpeed = clamp(targetSpeed, -tuning.backPaddleSpeed * crewScale, Math.max(tuning.sailMaximumSpeed * sailBoost, Math.abs(paddleSpeed)));
  targetSpeed *= 1 - tuning.waterloggedSpeedLoss * (canoe.waterLevel / tuning.capsizeLevel);
  const response = strokes.length > 0 || canoe.sailRaised ? tuning.thrustResponse : tuning.coastResponse;
  canoe.speed += (targetSpeed - canoe.speed) * Math.min(1, response * deltaSeconds);

  // Turning.
  const turnRate = hasAttachment(state, 'rudder') ? tuning.rudderTurnRate : tuning.turnRate;
  const turnShare = tuning.turnAtRestShare + (1 - tuning.turnAtRestShare) * Math.min(1, Math.abs(canoe.speed) / tuning.turnFullSpeed);
  let turn = clamp(steer, -1, 1) * turnRate * turnShare * deltaSeconds;
  if (lost) {
    // Back out by the way it came: toward the narrows that leads out of the fog's lake, wherever that lies on the map.
    // Due south, the island valley's way out, only where a fog lake has no narrows at all.
    const backOut = bearingDifference(countryWayOut(canoe.position.x, canoe.position.z) ?? Math.PI, canoe.heading);
    turn = clamp(backOut, -tuning.fogTurnRate * deltaSeconds, tuning.fogTurnRate * deltaSeconds);
  }

  // Move, unless the ground is in the way. A grounded hull may still move
  // toward deeper water, so a beached canoe can always back off.
  const groundingBefore = hullGrounding(canoe.position.x, canoe.position.z, canoe.heading, canoe.hullTier);
  let heading = canoe.heading + turn;
  if (heading > Math.PI) heading -= 2 * Math.PI;
  if (heading <= -Math.PI) heading += 2 * Math.PI;
  if (turn !== 0) {
    const groundingTurned = hullGrounding(canoe.position.x, canoe.position.z, heading, canoe.hullTier);
    if (groundingTurned <= 0 || groundingTurned <= groundingBefore) canoe.heading = heading;
  }

  let { velocityX, velocityZ } = canoeVelocity(state);
  if (!canoe.beached) {
    const motion = riverVelocity(state, velocityX, velocityZ, deltaSeconds, hull.dimensions.length, hull.dimensions.beam);
    velocityX = motion.x;
    velocityZ = motion.z;
  }
  const nextX = canoe.position.x + velocityX * deltaSeconds;
  const nextZ = canoe.position.z + velocityZ * deltaSeconds;
  const moved = Math.hypot(nextX - canoe.position.x, nextZ - canoe.position.z);
  if (moved > 1e-7) {
    const groundingNow = hullGrounding(canoe.position.x, canoe.position.z, canoe.heading, canoe.hullTier);
    const groundingNext = hullGrounding(nextX, nextZ, canoe.heading, canoe.hullTier);
    if (groundingNext <= 0 || groundingNext < groundingNow - 1e-6) {
      canoe.position.x = nextX;
      canoe.position.z = nextZ;
      state.statistics.distancePaddled += moved;
      // Launched once clear of the spot it grounded on, not on the first inch.
      if (canoe.beached && groundingNext <= 0
        && Math.hypot(nextX - canoe.lastBeached.x, nextZ - canoe.lastBeached.z) > LAUNCH_CLEARANCE) {
        canoe.beached = false;
        emit(state, { type: 'canoe_launched' });
      }
    } else if (Math.abs(canoe.speed) > 0.05 || !canoe.beached) {
      canoe.lastLanding ??= { ...canoe.lastBeached };
      beachCanoe(state);
    } else {
      canoe.speed = 0;
    }
  }

  // Water in the hull: leak, rough water and rain while afloat.
  if (!canoe.beached) {
    const flood = floodRate(state);
    let gain = hull.leakPerSecond + flood;
    if (WEATHER[state.weather.kind].rain && !hasAttachment(state, 'canopy')) gain += tuning.rainPerSecond;
    canoe.waterLevel = Math.min(tuning.capsizeLevel, canoe.waterLevel + gain * deltaSeconds);
    if (flood > 0 && !canoe.takingWater) {
      emit(state, {
        type: 'rough_water',
        roughness: waterRoughnessAt(canoe.position.x, canoe.position.z, state.weather.stormLevel),
        stability: canoeStability(state),
      });
    }
    canoe.takingWater = flood > 0;
  } else {
    canoe.takingWater = false;
  }
  if (canoe.waterLevel >= tuning.swampWarningLevel && !canoe.swampWarned) {
    canoe.swampWarned = true;
    emit(state, { type: 'swamping_warning', waterLevel: canoe.waterLevel });
  } else if (canoe.waterLevel < tuning.swampWarningLevel - 10) {
    canoe.swampWarned = false;
  }

  settleCanoe(state, deltaSeconds);
  for (const { player } of crew) {
    player.position.x = canoe.position.x;
    player.position.y = canoe.position.y;
    player.position.z = canoe.position.z;
    player.heading = canoe.heading;
  }
}
