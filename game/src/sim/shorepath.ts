/** The little walk between a player and the canoe. Most trips are a clear line.
 * When a player wades round the wrong side, find a way round the bow or stern.
 * The caller still walks it through the normal collision and slope tests. */
import { TUNING } from '../data/tuning.ts';
import { distanceToHull } from './interact.ts';
import { bodyBlocked, campBlocks } from './solids.ts';
import type { GameState, Vector3 } from './types.ts';
import { groundHeight } from './world.ts';

export type ShorePoint = Pick<Vector3, 'x' | 'z'>;
interface Cell extends ShorePoint { i: number; j: number; previous?: Cell }
const NEIGHBOURS = [[1, 0], [0, 1], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const GRID = 0.25;
const distance = (a: ShorePoint, b: ShorePoint): number => Math.hypot(a.x - b.x, a.z - b.z);

export function shorePath(state: GameState, start: ShorePoint, goal: ShorePoint): ShorePoint[] {
  const free = (x: number, z: number): boolean =>
    distanceToHull(state, x, z) >= 0.69 && groundHeight(x, z) > -TUNING.foot.wadeDepth &&
    !bodyBlocked(x, z, TUNING.foot.bodyRadius + 0.07) && !campBlocks(state, x, z);
  const clear = (from: ShorePoint, to: ShorePoint): boolean => {
    const steps = Math.ceil(distance(from, to) / 0.12);
    for (let i = 1; i <= steps; i++) {
      if (!free(from.x + (to.x - from.x) * i / steps, from.z + (to.z - from.z) * i / steps)) return false;
    }
    return true;
  };
  if (!free(goal.x, goal.z) || distanceToHull(state, goal.x, goal.z) > 7.4) return [];
  if (clear(start, goal)) return [goal];

  // Bounded to the patch of ground around the hull. Breadcrumbs that can be walked past
  // without changing direction are discarded, so a straight stride stays straight.
  const cells: Cell[] = [{ x: start.x, z: start.z, i: 0, j: 0 }];
  const visited = new Set([0]);
  for (let at = 0; at < cells.length; at++) {
    const here = cells[at];
    if (distance(here, goal) < 0.56 && clear(here, goal)) {
      const points = [goal];
      for (let a = here; a.previous; a = a.previous) {
        if (!clear(a.previous, points[0])) points.unshift({ x: a.x, z: a.z });
      }
      return points;
    }
    for (const [di, dj] of NEIGHBOURS) {
      const i = here.i + di, j = here.j + dj;
      const key = i * 256 + j;
      if (visited.has(key)) continue;
      visited.add(key);
      const x = start.x + GRID * i, z = start.z + GRID * j;
      if (distanceToHull(state, x, z) <= 7.4 && free(x, z)) cells.push({ x, z, i, j, previous: here });
    }
  }
  return [];
}
