import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Animals } from '../../src/look/animals/index.ts';
import { placementMatrix } from '../../src/look/animals/rig.ts';
import { KIND } from '../../src/look/b2/detail.js';
import { THIN } from '../../src/look/b2/geo.js';
import { nearGroundAt } from '../../src/look/ground.ts';
import { createGame } from '../../src/sim/index.ts';

it('packs each tapered otter slide against its own visible bank, including the shell fragments', () => {
  const flock = new Animals();
  const state = createGame(268035985);
  const camera = new THREE.PerspectiveCamera(60, 1.6, .3, 1700);
  const slides = flock.animals.filter(a => a.model === 'otterSlide');
  expect(slides.map(a => a.id)).toEqual(expect.arrayContaining(['sign.slide.otter_rock', 'sign.slide.dam_crest', 'sign.slide.boom_bay']));
  // Isolate the slides in this batch and visit the first again after repacking.
  flock.animals.splice(0, flock.animals.length, ...slides);
  const geometry = flock.mesh.geometry;
  const { position, normal, aInfo } = geometry.attributes;
  for (const slide of [...slides, slides[0]]) {
    const at = slide.at;
    camera.position.set(at.x + 5, at.y + 4, at.z + 1);
    camera.lookAt(at.x, at.y, at.z);
    const report = flock.update(state, camera);
    expect(report.list.map(a => a.id)).toEqual([slide.id]);
    expect(report.triangles).toBeLessThanOrEqual(108);
    const transform = placementMatrix(at, new THREE.Matrix4());
    const flat = placementMatrix({ ...at, pitch: 0, roll: 0 }, new THREE.Matrix4()).invert();
    const vertex = (i: number) => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(transform);
    const bits = new Map<number, number[]>();
    const top: number[] = [], middle: number[] = [], toe: number[] = [];
    const lane = new THREE.Box3();
    const groundGap = (p: THREE.Vector3) => p.y - nearGroundAt(p.x, p.z);
    for (let i = 0; i < geometry.drawRange.count; i += 3) {
      const id = aInfo.getX(i);
      const points = [vertex(i), vertex(i + 1), vertex(i + 2)];
      if (aInfo.getZ(i) !== KIND.SLIDE) {
        if (!bits.has(id)) bits.set(id, []);
        bits.get(id)!.push(...points.map(groundGap));
        continue;
      }
      expect(id).toBe(THIN);
      expect(new THREE.Vector3().fromBufferAttribute(normal, i).transformDirection(transform).y).toBeGreaterThan(.7);
      const centre = new THREE.Triangle(...points).getMidpoint(new THREE.Vector3());
      for (const p of [...points, centre]) {
        lane.expandByPoint(p);
        expect(Math.abs(groundGap(p)), slide.id).toBeLessThan(.02);
      }
      for (const p of points) {
        const { x, z } = p.applyMatrix4(flat);
        if (z > 2.3) top.push(x);
        if (Math.abs(z) < .2) middle.push(x);
        if (z < -.9) toe.push(x);
      }
    }
    const width = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
    expect(width(middle)).toBeGreaterThan(.35);
    for (const end of [top, toe]) {
      expect(width(end)).toBeGreaterThan(0);
      expect(width(end)).toBeLessThan(width(middle) / 3);
    }
    expect(lane.max.y).toBeGreaterThan(.18);
    expect(lane.min.y).toBeLessThan(-.04);
    expect(bits.size).toBe(5);
    for (const bit of bits.values()) {
      expect(Math.min(...bit)).toBeLessThan(0);
      expect(Math.max(...bit)).toBeGreaterThan(.01);
      expect(Math.max(...bit)).toBeLessThan(.03);
    }
  }
  geometry.dispose();
});
