/** Cut the cast's clothes around the rig. Local +z is the front, y is height from the hip.
 * A whole garment shares an ink id, so folds and embroidery don't pick up black halos on zoom. */
import * as THREE from 'three';
import { KIND } from './b2/detail.js';
import type { MaterialKind } from './b2/detail.js';
import type { Builder, Triple } from './b2/geo.js';

export const SIDES = [-1, 1] as const;
export const SEAM = '#493834';
export const HIDE = '#8c5030';
export const GOLD = '#efb64f';
export const LINEN = '#f6e6be';
export const SLATE = '#354353';

/** An elliptical section, from hem to collar. Centres can shift independently, e.g. for a bent toque. */
type Section = [height: number, halfWidth: number, depth: number, z?: number, x?: number];
type Cut = {
  glow?: number;
  /** Integer part selects a garment pattern, fraction varies its fibres. */
  seed?: number;
  id?: number;
  sides?: number;
  open?: boolean | 'end';
  kind?: MaterialKind;
  bend?: (point: THREE.Vector3, across: number, ahead: number, row: number) => void;
};

/** Sew rings together with shared normals across the last seam. Separate end caps keep the edge crisp. */
export function loft(b: Builder, colour: string, sections: Section[], cut: Cut = {}): number {
  const n = cut.sides ?? 24;
  const positions: number[] = [];
  const index: number[] = [];
  const point = new THREE.Vector3();
  // Each column of knitting follows its own meridian over the slouch.
  // The band and crown both start at their lower edge.
  const yarn: number[] | undefined = cut.kind === KIND.KNIT ? [] : undefined;
  sections.forEach(([y, width, depth, z = 0, x = 0], row) => {
    for (let i = 0; i < n; i++) {
      const a = 2 * Math.PI * i / n;
      const s = Math.sin(a), c = Math.cos(a);
      point.set(x + s * width, y, z + c * depth);
      cut.bend?.(point, s, c, row);
      if (yarn) {
        const prev = positions.length - 3 * n;
        const run = row ? yarn[prev + 1] + Math.hypot(point.x - positions[prev], point.y - positions[prev + 1], point.z - positions[prev + 2]) : y;
        yarn.push(s * width, run, c * width);
      }
      positions.push(point.x, point.y, point.z);
      if (row > 0) {
        const left = (row - 1) * n + i, right = (row - 1) * n + (i + 1) % n;
        index.push(left, right, left + n, left + n, right, right + n);
      }
    }
  });
  for (const row of cut.open === 'end' ? [0] : cut.open ? [] : [0, sections.length - 1]) {
    const first = positions.length / 3;
    if (yarn) yarn.push(...yarn.slice(row * n * 3, (row + 1) * n * 3));
    positions.push(...positions.slice(row * n * 3, (row + 1) * n * 3));
    for (let i = 1; i < n - 1; i++) {
      if (row === 0) index.push(first, first + i + 1, first + i);
      else index.push(first, first + i, first + i + 1);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (yarn) shape.setAttribute('tex', new THREE.Float32BufferAttribute(yarn, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return b.add(shape, colour, { id: cut.id, seed: cut.seed, glow: cut.glow, kind: cut.kind ?? KIND.CLOTH, flat: true, axis: 1 });
}

export function oval(b: Builder, colour: string, pos: Triple, scale: Triple, id?: number, rot?: Triple, sides = 10): number {
  return b.sphere(1, colour, { pos, scale, id, rot, flat: true, kind: KIND.PLAIN }, sides);
}

/** A narrow brush mark in the same ink group as the surface underneath it. */
export function line(b: Builder, colour: string, points: Triple[], radius: number, id: number): void {
  b.tube(points, radius, colour, { id, steps: Math.max(4, points.length * 2), kind: KIND.PLAIN, flat: true }, 5);
}

/** A belt or placket that stays the same width on a sloping surface. */
export function ribbon(b: Builder, colour: string | readonly string[], path: Triple[], width: number, id: number): void {
  const woven = typeof colour !== 'string';
  const edges = path.map(([x, y, z], i): [Triple, Triple] => {
    const a = path[Math.max(0, i - 1)], c = path[Math.min(path.length - 1, i + 1)];
    const dx = c[0] - a[0], dy = c[1] - a[1];
    const k = 0.5 * width / Math.hypot(dx, dy);
    return [[x + dy * k, y - dx * k, z], [x - dy * k, y + dx * k, z]];
  });
  // Measure warp along a bending scarf from the fringe to the shoulder.
  const along = new Array<number>(path.length).fill(0);
  if (woven) for (let i = path.length - 2; i >= 0; i--) {
    const [x, y, z] = path[i], next = path[i + 1];
    along[i] = along[i + 1] + Math.hypot(x - next[0], y - next[1], z - next[2]);
  }
  // Roll a pair of folds into each hanging tail, easing out before
  // the fringe so the cut edge stays attached to the tassels.
  const strips = woven ? 3 : 1;
  const points = edges.map(([a, c], row) => {
    const left = new THREE.Vector3(...a), right = new THREE.Vector3(...c);
    if (!woven) return [left, right];
    const ridge = left.clone().lerp(right, .36), hollow = left.clone().lerp(right, .67);
    const gather = Math.min(1, along[row] / .083);
    ridge.z -= .01 * gather;
    hollow.z += .003 * gather;
    return [left, ridge, hollow, right];
  });
  const start = b.c.length;
  b.grid(points, row => woven ? colour[row] : colour, () => id, {
    kind: woven ? KIND.SASH : KIND.CLOTH,
    tex: woven ? (row, side) => [(side / strips - .5) * width, along[row], width, 0] : undefined,
  });
  // Dye each row of the scarf uniformly across the folds. The grid's
  // usual per-cell variation would leave checks in the knitting.
  if (woven) {
    const dye = new THREE.Color();
    for (let row = 0; row < colour.length; row++) {
      dye.set(colour[row]);
      for (let i = 0; i < 6 * strips; i++) dye.toArray(b.c, start + (row * 6 * strips + i) * 3);
    }
  }
}
