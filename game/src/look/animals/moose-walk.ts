/**
 * How the moose carries its weight. A walk in four beats: a hind hoof comes down, then the fore hoof on its own side,
 * then the other two, so two or three are always on the ground. A hoof is set down on one spot and stays there while
 * the body passes over it; the leg is then bent to reach that spot, knee forward and hock back, with the fetlock
 * giving under the load and folding as the hoof comes away. Half a tonne follows: the shoulders rise as the hips
 * sink, and the whole bull rolls onto the side that is standing. Pressed, it trots (`moose-flight.ts`): a hind hoof and
 * the fore hoof across from it together, knees high, the body bounced clear of the ground between one pair and the other.
 */
import * as THREE from 'three';
import { placementMatrix, strolled } from './rig.ts';
import type { Act, Hoof, Placement, Pose, Stroll } from './rig.ts';
import { ease } from './sculpt.ts';

/** Share of a stride each hoof spends on the ground. */
export const GROUNDED = 0.64;
/** The same at a trot. */
export const TROTTED = 0.4;
/** Metres in a stride, hoof to the same hoof. */
export const STRIDE = 1.5;
/** Seconds in one when only a clock drives it: the viewer, or a bull with no walk to measure. */
const BEAT = (Math.PI * 2) / 3.4;

/**
 * Each leg's beat in the stride, where its hoof is in the bind pose (metres to the right of the middle, and behind it), and where it likes to
 * stand: nothing alive stands square, metres ahead of its joint.
 */
export const LEGS = [
  { name: 'RL', beat: 0, front: false, stance: 0.17, x: -0.235, z: 0.83 },
  { name: 'FL', beat: 0.25, front: true, stance: 0.14, x: -0.215, z: -0.66 },
  { name: 'RR', beat: 0.5, front: false, stance: -0.21, x: 0.235, z: 0.83 },
  { name: 'FR', beat: 0.75, front: true, stance: -0.13, x: 0.215, z: -0.66 },
];
type Leg = (typeof LEGS)[number];
/** The foreleg it holds up when something stops it (`Act.raised`). */
const HELD = 'FL';

/** The fetlock from the middle of the sole, and the sole's ends, in metres (the rings and the hoof in `moose.ts`). */
const FETLOCK = { height: 0.192, front: 0.062, rear: 0.052 };
/** Radians a hoof points outwards. */
const SPLAY = 0.11;
const TOE = 0.0975;
const HEEL = 0.0776;

/**
 * The shoulders go down to the water with the head, and it leans back on its hocks over forelegs that prop it: radians,
 * and metres. The blades stay up beside the chest.
 */
export const BOW = { pitch: 0.055, sink: 0.02, back: 0.22, blade: 0.045 };
/** Metres the chest sinks between the shoulder blades over a foreleg that takes the weight. */
const SPRING = 0.072;
/** Its head right down on the level: metres the nose is over the ground, the neck's root ahead of its middle, the nose ahead of that. And how far it puts the nose under. */
export const GRAZE = { high: 0.567, ahead: 0.58, reach: 0.6, under: 0.07 };

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** Where the bull is on its way. Time runs in strides. */
export interface Path {
  at: number;
  /** When it sets off from a stand, and when it comes to one: infinite if it does neither. */
  begin: number;
  end: number;
  /** Metres forward, or radians round, by some moment. */
  far(at: number): number;
  turning: boolean;
  /** Metres behind its middle that it turns about (`Act.pivot`). */
  pivot?: number;
  /** 0 to 1: how far the legs open. */
  reach: number;
  trot: number;
  lean: number;
  /** Where the hooves are, if they do not go by the way it covers. */
  hooves?: readonly Hoof[];
  /** Metres farther back that the hind ones stand (`Act.astern`). */
  astern?: number;
  /** How much wider than on land it stands, 0 to 1 (`Act.apart`). */
  apart?: number;
  /** How far it holds its left forehoof up (`Act.raised`). */
  raised?: number;
}

/** `period` (seconds) and `stride` (metres): the walk of one with no stroll to go by. */
export function pathOf(act: Act, period = BEAT, stride = STRIDE): Path {
  const free = { begin: -Infinity, end: Infinity, turning: false };
  if (act.stepping) return { ...free, ...act.stepping, far: () => 0, reach: 1, raised: act.raised };
  const stroll: Stroll | undefined = act.walk ?? act.turn;
  if (!stroll) return { ...free, at: act.t / period, far: (at) => at * stride, reach: act.gait, trot: 0, lean: 0, astern: act.astern, apart: act.apart, raised: act.raised };
  const { beat, total, start, stop, seconds } = stroll;
  return {
    at: seconds / beat,
    begin: start ? 0 : -Infinity,
    end: stop ? total / beat : Infinity,
    far: (at) => strolled(stroll, at * beat).far,
    turning: !act.walk,
    pivot: act.pivot,
    reach: 1,
    trot: 0,
    lean: 0,
    astern: act.astern,
    apart: act.apart,
    raised: act.raised,
  };
}

/** One hoof: how far ahead of its place under the shoulder or hip, and how far through its swing it is (0 to 1). */
interface Footfall {
  ahead: number;
  /** The same for the spot it last stood on. */
  left: number;
  swing: number;
  /** How far this step carries the hoof, which is also how high it is worth lifting. */
  length: number;
  /** 0 as it lands, 1 as it leaves. */
  spent: number;
  /** 1 while it stands where the bull stopped or has yet to set off, 0 once it is walking. */
  rest: number;
}

/**
 * Each hoof is set down where the body will be half a stance later, so a slow start and a slow stop shorten the steps
 * by themselves. The first stance and the last are the ones it stands in.
 */
export function footfall({ at, begin, end, far }: Path, beat: number): Footfall {
  const turn = Math.floor(at - beat);
  // One that would have to be over in no time is not taken at all.
  const stands = (n: number): boolean => beat + n <= begin + 0.1 || beat + n + GROUNDED >= end - 0.2;
  const spot = (n: number): number => {
    const lands = beat + n;
    return !stands(n) ? far(lands + GROUNDED / 2) : lands <= begin + 0.1 ? 0 : far(end);
  };
  const here = spot(turn);
  const still = Number(stands(turn));
  const share = at - beat - turn;
  const left = here - far(at);
  if (share < GROUNDED) return { ahead: left, left, swing: 0, length: 0, spent: share / GROUNDED, rest: still };
  const next = spot(turn + 1);
  const from = Math.max(begin, beat + turn + GROUNDED);
  const to = Math.min(end, beat + turn + 1);
  const swing = to > from ? clamp((at - from) / (to - from), 0, 1) : 1;
  // Smooth at both ends, so the hoof leaves and meets the ground without a scuff. A hurried last step stays low.
  const time = Math.min(1, (to - from) / (1 - GROUNDED));
  const carried = ease(0, 1, swing);
  return {
    ahead: here + (next - here) * carried - far(at),
    left,
    swing,
    length: (next - here) * time,
    spent: 1,
    rest: still + (Number(stands(turn + 1)) - still) * carried,
  };
}

/** One hoof in the bull's own frame, and where it left the ground from if it is in the air. */
export function hoofOn(path: Path, leg: Leg): Hoof & { left: readonly [x: number, z: number, swivel: number] } {
  const own = path.hooves?.[LEGS.indexOf(leg)];
  if (own) return { ...own, left: [own.x, own.z, own.swivel] };
  const { ahead, left, swing, length, spent, rest } = footfall(path, leg.beat);
  const { reach, turning, pivot = 0, astern = 0, apart = 0 } = path;
  // Wheeling over its haunches it goes on standing with one foreleg ahead of the other, so that the one can cross in front.
  const stance = (leg.stance * (1 + (leg.front ? 0.7 : 0) * apart) - (leg.front ? 0 : astern)) * (pivot ? 1 : rest + 1 - reach);
  const place = (metres: number): [number, number, number] => {
    const swivel = turning ? metres * reach : 0, behind = leg.z - stance - (turning ? 0 : metres * reach) - pivot;
    return [leg.x * Math.cos(swivel) - behind * Math.sin(swivel), pivot + leg.x * Math.sin(swivel) + behind * Math.cos(swivel), swivel];
  };
  const [x, z, swivel] = place(ahead);
  return { x, z, swivel, swing, spent, length: turning ? length * 1.545 : length, left: place(left) };
}

const local = new THREE.Matrix4();

/**
 * How far the ground is over the plane the bull stands on, under each hoof in the order of `LEGS`: on a bank or a hump every leg then folds or
 * reaches to what is really under it. `ground`: its height at a point.
 */
export function footing(at: Placement, act: Act, ground: (x: number, z: number) => number, into: number[]): number[] {
  const path = pathOf(act), { elements: m } = placementMatrix(at, local);
  LEGS.forEach((leg, k) => {
    const { x, z } = hoofOn(path, leg);
    into[k] = (ground(m[0] * x + m[8] * z + m[12], m[2] * x + m[10] * z + m[14]) - (m[1] * x + m[9] * z + m[13])) / m[5];
  });
  return into;
}

const body = new THREE.Matrix4();
/** The joints of the back behind the ribs, and where the last of them, the hips, has got to. */
const BACK = ['loin', 'croup', 'hips'];
const loin = new THREE.Matrix4();
const leg = new THREE.Matrix4();
const back = new THREE.Matrix4();
const level = new THREE.Matrix4();
const angles = new THREE.Euler();
const moved = new THREE.Vector3();
const hoof = new THREE.Vector3();
const fetlock = new THREE.Vector3();

/** A part's own turn and shift about its pivot, as `writePose` applies them. */
export function carry(pose: Pose, index: number, into: THREE.Matrix4): THREE.Matrix4 {
  const k = index * 3;
  const { pivots } = pose.model;
  angles.set(pose.turn[k], pose.turn[k + 1], pose.turn[k + 2], 'XYZ');
  into.makeRotationFromEuler(angles);
  moved.fromArray(pivots, k).applyMatrix4(into);
  return into.setPosition(
    pivots[k] + pose.shift[k] - moved.x,
    pivots[k + 1] + pose.shift[k + 1] - moved.y,
    pivots[k + 2] + pose.shift[k + 2] - moved.z,
  );
}

/** Lean of a bone hanging down, seen from the side: more than 0 when its lower end is ahead. */
const lean = (y: number, z: number): number => Math.atan2(-z, -y);

/** Put one hoof where its footfall says, so many metres over the plane the body stands on, and bend the leg to it. The body's own turn must be set first. */
function stand(pose: Pose, path: Path, effort: number, bow: number, side: Leg, over: number, climb: number): void {
  const { name, front } = side;
  const { reach, trot } = path;
  const { pivots } = pose.model;
  const [thigh, shin, foot] = ['thigh', 'shin', 'foot'].map((part) => pose.index(part + name));
  const at = (part: number, axis: number): number => pivots[part * 3 + axis];
  const { x, z } = side;
  const { x: aside, z: aft, swivel, swing, length, spent } = hoofOn(path, side);
  const held = name === HELD ? (path.raised ?? 0) : 0;
  const trunk = front ? body : loin;

  // The heel comes up slowly as the hoof falls behind, till only the points of the toes are down. In the air the hoof hangs loose from the fetlock
  // while the leg swings under it, low over the ground at a walk, then flicks level to land.
  const behind = ease(0.2 + 0.12 * trot, 0.52 + 0.1 * trot, aft - x * Math.sin(swivel) - z * Math.cos(swivel));
  const step = clamp(Math.abs(length) * 1.1, 0, 1) * reach;
  // Up a bank it picks its hooves up high, however short the step.
  const high = climb * (1 - 0.6 * trot) * Math.max(step, 0.7 * Number(length > 0.02));
  const air = Math.sin(Math.PI * swing ** (1.06 - 0.2 * trot));
  // The hind one hangs on in the line of its cannon bone, toe down: it does not curl up behind.
  const fold = (front ? 0.95 + 0.3 * trot : 0.42 + 0.5 * trot) * Math.max(step, high) * Math.sin(Math.PI * clamp(swing / 0.84, 0, 1) ** 0.8) ** 1.3;
  const curl = (0.7 - 0.18 * trot) * behind + fold;
  const roll = -(front ? curl : curl / (1 + (curl / (0.8 + 0.5 * trot)) ** 6) ** (1 / 6)) - 0.95 * held + 0.15 * step * Math.sin(Math.PI * clamp((swing - 0.66) / 0.34, 0, 1));
  const height = over + ((front ? 0.125 + 0.19 * trot : 0.08 + 0.158 * trot) * step + (front ? 0.17 : 0.03) * high) * air ** 1.5 + 0.33 * held;
  // The whole limb is gathered up as it goes over: the blade slides up along the ribs, and the stifle comes up into the flank, so that neither the knee
  // nor the hock has to fold up small to clear the ground.
  const tuck = Math.max(held, Math.max(step, high) * Math.sin(Math.PI * clamp(swing / 0.92, 0, 1)) ** 1.4);
  // Whichever end of the sole is lower rests at that height.
  const sole = height + Math.sin(Math.abs(roll)) * (roll < 0 ? TOE : HEEL);
  hoof.set(aside, sole, aft + 0.1 * held + (roll < 0 && !swing ? TOE * (Math.cos(roll) - 1) : 0));

  // The fetlock rides over the hoof and sinks a little while it carries weight.
  level.makeRotationFromEuler(angles.set(roll, -swivel - Math.sign(x) * SPLAY, 0, 'YXZ'));
  // Half a tonne comes on to it soon after it lands, and goes off it slowly.
  const load = swing ? 0 : effort * Math.sin(Math.PI * spent ** 0.7);
  fetlock.set(0, FETLOCK.height - 0.05 * load, (front ? FETLOCK.front : FETLOCK.rear) + 0.028 * load).applyMatrix4(level).add(hoof);
  fetlock.applyMatrix4(back.copy(trunk).invert());

  // The shoulder blade and the pelvis swing with the leg and take up part of the stride.
  const kneeY = at(shin, 1) - at(thigh, 1);
  const kneeZ = at(shin, 2) - at(thigh, 2);
  const cannonY = FETLOCK.height - at(shin, 1);
  const cannonZ = at(foot, 2) + (front ? FETLOCK.front : FETLOCK.rear) - at(shin, 2);
  const upper = Math.hypot(kneeY, kneeZ);
  const lower = Math.hypot(cannonY, cannonZ);
  const across = fetlock.x - x;
  const home = cannonZ + kneeZ;
  // Leaning back over legs that stay where they are only tips them.
  const glide = (front ? 0.33 : 0.26) * (fetlock.z - at(thigh, 2) - home + BOW.back * bow) - (front ? 0.035 : 0.075) * tuck;
  const run = fetlock.z - at(thigh, 2) - glide;
  // At full stretch the leg pulls the shoulder or the hip down with it. As the bull bows, its chest sinks between the shoulder blades.
  const longest = (upper + lower) * 0.9995;
  const tall = Math.sqrt(Math.max(0.01, longest * longest - run * run - across * across));
  // Off the ground again it comes out of that stretch bit by bit, folding as the shoulder rises, not with a snap.
  // At a walk, too, the chest sinks between the blades over the leg that carries it, and the leg itself stays a straight prop.
  // The knee stays locked from the moment the hoof is down, so the blade gives way at once and the chest comes down past it.
  const prop = effort * (swing ? 1 - ease(0, 0.4, swing) + ease(0.7, 1, swing) : 1);
  const most = front ? Math.max(BOW.blade * bow, 0.045 * prop + SPRING * load + 0.066 * climb) + 0.04 * tuck : 0.085 * tuck, spare = fetlock.y + tall - at(thigh, 1), give = 0.02 * Math.sin(Math.PI * swing);
  const drop = Math.min(most, spare) - (give > 1e-5 ? give * Math.log1p(Math.exp(-Math.abs(most - spare) / give)) : 0);
  const fall = fetlock.y - at(thigh, 1) - drop;
  const span = Math.hypot(fall, across, run);
  const corner = (a: number, b: number, c: number): number => Math.acos(clamp((a * a + b * b - c * c) / (2 * a * b), -1, 1));
  const bend = front ? 1 : -1;
  // The knee and the hock set how the limb lies in its own plane. That plane tips out to the hoof, and then swings to it.
  const line = lean(kneeY, kneeZ) - bend * corner(upper, span, lower);
  const down = span * Math.cos(line);
  const tip = Math.asin(clamp(across / down, -0.62, 0.62));
  pose.set('thigh' + name, lean(fall, run) - lean(-down * Math.cos(tip), -span * Math.sin(line)), 0, tip).move('thigh' + name, 0, drop, glide);
  const flexed = line - bend * corner(lower, span, upper) - lean(cannonY, cannonZ);
  pose.set('shin' + name, flexed).set('knee' + name, flexed / 2);

  // Last, the hoof itself: level (or rolled) on its spot, whatever the bones above it do.
  leg.multiplyMatrices(trunk, carry(pose, thigh, local)).multiply(carry(pose, shin, local)).invert();
  hoof.applyMatrix4(leg);
  angles.setFromRotationMatrix(local.extractRotation(leg).multiply(level), 'XYZ');
  pose.set('foot' + name, angles.x, angles.y, angles.z).move('foot' + name, hoof.x - x, hoof.y - at(foot, 1), hoof.z - z);
}

/** How hard it works its way up a bank or out of the water, 0 to 1: gathered up before its first stride, and most of it spent in the ones after that. */
export const heave = (act: Act): number => act.climb ?? 0;

/** The bob of a walk, for the neck and head to follow: -1 as the shoulders sink, 1 as they rise over a standing foreleg. */
export function rise(path: Path, late = 0): number {
  return Math.cos(4 * Math.PI * (path.at - 0.065 - late));
}

/** Set the body and all four legs for this moment of the walk, the turn or the stand. */
export function walk(pose: Pose, act: Act, path: Path): void {
  const effort = act.gait * (path.turning ? 0.6 : 1);
  const beat = 2 * Math.PI * (path.at - 0.94);
  // At a trot the two ends go up and down together, and it neither pitches nor rolls as much.
  const level = effort * (1 - 0.6 * path.trot);
  const bounce = effort * path.trot * 0.034 * Math.cos(4 * Math.PI * (path.at - TROTTED / 2));
  // Standing, it breathes and lets its weight go slowly from one side to the other. The hooves do not move.
  const idle = (1 - act.gait) * (1 - act.feed);
  const held = path.raised ?? 0;
  const shift = idle * Math.sin(act.t * 0.37) * (1 - held);
  // Uphill it goes by heaves, one from each hind leg. It gathers: the haunches sink over bent hocks, the back rounds, and the forehand comes up with the
  // hoof that reaches for the bank. Then it drives: the hind leg straightens out behind, and throws the whole bull up and on over the foreleg it has planted.
  const climb = heave(act), stride = 2 * Math.PI * path.at;
  const push = climb * ease(0, 0.3, effort), crouch = climb - push, drive = Math.cos(2 * stride - 1.1);
  // It rocks about its hips: the heavy forehand comes up over each foreleg in turn and goes down between them, and the back gives a little between the two ends,
  // so that the croup sinks over the hind leg it stands on while the withers rise.
  const rock = (0.056 - 0.018 * push) * level * rise(path);
  // Round a bend it bends too: the shoulders lead into it, and the hips come after.
  const bend = path.turning ? clamp(-0.27 * (path.far(path.at + 0.15) - path.far(path.at - 0.15)) / 0.3, -0.23, 0.23) * act.gait : 1.3 * path.lean;
  pose
    .set(
      'body',
      rock + 0.004 * idle * Math.sin(act.t * 1.7) - BOW.pitch * act.feed - 0.056 * push - 0.058 * push * drive + 0.05 * crouch + 0.035 * act.lift * (1 - act.gait) - 0.012 * held,
      0.012 * shift + 0.034 * level * Math.cos(stride - 0.6) + 0.45 * bend,
      (0.052 + 0.026 * climb) * level * Math.cos(beat) + 0.02 * shift + path.lean - 0.022 * held,
    )
    .move(
      'body',
      (0.046 + 0.024 * climb) * level * Math.cos(beat) + 0.036 * shift + 0.045 * held,
      -0.045 * effort + 0.8 * rock - 0.004 * push - 0.064 * crouch - BOW.sink * act.feed - bounce + 0.046 * push * drive,
      BOW.back * act.feed + 0.085 * crouch - push * (0.085 + 0.095 * Math.sin(2 * stride - 1.1)),
    );
  // The hip goes forward with its own leg, and sinks on the side whose leg is in the air.
  const swayed = level * (1 + 0.9 * climb), rest = 0.03 * shift;
  const [yaw, dip] = [-0.1 * swayed * Math.cos(stride) - bend, -0.08 * swayed * Math.cos(stride - 2 * Math.PI * 0.32) + rest];
  // The give runs back along it like a wave: shoulders, loin, croup, hips.
  const flex = (late: number): number => 0.075 * level * rise(path, late) * (1 - push) + 0.08 * crouch - push * (0.01 + 0.07 * drive);
  loin.copy(carry(pose, pose.index('body'), body));
  BACK.forEach((part, k) => loin.multiply(carry(pose.set(part, flex(0.025 * (k + 1)) / BACK.length, yaw / BACK.length, dip / BACK.length), pose.index(part), local)));
  LEGS.forEach((side, k) => stand(pose, path, effort, act.feed, side, act.footing?.[k] ?? 0, climb));
}
