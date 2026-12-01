/**
 * Sculpted shapes for the painted animals: smooth lofted forms with their colour painted per point, not boxes and
 * balls of one wash each. A form is a run of rings along a spine (a torso, a neck, a leg), each ring a rounded
 * section that can be ridged on top (a hump), keeled below (a brisket) or squared off; key rings are eased into many
 * with a smooth curve, normals come from the surface itself, and `paint` gives each point its colour, so a back can
 * darken into the hump and a leg fade to pale below the knee.
 *
 * Each point also carries its fur's own frame (`aTex`: metres along the spine, metres around it, the piece's seed),
 * which is what the fur strokes of `material.ts` (kind `FUR`) are drawn along.
 *
 * Written straight into a `Builder` (the same arrays its own pieces fill), so a sculpted part rides in the animals'
 * one mesh exactly as a drawn one does.
 */
import * as THREE from 'three';
import type { Builder } from '../b2/geo.js';
import type { Triple } from './rig.ts';

/** The material kinds the animals' own shader adds to the game's (material.ts): fur, and antler or horn. */
export const PAINTED = { FUR: 17, ANTLER: 18 } as const;

/** The builder's arrays, which its own pieces fill: position, normal, colour, ink info, local frame. */
interface RawBuilder {
  p: number[];
  n: number[];
  c: number[];
  i: number[];
  t: number[];
}

export type Rgb = [number, number, number];

/** A colour from the palette's hex, as the shader takes it (display values, no conversion). */
export function rgb(hex: string): Rgb {
  const colour = new THREE.Color(hex);
  return [colour.r, colour.g, colour.b];
}

export function mixRgb(a: Rgb, b: Rgb, share: number): Rgb {
  const s = Math.min(1, Math.max(0, share));
  return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s];
}

export function scaleRgb(a: Rgb, by: number): Rgb {
  return [Math.min(1, a[0] * by), Math.min(1, a[1] * by), Math.min(1, a[2] * by)];
}

/** 0 below `from`, 1 above `to`, smooth between (either way round). */
export function ease(from: number, to: number, value: number): number {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
}

/** Smooth value noise in three dimensions, 0 to 1, the same on every machine: for colour that wanders over a body. */
export function noise3(x: number, y: number, z: number, seed = 0): number {
  const hash = (ix: number, iy: number, iz: number): number => {
    let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(iz, 2147483647) ^ Math.imul(seed, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const fx = Math.floor(x); const fy = Math.floor(y); const fz = Math.floor(z);
  const ux = x - fx; const uy = y - fy; const uz = z - fz;
  const sx = ux * ux * (3 - 2 * ux); const sy = uy * uy * (3 - 2 * uy); const sz = uz * uz * (3 - 2 * uz);
  const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
  const x0 = lerp(lerp(hash(fx, fy, fz), hash(fx + 1, fy, fz), sx), lerp(hash(fx, fy + 1, fz), hash(fx + 1, fy + 1, fz), sx), sy);
  const x1 = lerp(lerp(hash(fx, fy, fz + 1), hash(fx + 1, fy, fz + 1), sx), lerp(hash(fx, fy + 1, fz + 1), hash(fx + 1, fy + 1, fz + 1), sx), sy);
  return lerp(x0, x1, sz);
}

/**
 * One ring of a loft. `at` is its centre; `rx` the half width (along the loft's side), `ry` the half height (across
 * it). `ridge` narrows the upper half toward a crest (a hump, a mane), `keel` the lower (a brisket, a jaw), `power`
 * squares the section off (2 an ellipse, more is boxier), `lift` moves the top half up without the bottom (a
 * withers rising out of a back).
 */
export interface Ring {
  at: Triple;
  rx: number;
  ry: number;
  ridge?: number;
  keel?: number;
  power?: number;
  lift?: number;
}

/** What `paint` is told of each point: where, its outward normal, how far along the loft (0 to 1), and round it (0 at the side, 0.25 the top). */
export interface Spot {
  point: Triple;
  normal: Triple;
  along: number;
  around: number;
}

export interface LoftOptions {
  id: number;
  kind: number;
  seed: number;
  /** Rings between each pair of keys (the curve through them). Default 3. */
  steps?: number;
  /** Points round each ring. Default 14. */
  around?: number;
  /** Which way is "side" for the rings (default +x): the loft's sections are laid out from it. */
  side?: Triple;
  /** Radians the fur's lie is turned from straight along the spine toward straight down its sides (default 0): a
   * number, or one by how far along the loft (0 to 1), so hair can run back along a flank and down over a rump. */
  slant?: number | ((along: number) => number);
  /**
   * Turn a point's normal toward another form's where the two meet: a leg's top shaded as the body it goes into, so
   * the pen sees no crease where the parts join. Changes `normal` in place.
   */
  bend?: (point: Triple, normal: THREE.Vector3) => void;
  /**
   * The fur's frame where the loft's own will not do (a closed end, where rings round the spine would draw rings of
   * hair): given the point, how far along (0 to 1) and the loft's own frame, the frame to use instead.
   */
  frame?: (point: Triple, along: number, own: [number, number]) => [number, number];
  /** Close the open ends with a cap (default true: a key ring of size 0 needs none). */
  caps?: boolean;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Catmull-Rom through four values. */
function curve(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

/** Many rings from a few keys, eased along a smooth curve (centres and every size). */
export function easeRings(keys: readonly Ring[], steps: number): Ring[] {
  if (keys.length < 2) return keys.slice();
  const rings: Ring[] = [];
  const pick = (index: number): Ring => keys[Math.min(keys.length - 1, Math.max(0, index))];
  for (let k = 0; k < keys.length - 1; k += 1) {
    const [a, b, c, d] = [pick(k - 1), pick(k), pick(k + 1), pick(k + 2)];
    for (let step = 0; step < steps; step += 1) {
      const t = step / steps;
      const field = (get: (ring: Ring) => number): number => curve(get(a), get(b), get(c), get(d), t);
      // Sizes are eased but never cross zero (a curve can overshoot past a closed end).
      rings.push({
        at: [field((r) => r.at[0]), field((r) => r.at[1]), field((r) => r.at[2])],
        rx: Math.max(0, field((r) => r.rx)),
        ry: Math.max(0, field((r) => r.ry)),
        ridge: lerp(b.ridge ?? 0, c.ridge ?? 0, t),
        keel: lerp(b.keel ?? 0, c.keel ?? 0, t),
        power: lerp(b.power ?? 2, c.power ?? 2, t),
        lift: lerp(b.lift ?? 0, c.lift ?? 0, t),
      });
    }
  }
  rings.push(keys[keys.length - 1]);
  return rings;
}

const v3 = (): THREE.Vector3 => new THREE.Vector3();

/** Where one point of a ring's section lies, in the ring's own side and up (before its centre is added). */
function section(ring: Ring, angle: number): [number, number] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const power = ring.power ?? 2;
  const e = 2 / power;
  let x = Math.sign(c) * Math.pow(Math.abs(c), e) * ring.rx;
  let y = Math.sign(s) * Math.pow(Math.abs(s), e) * ring.ry;
  if (s > 0) {
    x *= 1 - (ring.ridge ?? 0) * s * s;
    y += (ring.lift ?? 0) * s;
  } else {
    x *= 1 - (ring.keel ?? 0) * s * s;
  }
  return [x, y];
}

/** Write a grid of points as triangles: `P[i][j]`, `i` along, `j` round. Normals, colours and frames per point. */
export function emitGrid(builder: Builder, P: THREE.Vector3[][], N: THREE.Vector3[][], C: Rgb[][], T: [number, number][][], id: number, kind: number, seed: number, flip = false): void {
  const raw = builder as unknown as RawBuilder;
  const rows = P.length;
  const cols = P[0].length;
  const push = (i: number, j: number): void => {
    const p = P[i][j];
    const n = N[i][j];
    const c = C[i][j];
    const t = T[i][j];
    raw.p.push(p.x, p.y, p.z);
    raw.n.push(n.x, n.y, n.z);
    raw.c.push(c[0], c[1], c[2]);
    raw.i.push(id, 0, kind, 0);
    raw.t.push(t[0], t[1], 0, seed);
  };
  for (let i = 0; i < rows - 1; i += 1) {
    for (let j = 0; j < cols - 1; j += 1) {
      // skip a quad squeezed to nothing (a closed end)
      if (P[i][j].distanceToSquared(P[i + 1][j + 1]) < 1e-12 && P[i + 1][j].distanceToSquared(P[i][j + 1]) < 1e-12) continue;
      const quad: [number, number][] = flip
        ? [[i, j], [i, j + 1], [i + 1, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]
        : [[i, j], [i + 1, j], [i, j + 1], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      for (const [a, b] of quad) push(a, b);
    }
  }
}

/** Smooth normals of a grid from the surface itself; `wrap` when the last column meets the first. `outward` points away from that centre per row. */
export function gridNormals(P: THREE.Vector3[][], wrap: boolean, centres?: THREE.Vector3[]): THREE.Vector3[][] {
  const rows = P.length;
  const cols = P[0].length;
  const du = v3();
  const dv = v3();
  const N: THREE.Vector3[][] = [];
  for (let i = 0; i < rows; i += 1) {
    N.push([]);
    for (let j = 0; j < cols; j += 1) {
      const iA = Math.max(0, i - 1);
      const iB = Math.min(rows - 1, i + 1);
      let jA = j - 1;
      let jB = j + 1;
      if (wrap) {
        // the seam column (cols - 1) is the same point as column 0
        if (jA < 0) jA = cols - 2;
        if (jB > cols - 1) jB = 1;
      } else {
        jA = Math.max(0, jA);
        jB = Math.min(cols - 1, jB);
      }
      du.subVectors(P[iB][j], P[iA][j]);
      dv.subVectors(P[i][jB], P[i][jA]);
      const n = new THREE.Vector3().crossVectors(du, dv);
      if (n.lengthSq() < 1e-14) {
        // a closed end: the loft's own direction there
        n.copy(du).normalize();
        if (i === 0) n.negate();
        if (n.lengthSq() < 1e-14) n.set(0, 1, 0);
      }
      n.normalize();
      if (centres && n.dot(v3().subVectors(P[i][j], centres[i])) < 0) n.negate();
      N[i].push(n);
    }
  }
  return N;
}

/**
 * A lofted form through key rings: eased into many, laid out round a spine, closed where a key ring is 0. Returns
 * its triangle count.
 */
export function loft(builder: Builder, keys: readonly Ring[], paint: (spot: Spot) => Rgb, options: LoftOptions): number {
  const rings = easeRings(keys, options.steps ?? 3);
  const around = options.around ?? 14;
  const sideRef = new THREE.Vector3(...(options.side ?? [1, 0, 0]));
  const centres = rings.map((ring) => new THREE.Vector3(...ring.at));
  const tangent = v3();
  const side = v3();
  const up = v3();
  const P: THREE.Vector3[][] = [];
  const T: [number, number][][] = [];
  let travelled = 0;
  for (let i = 0; i < rings.length; i += 1) {
    const ring = rings[i];
    tangent.subVectors(centres[Math.min(rings.length - 1, i + 1)], centres[Math.max(0, i - 1)]).normalize();
    side.copy(sideRef).addScaledVector(tangent, -sideRef.dot(tangent)).normalize();
    up.crossVectors(tangent, side).normalize();
    if (i > 0) travelled += centres[i].distanceTo(centres[i - 1]);
    const row: THREE.Vector3[] = [];
    const frame: [number, number][] = [];
    let girth = 0;
    let last: THREE.Vector3 | null = null;
    for (let j = 0; j <= around; j += 1) {
      const angle = (j / around) * Math.PI * 2;
      const [x, y] = section(ring, angle);
      const point = centres[i].clone().addScaledVector(side, x).addScaledVector(up, y);
      if (last) girth += point.distanceTo(last);
      last = point;
      row.push(point);
      frame.push([travelled, girth]);
    }
    // The fur's frame: metres along, and metres round from the top (so the hair parts along the spine and lies the
    // same way down both sides), turned by `slant` so it runs back and down rather than straight back.
    const total = girth;
    const top = frame[Math.round(around / 4)][1];
    const slantOption = options.slant ?? 0;
    const slant = typeof slantOption === 'number' ? slantOption : slantOption(i / (rings.length - 1));
    frame.forEach((spot, j) => {
      const off = Math.abs(spot[1] - top);
      const down = Math.min(off, total - off);
      spot[0] = travelled * Math.cos(slant) + down * Math.sin(slant);
      spot[1] = down * Math.cos(slant) - travelled * Math.sin(slant);
      if (options.frame) {
        const [u, v] = options.frame([row[j].x, row[j].y, row[j].z], i / (rings.length - 1), [spot[0], spot[1]]);
        spot[0] = u;
        spot[1] = v;
      }
    });
    P.push(row);
    T.push(frame);
  }
  const N = gridNormals(P, true, centres);
  if (options.bend) for (let i = 0; i < P.length; i += 1) for (let j = 0; j < P[i].length; j += 1) options.bend([P[i][j].x, P[i][j].y, P[i][j].z], N[i][j]);
  const C: Rgb[][] = P.map((row, i) => row.map((point, j) => paint({
    point: [point.x, point.y, point.z],
    normal: [N[i][j].x, N[i][j].y, N[i][j].z],
    along: i / (rings.length - 1),
    around: j / around,
  })));
  const before = (builder as unknown as RawBuilder).p.length;
  emitGrid(builder, P, N, C, T, options.id, options.kind, options.seed);
  if (options.caps ?? true) {
    for (const end of [0, rings.length - 1]) {
      const ring = rings[end];
      if (ring.rx < 1e-4 && ring.ry < 1e-4) continue;
      cap(builder, P[end], centres[end], tangent.subVectors(centres[end === 0 ? 1 : end], centres[end === 0 ? 0 : end - 1]).normalize().multiplyScalar(end === 0 ? -1 : 1), C[end], options, T[end]);
    }
  }
  return ((builder as unknown as RawBuilder).p.length - before) / 9;
}

/** Close a ring with a fan to its centre, the normal along the loft. */
function cap(builder: Builder, ring: THREE.Vector3[], centre: THREE.Vector3, normal: THREE.Vector3, colours: Rgb[], options: LoftOptions, frame: [number, number][]): void {
  const raw = builder as unknown as RawBuilder;
  for (let j = 0; j < ring.length - 1; j += 1) {
    for (const [p, c, t] of [[centre, colours[j], frame[j]], [ring[j], colours[j], frame[j]], [ring[j + 1], colours[j + 1], frame[j + 1]]] as const) {
      raw.p.push(p.x, p.y, p.z);
      raw.n.push(normal.x, normal.y, normal.z);
      raw.c.push(c[0], c[1], c[2]);
      raw.i.push(options.id, 0, options.kind, 0);
      raw.t.push(t[0], t[1], 0, options.seed);
    }
  }
}
