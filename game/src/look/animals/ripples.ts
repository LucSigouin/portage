/**
 * What the lake does round a wading leg or a drinking muzzle: a bright line where it meets the hide, then rings running
 * out from it, and at a trot water thrown up. Where a big bird springs off the water or comes down on it: two rings
 * that open and break up, with a few drops thrown over them. And the patch of lake where the whole animal is seen again.
 * On land the same sets lay the dark that a planted hoof stands in.
 *
 * Each set is a part of the animal's own model, drawn round the origin with its height above the lake in `y`. A pose
 * folds them all away (`dry`); `surface.ts` then lays each one where the limb goes in, and the vertex shader rides it on
 * the wave under it. What is thrown up is drawn with the animal (`material.ts`, kind `BEAVER_WAKE`). What lies flat, the
 * rings and the pictures, is painted dot by dot on the lake before the animals are (`lake-marks.ts`).
 */
import * as THREE from 'three';
import { THIN } from '../b2/geo.js';
import type { Builder } from '../b2/geo.js';
import type { Model, Parts, Pose } from './rig.ts';
import { PAINTED, ease, emitGrid, gridNormals, rgb } from './sculpt.ts';

const FOAM = rgb('#f1f8f4');

/**
 * What a piece is to the shaders (`aTex.z`): what stands up round a leg, or the drops of a splash, or those that run off a lifted hoof; a ribbon, that is the limb's picture for
 * a lake drawn without its mirror; or a sheet, that is the still water it stands in, the patch of lake round the whole animal, with its rings and
 * its picture, or the one the rings of a splash open on; or the dark under a hoof on land.
 */
const THROWN = 1;
const DROPS = 2;
const DRIPS = 2.25;
const PICTURE = 3;
const STILL = 5;
const DOUBLE = 6;
const SPLASHED = 7;
const TREAD = 8;

/**
 * What stands up out of the lake round a leg, in one closed band: the crown a hoof throws as it goes in. So many pieces to it, the bottom edge and the
 * top one: the shader gives them their place and their shape (`material.ts`). All else a leg does to the lake lies flat on it (`lake-marks.ts`).
 */
const CROWN = 8;

function crown(builder: Builder, leg: number): void {
  const rows = Array.from({ length: CROWN + 1 }, (_, i) => {
    const turn = (i / CROWN) * 2 * Math.PI;
    return [-1, 1].map((edge) => new THREE.Vector3(0.1 * Math.sin(turn), edge < 0 ? 0.05 : 0, -0.1 * Math.cos(turn)));
  });
  // How far round it is, as the fraction of a number that tells one leg from another.
  const frame = rows.map((row, i) => row.map((_, edge): [number, number, number] => [2 * leg + 1 + (0.999 * i) / CROWN, 2 * edge - 1, THROWN]));
  emitGrid(builder, rows, gridNormals(rows, false), rows.map((row) => row.map(() => FOAM)), frame, THIN, PAINTED.BEAVER_WAKE, 0.36);
}

/** To a leg. */
const DROPLETS = 14;

/** Of those, so many run off a hoof and its shin as they are drawn out of the lake. They go by the ring it leaves there (`trail`), not by the leg. The rest fly up where one comes down. */
export const FLUNG = 8;

/**
 * Drops that run off a leg once it is ashore, each on its way at its own moment, and first those that trail from it as it is drawn out of the lake.
 * The shader turns them to the eye. `patch`: how many parts on the patch round the animal is, where the shader finds the rings.
 */
function drips(builder: Builder, patch: number): void {
  for (let i = 0; i < DROPLETS; i++) {
    const half = 0.013 + 0.005 * (i % 3), drop = [-1.4, 1.4].map((y) => [-1, 1].map((x) => new THREE.Vector3(x * half, y * half, 0)));
    // Each is round: where in it a dot lies stands in the first place (from 99 to 101) and the last.
    emitGrid(builder, drop, drop.map((row) => row.map(() => new THREE.Vector3(0, 1, 0))), drop.map((row) => row.map(() => FOAM)),
      drop.map((row, k) => row.map((_, j): [number, number, number] => [99 + 2 * j, i + 16 * patch, DRIPS + 0.1 * (2 * k - 1)])), THIN, PAINTED.BEAVER_WAKE, 0.36);
  }
}

/** A limb from the waterline up: metres above the lake, half its width there, and its colour. */
export type Limb = readonly (readonly [up: number, half: number, colour: string])[];

/** A ribbon is drawn this much wider than its limb, so the ripples have room to pull it sideways. */
const SLACK = 1.6;
/** Brush strokes from one end of a ribbon to the other. */
const BARS = 9;

type Raw = { p: number[]; n: number[]; c: number[]; i: number[]; t: number[] };

/** A ribbon standing up the middle of a limb, for the shader to lay on the lake where the limb is mirrored. */
function ribbon(builder: Builder, limb: Limb, flag: number, seed: number): void {
  const raw = builder as unknown as Raw;
  const top = limb[limb.length - 1][0];
  const corner = ([up, half, colour]: Limb[number], side: number): void => {
    raw.p.push(side * SLACK * half, up, 0);
    raw.n.push(0, 1, 0);
    raw.c.push(...rgb(colour));
    raw.i.push(THIN, 0, PAINTED.BEAVER_WAKE, 0);
    raw.t.push(side * SLACK, (BARS * up) / top, flag, seed);
  };
  for (let k = 0; k < limb.length - 1; k++) {
    for (const [end, side] of [[k, -1], [k, 1], [k + 1, -1], [k + 1, -1], [k, 1], [k + 1, 1]] as const) corner(limb[end], side);
  }
}

/** A sheet for the shader to lay out on the lake, so many squares along and across. Drawn small, so that it does not count toward the size of the animal. */
function sheet(builder: Builder, flag: number, seed: number, rows = 1, columns = 1): void {
  const raw = builder as unknown as Raw;
  for (let square = 0; square < rows * columns; square++) {
    for (const [right, up] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) {
      const x = (2 * ((square % columns) + right)) / columns - 1;
      const y = (2 * (Math.floor(square / columns) + up)) / rows - 1;
      raw.p.push(0.1 * x, 0.1 * y, 0);
      raw.n.push(0, 1, 0);
      raw.c.push(...FOAM);
      raw.i.push(THIN, 0, PAINTED.BEAVER_WAKE, 0);
      raw.t.push(x, y, flag, seed);
    }
  }
}

/** A set round each of these limbs, for a limb this wide and this long where it meets the water, and shaped so above it. */
export function ripples(parts: Parts, limbs: readonly string[], size: [number, number], limb: Limb): void {
  const thin = size[0] < 0.03;
  // Each hangs from nothing: water stays level however the leg is bent.
  limbs.forEach((name, i) =>
    parts.add('ripple' + name, null, [0, 0, 0], (builder) => {
      if (!thin && name !== 'Head') {
        crown(builder, i);
        drips(builder, limbs.length - i);
        sheet(builder, TREAD, 0.37 + 0.17 * i);
      }
      ribbon(builder, limb, PICTURE, 0.13 + 0.17 * i);
      // The water a thin shank stands in, for the mirrored picture alone: lying round it, a metre each way.
      if (thin) sheet(builder, STILL, 0.29 + 0.17 * i);
    }),
  );
}

/**
 * The patch of lake round the whole animal, where it is seen again and its rings run out, in squares small enough to lie on the waves: a big one's
 * reaches farther. The sets round its limbs, so many of them, are the parts just before this one: the shader reads there where the rings are.
 */
export function mirrored(parts: Parts, rows: number, columns: number, limbs = 0): void {
  parts.add('rippleSelf', null, [0, 0, 0], (builder) => sheet(builder, DOUBLE, limbs, rows, columns));
}

/** The ring and the drops where a big bird leaves the water or lands on it. */
export function splash(parts: Parts): void {
  parts.add('splash', null, [0, 0, 0], (builder) => {
    sheet(builder, SPLASHED, 0.41);
    for (let i = 0; i < 7; i++) {
      const turn = 2.4 * i + 0.3;
      const out = 0.13 + 0.05 * ((i * 5) % 4);
      const [x, z] = [out * Math.sin(turn), -out * Math.cos(turn)];
      const high = 0.13 + 0.06 * ((i * 3) % 5);
      const half = 0.009;
      const drop = [[-half, 0], [0, -0.03]].map(([across, down]) => [
        new THREE.Vector3(x + across, high + down, z), new THREE.Vector3(x - across, high - 0.03 - down, z)]);
      emitGrid(builder, drop, drop.map((row) => row.map(() => new THREE.Vector3(0, 1, 0))), drop.map((row) => row.map(() => FOAM)),
        drop.map((row) => row.map((): [number, number] => [0.13 * i, 0])), THIN, PAINTED.BEAVER_WAKE, 0.36);
    }
  });
}

/** Which of a model's parts are water. */
const waterOf = new WeakMap<Model, number[]>();
function wet(model: Model): number[] {
  let parts = waterOf.get(model);
  if (!parts) {
    parts = model.partNames.flatMap((name, i) => (name.startsWith('ripple') || name === 'splash' ? [i] : []));
    waterOf.set(model, parts);
  }
  return parts;
}

/** Mark the drops for the shader (everything else has its own mark). Call once a model is built. */
export function markWater(model: Model): Model {
  const parts = wet(model);
  for (let i = 0; i < model.vertices; i++) {
    if (parts.includes(model.part[i]) && !model.tex[4 * i + 2]) model.tex[4 * i + 2] = DROPS;
  }
  return model;
}

/** The corners of a model that lie flat on the lake or the land, in the order they are laid: the limbs' pictures, the patch round the animal, a splash, the treads. */
const flatOf = new WeakMap<Model, number[]>();
export function flatOnLake(model: Model): number[] {
  let corners = flatOf.get(model);
  if (!corners) {
    corners = [];
    for (const kind of [PICTURE, DOUBLE, SPLASHED, TREAD]) {
      for (let i = 0; i < model.vertices; i++) if (model.info[4 * i + 2] === PAINTED.BEAVER_WAKE && model.tex[4 * i + 2] === kind) corners.push(i);
    }
    flatOf.set(model, corners);
  }
  return corners;
}

const size = new THREE.Vector3();

/** Fold every set away: on land, on paper and far off there is no water round an animal's feet. */
export function dry(pose: Pose): void {
  for (const part of wet(pose.model)) pose.size[part] = 0;
}

/**
 * How a limb goes on up out of the water: metres east and south for each metre up, below its first joint and above it, and how high that joint is.
 * `deep`: metres it goes on down under the lake, for the part of it that is seen through the top of that (no more than one counts).
 */
export type Rise = { joint: number; deep?: number; low: readonly [number, number]; high: readonly [number, number] };

/**
 * What a leg does to the lake: how hard it is pushed through it, 0 to 1. Then the hoof that has come down: how
 * hard, 0 to 1, how many seconds ago, and where it stands, metres east and south of the middle of the set. With no `hit` those two are the way
 * the leg is going.
 */
export type Stir = { bow: number; hit: number; since: number; east: number; south: number };
const CALM: Stir = { bow: 0, hit: 0, since: 0, east: 0, south: 0 };
/** Seconds the ring of a hoof that comes down is drawn with its leg. After that, or once the hoof is up, it runs on by itself (`trail`). */
export const STRUCK = 1.2;

function stirred(elements: number[], { bow, hit, since, east, south }: Stir): void {
  elements[9] = Math.floor(63 * hit) + 0.98 * Math.min(1, since / STRUCK);
  elements[15] = 0.98 * bow;
  [elements[8], elements[10]] = [east, south];
}

/**
 * Lay one set on the lake, over the matrix its pose gave it: the middle, the way the animal faces, how wide the set is
 * for its drawn size, and how hard the water is pushed (a splash's push runs down from 1 to 0 as it spends itself).
 * What is seen of a limb in the lake bends as it does (`rise`), and the rings begin where its hide does (`girth`: half as broad as it is there,
 * across the animal and along it, metres). `stir`: what the leg is doing to the water. The shader takes it all from the places a matrix like this
 * has no use for.
 */
export function lay(
  pose: Pose, matrices: THREE.Matrix4[], name: string, x: number, z: number, heading: number, width: number, push: number,
  rise?: Rise, girth: readonly [across: number, along: number] = [0, 0], stir: Stir = CALM,
): void {
  const part = pose.model.partNames.indexOf(name);
  if (part < 0) return;
  const { elements } = matrices[part].makeRotationY(-heading).scale(size.set(width, push, width)).setPosition(x, 0, z);
  [elements[1], elements[13]] = girth;
  stirred(elements, stir);
  if (!rise) return;
  [elements[4], elements[6]] = rise.low;
  [elements[3], elements[11]] = rise.high;
  // Whole centimetres to the joint, and the depth as the fraction.
  elements[7] = rise.deep === undefined ? rise.joint : Math.floor(100 * rise.joint) + 0.98 * Math.min(1, rise.deep);
}

/**
 * A hoof has come up out of the lake over the spot where it stood. Its set stays there for the drops it flings off, and the trail has its ring. A girth of
 * less than nothing tells the shaders that no limb stands there.
 */
export function leave(pose: Pose, matrices: THREE.Matrix4[], name: string, x: number, z: number): void {
  lay(pose, matrices, name, x, z, 0, 1, 1, undefined, [-1, -1]);
}

/**
 * Lay the dark a hoof stands in on land: where, which way the ground faces there (`up`, a unit), from the middle to the toe end of it (`ahead`),
 * half as broad, and how strong, 0 to 1. How high the hoof is over it, metres, what weight it bears, and how much water still runs off the leg. With nothing in the first column of the matrix the shaders fold the rest of the set away.
 */
export function tread(pose: Pose, matrices: THREE.Matrix4[], name: string, at: THREE.Vector3, up: THREE.Vector3, ahead: THREE.Vector3, half: number, full: number, lifted = 0, weight = 0, streams = 0): void {
  const part = pose.model.partNames.indexOf(name);
  if (part < 0) return;
  const { elements } = matrices[part];
  elements.fill(0);
  up.toArray(elements, 4);
  ahead.toArray(elements, 8);
  at.toArray(elements, 12);
  [elements[7], elements[11], elements[15]] = [half, full, Math.round(500 * lifted) + 0.98 * weight];
  // Drops fall from as high as its hock, or its knee.
  [elements[1], elements[3]] = [-0.5 - lifted, streams];
}

/**
 * Show the whole animal in the lake, where the shallows by themselves would show the bottom: the shader lays the patch from under the far side
 * of it to where its top comes down, and takes the picture from the lake's own mirror. `reach` and `tall`: how far it goes round its middle, and up.
 */
export function mirrorSelf(pose: Pose, matrices: THREE.Matrix4[], { x, y, z, scale }: { x: number; y: number; z: number; scale: number }, reach: number, tall: number): void {
  const part = pose.model.partNames.indexOf('rippleSelf');
  if (part < 0) return;
  const { elements } = matrices[part].makeScale(reach * scale, Math.max(0, y) + tall * scale, 1).setPosition(x, 0, z);
  // The shader takes how strongly it is seen, less from high up, and how far over the lake it begins from places nothing else reads.
  elements[1] = elements[0];
  elements[3] = 1 - ease(4, 8, y);
  elements[7] = Math.max(0, y - 0.3 * scale);
}

/**
 * The ring of a hoof that came down in the lake, once it runs on without it: where, since when (game seconds), how strong it began, 0 to 1, and how
 * long the hoof had stood there by then. `off`: the hoof came up then, flung drops off and left a swirl. If not, it stands there still.
 */
export type Ring = { x: number; z: number; born: number; full: number; stood: number; off: boolean };

/**
 * Where the rings of the last steps are kept: four in the row of the patch round the animal, and four more in that of the muzzle's set, which
 * lies folded away while the bull walks. Two numbers to a ring: its place, in centimetres of a square of forty metres that repeats over the
 * land, and its age with how long the hoof stood, in twelfths of a second, and its strength as the fraction (`KEPT_RINGS`).
 */
const KEPT = [[2, 15], [4, 6], [8, 9], [10, 11]] as const, SPARE = [[4, 5], [6, 7], [8, 9], [10, 11]] as const;
const RINGS = KEPT.length + SPARE.length;

/** The shaders read a ring so, and work out from it, all alike, where each drop flies that the hoof flung off, and where it falls. */
export const KEPT_RINGS = /* glsl */ `
// Where it is, from the middle of the patch, its age, and its strength on top of the seconds the hoof stood there (of 0 to 14 twelfths; 15: it is there still).
vec4 trailRing(vec2 kept, vec2 root) {
  vec2 cell = vec2(floor(kept.x / 4096.), mod(kept.x, 4096.));
  float count = floor(kept.y), stood = floor(count / 2048.);
  return vec4((mod(cell - root * 100. + 2048., 4096.) - 2048.) * .01, (count - 2048. * stood) / 200., stood + fract(kept.y));
}
// A number of its own for each, by its place in centimetres.
float ringKey(vec2 cell) { return mod(cell.x, 61.) * .37 + mod(cell.y, 53.) * .29; }
// How far out from its middle a ring has run at that age, metres.
float ringReach(float age) { return .13 + .84 * sqrt(age); }
// Seconds since the hoof came up. Less than nothing: it has not.
float ringLeft(vec4 ring) { float stood = floor(ring.w); return stood > 14.5 ? -1. : ring.z - stood / 12.; }
// The way the bull walks, as long as it goes in a second, metres.
vec2 trailWay(float kept) { float turn = 6.2832 * fract(kept) / .98; return .01 * floor(kept) * vec2(sin(turn), -cos(turn)); }
vec4 dropRand(float key, float one) { vec3 p = fract(vec3(key, one, key + one) * vec3(.1031, .1030, .0973) + .31 * one); p += dot(p, p.yzx + 33.33); return fract((p.xxyz + p.yzzx) * p.zyxy); }
// One that trails from a hoof on its way up, or from the shin over it: where it left the leg, from the spot where the hoof stood, how high over the lake, and
// how long after the hoof rose. walks: as above. Where the bull only turns about, the leg soon goes another way, and there are but four.
vec4 dropLeaves(float key, float one, vec2 walks) {
  vec4 rand = dropRand(key, one);
  float at = .03 + .042 * one + .02 * rand.x;
  return vec4(walks * 1.72 * smoothstep(0., .62, at) + .1 * (rand.yz - .5), (mod(one, 2.) < .5 ? .06 : .25) + .14 * rand.w, at);
}
// Metres a second it goes up as it leaves, and seconds until it is back in the lake.
float dropRises(float key, float one) { return .7 + .6 * fract(7.3 * dropRand(key, one).x); }
float dropFalls(float up, float high) { return (up + sqrt(up * up + 19.6 * high)) / 9.8; }
`;

/** Lay the trail of them, the newest first. Call once the patch is laid, and before the muzzle's set is. `spare`: how plainly the older ones show, 0 to 1. `speed`: metres a second the bull walks. */
export function trail(pose: Pose, matrices: THREE.Matrix4[], rings: readonly Ring[], time: number, spare: number, heading: number, speed: number): void {
  const own = pose.model.partNames.indexOf('rippleSelf'), head = pose.model.partNames.indexOf('rippleHead');
  if (own < 0 || head < 0 || !rings.length) return;
  const patch = matrices[own].elements, { 12: x, 14: z } = patch;
  // The last of them has gone by the time a new one pushes it out.
  const gap = rings.length > 1 ? Math.max(0.1, rings[0].born - rings[1].born) : 1, since = Math.min(1, (time - rings[0].born) / gap);
  matrices[head].elements.fill(0, 4, 12);
  // Which way the bull walks, in turns, and how fast on top of that, in centimetres a second (`trailWay`).
  patch[13] = Math.floor(100 * Math.max(0, speed)) + 0.98 * (heading / (2 * Math.PI) - Math.floor(heading / (2 * Math.PI)));
  const cell = (metres: number): number => ((Math.round(metres * 100) % 4096) + 4096) % 4096;
  for (let k = 0; k < Math.min(rings.length, RINGS); k++) {
    const ring = rings[k], age = Math.max(0, time - ring.born) + ring.stood;
    const full = ring.full * (1 - ease(1.6, 7, age)) * (1 - ease(RINGS - 3, RINGS - 1, k + since)) * (k < KEPT.length ? 1 : spare);
    if (full <= 0.01) continue;
    const [into, [at, how]] = k < KEPT.length ? [patch, KEPT[k]] : [matrices[head].elements, SPARE[k - KEPT.length]];
    into[at] = cell(ring.x) * 4096 + cell(ring.z);
    into[how] = Math.round(Math.min(10, age) * 200) + 2048 * (ring.off ? Math.min(14, Math.round(12 * ring.stood)) : 15) + 0.98 * full;
    // The patch goes as far as they do.
    patch[0] = Math.min(8, Math.max(patch[0], Math.hypot(ring.x - x, ring.z - z) + 0.4 + 0.95 * Math.sqrt(age)));
  }
}

/** How far up its coat a bull is wet, fore and hind, metres from the sole, and how wet it is all in all, 1 as it leaves the lake and 0 dry. */
const soaked = new WeakMap<Pose, readonly [number, number, number]>();
export function soak(pose: Pose, [fore, hind]: readonly [number, number], run: number): void {
  soaked.set(pose, [fore, hind, run]);
}

/** Write the sets' matrices into the animal's rows of the bone texture, once they are laid. The rows of the animal itself carry how wet it is, in the last line of each, which is empty. */
export function writeWater(pose: Pose, matrices: THREE.Matrix4[], data: Float32Array, firstRow: number): void {
  const coat = soaked.get(pose);
  if (coat) {
    const water = wet(pose.model);
    for (let part = 0; part < pose.model.parents.length; part++) {
      if (!water.includes(part)) coat.forEach((value, k) => { data[16 * (firstRow + part) + 4 * k + 3] = value; });
    }
    soaked.delete(pose);
  }
  for (const part of wet(pose.model)) matrices[part].toArray(data, 16 * (firstRow + part));
}
