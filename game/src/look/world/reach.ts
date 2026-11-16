/**
 * The Reach's landmarks: Tink's forge and the marsh's reed beds.
 * (The bell post, the cook shack and the jammer are in `wilds.ts`.)
 */
import type { LandmarkKind } from '../../data/index.ts';
import { KIND } from '../b2/detail.js';
import { PAL } from '../b2/palette.js';
import { seededRandom } from '../scatter.ts';
import { EMBER, PEN, TONE } from './kit.ts';
import type { LandmarkBuilder } from './kit.ts';

export const REACH: Partial<Record<LandmarkKind, LandmarkBuilder>> = {



  /** Tink's forge: a stone hearth and its stack under a tin roof on four posts, bellows, the anvil on its block, a quench barrel. */
  forge_hearth: (builder, detail) => {
    for (const [x, z, height] of [[-1.7, -1.5, 2.5], [1.7, -1.5, 2.5], [-1.7, 1.5, 2.1], [1.7, 1.5, 2.1]]) {
      builder.beam([x, -0.3, z], [x, height, z], 0.07, PAL.woodDark, { kind: KIND.BARK }, 6);
    }
    builder.box(4, 0.06, 3.7, PAL.tin, { pos: [0, 2.36, 0], rot: [-0.133, 0, 0], kind: KIND.METAL, axis: 2 });
    builder.box(1.6, 0.85, 1.1, '#a59f9b', { pos: [0, 0.42, 0.9], kind: KIND.STONE });
    builder.box(0.62, 3.6, 0.62, '#9c9692', { pos: [0, 2.4, 1.15], kind: KIND.STONE });
    builder.box(0.78, 0.12, 0.78, '#8d8886', { pos: [0, 4.25, 1.15], kind: KIND.STONE });
    builder.box(1.2, 0.1, 0.7, '#3a3c45', { pos: [0, 0.88, 0.8], kind: KIND.METAL });
    builder.box(0.55, 0.08, 0.4, '#f0a04a', { pos: [0, 0.95, 0.8], ...EMBER });
    // The anvil on its block.
    builder.cyl(0.26, 0.3, 0.55, PAL.bark, { pos: [0.1, 0.27, -0.6], kind: KIND.BARK }, 8);
    builder.box(0.55, 0.17, 0.22, PAL.iron, { pos: [0.1, 0.64, -0.6], kind: KIND.METAL });
    builder.cone(0.1, 0.34, PAL.iron, { pos: [0.52, 0.65, -0.6], rot: [0, 0, -Math.PI / 2], kind: KIND.METAL }, 6);
    if (!detail) return;
    builder.box(0.3, 0.1, 0.16, PAL.iron, { pos: [0.1, 0.53, -0.6], kind: KIND.METAL });
    // Bellows, a quench barrel, tongs and a hammer on the rail, bar stock against a post.
    builder.box(0.9, 0.12, 0.6, TONE.board, { pos: [-1.15, 0.95, 0.85], rot: [0, 0, 0.12], kind: KIND.WOOD });
    builder.box(0.9, 0.12, 0.6, TONE.boardDark, { pos: [-1.15, 0.72, 0.85], rot: [0, 0, -0.1], kind: KIND.WOOD });
    builder.box(0.8, 0.14, 0.5, '#5d4b42', { pos: [-1.2, 0.83, 0.85], flat: true, kind: KIND.CLOTH });
    builder.beam([-0.72, 0.84, 0.85], [-0.3, 0.9, 0.82], 0.04, PAL.iron, { r2: 0.02, kind: KIND.METAL }, 5);
    builder.cyl(0.33, 0.29, 0.75, PAL.wood, { pos: [1.2, 0.37, 0.2], kind: KIND.WOOD }, 10);
    for (const y of [0.18, 0.6]) builder.cyl(0.335, 0.335, 0.05, PAL.iron, { pos: [1.2, y, 0.2], kind: KIND.METAL }, 10);
    builder.cyl(0.29, 0.29, 0.02, '#86a5b3', { pos: [1.2, 0.72, 0.2], flat: true, kind: KIND.PLAIN }, 10);
    builder.beam([-1.7, 1.3, -1.5], [1.7, 1.3, -1.5], 0.03, PAL.woodDark, { kind: KIND.WOOD }, 5);
    for (const x of [-1, -0.75]) builder.beam([x, 1.3, -1.52], [x + 0.04, 0.65, -1.52], 0.012, PAL.iron, PEN, 4);
    builder.beam([-0.3, 1.3, -1.52], [-0.3, 0.85, -1.52], 0.014, PAL.wood, PEN, 4);
    builder.box(0.16, 0.1, 0.08, PAL.iron, { pos: [-0.3, 0.83, -1.52], kind: KIND.METAL });
    for (const lean of [0, 0.08, 0.16]) builder.beam([1.5 + lean, 0, -1.2 + lean], [1.72, 2, -1.45], 0.016, PAL.rust, PEN, 4);
  },

  /** A bed of cattails: tall blades and brown heads, thick enough to hide a heron. */
  reed_bed: (builder, detail) => {
    const random = seededRandom(61);
    const blades = detail ? 150 : 50;
    for (let index = 0; index < blades; index += 1) {
      const angle = random() * Math.PI * 2;
      const reach = Math.sqrt(random());
      const x = Math.cos(angle) * reach * 5.4;
      const z = Math.sin(angle) * reach * 3.8;
      const height = 1.3 + random() * 1.1;
      builder.cone(detail ? 0.05 : 0.08, height + 0.4, index % 3 ? TONE.reed : TONE.reedPale, {
        pos: [x, height * 0.5 - 0.4, z], rot: [0.28 * (random() - 0.5), 0, 0.28 * (random() - 0.5) - 0.08], id: PEN.id, glow: 0.45, flat: true, kind: KIND.PLAIN,
      }, 4);
      if (index % 3 === 0) builder.cyl(0.05, 0.05, 0.26, TONE.cattail, { pos: [x - 0.03, height * 0.9, z], id: PEN.id, glow: 0.3, flat: true, kind: KIND.PLAIN }, 5);
    }
  },
};
