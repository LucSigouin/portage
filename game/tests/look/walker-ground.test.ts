import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS } from '../../src/data/index.ts';
import type { Crew as Figure } from '../../src/look/b2/canoe.js';
import { CanoeView } from '../../src/look/canoe.ts';
import { crewOf } from '../../src/look/crew.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { BELL_END, dockPoint } from '../../src/sim/dock.ts';
import { FIXED_STEP, LEAP_AIR_STEPS, LEAP_RISE_STEPS, createGame, groundHeight, leapHeight } from '../../src/sim/index.ts';

const leanTo = { x: -547.85347, z: -1201.21701 };

/** Measure the underside of each boot after posing. A correct root alone can still leave a foot in the air. */
function soleError(view: CanoeView, id: number): number {
  const { root, paddler } = (view as unknown as { members: Map<number, { figure: Figure }> }).members.get(id)!.figure;
  root.updateMatrixWorld(true);
  const point = new THREE.Vector3();
  let worst = 0;
  for (const { boot } of [paddler.L, paddler.R]) {
    const vertices = boot.geometry.getAttribute('position');
    boot.geometry.computeBoundingBox();
    const bottom = boot.geometry.boundingBox!.min.y;
    for (let i = 0; i < vertices.count; i++) {
      if (vertices.getY(i) !== bottom) continue;
      point.fromBufferAttribute(vertices, i).applyMatrix4(boot.matrixWorld);
      worst = Math.max(worst, Math.abs(point.y - nearGroundAt(point.x, point.z)));
    }
  }
  return worst;
}

describe('walkers on the drawn ground', () => {
  it('plants both boots across the slope at Dad’s Lean-to and on both sides of Fire Tower Ridge', () => {
    const state = createGame(3, { crew: 4 });
    const view = new CanoeView();
    for (const { x, z } of [leanTo, { x: 560.59624, z: -488.49667 }, { x: 553.27593, z: -480.49667 }]) {
      const floor = nearGroundAt(x, z);
      const y = groundHeight(x, z);
      expect(Math.abs(y - floor)).toBeGreaterThan(0.6);
      for (const player of state.players) {
        Object.assign(player, { mode: 'foot', seat: null, position: { x, y, z }, character: CHARACTER_IDS[player.id] });
      }
      for (let turn = 0; turn < 12; turn++) {
        for (const player of state.players) player.heading = turn * Math.PI / 6;
        view.sync(state, crewOf(state), FIXED_STEP, 0, true, true);
        for (const player of state.players) {
          expect(view.figureOf(player.id)!.position.y).toBeCloseTo(floor, 6);
          expect(soleError(view, player.id)).toBeLessThan(0.02);
          expect(player.position).toEqual({ x, y, z });
        }
      }
    }
    view.dispose();
  });

  it('adds the full jump above the visible hillside through landing', () => {
    const state = createGame(3);
    const view = new CanoeView();
    const player = state.players[0];
    const { x, z } = leanTo;
    Object.assign(player, { mode: 'foot', seat: null, position: { x, y: groundHeight(x, z), z } });
    for (const steps of [1, LEAP_RISE_STEPS, LEAP_AIR_STEPS - 1, LEAP_AIR_STEPS]) {
      player.leap = { steps, held: false, again: false };
      view.sync(state, crewOf(state), FIXED_STEP, 0, true, false);
      expect(view.figureOf(player.id)!.position.y).toBeCloseTo(nearGroundAt(x, z) + leapHeight(player.leap), 6);
    }
    view.dispose();
  });

  it('keeps the support height on dock boards, quarry steps and in shallow water', () => {
    const state = createGame(3);
    const view = new CanoeView();
    for (const { x, z } of [dockPoint(0, BELL_END), { x: -132.91, z: -253.51 }, { x: -275.82, z: 1298.944 }]) {
      const y = groundHeight(x, z);
      expect(Math.abs(y - nearGroundAt(x, z))).toBeGreaterThan(0.05);
      Object.assign(state.players[0], { mode: 'foot', seat: null, position: { x, y, z } });
      view.sync(state, crewOf(state), FIXED_STEP, 0, true, true);
      expect(view.figureOf(0)!.position.y).toBe(y);
    }
    view.dispose();
  });
});
