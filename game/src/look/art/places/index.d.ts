import type { BufferGeometry } from 'three';
import type { LandmarkKind } from '../../../data/index.ts';
export const places: Partial<Record<LandmarkKind, () => BufferGeometry>>;
