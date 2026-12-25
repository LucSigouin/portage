/**
 * An animal as the look draws it: jointed parts, each drawn with `Builder` in the animal's own frame (metres,
 * facing -z, the ground or the waterline at y = 0), each turning about its own pivot under a parent. The parts of
 * every animal on screen share one mesh and one draw call a pass: each vertex names its part's row in a texture of
 * matrices (`material.ts`), and the frame writes one matrix a part.
 *
 * Nothing here reads the state: a model is built once, a pose is numbers.
 */
import * as THREE from 'three';
import type { Lope } from './otter-run.ts';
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
  /** Optional triples of first joint, second joint, weight of the second joint. */
  skin?: Float32Array;
  vertices: number;
  triangles: number;
  /** Metres from the origin to the farthest vertex in the bind pose: what culling and the frustum test go by. */
  radius: number;
}

type Weights = (x: number, y: number, z: number) => readonly [first: string, second: string, share: number];
interface SkinSpan { first: number; end: number; weights: Weights }
const skinSpans = new WeakMap<Builder, SkinSpan[]>();

/**
 * Blend the vertices produced by draw between two named joints. The
 * callback receives bind-pose metres in the rig frame, after builder.root.
 * Vary the pair along a long surface, e.g. body to neck, neck to cheek.
 */
export function bindSkin<T>(builder: Builder, weights: Weights, draw: () => T): T {
  const first = builder.p.length / 3;
  const result = draw();
  const spans = skinSpans.get(builder) ?? [];
  spans.push({ first, end: builder.p.length / 3, weights });
  skinSpans.set(builder, spans);
  return result;
}

/** Build a model from its parts. A parent must come before its children. */
export function buildModel(name: string, seed: number, specs: readonly PartSpec[], Tool: typeof Builder = Builder): Model {
  const chunks: { geometry: THREE.BufferGeometry; part: number; spans?: SkinSpan[] }[] = [];
  specs.forEach((spec, index) => {
    if (spec.parent >= index) throw new Error(`${name}: part ${spec.name} hangs from a part after it`);
    const builder = new Tool(seed * 31 + index * 7 + 1);
    spec.draw(builder);
    chunks.push({ geometry: builder.geometry(), part: index, spans: skinSpans.get(builder) });
  });
  const vertices = chunks.reduce((sum, chunk) => sum + chunk.geometry.getAttribute('position').count, 0);
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const color = new Float32Array(vertices * 3);
  const info = new Float32Array(vertices * 4);
  const tex = new Float32Array(vertices * 4);
  const part = new Uint8Array(vertices);
  const skin = chunks.some(chunk => chunk.spans) ? new Float32Array(vertices * 3) : undefined;
  const joints = new Map(specs.map((spec, i) => [spec.name, i]));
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
    if (skin) {
      for (let i = at; i < at + count; i++) skin[3 * i] = chunk.part;
      for (const { first, end, weights } of chunk.spans ?? []) {
        for (let i = at + first; i < at + end; i++) {
          const k = 3 * i;
          const [a, b, t] = weights(position[k], position[k + 1], position[k + 2]);
          const from = joints.get(a), to = joints.get(b);
          if (from === undefined || to === undefined || !Number.isFinite(t)) throw new Error(name + ': invalid skin ' + a + '/' + b + ' at ' + i);
          skin[k] = t >= 1 ? to : from;
          if (t > 0 && t < 1) {
            skin[k + 1] = to;
            skin[k + 2] = t;
          }
        }
      }
    }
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
    position, normal, color, info, tex, part, skin,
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
  /** Head turned, radians, to its left when more than 0. */
  look: number;
  /** The kind's own: the beaver's branch, its tail slap, the raven's croak, the moose's drips. */
  extra: number;
  /** Metres a forager covers in the bound it is in, for hind feet that push off from where they landed. */
  stride?: number;
  /** A leg a wader has drawn up under it: 1 the right one, -1 the left. */
  leg?: number;
  /** Which foot a wader stands on in front: 0 the left one, 1 the right. In between it sets one before the other and then the other back. */
  stance?: number;
  /** How far a wader's legs trail behind it: 0 under it or on the bottom, 1 straight out. As far as it flies if not given. */
  trail?: number;
  /** Beats of a heron's wings since they came up open: 0 raised, a half at the bottom of the stroke. By the clock if not given. */
  stroke?: number;
  /** Radians a bird is banked, right side up more than 0, for the wing that comes up to work the harder. */
  lean?: number;
  /** How far a heron's neck is folded down between its shoulders. As far as it flies if not given. */
  tuck?: number;
  /** An otter up on its feet ashore. */
  lope?: Lope;
  /** A walk (metres) or a turn on the spot (radians, to its right when more than 0) under way, for hooves that stay put. */
  walk?: Stroll;
  turn?: Stroll;
  /** Metres behind its middle that a moose turns about: over its haunches it swings its forehand round. */
  pivot?: number;
  /** Hooves that find their own places, for one that picks its way as it goes. */
  stepping?: Stepping;
  /** Metres the ground is over the plane a moose stands on, under each hoof (rear left, fore left, rear right, fore right). */
  footing?: readonly number[];
  /** Radians a moose is tipped by the bank it stands on, nose up more than 0, that its neck makes up for. */
  bank?: number;
  /** Metres farther back than on the level that its hind hooves stand, up the bank behind it. */
  astern?: number;
  /** How far a moose has set one foot before the other to stand firm in deep water, 0 to 1: seen from the shore, each leg then goes into the lake by itself. */
  apart?: number;
  /** How far a startled moose holds its left forehoof up, in the middle of a step it has not made up its mind to take: 0 down, 1 as high as it goes. */
  raised?: number;
  /** How hard a moose works its way up a bank or out of the water: 0 on the level, 1 heaving itself up. */
  climb?: number;
}

/** One hoof in the animal's own frame: metres to the right of its middle and behind it, and its turn from the way the body points (radians). */
export interface Hoof {
  x: number;
  z: number;
  swivel: number;
  /** 0 on the ground, and in the air up to 1 as it lands. */
  swing: number;
  /** On the ground: 0 as it lands, 1 as it leaves. */
  spent: number;
  /** Metres this step carries it. */
  length: number;
}

/** A gait made up as it goes: where it is in the stride, 0 for a walk to 1 for a trot, how far it leans into a turn (radians, right side up more than 0). */
export interface Stepping {
  at: number;
  trot: number;
  lean: number;
  /** Rear left, fore left, rear right, fore right. */
  hooves: readonly Hoof[];
}

/**
 * A move: how far, how long, and the seconds it takes to get going and to stop. With no `start` it was already under
 * way, and with no `stop` it goes on.
 */
export interface Stroll {
  amount: number;
  total: number;
  start: number;
  stop: number;
  /** Seconds from one hoof's step to its next. */
  beat: number;
  /** Seconds since it set off. */
  seconds: number;
}

/** How far a stroll has come after some seconds, and its pace then: 1 at full stride. */
export function strolled({ amount, total, start, stop, seconds: now }: Stroll, seconds = now): { far: number; pace: number } {
  const cruise = amount / (total - (start + stop) / 2);
  const left = total - seconds;
  if (seconds <= 0) return start ? { far: 0, pace: 0 } : { far: cruise * seconds, pace: 1 };
  if (left <= 0) return stop ? { far: amount, pace: 0 } : { far: amount - cruise * left, pace: 1 };
  if (seconds < start) return { far: (cruise * seconds * seconds) / (2 * start), pace: seconds / start };
  if (left < stop) return { far: amount - (cruise * left * left) / (2 * stop), pace: left / stop };
  return { far: cruise * (seconds - start / 2), pace: 1 };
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
  /** Parts that shut like a fan, and so are not rigid for a while: where a metre along each of a part's own axes goes, in its parent's frame. */
  readonly fans = new Map<number, THREE.Matrix4>();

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
    this.fans.clear();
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

  /** Give a part's own vertices this frame about its pivot in place of its turn and size. What hangs from it keeps to those. */
  fan(name: string, frame: THREE.Matrix4): this {
    this.fans.set(this.index(name), frame);
    return this;
  }

  /** Turn a part further, nose up, and lift it higher, from where it is. */
  bend(name: string, x: number, up = 0): this {
    const index = this.index(name);
    this.turn[index * 3] += x;
    this.shift[index * 3 + 1] += up;
    return this;
  }

  /** Lay another pose over this one, by a share of it: 0 leaves this one, 1 leaves only the other. */
  over(share: number, draw: () => void): this {
    if (share <= 0) return this;
    const numbers = [this.turn, this.shift, this.size], under = numbers.map((list) => list.slice());
    this.reset();
    draw();
    if (share < 1) numbers.forEach((list, k) => list.forEach((value, i) => { list[i] = under[k][i] + (value - under[k][i]) * share; }));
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
    const fan = pose.fans.get(index);
    const elements = (fan ? fanned(pose, index, fan, parent < 0 ? root : scratch[parent]) : world).elements;
    const offset = (firstRow + index) * 16;
    for (let element = 0; element < 16; element += 1) data[offset + element] = elements[element];
  }
  for (const index of pose.fans.keys()) scratch[index].fromArray(data, (firstRow + index) * 16);
}

/** T(pivot + shift) * frame * T(-pivot), under its parent. */
function fanned(pose: Pose, index: number, frame: THREE.Matrix4, under: THREE.Matrix4): THREE.Matrix4 {
  const { pivots } = pose.model, k = index * 3;
  positionVector.set(-pivots[k], -pivots[k + 1], -pivots[k + 2]).applyMatrix4(frame);
  step.copy(frame).setPosition(
    positionVector.x + pivots[k] + pose.shift[k],
    positionVector.y + pivots[k + 1] + pose.shift[k + 1],
    positionVector.z + pivots[k + 2] + pose.shift[k + 2],
  );
  return local.multiplyMatrices(under, step);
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
