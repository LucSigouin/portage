import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS } from '../../src/data/index.ts';
import type { Crew as Figure } from '../../src/look/b2/canoe.js';
import { CanoeView } from '../../src/look/canoe.ts';
import { crewOf } from '../../src/look/crew.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { BELL_END, dockPoint } from '../../src/sim/dock.ts';
import { FIXED_STEP, LEAP_AIR_STEPS, LEAP_RISE_STEPS, createGame, groundHeight, leapHeight } from '../../src/sim/index.ts';
import { clearance, partsOf } from './cast-clearance.ts';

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

/** The long oilskin is skinned. The rest mesh sits gathered above the
 * canoe seat, so the static bounds cannot catch a heel through its hem. */
function hemClearance(figure: Figure): number {
  const coat = figure.root.children[0].children[0] as THREE.SkinnedMesh;
  const positions = coat.geometry.getAttribute('position');
  const heels = [figure.paddler.L, figure.paddler.R].map(({ boot }) =>
    new THREE.Vector3(0, .025, -.05).applyMatrix4(boot.matrixWorld));
  const panel = new THREE.Triangle();
  const closest = new THREE.Vector3();
  let distance = Infinity;
  for (let i = 0; i < positions.count; i += 3) {
    if (Math.min(positions.getY(i), positions.getY(i + 1), positions.getY(i + 2)) >= 0) continue;
    coat.getVertexPosition(i, panel.a).applyMatrix4(coat.matrixWorld);
    coat.getVertexPosition(i + 1, panel.b).applyMatrix4(coat.matrixWorld);
    coat.getVertexPosition(i + 2, panel.c).applyMatrix4(coat.matrixWorld);
    for (const heel of heels) distance = Math.min(distance, panel.closestPointToPoint(heel, closest).distanceTo(heel));
  }
  return distance;
}

describe('walkers on the drawn ground', () => {
  it.each([2, 5, -5])('clears the lean-to traverse with legs and gear at %i m/s', speed => {
    const state = createGame(3, { crew: 4 });
    const view = new CanoeView();
    const { members } = view as unknown as { members: Map<number, { figure: Figure }> };
    const point = new THREE.Vector3();
    // The same spot on the steep trail, first placed directly on the mesh
    // and then approached across the neighbouring triangle from either side.
    const heading = -1.58694 + (speed < 0 ? Math.PI : 0);
    for (let frame = -1; frame <= 60; frame++) {
      const distance = frame < 0 ? 0 : (frame - 45) * FIXED_STEP * Math.abs(speed);
      const x = -527.58511 + distance * Math.sin(heading);
      const z = -1187.75054 - distance * Math.cos(heading);
      const y = frame < 0 ? nearGroundAt(x, z) : groundHeight(x, z);
      for (const player of state.players) {
        Object.assign(player, { mode: 'foot', seat: null, heading, position: { x, y, z }, character: CHARACTER_IDS[player.id] });
      }
      state.time += FIXED_STEP;
      view.sync(state, crewOf(state), FIXED_STEP, state.time, true, frame <= 0);
      for (const { id } of state.players) {
        const figure = members.get(id)!.figure;
        figure.root.updateMatrixWorld(true);
        if (frame < 0) expect(soleError(view, id)).toBeLessThan(.002);
        if (CHARACTER_IDS[id] === 'angler') expect(hemClearance(figure)).toBeGreaterThan(.065);
        const { solids, reach } = partsOf(figure, CHARACTER_IDS[id]);
        for (const solid of solids) {
          expect(Math.min(...reach.map(limb => clearance(solid, limb))), solid.name).toBeGreaterThan(0);
        }
        for (const { boot, shin, knee } of [figure.paddler.L, figure.paddler.R]) {
          for (const mesh of [boot, shin, knee]) {
            const positions = mesh.geometry.getAttribute('position');
            let lowest = Infinity;
            for (let i = 0; i < positions.count; i++) {
              point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
              lowest = Math.min(lowest, point.y - nearGroundAt(point.x, point.z));
            }
            expect(lowest, `frame ${frame}, ${CHARACTER_IDS[id]}`).toBeGreaterThan(-.003);
          }
        }
      }
    }
    view.dispose();
  });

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
