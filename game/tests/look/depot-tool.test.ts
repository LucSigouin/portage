import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { KIND } from '../../src/look/b2/detail.js';
import { depot } from '../../src/look/art/places/depot.js';
import { Depot } from '../../src/look/world/depot.ts';

describe('Pointer Landing tool rack', () => {
  it('lifts the intervening wall and roof but preserves a clear doorway, the pickup and other views', () => {
    const room = new Depot(new THREE.Matrix4());
    const walls = new THREE.Vector4(), fittings = new THREE.Vector4(0, 0, 0, 1);
    const walker = new THREE.Vector4(0, 1.15, 1.1, 6);
    room.section(walker, new THREE.Vector3(0, 3.3, -4.6), walls, fittings, 0);
    expect(walls.z).toBeLessThan(0);
    expect(walls.w).toBeGreaterThan(4);
    expect(fittings.x).toBeLessThan(0);
    expect(fittings.y).toBeGreaterThan(1.75);
    room.section(walker, new THREE.Vector3(0, 3.3, 6.7), walls, fittings, 0);
    expect(Math.min(...walls.toArray(), fittings.x)).toBeGreaterThan(4);
    // A nearly vertical view can clear all four walls and still hit the roof.
    walker.z = 0;
    room.section(walker, new THREE.Vector3(0, 4, 0), walls, fittings, 0);
    expect(fittings.x).toBeLessThan(0);
    room.section(walker, new THREE.Vector3(-5, 3, .35), walls, fittings, 0);
    expect(Math.max(walls.x, fittings.y)).toBeLessThan(0);
    walker.w = 0;
    room.section(walker, new THREE.Vector3(-5, 3, .35), walls, fittings, 0);
    expect(Math.min(...walls.toArray(), fittings.x, fittings.y, fittings.z)).toBeGreaterThan(4);
    expect(fittings.w).toBe(1);
  });

  it('stands on the inside floor with the nail still in the wood after the bar is taken', () => {
    const shed = depot().geometry;
    const { position, aInfo, aSection } = shed.attributes;
    expect(shed.index).toBeNull();
    expect(aSection.count).toBe(position.count);
    const board = new THREE.Box3(), bar = new THREE.Box3(), nail = new THREE.Box3();
    const point = new THREE.Vector3();
    const materials = new Set<number>();
    let vertices = 0;
    for (let i = 0; i < position.count; i++) {
      const section = aSection.getX(i);
      if (section !== 6 && section !== 7) continue;
      vertices++;
      expect(section).toBe(aSection.getX(i - i % 3));
      point.fromBufferAttribute(position, i);
      if (section === 7) {
        bar.expandByPoint(point);
        materials.add(aInfo.getZ(i));
      } else {
        board.expandByPoint(point);
        if (aInfo.getZ(i) === KIND.METAL && point.y > 1 && Math.abs(point.z - 0.35) < 0.1) nail.expandByPoint(point);
      }
    }
    expect(vertices / 3).toBeLessThan(500);
    const rackBounds = board.clone().union(bar);
    expect(rackBounds.min.x).toBeGreaterThanOrEqual(-1.78);
    expect(rackBounds.max.x).toBeLessThanOrEqual(-1.34);
    expect(board.min.x).toBeCloseTo(-1.77, 2);
    // Sunk a tenth of a metre into the pad. Keep boots within 2 cm of the deck.
    expect(board.min.y).toBeGreaterThan(.1);
    expect(board.min.y).toBeLessThan(.12);
    expect(board.max.y - board.min.y).toBeGreaterThanOrEqual(1.45);
    expect(rackBounds.max.y - board.min.y).toBeLessThanOrEqual(1.6);
    expect(board.getCenter(point).z).toBeCloseTo(0.35, 3);
    expect(board.max.z - board.min.z).toBeCloseTo(0.64, 2);
    expect(materials.has(KIND.METAL)).toBe(true);
    expect(materials.has(KIND.PAINT)).toBe(true);
    expect(bar.max.y - bar.min.y).toBeGreaterThan(1);
    expect(nail.intersectsBox(bar)).toBe(true);
    expect(nail.max.x).toBeGreaterThan(bar.max.x);
    shed.dispose();
  });

  it('leaves the pike poles and rope outside without a second bar by the door', () => {
    const shed = depot().geometry;
    const { position, aInfo } = shed.attributes;
    const hardware = new Set<number>();
    const oldBar = new THREE.Box3(new THREE.Vector3(-2.4, 0.45, 0.82), new THREE.Vector3(-1.96, 1.82, 1.3));
    const point = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      if (point.x >= -1.96 || point.y < 0.45 || point.y > 2.5 || point.z < -2.3 || point.z > 1.3) continue;
      if (point.z < 0.74) hardware.add(aInfo.getZ(i));
      expect(oldBar.containsPoint(point)).toBe(false);
    }
    expect(hardware.has(KIND.ROPE)).toBe(true);
    expect(hardware.has(KIND.METAL)).toBe(true);
    shed.dispose();
  });
});
