import type { Mesh } from 'three';
import type { HullShape } from '../b2/canoe.js';
export function stowedCamp(
  shape: HullShape,
  count: number,
  layout: { crowded: boolean; seaChest: boolean; table: boolean; fishing: boolean },
): Mesh;
