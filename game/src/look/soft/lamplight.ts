/**
 * How a lamp or fire lights the soft world: a warm orange point light that falls off with the square of its
 * distance (a hot pool at the flame that fades into the dark), as strong as the hour is dark (the old look's
 * `lampShareAt`: nothing at noon, all of it at night; a storm by day lets a little show). The beacon is a signal
 * seen from far off: it keeps a long, gentle fall-off.
 */
import type { Lamp } from '../lamps.ts';

export interface LampLight {
  /** Metres above the flame the light hangs. */
  lift: number;
  /** three's `distance`: where the light ends. */
  distance: number;
  /** three's `decay`: 2 is the square of the distance. */
  decay: number;
  intensity: number;
  /** sRGB, 0 to 1. */
  colour: [number, number, number];
}

/** Below this share of light nothing is drawn: the light is switched off. */
export const LAMP_OFF = 0.01;

/** The light for one lamp at this hour's share of lamplight (0 by day, 1 at night). */
export function lampLight(lamp: Lamp, lampShare: number): LampLight {
  const share = Math.max(0, Math.min(1, lampShare));
  // An ease-in: the pool only shows once the dusk has really come down, as the old look's painted one does.
  const strength = lamp.strength * share * share;
  // Warmer than the lamp's own tint: orange for a fire, amber for a lantern.
  const colour: [number, number, number] = [lamp.tint[0], lamp.tint[1] * 0.8, lamp.tint[2] * 0.6];
  if (lamp.reach > 30) return { lift: 0, distance: lamp.reach * 3.5, decay: 1, intensity: strength * 60, colour };
  return { lift: 2.8, distance: lamp.reach * 2.4, decay: 2, intensity: strength * LAMP_POWER, colour };
}

/** three's candela for a lamp at full strength (with decay 2: about this over the distance squared on the ground). */
export const LAMP_POWER = 140;

/** What the light gives a point `range` metres from the lamp (three's falloff, the cut at `distance` included). */
export function lampAt(light: LampLight, range: number): number {
  if (range >= light.distance) return 0;
  const cut = Math.pow(Math.max(0, Math.min(1, 1 - Math.pow(range / light.distance, 4))), 2);
  return (light.intensity / Math.pow(Math.max(range, 0.01), light.decay)) * cut;
}
