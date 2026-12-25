import { HULL_TIERS } from '../data/canoe.ts';
import { TUNING } from '../data/tuning.ts';
import { restCircles } from './rest-stops.ts';
import type { CanoeState } from './types.ts';

let stops: ReturnType<typeof restCircles> | undefined;

/**
 * The carried hull and the people under it, as a capsule with the hull's length and beam.
 * Work from the proposed leader pose, since the canoe on a guest's last snapshot can be
 * several steps behind. As in portageLayout the leader stands forward only with a crew.
 */
export function carryBlocked(canoe: CanoeState, x: number, z: number, heading: number): boolean {
  const { length, beam } = HULL_TIERS[canoe.hullTier].dimensions;
  const radius = beam / 2;
  const half = length / 2 - radius;
  const lead = canoe.portagedBy.length > 1 ? TUNING.portage.leadOffset : 0;
  const fx = Math.sin(heading),
    fz = -Math.cos(heading);
  const cx = x - fx * lead,
    cz = z - fz * lead;
  stops ??= restCircles();
  for (const c of stops) {
    const dx = c.x - cx,
      dz = c.z - cz;
    const reach = radius + c.radius;
    if (Math.abs(dx) > half + reach || Math.abs(dz) > half + reach) continue;
    const at = Math.max(-half, Math.min(half, dx * fx + dz * fz));
    if ((dx - at * fx) ** 2 + (dz - at * fz) ** 2 < reach * reach) return true;
  }
  return false;
}
