/** Keep the outpost, the water and Wren's sound on the same seven beats.
 * Derive the whole pose from the voyage clock, including loads and sleep. */
import type { Vector4 } from 'three';
import { TUNING } from '../data/tuning.ts';
import { BELL_HOURS, BELL_PIER, TOLLS, TOLL_INTERVAL } from '../sim/finishes.ts';

const smooth = (v: number): number => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};

export function bellAt(seconds: number, reduced: boolean, sincePull = Infinity) {
  const day = seconds % TUNING.time.daySeconds;
  const dawn = day - BELL_HOURS[0] * TUNING.time.hourSeconds;
  const dusk = day - BELL_HOURS[1] * TUNING.time.hourSeconds;
  const since = dusk >= 0 ? dusk : dawn;
  const stroke = Math.min(TOLLS - 1, Math.floor(since / TOLL_INTERVAL));
  // Pulling the rope moves only the bell. Wren still controls the shutters and the evening lights.
  const pulled = sincePull >= 0 && sincePull < TOLL_INTERVAL;
  const phase = pulled ? sincePull : since - stroke * TOLL_INTERVAL;
  const swing = reduced || (!pulled && stroke < 0) || phase >= TOLL_INTERVAL ? 0
    : .36 * Math.sin(phase * 2 * Math.PI / TOLL_INTERVAL) * (1 - smooth(phase / TOLL_INTERVAL));

  // The shutters open on the first evening toll. On the way out in
  // the morning Wren puts out the lamps and draws the shutters last.
  const night = dusk >= 0 || dawn < 0;
  const remaining = TOLLS - dawn / TOLL_INTERVAL;
  const open = dusk >= 0 ? smooth(dusk / .87) : smooth(remaining * 2);
  const panes = night ? (dawn < 0 ? TOLLS : Math.min(TOLLS, dusk / TOLL_INTERVAL)) : Math.max(0, remaining);
  const shutters = reduced ? Number(open >= .5) : open;
  const porch = smooth(panes / 1.2);
  return { since, swing, shutters, panes, porch };
}

/** One crest per toll. Three may overlap before the oldest fades. */
export function bellRings(since: number, rings: readonly Vector4[]): void {
  if (since < 0 || since >= (TOLLS + rings.length - 1) * TOLL_INTERVAL) return;
  const last = Math.min(TOLLS - 1, Math.floor(since / TOLL_INTERVAL));
  for (let i = 0; i < rings.length && i <= last; i++) {
    const age = since - (last - i) * TOLL_INTERVAL;
    const strength = 1 - smooth(age / (rings.length * TOLL_INTERVAL));
    rings[i].set(BELL_PIER.x, BELL_PIER.z, .15 + 2.42 * Math.sqrt(age) + .6 * age, strength);
  }
}
