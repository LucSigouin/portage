/**
 * The tool in hand (soft look): over the idle and walk clips the right arm is posed as a carry, the upper arm hanging
 * a little forward and the forearm pointing ahead, so the tool rides ahead of the hip, never up at the shoulder.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CARRY, HANGING_CLIPS, carryArm } from '../../../src/look/soft/figure.ts';

/** A figure like the models: a body turned half round inside the root, an arm of bones hanging straight down. */
function figure(yaw = 0) {
  const root = new THREE.Object3D();
  root.position.set(4, 1, -2);
  root.rotation.y = yaw;
  const body = new THREE.Object3D();
  body.rotation.y = Math.PI;
  root.add(body);
  const upper = new THREE.Bone();
  upper.position.set(0.22, 1.4, 0);
  // A bone's own frame turned off the root's, as an exported rig's is.
  upper.quaternion.setFromEuler(new THREE.Euler(0.3, -0.7, 2.9));
  body.add(upper);
  const fore = new THREE.Bone();
  const hand = new THREE.Bone();
  upper.add(fore);
  fore.add(hand);
  // Hang the arm straight down in the root's frame, whatever the bones' own frames are.
  root.updateMatrixWorld(true);
  const down = new THREE.Vector3(0, -1, 0);
  fore.position.copy(down.clone().multiplyScalar(0.3).applyQuaternion(upper.getWorldQuaternion(new THREE.Quaternion()).invert()));
  root.updateMatrixWorld(true);
  hand.position.copy(down.clone().multiplyScalar(0.28).applyQuaternion(fore.getWorldQuaternion(new THREE.Quaternion()).invert()));
  root.updateMatrixWorld(true);
  return { root, upper, fore, hand };
}

/** A bone's place in the root's own frame (it faces +z, its right side is -x). */
function inRoot(root: THREE.Object3D, bone: THREE.Object3D): THREE.Vector3 {
  root.updateMatrixWorld(true);
  return root.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
}

describe('the soft figure carries a tool ahead of the hip', () => {
  it('poses only the clips whose arm would hang', () => {
    expect([...HANGING_CLIPS].sort()).toEqual(['idle', 'walk']);
  });

  for (const yaw of [0, 1.1, -2.6]) {
    it(`hand low and ahead, forearm forward (figure turned ${yaw} rad)`, () => {
      const { root, upper, fore, hand } = figure(yaw);
      const hangingHand = inRoot(root, hand);
      carryArm(root, upper, fore, hand);
      const shoulder = inRoot(root, upper);
      const elbow = inRoot(root, fore);
      const fist = inRoot(root, hand);
      // The arm keeps its lengths.
      expect(elbow.distanceTo(shoulder)).toBeCloseTo(0.3, 5);
      expect(fist.distanceTo(elbow)).toBeCloseTo(0.28, 5);
      // Lower than the chest (well under the shoulder), higher than the hanging hand: about the hip.
      expect(shoulder.y - fist.y).toBeGreaterThan(0.3);
      expect(fist.y).toBeGreaterThan(hangingHand.y + 0.05);
      // Ahead of the body, not out to the side.
      expect(fist.z - shoulder.z).toBeGreaterThan(0.3);
      expect(Math.abs(fist.x - shoulder.x)).toBeLessThan(0.15);
      // The forearm points mostly forward, a little down: not bent up at the shoulder.
      const forearm = fist.clone().sub(elbow).normalize();
      expect(forearm.z).toBeGreaterThan(0.8);
      expect(forearm.y).toBeLessThan(0);
      // The upper arm hangs, a little forward.
      const upperArm = elbow.clone().sub(shoulder).normalize();
      expect(upperArm.y).toBeLessThan(-0.85);
      expect(upperArm.z).toBeGreaterThan(0);
    });
  }

  it('the walk keeps part of the clip\'s swing, the hand still ahead', () => {
    const still = figure();
    carryArm(still.root, still.upper, still.fore, still.hand);
    const swungBack = figure();
    // The clip swings the upper arm back: about the body's x, which is the root's -x (the body is turned half round).
    swungBack.upper.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-1, 0, 0), 0.5));
    expect(inRoot(swungBack.root, swungBack.fore).z).toBeLessThan(-0.1);
    carryArm(swungBack.root, swungBack.upper, swungBack.fore, swungBack.hand, CARRY.swing);
    const stillElbow = inRoot(still.root, still.fore);
    const swungElbow = inRoot(swungBack.root, swungBack.fore);
    expect(swungElbow.z).toBeLessThan(stillElbow.z - 0.02);
    expect(inRoot(swungBack.root, swungBack.hand).z - inRoot(swungBack.root, swungBack.upper).z).toBeGreaterThan(0.15);
  });
});
