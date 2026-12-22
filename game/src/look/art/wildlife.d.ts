import type { PartSpec } from '../animals/rig.ts';

type Part = (name: string, parent: string | null, pivot: PartSpec['pivot'], draw: PartSpec['draw']) => void;
type Animal = (part: Part) => void;
export const loon: Animal, loonChick: Animal, heron: Animal, jay: Animal, gull: Animal, raven: Animal, beaver: Animal, otter: Animal;
