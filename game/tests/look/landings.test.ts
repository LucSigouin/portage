import { Vector4 } from 'three';
import { expect, it } from 'vitest';
import { CLEARINGS } from '../../src/look/world/clearings.ts';
import { landingInk } from '../../src/look/world/landings.ts';

it('anchors the wet gravel on the same shore from either direction of travel', () => {
  const frame = new Vector4(), brush = new Vector4();
  for (const { id, from, dx, dz } of CLEARINGS) {
    landingInk(from.x, from.z, frame, brush);
    expect(frame.toArray(), id).toEqual([from.x, from.z, dx, dz]);
    expect(Math.hypot(dx, dz), id).toBeCloseTo(1, 5);
    const pigment = brush.toArray();
    expect(brush.w, id).toBe(1);
    for (const along of [-28, -5, 4, 25]) {
      landingInk(from.x + dx * along, from.z + dz * along, frame, brush);
      expect(frame.toArray(), id).toEqual([from.x, from.z, dx, dz]);
      expect(brush.toArray(), id).toEqual(pigment);
    }
  }
});

it('keeps the six shoreline markings local to their banks and clears both uniforms offshore', () => {
  const frame = new Vector4(), brush = new Vector4();
  const sites = new Map<string, number>();
  for (const { id, from } of CLEARINGS) {
    landingInk(from.x, from.z, frame, brush);
    if (brush.z) sites.set(id, brush.z);
  }
  expect(Object.fromEntries(sites)).toEqual({
    wolf_sand: 1, silo_twins: 2, truss_bridge: 3, heron_marsh: 4, otter_rock: 5, whistle_rock: 6,
  });
  landingInk(10000, 10000, frame, brush);
  expect(frame.toArray()).toEqual([0, 0, 0, 0]);
  expect(brush.toArray()).toEqual([0, 0, 0, 0]);
});
