import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ChaseCamera, campCameraPose, subjectFromState, surfaceFromState } from '../../src/client/camera.ts';
import type { CameraPose } from '../../src/client/camera.ts';
import { ISLANDS_BY_ID } from '../../src/data/index.ts';
import { cameraGround, nearGroundAt } from '../../src/look/ground.ts';
import { plannedSites } from '../../src/sim/camp.ts';
import { footway, onWay } from '../../src/sim/footways.ts';
import { bearingDifference, FIXED_STEP, NEUTRAL_INPUT, selectCamp } from '../../src/sim/index.ts';
import { newGame, teleport } from '../support.ts';

const STILL = { yawDelta: 0, pitchDelta: 0, zoomDelta: 0, dragging: false };
const OPTIONS = { fieldOfView: 60, autoCentre: true, reduceMotion: false };

/** Check the actual line to the boots or the foot of a station against
 * the visible triangles, independently of the camera's edge test. */
function clearance({ position }: CameraPose, x: number, z: number, lift: number): number {
  const base = nearGroundAt(x, z) + lift;
  const steps = Math.max(1, Math.ceil(Math.hypot(position.x - x, position.z - z) / .025));
  let margin = Infinity;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ground = nearGroundAt(x + (position.x - x) * t, z + (position.z - z) * t);
    margin = Math.min(margin, base + (position.y - base) * t - ground);
  }
  return margin;
}

describe('camera at a crest', () => {
  it('keeps the boots visible at Tower Landing without steering or changing the zoom setting', () => {
    const state = newGame();
    const camera = new ChaseCamera();
    teleport(state, 'fire_tower_ridge', 569.37, -467.37);
    const subject = subjectFromState(state, NEUTRAL_INPUT);
    const surface = surfaceFromState(state, cameraGround);
    const { x, z } = subject.position;
    camera.snapBehind(subject);
    for (const distance of [2.5, 6, 18]) {
      for (const pitch of [.06, .34, 1.1]) {
        for (let i = 0; i < 24; i++) {
          const yaw = .34 + i * Math.PI / 12;
          camera.setOrbit({ yaw, pitch, distance });
          const pose = camera.update(subject, STILL, OPTIONS, surface, FIXED_STEP);
          expect(camera).toMatchObject({ pitch, distance });
          expect(bearingDifference(camera.yaw, yaw)).toBeCloseTo(0, 10);
          expect(pose.target.y).toBeCloseTo(nearGroundAt(x, z) + 1.5);
          expect(clearance(pose, x, z, .09)).toBeGreaterThan(0);
          expect(camera.update(subject, STILL, OPTIONS, surface, FIXED_STEP)).toEqual(pose);
        }
      }
    }
  });

  it('crosses the last sharp lip in small increments even at the longest, lowest orbit', () => {
    const path = footway(ISLANDS_BY_ID.fire_tower_ridge);
    const state = newGame();
    const camera = new ChaseCamera();
    const surface = surfaceFromState(state, cameraGround);
    let previous = NaN;
    for (let at = 72; at < 80; at += .065) {
      const { x, z } = onWay(path, at);
      teleport(state, 'fire_tower_ridge', x, z);
      const subject = subjectFromState(state, NEUTRAL_INPUT);
      camera.snapBehind(subject);
      camera.setOrbit({ yaw: -Math.PI / 3, pitch: .06, distance: 18 });
      const { target, position } = camera.update(subject, STILL, OPTIONS, surface, FIXED_STEP);
      const angle = Math.atan2(position.y - target.y, Math.hypot(position.x - x, position.z - z));
      if (Number.isFinite(previous)) expect(Math.abs(angle - previous)).toBeLessThan(.02);
      previous = angle;
    }
  });

  it('keeps the walker, the whole camp and the packed result in frame across two terraces', () => {
    const state = newGame();
    const id = 'fire_tower_ridge';
    teleport(state, id, 569.37, -467.37);
    state.players[0].heading = .34;
    const subject = subjectFromState(state, NEUTRAL_INPUT);
    const surface = surfaceFromState(state, cameraGround);
    const stations = [{ x: 568.789, z: -462.312 }, { x: 570.022, z: -459.09 }];
    for (const aspect of [4 / 3, 16 / 9, 21 / 9]) for (const sites of [stations, []]) {
      const pose = campCameraPose(subject, surface, sites, aspect);
      const camera = new PerspectiveCamera(pose.fieldOfView, aspect, .1, 5000);
      camera.position.copy(pose.position);
      camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
      camera.updateMatrixWorld();
      for (const [i, { x, z }] of [subject.position, ...sites].entries()) {
        expect(clearance(pose, x, z, i ? .04 : .1)).toBeGreaterThan(0);
        for (const height of [0, i ? 1.55 : 2]) {
          const ndc = new Vector3(x, nearGroundAt(x, z) + height, z).project(camera);
          expect(Math.max(Math.abs(ndc.x), Math.abs(ndc.y))).toBeLessThan(.9);
          expect(Math.abs(ndc.z)).toBeLessThan(1);
        }
      }
    }
    // A flat spot just upslope is too steep to reach in either direction.
    expect(plannedSites(selectCamp(state))).toEqual([]);
  });
});
