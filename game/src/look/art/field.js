// The field drawings share pivots with the cheaper silhouettes seen across
// the lake. Keep each state a single draw. The harvest trees come in two
// pieces so the scars can sit on the exact same stem as the wild trees.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { model } from './drawing.js';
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

function tree(kind, spent) {
  const group = harvest(kind, spent);
  const parts = group.children.map((child) => child.geometry);
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry.scale(1, group.scale.y, 1);
}

export function drawNode(id, spent) {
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
      return tree(id, spent);
    case 'clay_bank':
      return harvest(id, spent).geometry.scale(0.86, 1, 0.79);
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

export function drawFlora(kind, variant = 0) {
  switch (kind) {
    case 'spruce':
      return nature.fir(variant).geometry;
    case 'pine':
      return nature.pine().geometry;
    case 'birch':
      return nature.birch().geometry;
    case 'stone':
      return boulder().geometry;
    default:
      return model(298, floor[kind]).geometry;
  }
}
