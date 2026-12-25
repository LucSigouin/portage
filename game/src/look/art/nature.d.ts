import type { Builder } from '../b2/geo.js';

type Tree = 'pine' | 'birch' | 'spruce';
export function treeScale(kind: Tree, variant: number | null): [number, number, number];
export function distantTree(builder: Builder, kind: Tree, variant: number | null, coarse?: boolean, forest?: boolean | 'island'): void;

export function pine(b: Builder, lod?: undefined, variant?: number, painted?: boolean): void;
export function birch(b: Builder): void;
