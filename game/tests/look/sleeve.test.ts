/** Exercise the actual meshes posed by the paddler, including the tightly
 * bent arms at rest and the extension at the end of each stroke. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS } from '../../src/data/index.ts';
import { createCrew } from '../../src/look/b2/canoe.js';

describe('the two joins of a moving sleeve', () => {
  for (const who of CHARACTER_IDS) it(`${who} keeps both edges sewn shut and the cloth right side out`, () => {
    const figure = createCrew(undefined, who);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const n = new THREE.Vector3(), m = new THREE.Vector3();
    let worst = 0, alignment = 1;
    function inspect() {
      figure.root.updateMatrixWorld(true);
      for (const { upper, fore, elbow } of [figure.paddler.L, figure.paddler.R]) {
        const positions = elbow.geometry.getAttribute('position');
        const normals = elbow.geometry.getAttribute('normal');
        const fabric = elbow.geometry.getAttribute('aTex');
        let first = Infinity, last = -Infinity;
        for (let i = 0; i < positions.count; i += 3) {
          a.fromBufferAttribute(positions, i);
          b.fromBufferAttribute(positions, i + 1).sub(a);
          c.fromBufferAttribute(positions, i + 2).sub(a);
          n.crossVectors(b, c).normalize();
          m.fromBufferAttribute(normals, i).add(a.fromBufferAttribute(normals, i + 1)).add(a.fromBufferAttribute(normals, i + 2));
          alignment = Math.min(alignment, n.dot(m.normalize()));
          first = Math.min(first, fabric.getY(i));
          last = Math.max(last, fabric.getY(i + 2));
        }
        for (const [edge, sleeve] of [[first, upper], [last, fore]] as const) {
          const cloth = sleeve.geometry.getAttribute('position');
          const matched = new Set<number>();
          for (let i = 0; i < positions.count; i++) {
            if (fabric.getY(i) !== edge) continue;
            a.fromBufferAttribute(positions, i).applyMatrix4(elbow.matrixWorld);
            let nearest = Infinity;
            for (let j = 0; j < cloth.count; j++) {
              if (cloth.getY(j) !== 0) continue;
              b.fromBufferAttribute(cloth, j).applyMatrix4(sleeve.matrixWorld);
              nearest = Math.min(nearest, a.distanceTo(b));
            }
            worst = Math.max(worst, nearest);
            matched.add(Math.atan2(fabric.getX(i), fabric.getZ(i)));
          }
          expect(matched.size).toBe(14);
        }
      }
    }
    figure.stand(0);
    inspect();
    for (let frame = 0; frame < 36; frame++) {
      const t = frame / 36;
      figure.stand(t, 2 * Math.PI * t, 1);
      inspect();
      for (const side of [-1, 1]) {
        figure.paddle(t, t, 1, side);
        inspect();
      }
    }
    expect(worst).toBeLessThan(1e-6);
    expect(alignment).toBeGreaterThan(.7);
  });
});

// The clearance capsules miss the moustache and beard curls. Test both
// directions of edge against face on the actual triangles in neck space.
it('the Trapper reaches around his face, even between outrigger spars', () => {
  const figure = createCrew(undefined, 'trapper');
  const body = figure.root.children[0].children[0] as THREE.SkinnedMesh;
  const { position, skinWeight } = body.geometry.attributes;
  const portrait = [];
  for (let i = 0; i < position.count; i += 3) {
    if (!skinWeight.getY(i)) continue;
    const points = [0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(position, i + j));
    portrait.push({ points, bounds: new THREE.Box3().setFromPoints(points) });
  }
  expect(portrait.length).toBeGreaterThan(0);
  const ray = new THREE.Ray(), hit = new THREE.Vector3();
  function cuts(edge: THREE.Vector3[], face: THREE.Vector3[]): boolean {
    for (let i = 0; i < 3; i++) {
      ray.origin.copy(edge[i]);
      ray.direction.subVectors(edge[(i + 1) % 3], edge[i]);
      if (ray.intersectTriangle(face[0], face[1], face[2], false, hit)
        && ray.origin.distanceToSquared(hit) <= ray.direction.lengthSq()) return true;
    }
    return false;
  }
  const cloth = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const box = new THREE.Box3();
  const neck = body.skeleton.bones[1];
  for (const side of [-1, 1]) for (const deck of [false, true]) for (let i = 0; i < 20; i++) {
    const phase = i / 20;
    if (deck && phase > .6) continue; // In the well the pull runs backwards for recovery.
    figure.paddle(0, phase, 1, side, { seat: 2, kneel: 1, beam: .525,
      ...(deck ? { well: .755, span: [-.08, .705] as [number, number] } : {}) });
    figure.root.updateMatrixWorld(true);
    const local = body.matrixWorld.clone().multiply(neck.matrixWorld).multiply(body.skeleton.boneInverses[1]).invert();
    const { upper, fore, elbow, mitt } = side === 1 ? figure.paddler.R : figure.paddler.L;
    for (const mesh of [upper, elbow, fore, mitt]) {
      const transform = local.clone().multiply(mesh.matrixWorld);
      const vertices = mesh.geometry.getAttribute('position');
      box.setFromBufferAttribute(vertices as THREE.BufferAttribute).applyMatrix4(transform);
      const nearby = portrait.filter(t => box.intersectsBox(t.bounds));
      for (let j = 0; j < vertices.count; j += 3) {
        for (let k = 0; k < 3; k++) cloth[k].fromBufferAttribute(vertices, j + k).applyMatrix4(transform);
        box.setFromPoints(cloth);
        for (const { points, bounds } of nearby) {
          if (box.intersectsBox(bounds) && (cuts(points, cloth) || cuts(cloth, points))) {
            throw new Error(`Sleeve through face at phase ${phase}, side ${side}, deck ${deck}`);
          }
        }
      }
    }
  }
});
