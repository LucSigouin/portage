/**
 * The tall pieces and the ones at the two ends: mast and sail, rudder,
 * lantern mast, winch, radio, rain catcher, flag and figurehead.
 *
 * Cloth moves, slowly, on the look's one clock. Nothing else here moves,
 * and nothing glows in pulses: a lamp is lit or it is not.
 */
import * as THREE from 'three';
import { GU } from '../b2/palette.js';
import { mast, rigSail, bowLight, radio, pennant } from '../art/outfit.js';
import {
  BAMBOO, BOLT, IRON, KIND, LOON, PAL, ROPE, STEEL, THIN, WATER,
  hullOf, line, mountSpace, only, partBuilder, rig,
} from './kit.ts';
import type { AttachmentBuilder, AttachmentPiece, Triple } from './kit.ts';

/** Wind moves the cloth and both faces of its painted motif together. The
 * envelope vanishes on all four edges, so the rings stay on the spars.
 * Precompute both harmonics once. A frame needs only two sine values. */
function fillSail(mesh: THREE.Mesh, mount: Triple): (time: number) => void {
  const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
  const rest = new Float32Array(pos.count);
  const sway = new Float32Array(pos.count);
  pos.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const y = pos.getY(i) + mount[1];
    const v = (y - 1.859 - .087 * z) / (1.518 + .431 * z);
    const u = (z - .092) / (2.463 - .889 * v);
    rest[i] = pos.getX(i);
    if (u > 0 && u < 1 && v > 0 && v < 1) sway[i] = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
  }
  return (time) => {
    const breath = .023 * Math.sin(time * .84) + .007 * Math.sin(time * 1.83);
    for (let i = 0; i < pos.count; i++) pos.setX(i, rest[i] + sway[i] * breath);
    pos.needsUpdate = true;
  };
}

/** A lug sail with a painted sunset, or a roll tied to the boom. */
export const mastSailPart: AttachmentBuilder = (context) => {
  const b = partBuilder(context, 102), up = partBuilder(context, 122), down = partBuilder(context, 123);
  // Step the mast aft of the forward kneeler on the shorter ribbed hull.
  // The forestay still lands at the bow.
  const offset = context.hullTier === 2 ? 0.32 : 0;
  mast(b, hullOf(context), context.mount[2] + offset);
  rigSail(up, false, context.finish);
  rigSail(down, true, context.finish);
  const raised = new THREE.Group(), lowered = down.mesh();
  const sail = up.mesh();
  const fill = fillSail(sail, context.mount);
  const group = new THREE.Group();
  raised.add(sail);
  if (offset) {
    sail.geometry.translate(0, 0, offset);
    lowered.geometry.translate(0, 0, offset);
  }
  group.add(b.mesh(), raised, lowered);
  lowered.visible = false;
  return {
    object: group,
    update: (canoe, time) => {
      raised.visible = canoe.sailRaised;
      lowered.visible = !canoe.sailRaised;
      if (canoe.sailRaised) fill(time);
    },
  };
};

/** The rudder: a blade hung on the stern post, a yoke on its head, and two lines forward to the stern seat. */
export const rudderPart: AttachmentBuilder = (context) => {
  const b = partBuilder(context, 103);
  const hull = hullOf(context);
  const y = context.mount[1];
  const post = hull.stern + 0.05;
  const headY = hull.gunwale(hull.stern) + 0.2;
  b.beam([0, headY, post], [0, y - 0.42, post], 0.03, PAL.woodDark, {}, 6);
  b.box(0.036, 0.9, 0.38, PAL.rust, { pos: [0, y + 0.02, post + 0.2], kind: KIND.PAINT, axis: 1 });
  b.box(0.042, 0.085, 0.385, PAL.cream, { pos: [0, y + 0.3, post + 0.2], kind: KIND.PAINT });
  for (const rise of [0.42, 0.14, -0.14, -0.36]) for (const offset of [0.08, 0.3]) b.tack(0.022, y + rise, post + offset, 0.01);
  b.box(0.046, 0.04, 0.3, IRON, { pos: [0, y - 0.2, post + 0.15], kind: KIND.METAL });
  for (const strap of [y + 0.2, y + 0.5]) {
    b.box(0.066, 0.045, 0.2, IRON, { pos: [0, strap, post - 0.07], kind: KIND.METAL });
    for (const side of [-1, 1]) b.bolt(side * 0.036, strap, post - 0.12, BOLT, 0.016, 'x');
  }
  // the yoke, and the lines that work it
  b.box(0.42, 0.035, 0.055, PAL.woodLight, { pos: [0, headY - 0.03, post], kind: KIND.WOOD, axis: 0 });
  b.cyl(0.04, 0.04, 0.05, IRON, { pos: [0, headY, post], kind: KIND.METAL }, 7);
  const cleat = hull.seat(0) + 0.33;
  for (const side of [-1, 1]) {
    const end: Triple = [side * 0.19, headY - 0.03, post];
    const made: Triple = [side * (hull.halfBeam(cleat) + 0.005), hull.gunwale(cleat) + 0.06, cleat];
    b.torus(0.018, 0.006, IRON, { pos: end, rot: [Math.PI / 2, 0, 0], id: THIN, kind: KIND.PLAIN }, 7);
    line(b, [end, [(end[0] + made[0]) / 2, (end[1] + made[1]) / 2 - 0.04, (end[2] + made[2]) / 2], made], 0.007);
    b.box(0.03, 0.03, 0.1, PAL.woodDark, { pos: [made[0], made[1] - 0.02, made[2]] });
  }
  return only(b.mesh());
};

/** The lantern mast: a pole through the bow deck, an iron crook, and a jar lamp under a tin cap. Lit or dark by the canoe's own state. */
export const lanternMastPart: AttachmentBuilder = (context) => {
  const z = context.mount[2];
  const deck = hullOf(context).gunwale(z) + .025;
  const drawn = (lit: boolean) => {
    const b = partBuilder(context, 105);
    bowLight(b, z, deck, lit);
    return b.mesh();
  };
  const lit = drawn(true), dark = drawn(false);
  const group = new THREE.Group();
  group.add(lit, dark);
  lit.visible = false;
  return {
    object: group,
    lamp: [.061, deck + .865, z - .417],
    update: (canoe) => {
      lit.visible = canoe.lanternLit;
      dark.visible = !canoe.lanternLit;
    },
  };
};

/** The winch: a samson post on the bow deck, a jib out over the starboard bow, a drum of cable with a crank, and a sea chest on the hook. */
export const winchPart: AttachmentBuilder = (context) => {
  const b = partBuilder(context, 113);
  const hull = hullOf(context);
  const [x, , z] = context.mount;
  const deck = hull.gunwale(z) + 0.02;
  const postZ = z - 0.14;
  b.box(0.3, 0.03, 0.36, IRON, { pos: [x, deck + 0.015, z - 0.1], kind: KIND.METAL });
  for (const sideX of [-1, 1]) for (const sideZ of [-1, 1]) b.bolt(x + sideX * 0.12, deck + 0.04, z - 0.1 + sideZ * 0.15, BOLT, 0.018);
  const postTop: Triple = [x, deck + 0.66, postZ];
  b.beam([x, deck, postZ], postTop, 0.045, PAL.woodDark, {}, 7);
  b.cyl(0.052, 0.052, 0.05, IRON, { pos: [x, deck + 0.63, postZ], kind: KIND.METAL }, 8);
  const tip: Triple = [x + 0.74, deck + 1.1, z - 0.62];
  b.beam([x + 0.03, deck + 0.12, postZ - 0.02], tip, 0.036, PAL.woodDark, { r2: 0.026 }, 7);
  b.box(0.1, 0.09, 0.1, IRON, { pos: [x + 0.03, deck + 0.13, postZ - 0.02], kind: KIND.METAL });
  rig(b, postTop, tip, 0.008);
  rig(b, postTop, [-hull.halfBeam(z + 0.02), hull.gunwale(z + 0.02) + 0.03, z + 0.02], 0.008);
  // the drum between two cheeks on the aft face of the post, its crank inboard
  const drum: Triple = [x, deck + 0.33, z + 0.01];
  for (const side of [-1, 1]) b.box(0.03, 0.3, 0.15, PAL.wood, { pos: [x + side * 0.115, deck + 0.18, z] });
  b.cyl(0.075, 0.075, 0.19, STEEL, { pos: drum, rot: [0, 0, Math.PI / 2], kind: KIND.ROPE }, 10);
  for (const side of [-1, 1]) b.cyl(0.115, 0.115, 0.016, IRON, { pos: [x + side * 0.097, drum[1], drum[2]], rot: [0, 0, Math.PI / 2], kind: KIND.METAL }, 10);
  b.beam([x - 0.13, drum[1], drum[2]], [x - 0.19, drum[1], drum[2]], 0.012, IRON, { kind: KIND.METAL }, 5);
  b.beam([x - 0.19, drum[1], drum[2]], [x - 0.19, drum[1] + 0.15, drum[2] + 0.06], 0.012, IRON, { kind: KIND.METAL }, 5);
  b.beam([x - 0.19, drum[1] + 0.15, drum[2] + 0.06], [x - 0.28, drum[1] + 0.15, drum[2] + 0.06], 0.019, PAL.woodLight, {}, 5);
  // cable over the sheave at the jib's head, down to the hook
  b.cyl(0.06, 0.06, 0.04, IRON, { pos: [tip[0], tip[1] - 0.03, tip[2]], rot: [Math.PI / 2, 0, 0.8], kind: KIND.METAL }, 8);
  rig(b, [x, drum[1] + 0.07, drum[2]], [tip[0] - 0.02, tip[1], tip[2]], 0.008);
  const hookY = 0.66;
  rig(b, [tip[0], tip[1] - 0.06, tip[2]], [tip[0], hookY, tip[2]], 0.008);
  b.torus(0.045, 0.013, IRON, { pos: [tip[0], hookY - 0.04, tip[2]], rot: [0, 0.7, 0], kind: KIND.METAL }, 8);
  // the catch: a sea chest out of the flood, slung in rope, weed still on it
  const chest: Triple = [tip[0], 0.3, tip[2]];
  for (const side of [-1, 1]) rig(b, [tip[0], hookY - 0.08, tip[2]], [chest[0] + side * 0.15, chest[1] + 0.1, chest[2]], 0.006);
  const turn = 0.5;
  b.box(0.32, 0.2, 0.2, '#6d5847', { pos: chest, rot: [0.06, turn, 0.05], kind: KIND.WOOD, axis: 0 });
  b.box(0.33, 0.035, 0.21, '#57463a', { pos: [chest[0], chest[1] + 0.11, chest[2]], rot: [0.06, turn, 0.05] });
  for (const band of [-0.1, 0.1]) b.box(0.03, 0.215, 0.215, PAL.tin, { pos: [chest[0] + Math.cos(turn) * band, chest[1] + 0.005, chest[2] - Math.sin(turn) * band], rot: [0.06, turn, 0.05], kind: KIND.METAL });
  b.tube([[chest[0] - 0.12, chest[1] + 0.13, chest[2] + 0.07], [chest[0] - 0.02, chest[1] + 0.14, chest[2] + 0.11], [chest[0] + 0.04, chest[1] + 0.02, chest[2] + 0.13], [chest[0] + 0.02, chest[1] - 0.16, chest[2] + 0.12]], 0.014, PAL.sageDeep, { steps: 10, id: THIN, kind: KIND.PLAIN }, 5);
  return only(b.mesh());
};

/** Enamel receiver with an aft-facing dial, two speakers and a whip aerial. */
export const radioPart: AttachmentBuilder = (context) => {
  const b = partBuilder(context, 114);
  const [x, , z] = context.mount;
  radio(b, x, hullOf(context).gunwale(z) + .022, z);
  return only(b.mesh());
};

/**
 * The rain catcher: a canvas funnel on a frame over the port stern quarter, draining to a pail on the deck.
 * The water in the pail stands at `rainProgress`: how far along the next clean water is.
 */
export const rainCatcherPart: AttachmentBuilder = (context) => {
  const b = partBuilder(context, 111);
  const hull = hullOf(context);
  const [x, y, z] = context.mount;
  // on the short hulls the frame starts behind the stern paddler's back
  const [z0, z1] = [Math.max(z - 0.22, hull.seat(0) + 0.3), z + 0.3];
  const mid = (z0 + z1) / 2;
  // the frame leans out over the quarter: two long poles off the rail, two short ones off the deck
  const corners: Triple[] = [[x - 0.32, y + 0.3, z0], [x + 0.3, y + 0.14, z0], [x - 0.3, y + 0.34, z1], [x + 0.3, y + 0.18, z1]];
  corners.forEach((corner, index) => {
    const at = corner[2];
    const outboard = index % 2 === 0;
    const foot: Triple = outboard ? [-hull.halfBeam(at), hull.gunwale(at), at] : [x + 0.27, hull.gunwale(at) + 0.03, at];
    b.beam(foot, corner, 0.02, BAMBOO, {}, 6);
    b.box(0.08, 0.045, 0.08, IRON, { pos: [foot[0], foot[1] + 0.012, foot[2]], kind: KIND.METAL });
    b.bolt(foot[0], foot[1] + 0.04, foot[2] + 0.05, BOLT, 0.014);
    for (const turn of [-0.022, 0.022]) b.torus(0.032, 0.008, ROPE, { pos: [corner[0], corner[1] - 0.045 + turn, corner[2]], rot: [Math.PI / 2, 0, 0], id: 0.71, kind: KIND.ROPE }, 8);
  });
  b.beam(corners[0], corners[2], 0.014, BAMBOO, {}, 5);
  b.beam(corners[1], corners[3], 0.014, BAMBOO, {}, 5);
  // the canvas, sagging to a tin spout at its lowest point
  const cells = 8;
  const points: THREE.Vector3[][] = [];
  for (let i = 0; i <= cells; i += 1) {
    points.push([]);
    for (let j = 0; j <= cells; j += 1) {
      const [u, v] = [i / cells, j / cells];
      const point = new THREE.Vector3(...corners[0]).lerp(new THREE.Vector3(...corners[1]), u);
      point.lerp(new THREE.Vector3(...corners[2]).lerp(new THREE.Vector3(...corners[3]), u), v);
      point.y -= 0.25 * Math.pow((1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2), 0.8);
      points[i].push(point);
    }
  }
  const middle = (i: number, j: number): boolean => (i === 3 || i === 4) && (j === 3 || j === 4);
  const mend = (i: number, j: number): boolean => (i === 5 || i === 6) && j === 1;
  b.grid(
    points,
    (i, j) => (middle(i, j) ? '#a9822f' : mend(i, j) ? '#e6dcc0' : '#d3a747'),
    (i, j) => (mend(i, j) ? 0.47 : middle(i, j) ? 0.44 : 0.41),
    { kind: (i, j) => (mend(i, j) ? KIND.PATCH : KIND.CLOTH), tex: (vi, vj, i, j) => (mend(i, j) ? [(vi - 5) * 0.08, (vj - 1) * 0.065, 0.16, 0.065] : null) },
  );
  const low = points[4][4];
  const pail: Triple = [x + 0.17, hull.gunwale(mid) + 0.035, mid];
  const pailHeight = 0.22;
  b.tube([[low.x, low.y + 0.01, low.z], [low.x + 0.05, low.y - 0.07, low.z], [pail[0], pail[1] + pailHeight + 0.06, pail[2]]], 0.018, PAL.tin, { steps: 8, kind: KIND.METAL }, 6);
  // the pail is open at the top, so the water in it shows from the paddling camera
  b.add(new THREE.CylinderGeometry(0.085, 0.075, pailHeight, 12, 1, true), PAL.tin, { pos: [pail[0], pail[1] + pailHeight / 2, pail[2]], kind: KIND.METAL });
  b.cyl(0.075, 0.075, 0.012, IRON, { pos: [pail[0], pail[1] + 0.006, pail[2]], kind: KIND.METAL }, 12);
  b.torus(0.086, 0.007, IRON, { pos: [pail[0], pail[1] + pailHeight, pail[2]], rot: [Math.PI / 2, 0, 0], kind: KIND.METAL }, 12);
  const water = partBuilder(context, 131);
  water.cyl(0.072, 0.072, 0.008, WATER, { pos: pail, flat: true, kind: KIND.PLAIN }, 12);
  const level = water.mesh();
  // The mount is tilted, so "up the pail" is not the mount's own y: slide the water along the canoe's up.
  const upward = new THREE.Vector3(0, 1, 0).transformDirection(mountSpace(context));
  const group = new THREE.Group();
  group.add(b.mesh(), level);
  return {
    object: group,
    update: (canoe) => {
      const rise = 0.02 + Math.max(0, Math.min(1, canoe.rainProgress)) * (pailHeight - 0.05);
      level.position.copy(upward).multiplyScalar(rise);
    },
  };
};

/** Wren's pennant on the stern rail. In the paint sketch it trails aft.
 * On the lake it turns around the halyard and catches the shore's gust. */
export const flagPart: AttachmentBuilder = (context) => {
  const b = partBuilder(context, 124);
  const hull = hullOf(context);
  const [x, y, z] = context.mount;
  const rail = z - 0.14;
  b.tube([[hull.halfBeam(rail) - 0.02, hull.gunwale(rail) + 0.01, rail], [(hull.halfBeam(rail) + x) / 2, y - 0.05, z - 0.07], [x, y, z]], 0.014, IRON, { steps: 8, kind: KIND.METAL }, 5);
  b.bolt(hull.halfBeam(rail) - 0.02, hull.gunwale(rail) + 0.03, rail, BOLT, 0.014);
  b.cyl(0.028, 0.028, 0.07, IRON, { pos: [x, y + 0.02, z], kind: KIND.METAL }, 7);
  const staffTop: Triple = [x, y + 1.08, z + 0.1];
  b.beam([x, y, z], staffTop, 0.014, PAL.woodDark, {}, 5);
  b.sphere(0.047, PAL.ochre, { pos: [staffTop[0], staffTop[1] + 0.02, staffTop[2]] }, 7);
  b.cyl(.027, .031, .061, '#c99941', {pos: [x,staffTop[1] - .035,staffTop[2] - .002], kind: KIND.METAL}, 9);
  b.cyl(.042, .036, .033, PAL.rust, {pos:[x,y + .062,z + .006]}, 8);
  for (const tie of [0.06, 0.3]) b.torus(0.018, 0.005, ROPE, { pos: [x, staffTop[1] - tie, staffTop[2] - tie * 0.09], rot: [Math.PI / 2, 0, 0], id: THIN, kind: KIND.PLAIN }, 6);
  // the halyard down the staff to a cleat, a brass collar where the staff was scarfed
  b.box(0.02, 0.07, 0.03, PAL.woodLight, { pos: [x, y + 0.3, z + 0.045] });
  b.beam([x, y + 0.3, z + 0.05], [x, staffTop[1] - 0.04, staffTop[2] + 0.02], 0.004, ROPE, { id: THIN, kind: KIND.PLAIN }, 4);
  b.cyl(0.02, 0.02, 0.05, '#c9a14a', { pos: [x, y + 0.52, z + 0.048], rot: [0.09, 0, 0], kind: KIND.METAL }, 7);
  b.bolt(x, y + 0.02, z - 0.03, BOLT, 0.012, 'z');
  b.box(0.05, 0.02, 0.05, IRON, { pos: [x, y - 0.02, z], kind: KIND.METAL });
  const bunting = partBuilder(context, 125);
  pennant(bunting, staffTop[0], staffTop[1] - .04, staffTop[2] - .008, context.finish);
  const flag = bunting.mesh();
  const pos = flag.geometry.getAttribute('position') as THREE.BufferAttribute;
  pos.setUsage(THREE.DynamicDrawUsage);
  const rest = pos.array.slice();
  const wave: NonNullable<AttachmentPiece['update']> = (canoe, time) => {
    const wind = GU.uWind.value;
    const at = canoe.position;
    const turn = at && wind.z > .05 ? Math.atan2(wind.x, wind.y) + (canoe.heading ?? 0) : 0;
    flag.rotation.y = turn;
    flag.position.set(-.092 * Math.sin(turn), 0, .092 * (1 - Math.cos(turn)));
    // Same travelling wave as breeze() in b2/palette.js.
    const phase = at ? (at.x * wind.x + at.z * wind.y) * .17 - time * (1.49 + wind.z * .056) : 0;
    const pull = at ? Math.min(.3, .048 + wind.z * .021) * (.58 + .33 * Math.sin(phase) + .16 * Math.sin(.57 * phase + 1.1)) : 0;
    const flutter = at ? GU.uBreeze.value : 1;
    const speed = at ? 2.1 + wind.z * .18 : 1;
    for (let i = 0; i < pos.count; i++) {
      const u = Math.max(0, (rest[i * 3 + 2] - .1) / .762) * flutter;
      pos.setX(i, rest[i * 3] + Math.sin(u * 4 - time * 1.1 * speed) * (.06 + pull * .18) * u);
      pos.setY(i, rest[i * 3 + 1] + (Math.cos(u * 3 - time * .9 * speed) * .019 + pull * .2) * u);
    }
    pos.needsUpdate = true;
  };
  const group = new THREE.Group();
  group.add(b.mesh(), flag);
  return { object: group, update: wave };
};

/** The figurehead: Tink's cedar loon on the stem, black head and necklace, checkered back, a red eye, the bill leading the way. */
export const figureheadPart: AttachmentBuilder = (context) => {
  const b = partBuilder(context, 125);
  const [, y, z] = context.mount;
  const cedar = '#a8754c';
  // the knee that carries it, strapped to the stem
  b.box(0.06, 0.22, 0.2, cedar, { pos: [0, y + 0.02, z + 0.05], kind: KIND.WOOD, axis: 2 });
  b.box(0.075, 0.035, 0.13, IRON, { pos: [0, y + 0.07, z + 0.09], kind: KIND.METAL });
  for (const side of [-1, 1]) b.bolt(side * 0.04, y + 0.07, z + 0.12, BOLT, 0.014, 'x');
  // body riding ahead of the stem, cedar below and painted above
  b.sphere(1, cedar, { pos: [0, y + 0.07, z - 0.15], scale: [0.1, 0.1, 0.25], kind: KIND.WOOD, axis: 2 }, 10);
  const back = b.sphere(1, LOON, { pos: [0, y + 0.115, z - 0.13], scale: [0.108, 0.085, 0.24], kind: KIND.PAINT }, 10);
  b.sphere(1, PAL.cream, { pos: [0, y + 0.07, z - 0.3], scale: [0.085, 0.095, 0.11], kind: KIND.PAINT }, 9);
  b.cone(0.07, 0.2, LOON, { pos: [0, y + 0.17, z + 0.1], rot: [0.95, 0, 0], scale: [1, 1, 0.5], id: back, kind: KIND.PAINT }, 6);
  // the checkered back
  for (let row = 0; row < 4; row += 1) for (const side of [-1, 1]) for (const across of [0.025, 0.06]) {
    b.box(0.022, 0.012, 0.03, PAL.cream, { pos: [side * across, y + 0.197 - across * 0.45 - Math.abs(row - 1.5) * 0.008, z - 0.26 + row * 0.085 + (across > 0.04 ? 0.03 : 0)], id: back, flat: true, kind: KIND.PLAIN });
  }
  // neck, necklace, head, bill, eye
  const crown: Triple = [0, y + 0.58, z - 0.42];
  const neck = b.tube([[0, y + 0.13, z - 0.29], [0, y + 0.3, z - 0.37], [0, y + 0.45, z - 0.365], crown], 0.048, LOON, { steps: 14, kind: KIND.PAINT }, 8);
  for (const [rise, forward] of [[0.3, -0.37], [0.345, -0.372]]) b.torus(0.05, 0.011, PAL.cream, { pos: [0, y + rise, z + forward], rot: [Math.PI / 2 - 0.2, 0, 0], kind: KIND.PAINT }, 10);
  b.sphere(0.07, '#2a3134', { pos: crown, scale: [0.86, 0.86, 1.15], id: neck, kind: KIND.PAINT }, 10);
  b.cone(0.027, 0.18, '#4a525c', { pos: [0, crown[1] - 0.005, crown[2] - 0.155], rot: [-Math.PI / 2, 0, 0], kind: KIND.PAINT }, 6);
  for (const side of [-1, 1]) b.sphere(0.013, '#c8372b', { pos: [side * 0.052, crown[1] + 0.012, crown[2] - 0.035], flat: true, kind: KIND.PLAIN }, 6);
  return only(b.mesh());
};
