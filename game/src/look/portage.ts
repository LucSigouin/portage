/**
 * Carrying the canoe over land, as the look draws it (stage 6b; Luc: walked, canoe carried).
 *
 * The rules (`sim/portage.ts`, another branch) say who carries it and where it is: `canoe.portagedBy` lists the
 * carriers, the first leads, and `canoe.position` is the hull's middle on the ground under them, `canoe.heading` the
 * way it points. The look does the rest, here:
 *
 * - **The canoe goes over, upside down, on the carriers' shoulders.** Each carrier stands under the hull at a station of
 *   their own (`PORTAGE_STATIONS`: alone, at the yoke just forward of the middle, the bow tipped up to see the trail;
 *   two, at the bow and stern quarters; three and four, spread between). The leader is the one at the bow.
 * - **The hull rests on a yoke** at each station: a carved bar under the gunwales with two leather pads that sit on
 *   the shoulders. The hull stands as high as the tallest head needs (a head goes up inside the hull, as a real
 *   carrier's does, and never through it), and tips with the ground between the first carrier and the last.
 * - **The carry pose**: both hands up on the gunwales a little ahead of the shoulders, elbows out, the body leaning
 *   into the load, a shorter, heavier stride. Every carrier is placed by the look under their own station, so the
 *   hull and the people under it always agree, whatever spacing the rules keep.
 * - **What stays in the canoe stays** (Luc: one trip, everything stays in). What would hang down through the carriers
 *   once the hull is over (a mast, a sail, a canopy, a lantern pole, an outrigger, a rudder) is drawn unshipped while it
 *   is carried, and back the moment it is set down. The loose kit, the bilge water and the paddles left across the
 *   gunwales are not drawn while it is upside down.
 *
 * Nothing here moves by itself: the hull moves when its carriers walk, and only then.
 */
import * as THREE from 'three';
import { HULL_TIERS } from '../data/index.ts';
import type { CharacterId } from '../data/index.ts';
import type { GameState, PlayerId } from '../sim/index.ts';
import { KIND } from './b2/detail.js';
import { Builder, THIN, nextId } from './b2/geo.js';
import { PAL } from './b2/palette.js';
import type { Crew as Figure, HullShape } from './b2/canoe.js';
import { CAST_BUILD } from './cast.ts';

/**
 * The carriers of the canoe, the leader first. Empty unless it is carried.
 *
 * THE NARROW CAST (for the merge): `portagedBy` is added to `CanoeState` by the rules' branch (map-s6). Until then it
 * is read through this one cast, so the look compiles on its own. Once the rules are in, this is
 * `return state.canoe.portagedBy;`.
 */
export function portageCrew(state: GameState): readonly PlayerId[] {
  return (state.canoe as { portagedBy?: readonly PlayerId[] }).portagedBy ?? [];
}

/**
 * Where each carrier stands under the hull, by how many carry it: a share of the hull's length from its middle, bow
 * positive. The first in each row is the leader's: alone at the yoke, with more at the bow. Past four, four carry.
 */
export const PORTAGE_STATIONS: readonly (readonly number[])[] = [
  [],
  [0.03],
  [0.3, -0.3],
  [0.31, -0.31, 0],
  [0.33, -0.33, 0.11, -0.11],
];

/** The hips of a carrier, metres off the ground: the knees a little bent under the load (standing: 0.8). */
export const CARRY_HIP = 0.775;
/** How far a carrier leans into the load, radians. */
export const CARRY_LEAN = 0.09;
/** One carrying alone tips the bow up this much, radians, to see the trail ahead. */
export const SOLO_TILT = 0.085;
/** The hull never tips more than this with the ground, radians. */
const MOST_PITCH = 0.3;
/** Metres a carrier's stride covers: shorter than a walk's 1.5 under the load. */
export const CARRY_STRIDE = 1.15;
/** The least gap from the shoulder joint up to the gunwale: a pad and a yoke between. */
const LEAST_CLEARANCE = 0.17;
/** Room kept between the top of a head and the hull's skin above it, metres. */
export const HEAD_ROOM = 0.03;
/** The hull's skin and the planking inside it, metres. */
const SKIN = 0.03;
/** The shoulder joint sits 0.43 m up the torso from the hips (`createPaddler`). */
const SHOULDER_UP = 0.43;
/** The top of the coat over the shoulder, above the shoulder joint, where the pad rests (before the torso's scale). */
const SHOULDER_TOP = 0.085;
/** The yoke: its bar hangs this far under the gunwale, this thick. Its pads stand this far out from the middle (before scale). */
const BAR_DROP = 0.035;
const BAR_THICK = 0.035;
const PAD_OUT = 0.15;
/** The hands hold the gunwale this far ahead of the station (alone: further, the arms out along the rails), this far in from its outside and under its top. */
const HAND_AHEAD = 0.22;
const HAND_AHEAD_ALONE = 0.34;
const HAND_IN = 0.035;
const HAND_UNDER = 0.05;

/** What carries the look needs to know of one carrier. */
export interface CarrierIn {
  id: PlayerId;
  character: CharacterId;
}

/** One carrier as the look places them. */
export interface CarrierPlace {
  id: PlayerId;
  character: CharacterId;
  /** Index into this crew size's stations: 0 leads. */
  station: number;
  /** Metres along the hull from its middle, bow positive. */
  along: number;
  /** Where the feet are, in the world. */
  x: number;
  y: number;
  z: number;
  /** Metres from the shoulder joint up to the gunwale this carrier needs, and how much more the hull stands above that. */
  clearance: number;
  spare: number;
}

export interface CarryPlan {
  /** The canoe group's place and turn: bow up `pitch`, turned `heading`, over (rolled half round). */
  position: THREE.Vector3;
  pitch: number;
  heading: number;
  carriers: CarrierPlace[];
}

/** How high a carrier's shoulder joint stands over their feet, metres. */
export function shoulderHeight(character: CharacterId): number {
  return CARRY_HIP + SHOULDER_UP * CAST_BUILD[character].scale[1] * Math.cos(CARRY_LEAN);
}

/** How far the top of a carrier's headgear stands over their shoulder joint, metres. */
export function headAbove(character: CharacterId): number {
  const build = CAST_BUILD[character];
  return (build.top - SHOULDER_UP * build.scale[1]) * Math.cos(CARRY_LEAN);
}

/** The hull's depth inside, from the gunwale's plane to its skin over the keel, at `along` metres from the middle. */
export function hullInside(shape: HullShape, along: number): number {
  return shape.sheerAt(along) - shape.hullPoint(along / shape.HL, 0).y - SKIN;
}

/** The gap from the shoulder joint to the gunwale a carrier needs at a station: room for the head inside the hull, and the yoke's pads. */
export function clearanceFor(shape: HullShape, character: CharacterId, along: number): number {
  return Math.max(LEAST_CLEARANCE, headAbove(character) - hullInside(shape, along) + HEAD_ROOM);
}

const work = { matrix: new THREE.Matrix4(), euler: new THREE.Euler(0, 0, 0, 'YXZ'), point: new THREE.Vector3(), quaternion: new THREE.Quaternion(), unit: new THREE.Vector3(1, 1, 1) };

/** The canoe group's matrix for a carried hull: at `position`, bow up `pitch`, turned to `heading`, rolled over. */
export function carriedMatrix(position: THREE.Vector3, pitch: number, heading: number, target = new THREE.Matrix4()): THREE.Matrix4 {
  work.euler.set(pitch, -heading, Math.PI, 'YXZ');
  return target.compose(position, work.quaternion.setFromEuler(work.euler), work.unit);
}

/**
 * Where the hull and each carrier go. `centre` is the rules' `canoe.position` (the hull's middle on the ground),
 * `ground` the height feet stand at. The carriers are handed in leader first, as the rules list them.
 */
export function planCarry(
  centre: { x: number; z: number }, heading: number, tier: number, shape: HullShape, crew: readonly CarrierIn[],
  ground: (x: number, z: number) => number,
): CarryPlan {
  const { length, draft } = HULL_TIERS[tier].dimensions;
  const carriers = crew.slice(0, PORTAGE_STATIONS.length - 1);
  const stations = PORTAGE_STATIONS[carriers.length];
  const forwardX = Math.sin(heading);
  const forwardZ = -Math.cos(heading);
  const along = stations.map((share) => share * length);
  const clearance = carriers.map((carrier, index) => clearanceFor(shape, carrier.character, along[index]));
  const needAt = (index: number, x: number, z: number): number => ground(x, z) + shoulderHeight(carriers[index].character) + clearance[index];
  // How the hull tips: with the ground from the last carrier to the first; alone, bow up over the ground's own slope.
  let pitch = 0;
  if (carriers.length === 1) {
    const reach = 1.2;
    const slope = (ground(centre.x + forwardX * reach, centre.z + forwardZ * reach) - ground(centre.x - forwardX * reach, centre.z - forwardZ * reach)) / (2 * reach);
    pitch = SOLO_TILT + Math.atan(slope);
  } else if (carriers.length > 1) {
    const front = along.indexOf(Math.max(...along));
    const back = along.indexOf(Math.min(...along));
    const rise = needAt(front, centre.x + forwardX * along[front], centre.z + forwardZ * along[front]) - needAt(back, centre.x + forwardX * along[back], centre.z + forwardZ * along[back]);
    pitch = Math.atan2(rise, along[front] - along[back]);
  }
  pitch = Math.max(-MOST_PITCH, Math.min(MOST_PITCH, pitch));
  // Each station's gunwale in the world with the hull's middle at height 0; then the hull goes up as far as the one who needs most.
  const position = new THREE.Vector3(centre.x, 0, centre.z);
  const matrix = carriedMatrix(position, pitch, heading, work.matrix);
  const stationPoints = along.map((metres) => new THREE.Vector3(0, shape.sheerAt(metres) - draft, -metres).applyMatrix4(matrix));
  const feet = stationPoints.map((point) => ground(point.x, point.z));
  let height = -Infinity;
  stationPoints.forEach((point, index) => {
    height = Math.max(height, feet[index] + shoulderHeight(carriers[index].character) + clearance[index] - point.y);
  });
  position.y = carriers.length > 0 ? height : 0;
  return {
    position,
    pitch,
    heading,
    carriers: carriers.map((carrier, index) => ({
      id: carrier.id,
      character: carrier.character,
      station: index,
      along: along[index],
      x: stationPoints[index].x,
      y: feet[index],
      z: stationPoints[index].z,
      clearance: clearance[index],
      spare: Math.max(0, height + stationPoints[index].y - (feet[index] + shoulderHeight(carrier.character) + clearance[index])),
    })),
  };
}

/** Where a carrier's hands hold the gunwales, in canoe space (bow toward -z, the hull right way up): left rail first. */
export function gripsFor(shape: HullShape, tier: number, along: number, alone: boolean): [THREE.Vector3, THREE.Vector3] {
  const { draft } = HULL_TIERS[tier].dimensions;
  const at = along + (alone ? HAND_AHEAD_ALONE : HAND_AHEAD);
  const out = shape.halfBeamAt(at) - HAND_IN;
  const y = shape.sheerAt(at) - draft + HAND_UNDER;
  return [new THREE.Vector3(out, y, -at), new THREE.Vector3(-out, y, -at)];
}

/** What `pose` of the paddler's rig takes (`createPaddler` in `b2/canoe.js`). */
interface PoseArgs {
  hipY: number; lean: number; twist: number; tilt: number;
  handL: THREE.Vector3; handR: THREE.Vector3; kneeL: THREE.Vector3; kneeR: THREE.Vector3; footL: THREE.Vector3; footR: THREE.Vector3;
  footYaw: number; elbowL?: THREE.Vector3; elbowR?: THREE.Vector3;
}
/**
 * The second narrow cast (for the merge): `b2/canoe.d.ts` does not list the rig's `pose`, which this file is not the
 * owner of. It is there (`createPaddler` returns it). Add `pose` to the d.ts's `paddler` and this goes.
 */
type Rig = { pose(args: PoseArgs): void };

const carry = {
  handL: new THREE.Vector3(), handR: new THREE.Vector3(), kneeL: new THREE.Vector3(), kneeR: new THREE.Vector3(),
  footL: new THREE.Vector3(), footR: new THREE.Vector3(), elbowL: new THREE.Vector3(0.9, -0.55, 0.15), elbowR: new THREE.Vector3(-0.9, -0.55, 0.15),
};

/**
 * Pose a figure for the carry: `handLeft` and `handRight` are where its hands hold the gunwales, in the figure's own
 * space (it faces +z there). `stride` is radians of its walk, `moving` 0 to 1. The legs walk as `stand` walks them, with
 * the knees a little more bent and the steps shorter; the body leans into the load and does not turn.
 */
export function poseCarrier(figure: Figure, time: number, stride: number, moving: number, handLeft: THREE.Vector3, handRight: THREE.Vector3): void {
  // `stand` first: it puts away the bailing tin and the paddle, as it does ashore. The carry then poses every joint again.
  figure.stand(time, stride, moving, 0, false, null);
  const swing = Math.sin(stride) * 0.17 * moving;
  const liftL = Math.max(0, Math.cos(stride)) * 0.06 * moving;
  const liftR = Math.max(0, -Math.cos(stride)) * 0.06 * moving;
  (figure.paddler as unknown as Rig).pose({
    hipY: CARRY_HIP - 0.014 * moving * Math.abs(Math.cos(stride)),
    lean: CARRY_LEAN,
    twist: 0,
    tilt: 0,
    handL: carry.handL.copy(handLeft),
    handR: carry.handR.copy(handRight),
    kneeL: carry.kneeL.set(0.1, 0.42 + liftL * 0.5, 0.06 + swing * 0.55 + 0.04 * moving),
    kneeR: carry.kneeR.set(-0.1, 0.42 + liftR * 0.5, 0.07 - swing * 0.55 + 0.04 * moving),
    footL: carry.footL.set(0.11, 0.06 + liftL, swing),
    footR: carry.footR.set(-0.12, 0.06 + liftR, 0.04 * (1 - moving) - swing),
    footYaw: 0,
    elbowL: carry.elbowL,
    elbowR: carry.elbowR,
  });
}

/** A yoke: what one carrier's shoulders bear the hull by. */
interface Yoke {
  /** The bar, hung under the gunwales, in canoe space at its station. */
  bar: THREE.Mesh;
  /** The two pads, drawn a metre long and squashed to the gap they fill. */
  pads: THREE.Mesh;
  key: string;
}

/**
 * The yokes, one a carrier. They hang in the canoe group (canoe space, the hull right way up: so a pad that hangs down
 * when the hull is over is drawn standing up from the bar here). Each is built the first time its station, hull and
 * carrier's build need it.
 */
export class Yokes {
  readonly group = new THREE.Group();
  private readonly yokes: Yoke[] = [];
  private readonly built = new Map<string, { bar: THREE.BufferGeometry; pads: THREE.BufferGeometry }>();

  constructor() {
    this.group.name = 'portage-yokes';
    this.group.visible = false;
  }

  private geometryFor(shape: HullShape, tier: number, along: number, character: CharacterId): { bar: THREE.BufferGeometry; pads: THREE.BufferGeometry } {
    const key = `${tier}:${along.toFixed(3)}:${character}`;
    let pair = this.built.get(key);
    if (pair) return pair;
    const rail = shape.halfBeamAt(along);
    const padOut = PAD_OUT * CAST_BUILD[character].scale[0];
    // The bar: a carved yoke, flat on top and thicker at the middle where the neck goes, hung from the rails by two cleats.
    const bar = new Builder(4100 + Math.round(along * 100));
    const wood = nextId();
    const half = rail - 0.012;
    for (const side of [-1, 1]) {
      bar.box(0.05, BAR_DROP + 0.012, 0.075, PAL.woodDark, { pos: [side * (half - 0.025), (BAR_DROP + 0.012) / 2 - 0.006, 0], kind: KIND.WOOD });
    }
    const steps = 8;
    for (let index = 0; index < steps; index += 1) {
      const from = -half + (2 * half * index) / steps;
      const to = -half + (2 * half * (index + 1)) / steps;
      const middle = (from + to) / 2;
      // Deeper toward the middle: the bar's lower edge is a shallow curve, as a yoke is carved.
      const deep = BAR_THICK * (0.75 + 0.45 * (1 - (middle / half) ** 2));
      bar.box(to - from + 0.002, deep, 0.07, PAL.woodLight, { pos: [middle, BAR_DROP + deep / 2, 0], id: wood, kind: KIND.WOOD, axis: 0 });
    }
    // The pads: leather over stuffing, laced to the bar, a metre tall here and squashed to the gap.
    const pads = new Builder(4200 + Math.round(along * 100));
    for (const side of [-1, 1]) {
      const id = nextId();
      pads.box(0.1, 1, 0.17, PAL.rustDark, { pos: [side * padOut, 0.5, 0], id, kind: KIND.CLOTH, flat: true });
      pads.box(0.106, 0.18, 0.176, '#6e4a36', { pos: [side * padOut, 0.12, 0], id, kind: KIND.CLOTH, flat: true });
      for (const lace of [-0.05, 0.05]) pads.box(0.11, 0.06, 0.012, PAL.cream, { pos: [side * padOut, 0.05, lace], id: THIN, kind: KIND.ROPE });
    }
    pair = { bar: bar.geometry(), pads: pads.geometry() };
    this.built.set(key, pair);
    return pair;
  }

  /** Show one yoke a carrier, each filling the gap to its carrier's shoulders, or none. */
  sync(plan: CarryPlan | null, shape: HullShape, tier: number, material: THREE.Material): void {
    this.group.visible = plan !== null && plan.carriers.length > 0;
    const carriers = plan?.carriers ?? [];
    const { draft } = HULL_TIERS[tier].dimensions;
    carriers.forEach((carrier, index) => {
      let yoke = this.yokes[index];
      const pair = this.geometryFor(shape, tier, carrier.along, carrier.character);
      if (!yoke) {
        yoke = { bar: new THREE.Mesh(pair.bar, material), pads: new THREE.Mesh(pair.pads, material), key: '' };
        yoke.bar.name = `yoke:${index}`;
        yoke.pads.name = `pads:${index}`;
        this.yokes.push(yoke);
        this.group.add(yoke.bar, yoke.pads);
      }
      yoke.bar.geometry = pair.bar;
      yoke.pads.geometry = pair.pads;
      const gunwale = shape.sheerAt(carrier.along) - draft;
      yoke.bar.position.set(0, gunwale, -carrier.along);
      // From under the bar to the top of the coat over the shoulder.
      const gap = carrier.clearance + carrier.spare - BAR_DROP - BAR_THICK * 1.2 - SHOULDER_TOP * CAST_BUILD[carrier.character].scale[1];
      yoke.pads.position.set(0, gunwale + BAR_DROP + BAR_THICK * 1.2, -carrier.along);
      yoke.pads.scale.set(1, Math.max(0.02, gap), 1);
      yoke.bar.visible = true;
      yoke.pads.visible = true;
    });
    for (let index = carriers.length; index < this.yokes.length; index += 1) {
      this.yokes[index].bar.visible = false;
      this.yokes[index].pads.visible = false;
    }
  }

  /** The pads' bottoms in canoe space, one a shown yoke: for the tests. */
  padBottoms(): THREE.Vector3[] {
    return this.yokes.filter((yoke) => yoke.pads.visible).map((yoke) => new THREE.Vector3(0, yoke.pads.position.y + yoke.pads.scale.y, yoke.pads.position.z));
  }

  dispose(): void {
    for (const pair of this.built.values()) {
      pair.bar.dispose();
      pair.pads.dispose();
    }
    this.built.clear();
  }
}
