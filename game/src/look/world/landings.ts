/** Pigment and evidence of foot traffic are anchored at the actual
 * water entrance, in metres across and along the first stretch of path. */
import type { Vector4 } from 'three';
import { CLEARINGS } from './clearings.ts';

// Washed ledges on either side of Gull Rock's canoe landing.
// Both the colony and its ground cover use these world positions.
const cliff = CLEARINGS.find(p => p.id === 'silo_twins');
export const GULL_LEDGES = cliff ? [
  [.88, -5.68], [3.18, -3.56], [5.43, 2.95], [5.05, 5.17], [2.79, -6.62],
].map(([along, across]) => ({
  x: cliff.from.x + cliff.dx * along + cliff.dz * across,
  z: cliff.from.z + cliff.dz * along - cliff.dx * across,
})) : [];

const SIGN = { wolf_sand: 1, silo_twins: 2, truss_bridge: 3, heron_marsh: 4, otter_rock: 5, whistle_rock: 6 } as const;
const banks = CLEARINGS.map(p => {
  // The coarse mineral streaks collect to one side of the put-in.
  const stone = p.habitat === 'gravel' ? 1 : p.habitat === 'bare' || p.habitat === 'granite' ? .86
    : p.habitat === 'marsh' ? .31 : p.habitat === 'knoll' ? .2 : .48;
  const seed = p.id.split('').reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 0) / 997;
  return { p, stone, seed, tracks: SIGN[p.id as keyof typeof SIGN] ?? 0 };
});

/** The visible contact zone is smaller than the gap to the next
 * landing. Fade to ordinary terrain before switching brush strokes. */
export function landingInk(x: number, z: number, frame: Vector4, brush: Vector4): void {
  frame.set(0, 0, 0, 0);
  brush.set(0, 0, 0, 0);
  let closest = 72 ** 2;
  for (const { p, stone, seed, tracks } of banks) {
    const d = (x - p.from.x) ** 2 + (z - p.from.z) ** 2;
    if (d >= closest) continue;
    closest = d;
    frame.set(p.from.x, p.from.z, p.dx, p.dz);
    brush.set(stone, seed, tracks, Math.min(1, (72 - Math.sqrt(d)) / 18));
  }
}
