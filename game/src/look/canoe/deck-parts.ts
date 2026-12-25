/**
 * The outrigger decks and the starboard planter.
 *
 * The layout comes from the crew. Paddles and arms sweep the water beside
 * every seat, so each spar crosses a gunwale in a gap between two paddlers,
 * and the deck starts a paddle's width out from the hull: a well of open
 * water runs between hull and deck.
 */
import { float as outriggerFloat } from '../art/outfit.js';
import { seatTransformForHull } from '../../sim/index.ts';
import {
  BAMBOO, BERRY, BOLT, IRON, KIND, PAL, ROPE, hullOf, lashing, only, partBuilder,
} from './kit.ts';
import type { AttachmentBuilder, AttachmentContext } from './kit.ts';

/**
 * The deck: how far it runs fore and aft of the mount, the well between hull and deck, the nearest its inner edge
 * comes to the centreline, and the float's share of the outer edge.
 */
export const DECK = { height: 0.35, halfLength: 1.0, well: 0.31, inner: 0.835, kerb: 0.28 };

/**
 * Where a deck's inner edge is, out from the centreline. A paddle's width out from the hull, and never nearer than
 * `DECK.inner`: a kneeler's paddle laid across the gunwales has to lie between the two decks, on the narrow hull too.
 */
export const deckInner = (halfBeam: number): number => Math.max(halfBeam + DECK.well, DECK.inner);

/** Where an outrigger's aft spar crosses the gunwale: between the aft kneeler's back and the stern paddler's reach. */
function aftSpar(hullTier: number): number {
  const seat = (number: number): number => seatTransformForHull(hullTier, number).position[2];
  // Tuck the lashing under the chart strip, clear of the aft kneeler's elbow.
  if (hullTier === 2) return 0.925;
  return (seat(2) + 0.22 + seat(0) - 0.77) / 2;
}

/** How far a deck runs along the hull, in canoe space: its forward edge, and its aft one, which reaches the aft spar. */
export function deckSpan(hullTier: number): { forward: number; aft: number } {
  return { forward: -DECK.halfLength, aft: Math.max(DECK.halfLength, aftSpar(hullTier) + 0.07) };
}

/** Where an outrigger's two spars cross the gunwale: each in a gap between two paddlers. */
export function sparStations(context: AttachmentContext, side: -1 | 1): { forward: number; aft: number } {
  const hull = hullOf(context);
  // The forward one crosses the whole hull beside the thwart; port's and starboard's lie side by side.
  const forward = (hull.seat(3) + 0.22 + hull.seat(2) - 0.63) / 2 - 0.045 + side * 0.055;
  return { forward, aft: aftSpar(context.hullTier) };
}

/** Both sides' spars along the hull, in canoe space: the forward pair's two places (port's and starboard's), and the aft one. */
export function sparsAlong(hullTier: number): number[] {
  const seat = (number: number): number => seatTransformForHull(hullTier, number).position[2];
  const forward = (seat(3) + 0.22 + seat(2) - 0.63) / 2 - 0.045;
  return [forward - 0.055, forward + 0.055, aftSpar(hullTier)];
}

export function outriggerPart(side: -1 | 1): AttachmentBuilder {
  return (context) => {
    const b = partBuilder(context, side < 0 ? 101 : 117);
    const hull = hullOf(context);
    const floatX = Math.abs(context.mount[0]);
    const deckY = DECK.height;
    const sparY = deckY - 0.08;
    const inner = deckInner(context.halfBeam);
    const outer = floatX - DECK.kerb;
    const { forward, aft } = sparStations(context, side);
    const floatY = 0.02;
    const floatRadius = 0.197;

    // the two spars, lashed down where they cross the rail
    const crossing = (z: number, railSide: number): void => {
      const x = railSide * hull.halfBeam(z);
      b.box(0.11, 0.08, 0.15, PAL.wood, { pos: [x, hull.gunwale(z) + 0.005, z] });
      lashing(b, x, sparY, z, 0.064);
      b.bolt(x, sparY + 0.05, z, BOLT, 0.022);
    };
    b.beam([-side * (hull.halfBeam(forward) + 0.08), sparY, forward], [side * (floatX + 0.14), sparY, forward], 0.045, PAL.woodDark, {}, 7);
    crossing(forward, 1);
    crossing(forward, -1);
    b.beam([side * (hull.halfBeam(aft) - 0.05), sparY, aft], [side * (floatX + 0.14), sparY, aft], 0.045, PAL.woodDark, {}, 7);
    crossing(aft, side);
    for (const z of [forward, aft]) {
      // a post down to the float, cross-lashed, and a strop round the float
      b.beam([side * floatX, sparY, z], [side * floatX, floatY + floatRadius * 0.5, z], 0.036, PAL.woodDark, {}, 6);
      for (const turn of [-1, 1]) b.beam([side * floatX - 0.06, sparY - 0.07, z + turn * 0.045], [side * floatX + 0.06, sparY + 0.07, z - turn * 0.045], 0.012, ROPE, { id: 0.71, kind: KIND.ROPE }, 5);
      b.torus(floatRadius + 0.028, 0.017, ROPE, { pos: [side * floatX, floatY, z], id: 0.71, kind: KIND.ROPE }, 12);
    }

    // two stringers ride on the spars and carry the deck planks, which run athwart
    const end = deckSpan(context.hullTier).aft;
    for (const x of [inner + 0.035, outer - 0.035]) b.beam([side * x, sparY, -DECK.halfLength], [side * x, sparY, end], 0.034, PAL.wood, {}, 6);
    const tones = ['#c48341', '#d79b55', '#d79b55'];
    const count = 10;
    const pitch = (DECK.halfLength * 2) / count;
    for (let plank = 0; plank < count; plank += 1) {
      const z = -DECK.halfLength + (plank + 0.5) * pitch;
      const x0 = inner - 0.02 - b.rand() * 0.03;
      const x1 = outer + 0.01;
      b.box(x1 - x0, 0.035, pitch - 0.012, tones[plank % tones.length], {
        pos: [side * ((x0 + x1) / 2), deckY - 0.0175, z], rot: [0, (b.rand() - 0.5) * 0.012, 0], kind: KIND.WOOD, axis: 0,
      });
      for (const x of [inner + 0.035, outer - 0.035]) for (const offset of [-0.05, 0.05]) b.tack(side * x, deckY + 0.002, z + offset, 0.009);
    }
    b.box(0.05, 0.085, DECK.halfLength * 2 + 0.04, '#bf422c', { pos: [side * (outer + 0.035), deckY - 0.012, 0] });
    for (const z of [-0.8, -0.27, 0.27, 0.8]) b.bolt(side * (outer + 0.035), deckY + 0.034, z, BOLT, 0.018);

    outriggerFloat(b, side * floatX);
    return only(b.mesh());
  };
}

/** A station's own frame: its centre on the deck, the deck's height, and which way is outboard. */
function station(context: AttachmentContext): { x: number; y: number; z: number; out: number } {
  const [x, y, z] = context.mount;
  return { x, y, z, out: Math.sign(x) || 1 };
}

/** The planter: a box of earth with berry canes, root tops and a bean frame, and the can to water it. */
export const planterPart: AttachmentBuilder = (context) => {
  const b = partBuilder(context, 109);
  const { x, y, z, out } = station(context);
  const greens = [PAL.sage, '#7d9a72', PAL.moss, PAL.sageDeep];
  const tone = '#96714b';
  const [width, depth, height] = [0.46, 0.72, 0.22];
  for (const sideX of [-1, 1]) b.box(0.03, height, depth, tone, { pos: [x + sideX * (width / 2 - 0.015), y + height / 2, z], kind: KIND.WOOD, axis: 2 });
  for (const sideZ of [-1, 1]) b.box(width, height, 0.03, '#a17d55', { pos: [x, y + height / 2, z + sideZ * (depth / 2 - 0.015)], kind: KIND.WOOD, axis: 0 });
  b.box(width - 0.06, 0.03, depth - 0.06, '#5d4b3f', { pos: [x, y + height - 0.03, z], flat: true, kind: KIND.SOIL });
  for (const sideX of [-1, 1]) for (const sideZ of [-1, 1]) {
    b.box(0.05, height * 0.7, 0.05, IRON, { pos: [x + sideX * (width / 2), y + height * 0.4, z + sideZ * (depth / 2)], kind: KIND.METAL });
    b.bolt(x + sideX * (width / 2 + 0.028), y + height * 0.5, z + sideZ * (depth / 2), BOLT, 0.014, 'x');
  }
  const soil = y + height - 0.015;
  // berry canes at the forward end
  for (let cane = 0; cane < 3; cane += 1) {
    const [cx, cz] = [x + (cane - 1) * 0.12, z - 0.24 + (cane % 2) * 0.07];
    b.sphere(0.1, greens[cane], { pos: [cx, soil + 0.13, cz], scale: [1, 1.15, 1], kind: KIND.LEAF }, 7);
    b.sphere(0.075, greens[(cane + 1) % 4], { pos: [cx + 0.02, soil + 0.27, cz + 0.02], kind: KIND.LEAF }, 7);
    for (const [ox, oy, oz] of [[0.085, 0.12, 0.04], [-0.07, 0.2, -0.05], [0.05, 0.3, -0.05], [-0.03, 0.09, 0.09]]) {
      b.sphere(0.03, BERRY, { pos: [cx + ox, soil + oy, cz + oz], flat: true }, 6);
    }
  }
  // a row of root tops amidships, two roots showing their shoulders
  for (let top = 0; top < 6; top += 1) {
    const [cx, cz] = [x - 0.15 + top * 0.06, z + 0.02 + (top % 2) * 0.05];
    b.cone(0.04, 0.17 + (top % 3) * 0.03, greens[(top + 1) % 4], { pos: [cx, soil + 0.09, cz], kind: KIND.LEAF }, 6);
  }
  for (const root of [-0.09, 0.09]) b.sphere(0.03, PAL.ochre, { pos: [x + root, soil + 0.012, z + 0.1], flat: true }, 6);
  // a bean frame at the aft end: three canes tied at the top, a vine up them
  const apex: [number, number, number] = [x, soil + 0.72, z + 0.24];
  for (const [fx, fz] of [[-0.13, 0.15], [0.13, 0.15], [0, 0.32]]) b.beam([x + fx, soil, z + fz], apex, 0.009, BAMBOO, {}, 4);
  b.torus(0.02, 0.007, ROPE, { pos: apex, rot: [Math.PI / 2, 0, 0], id: 0.71, kind: KIND.ROPE }, 7);
  for (let leaf = 0; leaf < 5; leaf += 1) {
    const rise = 0.1 + leaf * 0.12;
    const swing = leaf * 2.1;
    const reach = 0.1 * (1 - rise / 0.8);
    b.sphere(0.055, greens[leaf % 4], { pos: [x + Math.cos(swing) * reach, soil + rise, z + 0.22 + Math.sin(swing) * reach], scale: [1, 0.8, 1], kind: KIND.LEAF }, 6);
  }
  // the watering can, on the deck at the inboard corner
  const can: [number, number, number] = [x - out * 0.14, y + 0.07, z + depth / 2 + 0.11];
  b.cyl(0.06, 0.065, 0.14, PAL.tin, { pos: can, kind: KIND.METAL }, 8);
  b.beam([can[0], can[1] + 0.02, can[2]], [can[0] + out * 0.16, can[1] + 0.1, can[2]], 0.014, PAL.tin, { kind: KIND.METAL }, 5);
  b.torus(0.045, 0.008, IRON, { pos: [can[0], can[1] + 0.09, can[2]], rot: [0, 0, 0], kind: KIND.METAL }, 8);
  return only(b.mesh());
};
