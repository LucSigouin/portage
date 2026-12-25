import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TOMS_PADDLE } from '../../src/data/crossing.ts';
import { creek, obstacles, point, relative } from '../../src/data/river.ts';
import { KIND } from '../../src/look/b2/detail.js';
import { CrossingShore } from '../../src/look/crossing-shore.ts';
import { falls } from '../../src/look/river-art.ts';
import { clearDistance, noteEye } from '../../src/look/world/distance.ts';
import { riverBlocked } from '../../src/sim/river.ts';

describe('Cold Creek bedrock', () => {
  const group = new THREE.Group();
  falls({ group, animate: [] }, 4.7);
  group.position.set(creek.x, 0, creek.z);
  group.rotation.y = creek.angle;
  group.updateMatrixWorld();
  const rock = group.children[0] as THREE.Mesh;

  it('keeps the exposed stone on the pool side inside the collision shelf', () => {
    const shelf = obstacles.find(o => o.r === creek)!.parts;
    const p = rock.geometry.getAttribute('position');
    const ink = rock.geometry.getAttribute('aInfo');
    let margin = Infinity;
    for (let i = 0; i < p.count; i++) {
      if (ink.getZ(i) !== KIND.STONE || p.getZ(i) < 0 || p.getY(i) < -.2) continue;
      const at = point(creek, p.getX(i), p.getZ(i));
      margin = Math.min(margin, Math.max(...shelf.map(s => s.radius - Math.hypot(s.x - at.x, s.z - at.z))));
    }
    expect(Number.isFinite(margin)).toBe(true);
    expect(margin).toBeGreaterThan(0);
  });

  it('leaves Tom’s red blade visible from the pool within pickup range', () => {
    const shore = new CrossingShore();
    const pine = shore.group.getObjectByName('shore:paddle_pine')!;
    const water = group.getObjectByName('Creek cascade')!;
    const blade = shore.paddle.localToWorld(new THREE.Vector3(0, -3.2, 0));
    const { along, across } = relative(creek, TOMS_PADDLE.x, TOMS_PADDLE.z);
    for (const offset of [-3.6, 0, 3.6]) {
      const at = point(creek, along + offset, across + 8.15);
      expect(riverBlocked(at.x, at.z, .5)).toBe(false);
      expect(Math.hypot(at.x - TOMS_PADDLE.x, at.z - TOMS_PADDLE.z)).toBeLessThan(TOMS_PADDLE.reach);
      const eye = new THREE.Vector3(at.x, 1.65, at.z);
      noteEye(eye);
      shore.group.updateMatrixWorld();
      const ray = new THREE.Raycaster(eye, blade.clone().sub(eye).normalize(), 0, eye.distanceTo(blade));
      expect(ray.intersectObjects([pine, rock, water])).toHaveLength(0);
    }
    const cord = new THREE.Raycaster(shore.paddle.position, new THREE.Vector3(0, -1, 0), .05, 1.95);
    expect(cord.intersectObject(pine)).toHaveLength(0);
    clearDistance();
    shore.dispose();
  });
});
