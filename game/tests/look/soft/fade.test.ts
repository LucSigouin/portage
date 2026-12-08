/**
 * The soft look's near fade (`look/soft/materials.ts`) and the quarry (`dress.ts`): a floor under the eye never
 * dithers away, the landmarks the walker stands on never fade, and the quarry's block tops are found to lift them
 * onto the rules' bench tops.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LINE_FLOOR, NEAR_FLOOR, lineMayFade, nearMayFade } from '../../../src/look/soft/materials.ts';
import { walkedOn } from '../../../src/look/soft/table.ts';
import { BENCH_PART, widestFloor } from '../../../src/look/soft/dress.ts';
import { QUARRY_BENCHES } from '../../../src/data/world.ts';

describe('soft near fade', () => {
  it('fades what stands at the eye, never a floor well under it', () => {
    expect(nearMayFade(30.4, 30.6)).toBe(true);
    expect(nearMayFade(28.6, 30.6)).toBe(false);
    expect(nearMayFade(30.6 - NEAR_FLOOR - 0.01, 30.6)).toBe(false);
  });

  it('fades what crosses the line of sight to the player, never a floor under it', () => {
    // Eye at 30.6, chest at 28.2: halfway the line is at 29.4.
    expect(lineMayFade(29.4, 30.6, 28.2, 0.5)).toBe(true);
    expect(lineMayFade(29.4 - LINE_FLOOR - 0.05, 30.6, 28.2, 0.5)).toBe(false);
    // Where the player stands, the floor is 1.1 m under the chest.
    expect(lineMayFade(27.1, 30.6, 28.2, 1)).toBe(false);
  });

  it('never fades the landmarks the walker stands on', () => {
    expect(walkedOn('landmark/quarry_cut')).toBe(true);
    expect(walkedOn('landmark/beaver_dam')).toBe(true);
    expect(walkedOn('landmark/campfire')).toBe(false);
    expect(walkedOn('landmark/farmhouse')).toBe(false);
    expect(walkedOn('prop/boulder-1')).toBe(false);
  });
});

describe('soft quarry benches', () => {
  it('names every block the rules hold', () => {
    for (let row = 0; row < QUARRY_BENCHES.rows; row += 1) {
      for (let column = 0; column < QUARRY_BENCHES.columns; column += 1) expect(BENCH_PART.test(`block_r${row}_c${column}`)).toBe(true);
    }
    expect(BENCH_PART.test('spoil')).toBe(false);
  });

  it('finds a block\'s top as its widest up-facing face, not a loose stone on it', () => {
    const block = new THREE.BoxGeometry(8, 2, 6.5).translate(1, 4, -2);
    const stone = new THREE.BoxGeometry(1, 1, 1).translate(1, 5.5, -2);
    const both = new THREE.BufferGeometry();
    const a = block.toNonIndexed().getAttribute('position');
    const b = stone.toNonIndexed().getAttribute('position');
    both.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a.array, ...b.array]), 3));
    const floor = widestFloor(both)!;
    expect(floor.y).toBeCloseTo(5, 5);
    expect(Math.abs(floor.x - 1)).toBeLessThan(4);
  });
});
