import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { FOOTPRINT_BAND, NODE_SOLIDS } from '../../src/data/footprints.ts';
import { NODES, TUNING } from '../../src/data/index.ts';
import { nodeYaw, terrainHeight } from '../../src/sim/index.ts';
import { closeNode, disposeCloseArt, nodeDetail } from '../../src/look/close-art.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { nodeGeometry } from '../../src/look/nodes.ts';
import { instancedMesh } from '../../src/look/props.ts';

afterAll(disposeCloseArt);

// Minimum reach of actual ground contact on either side of the pivot.
// Test the bottom course under the floor/skids, and the keel along its length.
const bases = {
  stone_outcrop: { x: .85, z: .6, below: .003 },
  clay_bank: { x: .95, z: .45, below: .003 },
  driftwood_pile: { x: 1.1, z: .35, below: .012 },
  junk_heap: { x: .83, z: .54, below: .002 },
  garden_bed: { x: 1, z: .6, below: .003 },
  shed: { x: 1, z: .95, below: -.8 },
  machinery: { x: .64, z: .62, below: -.8 },
  boat_wreck: { x: 0, z: .65, below: .12 },
};
type Kind = keyof typeof bases;

function checkDrawing(kind: Kind, matrix: THREE.Matrix4, yaw: number, geometry: THREE.BufferGeometry, spent: boolean, label: string) {
  const { position, aGone } = geometry.attributes;
  const point = new THREE.Vector3();
  const crest = new THREE.Vector3(0, -Infinity, 0);
  const local = new THREE.Matrix4().makeRotationY(-yaw).multiply(matrix.clone().setPosition(0, 0, 0));
  const contact = new THREE.Box3();
  const base = bases[kind];
  let gap = -Infinity, protrusion = 0;
  for (let i = 0; i < position.count; i++) {
    if (aGone?.getX(i) === (spent ? 1 : -1)) continue;
    const u = position.getX(i), h = position.getY(i), v = position.getZ(i);
    if (h > crest.y) crest.set(u, h, v);
    // Check clearance in the original yawed collision frame, including the
    // sideways movement of a high rail or a branch after the drawing tips.
    point.set(u, h, v).applyMatrix4(local);
    const outside = NODE_SOLIDS[kind].every(([x, z, r]) =>
      (point.x - x) ** 2 + (point.z - z) ** 2 >= (r + TUNING.foot.bodyRadius) ** 2);
    const bearing = h <= base.below && (kind !== 'boat_wreck' || Math.abs(u) < .4);
    if (!outside && !bearing) continue;
    point.set(u, h, v).applyMatrix4(matrix);
    const height = point.y - nearGroundAt(point.x, point.z);
    if (outside && height >= FOOTPRINT_BAND.low && height <= FOOTPRINT_BAND.high) protrusion++;
    if (!bearing) continue;
    if (height <= 0) contact.expandByPoint(point.set(u, h, v));
    gap = Math.max(gap, height);
  }
  // A buried resource would pass the underside check alone.
  crest.applyMatrix4(matrix);
  expect(crest.y - nearGroundAt(crest.x, crest.z), label).toBeGreaterThan(.4);
  expect(protrusion, label).toBe(0);
  expect(Math.min(-contact.min.z, contact.max.z), label).toBeGreaterThan(base.z);
  if (kind !== 'boat_wreck') {
    expect(Math.min(-contact.min.x, contact.max.x), label).toBeGreaterThan(base.x);
    expect(gap, label).toBeLessThan(.005);
  }
}

describe('terrain support at the authored resource sites', () => {
  it.each(Object.keys(bases) as Kind[])('%s stays seated when approached, gathered and seen again from a distance', (kind) => {
    const sites = NODES.filter(n => n.typeId === kind);
    expect(sites.length).toBeGreaterThan(0);
    for (const { id, position: { x, z } } of sites) {
      const yaw = nodeYaw(id), y = Math.max(0, terrainHeight(x, z));
      const mid = instancedMesh(nodeGeometry(kind), [{ x, y, z, yaw, scale: 1 }], 47);
      const group = new THREE.Group().add(mid);
      const art = nodeDetail(mid, kind);
      const pose = new THREE.Matrix4();
      mid.getMatrixAt(0, pose);
      expect(pose.elements[12]).toBe(Math.fround(x));
      expect(pose.elements[14]).toBe(Math.fround(z));
      expect(pose.determinant()).toBeCloseTo(1, 5);
      if (kind === 'shed' || kind === 'machinery') expect(pose.elements[5]).toBe(1);

      for (const spent of [false, true]) {
        art.spent(0, spent);
        for (const close of [true, false]) {
          art.update(new THREE.Vector3(x, y, z + (close ? 0 : 80)));
          const visible = (group.children as THREE.InstancedMesh[]).filter(mesh => mesh.count);
          const label = [id, close ? 'close' : 'medium', spent ? 'spent' : 'ready'].join(' ');
          expect(visible, label).toHaveLength(1);
          const mesh = visible[0], matrix = new THREE.Matrix4();
          mesh.getMatrixAt(0, matrix);
          expect(matrix.elements, label).toEqual(pose.elements);
          expect(mesh.geometry.attributes.position).toBe((close ? closeNode(kind, spent) : nodeGeometry(kind)).attributes.position);
          expect(mesh.geometry.attributes.aInst.getY(0)).toBe(+spent);
          checkDrawing(kind, matrix, yaw, mesh.geometry, spent, label);
        }
      }
    }
  });
});
