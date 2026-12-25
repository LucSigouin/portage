import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { closeNode, disposeCloseArt } from '../../src/look/close-art.ts';
import { nodeGeometry } from '../../src/look/nodes.ts';

afterAll(disposeCloseArt);

describe('the message jar on its fire stone', () => {
  it.each(['close', 'distant'])('keeps the %s shoulder and lid in view from all sides', distance => {
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const ray = new THREE.Raycaster();
    for (const open of [false, true]) {
      const geometry = distance === 'close' ? closeNode('message_bottle', open) : nodeGeometry('message_bottle');
      const { position, aGone } = geometry.attributes;
      const mesh = new THREE.Mesh(geometry, material);
      expect(position.count / 3).toBeLessThanOrEqual(distance === 'distant' ? 128 : open ? 4278 : 6226);

      // Rays start outside the entire cairn. The first visible surface must be
      // the jar wall, including on the approach from behind the flat stone.
      for (const y of open ? [.2, .24] : [.2, .24, .288]) {
        for (let i = 0; i < 32; i++) {
          const angle = i * Math.PI / 16;
          const dir = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
          const origin = new THREE.Vector3(.032, y, .065).add(dir);
          ray.set(origin, dir.negate());
          const hit = ray.intersectObject(mesh).find(h => aGone?.getX(h.face!.a) !== (open ? 1 : -1));
          expect(hit?.distance).toBeGreaterThan(.87);
          expect(hit?.distance).toBeLessThan(.94);
        }
      }
    }
    material.dispose();
  });

  it.each(['close', 'distant'])('shows the paper through both faces of the %s jar only before opening', distance => {
    for (const open of [false, true]) {
      const geometry = distance === 'close' ? closeNode('message_bottle', open) : nodeGeometry('message_bottle');
      const { position, aColor, aGone } = geometry.attributes;
      const sides = new Set<number>();
      for (let i = 0; i < position.count; i++) {
        if (aGone?.getX(i) === (open ? 1 : -1)) continue;
        const y = position.getY(i), dz = position.getZ(i) - .065;
        if (y < .12 || y > .22 || Math.abs(position.getX(i) - .032) > .05 || Math.abs(dz) < .09) continue;
        // Warm cream paper, clear of the green glass and its white highlights.
        if (aColor.getY(i) > .5 && aColor.getX(i) - aColor.getZ(i) > .18) sides.add(Math.sign(dz));
      }
      expect(sides).toEqual(new Set(open ? [] : [-1, 1]));
    }
  });
});
