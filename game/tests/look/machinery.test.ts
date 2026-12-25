import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { FOOTPRINT_BAND, NODE_SOLIDS } from '../../src/data/footprints.ts';
import { ISLANDS_BY_ID, TUNING } from '../../src/data/index.ts';
import { nodeYaw } from '../../src/sim/solids.ts';
import { closeNode, disposeCloseArt } from '../../src/look/close-art.ts';
import { disposeNodes, nodeGeometry } from '../../src/look/nodes.ts';
import { nodeSubject } from '../../src/viewer/subjects.ts';

afterAll(() => {
  disposeNodes();
  disposeCloseArt();
});

// Sample the opening between the bearings. The shaft stays put when
// stripped, but the winding and hook should leave with the drum.
function projection(geometry: THREE.BufferGeometry, spent: boolean): number {
  const { position, aGone } = geometry.attributes;
  let front = -Infinity;
  // The axle spans the opening in one piece. Probe the interior of
  // each triangle, as both end caps are hidden inside the bearings.
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 3) {
    if (aGone?.getX(i) === (spent ? 1 : -1)) continue;
    const p = a.fromBufferAttribute(position, i).add(b.fromBufferAttribute(position, i + 1))
      .add(c.fromBufferAttribute(position, i + 2)).divideScalar(3);
    if (Math.abs(p.x) > .365 || Math.abs(p.y - .7) > .105) continue;
    front = Math.max(front, p.z);
  }
  return front;
}

describe('belt-driven machinery', () => {
  it('exposes the bare shaft at both distances within the previous peak triangle costs', () => {
    const far = nodeGeometry('machinery');
    expect(far.attributes.position.count / 3).toBeLessThanOrEqual(832);
    for (const spent of [false, true]) {
      const near = closeNode('machinery', spent);
      expect(near.attributes.position.count / 3).toBeLessThanOrEqual(3992);
      for (const drawing of [near, far]) {
        const depth = projection(drawing, spent);
        if (spent) {
          expect(depth).toBeGreaterThan(.24);
          expect(depth).toBeLessThan(.29);
        } else expect(depth).toBeGreaterThan(.4);
      }
    }
  });

  it('keeps the Boom Bay sleepers clear of the headframe and the drive inside walking clearance', () => {
    const id = 'boom_bay.machinery.1';
    const island = ISLANDS_BY_ID.boom_bay;
    const logs = island.landmarks.find(l => l.kind === 'boom_logs')!;
    // In boom.ts the reel stands at (4, 4.6), turned -.064 radians.
    // The power unit is 1.8 m along the original timber line from it.
    const angle = nodeYaw(id) + logs.bearing + island.rotation + .064;
    let gap = Infinity, overhang = 0;
    for (const drawing of [nodeGeometry('machinery'), closeNode('machinery', true), closeNode('machinery', false)]) {
      const p = drawing.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
        const fromReel = 1.8 * Math.cos(.064) + x * Math.cos(angle) + z * Math.sin(angle);
        gap = Math.min(gap, fromReel - (.85 + .245 / 2));
        if (y < FOOTPRINT_BAND.low || y > FOOTPRINT_BAND.high) continue;
        const distance = Math.min(...NODE_SOLIDS.machinery.map(([a, b, r]) => Math.hypot(x - a, z - b) - r));
        overhang = Math.max(overhang, distance);
      }
    }
    expect(gap).toBeGreaterThan(.05);
    expect(overhang).toBeLessThan(TUNING.foot.bodyRadius);
  });

  it.each([false, true])('shows the deck at floor level without shortening the field piers (spent %s)', spent => {
    const subject = nodeSubject('machinery', spent);
    try {
      const mesh = subject.object!.children[0] as THREE.InstancedMesh;
      const field = closeNode('machinery', spent);
      expect(subject.drawCalls).toBe(1);
      expect(mesh.geometry.attributes.aColor).toBe(field.attributes.aColor);
      expect(mesh.geometry.attributes.aInst.getY(0)).toBe(Number(spent));
      const floor = (g: THREE.BufferGeometry) => new THREE.Box3()
        .setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute).min.y;
      expect(floor(mesh.geometry)).toBeGreaterThan(-.1);
      expect(floor(field)).toBeLessThan(-.8);
    } finally {
      subject.dispose();
    }
  });
});
