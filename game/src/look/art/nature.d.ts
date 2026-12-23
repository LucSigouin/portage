import type { Builder } from '../b2/geo.js';

type Tree = 'pine' | 'birch' | 'spruce';
export function treeScale(kind: Tree, variant: number | null): [number, number, number];
export function distantTree(builder: Builder, kind: Tree, variant: number | null, coarse?: boolean): void;

export function pine(b: Builder): void;
export function birch(b: Builder): void;
