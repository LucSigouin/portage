/**
 * The canoe as the soft look builds it, put together in the test runner from the shipped files: a hull at the
 * rules' draft, each of the sixteen on a holder at its mount (stations fitted to their coded piece), the moving parts
 * set by the game's state, and a figure on each seat with the paddle model where the soft canoe puts it. Built
 * with the soft canoe's own functions (`drawModel`, `stationFit`, `sparShift`, `shownParts`, `paddleMatrix`), so a
 * fault there shows here.
 */
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ATTACHMENTS, ATTACHMENT_IDS, HULL_TIERS, attachmentTransformForHull, seatTransformForHull } from '../../../src/data/canoe.ts';
import type { AttachmentId } from '../../../src/data/index.ts';
import { buildAttachment } from '../../../src/look/attachments.ts';
import { makeHullShape } from '../../../src/look/b2/canoe.js';
import { ASHORE, attachmentIdOf, bladeOf, boxIn, clearRails, drawModel, hullIdOf, paddleMatrix, propFrameOf, railProfile, shownParts, sparShift, stationFit } from '../../../src/look/soft/canoe.ts';
import type { Drawn, RailProfile } from '../../../src/look/soft/canoe.ts';
import type { Model, ModelPart } from '../../../src/look/soft/models.ts';
import { loadShipped, rowOf, shippedRows, trianglesOf } from './canoe-files.ts';
import type { CanoeRow, Triangles } from './canoe-files.ts';

/** The old look's lift of a seated figure over the seat's top (`look/canoe.ts` `SEAT_LIFT`). */
export const SEAT_LIFT = 0.035;

const rows = shippedRows();

/** A shipped file as the game's library makes a model of it (`models.ts` `readFile`): node transforms baked into each part. */
export async function modelOf(id: string): Promise<{ model: Model; row: CanoeRow }> {
  const row = rowOf(id, rows);
  const gltf = await loadShipped(row.url);
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const parts: ModelPart[] = [];
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrixWorld);
    parts.push({ geometry, material: new THREE.MeshStandardMaterial(), name: mesh.name || object.parent?.name || '' });
  });
  const triangles = parts.reduce((sum, part) => sum + (part.geometry.index ? part.geometry.index.count : part.geometry.getAttribute('position').count) / 3, 0);
  const box = row.box ?? [0, 0, 0, 0, 0, 0];
  return { model: { id, file: row.file, exact: true, parts, far: null, height: box[4] - box[1], box, triangles, scene: null, clips: [] }, row };
}

/** The attachments a tier can carry (its rules' minimum). */
export function carried(tier: number): AttachmentId[] {
  return ATTACHMENT_IDS.filter((id) => ATTACHMENTS[id].minimumHullTier <= tier);
}

export interface CanoeScene {
  canoe: THREE.Group;
  hull: Drawn;
  /** The hull's own parts by name, in canoe space (the drawn hull merges what never moves). */
  hullParts: Map<string, Triangles>;
  rails: RailProfile;
  things: Map<AttachmentId, Drawn>;
}

/** The hull and every given attachment, in canoe space, the moving parts set for `state`. */
export async function canoeScene(tier: number, attachments: readonly AttachmentId[], state: { sailRaised: boolean; beached: boolean }): Promise<CanoeScene> {
  const canoe = new THREE.Group();
  const { model: hullModel, row: hullRow } = await modelOf(hullIdOf(tier));
  const hull = drawModel(hullModel, hullRow.pivots ?? {}, false);
  hull.root.position.y = -HULL_TIERS[tier].dimensions.draft;
  canoe.add(hull.root);
  const rails = railProfile(hullModel.parts.find((part) => part.name === 'rails')!.geometry, HULL_TIERS[tier].dimensions.draft);
  const hullParts = new Map<string, Triangles>();
  for (const part of hullModel.parts) {
    const mesh = new THREE.Mesh(part.geometry);
    mesh.position.y = -HULL_TIERS[tier].dimensions.draft;
    mesh.updateMatrixWorld(true);
    hullParts.set(part.name, trianglesOf(mesh));
  }
  const dimensions = HULL_TIERS[tier].dimensions;
  const shape = makeHullShape(dimensions);
  const things = new Map<AttachmentId, Drawn>();
  for (const key of attachments) {
    const transform = attachmentTransformForHull(key, tier);
    const holder = new THREE.Group();
    holder.position.set(...transform.position);
    holder.rotation.set(...transform.rotation);
    canoe.add(holder);
    const { model, row } = await modelOf(attachmentIdOf(key));
    const drawn = drawModel(model, row.pivots ?? {}, false);
    if (ASHORE.has(key)) {
      const piece = buildAttachment(key, { hullTier: tier, shape, halfBeam: dimensions.beam / 2, gunwaleY: dimensions.depth - dimensions.draft, mount: transform.position, rotation: transform.rotation });
      holder.add(piece.object);
      canoe.updateMatrixWorld(true);
      stationFit(model.box, boxIn(holder, holder), drawn.root, holder.position.x);
      holder.remove(piece.object);
    }
    if (key === 'outrigger_port' || key === 'outrigger_starboard') {
      const spar = drawn.parts.get('spar_aft');
      if (spar) spar.position.z += sparShift(tier);
    }
    for (const [name, show] of Object.entries(shownParts(key, state))) {
      const part = drawn.parts.get(name);
      if (part) part.visible = show;
    }
    holder.add(drawn.root);
    things.set(key, drawn);
  }
  canoe.updateMatrixWorld(true);
  return { canoe, hull, hullParts, rails, things };
}

export interface Seated {
  body: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  clips: THREE.AnimationClip[];
  /** The figure's own skin (props left out), and the paddle model placed each pose. */
  skin: THREE.SkinnedMesh[];
  paddle: Drawn;
  pose(clip: string, time: number): void;
  /** Take the figure and its paddle off the canoe. */
  remove(): void;
}

/** A crew figure on a seat, as the old look seats its root and the soft figures dress it, with the paddle model. */
export async function seatFigure(scene: Pick<CanoeScene, 'canoe' | 'rails'>, tier: number, seat: number, options: { figureId?: string; clearRails?: boolean } = {}): Promise<Seated> {
  const { canoe } = scene;
  const figureId = options.figureId ?? 'crew/player-1';
  const gltf = await loadShipped(rowOf(figureId, rows).url);
  // The old look: the hull's space is canoe space turned half round; the root sits on the seat in it.
  const hullSpace = new THREE.Group();
  hullSpace.rotation.y = Math.PI;
  canoe.add(hullSpace);
  const root = new THREE.Group();
  const transform = seatTransformForHull(tier, seat);
  root.position.set(-transform.position[0], transform.position[1] + SEAT_LIFT, -transform.position[2]);
  hullSpace.add(root);
  // The soft figure (`figure.ts` `wear`): the model turned half round inside the root.
  const body = cloneSkinned(gltf.scene);
  body.rotation.y = Math.PI;
  root.add(body);
  const skin: THREE.SkinnedMesh[] = [];
  let prop: THREE.SkinnedMesh | null = null;
  body.traverse((object) => {
    const mesh = object as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    if (/^prop_?paddle/i.test(mesh.name)) prop = mesh;
    else if (!/^(prop|held|park)_/i.test(mesh.name)) skin.push(mesh);
  });
  const propMesh = prop as THREE.SkinnedMesh | null;
  if (!propMesh) throw new Error(`${figureId} has no prop_paddle`);
  const bone = propMesh.skeleton.bones.findIndex((each) => each.name.replace(/[^a-z]/gi, '').toLowerCase() === 'proppaddle');
  const { model, row } = await modelOf('item/paddle');
  const paddle = drawModel(model, row.pivots ?? {}, false);
  paddle.root.matrixAutoUpdate = false;
  canoe.add(paddle.root);
  const frame = propFrameOf(row.pivots?.grip ?? [0, 1.4, 0]);
  const gripHeight = row.pivots?.grip?.[1] ?? 1.4;
  const blade = bladeOf(model);
  const mixer = new THREE.AnimationMixer(body);
  const pose = (clip: string, time: number): void => {
    mixer.stopAllAction();
    const found = gltf.animations.find((each) => each.name === clip);
    if (!found) throw new Error(`${figureId} has no clip ${clip}`);
    mixer.clipAction(found).play();
    mixer.setTime(time);
    canoe.updateMatrixWorld(true);
    // The soft canoe keeps the paddle in a group whose parent is the scene: here the canoe is the world.
    paddleMatrix(propMesh, bone, frame, paddle.root.matrix);
    if (options.clearRails !== false) clearRails(paddle.root.matrix, gripHeight, blade, scene.rails);
    paddle.root.matrixWorldNeedsUpdate = true;
    canoe.updateMatrixWorld(true);
  };
  const remove = (): void => {
    hullSpace.removeFromParent();
    paddle.root.removeFromParent();
  };
  return { body, mixer, clips: gltf.animations, skin, paddle, pose, remove };
}
