/**
 * The bull moose, painted: sculpted in code (`sculpt.ts`) instead of piled from boxes, its colour changing over the
 * body and a fur stroke drawn in its surface by the animals' shader (`material.ts`, kind `FUR`). True size, in the
 * moose's frame (metres, facing -z, the ground under its feet at y = 0): 1.95 m at the hump, 3 m nose to tail.
 *
 * What makes it a moose, from any side and far off: the high hump over the shoulders and the back falling to a
 * smaller rump; the long head hung low, with the big overhanging muzzle; the bell under the throat; the broad palmed
 * antlers, tines along their far edge; the deep chest and short body on long legs, dark above and pale below the
 * knee and the hock.
 *
 * The parts and their pivots are the old moose's, so its habits and poses (`poseMoose`) move it as before: the neck
 * goes down to feed, the head with it, the legs walk in diagonal pairs, drips run off the muzzle when it lifts.
 */
import * as THREE from 'three';
import { nextId, THIN } from '../b2/geo.js';
import type { Builder } from '../b2/geo.js';
import { KIND } from '../b2/detail.js';
import { Parts, buildModel, oval } from './rig.ts';
import type { Act, Model, Pose, Triple } from './rig.ts';
import { FUR } from './tones.ts';
import { PAINTED, ease, emitGrid, gridNormals, loft, mixRgb, noise3, rgb, scaleRgb } from './sculpt.ts';
import type { Rgb, Ring, Spot } from './sculpt.ts';

/** The moose's washes: a warm brown body darkening into the hump, the mane and the belly; pale legs; tan antlers. */
const COAT = {
  hump: rgb('#33251b'),
  back: rgb('#4a3424'),
  body: rgb('#6b4a31'),
  warm: rgb('#86603d'),
  belly: rgb('#3d2b1f'),
  neck: rgb('#3f2d21'),
  face: rgb('#6a4a33'),
  brow: rgb('#4f3828'),
  muzzle: rgb('#453225'),
  lip: rgb('#6e5746'),
  bell: rgb('#2c2018'),
  legDark: rgb('#3b2a1e'),
  legPale: rgb('#bba17c'),
  legPaleCool: rgb('#a08a6c'),
  hoof: rgb('#2a2522'),
  antlerRoot: rgb('#6c5035'),
  antler: rgb('#a88659'),
  antlerTip: rgb('#d9c49d'),
};

/** A little wandering of the wash, so no two hand-widths of the coat are quite one colour. */
function wander(colour: Rgb, point: Triple, scale: number, amount: number, seed: number): Rgb {
  const n = noise3(point[0] * scale, point[1] * scale, point[2] * scale, seed) - 0.5;
  const m = noise3(point[0] * scale * 3.1, point[1] * scale * 3.1, point[2] * scale * 3.1, seed + 7) - 0.5;
  return scaleRgb(colour, 1 + n * amount + m * amount * 0.5);
}

// --- The body --------------------------------------------------------------------------------------------------------

/** The torso, chest to rump: the withers high over the shoulders, the back falling to the croup. */
const TORSO: Ring[] = [
  { at: [0, 1.38, -1.06], rx: 0, ry: 0 },
  { at: [0, 1.38, -1.0], rx: 0.14, ry: 0.18, keel: 0.4 },
  { at: [0, 1.39, -0.9], rx: 0.25, ry: 0.31, keel: 0.4, ridge: 0.2 },
  { at: [0, 1.45, -0.72], rx: 0.32, ry: 0.46, keel: 0.2, ridge: 0.5, power: 2.2 },
  { at: [0, 1.49, -0.48], rx: 0.36, ry: 0.52, keel: 0.12, ridge: 0.6, power: 2.2 },
  { at: [0, 1.46, -0.18], rx: 0.4, ry: 0.46, keel: 0.1, ridge: 0.4, power: 2.3 },
  { at: [0, 1.42, 0.15], rx: 0.42, ry: 0.39, ridge: 0.2, power: 2.3 },
  { at: [0, 1.43, 0.45], rx: 0.39, ry: 0.33, ridge: 0.15, power: 2.3 },
  { at: [0, 1.41, 0.7], rx: 0.36, ry: 0.33, ridge: 0.2, keel: 0.1, power: 2.2 },
  { at: [0, 1.37, 0.89], rx: 0.3, ry: 0.34, ridge: 0.25, keel: 0.3 },
  { at: [0, 1.38, 1.0], rx: 0.2, ry: 0.27, ridge: 0.2, keel: 0.3 },
  { at: [0, 1.42, 1.065], rx: 0.1, ry: 0.14 },
  { at: [0, 1.46, 1.09], rx: 0, ry: 0 },
];

function paintBody(spot: Spot): Rgb {
  const [x, y, z] = spot.point;
  const sideways = Math.abs(spot.normal[0]);
  // dark belly, warm flank, darkening up into the back; the hump and the front of the shoulder darkest
  let colour = mixRgb(COAT.belly, COAT.body, ease(1.02, 1.32, y));
  colour = mixRgb(colour, COAT.warm, ease(1.25, 1.55, y) * (1 - ease(1.6, 1.8, y)) * sideways * 0.7 * ease(-0.6, 0.0, z));
  colour = mixRgb(colour, COAT.back, ease(1.62, 1.78, y));
  const hump = ease(-0.05, -0.45, z) * ease(1.62, 1.92, y);
  colour = mixRgb(colour, COAT.hump, hump);
  // the chest and the front of the shoulder go dark like the neck
  colour = mixRgb(colour, COAT.neck, ease(-0.6, -0.95, z) * 0.75);
  // the rump a little warmer, as in the light
  colour = mixRgb(colour, COAT.warm, ease(0.5, 0.9, z) * ease(1.3, 1.6, y) * 0.35 * sideways);
  return wander(colour, [x, y, z], 2.4, 0.22, 11);
}

/** The body's own outward normal near a point, roughly (its barrel as an ellipse): what a join is shaded as. */
function bodyNormal(point: Triple): THREE.Vector3 {
  const [x, y, z] = point;
  return new THREE.Vector3(x / 0.16, (y - 1.45) / 0.2, z < -0.5 ? (z + 0.5) / 0.3 : z > 0.7 ? (z - 0.7) / 0.25 : 0).normalize();
}

/** Ease a normal toward the body's by `share`. */
function toward(normal: THREE.Vector3, point: Triple, share: number): void {
  if (share <= 0) return;
  normal.lerp(bodyNormal(point), share).normalize();
}

// --- The legs --------------------------------------------------------------------------------------------------------

/** Pale below the knee or the hock, darker up into the body; the fetlock a touch darker again, the hoof dark. */
function paintLeg(pale: number, front: boolean) {
  return (spot: Spot): Rgb => {
    const [x, y, z] = spot.point;
    let colour = mixRgb(COAT.legDark, COAT.legPale, ease(pale + 0.12, pale - 0.1, y));
    // the inside of the leg and the back of it pale higher up
    const inner = Math.max(0, -Math.sign(x) * spot.normal[0]);
    colour = mixRgb(colour, COAT.legPale, inner * ease(pale + 0.35, pale, y) * 0.5);
    colour = mixRgb(colour, COAT.legPaleCool, ease(0.24, 0.14, y) * 0.6);
    if (!front) colour = mixRgb(colour, COAT.body, ease(1.0, 1.3, y) * 0.5);
    return wander(colour, [x, y, z], 3.2, 0.16, front ? 21 : 23);
  };
}

/** A leg's two parts: from inside the body to the knee or the hock, and from there to the hoof. */
function legRings(side: number, front: boolean): { upper: Ring[]; lower: Ring[]; hoof: Triple } {
  const x = side * (front ? 0.215 : 0.235);
  if (front) {
    return {
      upper: [
        { at: [x * 0.9, 1.36, -0.58], rx: 0.06, ry: 0.08 },
        { at: [x, 1.16, -0.6], rx: 0.1, ry: 0.15 },
        { at: [x, 1.02, -0.61], rx: 0.1, ry: 0.135 },
        { at: [x, 0.86, -0.625], rx: 0.078, ry: 0.098 },
        { at: [x, 0.67, -0.64], rx: 0.058, ry: 0.072 },
        { at: [x, 0.57, -0.64], rx: 0.052, ry: 0.064 },
      ],
      lower: [
        { at: [x, 0.71, -0.64], rx: 0, ry: 0 },
        { at: [x, 0.66, -0.64], rx: 0.054, ry: 0.07 },
        { at: [x, 0.56, -0.636], rx: 0.044, ry: 0.055 },
        { at: [x, 0.33, -0.628], rx: 0.035, ry: 0.044 },
        { at: [x, 0.18, -0.622], rx: 0.042, ry: 0.054 },
        { at: [x, 0.11, -0.636], rx: 0.035, ry: 0.044 },
        { at: [x, 0.07, -0.65], rx: 0.038, ry: 0.048 },
      ],
      hoof: [x, 0, -0.66],
    };
  }
  return {
    upper: [
      { at: [x * 0.86, 1.44, 0.62], rx: 0.08, ry: 0.14 },
      { at: [x * 0.92, 1.2, 0.69], rx: 0.125, ry: 0.22 },
      { at: [x * 0.97, 0.92, 0.82], rx: 0.09, ry: 0.13 },
      { at: [x, 0.72, 0.9], rx: 0.062, ry: 0.085 },
      { at: [x, 0.62, 0.915], rx: 0.052, ry: 0.068 },
    ],
    lower: [
      { at: [x, 0.74, 0.925], rx: 0, ry: 0 },
      { at: [x, 0.68, 0.92], rx: 0.052, ry: 0.074 },
      { at: [x, 0.54, 0.9], rx: 0.043, ry: 0.055 },
      { at: [x, 0.3, 0.875], rx: 0.035, ry: 0.045 },
      { at: [x, 0.17, 0.865], rx: 0.042, ry: 0.054 },
      { at: [x, 0.105, 0.85], rx: 0.035, ry: 0.045 },
      { at: [x, 0.07, 0.84], rx: 0.038, ry: 0.048 },
    ],
    hoof: [x, 0, 0.83],
  };
}

/** A cloven hoof: a short dark wedge, wider at the ground, the toe forward. */
function hoof(builder: Builder, at: Triple, id: number): void {
  const [x, , z] = at;
  loft(builder, [
    { at: [x, 0.09, z + 0.012], rx: 0.037, ry: 0.045 },
    { at: [x, 0.045, z - 0.004], rx: 0.048, ry: 0.06, power: 2.4 },
    { at: [x, 0.006, z - 0.01], rx: 0.053, ry: 0.068, power: 2.6 },
    { at: [x, 0.0, z - 0.01], rx: 0, ry: 0 },
  ], (spot) => wander(COAT.hoof, spot.point, 9, 0.2, 31), { id, kind: KIND.PLAIN, seed: 0.31, steps: 1, around: 8, side: [1, 0, 0] });
}

// --- The head --------------------------------------------------------------------------------------------------------

/** The long head: the crown, a straight face, then the great nose swelling over the lip. */
const HEAD: Ring[] = [
  { at: [0, 1.87, -1.06], rx: 0, ry: 0 },
  { at: [0, 1.87, -1.11], rx: 0.115, ry: 0.125 },
  { at: [0, 1.83, -1.23], rx: 0.15, ry: 0.16, keel: 0.35 },
  { at: [0, 1.755, -1.35], rx: 0.118, ry: 0.15, keel: 0.25 },
  { at: [0, 1.67, -1.46], rx: 0.104, ry: 0.16 },
  { at: [0, 1.585, -1.56], rx: 0.122, ry: 0.185, power: 2.2 },
  { at: [0, 1.505, -1.645], rx: 0.13, ry: 0.17, power: 2.4 },
  { at: [0, 1.45, -1.705], rx: 0.1, ry: 0.11, power: 2.2 },
  { at: [0, 1.43, -1.73], rx: 0, ry: 0 },
];

/** The lower jaw, set back under the overhanging lip. */
const JAW: Ring[] = [
  { at: [0, 1.67, -1.15], rx: 0, ry: 0 },
  { at: [0, 1.67, -1.2], rx: 0.12, ry: 0.08 },
  { at: [0, 1.56, -1.37], rx: 0.085, ry: 0.065 },
  { at: [0, 1.45, -1.52], rx: 0.064, ry: 0.05 },
  { at: [0, 1.385, -1.605], rx: 0.048, ry: 0.038 },
  { at: [0, 1.37, -1.63], rx: 0, ry: 0 },
];

function paintHead(spot: Spot): Rgb {
  const [x, y, z] = spot.point;
  const up = spot.normal[1];
  // warm face round the eye, the bridge of the nose darker, the muzzle near black, the lip edge paler
  let colour = mixRgb(COAT.brow, COAT.face, ease(-1.1, -1.3, z) * Math.abs(spot.normal[0]));
  colour = mixRgb(colour, COAT.brow, ease(0.3, 0.8, up) * ease(-1.35, -1.5, z) * 0.7);
  colour = mixRgb(colour, COAT.muzzle, ease(-1.42, -1.6, z) * 0.8);
  colour = mixRgb(colour, COAT.lip, ease(-1.56, -1.68, z) * ease(1.5, 1.38, y) * 0.8);
  colour = mixRgb(colour, COAT.neck, ease(-1.2, -1.05, z) * 0.6);
  return wander(colour, [x, y, z], 4.2, 0.18, 41);
}

/** A palmed antler on one side, `side` +1 the moose's right: a short beam out from the burr, then the palm. */
function antler(builder: Builder, side: number, id: number): number {
  const s = side;
  let triangles = loft(builder, [
    { at: [s * 0.1, 1.915, -1.175], rx: 0.03, ry: 0.034 },
    { at: [s * 0.135, 1.93, -1.17], rx: 0.058, ry: 0.06 },
    { at: [s * 0.16, 1.94, -1.165], rx: 0.048, ry: 0.05 },
    { at: [s * 0.3, 1.985, -1.145], rx: 0.042, ry: 0.044 },
    { at: [s * 0.42, 2.03, -1.12], rx: 0.04, ry: 0.034 },
  ], (spot) => wander(mixRgb(COAT.antlerRoot, COAT.antler, ease(0.1, 0.4, Math.abs(spot.point[0]))), spot.point, 6, 0.18, 51), {
    id, kind: PAINTED.ANTLER, seed: 0.51, steps: 2, around: 9, side: [0, 1, 0],
  });

  // The palm: a dished fan round a point at the beam's end, forward (the brow palm) through out to back (the main
  // palm), its edge drawn out into tines that turn up at their tips.
  const origin = new THREE.Vector3(s * 0.38, 2.02, -1.125);
  const outward = new THREE.Vector3(s, 0.34, 0.1).normalize();
  const forward = new THREE.Vector3(0, 0.08, -1).normalize();
  const from = -0.22;
  const to = 2.86;
  const bump = (value: number): number => (Math.abs(value) >= 1 ? 0 : Math.pow(1 - value * value, 0.6));
  const palm = (theta: number): number => Math.max(0.085, 0.25 * bump((theta - 0.3) / 0.62), 0.53 * bump((theta - 1.98) / 1.02));
  const tines: [number, number][] = [[-0.06, 0.1], [0.3, 0.12], [0.64, 0.085], [1.3, 0.11], [1.64, 0.14], [1.98, 0.16], [2.32, 0.15], [2.66, 0.11]];
  const width = 0.075;
  const reach = (theta: number): number => {
    let r = palm(theta);
    for (const [at, length] of tines) r += length * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(theta - at) / width, 3)), 0.4);
    return r;
  };
  const thetas: number[] = [];
  for (let k = 0; k <= 12; k += 1) thetas.push(from + ((to - from) * k) / 12);
  for (const [at] of tines) for (const offset of [-1.02, -0.62, 0, 0.62, 1.02]) thetas.push(at + offset * width);
  thetas.sort((a, b) => a - b);
  const columns = thetas.filter((theta, index) => theta >= from && theta <= to && (index === 0 || theta - thetas[index - 1] > 0.02));
  const rows = 5;
  const mid: THREE.Vector3[][] = [];
  const thick: number[][] = [];
  const shade: Rgb[][] = [];
  const frame: [number, number][][] = [];
  for (const theta of columns) {
    const edge = reach(theta);
    const base = palm(theta);
    const direction = forward.clone().multiplyScalar(Math.cos(theta)).addScaledVector(outward, Math.sin(theta));
    const line: THREE.Vector3[] = [];
    const widths: number[] = [];
    const colours: Rgb[] = [];
    const texture: [number, number][] = [];
    for (let j = 0; j <= rows; j += 1) {
      const share = j / rows;
      const r = 0.02 + (edge - 0.02) * Math.pow(share, 0.9);
      const beyond = Math.max(0, r - base);
      const point = origin.clone().addScaledVector(direction, r);
      // dished: the far edge rises, the back of the main palm most; tines turn up past the palm's edge
      point.y += 0.36 * r * r + 0.08 * r * Math.max(0, -Math.cos(theta)) + 0.6 * beyond;
      point.z += 0.05 * r * Math.max(0, -Math.cos(theta)) + 0.14 * r;
      line.push(point);
      const ends = Math.min(1, (theta - from) / 0.2, (to - theta) / 0.2);
      widths.push(0.046 * Math.sqrt(Math.max(0, 1 - Math.pow(r / edge, 2.4))) * Math.sqrt(Math.max(0, ends)) + 0.004);
      let colour = mixRgb(COAT.antlerRoot, COAT.antler, ease(0.0, 0.22, r));
      colour = mixRgb(colour, COAT.antlerTip, ease(0.02, 0.12, beyond) * 0.9 + ease(0.8, 1, share) * 0.25);
      colours.push(wander(colour, [point.x, point.y, point.z], 7, 0.16, 53));
      texture.push([r, theta * 0.4]);
    }
    mid.push(line);
    thick.push(widths);
    shade.push(colours);
    frame.push(texture);
  }
  const normals = gridNormals(mid, false);
  // the palm's upper face is the one turned to the sky
  let sum = 0;
  for (const row of normals) for (const n of row) sum += n.y;
  if (sum < 0) for (const row of normals) for (const n of row) n.negate();
  const top = mid.map((line, i) => line.map((point, j) => point.clone().addScaledVector(normals[i][j], thick[i][j] / 2)));
  const bottom = mid.map((line, i) => line.map((point, j) => point.clone().addScaledVector(normals[i][j], -thick[i][j] / 2)));
  const topNormals = gridNormals(top, false);
  const bottomNormals = gridNormals(bottom, false);
  const orient = (grid: THREE.Vector3[][], want: THREE.Vector3[][], sign: number): void => {
    for (let i = 0; i < grid.length; i += 1) for (let j = 0; j < grid[i].length; j += 1) if (grid[i][j].dot(want[i][j]) * sign < 0) grid[i][j].negate();
  };
  orient(topNormals, normals, 1);
  orient(bottomNormals, normals, -1);
  emitGrid(builder, top, topNormals, shade, frame, id, PAINTED.ANTLER, 0.53);
  emitGrid(builder, bottom, bottomNormals, shade, frame, id, PAINTED.ANTLER, 0.53, true);
  // the rim: the far edge (tines and all), and the two ends of the fan
  const last = rows;
  const rimEdge = [columns.map((_, i) => top[i][last]), columns.map((_, i) => bottom[i][last])];
  const edgeNormals = columns.map((_, i) => mid[i][last].clone().sub(mid[i][last - 1]).normalize());
  emitGrid(builder, rimEdge, [edgeNormals, edgeNormals], [shade.map((c) => c[last]), shade.map((c) => c[last])], [frame.map((f) => f[last]), frame.map((f) => f[last])], id, PAINTED.ANTLER, 0.53);
  for (const i of [0, columns.length - 1]) {
    const ends = [top[i], bottom[i]];
    const outwards = mid[i].map((_, j) => (i === 0 ? mid[0][j].clone().sub(mid[1][j]) : mid[i][j].clone().sub(mid[i - 1][j])).normalize());
    emitGrid(builder, ends, [outwards, outwards], [shade[i], shade[i]], [frame[i], frame[i]], id, PAINTED.ANTLER, 0.53, i !== 0);
  }
  triangles += (columns.length - 1) * rows * 4 + (columns.length - 1) * 2 + rows * 4;
  return triangles;
}

/** An ear: a long leaf cupped forward, standing up and out. */
function ear(builder: Builder, side: number, id: number): void {
  const s = side;
  loft(builder, [
    { at: [s * 0.1, 1.93, -1.1], rx: 0.035, ry: 0.028 },
    { at: [s * 0.17, 1.99, -1.085], rx: 0.07, ry: 0.026, keel: 0.3 },
    { at: [s * 0.26, 2.06, -1.06], rx: 0.07, ry: 0.022 },
    { at: [s * 0.34, 2.12, -1.035], rx: 0.036, ry: 0.015 },
    { at: [s * 0.38, 2.145, -1.025], rx: 0, ry: 0 },
  ], (spot) => {
    // the inside of the ear (turned forward) is paler
    const inside = ease(0.2, 0.7, -spot.normal[2]);
    return wander(mixRgb(COAT.brow, mixRgb(COAT.face, COAT.legPale, 0.35), inside * 0.8), spot.point, 9, 0.16, 61);
  }, { id, kind: PAINTED.FUR, seed: 0.61, steps: 2, around: 8, side: [0, 1, 0] });
}

// --- The moose -------------------------------------------------------------------------------------------------------

export function mooseModel(antlers = true): Model {
  const parts = new Parts();
  // One ink id for the whole coat, so the pen draws its outline and its real creases, not every join of the parts.
  const coat = nextId();
  parts.add('body', null, [0, 1.35, 0], (builder) => {
    loft(builder, TORSO, paintBody, {
      id: coat, kind: PAINTED.FUR, seed: 0.11, steps: 3, around: 18, slant: 0.5,
      // over the chest and the rump the hair hangs straight down, in rows across
      frame: (point, along, own) => {
        const share = Math.max(ease(0.76, 0.93, along), ease(0.2, 0.06, along));
        return share > 0 ? [own[0] + (-point[1] - own[0]) * share, own[1] + (Math.abs(point[0]) * 1.4 - own[1]) * share] : own;
      },
    });
    // the short tail, tucked down over the rump
    loft(builder, [
      { at: [0, 1.6, 0.97], rx: 0.05, ry: 0.045 },
      { at: [0, 1.56, 1.06], rx: 0.042, ry: 0.04 },
      { at: [0, 1.47, 1.1], rx: 0.024, ry: 0.024 },
      { at: [0, 1.43, 1.1], rx: 0, ry: 0 },
    ], (spot) => wander(COAT.back, spot.point, 6, 0.2, 13), { id: coat, kind: PAINTED.FUR, seed: 0.13, steps: 2, around: 8 });
  });
  parts.add('neck', 'body', [0, 1.6, -0.78], (builder) => {
    loft(builder, [
      { at: [0, 1.52, -0.66], rx: 0, ry: 0 },
      { at: [0, 1.53, -0.7], rx: 0.2, ry: 0.27 },
      { at: [0, 1.6, -0.88], rx: 0.215, ry: 0.32, ridge: 0.35, lift: 0.05 },
      { at: [0, 1.69, -1.04], rx: 0.17, ry: 0.25, ridge: 0.3, lift: 0.03 },
      { at: [0, 1.77, -1.16], rx: 0.13, ry: 0.17 },
      { at: [0, 1.8, -1.2], rx: 0, ry: 0 },
    ], (spot) => {
      const [x, y, z] = spot.point;
      // the mane along the top darkest, the throat dark, the side of the neck a little warmer
      let colour = mixRgb(COAT.neck, COAT.body, Math.abs(spot.normal[0]) * 0.45 * ease(1.4, 1.65, y));
      colour = mixRgb(colour, COAT.hump, ease(0.4, 0.85, spot.normal[1]));
      return wander(colour, [x, y, z], 3, 0.2, 17);
    }, { id: coat, kind: PAINTED.FUR, seed: 0.17, steps: 3, around: 14, slant: 0.3, bend: (point, normal) => toward(normal, point, ease(-0.9, -0.7, point[2]) * 0.7) });
  });
  parts.add('head', 'neck', [0, 1.78, -1.15], (builder) => {
    loft(builder, HEAD, paintHead, {
      id: coat, kind: PAINTED.FUR, seed: 0.41, steps: 3, around: 16, slant: 0.2,
      // over the end of the nose the short hair runs down, in rows across, not round in rings
      frame: (point, along, own) => {
        const share = ease(0.78, 0.95, along);
        return share > 0 ? [own[0] + (-point[1] * 1.2 - own[0]) * share, own[1] + (Math.abs(point[0]) * 1.6 - own[1]) * share] : own;
      },
      bend: (point, normal) => {
        const share = ease(-1.24, -1.1, point[2]) * 0.8;
        if (share > 0) normal.lerp(new THREE.Vector3(point[0], point[1] - 1.74, 0.25).normalize(), share).normalize();
      },
    });
    loft(builder, JAW, (spot) => wander(mixRgb(COAT.brow, COAT.muzzle, ease(-1.4, -1.65, spot.point[2])), spot.point, 5, 0.18, 43), { id: coat, kind: PAINTED.FUR, seed: 0.43, steps: 2, around: 10 });
    // the bell: a flap of hide and long hair hung under the throat
    loft(builder, [
      { at: [0, 1.63, -1.24], rx: 0.055, ry: 0.09 },
      { at: [0, 1.46, -1.25], rx: 0.036, ry: 0.07 },
      { at: [0, 1.31, -1.24], rx: 0.028, ry: 0.056 },
      { at: [0, 1.2, -1.23], rx: 0.018, ry: 0.032 },
      { at: [0, 1.17, -1.23], rx: 0, ry: 0 },
    ], (spot) => wander(COAT.bell, spot.point, 7, 0.25, 45), { id: coat, kind: PAINTED.FUR, seed: 0.45, steps: 2, around: 8, side: [1, 0, 0] });
    for (const side of [1, -1]) {
      ear(builder, side, coat);
      // the eye: dark, a pale glint toward the light
      oval(builder, [side * 0.13, 1.845, -1.27], [0.021, 0.026, 0.031], '#1b1613', { id: nextId(), kind: KIND.PLAIN, flat: true }, 7);
      oval(builder, [side * 0.145, 1.854, -1.282], [0.007, 0.007, 0.007], '#efe6d2', { id: THIN, kind: KIND.PLAIN, flat: true, glow: 0.6 }, 5);
      // the nostril, a long dark slot on the side of the nose
      oval(builder, [side * 0.062, 1.475, -1.712], [0.025, 0.05, 0.024], '#16110e', { id: THIN, kind: KIND.PLAIN, rot: [0.35, side * 0.55, side * -0.25], flat: true }, 6);
    }
    if (antlers) for (const side of [1, -1]) antler(builder, side, nextId());
  });
  parts.add('drips', 'head', [0, 1.36, -1.68], (builder) => {
    const id = nextId();
    for (let drop = 0; drop < 6; drop += 1) {
      builder.box(0.018, 0.05, 0.018, FUR.water, { pos: [(drop % 3 - 1) * 0.06, 1.3 - (drop % 2) * 0.22 - drop * 0.05, -1.66 + (drop % 2) * 0.05], id, glow: 0.5, flat: true, kind: KIND.PLAIN });
    }
  });
  const legs: [string, number, boolean][] = [['FR', 1, true], ['FL', -1, true], ['RR', 1, false], ['RL', -1, false]];
  for (const [suffix, side, front] of legs) {
    const { upper, lower, hoof: foot } = legRings(side, front);
    const hip = upper[0].at;
    const joint = lower[0].at;
    const pale = front ? 0.72 : 0.74;
    parts.add(`thigh${suffix}`, 'body', [side * (front ? 0.245 : 0.25), 1.18, front ? -0.62 : 0.78], (builder) => {
      loft(builder, [{ at: [hip[0], hip[1] + 0.12, hip[2]], rx: 0, ry: 0 }, ...upper], paintLeg(pale, front), {
        id: coat, kind: PAINTED.FUR, seed: front ? 0.21 : 0.23, steps: 2, around: 10, side: [1, 0, 0],
        bend: (point, normal) => toward(normal, point, ease(front ? 0.98 : 1.04, front ? 1.2 : 1.28, point[1]) * 0.9),
      });
    });
    parts.add(`shin${suffix}`, `thigh${suffix}`, [joint[0], front ? 0.62 : 0.64, joint[2]], (builder) => {
      loft(builder, lower, paintLeg(pale, front), { id: coat, kind: PAINTED.FUR, seed: front ? 0.25 : 0.27, steps: 2, around: 8, side: [1, 0, 0] });
      hoof(builder, foot, nextId());
    });
  }
  return buildModel('moose', 81, parts.specs);
}

/**
 * Standing, feeding with the head under (`feed`), lifting it streaming (`extra`: the drips run while it is over
 * 0), walking (`gait`), looking (`look`, `lift`).
 */
export function poseMoose(pose: Pose, act: Act): void {
  pose.reset();
  const down = act.feed;
  pose.set('neck', -1.05 * down + 0.2 * act.lift + Math.sin(act.t * 0.7) * 0.03, act.look * 0.35, 0);
  pose.set('head', -0.55 * down - 0.15 * act.lift, act.look * 0.45, Math.sin(act.t * 0.45) * 0.04);
  // The gait: a walk, diagonal pairs a half beat apart.
  const phase = act.t * 3.4;
  for (const [suffix, offset] of [['FR', 0], ['RL', 0.5], ['FL', 1], ['RR', 1.5]] as const) {
    const swing = Math.sin(phase + offset * Math.PI) * 0.32 * act.gait;
    const lift = Math.max(0, Math.cos(phase + offset * Math.PI)) * 0.55 * act.gait;
    const front = suffix.startsWith('F');
    pose.set(`thigh${suffix}`, swing, 0, 0);
    pose.set(`shin${suffix}`, front ? -lift : lift, 0, 0);
  }
  // Drops run off the muzzle for a few seconds after the head comes up: they fall and start again.
  const drip = act.extra;
  pose.scale('drips', drip > 0.01 ? 1 : 0);
  pose.move('drips', 0, -((act.t * 1.9) % 1) * 0.5 * drip, 0);
}
