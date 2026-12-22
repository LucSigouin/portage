import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { FOOTPRINT_BAND, NODE_SOLIDS } from '../../src/data/footprints.ts';
import { TUNING } from '../../src/data/index.ts';
import { closeFlora, closeNode, disposeCloseArt, nodeDetail } from '../../src/look/close-art.ts';
import { NODE_TYPE_IDS, nodeGeometry } from '../../src/look/nodes.ts';
import { coarsePropLibrary, finePropLibrary, instancedMesh } from '../../src/look/props.ts';
import { treeScale } from '../../src/look/art/nature.js';

afterAll(disposeCloseArt);

describe('field drawings at walking distance', () => {
  it.each(NODE_TYPE_IDS.filter((id) => id !== 'attic'))('%s fits the same collision circles before and after gathering', (id) => {
    const circles = NODE_SOLIDS[id];
    const tree = ['spruce', 'birch', 'apple_tree'].includes(id);
    const point = new THREE.Vector3();
    for (const spent of [false, true]) {
      const drawing = closeNode(id, spent);
      expect(drawing).toBe(closeNode(id, spent));
      expect(drawing.index).toBeNull();
      expect(drawing.boundingSphere?.radius).toBeGreaterThan(0);
      const positions = drawing.getAttribute('position');
      for (const name of ['aColor', 'normal', 'aInfo', 'aTex']) {
        const channel = drawing.getAttribute(name);
        expect(channel.count).toBe(positions.count);
        expect(channel.array.every(Number.isFinite)).toBe(true);
      }
      let worst = 0;
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i);
        if (!circles.length || point.y < FOOTPRINT_BAND.low || point.y > FOOTPRINT_BAND.high) continue;
        if (tree && (Math.hypot(point.x, point.z) > 0.6 || point.y > 1)) continue;
        const gap = Math.min(...circles.map(([x, z, r]) => Math.hypot(point.x - x, point.z - z) - r));
        worst = Math.max(worst, gap);
      }
      expect(worst).toBeLessThan(TUNING.foot.bodyRadius);
    }
    expect(closeNode(id, true)).not.toBe(closeNode(id, false));
  });

  it('reuses the same native geometry for every grove, with material and ink attributes intact', () => {
    for (const name of ['birch', 'pine', 'spruce', 'boulder', 'stone', 'sedge', 'scrub'] as const) {
      const drawing = closeFlora(name);
      expect(drawing).toBe(closeFlora(name));
      expect(drawing.index).toBeNull();
      expect(drawing.attributes.aInfo.count).toBe(drawing.attributes.position.count);
      expect(drawing.boundingSphere!.radius).toBeGreaterThan(0.1);
    }
  });

  it('keeps all four spruce silhouettes distinct and every bough attached across both detail changes', () => {
    const drawings = new Set<string>();
    const origin = new THREE.Vector3();
    const comparison = new THREE.Vector3();
    const sprays = 7 * 8 + 6 * 7;
    for (const [variant, mid] of finePropLibrary().spruce.entries()) {
      const close = closeFlora('spruce', variant);
      const position = close.getAttribute('position');
      const scale = treeScale('spruce', variant)[0];
      const roots: number[] = [];
      const offset = position.count - 40 * 3 * sprays;
      for (let i = 0; i < sprays; i++) {
        origin.fromBufferAttribute(position, offset + i * 40 * 3);
        roots.push(origin.x, origin.y, origin.z);
        origin.multiplyScalar(scale);
        for (const [level, faces] of [[mid, 4], [coarsePropLibrary().spruce[variant], 2]] as const) {
          const points = level.getAttribute('position');
          comparison.fromBufferAttribute(points, points.count - (sprays - i) * faces * 3);
          expect(comparison.distanceTo(origin)).toBeLessThan(.00001);
        }
      }
      drawings.add(roots.join(','));
    }
    expect(drawings.size).toBe(4);
  });

  it.each(['spruce', 'pine', 'birch'] as const)('keeps the height and spread of %s as its detail changes', (kind) => {
    const size = (g: THREE.BufferGeometry) => g.getAttribute('position').count;
    for (const [variant, mid] of finePropLibrary()[kind].entries()) {
      const close = closeFlora(kind, variant);
      close.computeBoundingBox();
      const far = coarsePropLibrary()[kind][variant];
      expect(size(far)).toBeLessThan(size(mid));
      expect(size(mid)).toBeLessThan(size(close) / 3);
      const target = close.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().makeScale(...treeScale(kind, variant)));
      mid.computeBoundingBox();
      const actual = mid.boundingBox!;
      expect(Math.abs(actual.max.y / target.max.y - 1)).toBeLessThan(0.03);
      for (const axis of ['x', 'z'] as const) {
        expect(Math.abs(actual.min[axis] / target.min[axis] - 1)).toBeLessThan(0.15);
        expect(Math.abs(actual.max[axis] / target.max[axis] - 1)).toBeLessThan(0.15);
      }
    }
  });

  it('keeps each buoy in exactly one batch with its own pen, orientation and tide across a handoff', () => {
    const parent = new THREE.Group();
    const transforms = [0, 5, 100].map((x, i) => ({ x, y: 0, z: 0, yaw: 0.238 * i, scale: 1 + 0.16 * i }));
    const far = instancedMesh(nodeGeometry('wreck_buoy'), transforms, 47);
    parent.add(far);
    const records = far.geometry.getAttribute('aInst');
    const before = transforms.map((_, i) => {
      const matrix = new THREE.Matrix4();
      far.getMatrixAt(i, matrix);
      return { matrix, ink: records.getX(i), seed: records.getZ(i) };
    });
    const art = nodeDetail(far, 'wreck_buoy');
    const check = (batches: string[], spent: boolean[]) => {
      const found = new Set<number>();
      for (const mesh of parent.children as THREE.InstancedMesh[]) {
        expect(mesh.visible).toBe(mesh.count > 0);
        const ink = mesh.geometry.getAttribute('aInst');
        for (let i = 0; i < mesh.count; i++) {
          const which = before.findIndex((o) => o.ink === ink.getX(i));
          expect(which).toBeGreaterThanOrEqual(0);
          expect(found.has(which)).toBe(false);
          found.add(which);
          const matrix = new THREE.Matrix4();
          mesh.getMatrixAt(i, matrix);
          expect(matrix.elements).toEqual(before[which].matrix.elements);
          expect(ink.getZ(i)).toBe(before[which].seed);
          expect(ink.getY(i)).toBe(Number(spent[which]));
          expect(mesh === far ? 'far' : mesh.name).toBe(batches[which]);
        }
      }
      expect(found.size).toBe(before.length);
    };
    art.update(new THREE.Vector3());
    art.spent(1, true);
    art.elevation(1, 0.0625);
    before[1].matrix.elements[13] = 0.0625;
    art.update(new THREE.Vector3());
    check(['wreck_buoy.ready', 'wreck_buoy.spent', 'far'], [false, true, false]);
    art.elevation(1, 0.125);
    before[1].matrix.elements[13] = 0.125;
    art.spent(0, true);
    art.spent(1, false);
    art.elevation(0, 0.25);
    before[0].matrix.elements[13] = 0.25;
    art.commit();
    check(['wreck_buoy.spent', 'wreck_buoy.ready', 'far'], [true, false, false]);
    // Overlap when retreating prevents a wave from switching it every frame.
    art.update(new THREE.Vector3(45, 0, 0));
    check(['wreck_buoy.spent', 'wreck_buoy.ready', 'far'], [true, false, false]);
    art.update(new THREE.Vector3(100, 0, 0));
    check(['far', 'far', 'wreck_buoy.ready'], [true, false, false]);
    art.update(new THREE.Vector3(200, 0, 0));
    check(['far', 'far', 'far'], [true, false, false]);
    for (const mesh of parent.children as THREE.InstancedMesh[]) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
  });
});
