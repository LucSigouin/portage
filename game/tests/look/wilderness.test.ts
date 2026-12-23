import * as THREE from 'three';
import { expect, it } from 'vitest';
import { sites, Wilderness } from '../../src/look/wilderness.ts';
import { newGame } from '../support.ts';

it('builds every wilderness drawing with finite ink data and releases the cached geometry', () => {
  const view = new Wilderness();
  const game = newGame();
  const eye = new THREE.Vector3();
  const drawings = new Set<THREE.BufferGeometry>();
  const disposed = new Set<THREE.BufferGeometry>();
  try {
    for (const site of sites) {
      eye.set(site.x, 2, site.z);
      game.time = 553;
      view.update(eye, game);
      const group = view.group.getObjectByName(site.name)!;
      expect(group.visible, site.name).toBe(true);
      group.traverse((part) => {
        if (!(part instanceof THREE.Mesh)) return;
        const geo = part.geometry as THREE.BufferGeometry;
        drawings.add(geo);
        geo.addEventListener('dispose', () => disposed.add(geo));
        for (const attr of ['position', 'normal', 'aColor', 'aInfo', 'aTex']) {
          const data = geo.getAttribute(attr);
          expect(data.count, site.name).toBeGreaterThan(0);
          expect(data.array.every(Number.isFinite), site.name + ' ' + attr).toBe(true);
        }
      });
      view.update(new THREE.Vector3(5000, 2, 5000), game);
      expect(view.group.children).toHaveLength(0);
      view.update(eye, game);
      expect(view.group.getObjectByName(site.name)).toBe(group);
    }
  } finally {
    view.dispose();
  }
  expect(drawings.size).toBeGreaterThan(sites.length);
  expect(disposed.size).toBe(drawings.size);
});
