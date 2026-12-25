import { Frustum, InstancedMesh, Mesh, PerspectiveCamera, Vector3, Vector4 } from 'three';
import { afterEach, expect, it } from 'vitest';
import { ISLANDS_BY_ID } from '../../src/data/index.ts';
import { dressingAnchors, terrainHeight, waterRoughnessAt, waveHeight } from '../../src/sim/index.ts';
import { disposeDressing, dressIsland } from '../../src/look/world/dressing.ts';
import { clearDistance } from '../../src/look/world/distance.ts';
import { updateHerons, waderContacts } from '../../src/look/world/wader.ts';

const marsh = ISLANDS_BY_ID.heron_marsh;
const birds = dressingAnchors(marsh).filter(a => a.kind === 'heron');

afterEach(() => {
  disposeDressing();
  clearDistance();
});

it('draws one batch at the solid anchors and borrows only spare triangles for the nearest plumage', () => {
  const { close } = dressIsland(marsh);
  const far = close.getObjectByName('heron') as InstancedMesh;
  const near = close.getObjectByName('Marsh herons') as Mesh;
  const base = far.count * far.geometry.attributes.position.count / 3;
  expect(base).toBeLessThanOrEqual(300 * birds.length);
  const eye = new Vector3();
  const { position, normal } = near.geometry.attributes;
  const vertex = new Vector3();
  const index = near.geometry.index!;
  for (const bird of birds) {
    eye.set(bird.x, 1.5, bird.z);
    for (const spare of [0, 3500, 24000]) {
      updateHerons(eye, spare);
      expect(near.visible).toBe(true);
      expect(far.visible).toBe(false);
      const count = near.geometry.drawRange.count;
      expect(count / 3).toBeLessThanOrEqual(base + spare);
      const crowns = birds.map(() => 0);
      const feet = new Set<number>();
      let minNormal = 1;
      for (let i = 0; i < count; i++) {
        const v = index.getX(i);
        minNormal = Math.min(minNormal, vertex.fromBufferAttribute(normal, v).lengthSq());
        vertex.fromBufferAttribute(position, v).add(near.position);
        const b = birds.findIndex(a => Math.hypot(vertex.x - a.x, vertex.z - a.z) < 1);
        if (b < 0) throw new Error('Vertex outside its wading bird');
        crowns[b] = Math.max(crowns[b], vertex.y);
        if (spare && birds[b] === bird && vertex.y < -.01) {
          const depth = terrainHeight(vertex.x, vertex.z) - vertex.y;
          expect(depth).toBeGreaterThanOrEqual(0);
          expect(depth).toBeLessThan(.012);
          const side = (vertex.x - bird.x) * Math.cos(bird.yaw) - (vertex.z - bird.z) * Math.sin(bird.yaw);
          feet.add(Math.sign(side));
        }
      }
      if (spare) expect(feet).toEqual(new Set([-1, 1]));
      expect(minNormal).toBeGreaterThan(.999);
      expect(crowns.every(h => h > 1.1 && h < 1.45)).toBe(true);
      expect(new Set(crowns.map(h => h.toFixed(2))).size).toBe(4);
      if (spare >= 3500) expect(count / 3).toBeGreaterThan(base + 2400);
    }
  }
  updateHerons(eye.set(0, 0, 0), 24000);
  expect(far.visible).toBe(true);
  expect(near.visible).toBe(false);
  near.geometry.dispose();
});

it('holds detail at the same apparent height under zoom and only spends spare triangles inside the frame', () => {
  const { close } = dressIsland(marsh);
  const near = close.getObjectByName('Marsh herons') as Mesh;
  const { x, z } = birds[3];
  const camera = new PerspectiveCamera(46.7, 16 / 9, .01, 140);
  const target = new Vector3(x, .68, z);
  const view = (fov: number, metres: number, spare = 3500, away = false) => {
    camera.position.set(x, 1.5, z + metres);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.lookAt(away ? new Vector3(x, 1.5, z + metres + 1) : target);
    camera.updateMatrixWorld();
    const frame = new Frustum().setFromProjectionMatrix(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse));
    updateHerons(camera.position, spare, camera.projectionMatrix.elements[5], frame);
    return near.geometry.drawRange.count / 3;
  };
  const base = view(46.7, 14);
  const detailed = view(46.7, 10);
  expect(detailed - base).toBeGreaterThan(2400);
  expect(view(46.7, 12)).toBe(detailed);
  expect(view(46.7, 14)).toBe(base);
  expect(view(7, 14)).toBe(detailed);
  expect(view(7, 70)).toBe(detailed);
  expect(view(7, 14, 3500, true)).toBe(base);
  expect(view(7, 14, 0)).toBe(base);
  near.geometry.dispose();
});

it('keeps existing swimmer slots and intersects each shin with the wave in camera view', () => {
  const rings = Array.from({ length: 8 }, () => new Vector4(7, 7, 7, 7));
  const wet = rings.map(v => v.clone());
  const camera = new PerspectiveCamera(35, 1, .01, 4);
  const frustum = new Frustum();
  const { x, z } = birds[2];
  camera.position.set(x, 1, z + 2);
  const draw = (direction: number, time: number, start: number) => {
    camera.lookAt(x, 0, z + direction);
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse));
    return waderContacts(rings, wet, start, camera.position, frustum, time, 0);
  };
  expect(draw(5, 450, 6)).toBe(6);
  expect(draw(0, 450, 7)).toBe(7);
  expect(draw(0, 450, 6)).toBe(8);
  for (const mark of [...rings.slice(0, 6), ...wet.slice(0, 6)]) expect(mark.toArray()).toEqual([7, 7, 7, 7]);
  const before = rings[6].clone();
  for (const time of [450, 451]) {
    expect(draw(0, time, 6)).toBe(8);
    for (let i = 6; i < 8; i++) {
      const r = rings[i], w = wet[i];
      const wave = waveHeight(r.x, r.y, time, waterRoughnessAt(r.x, r.y, 0));
      expect(Math.hypot(x - r.x, z - r.y)).toBeLessThan(.24);
      expect(w.z).toBeGreaterThan(0);
      expect(w.z - wave).toBeGreaterThan(0);
      expect(wave - w.z).toBeCloseTo(terrainHeight(w.x, w.y), 4);
      expect(w.w).toBeCloseTo(.012);
    }
  }
  expect(rings[6].clone().sub(before).lengthSq()).toBeGreaterThan(.0000001);
});
