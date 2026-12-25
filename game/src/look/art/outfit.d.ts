import type { FinishId } from '../../data/finishes.ts';
import type { Builder } from '../b2/geo.js';
import type { Hull } from '../canoe/kit.ts';

export function mast(b: Builder, hull: Hull, z?: number): void;
export function rigSail(b: Builder, furled: boolean, finish?: FinishId): void;
export function bowLight(b: Builder, mount: number, deck: number, lit: boolean): void;
export function awning(b: Builder, hull: Hull, fore: number, aft: number, top: number, finish?: FinishId): void;
export function radio(b: Builder, x: number, y: number, z: number): void;
export function pennant(b: Builder, x: number, y: number, z: number, finish?: FinishId): void;
export function float(b: Builder, x: number): void;
export function chest(b: Builder, metal: boolean): void;
export function freight(b: Builder): void;
