// Shared modelling helpers. Units are metres, local +Y is up and +Z faces the reader.
import * as T from 'three';
import { Brush as Builder } from './brush.ts';
import { nextId, rng } from '../b2/geo.js';
import { PAL as P } from '../b2/palette.js';
import { KIND as K } from '../b2/detail.js';
import { loft, oval, line, ribbon } from '../cast-shapes.ts';
export { T, P, K, Builder, nextId, rng, loft, oval, line, ribbon };

export const sides = [-1, 1];
export const half = Math.PI / 2;
export const tau = Math.PI * 2;
export const ink = '#312d35',
  chocolate = '#553435',
  leather = '#8f4829',
  gold = '#e6ad47',
  straw = '#efc779';
export const linen = '#f9e8c0',
  dark = '#273c3c',
  red = '#bf422c';
export const plain = { kind: K.PLAIN, flat: true };
export const cloth = { kind: K.CLOTH, flat: true };
export const metal = { kind: K.METAL };

export function model(seed, draw) {
  const b = new Builder(seed);
  draw(b);
  return b.mesh();
}
export function pointBetween(a, b, t) {
  return a.map((v, i) => v + (b[i] - v) * t);
}
/** @returns {[number,number,number]} */
export function shift(p, x = 0, y = 0, z = 0) {
  return [p[0] + x, p[1] + y, p[2] + z];
}
export function twig(b, a, c, r, r2, tone, options = {}, n = 8) {
  return b.beam(a, c, r, tone, { ...plain, r2, ...options }, n);
}
/** @param {import('../b2/detail.js').MaterialKind} [kind] */
export function rod(b, pts, r, tone, id, kind = K.PLAIN, steps = 10, n = 5) {
  return b.tube(pts, r, tone, { flat: true, kind, steps, id }, n);
}
/** @param {import('../b2/detail.js').MaterialKind} [kind] */
export function disc(b, p, r, depth, tone, id, rot = [half, 0, 0], kind = K.PLAIN, n = 12) {
  return b.cyl(r, r, depth, tone, { pos: p, rot, kind, flat: true, id }, n);
}
/** @param {import('../b2/detail.js').MaterialKind} [kind] */
export function ring(b, p, r, width, tone, id, rot = [0, 0, 0], scale = [1, 1, 1], kind = K.PLAIN, n = 18) {
  return b.torus(r, width, tone, { pos: p, rot, scale, flat: true, id, kind }, n);
}
export function stud(b, p, r, id, tone = gold) {
  oval(b, tone, p, [r, r, 0.56 * r], id, undefined, 7);
  if (r > 0.014) oval(b, linen, shift(p, -r * 0.24, r * 0.23, r * 0.51), [0.29 * r, 0.21 * r, 0.08 * r], id, undefined, 5);
}
export function moved(b, pos, rot, draw) {
  const old = b.root;
  const local = new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot));
  local.setPosition(pos[0], pos[1], pos[2]);
  b.root = old ? old.clone().multiply(local) : local;
  try {
    draw();
  } finally {
    b.root = old;
  }
}
// A lightly creased sheet between two seams, double-sided in Portage's ink material.
/** @param {import('../b2/detail.js').MaterialKind} [kind] */
export function sheet(b, rows, col, id, kind = K.CLOTH) {
  const pts = rows.map((row) => row.map((v) => new T.Vector3(...v)));
  b.grid(pts, typeof col === 'function' ? col : () => col, () => id, { kind });
}
export function sweep(b, rows, col, id, kind = K.CLOTH, resolution = 14) {
  sheet(
    b,
    rows.map(([y, rx, rz, arc, z = 0, dx = 0]) =>
      Array.from({ length: resolution + 1 }, (_, n) => {
        const a = arc * ((n * 2) / resolution - 1);
        return [dx + rx * Math.sin(a), y, z + rz * Math.cos(a)];
      }),
    ),
    col,
    id,
    kind,
  );
}
// Tapered ellipse drawn about a free axis, used for little leaves, feathers and fabric folds.
export function leaf(b, a, c, width, tone, id, thick = width * 0.32) {
  const from = new T.Vector3(...a),
    to = new T.Vector3(...c);
  const axis = to.clone().sub(from);
  const rot = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.clone().normalize()));
  oval(b, tone, pointBetween(a, c, 0.5), [width, axis.length() * 0.55, thick], id, [rot.x, rot.y, rot.z], 7);
}
export function apple(b, p, r, tone = red) {
  const id = oval(b, tone, p, [r, r * 0.96, r], undefined, undefined, 10);
  twig(b, shift(p, 0, r * 0.83), shift(p, r * 0.2, r * 1.4), 0.005, 0.004, chocolate, { id }, 4);
  leaf(b, shift(p, 0, r), shift(p, -r * 0.93, 1.37 * r, 0.012), r * 0.26, '#618342', id);
  oval(b, '#ffbf7d', shift(p, -0.33 * r, 0.36 * r, 0.86 * r), [r * 0.13, r * 0.2, r * 0.04], id, [0, -0.36, -0.4], 6);
}
