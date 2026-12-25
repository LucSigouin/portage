import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { closeNode, disposeCloseArt } from '../../src/look/close-art.ts';
import { disposeNodes, nodeGeometry } from '../../src/look/nodes.ts';
import { nodeSubject } from '../../src/viewer/subjects.ts';

afterAll(() => {
  disposeCloseArt();
  disposeNodes();
});

// The brass elbow sits forward of the broken bed rail. It should mark
// fresh salvage at both distances, even before the spent wash is applied.
function flueHeight(mesh: THREE.BufferGeometry, spent: boolean) {
  const { position, aGone } = mesh.attributes;
  let high = 0;
  for (let i = 0; i < position.count; i++) {
    if (aGone?.getX(i) === (spent ? 1 : -1)) continue;
    if (position.getX(i) > .18 && position.getZ(i) > -.36) high = Math.max(high, position.getY(i));
  }
  return high;
}

describe('camp dump', () => {
  it('removes the stove pipe at both distances within the original mesh budgets', () => {
    const far = nodeGeometry('junk_heap');
    const fresh = closeNode('junk_heap', false), spent = closeNode('junk_heap', true);
    expect(flueHeight(far, false)).toBeGreaterThan(1.46);
    expect(flueHeight(far, false)).toBeCloseTo(flueHeight(fresh, false), 1);
    expect(flueHeight(far, true)).toBeLessThan(1);
    expect(flueHeight(spent, true)).toBeLessThan(1);
    expect(far.attributes.position.count / 3).toBeLessThanOrEqual(436);
    expect(fresh.attributes.position.count / 3).toBeLessThanOrEqual(4494);
    expect(spent.attributes.position.count / 3).toBeLessThanOrEqual(3780);
  });

  it('rests the flattened casing across the soil after picking', () => {
    const { position, aInfo } = closeNode('junk_heap', true).attributes;
    // The outermost tread gives us the wheel's ink group, including the
    // rubber between treads, without counting any of the grass at its foot.
    let rim = 0;
    for (let i = 1; i < position.count; i++) {
      if (position.getX(i) > position.getX(rim)) rim = i;
    }
    const wheel = aInfo.getX(rim);
    let left = Infinity, right = -Infinity;
    for (let i = 0; i < position.count; i++) {
      if (aInfo.getX(i) !== wheel || position.getY(i) > .015) continue;
      left = Math.min(left, position.getX(i));
      right = Math.max(right, position.getX(i));
    }
    expect(right - left).toBeGreaterThan(.3);
  });

  it.each([false, true])('sets the close drawing on the viewer floor without flattening the field model (spent %s)', spent => {
    const field = closeNode('junk_heap', spent);
    const subject = nodeSubject('junk_heap', spent);
    try {
      const mesh = subject.object!.children[0] as THREE.InstancedMesh;
      expect(subject.drawCalls).toBe(1);
      expect(mesh.geometry.attributes.aInst.getY(0)).toBe(+spent);
      expect(mesh.geometry.attributes.aColor).toBe(field.attributes.aColor);
      field.computeBoundingBox();
      mesh.geometry.computeBoundingBox();
      expect(field.boundingBox!.min.y).toBeLessThan(-.08);
      expect(mesh.geometry.boundingBox!.min.y).toBe(0);
      expect(mesh.geometry.boundingBox!.max.y).toBe(field.boundingBox!.max.y);
    } finally {
      subject.dispose?.();
    }
  });
});
