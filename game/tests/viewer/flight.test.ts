/**
 * The country room's camera (`src/viewer/flight.ts`): it crosses the country in seconds from high up, creeps
 * along one rock from close by, never goes under the ground, picks the spot under a ray to the centimetre, and
 * reads back what it writes.
 */
import { describe, expect, it } from 'vitest';
import {
  CEILING, CLEARANCE, FRAMINGS, STILL, clampFlight, crossLevel, dragLook, flightFromText, flightText, fly, flySpeed, frameSpot,
  lookDirection, pickSurface, poseOf, wheelToward,
} from '../../src/viewer/flight.ts';
import type { Flight } from '../../src/viewer/flight.ts';

const BOX = { westX: -1100, eastX: 1100, northZ: -1500, southZ: 1500 };
const flat = (_x: number, _z: number): number => 0;
/** A hill 30 m high around the origin, and a lake below 0 elsewhere (the surface is the higher of the two). */
const hill = (x: number, z: number): number => Math.max(0, 30 - Math.hypot(x, z) * 0.2);

/** Hold W for `seconds` at 60 frames a second. */
function hold(flight: Flight, seconds: number, input = { ...STILL, forward: 1 }, surface: (x: number, z: number) => number = flat): Flight {
  let now = flight;
  for (let frame = 0; frame < seconds * 60; frame += 1) now = fly(now, input, 1 / 60, BOX, surface);
  return now;
}

describe('flying', () => {
  it('crosses the 3 km country in under three seconds from high up', () => {
    const start: Flight = { x: 0, y: 2000, z: 1500, yaw: 0, pitch: -1 };
    const after = hold(start, 3);
    expect(start.z - after.z).toBeGreaterThan(3000);
    // and faster still with Shift
    expect(start.z - hold(start, 1, { ...STILL, forward: 1, fast: true }).z).toBeGreaterThan(3000);
  });

  it('creeps along one rock from close by: under 5 cm a frame at 2 m up, under 1 cm with Alt', () => {
    const start: Flight = { x: 0, y: 2, z: 0, yaw: 0, pitch: -0.3 };
    const step = fly(start, { ...STILL, forward: 1 }, 1 / 60, BOX, flat);
    expect(start.z - step.z).toBeGreaterThan(0);
    expect(start.z - step.z).toBeLessThan(0.05);
    const fine = fly(start, { ...STILL, forward: 1, slow: true }, 1 / 60, BOX, flat);
    expect(start.z - fine.z).toBeLessThan(0.01);
  });

  it('moves the way it faces: W north at yaw 0, D east; E up and Q down', () => {
    const start: Flight = { x: 0, y: 50, z: 0, yaw: 0, pitch: 0 };
    expect(fly(start, { ...STILL, forward: 1 }, 0.05, BOX, flat).z).toBeLessThan(0);
    expect(fly(start, { ...STILL, right: 1 }, 0.05, BOX, flat).x).toBeGreaterThan(0);
    expect(fly({ ...start, yaw: Math.PI / 2 }, { ...STILL, forward: 1 }, 0.05, BOX, flat).x).toBeGreaterThan(0);
    expect(fly(start, { ...STILL, up: 1 }, 0.05, BOX, flat).y).toBeGreaterThan(50);
    expect(fly(start, { ...STILL, up: -1 }, 0.05, BOX, flat).y).toBeLessThan(50);
  });

  it('holds still when nothing is held: nothing moves by itself', () => {
    const start: Flight = { x: 12.5, y: 40, z: -8, yaw: 1, pitch: -0.4 };
    expect(fly(start, STILL, 1 / 60, BOX, hill)).toEqual(start);
  });

  it('never goes under the ground or above the ceiling, never far out of the country', () => {
    const low = hold({ x: 0, y: 40, z: 0, yaw: 0, pitch: 0 }, 10, { ...STILL, up: -1 }, hill);
    expect(low.y).toBeCloseTo(hill(low.x, low.z) + CLEARANCE, 5);
    const high = hold({ x: 0, y: 40, z: 0, yaw: 0, pitch: 0 }, 20, { ...STILL, up: 1, fast: true });
    expect(high.y).toBe(CEILING);
    const away = hold({ x: 0, y: 3000, z: 0, yaw: 0, pitch: 0 }, 20, { ...STILL, forward: 1, fast: true });
    expect(away.z).toBeGreaterThanOrEqual(BOX.northZ - 1500);
    // walking over the hill keeps the camera over it
    const over = hold({ x: 0, y: 1, z: 300, yaw: 0, pitch: 0 }, 30, { ...STILL, forward: 1 }, hill);
    expect(over.y).toBeGreaterThanOrEqual(hill(over.x, over.z) + CLEARANCE - 1e-9);
  });

  it('speeds grow with height and stay inside their limits', () => {
    expect(flySpeed(0)).toBe(1);
    expect(flySpeed(100)).toBeGreaterThan(flySpeed(10));
    expect(flySpeed(1e6)).toBe(2400);
    expect(flySpeed(10, true)).toBeCloseTo(flySpeed(10) * 4);
  });

  it('turns by drag and by the arrows, and never looks past straight down', () => {
    const start: Flight = { x: 0, y: 10, z: 0, yaw: 0, pitch: 0 };
    expect(dragLook(start, 40, 0).yaw).toBeCloseTo((10 * Math.PI) / 180);
    expect(dragLook(start, 0, 100000).pitch).toBeCloseTo((-89 * Math.PI) / 180);
    expect(hold(start, 1, { ...STILL, turn: 1 }).yaw).toBeGreaterThan(1);
  });
});

describe('pointing', () => {
  it('finds the spot under a ray to the centimetre, on flat water and on a hill', () => {
    const hit = pickSurface({ x: 0, y: 100, z: 100 }, { x: 0, y: -1, z: -1 }, flat);
    expect(hit?.x).toBeCloseTo(0, 2);
    expect(hit?.z).toBeCloseTo(0, 1);
    const onHill = pickSurface({ x: 0, y: 200, z: 400 }, { x: 0, y: -0.5, z: -1 }, hill);
    expect(onHill).not.toBeNull();
    expect(Math.abs((onHill as { y: number }).y - hill(onHill!.x, onHill!.z))).toBeLessThan(0.01);
    // the ray's own height there matches the ground: it stopped where it met it
    const t = (onHill as { distance: number }).distance;
    const length = Math.hypot(0, -0.5, -1);
    expect(200 + (-0.5 / length) * t).toBeCloseTo(onHill!.y, 1);
  });

  it('does not see through a hill to the water behind it', () => {
    // from the south, low, looking north over the hill's top: it meets the hill's near side
    const hit = pickSurface({ x: 0, y: 25, z: 200 }, { x: 0, y: -0.02, z: -1 }, hill);
    expect(hit).not.toBeNull();
    expect(hit!.z).toBeGreaterThan(0);
    expect(hit!.y).toBeGreaterThan(20);
  });

  it('meets nothing looking at the sky', () => {
    expect(pickSurface({ x: 0, y: 10, z: 0 }, { x: 0, y: 1, z: -1 }, flat, 5000)).toBeNull();
  });

  it('the wheel takes a fifth of the way toward the pointer a notch, and never passes it', () => {
    const start: Flight = { x: 0, y: 100, z: 0, yaw: 0, pitch: -Math.PI / 2 + 0.01 };
    const hit = { x: 0, y: 0, z: 0 };
    expect(wheelToward(start, hit, 1).y).toBeCloseTo(80, 5);
    expect(wheelToward(start, hit, -1).y).toBeCloseTo(125, 5);
    expect(wheelToward(start, hit, 500).y).toBeCloseTo(1, 5);
  });

  it('a drag of the map crosses a level ahead of the camera, never behind it', () => {
    expect(crossLevel({ x: 0, y: 10, z: 0 }, { x: 0, y: -1, z: -1 }, 0)).toEqual({ x: 0, z: -10 });
    expect(crossLevel({ x: 0, y: 10, z: 0 }, { x: 0, y: 1, z: -1 }, 0)).toBeNull();
  });
});

describe('framing and the address', () => {
  it('frames a spot from the south, looking at it', () => {
    const flight = frameSpot(100, -200, 5, FRAMINGS.place);
    const look = lookDirection(flight);
    // follow the look down to the spot's height: it lands on the spot
    const t = (5 - flight.y) / look.y;
    expect(flight.x + look.x * t).toBeCloseTo(100, 6);
    expect(flight.z + look.z * t).toBeCloseTo(-200, 6);
    expect(flight.z).toBeGreaterThan(-200);
  });

  it('the pose looks where the camera faces', () => {
    const pose = poseOf({ x: 1, y: 2, z: 3, yaw: Math.PI / 2, pitch: 0 });
    expect(pose.target.x).toBeCloseTo(101);
    expect(pose.target.z).toBeCloseTo(3);
    expect(pose.fieldOfView).toBe(60);
  });

  it('reads back the camera it writes, to the centimetre and the tenth of a degree', () => {
    const flight: Flight = { x: -123.456, y: 78.9, z: 1011.12, yaw: 1.2345, pitch: -0.4321 };
    const back = flightFromText(flightText(flight)) as Flight;
    expect(back.x).toBeCloseTo(flight.x, 2);
    expect(back.z).toBeCloseTo(flight.z, 2);
    expect(back.yaw).toBeCloseTo(flight.yaw, 2);
    expect(back.pitch).toBeCloseTo(flight.pitch, 2);
    expect(flightFromText('1,2,three,4,5')).toBeNull();
    expect(flightFromText(null)).toBeNull();
    const kept = clampFlight(back, BOX, flat);
    for (const key of ['x', 'y', 'z', 'yaw', 'pitch'] as const) expect(kept[key]).toBeCloseTo(back[key], 9);
  });
});
