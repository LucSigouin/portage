import { Group, Matrix4, Vector3 } from 'three';
import { mountSpace, hullOf, partBuilder, WATER } from '../look/canoe/kit.ts';
import type { AttachmentBuilder } from '../look/canoe/kit.ts';
import { FIREBOX_TOP, RIBBED_HEARTH } from '../look/canoe/hull-parts.ts';
import { Pen, K, iron } from './art/kit.ts';
import { firebox, planter, rain } from './art/gear.ts';

export const berryBox: AttachmentBuilder = context => {
  const pen = new Pen(1984);
  pen.root = mountSpace(context);
  pen.at(context.mount, [0, Math.PI, 0], .86, () => planter(pen));
  return { object: pen.mesh() };
};

export const hearth: AttachmentBuilder = context => {
  const pen = new Pen(1984);
  const [, y, z] = context.mount;
  const bottom = hullOf(context).floor;
  const centre = context.hullTier === 2 ? z + RIBBED_HEARTH.offset : z - .15;
  // Keep the low grate below the forward paddler's hand and above the hull floor.
  const top = context.hullTier === 2 ? RIBBED_HEARTH.top : y + FIREBOX_TOP;
  pen.root = mountSpace(context).multiply(new Matrix4()
    .makeScale(.96, (top - bottom) / .15, .74).setPosition(0, bottom, centre));
  firebox(pen);
  return { object: pen.mesh(), lamp: [0, top, centre] };
};

export const catcher: AttachmentBuilder = context => {
  const hull = hullOf(context);
  const [x, , z] = context.mount;
  const aft = z + .3;
  const fore = Math.max(z - .22, hull.seat(0) + .3);
  const mid = (fore + aft) / 2;
  const y = hull.gunwale(mid) + .035;
  const pen = new Pen(1984);
  pen.root = mountSpace(context);
  // Keep the floor of the pail on the stern deck. The canvas can overhang
  // the rail but its forward posts must clear the rear seat on both hulls.
  const centre = x + .12;
  pen.block([centre, y - .021, mid], [.63, .042, aft - fore + .05], '#886043', K.WOOD);
  for (const at of [fore, aft]) {
    pen.block([centre, y - .046, at], [.66, .05, .045], iron, K.METAL);
  }
  pen.root.multiply(new Matrix4().makeScale(.89, 1, (aft - fore) / .512).setPosition(centre, y, mid));
  rain(pen, true);
  const water = partBuilder(context, 131);
  water.cyl(.088, .088, .005, WATER, {pos: [centre, y, mid], flat: true}, 16);
  const level = water.mesh();
  const up = new Vector3(0, 1, 0).transformDirection(mountSpace(context));
  const object = new Group();
  object.add(pen.mesh(), level);
  return {object, update(canoe) {
    const fill = Math.min(1, Math.max(0, canoe.rainProgress));
    level.position.copy(up).multiplyScalar(.018 + .156 * fill);
  }};
};
