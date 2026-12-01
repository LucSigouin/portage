/**
 * The Shallows' landmarks: First Fire's camp (lean-to, campfire, stump
 * bench), the birch grove, and the bedroll every camp has. (The hunt shack,
 * Odile's cabin and trees, the tool shed and the skids are in `wilds.ts`.)
 */
import type { LandmarkKind } from '../../data/index.ts';
import { KIND } from '../b2/detail.js';
import { birch } from '../b2/flora.js';
import type { Builder } from '../b2/geo.js';
import { PAL } from '../b2/palette.js';
import { seededRandom } from '../scatter.ts';
import { EMBER, PEN, TONE, siteOf } from './kit.ts';
import type { LandmarkBuilder } from './kit.ts';

/** A campfire's heart: a ring of stones, crossed logs, one ember. */
export function fireRing(builder: Builder): void {
  for (let index = 0; index < 9; index += 1) {
    const angle = (index / 9) * Math.PI * 2;
    builder.sphere(0.13 + (index % 3) * 0.02, index % 2 ? '#b3aaa0' : '#a59f9b', { pos: [Math.cos(angle) * 0.5, 0.06, Math.sin(angle) * 0.5], scale: [1.2, 0.7, 1], rot: [0, angle, 0], kind: KIND.STONE }, 6);
  }
  for (const [angle, tone] of [[0.3, PAL.woodDark], [1.5, PAL.bark], [2.6, PAL.woodDark]] as const) {
    builder.beam([Math.cos(angle) * 0.4, 0.06, Math.sin(angle) * 0.4], [-Math.cos(angle) * 0.22, 0.32, -Math.sin(angle) * 0.22], 0.055, tone, { kind: KIND.BARK }, 6);
  }
  builder.cone(0.14, 0.32, '#f0a04a', { pos: [0, 0.22, 0], ...EMBER }, 6);
}

/** How far the cottage's eaves stand above the ground, metres, and how much bigger than B2's the roof is drawn. */
const COTTAGE_EAVES = 1;
const COTTAGE_SCALE = 1.2;
/** How high the cottage's ridge stands over its ground as drawn (the world view sinks a landmark 0.1 m). */
export const COTTAGE_RIDGE = COTTAGE_EAVES + (2.305 + 0.1) * COTTAGE_SCALE - 0.1;


export const SHALLOWS: Partial<Record<LandmarkKind, LandmarkBuilder>> = {
  /** A pole lean-to under bark slabs and a patch of tarp, open to the north, with a bed of boughs inside. */
  lean_to: (builder, detail) => {
    const roofAt = (z: number): number => 1.95 - (z + 1.1) * 0.727;
    for (const side of [-1, 1]) {
      builder.beam([side * 1.55, -0.3, -1.1], [side * 1.55, 2.05, -1.1], 0.07, PAL.bark, { kind: KIND.BARK }, 6);
      if (detail) builder.beam([side * 1.55, 1.9, -1.1], [side * 1.75, 2.3, -1.2], 0.035, PAL.bark, { kind: KIND.BARK }, 5);
    }
    builder.beam([-1.9, 1.9, -1.1], [1.9, 1.93, -1.1], 0.06, PAL.woodDark, { kind: KIND.BARK }, 6);
    const slabs = [TONE.board, TONE.boardDark, '#927659', TONE.boardDark, TONE.board, '#7a614b'];
    slabs.forEach((tone, index) => {
      const x = -1.45 + index * 0.58;
      builder.plank([x, 1.98, -1.25], [x, 0.04, 1.55], 0.56, 0.05, tone, { kind: KIND.BARK });
    });
    builder.box(1.5, 0.03, 1.7, PAL.canvasSage, { pos: [-0.75, 1.22, 0.02], rot: [0.628, 0, 0], kind: KIND.CLOTH });
    if (!detail) return;
    // Spruce boughs laid over the foot of the roof, and stakes closing the sides.
    builder.box(3.5, 0.07, 0.9, PAL.pineDark, { pos: [0.1, 0.42, 1.12], rot: [0.628, 0, 0], kind: KIND.NEEDLE });
    builder.box(1.6, 0.07, 0.6, PAL.pine, { pos: [0.9, 0.86, 0.5], rot: [0.628, 0.05, 0], kind: KIND.NEEDLE });
    for (const side of [-1, 1]) for (let stake = 0; stake < 4; stake += 1) {
      const z = -0.6 + stake * 0.55;
      builder.beam([side * 1.6, -0.2, z], [side * 1.58, roofAt(z) - 0.04, z], 0.035, stake % 2 ? PAL.bark : PAL.woodDark, { kind: KIND.BARK }, 5);
    }
    for (const x of [-1, -0.5, 0, 0.5, 1]) builder.beam([x, 1.9, -1.1], [x, 0.03, 1.5], 0.03, PAL.bark, PEN, 4);
    // The bed: boughs, a blanket, a rolled coat for a pillow.
    builder.box(2.3, 0.14, 0.95, PAL.pineDark, { pos: [0, 0.07, 0.15], kind: KIND.NEEDLE });
    builder.box(1.9, 0.07, 0.8, PAL.rust, { pos: [0.1, 0.18, 0.15], rot: [0, 0.03, 0], kind: KIND.CLOTH });
    builder.cyl(0.11, 0.11, 0.55, PAL.cream, { pos: [-0.95, 0.24, 0.15], rot: [Math.PI / 2, 0, 0], kind: KIND.CLOTH }, 8);
    // A pack against the post, a paddle, a lantern on the ridge pole.
    builder.box(0.42, 0.52, 0.3, PAL.ochre, { pos: [1.2, 0.26, -0.7], rot: [0, 0.3, 0.08], kind: KIND.CLOTH });
    builder.box(0.44, 0.1, 0.32, PAL.woodDark, { pos: [1.2, 0.5, -0.7], rot: [0, 0.3, 0.08], kind: KIND.CLOTH });
    builder.beam([-1.85, 0, -1.45], [-1.66, 1.75, -1.2], 0.022, PAL.woodLight, { kind: KIND.WOOD }, 5);
    builder.box(0.16, 0.5, 0.03, PAL.woodLight, { pos: [-1.63, 1.98, -1.17], rot: [0.14, 0, -0.1], kind: KIND.WOOD });
    builder.beam([0.55, 1.88, -1.1], [0.55, 1.62, -1.1], 0.008, PAL.iron, PEN, 4);
    builder.cyl(0.07, 0.07, 0.16, PAL.glow, { pos: [0.55, 1.52, -1.1], glow: 0.7, flat: true, kind: KIND.PLAIN }, 7);
    builder.cone(0.1, 0.07, PAL.iron, { pos: [0.55, 1.635, -1.1], kind: KIND.METAL }, 7);
  },

  /** The fire: the ring, a pot on a tripod, split wood, a log to sit on. No smoke (Luc: "just remove it"). */
  campfire: (builder, detail) => {
    fireRing(builder);
    if (!detail) return;
    for (let leg = 0; leg < 3; leg += 1) {
      const angle = (leg / 3) * Math.PI * 2 + 0.5;
      builder.beam([Math.cos(angle) * 0.8, 0, Math.sin(angle) * 0.8], [Math.cos(angle) * 0.03, 1.55, Math.sin(angle) * 0.03], 0.025, PAL.woodDark, { kind: KIND.BARK }, 5);
    }
    builder.beam([0, 1.5, 0], [0, 0.95, 0], 0.008, PAL.iron, PEN, 4);
    builder.cyl(0.17, 0.13, 0.22, PAL.iron, { pos: [0, 0.83, 0], kind: KIND.METAL }, 9);
    builder.torus(0.17, 0.012, PAL.iron, { pos: [0, 0.95, 0], rot: [0, 0.4, 0], kind: KIND.METAL }, 8);
    const split = [PAL.woodLight, PAL.wood, '#c9a877', PAL.wood, PAL.woodLight];
    split.forEach((tone, index) => {
      const row = index < 3 ? 0 : 1;
      const x = 1.25 + (index - (row ? 3.5 : 1)) * 0.2;
      builder.beam([x, 0.09 + row * 0.17, -0.25], [x + 0.03, 0.09 + row * 0.17, 0.35], 0.09, tone, { r2: 0.085, kind: KIND.WOOD }, 6);
    });
    builder.beam([-1.35, 0.17, -0.7], [-0.95, 0.17, 0.95], 0.17, PAL.bark, { r2: 0.15, kind: KIND.BARK }, 8);
  },

  /** The workbench: a slab on two stumps with tools on it, and a chopping stump with the hatchet left in it. */
  stump_bench: (builder, detail) => {
    for (const x of [-0.7, 0.7]) builder.cyl(0.24, 0.3, 0.74, PAL.bark, { pos: [x, 0.37, 0], kind: KIND.BARK }, 9);
    builder.box(2, 0.1, 0.62, PAL.woodLight, { pos: [0, 0.79, 0], rot: [0, 0.02, 0], kind: KIND.WOOD });
    builder.cyl(0.36, 0.44, 0.5, PAL.bark, { pos: [1.75, 0.25, 0.5], kind: KIND.BARK }, 10);
    builder.cyl(0.35, 0.35, 0.03, PAL.woodLight, { pos: [1.75, 0.51, 0.5], kind: KIND.WOOD }, 10);
    if (!detail) return;
    builder.cyl(0.2, 0.2, 0.01, PAL.wood, { pos: [1.75, 0.53, 0.5], flat: true, kind: KIND.PLAIN }, 10);
    builder.beam([1.78, 0.56, 0.5], [2.05, 0.98, 0.56], 0.02, PAL.wood, { kind: KIND.WOOD }, 5);
    builder.box(0.05, 0.17, 0.11, PAL.iron, { pos: [1.8, 0.6, 0.5], rot: [0, 0, 0.55], kind: KIND.METAL });
    // On the bench: a mallet, a tin of nails, a coil of cord, a board being worked.
    builder.cyl(0.06, 0.06, 0.2, PAL.wood, { pos: [-0.55, 0.9, 0.05], rot: [0, 0.4, Math.PI / 2], kind: KIND.WOOD }, 7);
    builder.beam([-0.55, 0.9, 0.05], [-0.33, 0.87, 0.26], 0.016, PAL.woodDark, { kind: KIND.WOOD }, 5);
    builder.cyl(0.06, 0.06, 0.12, PAL.tin, { pos: [0.1, 0.9, -0.15], kind: KIND.METAL }, 8);
    builder.torus(0.11, 0.03, '#d9c79b', { pos: [0.62, 0.87, 0.08], rot: [Math.PI / 2, 0, 0], kind: KIND.ROPE }, 10);
    builder.box(0.9, 0.03, 0.14, PAL.wood, { pos: [-0.1, 0.86, 0.2], rot: [0, -0.3, 0], kind: KIND.WOOD });
    for (const [x, z] of [[0.3, 0.6], [-0.2, 0.75], [0.6, 0.85]]) builder.box(0.16, 0.012, 0.05, PAL.woodLight, { pos: [x, 0.01, z], rot: [0, x * 4, 0], flat: true, kind: KIND.PLAIN });
  },


  /** A stand of white birch on the crown of the islet, each on the rules' own ground, with one long down. */
  birch_grove: (builder, detail) => {
    const site = siteOf('birch_grove');
    const random = seededRandom(52);
    for (let index = 0; index < 11; index += 1) {
      const angle = (index / 11) * Math.PI * 2 + random();
      const reach = 1.6 + random() * 6.2;
      const x = Math.cos(angle) * reach;
      const z = Math.sin(angle) * reach;
      birch(builder, x, site.ground(x, z), z, 6.2 + random() * 2.6, random, !detail);
    }
    if (!detail) return;
    const lie = site.ground(2.5, -1) + 0.1;
    const id = builder.beam([0.4, lie, -2.4], [4.6, lie + 0.05, 0.6], 0.1, PAL.birch, { r2: 0.07, flat: true, kind: KIND.BIRCH }, 6);
    for (const share of [0.2, 0.45, 0.7]) builder.cyl(0.105, 0.105, 0.05, '#4c4741', { pos: [0.4 + 4.2 * share, lie + 0.02, -2.4 + 3 * share], rot: [0, -0.95, Math.PI / 2], id, flat: true, kind: KIND.PLAIN }, 6);
  },





  /** A survivor's bed: a ground sheet, a rolled blanket, boots and a mug beside it. */
  bedroll: (builder, detail) => {
    builder.box(0.85, 0.06, 1.9, PAL.slate, { pos: [0, 0.04, 0], rot: [0, 0.1, 0], kind: KIND.CLOTH });
    builder.box(0.78, 0.07, 1.1, PAL.rustLight, { pos: [0.03, 0.1, 0.32], rot: [0, 0.12, 0], kind: KIND.CLOTH });
    builder.cyl(0.14, 0.14, 0.76, PAL.cream, { pos: [0, 0.17, -0.74], rot: [0, 0.1, Math.PI / 2], kind: KIND.CLOTH }, 9);
    if (!detail) return;
    for (const x of [-0.2, 0.2]) builder.cyl(0.146, 0.146, 0.05, PAL.rust, { pos: [x, 0.17, -0.74 - x * 0.1], rot: [0, 0.1, Math.PI / 2], kind: KIND.PLAIN }, 9);
    for (const x of [0.62, 0.8]) {
      builder.box(0.11, 0.24, 0.13, PAL.bark, { pos: [x, 0.12, 0.7], rot: [0, 0.3, 0], kind: KIND.CLOTH });
      builder.box(0.11, 0.09, 0.2, PAL.bark, { pos: [x + 0.02, 0.045, 0.78], rot: [0, 0.3, 0], kind: KIND.CLOTH });
    }
    builder.cyl(0.05, 0.045, 0.1, PAL.tin, { pos: [0.66, 0.05, -0.2], kind: KIND.METAL }, 8);
  },
};
