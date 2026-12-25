import { Matrix4, Vector3, Vector4 } from 'three';
import { expect, it } from 'vitest';
import { createGame } from '../../src/sim/step.ts';
import { waveHeight, waterRoughnessAt } from '../../src/sim/index.ts';
import type { World } from '../../src/look/animals/habits.ts';
import { populate } from '../../src/look/animals/habits.ts';
import { illustratedModel } from '../../src/look/animals/illustrated.ts';
import { MODELS } from '../../src/look/animals/index.ts';
import { Pose, writePose } from '../../src/look/animals/rig.ts';
import { PAINTED } from '../../src/look/animals/sculpt.ts';
import { footContacts, waterContacts } from '../../src/look/animals/surface.ts';

function actor(name: 'moose' | 'heron' | 'loon' | 'loonChick' | 'otter') {
  const animal = populate().find(a => !a.sign && a.model === name)!;
  const pose = new Pose(illustratedModel(name) ?? MODELS[name].build());
  const matrices = pose.model.partNames.map(() => new Matrix4());
  const data = new Float32Array(16 * matrices.length);
  const draw = (size = 8, world?: World, submerged?: Vector4[]) => {
    const rings = Array.from({length: size}, () => new Vector4());
    MODELS[name].pose(pose, animal.act);
    writePose(pose, animal.at, data, 0, matrices);
    return rings.slice(0, waterContacts(rings, 0, animal, pose, matrices, world, submerged));
  };
  return { ...animal, draw, matrices, pose };
}

it('follows the four actual wading legs and releases the muzzle when the bull looks up', () => {
  const moose = actor('moose');
  moose.at.y = -.85;
  expect(moose.draw()).toHaveLength(4);
  moose.act.feed = 1;
  expect(moose.draw()).toHaveLength(5);
  expect(moose.draw(2)).toHaveLength(2);
  moose.at.y = 1;
  expect(moose.draw()).toHaveLength(0);
});

it('releases each lifted hoof and refracts each wet leg down to its own sole', () => {
  const moose = actor('moose');
  const legs = Array.from({ length: 4 }, () => new Vector4());
  Object.assign(moose.at, { x: 0, y: .012, z: 0, scale: 1 });
  expect(moose.draw()).toHaveLength(0);
  moose.at.y = -.01;
  expect(moose.draw()).toHaveLength(4);
  moose.act.gait = 1;
  let lifted = false;
  for (let i = 0; i < 48; i++) {
    moose.act.t = i / 24;
    const rings = moose.draw(4, undefined, legs);
    const feet = ['FL', 'FR', 'RL', 'RR'].map(suffix => {
      const j = moose.pose.index('foot' + suffix);
      return new Vector3().fromArray(moose.pose.model.pivots, 3 * j).applyMatrix4(moose.matrices[j]);
    }).filter(p => p.y <= 0);
    lifted ||= feet.length < 4;
    expect(rings).toHaveLength(feet.length);
    feet.forEach((p, j) => {
      expect(legs[j].x).toBeCloseTo(p.x, 5);
      expect(legs[j].y).toBeCloseTo(p.z, 5);
      expect(legs[j].z).toBeCloseTo(-p.y, 5);
      expect(legs[j].w).toBeCloseTo(.048, 5);
    });
  }
  expect(lifted).toBe(true);
  // A standing animal presents the wider knee and hock in deep water.
  moose.act.gait = 0;
  moose.at.y = -.68;
  expect(moose.draw(4, undefined, legs)).toHaveLength(4);
  for (const leg of legs) expect(leg.w).toBeGreaterThan(.07);
});

it('centres the Heron Marsh drinking ring on the waterline of the jaw', () => {
  const moose = actor('moose');
  const world: World = { state: createGame(3), hour: 7.5, people: [], time: 450 };
  const wet = Array.from({ length: 5 }, () => new Vector4());
  Object.assign(moose.at, { x: -556.98375, y: -.633068, z: 586.88657, heading: .878086, scale: 1 });
  Object.assign(moose.act, { t: 1373, feed: 1, look: .06943 });
  const rings = moose.draw(5, world, wet);
  expect(rings).toHaveLength(5);
  // Measured from the rendered lip contour at this pose. The old
  // shoulder-to-chin line was 15 cm away, outside the cheek.
  expect(Math.hypot(rings[4].x + 556.134, rings[4].y - 586.142)).toBeLessThan(.015);
  expect(Math.hypot(rings[4].z, rings[4].w)).toBeCloseTo(.17, 1);
  expect(wet[4].w).toBeLessThan(0);
  moose.act.feed = 0;
  expect(moose.draw(5, world, wet)).toHaveLength(4);
});

it('tracks the lowest posed muzzle against the wave through a feeding cycle at every site', () => {
  const { pose, matrices } = actor('moose');
  const data = new Float32Array(16 * matrices.length);
  const rings = Array.from({ length: 5 }, () => new Vector4());
  const wet = rings.map(() => new Vector4());
  const world: World = { state: createGame(3), hour: 7.5, people: [], time: 450 };
  const model = pose.model, head = pose.index('head');
  const muzzle: Vector3[] = [];
  const body = pose.index('body');
  const belly: Vector3[] = [];
  for (let i = 0; i < model.vertices; i++) {
    if (model.position[3 * i + 2] < -1.33 && model.info[4 * i + 2] === PAINTED.FUR && model.skin?.[3 * i] === head) {
      muzzle.push(new Vector3().fromArray(model.position, 3 * i));
    }
    if (model.position[3 * i + 1] < 1.15 && model.skin?.[3 * i] === body && !model.skin[3 * i + 2]) {
      belly.push(new Vector3().fromArray(model.position, 3 * i));
    }
  }
  expect(belly.length).toBeGreaterThan(0);
  const feet = ['FL', 'FR', 'RL', 'RR'].map(s => pose.index('foot' + s));
  const level = (x: number, z: number) => waveHeight(x, z, world.time, waterRoughnessAt(x, z, world.state.weather.stormLevel));
  const point = new Vector3();
  const animals = populate().filter(a => a.model === 'moose' && !a.sign);
  expect(animals.length).toBeGreaterThanOrEqual(3);
  for (const bull of animals) {
    let contact = 0, dryBelly = 0;
    for (let i = 0; i < 90; i++) {
      world.time = 450 + i * .28;
      expect(bull.update(world)).toBe(true);
      MODELS.moose.pose(pose, bull.act);
      writePose(pose, bull.at, data, 0, matrices);
      const count = waterContacts(rings, 0, bull, pose, matrices, world, wet);
      const submerged = (p: Vector3, bone: number) => {
        const { x, y, z } = point.copy(p).applyMatrix4(matrices[bone]);
        return y < level(x, z);
      };
      const dipping = muzzle.some(p => submerged(p, head));
      // At Wolf Sand the crest occasionally brushes the chest fringe.
      // Keep the torso clear and the hoof reflections on the rising wave.
      if (!belly.some(p => submerged(p, body))) dryBelly++;
      feet.forEach((foot, j) => {
        const sole = point.fromArray(model.pivots, 3 * foot).applyMatrix4(matrices[foot]);
        expect(sole.y + wet[j].z).toBeCloseTo(level(rings[j].x, rings[j].y), 3);
      });
      if (dipping) contact++;
      expect(count).toBe(dipping ? 5 : 4);
      expect(wet[count - 1].w < 0).toBe(dipping);
    }
    expect(dryBelly / 90).toBeGreaterThan(.9);
    expect(contact).toBeGreaterThan(0);
    expect(contact).toBeLessThan(90);
  }
});

it('leaves no circles under a heron taking off or an otter dozing on rock', () => {
  const heron = actor('heron');
  heron.at.y = -.13;
  expect(heron.draw()).toHaveLength(2);
  heron.act.fly = 1;
  expect(heron.draw()).toHaveLength(0);
  const otter = actor('otter');
  otter.at.y = -.05;
  expect(otter.draw()).toHaveLength(1);
  otter.act.extra = 1;
  expect(otter.draw()).toHaveLength(0);
});

it('clips the submerged leg at the water surface and follows the stepping foot', () => {
  const heron = actor('heron');
  const legs = [new Vector4(), new Vector4()];
  Object.assign(heron.at, { y: -.13, scale: 1 });
  expect(heron.draw(2, undefined, legs)).toHaveLength(2);
  for (const leg of legs) {
    expect(leg.z).toBeCloseTo(.112, 2);
    expect(leg.w).toBeCloseTo(.012);
  }
  const foot = legs[0].clone();
  heron.at.z += .34;
  heron.at.y += .04;
  heron.draw(2, undefined, legs);
  expect(legs[0].y - foot.y).toBeCloseTo(.34);
  expect(legs[0].z - foot.z).toBeCloseTo(-.04);
});

it('uses a smaller stroke for the chick, aligned with its own heading', () => {
  const adult = actor('loon');
  const chick = actor('loonChick');
  chick.at.heading = Math.PI / 2;
  const ring = chick.draw()[0];
  expect(ring.w).toBeCloseTo(0);
  expect(ring.z).toBeGreaterThan(0);
  expect(ring.z).toBeLessThan(-adult.draw()[0].w);
});

it('keeps the wake in wave troughs and lets it go under with the diver', () => {
  const otter = actor('otter');
  const state = createGame(3);
  const x = 9.95, z = -446.49;
  const world: World = { state, hour: 7.5, people: [], time: 0 };
  const roughness = waterRoughnessAt(x, z, .6);
  state.weather.stormLevel = .6;
  let lowest = Infinity;
  for (let i = 0; i < 72; i++) {
    world.time = i * .35;
    const surface = waveHeight(x, z, world.time, roughness);
    Object.assign(otter.at, { x, z, y: surface - .193 });
    lowest = Math.min(lowest, otter.at.y);
    expect(otter.draw(8, world)).toHaveLength(1);
    otter.at.y = surface - .6;
    expect(otter.draw(8, world)).toHaveLength(0);
  }
  expect(lowest).toBeLessThan(-.36);
});

it.each(['jay','raven','gull','gullYoung','hare','squirrel'] as const)('grounds both %s feet and follows the pose', name => {
  const animal = populate().find(a => !a.sign && a.model === name)!;
  const pose = new Pose(illustratedModel(name) ?? MODELS[name].build());
  const matrices = pose.model.partNames.map(() => new Matrix4());
  const data = new Float32Array(16 * matrices.length);
  const points = Array.from({ length: 8 }, () => new Vector4());
  const place = () => {
    MODELS[name].pose(pose, animal.act);
    writePose(pose, animal.at, data, 0, matrices);
    return footContacts(points, 0, animal, pose, matrices);
  };
  Object.assign(animal.at, { x: 3, y: .2, z: 7, heading: .9, scale: 1 });
  expect(place()).toBe(4);
  for(const p of points.slice(0,4)){
    expect(Math.abs(p.y-animal.at.y)).toBeLessThan(.025);
    expect(p.w).toBeGreaterThan(0);
    expect(p.w).toBeLessThan(.12);
  }
  const base = points[0].clone();
  animal.at.x += .3;
  expect(place()).toBe(4);
  expect(points[0].x-base.x).toBeCloseTo(.3);
  expect(footContacts(points,7,animal,pose,matrices)).toBe(7);
  if (name !== 'hare' && name !== 'squirrel') {
    animal.act.fly = 1;
    expect(place()).toBe(0);
  }
});
