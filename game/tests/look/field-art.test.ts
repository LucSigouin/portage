import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { FOOTPRINT_BAND, NODE_SOLIDS } from '../../src/data/footprints.ts';
import { TUNING } from '../../src/data/index.ts';
import { closeFlora, closeNode, disposeCloseArt, floraDetail, middleTree, nodeDetail } from '../../src/look/close-art.ts';
import { TRUNK_RADIUS } from '../../src/sim/solids.ts';
import { NODE_TYPE_IDS, nodeGeometry } from '../../src/look/nodes.ts';
import { coarsePropLibrary, finePropLibrary, instancedMesh } from '../../src/look/props.ts';
import { KIND } from '../../src/look/b2/detail.js';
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

  it.each(['birch', 'spruce', 'pine'] as const)('keeps %s painted in both walking and middle-distance batches', (kind) => {
    for (const [variant, source] of finePropLibrary()[kind].entries()) {
      const tree = instancedMesh(source, [{ x: 0, y: 0, z: 0, scale: 1, yaw: 0 }], 91);
      const ink = tree.geometry.getAttribute('aInst');
      floraDetail(tree, kind, variant);
      expect(tree.geometry.getAttribute('aInst')).toBe(ink);
      expect(tree.geometry.getAttribute('position').count).toBeLessThanOrEqual(source.getAttribute('position').count);
      for (const level of [tree.geometry, closeFlora(kind, variant)]) {
        const uv = level.getAttribute('aTex');
        const cells = new Set<number>();
        for (let i = 0; i < uv.count; i += 3) {
          if (uv.getZ(i) < 99) continue;
          const x = (uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3;
          const y = (uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3;
          cells.add(Math.floor(y * 2) * 4 + Math.floor(x * 4));
        }
        expect([...cells].sort()).toEqual(kind === 'spruce' ? [0, 1, 2] : kind === 'pine' ? [3, 4] : [5, 6, 7]);
        expect(level.getAttribute('position').array.every(Number.isFinite)).toBe(true);
        expect(level.getAttribute('normal').array.every(Number.isFinite)).toBe(true);
      }
      tree.geometry.dispose();
      tree.dispose();
    }
  });

  it.each([0, 1])('keeps pine %i inside the trunk circle and every spray on its twig through the walking handoff', variant => {
    const sockets = (geometry: THREE.BufferGeometry, scale: number, budget: number) => {
      const { position, aTex } = geometry.attributes;
      expect(position.count / 3).toBeLessThanOrEqual(budget);
      const tips: THREE.Vector3[] = [];
      const p = new THREE.Vector3();
      let radius = 0;
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i).multiplyScalar(scale);
        if (p.y >= FOOTPRINT_BAND.low && p.y <= FOOTPRINT_BAND.high) radius = Math.max(radius, Math.hypot(p.x, p.z));
        // The bottom centre of either pine tile is the root of its painted stem.
        if (aTex.getZ(i) !== 100) continue;
        const u = aTex.getX(i), v = aTex.getY(i);
        if (!(u === .875 && v === 0 || u === .125 && v === .5)) continue;
        if (!tips.at(-1)?.equals(p)) tips.push(p.clone());
      }
      expect(radius).toBeGreaterThan(0);
      expect(radius).toBeLessThanOrEqual(TRUNK_RADIUS.pine);
      expect(tips).toHaveLength(50);
      return tips;
    };
    const close = sockets(closeFlora('pine', variant), treeScale('pine', variant)[0], 6218);
    const middle = sockets(middleTree('pine', variant), 1, 1414);
    for (const [i, p] of close.entries()) expect(p.distanceTo(middle[i])).toBeLessThan(.00001);
  });

  it('keeps the painted pine fans and the height of both leaders at lake distance', () => {
    for (const [variant, far] of coarsePropLibrary().pine.entries()) {
      const middle = middleTree('pine', variant);
      middle.computeBoundingBox();
      far.computeBoundingBox();
      const size = (g: THREE.BufferGeometry) => g.boundingBox!.getSize(new THREE.Vector3());
      const delta = size(middle).sub(size(far));
      expect(Math.abs(delta.y)).toBeLessThan(.03);
      expect(Math.max(Math.abs(delta.x), Math.abs(delta.z))).toBeLessThan(.4);

      const { position, aTex } = far.attributes;
      const cells = new Set<number>();
      for (let i = 0; i < aTex.count; i += 3) {
        if (aTex.getZ(i) !== 100) continue;
        const u = (aTex.getX(i) + aTex.getX(i+1) + aTex.getX(i+2)) / 3;
        const v = (aTex.getY(i) + aTex.getY(i+1) + aTex.getY(i+2)) / 3;
        cells.add(Math.floor(4 * u) + 4 * Math.floor(2 * v));
        expect(position.getY(i)).toBeGreaterThan(FOOTPRINT_BAND.high);
      }
      expect(cells).toEqual(new Set([3, 4]));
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

it.each(['pine', 'birch'] as const)('changes the %s trunk plan as well as its height and colour', (kind) => {
  const variants = finePropLibrary()[kind];
  for (let i = 0; i < variants.length; i++) {
    const shape = closeFlora(kind, i);
    expect(shape).toBe(closeFlora(kind, i));
    for (const channel of ['position', 'normal', 'aColor']) {
      expect(shape.getAttribute(channel).array.every(Number.isFinite)).toBe(true);
    }
    for (let j = 0; j < i; j++) {
      const positions = shape.getAttribute('position');
      // Close drawings are unscaled and their bark is drawn before the
      // crowns. At least one limb must actually bend a different way.
      const other = closeFlora(kind, j).getAttribute('position');
      const info = shape.getAttribute('aInfo');
      const bark = kind === 'birch' ? KIND.BIRCH : KIND.BARK;
      let offset = 0;
      for (let k = 0; k < positions.count; k++) {
        if (info.getZ(k) !== bark) continue;
        offset = Math.max(offset, Math.abs(positions.getX(k) - other.getX(k)));
      }
      expect(offset).toBeGreaterThan(.15);
    }
  }
});

it('grows a high single leader and a divided birch alongside the harvest shape', () => {
  function trunkSpan(variant: number) {
    const mesh = closeFlora('birch', variant);
    const position = mesh.getAttribute('position'), info = mesh.getAttribute('aInfo');
    // Measure the bark at the same height, independent of the final
    // instance scale. The fork cannot be faked by recolouring the crown.
    let west = Infinity, east = -Infinity;
    for (let i = 0; i < position.count; i += 3) {
      if (info.getZ(i) !== KIND.BIRCH) continue;
      for (let j = 0; j < 3; j++) {
        const a = i + j, b = i + (j + 1) % 3;
        if (position.getY(a) >= 1.7 || position.getY(b) < 1.7) continue;
        const t = (1.7 - position.getY(a)) / (position.getY(b) - position.getY(a));
        const x = THREE.MathUtils.lerp(position.getX(a), position.getX(b), t);
        west = Math.min(west, x);
        east = Math.max(east, x);
      }
    }
    return east - west;
  }
  expect(trunkSpan(1)).toBeLessThan(.29);
  expect(trunkSpan(0)).toBeGreaterThan(.38);
  expect(trunkSpan(2)).toBeGreaterThan(.6);
});

it.each([0, 1, 2])('roots every painted birch spray at a solid twig on variant %i', (variant) => {
  const tree = closeFlora('birch', variant);
  const { position: p, aInfo: info, aTex: uv } = tree.attributes;
  const wood: THREE.Vector3[] = [];
  const tips = new Map<string, THREE.Vector3>();
  for (let i = 0; i < p.count; i++) {
    if (info.getZ(i) === KIND.BARK) wood.push(new THREE.Vector3().fromBufferAttribute(p, i));
    // Birch occupies the second atlas row. Pick the centre of each
    // spray at the bottom of its cell, where the painted twig starts.
    if (uv.getZ(i) < 99 || uv.getY(i) !== .5 || (4 * uv.getX(i)) % 1 !== .5) continue;
    const point = new THREE.Vector3().fromBufferAttribute(p, i);
    tips.set(point.toArray().join(','), point);
  }
  expect(tips.size).toBe(55);
  for (const tip of tips.values()) expect(wood.some(v => v.distanceToSquared(tip) < .007 ** 2)).toBe(true);
  expect(p.count / 3).toBeLessThanOrEqual(7213);
});
