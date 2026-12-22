/** For the small work on a piece (studs, leaves, lashings and twine), a
 * handful of sides is plenty. Keep the larger surfaces round. Reducing the
 * number of faces here keeps all the individual painted details, and never
 * consumes a different number of random choices or ink ids. */
import * as THREE from 'three';
import { Builder } from '../b2/geo.js';
import type { PieceOptions, Triple } from '../b2/geo.js';

const beads = new Map<number, THREE.BufferGeometry>();

export class Brush extends Builder {
  override sphere(r: number, colour: string, options: PieceOptions = {}, sides = 10): number {
    const s = options.scale ?? 1;
    const dim: Triple = typeof s === 'number' ? [s * r, s * r, s * r] : [s[0] * r, s[1] * r, s[2] * r];
    const size = Math.max(...dim);
    const n = Math.min(sides, size < 0.011 ? 5 : size < 0.035 ? 7 : size < 0.092 ? 9 : size < 0.2 ? 16 : 20);
    let bead = beads.get(n);
    if (!bead) {
      bead = new THREE.SphereGeometry(1, n, Math.max(3, Math.round(n * 0.58))).toNonIndexed();
      beads.set(n, bead);
    }
    return this.add(bead, colour, { ...options, scale: dim });
  }

  override beam(a: Triple, c: Triple, r: number, colour: string, options: PieceOptions = {}, sides = 6): number {
    const size = Math.max(r, options.r2 ?? 0);
    return super.beam(a, c, r, colour, options, Math.min(sides, size < 0.017 ? 4 : size < 0.05 ? 6 : 10));
  }

  override tube(points: Triple[], r: number, colour: string, options: PieceOptions = {}, sides = 6): number {
    const segments = options.steps ?? points.length * 4;
    const steps = Math.min(segments, Math.max(4, Math.ceil(segments * (r < 0.016 ? 0.62 : 0.82)), points.length - 1));
    return super.tube(points, r, colour, { ...options, steps }, Math.min(sides, r < 0.015 ? 4 : 6));
  }

  override torus(r: number, tube: number, colour: string, options: PieceOptions = {}, sides = 14): number {
    return super.torus(r, tube, colour, options, Math.min(sides, r < 0.036 ? 8 : r < 0.12 ? 12 : 18), tube < 0.04 ? 4 : 5);
  }
}
