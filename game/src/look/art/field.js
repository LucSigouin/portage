// The field drawings share pivots with the cheaper silhouettes seen across
// the lake. Keep each state a single draw. The harvest trees come in two
// pieces so the scars can sit on the exact same stem as the wild trees.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T, model } from './drawing.js';
import { driftwood } from './driftwood.js';
import { boulder, outcrop } from './shore.js';
import { crate, cache } from './supplies.js';
import { nature } from './nature.js';
import { floor } from './floor.js';
import { plants } from './plants.js';
import { gear } from './equipment.js';
import { finds } from './finds.js';
import { salvage } from './salvage.js';
import { homestead } from './homestead.js';
import { harvest } from './harvest.js';
import { signal } from './cairn.js';

export { drawReed } from './floor.js';

function tree(kind, spent, painted) {
  const group = harvest(kind, spent, painted);
  const parts = group.children.map((child) => child.geometry);
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry.scale(1, group.scale.y, 1);
}

export function drawNode(id, spent, painted = false) {
  if (Object.hasOwn(salvage, id)) return model(477, (b) => salvage[id](b, spent)).geometry;
  if (Object.hasOwn(homestead, id)) {
    const g = model(832, (b) => homestead[id](b, spent)).geometry;
    return id === 'shed' ? g.scale(0.94, 1, 0.89) : g;
  }
  switch (id) {
    case 'message_bottle':
      return finds.jar(spent).geometry;
    case 'cattail_stand':
      return plants.cattails(spent).geometry;
    case 'berry_bush':
      return plants.berries(spent).geometry;
    case 'mushroom_log':
      return plants.log(spent).geometry;
    case 'apple_tree':
      return plants.tree(spent).geometry;
    case 'birch':
    case 'spruce':
      return tree(id, spent, painted);
    case 'clay_bank':
      return harvest(id, spent).geometry;
    case 'fishing_spot':
      return gear.fishing(spent).geometry;
    case 'boat_wreck':
      return finds
        .wreck(spent)
        .geometry.rotateY(-Math.PI / 2)
        .scale(0.92, 1, 0.94)
        .translate(-0.09, 0, 0);
    case 'stone_outcrop':
      return outcrop(spent).geometry;
    case 'driftwood_pile':
      return driftwood(spent).geometry;
    case 'crate':
      return crate(spent).geometry;
    case 'cache':
      return cache(spent).geometry;
    case 'beacon_lamp':
      return model(696, (b) => signal(b, spent)).geometry;
    default:
      throw Error('No field drawing for ' + id);
  }
}

export function drawFlora(kind, variant = 0, painted = false) {
  switch (kind) {
    case 'spruce':
      return nature.fir(variant, painted).geometry;
    case 'pine':
      return nature.pine(variant, painted).geometry;
    case 'birch':
      return nature.birch(variant, painted).geometry;
    case 'stone':
      return boulder().geometry;
    default:
      return model(298, b => floor[kind](b, variant)).geometry;
  }
}

// Match the scale of the close instance while baking the cheaper outlines.
export function groundScale(kind, variant) {
  if (kind === 'scrub') return .74 + .22 * variant;
  if (kind === 'sedge') return .72 + .19 * variant;
  return 1;
}

export function drawGroundProp(b, kind, variant) {
  const size = groundScale(kind, variant);
  const old = b.root;
  b.root = new T.Matrix4().makeScale(size, size, size);
  if (old) b.root.premultiply(old);
  try {
    floor[kind](b, variant, true);
  } finally {
    b.root = old;
  }
}
