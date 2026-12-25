import { Box3, Matrix4, Triangle, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { mooseModel, poseMoose } from '../../src/look/animals/moose.ts';
import { PAINTED } from '../../src/look/animals/sculpt.ts';
import { act, placement, Pose, writePose } from '../../src/look/animals/rig.ts';

const model = mooseModel();
const pose = new Pose(model);
const skin = model.skin!;
const transforms = model.partNames.map(() => new Matrix4());
const texels = new Float32Array(model.parents.length * 16);
const point = new Vector3();
const other = new Vector3();

function placed(i: number) {
  const k = i * 3;
  point.fromArray(model.position, k).applyMatrix4(transforms[skin[k]]);
  if (skin[k + 2] > 0) {
    other.fromArray(model.position, k).applyMatrix4(transforms[skin[k + 1]]);
    point.lerp(other, skin[k + 2]);
  }
  return point;
}

describe('moose', () => {
  it('keeps the whole bull finite and inside its budget, including the hidden water drops', () => {
    expect(model.triangles).toBeLessThan(8000);
    for (const data of [model.normal, model.color, model.position, model.tex, model.skin!]) {
      expect(data.every(Number.isFinite)).toBe(true);
    }
    expect(mooseModel(false).triangles).toBeLessThan(model.triangles);
    const joints = new Set<string>();
    for (let v = 0; v < model.vertices; v++) {
      if (skin[3 * v + 2]) joints.add(model.partNames[skin[3 * v + 1]]);
    }
    const legs = ['FL', 'FR', 'RL', 'RR'].flatMap((side) => ['thigh' + side, 'shin' + side, 'foot' + side]);
    expect(joints).toEqual(new Set(['neck', 'head', 'bell', ...legs]));
  });

  it.each([
    { name: 'antler', material: PAINTED.ANTLER },
    { name: 'coat', material: PAINTED.FUR },
  ])('keeps the $name normals facing outwards across both sides', ({ material }) => {
    // The wash flips the normal for a back face. A mirrored palm with
    // reversed winding will catch the sun on its underside.
    const sides = new Set<number>();
    const triangle = new Triangle();
    const face = new Vector3();
    const smooth = new Vector3();
    const vertex = new Vector3();
    let agreement = 1;
    for (let i = 0; i < model.vertices; i += 3) {
      if (model.info[4 * i + 2] !== material) continue;
      triangle.a.fromArray(model.position, i * 3);
      triangle.b.fromArray(model.position, i * 3 + 3);
      triangle.c.fromArray(model.position, i * 3 + 6);
      // The loft closes a zero-width ring by collapsing the second
      // triangle of each quad. Only the remaining triangle has a face.
      if (material === PAINTED.FUR && triangle.getArea() === 0) continue;
      if (triangle.a.x !== 0) sides.add(Math.sign(triangle.a.x));
      smooth.set(0, 0, 0);
      for (let k = 0; k < 3; k++) smooth.add(vertex.fromArray(model.normal, (i + k) * 3));
      agreement = Math.min(agreement, triangle.getNormal(face).dot(smooth.normalize()));
    }
    expect(sides).toEqual(new Set([-1, 1]));
    expect(agreement).toBeGreaterThan(0);
  });

  it('presents a broad palm from the front as well as the side', () => {
    // Area of the outer blade projected on each plane, counting
    // the upper and lower faces together once. Omit the beam.
    const palms = [new Vector3(), new Vector3()];
    const face = new Triangle();
    const n = new Vector3();
    for (let i = 0; i < model.vertices; i += 3) {
      if (model.info[4 * i + 2] !== PAINTED.ANTLER) continue;
      face.a.fromArray(model.position, 3 * i);
      face.b.fromArray(model.position, 3 * i + 3);
      face.c.fromArray(model.position, 3 * i + 6);
      const x = face.getMidpoint(point).x;
      if (Math.abs(x) < 0.38) continue;
      face.getNormal(n);
      n.set(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z));
      palms[Number(x > 0)].addScaledVector(n, face.getArea() / 2);
    }
    for (const palm of palms) {
      expect(palm.x).toBeGreaterThan(0.1);
      expect(palm.z).toBeGreaterThan(0.13);
    }
  });

  it('matches the hide and the joint weights all around the four leg openings', () => {
    const body = pose.index('body');
    const surface = new Map<string, number>();
    const key = (i: number) =>
      point
        .fromArray(model.position, 3 * i)
        .toArray()
        .join(',');
    for (let i = 0; i < model.vertices; i++) {
      if (model.part[i] === body && model.info[i * 4 + 2] === PAINTED.FUR) surface.set(key(i), i);
    }
    for (const suffix of ['FL', 'FR', 'RL', 'RR']) {
      const thigh = pose.index('thigh' + suffix);
      const joined = new Set<number>();
      for (let i = 0; i < model.vertices; i++) {
        if (model.part[i] !== thigh) continue;
        const v = surface.get(key(i));
        if (v === undefined) continue;
        joined.add(v);
        for (const data of [model.normal, model.color, skin]) {
          expect(data.subarray(3 * i, 3 * i + 3)).toEqual(data.subarray(3 * v, 3 * v + 3));
        }
        expect(model.tex.subarray(4 * i, 4 * i + 4)).toEqual(model.tex.subarray(4 * v, 4 * v + 4));
      }
      expect(joined.size).toBe(12);
    }
  });

  it('keeps both ears clear of the antlers while listening and looking around', () => {
    const ears = [pose.index('ear-1'), pose.index('ear1')];
    const vertices: number[] = [];
    const rack: { bounds: Box3; triangle: Triangle }[] = [];
    // Test in head space, where the rack remains fixed. Each face
    // of the ear gets a conservative box plus a 5 mm margin.
    for (let i = 0; i < model.vertices; i += 3) {
      if (ears.includes(model.part[i])) vertices.push(i);
      if (model.info[4 * i + 2] !== PAINTED.ANTLER) continue;
      const triangle = new Triangle();
      triangle.a.fromArray(model.position, 3 * i);
      triangle.b.fromArray(model.position, 3 * i + 3);
      triangle.c.fromArray(model.position, 3 * i + 6);
      const bounds = new Box3().setFromPoints([triangle.a, triangle.b, triangle.c]);
      rack.push({ bounds, triangle });
    }
    const local = new Matrix4();
    const patches = vertices.map(() => new Box3());
    const envelope = new Box3();
    expect(vertices.length).toBeGreaterThan(0);
    for (const lift of [0, 1])
      for (const look of [-1, 0, 1])
        for (let step = 0; step < 12; step++) {
          const t = ((step / 12) * Math.PI * 2) / 1.4;
          poseMoose(pose, { ...act(), t, look, lift });
          writePose(pose, placement(), texels, 0, transforms);
          local.copy(transforms[pose.index('head')]).invert();
          envelope.makeEmpty();
          vertices.forEach((i, k) => {
            const patch = patches[k].makeEmpty();
            for (let j = i; j < i + 3; j++) patch.expandByPoint(placed(j).applyMatrix4(local));
            envelope.union(patch.expandByScalar(0.005));
          });
          const nearby = rack.filter(({ bounds }) => envelope.intersectsBox(bounds));
          const contact = patches.some((patch) =>
            nearby.some(({ bounds, triangle }) => bounds.intersectsBox(patch) && patch.intersectsTriangle(triangle)),
          );
          expect(contact).toBe(false);
        }
  });

  it('keeps the skin under the throat facing out while drinking and turning', () => {
    const body = pose.index('body');
    const neck = pose.index('neck');
    const surface = new Triangle();
    const smooth = new Vector3();
    const n = new Vector3();
    let least = 1;
    let checked = 0;
    for (const look of [-0.35, 0, 0.35]) {
      for (const feed of [0.6, 0.8, 1]) {
        poseMoose(pose, { ...act(), look, feed });
        writePose(pose, placement(), texels, 0, transforms);
        for (let i = 0; i < model.vertices; i += 3) {
          if (model.part[i] !== body || model.position[3 * i + 1] > 1.61) continue;
          if (![0, 1, 2].some((k) => skin[3 * (i + k)] === neck || skin[3 * (i + k) + 1] === neck)) continue;
          surface.a.copy(placed(i));
          surface.b.copy(placed(i + 1));
          surface.c.copy(placed(i + 2));
          if (surface.getArea() < 1e-5) continue;
          smooth.set(0, 0, 0);
          for (let j = 0; j < 3; j++) {
            const k = (i + j) * 3;
            n.fromArray(model.normal, k).transformDirection(transforms[skin[k]]);
            other.fromArray(model.normal, k).transformDirection(transforms[skin[k + 1]]);
            smooth.add(n.lerp(other, skin[k + 2]));
          }
          least = Math.min(least, surface.getNormal(n).dot(smooth.normalize()));
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
    expect(least).toBeGreaterThan(0);
  });

  it('keeps the swinging fringe of the bell clear of the jaw and brisket', () => {
    const body = pose.index('body');
    const bell = pose.index('bell');
    const fringe = new Map<string, number>();
    const hide: number[] = [];
    for (let i = 0; i < model.vertices; i++) {
      point.fromArray(model.position, 3 * i);
      if (model.part[i] === bell && point.y < 1.36) fringe.set(point.toArray().join(','), i);
      if (i % 3 === 0 && model.part[i] === body) hide.push(i);
    }
    expect(fringe.size).toBeGreaterThan(0);
    const locks = [...fringe.values()].map((i) => ({ i, v: new Vector3() }));
    const region = new Box3();
    const face = new Triangle();
    const normal = new Vector3();
    const closest = new Vector3();
    for (const look of [-0.35, 0, 0.35]) {
      for (let step = 0; step <= 16; step++) {
        const t = ((step / 16) * Math.PI * 2) / 3.4;
        for (const motion of [{ feed: step / 16 }, { gait: 1 }, { lift: step / 16 }]) {
          poseMoose(pose, { ...act(), t, look, ...motion });
          writePose(pose, placement(), texels, 0, transforms);
          region.makeEmpty();
          for (const { i, v } of locks) region.expandByPoint(v.copy(placed(i)));
          region.expandByScalar(0.05);
          const gaps = locks.map(() => Infinity);
          for (const i of hide) {
            face.a.copy(placed(i));
            face.b.copy(placed(i + 1));
            face.c.copy(placed(i + 2));
            if (face.getArea() < 1e-6 || !region.intersectsTriangle(face)) continue;
            face.getNormal(normal);
            locks.forEach(({ v }, k) => {
              face.closestPointToPoint(v, closest);
              const gap = v.distanceTo(closest);
              if (gap < Math.abs(gaps[k])) gaps[k] = closest.sub(v).dot(normal) > 0 ? -gap : gap;
            });
          }
          expect(Math.min(...gaps)).toBeGreaterThan(0.005);
        }
      }
    }
  });

  it('gives each hoof two level, load-bearing toes and carries the coronet with the foot', () => {
    for (const suffix of ['FL', 'FR', 'RL', 'RR']) {
      const foot = pose.index('foot' + suffix);
      const thigh = pose.index('thigh' + suffix);
      const x = model.pivots[3 * foot];
      const toes = [new Box3(), new Box3()];
      let cuff = 0;
      for (let i = 0; i < model.vertices; i++) {
        point.fromArray(model.position, 3 * i);
        if (model.part[i] === foot && point.y === 0) toes[Number(point.x > x)].expandByPoint(point);
        if (model.part[i] === thigh && point.y < 0.085) {
          expect(skin[3 * i]).toBe(foot);
          cuff++;
        }
      }
      expect(cuff).toBeGreaterThan(0);
      expect(toes[0].max.x).toBeLessThan(toes[1].min.x);
      for (const toe of toes) {
        const span = toe.getSize(point);
        expect(span.x).toBeGreaterThan(0.05);
        expect(span.z).toBeGreaterThan(0.17);
      }
    }
  });

  it('plants at least two cloven hooves throughout a stride without driving the others below the soil', () => {
    const feet = ['FL', 'FR', 'RL', 'RR'].map((s) => pose.index('foot' + s));
    const raised = new Set<number>();
    for (let step = 0; step < 64; step++) {
      const t = ((step / 64) * Math.PI * 2) / 3.4;
      poseMoose(pose, { ...act(), t, gait: 1 });
      writePose(pose, placement(), texels, 0, transforms);
      const lows = feet.map(() => Infinity);
      let height = Infinity;
      for (let i = 0; i < model.vertices; i++) {
        const foot = feet.indexOf(model.part[i]);
        const { y } = placed(i);
        height = Math.min(height, y);
        if (foot >= 0) lows[foot] = Math.min(lows[foot], y);
      }
      expect(height).toBeGreaterThan(-0.001);
      expect(lows.filter((y) => Math.abs(y) < 0.001).length).toBeGreaterThanOrEqual(2);
      lows.forEach((y, i) => {
        if (y > 0.052) raised.add(i);
      });
    }
    expect(raised.size).toBe(4);
  });

  it('reaches into belly-deep water and keeps the muzzle ahead of the knees', () => {
    const head = pose.index('head');
    let muzzle = -1;
    for (let i = 0; i < model.vertices; i++) {
      if (skin[i * 3] !== head || model.info[4 * i + 2] !== PAINTED.FUR) continue;
      if (muzzle < 0 || model.position[i * 3 + 2] < model.position[muzzle * 3 + 2]) muzzle = i;
    }
    expect(muzzle).toBeGreaterThanOrEqual(0);
    for (let step = 0; step <= 20; step++) {
      poseMoose(pose, { ...act(), t: 0.02 * step, feed: step / 20 });
      writePose(pose, placement(), texels, 0, transforms);
      const nose = placed(muzzle);
      expect(nose.z).toBeLessThan(-1.02);
      if (step === 20) {
        expect(nose.y).toBeLessThan(1);
        expect(nose.y).toBeGreaterThan(0.55);
      }
    }
  });
});
