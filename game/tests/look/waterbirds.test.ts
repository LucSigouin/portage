import { Box3, Matrix4, PerspectiveCamera, Vector3, type ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { poseGull, poseHeron, poseLoon } from '../../src/look/animals/birds.ts';
import { createGame } from '../../src/sim/index.ts';
import { Animals, animalMesh } from '../../src/look/animals/index.ts';
import { illustratedModel } from '../../src/look/animals/illustrated.ts';
import { Pose, act, placement, writePose } from '../../src/look/animals/rig.ts';

// Measure the posed skin, including the ends of the toes. Checking the
// pivots alone misses a stationary legging or a foot dangling in flight.
function feet(name: 'heron' | 'gullYoung', fly: number) {
  const model = illustratedModel(name)!;
  const pose = new Pose(model);
  const matrices = model.partNames.map(() => new Matrix4());
  const animate = name === 'heron' ? poseHeron : poseGull;
  animate(pose, { ...act(), fly, flap: fly, t: .2 });
  writePose(pose, placement(), new Float32Array(matrices.length * 16), 0, matrices);
  const box = new Box3(), p = new Vector3();
  const toes = [pose.index('toesR'), pose.index('toesL')];
  for (let i = 0; i < model.vertices; i++) {
    const part = model.part[i];
    if (toes.includes(part)) box.expandByPoint(p.fromArray(model.position, 3 * i).applyMatrix4(matrices[part]));
  }
  return box;
}

describe('shorebird poses', () => {
  it('keeps a broad heron shoulder through lift-off as the folded feathers disappear', () => {
    const model = illustratedModel('heron')!;
    const pose = new Pose(model), joints = model.partNames.map(() => new Matrix4());
    const data = new Float32Array(joints.length * 16);
    const skin = model.skin!, body = pose.index('body'), fold = pose.index('fold');
    expect(model.triangles).toBeLessThan(6000);
    for (const side of ['R', 'L']) {
      const arm = pose.index('arm' + side), shoulder: number[] = [];
      for (let k = 0; k < skin.length; k += 3) {
        if (skin[k] === body && skin[k + 1] === arm && skin[k + 2] > 0 && skin[k + 2] < .8) shoulder.push(k);
      }
      for (const fly of [.44, .65, 1]) for (const t of [.17, .71]) {
        poseHeron(pose, { ...act(), fly, flap: fly, t });
        expect(pose.size[fold]).toBe(0);
        writePose(pose, placement(), data, 0, joints);
        const box = new Box3(), p = new Vector3(), q = new Vector3();
        for (const k of shoulder) {
          p.fromArray(model.position, k);
          q.copy(p).applyMatrix4(joints[body]);
          box.expandByPoint(q.lerp(p.applyMatrix4(joints[arm]), skin[k + 2]));
        }
        expect(box.max.z - box.min.z).toBeGreaterThan(.22);
      }
    }
  });

  it('straightens the wader’s legs and trails the toes behind the tail', () => {
    const resting = feet('heron', 0);
    expect(resting.min.y).toBeGreaterThanOrEqual(0);
    expect(resting.min.y).toBeLessThan(.007);
    const flying = feet('heron', 1);
    expect(flying.min.z).toBeGreaterThan(.55);
    expect(flying.min.y).toBeGreaterThan(.55);
    expect(flying.max.y - flying.min.y).toBeLessThan(.08);
  });

  it('keeps the feathered thighs and bent hocks apart through the stride and takeoff', () => {
    const model = illustratedModel('heron')!;
    const pose = new Pose(model), joints = model.partNames.map(() => new Matrix4());
    const data = new Float32Array(joints.length * 16), skin = model.skin!;
    const legs = ['legL', 'legR'].map(name => {
      const vertices: number[] = [], leg = pose.index(name);
      model.part.forEach((part, v) => { if (part === leg) vertices.push(v * 3); });
      return { vertices, box: new Box3() };
    });
    const p = new Vector3(), q = new Vector3();
    for (let i = 0; i <= 48; i++) for (const fly of [0, i / 48]) {
      poseHeron(pose, { ...act(), fly, gait: 1 - fly, t: i * Math.PI / (24 * 2.2) });
      writePose(pose, placement(), data, 0, joints);
      for (const { vertices, box } of legs) {
        box.makeEmpty();
        for (const k of vertices) {
          p.fromArray(model.position, k).applyMatrix4(joints[skin[k]]);
          if (skin[k + 2]) p.lerp(q.fromArray(model.position, k).applyMatrix4(joints[skin[k + 1]]), skin[k + 2]);
          box.expandByPoint(p);
        }
        expect(box.min.y).toBeGreaterThan(0);
      }
      expect(legs[0].box.max.x).toBeLessThan(legs[1].box.min.x);
    }
  });

  it.skipIf(import.meta.env.MODE !== 'beta')('lifts both of the young gull’s webbed feet clear in flight', () => {
    const resting = feet('gullYoung', 0);
    const flying = feet('gullYoung', 1);
    expect(resting.min.y).toBeGreaterThanOrEqual(0);
    expect(resting.min.y).toBeLessThan(.007);
    expect(flying.min.y).toBeGreaterThan(.075);
    expect(flying.min.z).toBeGreaterThan(.10);
    expect(flying.max.y - flying.min.y).toBeLessThan(.02);
  });
});

describe('wading and lift-off', () => {
  for (const name of ['heron', 'gull', 'gullYoung'] as const) {
    it.skipIf(name === 'gullYoung' && import.meta.env.MODE !== 'beta')(
      `keeps each ${name} toe above the mud and folds it behind the ankle in flight`, () => {
        const model = illustratedModel(name)!;
        const pose = new Pose(model), matrices = model.partNames.map(() => new Matrix4());
        const data = new Float32Array(matrices.length * 16);
        const animate = name === 'heron' ? poseHeron : poseGull;
        const pads = ['toesR', 'toesL'].map(key => {
          const joint = pose.index(key);
          const vertices: number[] = [];
          model.part.forEach((part, i) => { if (part === joint) vertices.push(i); });
          return { joint, vertices, box: new Box3() };
        });
        const point = new Vector3();
        for (let i = 0; i <= 48; i++) for (const fly of [0, i / 48]) {
          animate(pose, { ...act(), fly, t: i * Math.PI / (24 * 2.2), gait: 1 - fly });
          writePose(pose, placement(), data, 0, matrices);
          for (const { joint, vertices, box } of pads) {
            box.makeEmpty();
            for (const v of vertices) box.expandByPoint(point.fromArray(model.position, 3 * v).applyMatrix4(matrices[joint]));
            expect(box.min.y).toBeGreaterThanOrEqual(0);
            if (fly === 1) {
              const ankle = point.fromArray(model.pivots, 3 * joint).applyMatrix4(matrices[joint]);
              expect(box.max.z - ankle.z).toBeGreaterThan(name === 'heron' ? .105 : .043);
            }
          }
          expect(pads[0].box.min.x).toBeGreaterThan(pads[1].box.max.x);
          if (!fly) expect(Math.min(pads[0].box.min.y, pads[1].box.min.y)).toBeLessThan(.002);
        }
      });
  }
});

describe('continuous feather surfaces', () => {
  // Compare a moving, blended vertex against the weighted sum of the
  // two posed joint positions. The still viewer and the live GPU use
  // the same bind positions and retain the rigid parts that remain.
  it('draws the chick’s throat between its neck and head in the viewer', () => {
    const model = illustratedModel('loonChick')!;
    const pose = new Pose(model), joints = model.partNames.map(() => new Matrix4());
    const neck = pose.index('neck'), head = pose.index('head');
    const k = model.skin!.findIndex((v, i, a) => i % 3 === 0 && v === neck && a[i + 1] === head && a[i + 2] > .3 && a[i + 2] < .7);
    expect(k).toBeGreaterThanOrEqual(0);
    poseLoon(pose, { ...act(), feed: 1 });
    writePose(pose, placement(), new Float32Array(joints.length * 16), 0, joints);
    const p = new Vector3().fromArray(model.position, k);
    const expected = p.clone().applyMatrix4(joints[neck]).lerp(p.applyMatrix4(joints[head]), model.skin![k + 2]);
    const { mesh, dispose } = animalMesh('loonChick', 'feed');
    const actual = new Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position'), k / 3);
    expect(expected.distanceTo(actual)).toBeLessThan(.000001);
    dispose();
  });

  it('offsets both bone rows as the flock is packed, including the shadow pass', () => {
    const flock = new Animals();
    flock.calm = true;
    flock.hourOverride = 10;
    const colony = flock.animals.find(a => a.id === 'gull.silo_twins.0')!;
    const camera = new PerspectiveCamera(86, 16 / 9, .1, 1000);
    const { x, z } = colony.home;
    camera.position.set(x, 7, z + 20);
    camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
    const { list } = flock.update(createGame(7), camera);
    const bone = flock.mesh.geometry.getAttribute('aBone');
    expect(bone.itemSize).toBe(3);
    const material = flock.mesh.material as ShaderMaterial;
    expect(material.userData.posedDepth.vertexShader).toBe(material.vertexShader);
    let vertex = 0, row = 0, blended = 0, misses = 0;
    for (const animal of flock.animals) {
      const item = list.find(a => a.id === animal.id);
      if (!item) continue;
      const model = item.detailed ? illustratedModel(animal.model)! : flock.model(animal.model);
      for (let i = 0; i < model.vertices; i++) {
        const t = model.skin?.[i * 3 + 2] ?? 0;
        if (t && row > 0) blended++;
        if (bone.getZ(vertex) !== t || bone.getX(vertex) !== row + (model.skin?.[i * 3] ?? model.part[i])
          || (t && bone.getY(vertex) !== row + model.skin![i * 3 + 1])) misses++;
        vertex++;
      }
      row += model.parents.length;
    }
    expect(blended).toBeGreaterThan(0);
    expect(misses).toBe(0);
    expect(vertex).toBe(flock.mesh.geometry.drawRange.count);
    flock.mesh.geometry.dispose();
  });
});
