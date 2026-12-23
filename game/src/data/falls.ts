import type { LakePoint, LakePortage } from './lakes.ts';
import { LAKE_SPOTS } from './lakespots.ts';
import { GATE_CARRY } from './gate.ts';

// Metres on the north bank of the Draw. Both beaches are still in Whitecap's chop.
export const DRAW_CARRY: LakePortage = {
  id: 'draw-falls', kind: 'portage', from: 'c-waist', to: 'c-waist',
  path: [{ x: -420, z: 26.6 }, { x: -420, z: 9 }, { x: -399, z: -5 },
    { x: -376, z: -9 }, { x: -352, z: -24 }, { x: -325, z: -20 },
    { x: -310, z: -11 }, { x: -310, z: 6.2 }],
};
export const MAIN_CARRIES = [GATE_CARRY, DRAW_CARRY];
const fishhook = LAKE_SPOTS.c.portages.find(link => link.id === 'c-p3')!;

// Looking upstream from the lower pool, +along points into the falls,
// +across to the right. The map is rotated, with east at the bottom.
export const FALLS = [
  { name: 'Draw Falls', x: -358, z: 50, angle: Math.PI / 6, span: 43, height: 6.8, carry: DRAW_CARRY },
  { name: 'Fishhook Falls', x: 495, z: -93, angle: 0, span: 16, height: 5, carry: fishhook },
].map(f => ({ ...f, cos: Math.cos(f.angle), sin: Math.sin(f.angle) }));
export type Falls = typeof FALLS[number];

export function fallsPoint(f: Falls, along: number, across = 0): LakePoint {
  return { x: f.x + along * f.cos + across * f.sin, z: f.z - along * f.sin + across * f.cos };
}

export function fallsCoordinates(f: Falls, p: LakePoint) {
  const x = p.x - f.x, z = p.z - f.z;
  return { along: x * f.cos - z * f.sin, across: x * f.sin + z * f.cos };
}

// Both cascades spill over impassable rock shelves. Extend into dry ground
// at the ends so a shallow-draft hull can't slip round the last boulder.
const SHELF = 13;

export function fallsAt(x: number, z: number, radius = 0): Falls | undefined {
  for (const f of FALLS) {
    if (Math.abs(x - f.x) > f.span + SHELF + 2 * radius || Math.abs(z - f.z) > f.span + SHELF + 2 * radius) continue;
    const { along, across } = fallsCoordinates(f, { x, z });
    if (Math.abs(along) <= SHELF + radius && Math.abs(across) <= f.span + radius) return f;
  }
  return undefined;
}

export function fallsBlock(x: number, z: number, radius = 0): boolean {
  return fallsAt(x, z, radius) !== undefined;
}

export function fallsBed(x: number, z: number): number {
  // Continue the submerged slope to the lake bottom. Ending it at the
  // visible rock would create a step between samples on the 4 m grid.
  const f = fallsAt(x, z, 32);
  if (!f) return -Infinity;
  const { along, across } = fallsCoordinates(f, { x, z });
  return Math.min(1.2 - .14 * Math.abs(along), .3 + .18 * (f.span - Math.abs(across)));
}
