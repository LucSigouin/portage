import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { poseGull } from '../../src/look/animals/birds.ts';
import { populate } from '../../src/look/animals/habits.ts';
import { illustratedModel } from '../../src/look/animals/illustrated.ts';
import { ANIMAL_TRIANGLES } from '../../src/look/animals/index.ts';
import { act, placement, Pose, writePose } from '../../src/look/animals/rig.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { createGame } from '../../src/sim/index.ts';

for (const name of ['gull', 'gullYoung'] as const) {
  describe.skipIf(name === 'gullYoung' && import.meta.env.MODE !== 'beta')(name + ' flight', () => {
    it('keeps each web within one millimetre of the visible granite as the standing birds turn', () => {
      const state = createGame(3);
      const model = illustratedModel(name)!;
      const pose = new Pose(model);
      const matrices = model.partNames.map(() => new Matrix4());
      const data = new Float32Array(16 * matrices.length);
      const p = new Vector3();
      const feet = ['toesL', 'toesR'].map(part => {
        const bone = pose.index(part);
        const offsets: number[] = [];
        model.part.forEach((joint, i) => { if (joint === bone) offsets.push(3 * i); });
        return { bone, offsets };
      });
      let perched = 0;
      for (const bird of populate().filter(b => b.model === name)) {
        for (const time of [0, 39, 78, 137, 220, 310]) {
          if (!bird.update({ state, time, hour: 10, people: [] }) || bird.act.fly) continue;
          perched++;
          poseGull(pose, bird.act);
          writePose(pose, bird.at, data, 0, matrices);
          for (const { bone, offsets } of feet) {
            let gap = Infinity;
            for (const offset of offsets) {
              p.fromArray(model.position, offset).applyMatrix4(matrices[bone]);
              gap = Math.min(gap, p.y - nearGroundAt(p.x, p.z));
            }
            expect(Math.abs(gap), bird.id).toBeLessThan(.001);
          }
        }
      }
      expect(perched).toBeGreaterThan(0);
    });

    it('retires the folded drawing before the first extended stroke', () => {
      const model = illustratedModel(name)!;
      expect(model.triangles).toBeLessThan(ANIMAL_TRIANGLES / 4);
      const pose = new Pose(model);
      for (let i = 0; i <= 64; i++) {
        const fly = i / 64;
        poseGull(pose, { ...act(), fly, flap: fly, t: i / 64 });
        const folded = pose.size[pose.index('fold')];
        const arm = pose.size[pose.index('armL')];
        expect(pose.size[pose.index('armR')]).toEqual(arm);
        if (i === 0) {
          expect(folded).toBe(1);
          expect(arm).toBe(0);
        }
        if (arm > 0.7) expect(folded).toBe(0);
        if (fly >= 0.44) expect(arm).toBe(1);
      }
    });

    it('keeps both shoulders attached and the two wrist seams closed throughout the beat', () => {
      const model = illustratedModel(name)!;
      const pose = new Pose(model);
      const matrices = model.partNames.map(() => new Matrix4());
      const data = new Float32Array(matrices.length * 16);
      const skin = model.skin!;
      const vertex = (i: number) => {
        const o = 3 * i;
        const v = new Vector3().fromArray(model.position, o);
        const a = v.clone().applyMatrix4(matrices[skin[o]]);
        return a.lerp(v.applyMatrix4(matrices[skin[o + 1]]), skin[o + 2]);
      };
      for (const side of ['L', 'R']) {
        const arm = pose.index('arm' + side),
          hand = pose.index('hand' + side);
        const fixed: number[] = [];
        const wrists = new Map<string, number>();
        const pairs: [number, number][] = [];
        for (let i = 0; i < model.vertices; i++) {
          const o = 3 * i;
          const key = model.position.slice(o, o + 3).join(',');
          if (model.part[i] === arm) {
            if (skin[o] === pose.index('body') && !skin[o + 2]) fixed.push(i);
            if (skin[o + 1] === hand && skin[o + 2] > 0) wrists.set(key, i);
          }
          if (model.part[i] === hand && wrists.has(key)) pairs.push([wrists.get(key)!, i]);
        }
        expect(fixed.length).toBeGreaterThan(0);
        expect(pairs.length).toBeGreaterThan(6);
        let gap = 0;
        for (let frame = 0; frame <= 36; frame++) {
          poseGull(pose, { ...act(), t: (0.42 * frame) / 36, fly: 1, flap: 1 });
          writePose(pose, placement(), data, 0, matrices);
          for (const [a, b] of pairs) gap = Math.max(gap, vertex(a).distanceTo(vertex(b)));
          for (const i of fixed) gap = Math.max(gap, vertex(i).distanceTo(new Vector3().fromArray(model.position, 3 * i)));
        }
        expect(gap).toBeLessThan(1e-6);
      }
    });

    it('opens the lower bill to call or beg and closes it in flight', () => {
      const model = illustratedModel(name)!;
      const pose = new Pose(model);
      const matrices = model.partNames.map(() => new Matrix4());
      const data = new Float32Array(matrices.length * 16);
      const head = pose.index('head');
      const jaw = pose.index('jaw');
      const hinge = new Vector3().fromArray(model.pivots, 3 * jaw);
      const tip = new Vector3(0, 0.308, -0.329);
      expect(model.parents[jaw]).toBe(head);
      expect(model.part.includes(jaw)).toBe(true);
      for (const [open, fly] of [
        [0, 0],
        [1, 0],
        [1, 1],
      ]) {
        const gesture = name === 'gull' ? { lift: open } : { feed: open };
        poseGull(pose, { ...act(), t: 0.63, look: 0.51, extra: -0.78, ...gesture, fly });
        writePose(pose, placement(), data, 0, matrices);
        const relative = matrices[head].clone().invert().multiply(matrices[jaw]);
        expect(hinge.clone().applyMatrix4(relative).distanceTo(hinge)).toBeLessThan(1e-6);
        const delta = tip.y - tip.clone().applyMatrix4(relative).y;
        if (open && !fly) expect(delta).toBeGreaterThan(0.02);
        else expect(Math.abs(delta)).toBeLessThan(1e-6);
      }
    });
  });
}
