/**
 * The pieces that live inside the hull or on its rails amidships: cargo
 * rack, firebox, map table, fishing rig and canopy. Each is laid out round
 * the crew: the seats come from the rules, and a piece takes the room
 * between two of them.
 */
import * as THREE from 'three';
import { FINISHES } from '../../data/finishes.ts';
import { awning, freight } from '../art/outfit.js';
import {
  BAMBOO, BOLT, BRASS, CLAY, EMBER, IRON, KIND, PAL, ROPE, SOOT, STEEL, THIN,
  hullOf, line, only, partBuilder,
} from './kit.ts';
import type { AttachmentBuilder, Triple } from './kit.ts';

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

/** The cargo rack: slatted shelves low along both sides, and a lashed stack behind the thwart. The middle stays clear to kneel in. */
export const cargoRackPart: AttachmentBuilder = (context) => {
  const b = partBuilder(context, 104);
  const hull = hullOf(context);
  const [, y, z] = context.mount;
  // the shelves stop short of the stern paddler's feet
  const [z0, z1] = [z - 0.5, Math.min(z + 0.5, hull.seat(0) - 0.72)];
  /** A place along the shelves: 0 at their forward end, 1 at their aft end. */
  const along = (share: number): number => z0 + (z1 - z0) * share;
  for (const side of [-1, 1]) {
    const outer = (at: number): number => hull.halfBeam(at) - 0.07;
    for (const [inset, tone] of [[0.1, PAL.woodLight], [0.035, PAL.wood]] as const) {
      b.plank([side * (outer(z0) - inset), y, z0], [side * (outer(z1) - inset), y, z1], 0.06, 0.016, tone, { kind: KIND.WOOD });
    }
    for (const at of [z0 + 0.08, z, z1 - 0.08]) {
      b.box(0.14, 0.022, 0.04, PAL.woodDark, { pos: [side * (outer(at) - 0.065), y - 0.018, at] });
      b.tack(side * (outer(at) - 0.06), y + 0.01, at, 0.008);
    }
  }
  // port shelf, all of it under the paddling hand: a folded blanket, two tins, a flat crate
  const port = (at: number): number => -(hull.halfBeam(at) - 0.135);
  b.box(0.1, 0.045, 0.3, PAL.cream, { pos: [port(along(0.24)), y + 0.031, along(0.24)], kind: KIND.CLOTH });
  for (const strap of [-0.09, 0.09]) b.box(0.104, 0.049, 0.035, PAL.rust, { pos: [port(along(0.24)), y + 0.031, along(0.24) + strap], kind: KIND.CLOTH });
  for (const [share, colour] of [[0.55, PAL.tin], [0.66, PAL.ochre]] as const) b.cyl(0.04, 0.04, 0.06, colour, { pos: [port(along(share)), y + 0.04, along(share)], kind: KIND.METAL }, 8);
  b.box(0.11, 0.08, 0.18, '#c9914b', { pos: [port(along(0.87)), y + 0.05, along(0.87)], kind: KIND.WOOD, axis: 2 });
  b.box(0.115, 0.02, 0.185, PAL.rustDark, { pos: [port(along(0.87)), y + 0.07, along(0.87)] });
  // starboard shelf lies low, under the bailing arm: a folded tarp, a flat coil, a bundle of stakes
  const starboard = (at: number): number => hull.halfBeam(at) - 0.135;
  b.box(0.12, 0.05, 0.26, PAL.canvasSage, { pos: [starboard(along(0.22)), y + 0.035, along(0.22)], kind: KIND.CLOTH });
  b.box(0.125, 0.012, 0.03, PAL.woodDark, { pos: [starboard(along(0.22)), y + 0.062, along(0.22)] });
  for (const [radius, lift] of [[0.05, 0.02], [0.036, 0.036]] as const) b.torus(radius, 0.014, ROPE, { pos: [starboard(along(0.55)), y + lift, along(0.55)], rot: [Math.PI / 2, 0, 0], kind: KIND.ROPE }, 12);
  for (let stake = 0; stake < 3; stake += 1) b.beam([starboard(along(0.68)) - 0.03 + stake * 0.03, y + 0.03, along(0.68)], [starboard(along(0.96)) - 0.03 + stake * 0.03, y + 0.03, along(0.96)], 0.013, BAMBOO, {}, 5);
  // the stack behind the thwart, as deep as the room before the first kneeler's knees
  const depth = clamp(hull.seat(2) - 0.36 + 0.06 - 0.14, 0.14, 0.2);
  const stack = -0.04 + depth / 2;
  const frame = b.root;
  b.root = frame!.clone().multiply(new THREE.Matrix4().makeScale(.57, .324, depth / .8).setPosition(-.065, hull.floor, stack));
  freight(b);
  b.root = frame;
  b.cyl(0.075, 0.075, 0.17, PAL.barrelBlue, { pos: [0.2, hull.floor + 0.085, stack], kind: KIND.METAL }, 10);
  b.cyl(0.08, 0.08, 0.03, '#476579', { pos: [0.2, hull.floor + 0.13, stack], kind: KIND.METAL }, 10);
  return only(b.mesh());
};

/** Nothing on the firebox stands higher than this above its mount: the lowest a paddling hand comes over it. */
export const FIREBOX_TOP = 0.028;

// The ribbed hull has its bow seat directly over the slab. Fit a shallow tray
// at the aft lip, below the seat and just ahead of the kneeler's bailing hand.
export const RIBBED_HEARTH = { offset: 0.04, top: 0.097 };

/**
 * The firebox: a clay-lined iron hearth on a stone slab, its coals glowing up through a grate, the draught
 * glowing aft. It takes the floor from under the bow paddler's back to where the forward kneeler dips a bailing
 * tin, and it lies under that kneeler's hands: so it is broad and low, and what tells it is its top, which is
 * what shows from astern.
 */
export const fireboxPart: AttachmentBuilder = (context) => {
  const b = partBuilder(context, 107);
  const hull = hullOf(context);
  const [, y, z] = context.mount;
  const compact = context.hullTier === 2;
  const centre = compact ? z + RIBBED_HEARTH.offset : z - 0.13;
  const [width, depth] = [0.5, 0.14];
  const slab = y - 0.04;
  const rim = y + FIREBOX_TOP - 0.008;
  const [fore, aft] = [centre - depth / 2, centre + depth / 2];
  // the slab, from the floor up, and a loose stone at each end
  b.box(width + 0.12, slab - hull.floor, depth + 0.02, PAL.granite, { pos: [0, (slab + hull.floor) / 2, centre], kind: KIND.STONE });
  for (const side of [-1, 1]) b.box(0.07, 0.035, 0.11, PAL.graniteDark, { pos: [side * (width / 2 + 0.065), slab + 0.0175, centre + side * 0.01], rot: [0, side * 0.15, 0], kind: KIND.STONE });
  // the iron box, and its clay lining showing as a rim round the open top
  const box = b.box(width, rim - 0.012 - slab, depth, IRON, { pos: [0, (rim - 0.012 + slab) / 2, centre], kind: KIND.METAL });
  for (const end of [fore + 0.0125, aft - 0.0125]) b.box(width + 0.02, 0.012, 0.025, CLAY, { pos: [0, rim - 0.006, end], kind: KIND.PLAIN });
  for (const side of [-1, 1]) b.box(0.035, 0.012, depth - 0.05, CLAY, { pos: [side * (width / 2 - 0.0075), rim - 0.006, centre], kind: KIND.PLAIN });
  // the fire: a bed of soot, coals in two heats, and the iron grate over them
  const [bedWidth, bedDepth] = [width - 0.05, depth - 0.05];
  b.box(bedWidth, 0.006, bedDepth, SOOT, { pos: [0, rim - 0.011, centre], flat: true, kind: KIND.PLAIN });
  const coals: [number, number, number, boolean][] = [
    [-0.17, -0.012, 0.034, false], [-0.1, 0.014, 0.04, true], [-0.035, -0.014, 0.036, true], [0.03, 0.012, 0.042, false],
    [0.095, -0.012, 0.038, true], [0.16, 0.013, 0.034, false], [-0.2, 0.02, 0.022, true], [0.205, -0.02, 0.022, true],
  ];
  for (const [cx, cz, radius, bright] of coals) {
    b.sphere(radius, bright ? PAL.glow : EMBER, { pos: [cx, rim - 0.008, centre + cz], scale: [1, 0.2, 0.85], glow: bright ? 1 : 0.9, flat: true }, 7);
  }
  for (const bar of [-0.18, -0.09, 0, 0.09, 0.18]) b.beam([bar, rim + 0.002, fore + 0.012], [bar, rim + 0.002, aft - 0.012], 0.006, IRON, { id: THIN, flat: true, kind: KIND.PLAIN }, 4);
  // draught slots on the aft face, the fire door to port, a carrying ring at each end, rivets
  for (const slot of [-0.17, -0.085, 0, 0.085, 0.17]) b.box(0.05, 0.022, 0.012, EMBER, { pos: [slot, slab + 0.022, aft], glow: 1, flat: true, id: box });
  for (const side of [-1, 1]) for (const rise of [0.012, 0.036]) b.tack(side * (width / 2 - 0.02), slab + rise, aft + 0.002, 0.008, STEEL);
  b.box(0.012, 0.036, 0.08, SOOT, { pos: [-width / 2 - 0.002, slab + 0.024, centre], flat: true, kind: KIND.PLAIN });
  b.box(0.014, 0.018, 0.05, PAL.glow, { pos: [-width / 2 - 0.004, slab + 0.022, centre], glow: 1, flat: true });
  for (const side of [-1, 1]) b.torus(0.02, 0.005, STEEL, { pos: [side * (width / 2 + 0.008), slab + 0.03, centre + 0.035], rot: [0, Math.PI / 2, 0], kind: KIND.METAL }, 8);
  // the poker, laid on the slab's aft lip
  b.beam([-0.27, slab + 0.007, aft + 0.004], [0.27, slab + 0.007, aft + 0.005], 0.005, IRON, { id: THIN, kind: KIND.PLAIN }, 4);
  const stove = b.mesh();
  if (compact) {
    const scale = (RIBBED_HEARTH.top - hull.floor) / (y + FIREBOX_TOP - hull.floor);
    stove.geometry.scale(1, scale, 1).translate(0, (hull.floor - y) * (1 - scale), 0);
  }
  return { ...only(stove), lamp: [0, compact ? RIBBED_HEARTH.top : rim, centre] };
};

export { mapTablePart } from './chart-board.ts';

/** The fishing rig: two rods racked on the starboard rail. */
export const fishingRigPart: AttachmentBuilder = (context) => {
  const b = partBuilder(context, 110);
  const hull = hullOf(context);
  const [, , z] = context.mount;
  const rail = hull.halfBeam(z - 0.05);
  const railY = hull.gunwale(z - 0.05);
  // the rods stand forward of the mount, clear of the kneeler's stroke
  const [fore, aft] = [z - 0.28, z - 0.08];
  b.box(0.09, 0.03, aft - fore + 0.16, PAL.wood, { pos: [rail + 0.01, railY + 0.05, (fore + aft) / 2], kind: KIND.WOOD, axis: 2 });
  for (const at of [fore - 0.05, aft + 0.05]) b.bolt(rail + 0.01, railY + 0.07, at, BOLT, 0.016);
  const set = (at: number, tipZ: number, reach: number): void => {
    // an iron socket raked outboard, the cane in it
    b.beam([rail, railY + 0.05, at], [rail + 0.09, railY + 0.21, at + (tipZ - at) * 0.05], 0.026, IRON, { kind: KIND.METAL }, 7);
    const tip: Triple = [rail + reach, railY + 1.22, tipZ];
    b.tube([[rail + 0.04, railY + 0.12, at], [rail + reach * 0.42, railY + 0.74, at + (tipZ - at) * 0.4], [rail + reach * 0.8, railY + 1.12, at + (tipZ - at) * 0.8], tip], 0.014, BAMBOO, { steps: 20, id: THIN }, 5);
    // The float clips to the cane for travel. No spare lines trail in the water.
    const clip: Triple = [rail + reach * .42, railY + .70, at + (tipZ - at) * .4];
    b.sphere(.05, PAL.cream, { pos: clip, kind: KIND.PAINT }, 9);
    b.sphere(.052, PAL.rust, { pos: [clip[0], clip[1] + .024, clip[2]], scale: [1, .6, 1], kind: KIND.PAINT }, 9);
    // a tin reel by the socket, a bell at the tip
    b.cyl(0.045, 0.045, 0.035, PAL.tin, { pos: [rail + 0.15, railY + 0.3, at + 0.03], rot: [Math.PI / 2, 0, 0], kind: KIND.METAL }, 8);
    b.cone(0.026, 0.04, BRASS, { pos: [tip[0] - 0.02, tip[1] - 0.045, tip[2]], kind: KIND.METAL }, 7);
  };
  set(fore, z - 0.44, 2.02);
  set(aft, z - 0.06, 2.1);
  // the bait tin on the board
  b.cyl(0.035, 0.035, 0.05, PAL.ochre, { pos: [rail + 0.01, railY + 0.09, (fore + aft) / 2], kind: KIND.METAL }, 8);
  return only(b.mesh());
};

/**
 * The canopy: two bent hoops over the cockpit, one each side of the stern paddler's stroke, with a ridge and
 * two purlins between them. Under way the canvas is rolled forward onto the first hoop, so whoever steers can
 * see and be seen. Beached, it is drawn over the cockpit: somewhere dry to sleep.
 */
export const canopyPart: AttachmentBuilder = (context) => {
  const hull = hullOf(context);
  const top = context.mount[1] + 1.072;
  // The rolled canvas projects forward of its hoop. Leave room for the
  // kneeler's head even as they turn to bail.
  const fore = context.hullTier === 2 ? 0.98 : Math.min((hull.seat(2) + 0.22 + hull.seat(0) - 0.62) / 2, hull.seat(0) - 0.76);
  const hoops = [fore, hull.seat(0) + 0.31];
  const at = (z: number, angle: number, swell = 0): Triple => {
    const base = hull.gunwale(z) + 0.02;
    return [Math.cos(angle) * (hull.halfBeam(z) + 0.012 + swell), base + Math.sin(angle) * (top - base + swell), z];
  };
  const frame = partBuilder(context, 106);
  for (const z of hoops) {
    const points: Triple[] = [];
    for (let step = 0; step <= 12; step += 1) points.push(at(z, (step / 12) * Math.PI));
    frame.tube(points, 0.024, '#d79b55', { steps: 26 }, 6);
    for (const side of [0, Math.PI]) {
      const foot = at(z, side);
      frame.box(0.09, 0.06, 0.09, IRON, { pos: [foot[0], foot[1], z], kind: KIND.METAL });
      frame.bolt(foot[0] + Math.cos(side) * 0.05, foot[1] + 0.01, z, BOLT, 0.015, 'x');
    }
  }
  const ridge = top + 0.022;
  frame.beam([0, ridge, hoops[0] - 0.07], [0, ridge, hoops[1] + 0.07], 0.018, BAMBOO, {}, 6);
  for (const angle of [Math.PI * 0.25, Math.PI * 0.75]) frame.beam(at(hoops[0], angle, 0.02), at(hoops[1], angle, 0.02), 0.012, BAMBOO, {}, 5);
  for (const z of hoops) frame.torus(0.03, 0.009, ROPE, { pos: [0, ridge - 0.01, z], id: 0.71, kind: KIND.ROPE }, 8);

  // drawn over: striped canvas, open along the bottom, laced to both hoops
  const closed = partBuilder(context, 126);
  awning(closed, hull, hoops[0], hoops[1], top, context.finish);

  // rolled forward: the same canvas in a fat roll along the first hoop, tied in four places
  const rolled = partBuilder(context, 127);
  const rollZ = hoops[0] - 0.075;
  const { trim, lake, bands } = FINISHES[context.finish ?? 'pines'];
  const segments = 8;
  for (let segment = 0; segment < segments; segment += 1) {
    const arc: Triple[] = [];
    for (let step = 0; step <= 3; step += 1) {
      const angle = Math.PI * (0.16 + (0.68 * (segment + step / 3)) / segments);
      arc.push(at(rollZ, angle, 0.05));
    }
    rolled.tube(arc, 0.055, [trim, '#f8e7bf', lake, bands[0], '#f8e7bf', bands[2], lake, trim][segment], { steps: 6, kind: KIND.CLOTH }, 7);
  }
  for (const share of [0.12, 0.38, 0.62, 0.88]) {
    const angle = Math.PI * (0.16 + 0.68 * share);
    rolled.torus(0.062, 0.009, ROPE, { pos: at(rollZ, angle, 0.05), rot: [0, Math.PI / 2, angle + Math.PI / 2], order: 'ZYX', id: 0.71, kind: KIND.ROPE }, 9);
  }
  // the loose ends of the ties
  for (const side of [0.2, 0.8]) {
    const knot = at(rollZ, Math.PI * side, 0.05);
    line(rolled, [knot, [knot[0], knot[1] - 0.12, knot[2] - 0.03], [knot[0] * 1.02, knot[1] - 0.2, knot[2] - 0.02]], 0.006);
  }

  const group = new THREE.Group();
  const [closedMesh, rolledMesh] = [closed.mesh(), rolled.mesh()];
  group.add(frame.mesh(), closedMesh, rolledMesh);
  closedMesh.visible = false;
  return {
    object: group,
    update: (canoe) => {
      closedMesh.visible = canoe.beached;
      rolledMesh.visible = !canoe.beached;
    },
  };
};
