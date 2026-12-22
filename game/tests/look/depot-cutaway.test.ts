import { Matrix4, Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { ISLANDS_BY_ID, spotPosition } from '../../src/data/index.ts';
import { DEPOT_FRAME } from '../../src/look/art/places/depot.js';
import { Depot } from '../../src/look/world/depot.ts';
import { terrainHeight } from '../../src/sim/index.ts';

function view(shed: Depot, focus: Vector3, eye: Vector3) {
  const walker = new Vector4(focus.x, focus.y, focus.z, focus.distanceTo(eye));
  const walls = new Vector4(), fittings = new Vector4(0, 0, 0, 1);
  shed.section(walker, eye, walls, fittings, 0);
  return { roof: fittings.x, wall: Math.min(...walls.toArray()), taken: fittings.w };
}

describe('Pointer Landing roof', () => {
  it('keeps the roof and boards intact while searching and stepping back from the outside wall', () => {
    const island = ISLANDS_BY_ID.the_boathouse;
    const house = island.landmarks.find(l => l.kind === 'boathouse')!;
    const { x, z } = spotPosition(island, house.spot);
    const frame = new Matrix4().makeRotationY(-(house.bearing + island.rotation));
    frame.setPosition(x, Math.max(0, terrainHeight(x, z)) - .1, z);
    const shed = new Depot(frame.multiply(DEPOT_FRAME));
    // Clearwater P23 to P25. The cutaway aims 1.05 m above the walker’s feet.
    for (let i = 0; i <= 20; i++) {
      const focus = new Vector3(-40.09, 4.19, 600.65).lerp(new Vector3(-39.61, 4.19, 600.2), i / 20);
      const eye = focus.clone().add(new Vector3(3.29, 2.43, -4.62));
      const cut = view(shed, focus, eye);
      expect(cut.roof).toBeGreaterThan(4.14);
      expect(cut.wall).toBeGreaterThan(2.68);
      expect(cut.taken).toBe(1);
    }
  });

  it.each([0, 1.36, -2.41])('distinguishes roofs from intervening walls at rotation %s', yaw => {
    const frame = new Matrix4().makeRotationY(yaw).setPosition(18, 3, -120);
    const shed = new Depot(frame);
    const point = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(frame);
    const outside = point(-2.9, 1.15, -.6);
    expect(view(shed, outside, point(-7, 4, -.6)).roof).toBeGreaterThan(4.14);
    // Looking along an exterior wall from above, including across the corners.
    for (const x of [-2.61, 2.61]) {
      expect(view(shed, point(x, 1.15, -.6), point(x, 5.3, 4)).roof).toBeGreaterThan(4.13);
    }
    for (const z of [-3.6, 2.72]) {
      expect(view(shed, point(0, 1.15, z), point(4, 3.6, z)).roof).toBeGreaterThan(4.14);
    }
    const low = view(shed, outside, point(3.4, 1.7, -.6));
    expect(low.wall).toBeLessThan(0);
    expect(low.roof).toBeGreaterThan(4.14);
    expect(view(shed, outside, point(3.4, 3.6, -.6)).roof).toBeLessThan(0);
    const inside = point(0, 1.15, 1.1);
    expect(view(shed, inside, point(0, 3.3, 6.7)).roof).toBeGreaterThan(4.14);
    expect(view(shed, inside, point(-5, 3, .35)).roof).toBeLessThan(0);
    expect(view(shed, inside, point(0, 4.6, 1.1)).roof).toBeLessThan(0);
  });

  it('eases through partial heights on an orbit across the eaves', () => {
    const shed = new Depot(new Matrix4());
    const focus = new Vector3(-2.89, 1.15, -2.11);
    let last = 0, partial = 0;
    for (let i = 0; i <= 720; i++) {
      const angle = i * Math.PI / 360;
      const eye = new Vector3(5.65 * Math.cos(angle), 2.43, 5.65 * Math.sin(angle)).add(focus);
      const { roof } = view(shed, focus, eye);
      if (i) expect(Math.abs(roof - last)).toBeLessThan(.65);
      if (roof > 2.25 && roof < 4.13) partial++;
      last = roof;
    }
    expect(partial).toBeGreaterThan(8);
  });
});
