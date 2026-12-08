/**
 * The map board's Walk mode: the country room's camera dropped to a walker's eye and moved by the game's own foot
 * rules (`sim/foot.ts`, `canWalk`; `sim/solids.ts`, `bodyBlocked`): no step into water deeper than a wade, into the
 * thick bush, up a slope steeper than a walker climbs, through a trunk or a wall, or past the edge of the country.
 * The eye is always `EYE_HEIGHT` over the ground under it, so it never goes under the ground. Pure: no DOM.
 */
import { TUNING } from '../data/tuning.ts';
import { canWalk } from '../sim/foot.ts';
import { bushEdge } from '../sim/country.ts';
import { bodyBlocked } from '../sim/solids.ts';
import { groundHeight } from '../sim/world.ts';
import { PITCH_LIMITS } from './flight.ts';
import type { Flight, FlightInput } from './flight.ts';

/** Metres from the ground to a walker's eye. */
export const EYE_HEIGHT = 1.6;

/** True where a walker may stand: wading depth at most, not in the thick bush, not inside anything solid. */
export function standable(x: number, z: number): boolean {
  return groundHeight(x, z) >= -TUNING.foot.wadeDepth && bushEdge(x, z) <= 0 && !bodyBlocked(x, z);
}

/** Metres a walk's start keeps clear of anything solid, so the eye never starts against a trunk's bark. */
export const START_CLEAR = 0.6;

/** True where a walk may start: a walker may stand there, with nothing solid within `START_CLEAR` metres. */
export function startable(x: number, z: number): boolean {
  return standable(x, z) && !bodyBlocked(x, z, START_CLEAR);
}

/** The nearest spot a walk may start within `reach` metres of a point, ring by ring a metre apart, or null. */
export function walkStart(x: number, z: number, reach = 30): { x: number; z: number } | null {
  for (let radius = 0; radius <= reach; radius += 1) {
    const around = radius === 0 ? 1 : Math.max(8, Math.round(radius * 2 * Math.PI));
    for (let index = 0; index < around; index += 1) {
      const angle = (index / around) * Math.PI * 2;
      const px = x + Math.cos(angle) * radius;
      const pz = z + Math.sin(angle) * radius;
      if (startable(px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}

/** A walker's camera at a spot, facing `yaw`, looking level. */
export function walkerAt(x: number, z: number, yaw: number): Flight {
  return { x, y: groundHeight(x, z) + EYE_HEIGHT, z, yaw, pitch: 0 };
}

/** Pieces a step is cut into, so no wall or bush edge is stepped over in one frame. */
const STEP = 0.25;

/** Turns tried to each side of the heading, radians, when a step and both of its axes are refused (a trunk met head-on). */
const SIDE_TURNS = [Math.PI / 4, Math.PI / 2.4] as const;

/**
 * One frame of walking: W A S D along the ground at the game's walk (Shift: its run), the arrows to turn and look.
 * A step the rules refuse is tried along each axis alone, so a walker slides along a shore instead of sticking; when
 * both are refused too (a trunk met head-on, where one axis is no step at all), a step a little to each side of the
 * heading, so the walker goes round it.
 */
export function walk(flight: Flight, input: FlightInput, seconds: number): Flight {
  const time = Math.min(Math.max(seconds, 0), 0.1);
  const speed = (input.fast ? TUNING.foot.runSpeed : TUNING.foot.walkSpeed) * (input.slow ? 0.25 : 1);
  const forwardX = Math.sin(flight.yaw);
  const forwardZ = -Math.cos(flight.yaw);
  const rightX = Math.cos(flight.yaw);
  const rightZ = Math.sin(flight.yaw);
  let moveX = forwardX * input.forward + rightX * input.right;
  let moveZ = forwardZ * input.forward + rightZ * input.right;
  const length = Math.hypot(moveX, moveZ);
  if (length > 1) {
    moveX /= length;
    moveZ /= length;
  }
  let x = flight.x;
  let z = flight.z;
  const distance = Math.hypot(moveX, moveZ) * speed * time;
  const pieces = Math.max(1, Math.ceil(distance / STEP));
  const dx = (moveX * speed * time) / pieces;
  const dz = (moveZ * speed * time) / pieces;
  const allowed = (toX: number, toZ: number): boolean => canWalk(x, z, toX, toZ) && !bodyBlocked(toX, toZ);
  for (let piece = 0; piece < pieces && distance > 0; piece += 1) {
    if (allowed(x + dx, z + dz)) {
      x += dx;
      z += dz;
    } else if (dx !== 0 && allowed(x + dx, z)) {
      x += dx;
    } else if (dz !== 0 && allowed(x, z + dz)) {
      z += dz;
    } else {
      const side = sideStep(dx, dz, allowed, x, z);
      if (!side) break;
      x += side.x;
      z += side.z;
    }
  }
  const turn = 1.4 * time * (input.slow ? 0.25 : 1);
  const pitch = Math.min(PITCH_LIMITS[1], Math.max(PITCH_LIMITS[0], flight.pitch + input.look * turn));
  const fullTurn = Math.PI * 2;
  const yaw = (((flight.yaw + input.turn * turn) % fullTurn) + fullTurn) % fullTurn;
  return { x, y: groundHeight(x, z) + EYE_HEIGHT, z, yaw, pitch };
}

/** A step as long as (dx, dz), turned a little to one side or the other, that the rules allow; the smaller turn first. */
function sideStep(dx: number, dz: number, allowed: (toX: number, toZ: number) => boolean, x: number, z: number): { x: number; z: number } | null {
  for (const angle of SIDE_TURNS) {
    for (const sign of [1, -1]) {
      const cos = Math.cos(angle * sign);
      const sin = Math.sin(angle * sign);
      const stepX = dx * cos - dz * sin;
      const stepZ = dx * sin + dz * cos;
      if (allowed(x + stepX, z + stepZ)) return { x: stepX, z: stepZ };
    }
  }
  return null;
}
