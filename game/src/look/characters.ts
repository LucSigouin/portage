/**
 * The three survivors, each their own drawn figure in the paddler's
 * storybook proportions (a big head, mitten hands, block boots), and each
 * told apart at a distance by silhouette before colour:
 *
 * - Odile kept the orchard for fifty years: small and a little stooped, a wide straw hat,
 *   a long skirt and apron, a basket of apples on her arm, a stick cut from an apple bough.
 * - Wren rings the hours from the steeple: the tall one, a long slate coat and a red scarf,
 *   a coil of bell rope over one shoulder, a hand bell held out.
 * - Tink sorts the scrapyard one bolt at a time: the broad one, rust overalls under a leather
 *   apron, goggles pushed up, a wrench as long as an arm, a pack frame of salvage.
 *
 * A figure faces -z with its feet at the origin. `registerCharacter` swaps one out.
 */
import * as THREE from 'three';
import type { NpcId } from '../data/index.ts';
import { Builder } from './b2/geo.js';
import { people, tom } from './art/residents.js';

export type CharacterBuilder = (builder: Builder) => void;
const custom = new Map<NpcId, CharacterBuilder>();

/** Replace how a survivor is drawn. Omit the builder to restore the original. */
export function registerCharacter(npcId: NpcId, build?: CharacterBuilder): void {
  if (build) custom.set(npcId, build);
  else custom.delete(npcId);
}

/** The portrait drawings face +z. Turn them round once in geometry space
 * so the island's bearing keeps them looking towards the landing. */
export function buildCharacter(npcId: NpcId): THREE.Mesh {
  const draw = custom.get(npcId);
  if (draw) {
    const builder = new Builder(1800);
    draw(builder);
    return builder.mesh();
  }
  const figure = npcId === 'tom' ? tom() : people[npcId]();
  figure.geometry.rotateY(Math.PI);
  // The underside of Tom's seat stone is buried a little in the drawing.
  if (npcId === 'tom') figure.geometry.translate(0, .025, 0);
  return figure;
}
