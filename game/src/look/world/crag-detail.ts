import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ISLANDS } from '../../data/world.ts';
import { dressingSolids } from '../../sim/solids.ts';
import type { SolidCircle } from '../../sim/solids.ts';
import { Builder, THIN } from '../b2/geo.js';
import { KIND } from '../b2/detail.js';
import { GU } from '../b2/palette.js';
import { nearGroundAt } from '../ground.ts';
import { watchDistance } from './distance.ts';

type Crag = {
  centre: THREE.Vector3;
  batch: THREE.InstancedMesh;
  index: number;
  model: () => THREE.BufferGeometry;
  close?: THREE.Mesh;
};
const crags: Crag[] = [];
let active: Crag | undefined;

// Bake the contact wash once per outcrop, following the actual slope.
// Sample a patch across the rock instead of querying the map per vertex.
function dampFoot(part: THREE.BufferGeometry, centre: THREE.Vector3): THREE.BufferGeometry {
  const { position, aColor, normal } = part.attributes;
  const ground: number[] = [];
  const step = 2;
  for (let z = -3; z <= 3; z++)
    for (let x = -3; x <= 3; x++) {
      ground.push(nearGroundAt(centre.x + x * step, centre.z + z * step) - centre.y);
    }
  const { lerp, smoothstep, clamp } = THREE.MathUtils;
  const rim: THREE.Vector2[] = [];
  const heights = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i);
    const u = clamp(3 + x / step, 0, 5.999),
      v = clamp(3 + z / step, 0, 5.999);
    const j = Math.floor(v) * 7 + Math.floor(u);
    const row = (k: number) => lerp(ground[k], ground[k + 1], u % 1);
    const y = position.getY(i) - lerp(row(j), row(j + 7), v % 1);
    const moss = 1 - smoothstep(y + 0.14 * Math.sin(4 * x + z) + 0.11 * Math.cos(7 * z - 3 * x), 0.01, 0.44);
    const occlusion = (0.48 + 0.52 * smoothstep(y, -0.12, 0.49)) * (0.84 + 0.16 * normal.getY(i));
    heights[i] = y;
    if (i % 3 === 2)
      for (let a = i - 2; a <= i; a++) {
        const b = a === i ? i - 2 : a + 1;
        if (heights[a] * heights[b] >= 0) continue;
        const t = heights[a] / (heights[a] - heights[b]);
        rim.push(
          new THREE.Vector2(lerp(position.getX(a), position.getX(b), t), lerp(position.getZ(a), position.getZ(b), t)),
        );
      }
    aColor.setXYZ(
      i,
      lerp(aColor.getX(i), 0.13, moss) * occlusion,
      lerp(aColor.getY(i), 0.176, moss) * occlusion,
      lerp(aColor.getZ(i), 0.052, moss) * occlusion,
    );
  }
  if (!rim.length) return part;

  // A broken bevel and a sloping top on each splinter. Let the
  // contrast of the lip define these small shapes without a heavy pen.
  const b = new Builder(Math.round(71 * centre.x + 937 * centre.z));
  const surface = (x: number, z: number) => nearGroundAt(centre.x + x, centre.z + z) - centre.y;
  for (let i = 0; i < 8; i++) {
    const turn = ((0.12 + 0.7 * b.rand() + i) * Math.PI * 2) / 8;
    const n = new THREE.Vector2(Math.cos(turn), Math.sin(turn));
    const alongRay = (v: THREE.Vector2) => n.dot(v) - 1.21 * Math.abs(n.cross(v));
    const lip = rim.reduce((a, v) => (alongRay(a) > alongRay(v) ? a : v));
    const d = 0.055 + b.rand() * 0.092,
      r = 0.18 + 0.19 * b.rand();
    const x = lip.x + n.x * d,
      z = lip.y + n.y * d;
    const angle = turn + 0.94 * (b.rand() - 0.5);
    const ca = Math.cos(angle) * r,
      sa = Math.sin(angle) * r;
    const corners: THREE.Vector3[] = [];
    const faces: number[] = [];
    const point = (u: number, v: number, h: number) => {
      const a = x + u * ca - v * sa,
        c = z + u * sa + v * ca;
      corners.push(new THREE.Vector3(a, surface(a, c) + h, c));
    };
    for (let j = 0; j < 5; j++) {
      const a = (j * 2 * Math.PI) / 5,
        u = 0.68 * Math.sin(a),
        v = Math.cos(a);
      point(u, v, -0.035);
      point(u * 0.67 - 0.06, v * (0.61 + 0.17 * b.rand()), r * (0.142 + 0.092 * v));
      const lo = j * 2,
        hi = ((j + 1) % 5) * 2;
      faces.push(lo, hi, lo + 1, lo + 1, hi, hi + 1, lo + 1, hi + 1, 10);
    }
    point(-0.165, 0.16, 0.33 * r);
    const splinter = new THREE.BufferGeometry().setFromPoints(corners);
    splinter.setIndex(faces);
    splinter.computeVertexNormals();
    const colour = ['#837767', '#7e837f', '#ab9c8e', '#787262'][Math.floor(b.rand() * 4)];
    b.add(splinter, colour, { kind: KIND.STONE, id: THIN, seed: -17 - i * 0.26 });
  }
  const rubble = b.geometry();
  const combined = mergeGeometries([part, rubble]);
  rubble.dispose();
  part.dispose();
  return combined;
}

// One detailed outcrop per eye. Bake only its small batch (one to five
// anchors), keeping the other outcrops coarse in the same draw. Keep this
// separate from the instanced mesh so a switch during the ground draw
// cannot change an instance count in an already queued render list.
function closeBatch({ batch, index, model }: Crag): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const matrix = new THREE.Matrix4();
  const inst = batch.geometry.attributes.aInst;
  const centre = new THREE.Vector3();
  batch.getMatrixAt(index, matrix);
  centre.setFromMatrixPosition(matrix);
  for (let i = 0; i < batch.count; i++) {
    const source = i === index ? model() : batch.geometry;
    let part = source.clone();
    batch.getMatrixAt(i, matrix);
    matrix.elements[12] -= centre.x;
    matrix.elements[13] -= centre.y;
    matrix.elements[14] -= centre.z;
    part.applyMatrix4(matrix);
    if (i === index) part = dampFoot(part, centre);
    const seeds = new THREE.BufferAttribute(new Float32Array(part.attributes.position.count * 4), 4);
    for (let n = 0; n < seeds.count; n++) {
      seeds.setXYZW(n, inst.getX(i), inst.getY(i), inst.getZ(i), inst.getW(i));
    }
    part.setAttribute('aInst', seeds);
    parts.push(part);
  }
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  const mesh = new THREE.Mesh(geometry, batch.material);
  mesh.name = 'Near granite';
  mesh.position.copy(centre);
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
  return mesh;
}

function updateCrags(eye: THREE.Vector3): void {
  let best = 23;
  let next: Crag | undefined;
  if (GU.uFine.value > 0.5)
    for (const crag of crags) {
      const distance = crag.centre.distanceTo(eye) - (active === crag ? 4 : 0);
      if (distance < best) {
        best = distance;
        next = crag;
      }
    }
  if (next === active) return;
  if (active) {
    active.batch.visible = true;
    active.close?.removeFromParent();
  }
  active = next;
  if (next) {
    next.close ??= closeBatch(next);
    // Detached meshes miss reflection pass material resets.
    next.close.material = next.batch.material;
    next.batch.visible = false;
    next.batch.parent!.add(next.close);
  }
}

export function watchCrags(batch: THREE.InstancedMesh, model: () => THREE.BufferGeometry): void {
  const matrix = new THREE.Matrix4();
  for (let index = 0; index < batch.count; index++) {
    batch.getMatrixAt(index, matrix);
    crags.push({ centre: new THREE.Vector3().setFromMatrixPosition(matrix), batch, index, model });
  }
  watchDistance(updateCrags);
}

export function disposeCrags(): void {
  if (active) {
    active.batch.visible = true;
    active.close?.removeFromParent();
  }
  for (const crag of crags) crag.close?.geometry.dispose();
  crags.length = 0;
  active = undefined;
}

export function cragPlots(size: number): Map<string, SolidCircle[]> {
  // Index only the plots near exposed granite. Allow for plants with a
  // parent on the next plot and the half-width of their spreading leaves.
  const plots = new Map<string, SolidCircle[]>();
  for (const island of ISLANDS) {
    if (island.peakHeight < 20) continue;
    for (const rock of dressingSolids(island)) {
      if (rock.kind !== 'crag') continue;
      const r = rock.radius + 5;
      for (let i = Math.floor((rock.x - r) / size); i <= Math.floor((rock.x + r) / size); i++) {
        for (let j = Math.floor((rock.z - r) / size); j <= Math.floor((rock.z + r) / size); j++) {
          const key = `${i},${j}`;
          if (!plots.has(key)) plots.set(key, []);
          plots.get(key)!.push(rock);
        }
      }
    }
  }
  return plots;
}
