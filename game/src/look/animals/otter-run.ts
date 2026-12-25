/**
 * How an otter gets about ashore: a lope, the hind feet and then the forefeet, its long back arched high as they gather under it and flat as it
 * springs. A foot that is down stays where it landed. All in the otter's own frame (metres, facing -z, standing on the plane at 0).
 */
import { smooth } from './rig.ts';
import type { Pose } from './rig.ts';

/** An otter on its feet. */
export interface Lope {
  /** The share gone by of the bound it is in. */
  share: number;
  /** 1 reared on its haunches, forepaws off the ground, to wheel round. */
  rear: number;
  /** How far the ground stands over the plane it runs on, some metres to its right and behind it. */
  bed(right: number, behind: number): number;
}

/** Metres of a bound. */
export const OTTER_STRIDE = 0.98;

/** One leg: when in the bound its toes come down and leave, how far ahead of its joint they land, and metres from its heel to their tips. */
interface Leg {
  name: string;
  down: number;
  off: number;
  reach: number;
  paw: number;
  /** How it comes forward: shares of its time in the air, the leg and the paw (radians, forward and toes up more than 0), metres it is drawn up. */
  swing: readonly (readonly [number, number, number, number])[];
}
const HIND = { reach: 0.142, paw: 0.08, swing: [[0.24, -1.05, -1.75, 0.004], [0.5, -0.62, -1.3, 0.034], [0.76, 0.42, 0.1, 0.034]] } as const;
const FORE = { reach: 0.118, paw: 0.066, swing: [[0.2, -0.95, -1.7, 0.02], [0.48, -0.15, -1.2, 0.036], [0.78, 0.98, 0.35, 0.012]] } as const;
/** One foot of each pair comes down a little after the other. */
const LEGS: readonly Leg[] = [
  { name: 'legRR', down: 0, off: 0.26, ...HIND },
  { name: 'legRL', down: 0.035, off: 0.295, ...HIND },
  { name: 'legFL', down: 0.47, off: 0.71, ...FORE },
  { name: 'legFR', down: 0.52, off: 0.76, ...FORE },
];

const cubic = (t: number, a: number, da: number, b: number, db: number): number =>
  a + t * (da + t * (3 * (b - a) - 2 * da - db + t * (2 * (a - b) + da + db)));

/** Up, and back: the plane it runs in. */
type Point = readonly [y: number, z: number];
const plus = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]];
const less = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const turned = ([y, z]: Point, by: number): Point => [y * Math.cos(by) - z * Math.sin(by), y * Math.sin(by) + z * Math.cos(by)];
/** The turn, more than 0 forward, that brings a limb drawn one way to lie another. */
function between(from: Point, to: Point): number {
  const turn = Math.atan2(to[1], to[0]) - Math.atan2(from[1], from[0]);
  return turn > Math.PI ? turn - 2 * Math.PI : turn < -Math.PI ? turn + 2 * Math.PI : turn;
}

/** Set the otter's back, tail and legs for its place in a bound. Its head is its own. Returns how far its nose is up, for the head to mind. */
export function lope(pose: Pose, { share, rear, bed }: Lope): number {
  const { pivots, partNames } = pose.model;
  const pivot = (part: string): Point => [pivots[3 * pose.index(part) + 1], pivots[3 * pose.index(part) + 2]];
  const spine = pivot('front'), loin = pivot('rear'), shoulder = pivot('legFR'), hip = pivot('legRR');

  /** The trunk at a share of the bound: nose up, hips up (both radians), how high the back stands, and where that carries a joint. */
  const trunk = (now: number) => {
    const swell = (mean: number, height: number, peak: number): number => mean + height * Math.cos(2 * Math.PI * (now - peak));
    const chest = swell(0.004, 0.018, 0.09), back = swell(0.024, 0.036, 0.86), hips = swell(0.01, 0.02, 0.62);
    // Reared up, the hips stay down over the hind feet and the chest swings high.
    const lift = back * (1 - rear) + 0.08 * rear;
    const nose = Math.asin((chest - back) / (spine[1] - shoulder[1])) * (1 - rear) + 0.5 * rear;
    const chestAt = (p: Point): Point => plus([spine[0] + lift, spine[1]], turned(less(p, spine), nose));
    const root = chestAt(loin), arm = less(hip, loin);
    // The loins bend to put the hips where they should be, whatever the back does.
    const aft = Math.asin(Math.min(0.99, (root[0] + arm[0] - hip[0] - hips * (1 - rear)) / arm[1]));
    const hipsAt = (p: Point): Point => plus(root, turned(less(p, loin), aft));
    return { lift, nose, aft, at: (name: string): Point => (name.startsWith('legF') ? chestAt : hipsAt)(pivot(name)) };
  };
  const now = trunk(share);
  pose.set('front', now.nose).move('front', 0, now.lift, 0).set('rear', now.aft - now.nose);
  // The tail streams out behind, held clear of the ground, and its tip lags the bound.
  const late = trunk(share - 0.12).lift - now.lift;
  const root = now.at('tail'), brush = less([0.035, 0.776], pivot('tail'));
  const high = 0.13 + 0.9 * late + Math.max(0, bed(0, 0.85)), droop = Math.atan2(-brush[0], brush[1]);
  const stream = Math.asin(Math.max(-0.9, Math.min(0.9, (root[0] - high) / Math.hypot(...brush)))) - droop;
  pose.set('tail', stream - now.aft);
  if (partNames.includes('tailTip')) pose.set('tailTip', 0.1 - 1.6 * late);

  for (const { name, down, off, reach, paw, swing } of LEGS) {
    const held = name.startsWith('legR') ? now.aft : now.nose;
    if (!partNames.includes('paw' + name)) {
      // Far off it is drawn with stiff legs.
      pose.set(name, 0.6 * Math.cos(2 * Math.PI * (share - down)) - held);
      continue;
    }
    const top = pivot(name), wrist = pivot('paw' + name), toe: Point = [0.001, wrist[1] - paw];
    const upper = less(wrist, top), lower = less(toe, wrist), a = Math.hypot(...upper), b = Math.hypot(...lower);
    const right = pivots[3 * pose.index('paw' + name)];
    /** Leg and paw turned to hold the toes on the ground some way back, and how far the joint gives for it, up and back. */
    const hold = (joint: Point, behind: number): number[] => {
      const rise = bed(right, behind), spot: Point = [toe[0] + rise, behind];
      const line = less(spot, joint), span = Math.min(Math.hypot(...line), (a + b) * 0.998);
      const inside = Math.acos(Math.max(-1, Math.min(1, (a * a + span * span - b * b) / (2 * a * span))));
      let heel = plus(joint, turned([(line[0] / Math.hypot(...line)) * a, (line[1] / Math.hypot(...line)) * a], -inside));
      // The heel rests on the ground, no lower. A leg too long for that is pushed up into its joint.
      if (heel[0] < wrist[0] + rise) heel = [wrist[0] + rise, behind - lower[1]];
      const leg = less(heel, joint), give = 1 - a / Math.hypot(...leg);
      return [between(upper, leg), between(lower, less(spot, heel)), leg[0] * give, leg[1] * give];
    };
    /** In the stance: the toes stay where they came down while the otter goes by. */
    const planted = (at: number): number[] => {
      const land = trunk(down).at(name)[1] - reach;
      return hold(trunk(at).at(name), land + OTTER_STRIDE * (at - down));
    };
    const since = (share - down + 1) % 1, stance = off - down;
    let lie = planted(down + Math.min(since, stance));
    if (since > stance) {
      const landed = planted(down), air = 1 - stance;
      // Off and down at the pace of the ground going by, so the toes neither scuff nor stamp.
      const leaving = planted(off - 0.004), landing = planted(down + 0.004);
      const knots = [[0, ...lie], ...swing.map((knot) => [...knot, 0]), [1, ...landed]];
      const gone = (since - stance) / air, next = Math.max(1, knots.findIndex((knot) => knot[0] > gone));
      const from = knots[next - 1], to = knots[next], wide = to[0] - from[0];
      const slope = (k: number, axis: number): number => (k === 0 ? ((knots[0][axis] - leaving[axis - 1]) / 0.004) * air
        : k === knots.length - 1 ? ((landing[axis - 1] - landed[axis - 1]) / 0.004) * air
          : (knots[k + 1][axis] - knots[k - 1][axis]) / (knots[k + 1][0] - knots[k - 1][0]));
      lie = [1, 2, 3, 4].map((axis) => cubic((gone - from[0]) / wide, from[axis], slope(next - 1, axis) * wide, to[axis], slope(next, axis) * wide));
      // The paw comes through clear of the ground, neither its heel nor its toes under this.
      const heel = plus(plus(now.at(name), turned(upper, lie[0])), [lie[2], lie[3]]);
      const [under, tip] = [0, -paw].map((ahead) => turned([-wrist[0], ahead], lie[1]));
      const clear = heel[0] + Math.min(under[0], tip[0]) - bed(right, heel[1] + tip[1]);
      lie[2] += Math.max(0, 0.06 * gone * (1 - gone) - clear);
    }
    if (rear) {
      const wheel = name.startsWith('legR') ? hold(now.at(name), toe[1]) : [0.75, -0.75, 0, 0];
      lie = lie.map((value, axis) => value + (wheel[axis] - value) * smooth(0, 1, rear));
    }
    pose.set(name, lie[0] - held).set('paw' + name, lie[1] - lie[0]).move(name, 0, ...turned([lie[2], lie[3]], -held));
  }
  return now.nose;
}
