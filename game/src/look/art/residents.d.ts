import type { Mesh } from 'three';
import type { NpcId } from '../../data/index.ts';

export const people: Record<Exclude<NpcId, 'tom'>, () => Mesh>;
export function tom(): Mesh;
export const gear: { bag(): Mesh; shelter(): Mesh; fishing(spent: boolean): Mesh };
