import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { creek, obstacles, point } from '../../src/data/river.ts';
import { GU } from '../../src/look/b2/palette.js';
import { falls } from '../../src/look/river-art.ts';

function creekWater() {
  const group = new THREE.Group();
  falls({ group, animate: [] }, 4.7);
  group.updateMatrixWorld();
  const mesh = (name: string) => group.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  return { face: mesh('Creek cascade'), spray: mesh('Creek spray') };
}

describe('Cold Creek', () => {
  it('shares the pause clock and keeps spray out of the depth buffer', () => {
    const { face, spray } = creekWater();
    for (const mesh of [face, spray]) {
      expect(mesh.material.uniforms.uTime).toBe(GU.uTime);
      expect(mesh.geometry.getAttribute('position').array.every(Number.isFinite)).toBe(true);
      expect(mesh.geometry.getAttribute('aTex').array.every(Number.isFinite)).toBe(true);
    }
    expect(spray.material.depthWrite).toBe(false);
    expect(spray.material.transparent).toBe(true);
  });

  it('varies droplet sizes without cropping the soft rim of the spray', () => {
    const { spray } = creekWater();
    const tex = spray.geometry.getAttribute('aTex');
    const scales = new Set<number>();
    const corners = new Set<string>();
    for (let i = 0; i < tex.count; i++) {
      if (tex.getZ(i) <= 3) continue;
      scales.add(tex.getZ(i) - 3);
      corners.add([tex.getX(i), tex.getY(i)].join(','));
    }
    expect(scales.size).toBeGreaterThan(1);
    expect(corners).toEqual(new Set(['-1,-1', '1,-1', '-1,1', '1,1']));
  });

  it('keeps opaque water within the rock shelf and leaves the foam to the lake', () => {
    const { face } = creekWater();
    const shelf = obstacles.find(o => o.r === creek)!.parts;
    const path = face.geometry.getAttribute('position');
    const flow = face.geometry.getAttribute('aTex');
    const p = new THREE.Vector3();
    let margin = Infinity;
    let hasOpaqueFoam = false;
    for (let i = 0; i < path.count; i++) {
      if (flow.getW(i) > .5) hasOpaqueFoam = true;
      if (path.getY(i) < 0) continue;
      p.fromBufferAttribute(path, i).applyMatrix4(face.matrixWorld);
      const at = point(creek, p.x, p.z);
      const inside = Math.max(...shelf.map(s => s.radius - Math.hypot(s.x - at.x, s.z - at.z)));
      margin = Math.min(margin, inside);
    }
    expect(hasOpaqueFoam).toBe(false);
    expect(Number.isFinite(margin)).toBe(true);
    expect(margin).toBeGreaterThan(0);
  });
});
