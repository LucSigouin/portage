/**
 * Trout Dam has one family on a regular run. The time alone tells us
 * which branches made it home, except when a paddler interrupts a trip.
 * Keeping just those exceptions makes a skipped night, a save and a late
 * arrival on another screen tell exactly the same story.
 */
import { TUNING } from '../data/tuning.ts';
import type { GameState } from './types.ts';

const { daySeconds: DAY, hourSeconds: HOUR } = TUNING.time;
const DAWN = 4 * HOUR;
const DUSK = 18.5 * HOUR;
const FIRST = 56;
const AWAY = FIRST + 6;
const LAST = AWAY + FIRST + 4;
const END = LAST + FIRST;
export const SLAP_SECONDS = 1.2;
export const LODGE_DOOR = { x: -523.04, z: 638.51 };
const CUT = { x: -549.2, z: 589.85 };

/** The bend round the point to the beach, then the clear run up the
 * bank. Seconds along it count up on the way in and down going back. */
function alongTrail(seconds: number) {
  if (seconds <= 30) {
    const v = seconds / 30, u = 1 - v;
    const dx = LODGE_DOOR.x - CUT.x;
    return {
      x: CUT.x + dx * (1 - u * u), z: CUT.z * u * u + 2 * 575 * u * v + 608 * v * v,
      heading: Math.atan2(dx * u, -(575 - CUT.z) * u - 33 * v),
    };
  }
  return { x: LODGE_DOOR.x, z: 608 + (LODGE_DOOR.z - 608) * (seconds - 30) / (FIRST - 30), heading: Math.PI };
}

function shiftStart(time: number): number {
  const clock = time % DAY;
  return time - clock + (clock >= DUSK ? DUSK : DAWN);
}

export function lodgeRun(time: number, alarms?: readonly number[]) {
  const start = shiftStart(time);
  const elapsed = time - start;
  if (elapsed < 0 || elapsed >= END || (elapsed >= FIRST && elapsed < AWAY)
    || (elapsed >= AWAY + FIRST && elapsed < LAST)) return null;
  const last = elapsed >= LAST;
  const returning = last || elapsed < FIRST;
  const wentUnder = alarms?.find((t) => t >= start + (last ? LAST : 0) && t <= time);
  const since = wentUnder === undefined ? Infinity : time - wentUnder;
  if (since >= SLAP_SECONDS && since !== Infinity) return null;
  const onTrail = wentUnder === undefined ? elapsed : wentUnder - start;
  const position = alongTrail(last ? onTrail - LAST : returning ? onTrail : AWAY + FIRST - onTrail);
  if (!returning) position.heading -= Math.PI;
  return { ...position, returning, slap: since === Infinity ? 0 : since / SLAP_SECONDS };
}

/** Only a powered stroke startles it. Drifting or feathering a paddle
 * alongside is safe. A footstep on the bank cannot make a water splash. */
export function listenForStroke(state: GameState): void {
  const { canoe, time, lodgeAlarms } = state;
  const { x, z } = canoe.position;
  if (canoe.beached || Math.abs(x + 536) > 35 || Math.abs(z - 593) > 29) return;
  const run = lodgeRun(time, lodgeAlarms);
  if (!run || run.slap > 0 || run.z > 600.5 || Math.hypot(x - run.x, z - run.z) >= 20) return;
  if (!state.players.some((p) => p.connected && p.mode === 'canoe' && p.paddling && p.exerting && !p.bailing)) return;
  // Two inbound trips and the intervening swim, twice a day.
  state.lodgeAlarms = [...(lodgeAlarms ?? []).filter((t) => t > time - DAY), time].slice(-6);
}

/** The newest three successful returns. Last evening's leaves dull after
 * sunrise. Fresh dawn cuttings keep their yellow tips a little longer. */
export function lodgeTwigs(time: number, alarms?: readonly number[]) {
  // Count one night's work from noon to noon, even across a sleep.
  const day = Math.floor((time - 12 * HOUR) / DAY) * DAY;
  const delivered: { at: number; fresh: number; slot: number }[] = [];
  for (const start of [day + DUSK, day + DAY + DAWN]) {
    if (start < 0 || start > time) continue;
    const night = start % DAY === DUSK;
    const fade = start - start % DAY + (night ? DAY + 6 * HOUR : 7 * HOUR);
    const fresh = Math.min(1, Math.max(0, 1 - (time - fade) / (1.5 * HOUR)));
    for (const take of [start, start + LAST]) {
      const at = take + FIRST;
      if (at <= time && !alarms?.some((t) => t >= take && t < at)) {
        // Preserve the slots as the evening cuttings lose their leaves.
        // A late return can cover the oldest, never an adjacent branch.
        const slot = delivered.length % 3;
        delivered.push({ at, fresh, slot });
      }
    }
  }
  return delivered.filter(t => t.fresh > 0).slice(-3);
}

/** A crest stays where the bird struck the water, even as it swims on. */
export function loonAtAge(age: number) {
  return {
    x: -533 + .43 * age, z: 590 - 2.5 * Math.sin(age / 8), age,
    heading: Math.atan2(.43, .3125 * Math.cos(age / 8)),
  };
}

/** The loon surfaces off the mouth of the run as a cutting arrives.
 * A nearby player has half a minute to spot it, also from the bank. */
export function returningLoon(time: number, alarms?: readonly number[]) {
  const start = shiftStart(time);
  const take = time - start >= END ? start + LAST : start;
  const age = time - take - FIRST;
  if (age < 0 || age > 30 || alarms?.some(t => t >= take && t < take + FIRST)) return null;
  return loonAtAge(age);
}
