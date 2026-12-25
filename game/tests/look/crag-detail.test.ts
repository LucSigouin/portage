import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { ISLANDS, ISLANDS_BY_ID } from '../../src/data/index.ts';
import { TUNING } from '../../src/data/tuning.ts';
import { dressingSolids } from '../../src/sim/solids.ts';
import { THIN } from '../../src/look/b2/geo.js';
import { GU } from '../../src/look/b2/palette.js';
import { ISLAND_BUDGET } from '../../src/look/budget.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { clearDistance, noteEye } from '../../src/look/world/distance.ts';
import { dressIsland, disposeDressing } from '../../src/look/world/dressing.ts';
import { plantPlot } from '../../src/look/world/understory.ts';

const rocks = ISLANDS.filter((i) => i.peakHeight >= 20).flatMap((i) =>
  dressingSolids(i).filter((r) => r.kind === 'crag'),
);
const original = GU.uFine.value;

afterEach(() => {
  GU.uFine.value = original;
  disposeDressing();
  clearDistance();
});

function crags(group: THREE.Group) {
  return group.children.filter((m): m is THREE.InstancedMesh => m instanceof THREE.InstancedMesh && m.name === 'crag');
}

function origin(batch: THREE.InstancedMesh, index: number) {
  const matrix = new THREE.Matrix4();
  batch.getMatrixAt(index, matrix);
  return new THREE.Vector3().setFromMatrixPosition(matrix);
}

describe('close granite', () => {
  it('switches within range with hysteresis and releases the detail when quality drops even at rest', () => {
    GU.uFine.value = 1;
    const group = dressIsland(ISLANDS_BY_ID.dads_lean_to).always;
    const batch = crags(group)[2];
    const look = (height: number) => noteEye(origin(batch, 1).add(new THREE.Vector3(0, height, 0)));
    look(25);
    expect(batch.visible).toBe(true);
    look(20);
    expect(batch.visible).toBe(false);
    const close = group.getObjectByName('Near granite') as THREE.Mesh;
    expect(close.material).toBe(batch.material);
    look(25);
    expect(batch.visible).toBe(false);
    look(28);
    expect(batch.visible).toBe(true);
    expect(close.parent).toBeNull();
    look(0);
    expect(close.parent).toBe(group);
    GU.uFine.value = 0;
    look(0);
    expect(batch.visible).toBe(true);
    expect(close.parent).toBeNull();
    GU.uFine.value = 1;
    look(0);
    expect(close.parent).toBe(group);
    disposeDressing();
    expect(batch.visible).toBe(true);
    expect(close.parent).toBeNull();
  });

  it('fits a sculpted face and its scree into one draw and keeps all lower edges under the ground', () => {
    GU.uFine.value = 1;
    const groups = ISLANDS.map((island) => dressIsland(island).always);
    const batches = groups.flatMap(crags);
    let highest = -Infinity,
      count = 0,
      overhang = -Infinity;
    for (const batch of batches) {
      const coarse = batch.geometry.attributes.position.count;
      for (let i = 0; i < batch.count; i++) {
        const centre = origin(batch, i);
        noteEye(centre.clone().add(new THREE.Vector3(0, 35, 0)));
        noteEye(centre);
        expect(batches.filter((m) => !m.visible)).toEqual([batch]);
        const detail = groups.flatMap((g) => g.children.filter((m) => m.name === 'Near granite')) as THREE.Mesh[];
        expect(detail).toHaveLength(1);
        const [mesh] = detail;
        expect(mesh.position.equals(centre)).toBe(true);
        const { position, aTex, normal, aInst, aInfo } = mesh.geometry.attributes;
        const extra = (position.count - coarse * batch.count) / 3;
        expect(extra).toBeGreaterThan(550);
        expect(extra).toBeLessThanOrEqual(ISLAND_BUDGET.cragTriangles);
        expect(aInst.count).toBe(position.count);
        expect(mesh.geometry.groups).toHaveLength(0);
        const from = coarse * i,
          end = from + coarse + extra * 3;
        const nearby = rocks.filter((r) => Math.hypot(r.x - centre.x, r.z - centre.z) < 6);
        let minNormal = Infinity,
          fragments = 0;
        const feet = new Set<string>();
        for (let j = from; j < end; j++) {
          minNormal = Math.min(minNormal, new THREE.Vector3().fromBufferAttribute(normal, j).length());
          const p = new THREE.Vector3().fromBufferAttribute(position, j).add(centre);
          if (aInfo.getX(j) === THIN) {
            expect(aTex.getW(j)).toBeLessThan(-8);
            fragments++;
            const gap = p.y - nearGroundAt(p.x, p.z);
            if (gap < 0) highest = Math.max(highest, gap);
            expect(gap).toBeLessThan(0.13);
            continue;
          }
          const edge = Math.min(...nearby.map((r) => Math.hypot(p.x - r.x, p.z - r.z) - r.radius));
          if (edge > overhang && p.y >= nearGroundAt(p.x, p.z)) overhang = edge;
          if (aTex.getY(j) > -2.35) continue;
          feet.add(p.toArray().join(','));
          highest = Math.max(highest, p.y - nearGroundAt(p.x, p.z));
        }
        expect(minNormal).toBeCloseTo(1, 5);
        expect(feet.size).toBeGreaterThanOrEqual(3 * 16);
        expect(fragments).toBe(8 * 15 * 3);
        count++;
      }
    }
    expect(overhang).toBeLessThan(TUNING.foot.bodyRadius);
    expect(count).toBeGreaterThan(0);
    expect(highest).toBeGreaterThan(-Infinity);
    expect(highest).toBeLessThan(-0.03);
  });

  it('keeps plant stems and their spreading leaves out of fixed crag footprints, even at plot seams', () => {
    const plots = new Set<string>();
    for (const rock of rocks) {
      const col = Math.floor(rock.x / 20),
        row = Math.floor(rock.z / 20);
      for (let x = col - 1; x <= col + 1; x++) for (let z = row - 1; z <= row + 1; z++) plots.add(`${x},${z}`);
    }
    let clearance = Infinity;
    for (const plot of plots) {
      const [x, z] = plot.split(',').map(Number);
      for (const p of plantPlot(x, z))
        for (const rock of rocks) {
          clearance = Math.min(clearance, Math.hypot(p.x - rock.x, p.z - rock.z) - rock.radius - 0.5 * p.width);
        }
    }
    expect(clearance).toBeLessThan(0.5);
    expect(clearance).toBeGreaterThanOrEqual(0);
  });
});
