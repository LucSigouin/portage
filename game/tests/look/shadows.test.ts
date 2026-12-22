import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GU } from '../../src/look/b2/palette.js';
import { LocalShadows, nearbyTrees, shadowSize } from '../../src/look/shadows.ts';

describe('shore shadows', () => {
  it('follows the player setting and the performance ladder', () => {
    expect(shadowSize('off', 1, 1)).toBe(0);
    expect(shadowSize('high', 1, 0)).toBe(0);
    expect(shadowSize('low', 1, 1)).toBe(1024);
    expect(shadowSize('high', 0, 1)).toBe(1024);
    expect(shadowSize('high', 1, 1)).toBe(2048);
  });

  it('filters the shadow casters without changing forest instances used by the other passes', () => {
    const source = new THREE.InstancedMesh(undefined, undefined, 3);
    const local = new THREE.InstancedMesh(undefined, undefined, 3);
    for (const [i, x] of [21, 600, 25].entries()) source.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, 3));
    const before = source.instanceMatrix.array.slice();
    nearbyTrees(source, local, 22, 4);
    expect(local.count).toBe(2);
    expect(local.instanceMatrix.array[28]).toBe(25);
    expect(local.instanceMatrix.updateRanges).toEqual([{ start: 0, count: 32 }]);
    nearbyTrees(source, local, 2000, 0);
    expect(local.count).toBe(0);
    expect(local.instanceMatrix.updateRanges).toEqual([]);
    expect(source.count).toBe(3);
    expect(source.instanceMatrix.array).toEqual(before);
  });

  it('restores the target, exclusions and material on a failed render, and releases the depth map when disabled', () => {
    const shadows = new LocalShadows();
    const scene = new THREE.Scene();
    const original = new THREE.MeshBasicMaterial();
    scene.overrideMaterial = original;
    const visible = new THREE.Object3D();
    const hidden = new THREE.Object3D();
    hidden.visible = false;
    const screen = new THREE.WebGLRenderTarget();
    let target = screen;
    const renderer = {
      info: { render: { calls: 0, triangles: 0 } },
      getRenderTarget: () => target,
      setRenderTarget: (next: THREE.WebGLRenderTarget) => { target = next; },
      clear: () => {},
      render: () => {
        expect(visible.visible).toBe(false);
        expect(target).not.toBe(screen);
        throw Error('draw interrupted');
      },
    } as unknown as THREE.WebGLRenderer;
    const saved = [GU.uSunGlow.value, GU.uDark.value, GU.uVeil.value];
    try {
      [GU.uSunGlow.value, GU.uDark.value, GU.uVeil.value] = [1, 0, 0];
      const draw = (size: number) => shadows.render(renderer, scene, { x: 2, z: 5 }, size, null, [visible, hidden]);
      expect(() => draw(1024)).toThrow('draw interrupted');
      expect(target).toBe(screen);
      expect(scene.overrideMaterial).toBe(original);
      expect(visible.visible).toBe(true);
      expect(hidden.visible).toBe(false);
      expect(GU.uShadeDepth.value?.compareFunction).toBe(THREE.LessEqualCompare);
      draw(0);
      expect(GU.uShadeDepth.value).toBeNull();
      expect(GU.uShadeStrength.value).toBe(0);
    } finally {
      [GU.uSunGlow.value, GU.uDark.value, GU.uVeil.value] = saved;
      shadows.dispose();
      original.dispose();
      screen.dispose();
    }
  });
});
