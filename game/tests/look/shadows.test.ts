import * as THREE from 'three';
import { soilContact } from '../../src/look/soil-contact.ts';
import { describe, expect, it } from 'vitest';
import { animalMaterial, boneTexture } from '../../src/look/animals/material.ts';
import { GU, inkMaterial, paintedCanopyMaterial, landmarkBoughMaterial } from '../../src/look/b2/palette.js';
import { KIND } from '../../src/look/b2/detail.js';
import { landmarkGeometry, landmarkFarGeometry, landmarkInk } from '../../src/look/landmarks.ts';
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

  it.each(['leaning_pine', 'struck_pine', 'blaze'] as const)('cuts only painted needles from %s', kind => {
    const painted = import.meta.env.MODE === 'beta';
    expect(landmarkInk(kind)).toBe(painted ? landmarkBoughMaterial : inkMaterial);
    expect(landmarkInk('campfire')).toBe(inkMaterial);
    if (!painted) return;
    const atlas = paintedCanopyMaterial.uniforms.tBoughs;
    expect(landmarkBoughMaterial.uniforms.tBoughs).toBe(atlas);
    expect(landmarkBoughMaterial.userData.mirror.uniforms.tBoughs).toBe(atlas);
    expect(landmarkBoughMaterial.defines.CANOPY).toBeUndefined();
    const near = landmarkGeometry(kind);
    for (const geometry of [near, landmarkFarGeometry(kind)]) {
      const { aTex, aInfo } = geometry.attributes;
      const cells = new Set<number>();
      let wood = 0;
      for (let i = 0; i < aTex.count; i += 3) {
        if (aTex.getZ(i) < 99) {
          if (aInfo.getZ(i) === KIND.BARK) wood++;
          continue;
        }
        if (aInfo.getZ(i) !== KIND.NEEDLE) throw Error('atlas applied to solid landmark');
        const u = (aTex.getX(i) + aTex.getX(i+1) + aTex.getX(i+2))/3;
        const v = (aTex.getY(i) + aTex.getY(i+1) + aTex.getY(i+2))/3;
        cells.add(Math.floor(u*4) + 4*Math.floor(v*2));
      }
      expect([...cells].sort()).toEqual(geometry === near ? [3,4] : []);
      if (geometry === near) expect(wood).toBeGreaterThan(0);
    }
  });

  it('restores the target, exclusions and material on a failed render, and releases the depth map when disabled', () => {
    const shadows = new LocalShadows();
    const scene = new THREE.Scene();
    const original = new THREE.MeshBasicMaterial();
    scene.overrideMaterial = original;
    const visible = new THREE.Object3D();
    const hidden = new THREE.Object3D();
    hidden.visible = false;
    const bones = boneTexture();
    const skin = animalMaterial(bones);
    const animal = new THREE.Mesh(new THREE.BufferGeometry(), skin);
    const branch = new THREE.Mesh(new THREE.BufferGeometry(), paintedCanopyMaterial);
    const landmark = new THREE.Mesh(new THREE.BufferGeometry(), landmarkBoughMaterial);
    scene.add(animal, branch, landmark);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(), skin);
    rail.userData.shadowStarts = [6];
    rail.userData.contacts = [soilContact(2, 5, 1, 0)];
    rail.name = 'frame';
    visible.add(rail);
    shadows.addGroundProps(scene, [rail]);
    const proxy = scene.getObjectByName('Shadow of frame') as THREE.Mesh;
    expect(proxy.geometry.getAttribute('position')).toBe(rail.geometry.getAttribute('position'));
    expect(proxy.geometry.drawRange.start).toBe(6);
    expect(proxy.visible).toBe(false);
    const screen = new THREE.WebGLRenderTarget();
    let target = screen;
    const renderer = {
      info: { render: { calls: 0, triangles: 0 } },
      getRenderTarget: () => target,
      setRenderTarget: (next: THREE.WebGLRenderTarget) => { target = next; },
      clear: () => {},
      render: () => {
        expect(visible.visible).toBe(false);
        expect(proxy.visible).toBe(true);
        expect(GU.uTimber.value).toEqual(rail.userData.contacts[0].frame);
        expect(GU.tRest.value).toBe(rail.userData.contacts[0].map);
        expect(target).not.toBe(screen);
        expect(animal.material.allowOverride).toBe(false);
        expect(animal.material.vertexShader).toContain('M = M * animalBone();');
        expect(animal.material.uniforms.tBones.value).toBe(bones);
        expect(branch.material.allowOverride).toBe(false);
        expect(branch.material.fragmentShader).toContain('texture(tBoughs');
        expect(landmark.material.allowOverride).toBe(false);
        expect(landmark.material.fragmentShader).toBe(branch.material.fragmentShader);
        expect(landmark.material.uniforms.tBoughs).toBe(branch.material.uniforms.tBoughs);
        expect(landmark.material.defines.CANOPY).toBeUndefined();
        expect(branch.material.defines.CANOPY).toBe(1);
        throw Error('draw interrupted');
      },
    } as unknown as THREE.WebGLRenderer;
    const saved = [GU.uSunGlow.value, GU.uDark.value, GU.uVeil.value];
    try {
      [GU.uSunGlow.value, GU.uDark.value, GU.uVeil.value] = [1, 0, 0];
      const draw = (size: number) => shadows.render(renderer, scene, { x: 2, z: 5 }, size, null, [visible, hidden]);
      expect(() => draw(1024)).toThrow('draw interrupted');
      expect(animal.material).toBe(skin);
      expect(branch.material).toBe(paintedCanopyMaterial);
      expect(landmark.material).toBe(landmarkBoughMaterial);
      expect(target).toBe(screen);
      expect(scene.overrideMaterial).toBe(original);
      expect(visible.visible).toBe(true);
      expect(proxy.visible).toBe(false);
      expect(hidden.visible).toBe(false);
      expect(GU.uShadeDepth.value?.compareFunction).toBe(THREE.LessEqualCompare);
      draw(0);
      expect(GU.uShadeDepth.value).toBeNull();
      expect(GU.uTimber.value.z).toBe(0);
      expect(GU.tRest.value).toBeNull();
      expect(GU.uShadeStrength.value).toBe(0);
    } finally {
      [GU.uSunGlow.value, GU.uDark.value, GU.uVeil.value] = saved;
      shadows.dispose();
      expect(proxy.parent).toBeNull();
      rail.geometry.dispose();
      rail.userData.contacts[0].map.dispose();
      skin.dispose();
      bones.dispose();
      animal.geometry.dispose();
      branch.geometry.dispose();
      landmark.geometry.dispose();
      original.dispose();
      screen.dispose();
    }
  });
});
