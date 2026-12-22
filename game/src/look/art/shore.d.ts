import type { Builder, Triple } from '../b2/geo.js';

export function tuft(builder: Builder, point: Triple, scale: number, turn?: number): void;
export function crag(
  builder: Builder, point: Triple, width: number, height: number, depth: number, turn: number, tone: string,
  slope?: number, moss?: number, vein?: boolean,
): void;
