import type { LandmarkKind } from '../data/index.ts';
import { LANDMARK_SUNK } from '../look/world/kit.ts';
import { Pen } from './art/kit.ts';
import { bedroll, bench, drying, fire } from './art/camp.ts';
import { orchard, reeds, leaning, struck, snags, blaze } from './art/woods.ts';

// Only the near geometry changes. The original bearings and far silhouettes
// still belong to the island table. The orchard samples its own ground.
const drawings: Partial<Record<LandmarkKind, (b: Pen) => void>> = {
  bedroll, stump_bench: bench, drying_rack: drying, campfire: fire,
  orchard_rows: orchard, reed_bed: reeds, leaning_pine: leaning,
  struck_pine: struck, burn_snags: b => snags(b, true), blaze,
};
export function betaLandmark(kind: LandmarkKind) {
  const draw = drawings[kind];
  if (!draw) return;
  const pen = new Pen(1984);
  draw(pen);
  if (kind === 'campfire') pen.cone(.075, .16, '#f0a04a', {pos: [0,.43,0], glow: 1, flat: true}, 7);
  const geometry = pen.geometry();
  if (kind === 'campfire') geometry.scale(1, .89, 1);
  if (kind !== 'orchard_rows') geometry.translate(0, LANDMARK_SUNK - .012, 0);
  // Match the old tree's skyline when the distance switch takes over.
  if (kind === 'struck_pine') geometry.scale(1, .84, 1);
  if (kind === 'leaning_pine') geometry.scale(1, .9, 1);
  return geometry;
}
