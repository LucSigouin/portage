/**
 * Fitting a model file to the game (the Tripo trial, branch `asset-model`): a model comes at any size, standing at any
 * point and facing any way. Here it is measured, never assumed: its feet put on the ground (y = 0), turned to face the
 * way the coded moose faces (-z), and scaled to the coded moose's size in metres. Plain numbers, no graphics card.
 *
 * Up is the file format's own rule (glTF is y up): only the turn about y is measured. The head end is found from the
 * shape: along the long axis, the high part of an animal (head, antlers, hump) sits toward its front. When that is too
 * close to the middle to say, the answer says so and a turn can be given by hand (`yawDegrees`).
 */
import * as THREE from 'three';

/** What the shape says about its facing. */
export interface Facing {
  /** The long level axis of the shape, nose to tail. */
  long: 'x' | 'z';
  /** Which way along it the front lies. */
  front: 1 | -1;
  /** How far toward the front the high part sits, as a share of half the length: 0 says nothing, 0.3 is clear. */
  lean: number;
  /** Too close to the middle to trust. */
  unsure: boolean;
}

/** The size to fit to, in metres: the coded moose's, as the game builds it. */
export interface Target {
  /** Nose to tail (z). */
  length: number;
  /** Ground to the top (y). */
  height: number;
  /** The middle of its footprint (x, z), so the model stands where the coded one stands. */
  centreX: number;
  centreZ: number;
}

export interface Fit {
  /** The turn about y, radians, that brings the head to -z. */
  yaw: number;
  /** Measured, or given by hand. */
  yawFrom: 'measured' | 'given';
  facing: Facing;
  scale: number;
  /** The whole fit as one matrix: turn, scale, then stand on the ground at the target's footprint. */
  matrix: THREE.Matrix4;
  /** The file's own size, metres as written (x, y, z). */
  before: [number, number, number];
  /** After the fit: length (z), height (y), width (x). */
  after: { length: number; height: number; width: number };
}

/** A lean under this share is not trusted. */
export const UNSURE_LEAN = 0.06;

/** Triangle corners, three numbers a corner: every triangle of the model, in its own frame. */
export type Corners = Float32Array | number[];

function bounds(corners: Corners): THREE.Box3 {
  const box = new THREE.Box3();
  const point = new THREE.Vector3();
  for (let at = 0; at < corners.length; at += 3) box.expandByPoint(point.set(corners[at], corners[at + 1], corners[at + 2]));
  return box;
}

/**
 * The facing from the shape: the long level axis, and the end the high part leans to. Each triangle counts by its
 * area, so a finely cut part (a face, a hoof) weighs no more than a plain one of the same size.
 */
export function measureFacing(corners: Corners): Facing {
  const box = bounds(corners);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const long: 'x' | 'z' = size.x > size.z ? 'x' : 'z';
  const axis = long === 'x' ? 0 : 2;
  const half = Math.max((long === 'x' ? size.x : size.z) / 2, 1e-9);
  const high = box.min.y + size.y * 0.7;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  let weight = 0;
  let sum = 0;
  for (let at = 0; at + 8 < corners.length; at += 9) {
    a.set(corners[at], corners[at + 1], corners[at + 2]);
    b.set(corners[at + 3], corners[at + 4], corners[at + 5]);
    c.set(corners[at + 6], corners[at + 7], corners[at + 8]);
    const y = (a.y + b.y + c.y) / 3;
    if (y < high) continue;
    const area = b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
    const along = (a.getComponent(axis) + b.getComponent(axis) + c.getComponent(axis)) / 3 - centre.getComponent(axis);
    weight += area;
    sum += area * along;
  }
  const lean = weight > 0 ? sum / weight / half : 0;
  return { long, front: lean >= 0 ? 1 : -1, lean: Math.abs(lean), unsure: Math.abs(lean) < UNSURE_LEAN };
}

/** The turn about y that brings a front at (long, front) to -z. Three's turn about y takes +x to -z at +90 degrees. */
export function yawFor(facing: Pick<Facing, 'long' | 'front'>): number {
  if (facing.long === 'z') return facing.front === 1 ? Math.PI : 0;
  return facing.front === 1 ? Math.PI / 2 : -Math.PI / 2;
}

/**
 * The fit: turn (measured, or `yawDegrees` given by hand), scale to the target's length and height together (the
 * middle of the two ratios, so a tall rack of antlers or a long tail does not throw the size alone), then stand it on
 * the ground at the target's footprint.
 */
export function fitModel(corners: Corners, target: Target, yawDegrees: number | null = null): Fit {
  const before = bounds(corners).getSize(new THREE.Vector3());
  const facing = measureFacing(corners);
  const yaw = yawDegrees === null ? yawFor(facing) : THREE.MathUtils.degToRad(yawDegrees);
  const turn = new THREE.Matrix4().makeRotationY(yaw);
  const turned = new THREE.Box3();
  const point = new THREE.Vector3();
  for (let at = 0; at < corners.length; at += 3) turned.expandByPoint(point.set(corners[at], corners[at + 1], corners[at + 2]).applyMatrix4(turn));
  const turnedSize = turned.getSize(new THREE.Vector3());
  const scale = Math.sqrt((target.length / Math.max(turnedSize.z, 1e-9)) * (target.height / Math.max(turnedSize.y, 1e-9)));
  const centre = turned.getCenter(new THREE.Vector3());
  const matrix = new THREE.Matrix4()
    .makeTranslation(target.centreX, 0, target.centreZ)
    .multiply(new THREE.Matrix4().makeScale(scale, scale, scale))
    .multiply(new THREE.Matrix4().makeTranslation(-centre.x, -turned.min.y, -centre.z))
    .multiply(turn);
  return {
    yaw,
    yawFrom: yawDegrees === null ? 'measured' : 'given',
    facing,
    scale,
    matrix,
    before: [before.x, before.y, before.z],
    after: { length: turnedSize.z * scale, height: turnedSize.y * scale, width: turnedSize.x * scale },
  };
}

/** The target from a built shape's box (the coded moose's, standing). */
export function targetOf(box: THREE.Box3): Target {
  return { length: box.max.z - box.min.z, height: box.max.y - box.min.y, centreX: (box.min.x + box.max.x) / 2, centreZ: (box.min.z + box.max.z) / 2 };
}
