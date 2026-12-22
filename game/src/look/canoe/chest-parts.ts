/**
 * The three chests: more room for cargo, each dearer than the last.
 *
 * Inside the hull there is no room left: the crew, the cargo rack, the mast and the map table have it all. So
 * the first two stand on the outrigger decks, each in the gap between that deck's two stations, and the third
 * lies across the thwart of the long hull, the only hull with room between its two kneelers.
 *
 * They are told apart by what they are made of, which is what shows from astern: honey-coloured planks, tin
 * with a curved lid and leather bands, blue paint bound in iron.
 */
import * as THREE from 'three';
import { chest } from '../art/outfit.js';
import {
  BOLT, BRASS, IRON, KIND, PAL, ROPE, SOOT, STEEL,
  hullOf, line, only, partBuilder,
} from './kit.ts';
import type { AttachmentBuilder } from './kit.ts';

/** The plank chest: length athwart, depth fore and aft, height of its sides. */
export const PLANK_CHEST = { length: 0.56, depth: 0.36, height: 0.26 };
/** The tin trunk: width athwart, length fore and aft, height of its sides, and how high its lid rounds over them. */
export const TIN_TRUNK = { width: 0.36, length: 0.4, height: 0.2, crown: 0.1 };
/** The sea chest: length athwart, depth fore and aft, height of its sides, and how far aft of the thwart its own bearer lies. */
export const SEA_CHEST = { length: 0.72, depth: 0.28, height: 0.2, bearer: 0.21 };
/** Where the hull's own thwart is, along the hull (b2/canoe.js lays it a hand forward of the middle). */
const THWART = -0.1;

/** The deck drawings use the same brass and straps, fitted between
 * stations. Both sit directly on the deck, above the crossing spars. */
export const plankChestPart: AttachmentBuilder = (context) => {
  const b = partBuilder(context, 131);
  const [x, y, z] = context.mount;
  const { length, depth, height } = PLANK_CHEST;
  b.root!.multiply(new THREE.Matrix4().makeScale(length / .856, height / .373, depth / .623).setPosition(x, y, z));
  chest(b, false);
  for (const rise of [.12, .24]) for (const sign of [-1,1]) {
    b.box(.827,.007,.005, '#9a5328', { pos: [0,rise,sign*.293],kind:KIND.WOOD });
  }
  return only(b.mesh());
};

export const tinTrunkPart: AttachmentBuilder = (context) => {
  const b = partBuilder(context, 133);
  const [x, y, z] = context.mount;
  const { width, length, height, crown } = TIN_TRUNK;
  b.root!.multiply(new THREE.Matrix4().makeRotationY(Math.PI/2).setPosition(x, y, z))
    .scale(new THREE.Vector3(length / .856, height / .373, width / .795));
  chest(b, true);
  // A pressed lid with raised ribs sits under the two leather straps.
  const arch = crown * .373 / height;
  for (const [along, span] of [[0,.851],[-.323,.066],[.323,.066]]) {
    const radius = along ? .319 : .305;
    b.cyl(radius,radius,span,along ? '#68412d' : '#8d9596', {
      pos: [along,.392,0], rot: [0,0,Math.PI/2],scale:[arch/radius,1,1],kind: KIND.METAL,
    }, 16);
  }
  return only(b.mesh());
};

/**
 * The sea chest, across the thwart of the long hull: painted blue, bound with two iron straps, a brass lock,
 * rope handles, her name on the lid. Its forward half rests on the hull's own thwart and its aft half on a
 * bearer it brings with it, so nothing stands on the floor, where the cargo rack keeps its stack.
 */
export const seaChestPart: AttachmentBuilder = (context) => {
  const b = partBuilder(context, 137);
  const hull = hullOf(context);
  const [, , z] = context.mount;
  const { length, depth, height } = SEA_CHEST;
  const rail = hull.gunwale(THWART);
  const [fore, aft] = [z - depth / 2, z + depth / 2];
  const bearer = THWART + SEA_CHEST.bearer;
  // the bearer: a second thwart let in between the rails, and four chocks to sit the chest level on the two
  b.box(hull.halfBeam(bearer) * 2 - 0.03, 0.024, 0.06, PAL.wood, { pos: [0, rail - 0.017, bearer], kind: KIND.WOOD, axis: 0 });
  for (const side of [-1, 1]) {
    b.bolt(side * (hull.halfBeam(bearer) - 0.05), rail - 0.004, bearer, BOLT, 0.014);
    for (const under of [THWART, bearer]) b.box(0.07, 0.018, 0.055, PAL.woodDark, { pos: [side * 0.26, rail + 0.004, under] });
  }
  const base = rail + 0.013;
  const top = base + height;
  b.box(length + 0.02, 0.035, depth + 0.02, PAL.woodDark, { pos: [0, base + 0.0175, z] });
  b.box(length, height, depth, PAL.barrelBlue, { pos: [0, base + height / 2, z], kind: KIND.PAINT, axis: 0 });
  const lid = top + 0.0225;
  const lidTop = top + 0.045;
  b.box(length + 0.03, 0.045, depth + 0.03, '#476579', { pos: [0, lid, z], kind: KIND.PAINT, axis: 0 });
  b.box(length + 0.034, 0.008, depth + 0.034, PAL.cream, { pos: [0, top + 0.004, z], kind: KIND.PAINT, axis: 0 });
  // two iron straps, over the lid and down both faces, bolted
  for (const side of [-1, 1]) {
    const at = side * 0.23;
    b.box(0.04, 0.008, depth + 0.044, IRON, { pos: [at, lidTop + 0.004, z], kind: KIND.METAL });
    for (const [end, out] of [[fore, -1], [aft, 1]] as const) {
      b.box(0.04, height + 0.04, 0.008, IRON, { pos: [at, base + height / 2 + 0.024, end + out * 0.019], kind: KIND.METAL });
      for (const rise of [0.05, 0.13]) b.tack(at, base + rise, end + out * 0.024, 0.008, STEEL);
    }
    for (const end of [-0.08, 0.08]) b.tack(at, lidTop + 0.009, z + end, 0.008, STEEL);
    // an iron corner at each end of the foot
    for (const end of [fore, aft]) b.box(0.035, 0.07, 0.035, IRON, { pos: [side * (length / 2), base + 0.035, end], kind: KIND.METAL });
  }
  // the lock on the aft face: a brass plate, the keyhole, the hasp down from the lid
  b.box(0.08, 0.085, 0.008, BRASS, { pos: [0, top - 0.06, aft + 0.004], kind: KIND.METAL });
  b.box(0.014, 0.026, 0.006, SOOT, { pos: [0, top - 0.068, aft + 0.008], flat: true, kind: KIND.PLAIN });
  b.box(0.03, 0.07, 0.008, IRON, { pos: [0, top + 0.002, aft + 0.02], kind: KIND.METAL });
  for (const side of [-1, 1]) b.tack(side * 0.028, top - 0.028, aft + 0.009, 0.006, BOLT);
  // a rope handle at each end, rove through a wooden cleat
  for (const side of [-1, 1]) {
    const end = side * (length / 2);
    b.box(0.022, 0.05, 0.13, PAL.woodDark, { pos: [end + side * 0.011, base + 0.13, z] });
    for (const hole of [-0.045, 0.045]) b.tack(end + side * 0.024, base + 0.13, z + hole, 0.008, BOLT);
    line(b, [[end + side * 0.02, base + 0.12, z - 0.045], [end + side * 0.034, base + 0.075, z - 0.03], [end + side * 0.036, base + 0.06, z], [end + side * 0.034, base + 0.075, z + 0.03], [end + side * 0.02, base + 0.12, z + 0.045]], 0.01);
  }
  // her name on the lid, read from astern, and a heaving line coiled beside it
  b.stencil('OTTER', [-0.135, lidTop + 0.004, z + 0.035], [1, 0, 0], [0, 0, -1], 0.07, PAL.cream);
  for (let turn = 0; turn < 2; turn += 1) b.torus(0.045 - turn * 0.013, 0.011, ROPE, { pos: [0.305, lidTop + 0.012 + turn * 0.012, z], rot: [Math.PI / 2, 0, 0.3 * turn], kind: KIND.ROPE }, 12);
  return only(b.mesh());
};
