import { expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { poseJay } from '../../src/look/animals/birds.ts';
import { illustratedModel } from '../../src/look/animals/illustrated.ts';
import { act, placement, Pose, writePose } from '../../src/look/animals/rig.ts';

it('pecks within 3 mm of level ground with both feet planted', () => {
  const model = illustratedModel('jay')!;
  const pose = new Pose(model);
  const data = new Float32Array(model.parents.length * 16);
  const matrices = model.partNames.map(() => new Matrix4());
  const point = new Vector3(), other = new Vector3();
  const skin = model.skin!;
  const feet = ['toesL', 'toesR'].map(name => pose.index(name));
  for (let i = 0; i <= 20; i++) {
    const feed = i / 20;
    poseJay(pose, { ...act(), feed, look: .6, t: 1.12 });
    writePose(pose, placement(), data, 0, matrices);
    const low = model.partNames.map(() => Infinity);
    for (let k = 0; k < model.vertices; k++) {
      const part = model.part[k];
      const j = k * 3;
      point.fromArray(model.position, j).applyMatrix4(matrices[skin[j]]);
      if (skin[j + 2]) {
        other.fromArray(model.position, j).applyMatrix4(matrices[skin[j + 1]]);
        point.lerp(other, skin[j + 2]);
      }
      low[part] = Math.min(low[part], point.y);
    }
    for (const bone of feet) expect(low[bone]).toBeCloseTo(0, 6);
    expect(Math.min(...low)).toBeGreaterThan(-1e-6);
    if (feed === 1) expect(low[pose.index('head')]).toBeLessThan(.003);
  }
});

it('draws both feet up on each hop and lands with the same pads on the ground', () => {
  const model = illustratedModel('jay')!;
  const pose = new Pose(model);
  const data = new Float32Array(model.parents.length * 16);
  const matrices = model.partNames.map(() => new Matrix4());
  const toes = [pose.index('toesL'), pose.index('toesR')];
  const point = new Vector3();
  // Measure in the moving bird's frame so the arc of the hop itself
  // cannot masquerade as articulation of the legs.
  for (let i = 0; i <= 60; i++) {
    const gait = Math.sin(Math.PI * i / 60);
    poseJay(pose, { ...act(), gait, t: i / 90, look: .41 });
    writePose(pose, placement(), data, 0, matrices);
    for (const foot of toes) {
      let low = Infinity;
      for (let k = 0; k < model.vertices; k++) {
        if (model.part[k] !== foot) continue;
        point.fromArray(model.position, 3 * k).applyMatrix4(matrices[foot]);
        low = Math.min(low, point.y);
      }
      expect(low).toBeGreaterThan(-.001);
      if (i === 30) expect(low).toBeGreaterThan(.007);
      if (i === 0 || i === 60) {
        expect(low).toBeCloseTo(0, 6);
        const delta = new Vector3().fromArray(model.pivots, 3 * foot);
        expect(delta.clone().applyMatrix4(matrices[foot]).distanceTo(delta)).toBeLessThan(1e-6);
      }
    }
  }
});
