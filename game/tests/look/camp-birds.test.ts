import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { poseJay, poseGull, poseRaven } from '../../src/look/animals/birds.ts';
import { illustratedModel } from '../../src/look/animals/illustrated.ts';
import { act, placement, Pose, writePose } from '../../src/look/animals/rig.ts';

const birds = { jay: poseJay, gull: poseGull, raven: poseRaven };

describe('the illustrated camp birds', () => {
  for (const name of ['jay', 'gull', 'raven'] as const) {
    it(`keeps the ${name}'s feet on the perch and attached as its legs tuck back`, () => {
      const model = illustratedModel(name)!;
      const pose = new Pose(model);
      const matrices = model.partNames.map(() => new Matrix4());
      const data = new Float32Array(16 * matrices.length);
      const legs = model.partNames.indexOf('legs');
      for (const fly of [0, 0.3, 0.7, 1]) {
        birds[name](pose, { ...act(), fly, flap: fly, t: 0.37 });
        writePose(pose, placement(), data, 0, matrices);
        for (const foot of ['toesL', 'toesR']) {
          const i = model.partNames.indexOf(foot);
          expect(model.parents[i]).toBe(legs);
          const joint = new Vector3().fromArray(model.pivots, 3 * i);
          expect(joint.clone().applyMatrix4(matrices[i]).distanceTo(joint.applyMatrix4(matrices[legs]))).toBeLessThan(1e-6);
          const vertex = new Vector3();
          let lowest = Infinity;
          let highest = -Infinity;
          for (let j = 0; j < model.vertices; j++) {
            if (model.part[j] !== i) continue;
            vertex.fromArray(model.position, j * 3).applyMatrix4(matrices[i]);
            lowest = Math.min(lowest, vertex.y);
            highest = Math.max(highest, vertex.y);
          }
          if (!fly) expect(Math.abs(lowest)).toBeLessThan(0.001);
          // The talons remain level at the ankle while the leg sweeps back.
          expect(highest - lowest).toBeLessThan(0.014);
        }
      }
    });
  }
});

describe('turning the head', () => {
  for (const name of ['jay', 'gull', 'raven'] as const) {
    it(`bends the ${name}'s neck continuously, with the bill below its resting position when feeding`, () => {
      const model = illustratedModel(name)!;
      const pose = new Pose(model);
      const head = pose.index('head');
      const skin = model.skin!;
      let tip = new Vector3();
      let blend = false;
      for (let i = 0; i < model.vertices; i++) {
        if (model.part[i] === head && model.position[i * 3 + 2] < tip.z) {
          tip = new Vector3().fromArray(model.position, i * 3);
        }
        if (skin[i * 3 + 1] === head && skin[i * 3 + 2] > 0 && skin[i * 3 + 2] < 1) blend = true;
      }
      expect(blend).toBe(true);
      const matrices = model.partNames.map(() => new Matrix4());
      const data = new Float32Array(16 * matrices.length);
      for (const feed of [0.1, 0.5, 1]) {
        birds[name](pose, { ...act(), feed });
        writePose(pose, placement(), data, 0, matrices);
        expect(tip.clone().applyMatrix4(matrices[head]).y).toBeLessThan(tip.y);
      }
    });
  }

  it('opens the lower mandible below the upper bill throughout a croak', () => {
    const model = illustratedModel('raven')!;
    const pose = new Pose(model);
    const matrices = model.partNames.map(() => new Matrix4());
    const data = new Float32Array(16 * matrices.length);
    const upper = pose.index('head');
    const lower = pose.index('jaw');
    for (const t of [0, 0.087, 0.175, 0.262]) {
      poseRaven(pose, { ...act(), t, extra: 1 });
      writePose(pose, placement(), data, 0, matrices);
      const tip = new Vector3(0, 0.28, -0.335);
      expect(tip.clone().applyMatrix4(matrices[lower]).y).toBeLessThan(tip.applyMatrix4(matrices[upper]).y);
    }
  });
});
