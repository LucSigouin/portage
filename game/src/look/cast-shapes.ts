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
  id?: number;
  sides?: number;
  open?: boolean;
  kind?: MaterialKind;
  bend?: (point: THREE.Vector3, across: number, ahead: number, row: number) => void;
};

/** Sew rings together with shared normals across the last seam. Separate end caps keep the edge crisp. */
export function loft(b: Builder, colour: string, sections: Section[], cut: Cut = {}): number {
  const n = cut.sides ?? 16;
  const positions: number[] = [];
  const index: number[] = [];
  const point = new THREE.Vector3();
  sections.forEach(([y, width, depth, z = 0, x = 0], row) => {
    for (let i = 0; i < n; i++) {
      const a = 2 * Math.PI * i / n;
      const s = Math.sin(a), c = Math.cos(a);
      point.set(x + s * width, y, z + c * depth);
      cut.bend?.(point, s, c, row);
      positions.push(point.x, point.y, point.z);
      if (row > 0) {
        const left = (row - 1) * n + i, right = (row - 1) * n + (i + 1) % n;
        index.push(left, right, left + n, left + n, right, right + n);
      }
    }
  });
  for (const row of cut.open ? [] : [0, sections.length - 1]) {
    const first = positions.length / 3;
    positions.push(...positions.slice(row * n * 3, (row + 1) * n * 3));
    for (let i = 1; i < n - 1; i++) {
      if (row === 0) index.push(first, first + i + 1, first + i);
      else index.push(first, first + i, first + i + 1);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return b.add(shape, colour, { id: cut.id, glow: cut.glow, kind: cut.kind ?? KIND.CLOTH, flat: true, axis: 1 });
}

export function oval(b: Builder, colour: string, pos: Triple, scale: Triple, id?: number, rot?: Triple, sides = 8): number {
  return b.sphere(1, colour, { pos, scale, id, rot, flat: true, kind: KIND.PLAIN }, sides);
}

/** A narrow brush mark in the same ink group as the surface underneath it. */
export function line(b: Builder, colour: string, points: Triple[], radius: number, id: number): void {
  b.tube(points, radius, colour, { id, steps: Math.max(4, points.length * 2), kind: KIND.PLAIN, flat: true }, 5);
}

/** A cut strip on a coat or the two edges of a loose scarf. Give both edges in the same order. */
function panel(b: Builder, colour: string | ((row: number) => string), edges: [Triple, Triple][], id: number): void {
  b.grid(edges.map(row => row.map(p => new THREE.Vector3(...p))), typeof colour === 'string' ? () => colour : colour, () => id, { kind: KIND.CLOTH });
}

/** A belt or placket that stays the same width on a sloping surface. */
export function ribbon(b: Builder, colour: string | ((row: number) => string), path: Triple[], width: number, id: number): void {
  const edges = path.map(([x, y, z], i): [Triple, Triple] => {
    const a = path[Math.max(0, i - 1)], c = path[Math.min(path.length - 1, i + 1)];
    const dx = c[0] - a[0], dy = c[1] - a[1];
    const k = 0.5 * width / Math.hypot(dx, dy);
    return [[x + dy * k, y - dx * k, z], [x - dy * k, y + dx * k, z]];
  });
  panel(b, colour, edges, id);
}
