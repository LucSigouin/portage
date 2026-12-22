import * as THREE from 'three';
import { KIND } from '../b2/detail.js';
import type { Builder, PieceOptions } from '../b2/geo.js';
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
const foot = facets(corners, 3, 2, 1, 1, 0, 3, 0, 1, 5, 1, 2, 6, 2, 3, 7, 3, 0, 4);
const shoulder = facets(corners, 5, 4, 0, 6, 5, 1, 7, 6, 2, 4, 7, 3, 6, 7, 4);
const crown = facets(corners, 4, 5, 6);

// On a slab the back slopes straight to the ground. Spend the two saved
// triangles on a quartz seam, pinched to a point at either end of the fold.
function slab(top: number[][]) {
  const points = [
    [-.5, -.45, .23], [.16, -.5, .5], [.5, -.41, -.21], [-.11, -.48, -.5], ...top,
  ];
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

const bare = { foot, shoulder, crown, quartz: null };
const split = slab([[-.335, .11, -.22], [-.12, .48, .28], [.32, .27, .05]]);
// A low, lichen-covered shelf at the foot of the taller fractures.
const shelf = slab([[-.35, -.02, -.25], [-.14, .18, .31], [.32, .09, .05]]);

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
  options: PieceOptions, surface: 'bare' | 'quartz' | 'shelf' | 'moss' = 'bare'): void {
  const scale: [number, number, number] = [width, height, depth];
  const stone = { ...options, scale, kind: KIND.STONE };
  const shape = surface === 'shelf' ? shelf : surface === 'quartz' ? split : bare;
  const tint = (colour: string, t: number) => new THREE.Color(tone).lerp(new THREE.Color(colour), t).getStyle();
  const id = builder.add(shape.shoulder, tint('#626b6e', shape === shelf ? .6 : .32), stone);
  const wash = { ...stone, id, flat: true, seed: .37 };
  builder.add(shape.foot, tint('#394251', .54), wash);
  builder.add(shape.crown, shape === shelf ? tint(PAL.mossDeep, .84) : tint('#cfb795', .28), wash);
  if (shape.quartz) builder.add(shape.quartz, shape === shelf ? '#b9aa84' : '#e2c6a2', wash);
  if (surface === 'moss') builder.add(moss, PAL.moss, { ...stone, kind: KIND.PLAIN });
}

// The back triangle lies inside the cut. Only the three fractured faces show.
export const quarryFlake = facets([
  [-3.96, -.08, .04], [3.96, -.53, .04], [-1.8, -2.5, .04], [-.88, -.9, -.76],
], 0, 1, 3, 1, 2, 3, 2, 0, 3);
