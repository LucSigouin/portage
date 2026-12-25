import { describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { poseJay, poseRaven } from '../../src/look/animals/birds.ts';
import { illustratedModel } from '../../src/look/animals/illustrated.ts';
import { act, placement, Pose, writePose } from '../../src/look/animals/rig.ts';

for (const name of ['jay', 'raven'] as const) {
  describe(name + ' contact and flight', () => {
    const model = illustratedModel(name)!;
    const pose = new Pose(model);
    const articulate = name === 'jay' ? poseJay : poseRaven;
    const scale = name === 'jay' ? .00538 : .0128;
    const vertices = (part: string) => {
      const indices: number[] = [];
      const joint = pose.index(part);
      for (let i = 0; i < model.vertices; i++) if (model.part[i] === joint) indices.push(i);
      return indices;
    };

    it('rests the three front pads and opposing hallux on the perch', () => {
      for (const foot of ['toesL', 'toesR']) {
        const at = new Vector3().fromArray(model.pivots, 3 * pose.index(foot));
        const contact = new Set<number>();
        for (const i of vertices(foot)) {
          const p = new Vector3().fromArray(model.position, 3 * i);
          if (p.y < -1e-6) throw Error('Toe below perch');
          const x = (p.x - at.x) / scale;
          const z = (p.z - at.z) / scale;
          if (p.y < 1e-6 && Math.abs(z) > 1.5) {
            contact.add(z > 0 ? 2 : Math.abs(x) < 1 ? 0 : Math.sign(x));
          }
        }
        expect(contact).toEqual(new Set([-1, 0, 1, 2]));
      }
    });

    it('keeps the wrist on the arm during takeoff without a second folded wing', () => {
      const data = new Float32Array(model.parents.length * 16);
      const matrices = model.partNames.map(() => new Matrix4());
      const skin = model.skin!;
      for (const side of ['L', 'R']) {
        const arm = pose.index('arm' + side);
        const hand = pose.index('hand' + side);
        const root = pose.index('body');
        const panel = vertices('arm' + side);
        const blended = (a: number, b: number) => panel.some(i =>
          skin[3 * i] === a && skin[3 * i + 1] === b && skin[3 * i + 2] > 0 && skin[3 * i + 2] < 1);
        expect(blended(root, arm)).toBe(true);
        expect(blended(arm, hand)).toBe(true);
        const wrist = new Vector3().fromArray(model.pivots, 3 * hand);
        for (let i = 0; i <= 64; i++) {
          const fly = i / 64;
          articulate(pose, { ...act(), fly, flap: fly, t: i / 60 });
          writePose(pose, placement(), data, 0, matrices);
          const gap = wrist.clone().applyMatrix4(matrices[arm]).distanceTo(wrist.clone().applyMatrix4(matrices[hand]));
          expect(gap).toBeLessThan(1e-6);
          if (pose.size[arm] > .65) expect(pose.size[pose.index('fold')]).toBe(0);
        }
      }
    });
  });
}
