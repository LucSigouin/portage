import * as THREE from 'three';
import { KIND } from '../b2/detail.js';
import type { Builder, PieceOptions, Triple } from '../b2/geo.js';
import { PAL } from '../b2/palette.js';

function facets(corners: number[][], ...indices: number[]): THREE.BufferGeometry {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(indices.flatMap(i => corners[i]), 3));
  shape.computeVertexNormals();
  return shape;
}

// The upper corners sit between the feet. The low shoulder breaks the
// outline, leaving one broad pale plane and a steeper, freshly split face.
const corners = [
  [-.5, -.44, .22], [.18, -.5, .5], [.5, -.4, -.23], [-.14, -.48, -.5],
  [-.25, .22, -.18], [-.27, .44, .22], [.22, .4, .2], [.38, .02, -.32],
];
function block(points: number[][]) {
  const foot = facets(points, 3, 2, 1, 1, 0, 3, 0, 1, 5, 1, 2, 6, 2, 3, 7, 3, 0, 4);
  const shoulder = facets(points, 5, 4, 0, 6, 5, 1, 7, 6, 2, 4, 7, 3, 6, 7, 4);
  const crown = facets(points, 4, 5, 6);
  return { foot, shoulder, crown, quartz: null };
}

// On a slab the back slopes straight to the ground. Spend the two saved
// triangles on a quartz seam, pinched to a point at either end of the fold.
const slabBase = [[-.5, -.45, .23], [.16, -.5, .5], [.5, -.41, -.21], [-.11, -.48, -.5]];
function slab(top: number[][], base = slabBase) {
  const points = [...base, ...top];
  const edge = (a: number, b: number, t: number) => points[a].map((v, i) => v + (points[b][i] - v) * t);
  const ridge = edge(0, 5, .71);
  ridge[0] -= .013;
  ridge[2] += .013;
  return {
    foot: facets(points, 0, 3, 1, 1, 3, 2, 0, 1, 5, 0, 4, 3, 1, 2, 6),
    shoulder: facets(points, 0, 5, 4, 1, 6, 5, 2, 3, 6, 3, 4, 6),
    crown: facets(points, 4, 5, 6),
    quartz: facets([edge(0, 5, .62), ridge, edge(1, 5, .56), edge(0, 4, .84)], 0, 2, 1, 0, 1, 3),
  };
}

const bare = block(corners);
const splitTop = [[-.335, .11, -.22], [-.12, .48, .28], [.32, .27, .05]];
const split = slab(splitTop);
// A low, lichen-covered shelf at the foot of the taller fractures.
const shelfTop = [[-.35, -.02, -.25], [-.14, .18, .31], [.32, .09, .05]];
const shelf = slab(shelfTop);

// Keep all four buried feet in the same place. The rock has no exposed
// underside, so spend the two bottom triangles on a worn, offset crown.
function bedded(shape: typeof bare | typeof split, scale: Triple, rotation: Triple, depth: number, mossy: boolean) {
  const inverse = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)).invert();
  const down = new THREE.Vector3(0, -depth, 0).applyQuaternion(inverse).toArray();
  const bed = shape === bare ? corners.slice(0, 4) : slabBase;
  const base = bed.map((p) => p.map((v, i) => v + down[i] / scale[i]));
  const heights =
    shape === shelf ? [-0.22, -0.18, 0.043, -0.03] : shape === bare ? [0.19, 0.32, 0.095, -0.17] : [0.16, -0.16, -0.07, 0.3];
  const seed = scale[0] * 9 + scale[1] * 7 + scale[2] * 17;
  const rim = bed.map(([x, , z], i) => {
    const t = seed + i * 2.1;
    const r = 0.64 + 0.13 * Math.cos(t);
    return [r * x + 0.09 * Math.sin(t), heights[i] + 0.087 * Math.cos(t * 3), r * z + 0.061 * Math.sin(2 * t)];
  });
  const peak = shape === shelf ? [0.074, 0.02, -0.034] : shape === bare ? [-0.048, 0.39, -0.021] : [-0.077, 0.38, -0.086];
  const p = [...base, ...rim, peak];
  function growth() {
    const cap = [peak.map((v, k) => (k === 1 ? v + 0.053 : v))];
    for (let i = 0; i < 4; i++) {
      // Two contact points on each face. Sink the fringe into the granite.
      const point = (j: number, t: number) =>
        peak.map((v, k) => v * (1 - t) + t * (rim[i][k] * (1 - j) + rim[(i + 1) % 4][k] * j) - (k === 1 ? 0.006 : 0));
      cap.push(point(0, 0.54 + 0.2 * Math.sin(i * 4)), point(0.44, 0.69 + 0.21 * Math.cos(i * 3)));
    }
    return facets(cap, 0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7, 0, 7, 8, 0, 8, 1);
  }
  // Ice polishes the exposed shoulders. Blend each fracture normal
  // towards an outward normal shared by the sides meeting that vertex.
  function worn(...indices: number[]) {
    const g = facets(p, ...indices);
    const normal = g.attributes.normal;
    const v = new THREE.Vector3();
    const outward = new THREE.Vector3();
    indices.forEach((index, i) => {
      const [x, y, z] = index < 4 ? bed[index] : p[index];
      outward.set(x, index < 4 ? -0.1 : Math.max(0, y + 0.22), z).normalize();
      v.fromBufferAttribute(normal, i).lerp(outward, 0.73).normalize();
      normal.setXYZ(i, v.x, v.y, v.z);
    });
    return g;
  }
  return {
    foot: worn(0, 1, 4, 1, 2, 5, 2, 3, 6, 3, 0, 7),
    shoulder: worn(4, 1, 5, 5, 2, 6, 6, 3, 7, 7, 0, 4),
    crown: worn(4, 5, 8, 5, 6, 8, 6, 7, 8, 7, 4, 8),
    quartz: null,
    base, bed, rim, peak, seed,
    cap: mossy ? growth() : undefined,
  };
}

// The close pass carries six worn edges around each split stone.
// Row zero stays anchored to the same four deep feet as the far mesh.
function sculptedStone(builder: Builder, stone: PieceOptions, form: ReturnType<typeof bedded>, tone: string) {
  const { base, bed, rim, peak, seed } = form;
  const points: THREE.Vector3[] = [];
  const faces: number[] = [];
  const count = 16;
  const to = (a: number[]) => new THREE.Vector3().fromArray(a);
  const centre = to(peak);
  const section = (i: number) => {
    const side = Math.floor(i / 4),
      next = (side + 1) % 4,
      t = (i % 4) / 4;
    const angle = (i * Math.PI * 2) / count;
    const wave = Math.sin(angle * 3 + seed);
    const lip = Math.cos(angle * 5 - seed);
    const edge = (corners: number[][]) => to(corners[side]).lerp(to(corners[next]), t);
    // Smooth through the four corners of the coarse footprint. Pull
    // in towards the original centre before adding small frost chips.
    const round = (corners: number[][]) => {
      const v = edge(corners);
      const m = (offset: number) => to(corners[(side + offset + 4) % 4]);
      const delta = m(1)
        .sub(m(-1))
        .multiplyScalar((1 - t) ** 2 * t);
      delta.addScaledVector(m(2).sub(m(0)), -t * t * (1 - t));
      const curve = m(0)
        .lerp(m(1), t * t * (3 - 2 * t))
        .addScaledVector(delta, 0.53);
      return curve.setY(v.y);
    };
    // The downhill side can expose more than a metre below the
    // shoulder. Carry the bevel down the face into a recessed root.
    const down = edge(base);
    const root = round(bed);
    const foot = root.clone().lerp(down, 0.68);
    const inset = 0.51 + 0.071 * wave;
    foot.x *= inset;
    foot.z *= inset;
    const b = round(rim);
    // A broad sheared shoulder on one side and a narrow chip on
    // another. Let the chip wander between the bank and the crown.
    const chip = (offset: number) => THREE.MathUtils.smoothstep(Math.cos(angle + seed + offset), 0.82, 0.999);
    const scarp = THREE.MathUtils.smoothstep(Math.sin(angle - 0.37 * seed), 0.17, 0.94);
    const swell = 0.94 + 0.036 * wave - 0.095 * scarp - 0.136 * chip(0.35);
    b.x *= swell;
    b.z *= swell;
    b.y += 0.026 * wave - 0.056 * scarp - 0.041 * chip(0.35);
    const bank = root.clone().lerp(b, 0.079 + 0.048 * wave);
    const cut = 0.913 + 0.056 * Math.sin(angle * 6 + seed) - 0.1 * chip(0);
    bank.x *= cut;
    bank.z *= cut;
    bank.y += 0.038 * lip;
    const heel = foot.clone().lerp(bank, 0.62);
    const roundHeel = 1.07 + 0.086 * lip;
    heel.x *= roundHeel;
    heel.z *= roundHeel;
    const bevel = b.clone().lerp(centre, 0.21 + 0.073 * wave);
    bevel.y += 0.043 - 0.012 * scarp;
    const top = b.clone().lerp(centre, 0.66);
    top.y += 0.044 + 0.014 * lip - 0.033 * chip(0.5);
    return [down, foot, heel, bank, b, bevel, top];
  };
  const rings = 7;
  for (let i = 0; i < count; i++) {
    points.push(...section(i));
    const a = i * rings,
      b = ((i + 1) % count) * rings;
    for (let j = 0; j < rings - 1; j++) {
      faces.push(a + j, b + j, a + j + 1, b + j, b + j + 1, a + j + 1);
    }
    faces.push(a + rings - 1, b + rings - 1, count * rings);
  }
  points.push(centre);
  const g = new THREE.BufferGeometry().setFromPoints(points);
  g.setIndex(faces);
  g.computeVertexNormals();
  builder.add(g.toNonIndexed(), tone, stone);
}

// Barycentric positions on the tilted crown. The hem sinks into the stone.
const mat = (u: number, v: number, lift = -.005) => corners[4].map((a, i) =>
  a * (1 - u - v) + corners[5][i] * u + corners[6][i] * v + (i === 1 ? lift : 0));
const moss = facets([
  mat(.36, .29, .065), mat(.11, .08), mat(.58, .025), mat(.88, .08),
  mat(.44, .48), mat(.18, .78), mat(.05, .53), mat(.13, .29),
], 0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7, 0, 7, 1);

/** A loose block with the same twelve triangles, one ink ID and one
 * colour roll as a box. The optional moss replaces its own box. */
export function splitStone(builder: Builder, width: number, height: number, depth: number, tone: string,
  options: PieceOptions & { bedDepth?: number; sculpt?: boolean }, surface: 'bare' | 'quartz' | 'shelf' | 'moss' = 'bare'): void {
  const scale: [number, number, number] = [width, height, depth];
  // All planes share the same mineral coordinates. A negative roll
  // identifies a bedded crag even after the per-instance offset (0..8).
  const seed = options.bedDepth ? -16 + height + width * .41 : options.seed;
  const stone = { ...options, scale, kind: KIND.STONE, seed };
  const shape = surface === 'shelf' ? shelf : surface === 'quartz' ? split : bare;
  const crag = options.bedDepth
    ? bedded(shape, scale, options.rot ?? [0, 0, 0], options.bedDepth, surface === 'moss')
    : undefined;
  if (options.sculpt && crag) {
    sculptedStone(builder, stone, crag, tone);
    return;
  }
  const cut = crag ?? shape;
  const tint = (colour: string, t: number) => new THREE.Color(tone).lerp(new THREE.Color(colour), t).getStyle();
  const id = builder.add(cut.shoulder, tint('#626b6e', shape === shelf ? .6 : .32), stone);
  const wash = { ...stone, id, flat: true, seed: options.bedDepth ? seed : .37 };
  builder.add(cut.foot, tint('#394251', .54), wash);
  builder.add(cut.crown, shape === shelf ? tint(PAL.mossDeep, options.bedDepth ? .36 : .84) : tint('#cfb795', .28), wash);
  if (cut.quartz) builder.add(cut.quartz, shape === shelf ? '#b9aa84' : '#e2c6a2', wash);
  if (surface === 'moss') builder.add(crag?.cap ?? moss, PAL.moss, { ...stone, kind: KIND.PLAIN });
}

// The back triangle lies inside the cut. Only the three fractured faces show.
export const quarryFlake = facets([
  [-3.96, -.08, .04], [3.96, -.53, .04], [-1.8, -2.5, .04], [-.88, -.9, -.76],
], 0, 1, 3, 1, 2, 3, 2, 0, 3);
