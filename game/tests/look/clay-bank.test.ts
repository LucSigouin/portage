import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { closeNode, disposeCloseArt } from '../../src/look/close-art.ts';
import { disposeNodes, nodeGeometry } from '../../src/look/nodes.ts';
import { KIND } from '../../src/look/b2/detail.js';
import { nodeSubject } from '../../src/viewer/subjects.ts';

afterAll(() => {
  disposeNodes();
  disposeCloseArt();
});

// Sample the centre of the seam between the two main roots. The missing
// material should leave a recess even before the shader washes out the ink.
function depth(geometry: THREE.BufferGeometry, spent: boolean): number {
  const { position, aInfo, aGone } = geometry.attributes;
  let front = -Infinity;
  for (let i = 0; i < position.count; i++) {
    if (aGone?.getX(i) === (spent ? 1 : -1) || aInfo.getZ(i) !== KIND.SOIL) continue;
    if (Math.abs(position.getX(i)) > .18 || position.getY(i) < .17 || position.getY(i) > .37) continue;
    front = Math.max(front, position.getZ(i));
  }
  expect(Number.isFinite(front)).toBe(true);
  return front;
}

describe('clay bank', () => {
  it('opens a hollow at both distances within the previous triangle costs', () => {
    const fresh = closeNode('clay_bank', false), spent = closeNode('clay_bank', true);
    const far = nodeGeometry('clay_bank');
    expect(depth(fresh, false) - depth(spent, true)).toBeGreaterThan(.24);
    expect(depth(far, false) - depth(far, true)).toBeGreaterThan(.24);
    expect(far.attributes.position.count / 3).toBeLessThanOrEqual(396);
    expect(fresh.attributes.position.count / 3).toBeLessThanOrEqual(2890);
    expect(spent.attributes.position.count / 3).toBeLessThanOrEqual(2058);
  });

  it.each([false, true])('faces the walking model toward the viewer (spent %s)', spent => {
    const subject = nodeSubject('clay_bank', spent);
    try {
      const mesh = subject.object!.children[0] as THREE.InstancedMesh;
      expect(mesh.geometry.attributes.position).toBe(closeNode('clay_bank', spent).attributes.position);
      expect(mesh.geometry.attributes.aInst.getY(0)).toBe(Number(spent));
      const pose = new THREE.Matrix4();
      mesh.getMatrixAt(0, pose);
      expect(new THREE.Vector3(0, 0, 1).transformDirection(pose).z).toBeCloseTo(-1);
      expect(subject.drawCalls).toBe(1);
    } finally {
      subject.dispose?.();
    }
  });
});
