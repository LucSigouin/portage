/**
 * Where the staged picture of the animals (`?shot=animals`, `client/debug/staging.ts`) floats when no point is asked
 * for: on the water 34 m off the moose's feeding ground in Trout Dam's marsh, facing it. At 6:30, the hour of the
 * shot, the moose, the beaver and the herons are all out there (`habits.ts`).
 */
import { ISLANDS_BY_ID } from '../../data/index.ts';
import { bearing, findGround } from './habits.ts';

/** The hour the animals' picture is staged at: first light, when nearly every kind is out. */
export const ANIMALS_SHOT_HOUR = 6.5;

export function animalsShotPoint(): { x: number; z: number; heading: number } {
  const marsh = ISLANDS_BY_ID.heron_marsh;
  const feed = findGround(marsh.center.x, marsh.center.z, -1.0, -0.55, 6, 90, 2) ?? marsh.center;
  const water = findGround(feed.x, feed.z, -30, -1.6, 30, 70, 2) ?? feed;
  return { x: water.x, z: water.z, heading: bearing(water.x, water.z, feed.x, feed.z) };
}
