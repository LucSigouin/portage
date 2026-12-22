/**
 * An animal as the look draws it: a few rigid parts, each drawn with `Builder` in the animal's own frame (metres,
 * facing -z, the ground or the waterline at y = 0), each turning about its own pivot under a parent. The parts of
 * every animal on screen share one mesh and one draw call a pass: each vertex names its part's row in a texture of
 * matrices (`material.ts`), and the frame writes one matrix a part.
 *
 * Nothing here reads the state: a model is built once, a pose is numbers.
 */
import * as THREE from 'three';
import { Builder } from '../b2/geo.js';

export type Triple = [number, number, number];

/** One rigid part: where it turns, what it hangs from (-1: the animal itself), and how it is drawn. */
export interface PartSpec {
  /** A name, for the tests and the viewer: `body`, `head`, `wingL`... */
  name: string;
  parent: number;
  pivot: Triple;
  draw(builder: Builder): void;
}

/** A model, built: its parts and its triangles, ready to be copied into the shared mesh. */
export interface Model {
  name: string;
  partNames: string[];
  parents: Int16Array;
  /** Each part's pivot, in the animal's frame. */
  pivots: Float32Array;
  position: Float32Array;
  normal: Float32Array;
  color: Float32Array;
  info: Float32Array;
  tex: Float32Array;
  /** Per vertex: its part. */
  part: Uint8Array;
  vertices: number;
  triangles: number;
  /** Metres from the origin to the farthest vertex in the bind pose: what culling and the frustum test go by. */
  radius: number;
}

/** Build a model from its parts. A parent must come before its children. */
export function buildModel(name: string, seed: number, specs: readonly PartSpec[], Tool: typeof Builder = Builder): Model {
  const chunks: { geometry: THREE.BufferGeometry; part: number }[] = [];
  specs.forEach((spec, index) => {
    if (spec.parent >= index) throw new Error(`${name}: part ${spec.name} hangs from a part after it`);
    const builder = new Tool(seed * 31 + index * 7 + 1);
    spec.draw(builder);
    chunks.push({ geometry: builder.geometry(), part: index });
  });
  const vertices = chunks.reduce((sum, chunk) => sum + chunk.geometry.getAttribute('position').count, 0);
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const color = new Float32Array(vertices * 3);
  const info = new Float32Array(vertices * 4);
  const tex = new Float32Array(vertices * 4);
  const part = new Uint8Array(vertices);
  let at = 0;
  let radius = 0;
  for (const chunk of chunks) {
    const attribute = (key: string): Float32Array => chunk.geometry.getAttribute(key).array as Float32Array;
    const count = chunk.geometry.getAttribute('position').count;
    position.set(attribute('position'), at * 3);
    normal.set(attribute('normal'), at * 3);
    color.set(attribute('aColor'), at * 3);
    info.set(attribute('aInfo'), at * 4);
    tex.set(attribute('aTex'), at * 4);
    part.fill(chunk.part, at, at + count);
    at += count;
    chunk.geometry.dispose();
  }
  for (let vertex = 0; vertex < vertices; vertex += 1) {
    radius = Math.max(radius, Math.hypot(position[vertex * 3], position[vertex * 3 + 1], position[vertex * 3 + 2]));
  }
  return {
    name,
    partNames: specs.map((spec) => spec.name),
    parents: Int16Array.from(specs.map((spec) => spec.parent)),
    pivots: Float32Array.from(specs.flatMap((spec) => spec.pivot)),
    position, normal, color, info, tex, part,
    vertices,
    triangles: vertices / 3,
    radius,
  };
}

/** Parts by name, in order: `add('head', 'neck', pivot, draw)` hangs the head from the neck. */
export class Parts {
  readonly specs: PartSpec[] = [];

  add(name: string, parent: string | null, pivot: Triple, draw: (builder: Builder) => void): this {
    const parentIndex = parent === null ? -1 : this.specs.findIndex((spec) => spec.name === parent);
    if (parent !== null && parentIndex < 0) throw new Error(`no part ${parent} before ${name}`);
    this.specs.push({ name, parent: parentIndex, pivot, draw });
    return this;
  }
}

/** An oval: a sphere stretched to three radii, at a point, turned. */
export function oval(builder: Builder, centre: Triple, radii: Triple, colour: string, options: Parameters<Builder['sphere']>[2] = {}, segments = 8): number {
  return builder.sphere(1, colour, { ...options, pos: centre, scale: radii }, segments);
}

/**
 * What an animal is doing, as a handful of numbers its kind turns into a pose (`kinds.ts`). Each habit fills them
 * from the clock, the place and its seed (`habits.ts`).
 */
export interface Act {
  /** The animal's own seconds: the world clock plus its seed's offset. */
  t: number;
  /** 0 still, 1 walking or swimming at its pace. */
  gait: number;
  /** 0 at rest with its wings folded, 1 in the air with them out. */
  fly: number;
  /** 0 gliding, 1 beating its wings. */
  flap: number;
  /** Head down: to the water, the ground, a heron's strike, a moose's feed. */
  feed: number;
  /** Head and neck up: alert, a stare, a loon rearing to stretch. */
  lift: number;
  /** Head turned, radians, to its right when more than 0. */
  look: number;
  /** The kind's own: the beaver's branch, its tail slap, the raven's croak, the moose's drips. */
  extra: number;
}

export const act = (): Act => ({ t: 0, gait: 0, fly: 0, flap: 0, feed: 0, lift: 0, look: 0, extra: 0 });

/** Where an animal is: a point, its heading (radians, 0 faces north, -z, turning to the east as it grows), a tilt, its size. */
export interface Placement {
  x: number;
  y: number;
  z: number;
  /** The game's bearing: 0 north, PI/2 east. */
  heading: number;
  /** Nose down, radians. */
  pitch: number;
  /** Right side down, radians. */
  roll: number;
  scale: number;
}

export const placement = (): Placement => ({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, scale: 1 });

/**
 * A pose: per part a turn about its pivot (x, y, z in that order, radians), a shift after it (metres, in the
 * parent's frame) and a size (0 folds a part away: a branch let go, a drip not falling).
 */
export class Pose {
  readonly turn: Float32Array;
  readonly shift: Float32Array;
  readonly size: Float32Array;

  readonly model: Model;
  constructor(model: Model) {
    this.model = model;
    const parts = model.parents.length;
    this.turn = new Float32Array(parts * 3);
    this.shift = new Float32Array(parts * 3);
    this.size = new Float32Array(parts).fill(1);
  }

  /** Back to the bind pose. */
  reset(): this {
    this.turn.fill(0);
    this.shift.fill(0);
    this.size.fill(1);
    return this;
  }

  /** Turn a part by name. Unknown names throw: a typo would leave a limb still for ever. */
  set(name: string, x: number, y = 0, z = 0): this {
    const index = this.index(name);
    this.turn[index * 3] = x;
    this.turn[index * 3 + 1] = y;
    this.turn[index * 3 + 2] = z;
    return this;
  }

  move(name: string, x: number, y: number, z: number): this {
    const index = this.index(name);
    this.shift[index * 3] = x;
    this.shift[index * 3 + 1] = y;
    this.shift[index * 3 + 2] = z;
    return this;
  }

  scale(name: string, size: number): this {
    this.size[this.index(name)] = size;
    return this;
  }

  index(name: string): number {
    const index = this.model.partNames.indexOf(name);
    if (index < 0) throw new Error(`${this.model.name} has no part ${name}`);
    return index;
  }
}

const euler = new THREE.Euler();
const turnMatrix = new THREE.Matrix4();
const local = new THREE.Matrix4();
const step = new THREE.Matrix4();
const rootMatrix = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
const scaleVector = new THREE.Vector3();
const positionVector = new THREE.Vector3();

/** The animal's own matrix: from its frame (faces -z) to the world. */
export function placementMatrix(at: Placement, into: THREE.Matrix4 = rootMatrix): THREE.Matrix4 {
  // The game's heading turns from north (-z) toward east (+x): a turn of -heading about y.
  euler.set(at.pitch, -at.heading, at.roll, 'YXZ');
  quaternion.setFromEuler(euler);
  positionVector.set(at.x, at.y, at.z);
  scaleVector.setScalar(at.scale);
  return into.compose(positionVector, quaternion, scaleVector);
}

/**
 * Every part's world matrix, written as four RGBA texels a row (column-major, as GLSL's `mat4` reads them), from
 * row `firstRow` of `data`. `scratch` holds one matrix a part.
 */
export function writePose(pose: Pose, at: Placement, data: Float32Array, firstRow: number, scratch: THREE.Matrix4[]): void {
  const model = pose.model;
  const root = placementMatrix(at);
  const parts = model.parents.length;
  for (let index = 0; index < parts; index += 1) {
    const px = model.pivots[index * 3];
    const py = model.pivots[index * 3 + 1];
    const pz = model.pivots[index * 3 + 2];
    euler.set(pose.turn[index * 3], pose.turn[index * 3 + 1], pose.turn[index * 3 + 2], 'XYZ');
    turnMatrix.makeRotationFromEuler(euler);
    const size = pose.size[index];
    if (size !== 1) turnMatrix.multiply(step.makeScale(size, size, size));
    // T(pivot + shift) * R * S * T(-pivot)
    local.makeTranslation(px + pose.shift[index * 3], py + pose.shift[index * 3 + 1], pz + pose.shift[index * 3 + 2]);
    local.multiply(turnMatrix).multiply(step.makeTranslation(-px, -py, -pz));
    const parent = model.parents[index];
    const world = scratch[index];
    world.multiplyMatrices(parent < 0 ? root : scratch[parent], local);
    const elements = world.elements;
    const offset = (firstRow + index) * 16;
    for (let element = 0; element < 16; element += 1) data[offset + element] = elements[element];
  }
}

/** A number that only grows as `time` does, smooth, for a part that sways: 0 to 1 and back over `period` seconds. */
export const wave = (time: number, period: number, phase = 0): number => Math.sin(((time / period) + phase) * Math.PI * 2);

/** 0 below `from`, 1 above `to`, smooth between. */
export function smooth(from: number, to: number, value: number): number {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
}

/** A seeded hash of an integer and a seed, 0 to 1: the same on every machine. */
export function hash01(value: number, seed: number): number {
  let state = (Math.imul(value | 0, 0x9e3779b1) ^ Math.imul(seed | 0, 0x85ebca6b)) >>> 0;
  state = Math.imul(state ^ (state >>> 16), 0x7feb352d) >>> 0;
  state = Math.imul(state ^ (state >>> 15), 0x846ca68b) >>> 0;
  return ((state ^ (state >>> 16)) >>> 0) / 4294967296;
}

/** A seed from a name. */
export function seedOf(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619) >>> 0;
  return hash;
}
