/** The outfitted boat on the paint page. Use the playable drawings and
 * mounts. Build the rack, provisions and all unpainted gear just once. */
import * as THREE from 'three';
import { HULL_TIERS } from '../data/canoe.ts';
import { FINISH_IDS } from '../data/finishes.ts';
import type { FinishId } from '../data/finishes.ts';
import type { AttachmentId } from '../data/types.ts';
import { attachmentTransformForHull } from '../sim/index.ts';
import { buildAttachment } from './attachments.ts';
import { buildHull, buildStarterKit, makeHullShape } from './b2/canoe.js';
import { buildMends, buildSheets } from './canoe/mends.ts';
import { frameSubject, SKETCH_VIEW } from './canoe-sketch.ts';
import { drawSketchBatch } from './cast-sketch.ts';

export function finishDrawings(tier: number, parts: readonly AttachmentId[]) {
  const dimensions = HULL_TIERS[tier].dimensions;
  const shape = makeHullShape(dimensions);
  const boat = new THREE.Group();
  const base = (root: THREE.Group, mesh: THREE.Mesh) => {
    mesh.rotation.y = Math.PI;
    mesh.position.y = -dimensions.draft;
    root.add(mesh);
  };
  base(boat, buildStarterKit(shape));
  if (tier === 1) {
    base(boat, buildMends(shape));
    base(boat, buildSheets(shape));
  }
  function fit(parent: THREE.Group, id: AttachmentId, finish: FinishId) {
    const { position, rotation } = attachmentTransformForHull(id, tier);
    const piece = buildAttachment(id, {
      finish, hullTier: tier, shape, halfBeam: dimensions.beam / 2, gunwaleY: dimensions.depth - dimensions.draft,
      mount: position, rotation,
    });
    const mount = new THREE.Group();
    mount.position.set(...position);
    mount.rotation.set(...rotation);
    mount.add(piece.object);
    parent.add(mount);
    piece.update?.({ beached: true, sailRaised: true, lanternLit: false, rainProgress: 0 }, 1.7);
  }
  const coloured = (id: AttachmentId) => id === 'flag' || id === 'canopy' || id === 'mast_sail';
  for (const id of parts) if (!coloured(id)) fit(boat, id, 'pines');
  const choices = FINISH_IDS.map(finish => {
    const group = new THREE.Group();
    base(group, buildHull(shape, tier, finish));
    for (const id of parts) if (coloured(id)) fit(group, id, finish);
    boat.add(group);
    return group;
  });
  return {
    boat,
    show: (index: number) => choices.forEach((group, i) => { group.visible = i === index; }),
    dispose: () => boat.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); }),
  };
}

export function drawFinishes(tier: number, parts: readonly AttachmentId[]): HTMLCanvasElement[] | null {
  const { boat, show, dispose } = finishDrawings(tier, parts);
  try {
    const raised = parts.includes('mast_sail');
    const view = { ...SKETCH_VIEW, yaw: 73, pitch: raised ? 9 : 18, margin: .055 };
    const pixelWidth = 960, pixelHeight = raised ? 652 : 454;
    const camera = new THREE.PerspectiveCamera(view.lens, pixelWidth / pixelHeight);
    const scene = new THREE.Scene();
    scene.add(camera, boat);
    show(0);
    const metres = 2 * frameSubject(camera, boat, view) * Math.tan(camera.fov * Math.PI / 360);
    return drawSketchBatch({ pixelWidth, pixelHeight, sheetHeight: 1260 },
      scene, camera, metres, view, FINISH_IDS.length, show);
  } finally {
    dispose();
  }
}
