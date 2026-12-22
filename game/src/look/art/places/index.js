import { model } from '../drawing.js';
import { gear } from '../equipment.js';
import { cabin } from '../bell.js';
import { odile } from './farmhouse.js';
import { smithy } from './forge.js';
import { shack } from './shack.js';
import { depot, DEPOT_FRAME } from './depot.js';
import { tower } from './tower.js';
import { ranger } from './ranger.js';
import { plane } from './plane.js';
import { bunkhouses, crane } from './camp-nine.js';
import { quarry } from './quarry.js';
import { beaverHouse, dam } from './dam.js';
import { cairn } from '../cairn.js';
import { whistle } from '../red-canoe.js';

// The front of the drawings faces +Z. Convert to the local reference points
// in the island table once. The two halves of Camp Nine and the dam retain
// their own bearings, clearances and contact with the ground.
const facing = (object) => object.geometry.rotateY(Math.PI);
const yard = (section) => facing(section).translate(-1.4, 0, 0.2);
export const places = {
  lean_to: () => facing(gear.shelter()),
  // The porch and the bell face the gangway, which runs along local +Z.
  steeple: () => cabin().geometry,
  farmhouse: () => facing(odile()),
  forge_hearth: () => facing(smithy()),
  cabin_roof: () => shack().geometry,
  boathouse: () => depot().geometry.applyMatrix4(DEPOT_FRAME),
  fire_tower: () => facing(tower()),
  ranger_hut: () => facing(ranger()),
  bush_plane: () => plane().geometry.rotateY(0.15 - Math.PI),
  scrap_stack: () => yard(bunkhouses()),
  crane_arm: () => yard(crane()),
  quarry_cut: () => facing(quarry()).translate(0, -9.1, -9.25),
  beaver_dam: () => dam().geometry,
  beaver_lodge: () => beaverHouse().geometry,
  radio_tower: () => model(696, cairn).geometry.translate(-2.4, 0, 3.2),
  red_canoe: () => whistle().geometry,
};
