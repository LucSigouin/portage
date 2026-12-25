import { Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { poseRaven, ravenModel } from '../../src/look/animals/birds.ts';
import { illustratedModel } from '../../src/look/animals/illustrated.ts';
import { act, placement, Pose, writePose } from '../../src/look/animals/rig.ts';
import type { Act } from '../../src/look/animals/rig.ts';

const model = illustratedModel('raven')!;
function frame(action: Partial<Act>, bird = model) {
  const pose = new Pose(bird);
  poseRaven(pose, { ...act(), ...action });
  const matrices = bird.partNames.map(() => new Matrix4());
  writePose(pose, placement(), new Float32Array(matrices.length * 16), 0, matrices);
  return (joint: string) => matrices[pose.index(joint)];
}

it('keeps both feet planted while the bill reaches the ground', () => {
  const tip = new Vector3();
  for (let i = 0; i < model.vertices; i++) {
    if (model.partNames[model.part[i]] === 'head' && model.position[3 * i + 2] < tip.z)
      tip.fromArray(model.position, 3 * i);
  }
  for (const feed of [.1, .5, .8, 1]) {
    const matrix = frame({ feed });
    for (const foot of ['toesL', 'toesR']) {
      const sole = new Vector3(.04, 0, -.02);
      expect(sole.clone().applyMatrix4(matrix(foot)).distanceTo(sole)).toBeLessThan(1e-6);
    }
    const y = tip.clone().applyMatrix4(matrix('head')).y;
    expect(y).toBeGreaterThanOrEqual(0);
    if (feed === 1) expect(y).toBeLessThan(.015);
  }
  // The distant rig carries its feet directly on the body.
  const far = frame({ feed: 1 }, ravenModel());
  expect(new Vector3().applyMatrix4(far('body')).y).toBeCloseTo(0, 6);
});

it('alternates the raised foot and carries the shank with the toes', () => {
  const raised = new Set<string>();
  for (let i = 0; i < 20; i++) {
    const matrix = frame({ gait: 1, t: i / 20 });
    let grounded = 0;
    for (const side of ['L', 'R']) {
      const foot = 'toes' + side;
      const ankle = new Vector3().fromArray(model.pivots, 3 * model.partNames.indexOf(foot));
      const shank = ankle.clone().applyMatrix4(matrix('shank' + side));
      expect(ankle.applyMatrix4(matrix(foot)).distanceTo(shank)).toBeLessThan(1e-6);
      const height = new Vector3().applyMatrix4(matrix(foot)).y;
      if (height < 1e-6) grounded++;
      if (height > .015) raised.add(side);
    }
    expect(grounded).toBeGreaterThan(0);
  }
  expect(raised.size).toBe(2);
});

it('lifts the hackles on a call and lays them back during flight', () => {
  const ruff = (action: Partial<Act>) => {
    const matrix = frame(action);
    return new Vector3(0, .2, -.19).applyMatrix4(matrix('ruff')).applyMatrix4(matrix('head').clone().invert());
  };
  const rest = ruff({});
  expect(ruff({ extra: 1, t: .12 }).z).toBeLessThan(rest.z - .02);
  expect(ruff({ fly: 1 }).z).toBeGreaterThan(rest.z + .01);
});
