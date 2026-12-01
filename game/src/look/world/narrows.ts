/**
 * The Narrows' landmark: the fire tower at Tower Landing.
 * (The prospector's pit and the Cairn are in `wilds.ts`.)
 */
import type { LandmarkKind } from '../../data/index.ts';
import { KIND } from '../b2/detail.js';
import { PAL } from '../b2/palette.js';
import { PEN, TONE, lattice, pane } from './kit.ts';
import type { LandmarkBuilder } from './kit.ts';

export const NARROWS: Partial<Record<LandmarkKind, LandmarkBuilder>> = {
  /** The lookout: a steel lattice tower with stairs up through it, a white cab with glass all round, a red roof. */
  fire_tower: (builder, detail) => {
    const steel = '#66727a';
    const height = 22;
    lattice(builder, height, 2.3, 1.25, detail ? 8 : 4, steel, 0.1);
    for (const sideX of [-1, 1]) for (const sideZ of [-1, 1]) builder.box(0.9, 1, 0.9, TONE.concrete, { pos: [sideX * 2.3, 0, sideZ * 2.3], kind: KIND.STONE });
    builder.box(3.8, 0.16, 3.8, PAL.wood, { pos: [0, height + 0.08, 0], kind: KIND.WOOD });
    builder.box(2.7, 2.3, 2.7, TONE.whitewash, { pos: [0, height + 1.3, 0], kind: KIND.SIDING, seed: 0.35 });
    builder.cone(2.5, 1.4, PAL.rust, { pos: [0, height + 3.15, 0], rot: [0, Math.PI / 4, 0], kind: KIND.SHINGLE }, 4);
    for (const [x, z, turn] of [[0, -1.37, Math.PI], [0, 1.37, 0], [-1.37, 0, -Math.PI / 2], [1.37, 0, Math.PI / 2]] as const) {
      pane(builder, [x, height + 1.55, z], 2.1, 0.95, turn, { frame: detail ? TONE.trim : null, bars: false });
    }
    builder.beam([0, height + 3.8, 0], [0, height + 4.5, 0], 0.03, PAL.iron, PEN, 4);
    if (!detail) return;
    for (let flight = 0; flight < 8; flight += 1) {
      const side = flight % 2 ? 1 : -1;
      const low = (flight / 8) * height;
      const high = ((flight + 1) / 8) * height;
      const reach = (y: number): number => (2.3 + (1.25 - 2.3) * (y / height)) * 0.82;
      builder.plank([-side * reach(low), low, -reach(low) * 0.5], [side * reach(high), high, -reach(high) * 0.5], 0.55, 0.05, PAL.woodLight, PEN);
    }
    for (const sideX of [-1, 1]) for (const sideZ of [-1, 1]) builder.beam([sideX * 1.85, height, sideZ * 1.85], [sideX * 1.85, height + 1.05, sideZ * 1.85], 0.03, steel, PEN, 4);
    for (const [fromX, fromZ, toX, toZ] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
      builder.beam([fromX * 1.85, height + 1.05, fromZ * 1.85], [toX * 1.85, height + 1.05, toZ * 1.85], 0.025, steel, PEN, 4);
      builder.beam([fromX * 1.85, height + 0.55, fromZ * 1.85], [toX * 1.85, height + 0.55, toZ * 1.85], 0.018, steel, PEN, 4);
    }
    builder.box(0.9, 0.6, 0.05, PAL.cream, { pos: [0, 2.6, -2.2], rot: [0.05, 0, 0], kind: KIND.PAINT });
    builder.stencil('TOWER 9', [0.4, 2.5, -2.24], [-1, 0, 0], [0, 1, 0], 0.16, PAL.rustDark);
  },




};
