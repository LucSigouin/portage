import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { CAMERA_TUNING, orbitPosition } from '../../src/client/camera.ts';
import { ISLANDS_BY_ID } from '../../src/data/index.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { acrossWay, CLEARINGS, footways, onWay } from '../../src/look/world/clearings.ts';
import { placeAt, walkable } from '../../src/sim/country.ts';
import { canWalk, stepOnFoot } from '../../src/sim/foot.ts';
import { trailSigns } from '../../src/sim/footways.ts';
import { dispatch, FIXED_STEP, landingBerth, NEUTRAL_INPUT } from '../../src/sim/index.ts';
import { bodyBlocked } from '../../src/sim/solids.ts';
import { newGame, teleport } from '../support.ts';

describe('worn paths from the landing', () => {
  it('carries the switchback wash through each bend and leaves ordinary paths alone', () => {
    const climbs = new Set(['fire_tower_ridge', 'quarry_face', 'dads_lean_to']);
    for (const path of CLEARINGS.filter(p => p.tended)) {
      const expected = climbs.has(path.id) ? -1 : 1;
      for (let d = 1; d < path.trackLength; d += 2) {
        const { x, z } = onWay(path, d);
        const mark = footways(new Float32Array([x, 0, z]), 2);
        expect(mark?.[2], path.id).toBe(expected);
        expect(Math.abs(mark![0])).toBeLessThan(.001);
      }
    }
  });

  it.each([false, true])("climbs the westward bend at Dad's without sidestepping (sprint %s)", (run) => {
    const state = newGame();
    teleport(state, 'dads_lean_to', -524.09, -1188.01);
    const walker = state.players[0];
    walker.heading = -1.56;
    const forward = { ...NEUTRAL_INPUT, moveY: 1, cameraYaw: walker.heading, run };
    for (let i = 0; i < 160; i++) stepOnFoot(state, walker, forward, FIXED_STEP);
    expect(walker.position.x).toBeLessThan(run ? -534 : -530);
    expect(Math.abs(walker.position.z + 1188)).toBeLessThan(1);
  });

  it('shows the first arrow between the arrival card and the player after disembarking', () => {
    const { defaultPitch, defaultDistance, focusHeight } = CAMERA_TUNING.foot;
    const camera = new PerspectiveCamera(60, 16 / 9, .1, 5000);
    for (const path of CLEARINGS) {
      const sign = trailSigns(ISLANDS_BY_ID[path.id])[0];
      if (!sign) continue;
      const state = newGame();
      const berth = landingBerth(path.id, 1);
      state.canoe.position = { x: berth.x, z: berth.z, y: 0 };
      state.canoe.heading = state.players[0].heading = berth.heading;
      expect(dispatch(state, { type: 'disembark' }).ok, path.id).toBe(true);
      const p = state.players[0].position;
      const focus = { x: p.x, y: p.y + focusHeight, z: p.z };
      const eye = orbitPosition(focus, berth.heading, defaultPitch, defaultDistance);
      camera.position.set(eye.x, eye.y, eye.z);
      camera.lookAt(focus.x, focus.y, focus.z);
      camera.updateMatrixWorld();
      const top = new Vector3(sign.x, nearGroundAt(sign.x, sign.z) + 1.45, sign.z).project(camera);
      expect(Math.abs(top.x), path.id).toBeLessThan(.3);
      expect(.5 - .5 * top.y, path.id).toBeGreaterThan(.27);
      expect(.5 - .5 * top.y, path.id).toBeLessThan(.4);
      expect(top.z, path.id).toBeLessThan(1);
    }
  });

  it('keeps the marked climb to Dad’s on the traversable shelf, including the cross slope', () => {
    const path = CLEARINGS.find(p => p.id === 'dads_lean_to')!;
    let worst = 0;
    // Check the drawn triangles themselves. A walker can pass a forward
    // grade check while standing sideways on an almost vertical face.
    const step = .05;
    for (let d = 2; d < path.trackLength - 4; d += .1) {
      const { x, z } = onWay(path, d);
      const y = nearGroundAt(x, z);
      const grade = Math.hypot(nearGroundAt(x + step, z) - y, nearGroundAt(x, z + step) - y) / step;
      worst = Math.max(worst, grade);
    }
    expect(worst).toBeLessThan(.7);
  });

  it('points walkers into the next leg with the posts clear of their line', () => {
    let count = 0;
    for (const path of CLEARINGS) {
      const signs = trailSigns(ISLANDS_BY_ID[path.id]);
      if (path.id === 'quarry_face') expect(signs).toHaveLength(4);
      if (path.id === 'fire_tower_ridge') {
        expect(signs).toHaveLength(3);
        expect(signs[0].at).toBeLessThan(7);
      }
      for (const sign of signs) {
        const { x, z, at, lead, yaw } = sign;
        const next = onWay(path, at + lead);
        const distance = Math.hypot(next.x - x, next.z - z);
        expect(walkable(x, z) && bodyBlocked(x, z)).toBe(true);
        expect(Math.abs(acrossWay(path, x, z))).toBeGreaterThan(2);
        expect(x + distance * Math.cos(yaw)).toBeCloseTo(next.x);
        expect(z - distance * Math.sin(yaw)).toBeCloseTo(next.z);
        count++;
      }
    }
    // Two turns from the Diggings ridge to the hoist, with a board at each.
    expect(count).toBe(11);
  });

  for (const path of CLEARINGS.filter((p) => p.tended)) {
    it(`gives a walker a clear route in both directions at ${path.id}`, () => {
      const end = onWay(path, path.trackLength);
      expect(end.x).toBeCloseTo(path.end.x, 6);
      expect(end.z).toBeCloseTo(path.end.z, 6);
      for (const [i, leg] of path.legs.entries()) {
        expect(leg.until).toBeGreaterThan(i ? path.legs[i - 1].until : 0);
      }
      // From ankle-deep water up to the hearth or building apron. Include
      // strides straddling a bend where the chord can be steeper than either leg.
      let worst = 0;
      for (let s = .5; s <= path.trackLength - 4; s += .04) {
        const { x, z } = onWay(path, s);
        if (placeAt(x, z) !== path.id) throw new Error(`Left the island at ${s} m`);
        if (!walkable(x, z) || bodyBlocked(x, z)) throw new Error(`Blocked at ${s} m`);
        for (const stride of [.04, .075, .18]) {
          const b = onWay(path, s + stride);
          if (!canWalk(x, z, b.x, b.z) || !canWalk(b.x, b.z, x, z)) throw new Error(`Too steep at ${s} m`);
        }
        // The same triangle interpolation used to draw the signed distance
        // field must keep the walked line inside the strip of scuffed moss.
        const paint = nearGroundAt(x, z, (u, v) => acrossWay(path, u, v));
        worst = Math.max(worst, Math.abs(paint));
      }
      expect(worst).toBeLessThan(1);
    });
  }
});
