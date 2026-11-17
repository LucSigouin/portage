/**
 * The country room's camera: a free camera that flies over the lake country. Pure: no DOM, no graphics card. The
 * room (`country.ts`) feeds it the keys held and the mouse, and reads a `CameraPose` back for the game's world view.
 *
 * - The camera faces `yaw`, a bearing as the game counts one: 0 looks north (-z), a quarter turn looks east (+x).
 *   `pitch` is radians above the level, negative looking down.
 * - It moves level with the ground (W A S D), and up and down (E and Q). Its speed grows with its height over the
 *   ground, so it crosses the 3 km country in a second or two from high up and creeps along one rock from close by.
 * - It never goes under the ground or the water, and never far outside the country.
 * - Nothing moves by itself: the camera moves only while a key is held or the mouse is used. A jump to a place is
 *   a cut, never a glide (Luc gets motion sick).
 */
import type { CameraPose } from '../client/contracts.ts';

export interface Flight {
  x: number;
  y: number;
  z: number;
  /** Radians: the bearing the camera faces, 0 north (-z), clockwise seen from above. */
  yaw: number;
  /** Radians above the level. Negative looks down. */
  pitch: number;
}

/** What is held this frame. Each axis is -1, 0 or 1 (or between, for a test). */
export interface FlightInput {
  /** W (+1) and S (-1). */
  forward: number;
  /** D (+1) and A (-1). */
  right: number;
  /** E (+1) and Q (-1). */
  up: number;
  /** The arrow keys: turn right (+1) or left (-1), look up (+1) or down (-1). */
  turn: number;
  look: number;
  /** Shift: four times as fast. */
  fast: boolean;
  /** Alt: a fifth as fast, for one rock. */
  slow: boolean;
}

export const STILL: FlightInput = { forward: 0, right: 0, up: 0, turn: 0, look: 0, fast: false, slow: false };

/** The camera's field of view, degrees: the game's own. */
export const FIELD_OF_VIEW = 60;
/** The camera stays this far over the ground or the water, metres. */
export const CLEARANCE = 0.6;
/** And never higher than this over the water's level, metres. From 4 km up the whole country fits the window. */
export const CEILING = 4000;
/** The camera stays inside the country's box widened by this much, metres. */
export const ROAM = 1500;
export const PITCH_LIMITS = [(-89 * Math.PI) / 180, (40 * Math.PI) / 180] as const;
/** Metres a second at the slowest and the fastest, before Shift or Alt. */
export const SPEED_LIMITS = [1.5, 2400] as const;
/** Radians a second the arrow keys turn and tilt the camera. */
export const TURN_RATE = 1.4;

/** The country's box, world metres (`COUNTRY_BOX`). Passed in, so this file reads no game data. */
export interface Box {
  westX: number;
  eastX: number;
  northZ: number;
  southZ: number;
}

/** Metres a second for a camera this many metres over the ground: about its height again each second. */
export function flySpeed(heightOverGround: number, fast = false, slow = false): number {
  const base = Math.min(SPEED_LIMITS[1], Math.max(SPEED_LIMITS[0], 1.5 + heightOverGround * 1.1));
  return base * (fast ? 4 : 1) * (slow ? 0.2 : 1);
}

/** The unit vector the camera looks along. */
export function lookDirection(flight: Flight): { x: number; y: number; z: number } {
  const level = Math.cos(flight.pitch);
  return { x: Math.sin(flight.yaw) * level, y: Math.sin(flight.pitch), z: -Math.cos(flight.yaw) * level };
}

/** Keep a camera inside the country, over its ground, within its pitch. `surface` is the ground or the water under a point, whichever is higher. */
export function clampFlight(flight: Flight, box: Box, surface: (x: number, z: number) => number): Flight {
  const x = Math.min(box.eastX + ROAM, Math.max(box.westX - ROAM, flight.x));
  const z = Math.min(box.southZ + ROAM, Math.max(box.northZ - ROAM, flight.z));
  const y = Math.min(CEILING, Math.max(surface(x, z) + CLEARANCE, flight.y));
  const pitch = Math.min(PITCH_LIMITS[1], Math.max(PITCH_LIMITS[0], flight.pitch));
  const turn = Math.PI * 2;
  const yaw = ((flight.yaw % turn) + turn) % turn;
  return { x, y, z, yaw, pitch };
}

/** One frame of flying: `seconds` of the keys held. */
export function fly(flight: Flight, input: FlightInput, seconds: number, box: Box, surface: (x: number, z: number) => number): Flight {
  const time = Math.min(Math.max(seconds, 0), 0.1);
  const speed = flySpeed(flight.y - surface(flight.x, flight.z), input.fast, input.slow) * time;
  const forwardX = Math.sin(flight.yaw);
  const forwardZ = -Math.cos(flight.yaw);
  // Right of a camera facing north is east: (cos, sin) of the yaw.
  const rightX = Math.cos(flight.yaw);
  const rightZ = Math.sin(flight.yaw);
  const turnSpeed = TURN_RATE * time * (input.slow ? 0.25 : 1);
  return clampFlight({
    x: flight.x + (forwardX * input.forward + rightX * input.right) * speed,
    z: flight.z + (forwardZ * input.forward + rightZ * input.right) * speed,
    y: flight.y + input.up * speed,
    yaw: flight.yaw + input.turn * turnSpeed,
    pitch: flight.pitch + input.look * turnSpeed,
  }, box, surface);
}

/** Turn the camera by a mouse drag of this many pixels: a quarter of a degree a pixel. */
export function dragLook(flight: Flight, dx: number, dy: number): Flight {
  const perPixel = (0.25 * Math.PI) / 180;
  const pitch = Math.min(PITCH_LIMITS[1], Math.max(PITCH_LIMITS[0], flight.pitch - dy * perPixel));
  return { ...flight, yaw: flight.yaw + dx * perPixel, pitch };
}

/** The pose the game's world view draws from. */
export function poseOf(flight: Flight): CameraPose {
  const look = lookDirection(flight);
  return {
    position: { x: flight.x, y: flight.y, z: flight.z },
    target: { x: flight.x + look.x * 100, y: flight.y + look.y * 100, z: flight.z + look.z * 100 },
    fieldOfView: FIELD_OF_VIEW,
  };
}

/**
 * Where a ray first meets the surface (`surface(x, z)`: the ground, or the water where the ground is under it), or
 * null if it never does within `reach` metres. Steps in by how far the ray is above the surface, then halves the
 * last step down to a centimetre.
 */
export function pickSurface(
  origin: { x: number; y: number; z: number },
  direction: { x: number; y: number; z: number },
  surface: (x: number, z: number) => number,
  reach = 12_000,
): { x: number; y: number; z: number; distance: number } | null {
  const length = Math.hypot(direction.x, direction.y, direction.z) || 1;
  const dx = direction.x / length;
  const dy = direction.y / length;
  const dz = direction.z / length;
  const level = Math.hypot(dx, dz);
  // The steepest ground: a gap closes no faster than the ray's fall plus this much a metre across.
  const steepest = 2;
  const closing = Math.max(0, -dy) + steepest * level + 1e-6;
  const gapAt = (t: number): number => origin.y + dy * t - surface(origin.x + dx * t, origin.z + dz * t);
  let before = 0;
  let gap = gapAt(0);
  if (gap <= 0) return { x: origin.x, y: surface(origin.x, origin.z), z: origin.z, distance: 0 };
  for (let steps = 0; steps < 20_000 && before < reach; steps += 1) {
    const step = Math.max(0.05, gap / closing);
    const after = Math.min(reach, before + step);
    const next = gapAt(after);
    if (next <= 0) {
      let low = before;
      let high = after;
      for (let halving = 0; halving < 40 && high - low > 0.005; halving += 1) {
        const middle = (low + high) / 2;
        if (gapAt(middle) > 0) low = middle;
        else high = middle;
      }
      const x = origin.x + dx * high;
      const z = origin.z + dz * high;
      return { x, y: surface(x, z), z, distance: high };
    }
    before = after;
    gap = next;
  }
  return null;
}

/** How a "go to" frames a spot: metres out, and the angle down. Close for a landing or a trail end, further for a place. */
export interface Framing {
  distance: number;
  /** Radians below the level. */
  down: number;
}

export const FRAMINGS = {
  overview: { distance: 3600, down: (68 * Math.PI) / 180 },
  place: { distance: 150, down: (35 * Math.PI) / 180 },
  spot: { distance: 45, down: (40 * Math.PI) / 180 },
  pin: { distance: 30, down: (45 * Math.PI) / 180 },
} as const satisfies Record<string, Framing>;

/**
 * A camera that looks at a spot from the south (facing north, as the paper map reads), `framing.distance` metres
 * from it, `framing.down` below the level. `height` is the spot's own height.
 */
export function frameSpot(x: number, z: number, height: number, framing: Framing, yaw = 0): Flight {
  const level = Math.cos(framing.down) * framing.distance;
  return {
    x: x - Math.sin(yaw) * level,
    y: height + Math.sin(framing.down) * framing.distance,
    z: z + Math.cos(yaw) * level,
    yaw,
    pitch: -framing.down,
  };
}

/**
 * The mouse wheel: move along the ray under the pointer toward what it points at (`in` > 0) or away from it. Each
 * notch takes a fifth of the way there, so a long way off it is quick and close by it is fine, and it never
 * passes the spot (it stops a metre short).
 */
export function wheelToward(flight: Flight, hit: { x: number; y: number; z: number } | null, notches: number): Flight {
  const look = lookDirection(flight);
  const target = hit ?? { x: flight.x + look.x * 200, y: flight.y + look.y * 200, z: flight.z + look.z * 200 };
  const away = { x: flight.x - target.x, y: flight.y - target.y, z: flight.z - target.z };
  const distance = Math.hypot(away.x, away.y, away.z) || 1;
  const kept = Math.max(1 / distance, Math.pow(0.8, notches));
  return { ...flight, x: target.x + away.x * kept, y: target.y + away.y * kept, z: target.z + away.z * kept };
}

/** Where a ray from the camera crosses the level `height`, or null if it never does going forward. For dragging the map. */
export function crossLevel(origin: { x: number; y: number; z: number }, direction: { x: number; y: number; z: number }, height: number): { x: number; z: number } | null {
  if (Math.abs(direction.y) < 1e-6) return null;
  const t = (height - origin.y) / direction.y;
  if (t <= 0) return null;
  return { x: origin.x + direction.x * t, z: origin.z + direction.z * t };
}

/** The camera as text for the address and a pin: metres to the centimetre, angles to a tenth of a degree. */
export function flightText(flight: Flight): string {
  const degrees = (radians: number): number => Number(((radians * 180) / Math.PI).toFixed(1));
  return [flight.x.toFixed(2), flight.y.toFixed(2), flight.z.toFixed(2), degrees(flight.yaw), degrees(flight.pitch)].map(String).join(',');
}

/** Read `flightText`. Null when it does not make sense. */
export function flightFromText(text: string | null): Flight | null {
  if (!text) return null;
  const parts = text.split(',').map(Number);
  if (parts.length !== 5 || parts.some((part) => !Number.isFinite(part))) return null;
  const [x, y, z, yaw, pitch] = parts;
  return { x, y, z, yaw: (yaw * Math.PI) / 180, pitch: (pitch * Math.PI) / 180 };
}
