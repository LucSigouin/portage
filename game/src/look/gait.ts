/** A stride is the distance from one left footfall to the next. Advance by
 * actual metres covered, including when a collision cuts a step short. */
import type { Vector3 } from 'three';

export const strideMetres = (run: number): number => 1.5 + 0.8 * run;

const smooth = (x: number) => x * x * (3 - 2 * x);

/**
 * The middle of support is phase zero. The sole travels backwards at exactly
 * ground speed until push-off. A cubic returns it to the front with the same
 * speed at touchdown. The shorter support of a run leaves time for flight.
 *
 * The heel rises first, the toe follows, and the heel comes down first.
 * Height includes clearance for the 21 cm long boot, even on a short step.
 * Returns the pitch of the boot relative to the ground.
 */
export function stepFoot(foot: Vector3, radians: number, run: number, weight: number, metres = strideMetres(run)): number {
  const cycle = radians / (Math.PI * 2);
  const t = cycle - Math.floor(cycle);
  const support = 0.208 - 0.09 * run;
  const u = Math.max(0, Math.min(1, (t - support) / (1 - 2 * support)));
  const arch = 16 * u * u * (1 - u) * (1 - u);
  const early = 1 - smooth(Math.min(1, u / 0.78));
  const late = smooth(Math.max(0, (u - 0.4) / 0.6));
  const pitch = arch * ((0.91 + 1.09 * run) * early - 0.48 * late);
  const rise = arch * (0.065 + 0.07 * run + (0.026 + 0.19 * run) * early);
  foot.z += (smooth(u) - t) * metres * weight;
  foot.y += (rise + 0.106 * Math.abs(Math.sin(pitch))) * weight;
  return pitch * weight;
}

/** Flex the knee forwards to close the leg over its boot after slope
 * correction. Bend along +z, leaving the character's lateral stance intact.
 * Blend back into the drawn keys for the jump, kneel and individual rests. */
export function bendKnee(hip: Vector3, knee: Vector3, foot: Vector3, weight: number): void {
  const down = hip.y - foot.y;
  const ahead = foot.z - hip.z;
  const reach = Math.max(0.1, Math.hypot(down, ahead));
  const thigh = 0.405, shin = 0.38;
  const along = (thigh * thigh - shin * shin + reach * reach) / (2 * reach);
  // Ease out the last centimetre of extension. A hard stop here snaps
  // the knee straight on every downhill footfall.
  const square = thigh * thigh - along * along;
  const bend = Math.sqrt(0.5 * (square + Math.sqrt(square * square + 0.000025)));
  knee.y += (hip.y + (ahead * bend - down * along) / reach - knee.y) * weight;
  knee.z += (hip.z + (down * bend + ahead * along) / reach - knee.z) * weight;
}
