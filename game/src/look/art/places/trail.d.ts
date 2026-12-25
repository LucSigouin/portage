import type { Builder } from '../../b2/geo.js';
export function cairn(b: Builder, ground: (u: number, v: number) => number, seed: number, shade: (u: number, v: number, radius: number, strength: number) => void): void;
export function wayside(b: Builder, ground: (x: number, z: number) => number, stop: import('../../../sim/rest-stops.ts').RestStop, shade: (u: number, v: number, radius: number, strength: number) => void): void;
