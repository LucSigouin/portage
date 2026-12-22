import type { Vector4 } from 'three';
import { lodgeRun, loonAtAge, returningLoon } from '../../sim/lodge.ts';

export const LOON_BEAT = .45;

/** A tail slap and a successful delivery are mutually exclusive.
 * Reuse the water material's three crests for the other outcome. */
export function troutRings(time: number, alarms: readonly number[] | undefined, rings: readonly Vector4[]): void {
  const slap = alarms?.at(-1);
  if (slap !== undefined && time >= slap + .65 && time < slap + 5) {
    const at = lodgeRun(slap);
    if (at) for (let i = 0; i < rings.length; i++) {
      const age = time - slap - .65 - i * .24;
      if (age > 0) rings[i].set(at.x - Math.sin(at.heading) * .48, at.z + Math.cos(at.heading) * .48,
        Math.sqrt(age) * 1.92, (1 - age / 4.35) * (1 - i * .23));
    }
    return;
  }

  // The last rings stay on the lake after the bird itself is under.
  const bird = returningLoon(time, alarms);
  const recent = bird ?? returningLoon(time - 2, alarms);
  if (!recent) return;
  const age = recent.age + (bird ? 0 : 2);
  if (age >= 28.85 || age < 3.15) {
    const elapsed = age - (age >= 28.85 ? 28.85 : .63);
    if (elapsed <= 0) return;
    const centre = loonAtAge(age - elapsed);
    for (let i = 0; i < 2; i++) {
      const a = elapsed - i * .33;
      if (a > 0 && a < 2.48) rings[i].set(centre.x, centre.z, .18 + .73 * Math.sqrt(a), .49 * (1 - a / 2.48));
    }
  } else if (age < 6.32) {
    // Place both little splashes at the downstroke, letting the bird
    // travel on while the ripples spread. The wrists lag the shoulders.
    const beat = (Math.floor(time / LOON_BEAT - .81) + .81) * LOON_BEAT;
    const phase = (time - beat) / LOON_BEAT;
    const at = loonAtAge(age - (time - beat));
    const strength = .4 * (1 - phase) * Math.min(1, (6.32 - age) * 2);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? .59 : -.59;
      rings[i].set(at.x + Math.cos(at.heading) * side, at.z + Math.sin(at.heading) * side,
        .074 + .27 * phase, strength);
    }
  }
}
