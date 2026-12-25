import type { Builder, Triple } from '../b2/geo.js';

type Profile = [number, number, number, number, number?, number?];
type Wash = string | ((height: number, point: Triple, along: number) => string | Triple);
type Sampler = (side: number, station: number, angle: number, relief?: number) => Triple;
export function plumage(builder: Builder, rows: Profile[], wash: Wash, options?: {
  contour?: boolean; vertical?: boolean; id?: number; sides?: number; steps?: number; soft?: boolean;
}): Sampler;
export function tint(dark: string, light: string): (amount: number) => Triple;
export function vane(builder: Builder, skin: Sampler, side: number, rows: Triple[], colour: string, id: number, relief?: number): void;
export function birdEye(builder: Builder, point: Triple, side: number, radius: number, id: number, iris: string, turn?: number): void;
export function bill(builder: Builder, rows: [number,number,number,number,number][], upper: string, lower: string, gape: string, id?: number): void;
