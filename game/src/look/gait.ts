/** A stride is the distance from one left footfall to the next. Advance by
 * actual metres covered, including when a collision cuts a step short. */
import { MathUtils, Quaternion, Vector3, type Mesh } from 'three';

/** Shorten each step on steep grades. Use the same distance for foot
 * travel and phase so a planted foot still tracks ground speed. */
export function strideMetres(run: number, slope?: Vector3): number {
  const grade = slope ? Math.abs(slope.z / slope.y) : 0;
  return (1.5 + .8 * run) / (1 + .90 * Math.max(0, grade - .24));
}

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

// In cast.ts the gaiter ends at +.32 on a shin running from -.5 to +.5.
const GAITER = .82;
const THIGH = .405, SHIN = .38;

/** Flex the knee forwards to close the leg over its boot after slope
 * correction. Bend along +z, leaving the character's lateral stance intact.
 * Blend back into the drawn keys for the jump, kneel and individual rests. */
export function bendKnee(hip: Vector3, knee: Vector3, foot: Vector3, weight: number, height?: (x: number, z: number) => number): void {
  const down = hip.y - foot.y;
  const ahead = foot.z - hip.z;
  const reach = Math.max(0.1, Math.hypot(down, ahead));
  const thigh = THIGH, shin = height ? SHIN * GAITER : SHIN;
  const along = (thigh * thigh - shin * shin + reach * reach) / (2 * reach);
  // Ease out the last centimetre of extension. A hard stop here snaps
  // the knee straight on every downhill footfall.
  const square = thigh * thigh - along * along;
  const bend = Math.sqrt(0.5 * (square + Math.sqrt(square * square + 0.000025)));
  knee.y += (hip.y + (ahead * bend - down * along) / reach - knee.y) * weight;
  knee.z += (hip.z + (down * bend + ahead * along) / reach - knee.z) * weight;
  // On a slope solve to the cuff, then extend the shin through that point.
  if (height) {
    // Allow for the widest clothed knee (8 cm) on a slope of up to 60°.
    knee.y = Math.max(knee.y, height(knee.x, knee.z) + .16);
    foot.lerp(knee, 1 - 1 / GAITER);
  }
}

const neutral = new Quaternion();
const up = new Vector3(0, 1, 0);
const normal = new Vector3();
const edge = new Vector3();

/** Fit one boot on a dry trail. The ankle follows the cuff as the
 * sole tilts about the boot centre. Return the highest hip
 * placement this leg can reach without stretching. */
export function fitBoot(boot: Mesh, foot: Vector3, pitch: number, height: (x: number, z: number) => number, yaw = 0): number {
  const x = foot.x, z = foot.z + .045;
  const middle = height(x, z);
  // Enclose the rotated tread, including a diagonal fold under one toe.
  const span = .165;
  const left = height(x + span, z), right = height(x - span, z);
  const toe = height(x, z + span), heel = height(x, z - span);
  normal.set(right - left, span * 2, heel - toe).normalize();
  boot.quaternion.setFromUnitVectors(up, normal);
  boot.rotateY(yaw);
  boot.position.set(x, middle + .05 / normal.y, z);

  // Over a fold the average plane can cut the ground. Test the perimeter
  // of the widest sole from cast.ts and lift only as far as needed.
  if (Math.abs(left + right - 2 * middle) + Math.abs(toe + heel - 2 * middle) > 1e-5) {
    let rise = 0;
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      edge.set(.083 * (.94 + .16 * Math.cos(a)) * Math.sin(a), -.05, .104 * Math.cos(a)).applyQuaternion(boot.quaternion);
      rise = Math.max(rise, height(x + edge.x, z + edge.z) - boot.position.y - edge.y);
    }
    boot.position.y += rise;
  }
  // The rock already lifts a trailing heel on a descent. Leave space for
  // the coat by reducing its roll and rise together, preserving toe clearance.
  const rise = foot.y - .06 + .106 * Math.abs(Math.sin(pitch)) * (1 / normal.y - 1);
  const room = Math.max(.025, .388 - boot.position.y);
  // A lifted foot unrolls as it leaves the side slope.
  boot.quaternion.slerp(neutral, .68 * MathUtils.smoothstep(Math.min(rise, room), .115, .255));
  boot.rotateX(rise > room ? Math.asin(Math.sin(pitch) * room / rise) : pitch);
  boot.position.y += Math.min(rise, room);
  foot.set(0, .08, -.033).applyQuaternion(boot.quaternion).add(boot.position);
  return foot.y + Math.sqrt(Math.max(0, (THIGH + SHIN * GAITER) ** 2 - foot.z ** 2)) - .03;
}
