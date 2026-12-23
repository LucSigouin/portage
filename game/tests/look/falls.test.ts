import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FALLS } from '../../src/data/falls.ts';
import { buildFalls } from '../../src/look/falls.ts';

describe.each(FALLS)('$name spray', site => {
  it('moves with the game clock and holds still on pause', () => {
    const falls = buildFalls(site);
    const spray = falls.group.children.find(child =>
      child instanceof THREE.Mesh && child.geometry.getAttribute('position').usage === THREE.DynamicDrawUsage,
    ) as THREE.Mesh;
    const positions = spray.geometry.getAttribute('position') as THREE.BufferAttribute;
    falls.update(1);
    const before = positions.array.slice();
    const version = positions.version;
    falls.update(1);
    expect(positions.version).toBe(version);
    falls.update(1 + 1 / 60);
    expect(positions.version).toBeGreaterThan(version);
    expect(positions.array.every(Number.isFinite)).toBe(true);
    expect(positions.array.some((x, i) => x !== before[i])).toBe(true);
  });
});
