import type { Mesh } from 'three';
import { KIND } from './b2/detail.js';

/** Sample the actual upper surface, including the stones and the roots
 * laid across the carry. The game still uses its surveyed ground heights.
 * The meshes are non-indexed and already in world space. */
export function trailFloor(meshes: readonly Mesh[]) {
  const key = (x: number, z: number) => Math.floor(x) * 16384 + Math.floor(z);
  const cells = new Map<number, number[]>();
  const positions = meshes.map((mesh) => mesh.geometry.getAttribute('position'));
  meshes.forEach((mesh, m) => {
    const p = positions[m],
      info = mesh.geometry.getAttribute('aInfo');
    for (let i = 0; i < p.count; i += 3) {
      const kind = info.getZ(i);
      if (kind !== KIND.SOIL && kind !== KIND.BARK && kind !== KIND.STONE) continue;
      const x = p.getX(i),
        u = p.getX(i + 1),
        v = p.getX(i + 2);
      const z = p.getZ(i),
        a = p.getZ(i + 1),
        b = p.getZ(i + 2);
      for (let xx = Math.floor(Math.min(x, u, v)); xx <= Math.max(x, u, v); xx++) {
        for (let zz = Math.floor(Math.min(z, a, b)); zz <= Math.max(z, a, b); zz++) {
          const id = key(xx, zz);
          let cell = cells.get(id);
          if (!cell) cells.set(id, (cell = []));
          cell.push(m, i);
        }
      }
    }
  });
  return (x: number, z: number, ground: number): number => {
    const cell = cells.get(key(x, z));
    if (!cell) return ground;
    let floor = ground;
    for (let j = 0; j < cell.length; j += 2) {
      const p = positions[cell[j]],
        i = cell[j + 1];
      const ax = p.getX(i),
        az = p.getZ(i);
      const bx = p.getX(i + 1) - ax,
        bz = p.getZ(i + 1) - az;
      const cx = p.getX(i + 2) - ax,
        cz = p.getZ(i + 2) - az;
      const det = bx * cz - bz * cx;
      if (Math.abs(det) < 1e-10) continue;
      const b = ((x - ax) * cz - (z - az) * cx) / det;
      if (b < 0 || b > 1) continue;
      const c = (bx * (z - az) - bz * (x - ax)) / det;
      if (c < 0 || b + c > 1) continue;
      const y = (1 - b - c) * p.getY(i) + b * p.getY(i + 1) + c * p.getY(i + 2);
      // Ignore scenery above ankle height, such as the canoe rest.
      if (y > floor && y <= ground + 0.18) floor = y;
    }
    return floor;
  };
}
