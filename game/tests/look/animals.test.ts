/**
 * The animals (look/animals, LORE.md section 6): eight kinds, where and when they are, the heron's rule, look only,
 * the same on every screen, and inside the frame budget. No graphics card: the numbers the mesh is built from.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { inkMaterial } from '../../src/look/b2/palette.js';
import { ANIMAL_BUDGET } from '../../src/look/budget.ts';
import { ANIMAL_TRIANGLES, Animals, MODELS, animalMesh, hourAt, posesOf, reachShare } from '../../src/look/animals/index.ts';
import { ANIMAL_KINDS, HERON_FLIGHT_SECONDS, HeronHabit, census } from '../../src/look/animals/habits.ts';
import { illustratedModel } from '../../src/look/animals/illustrated.ts';
import { troutRings } from '../../src/look/animals/trout.ts';
import type { Habit, ModelName, World } from '../../src/look/animals/habits.ts';
import { boneShader } from '../../src/look/animals/material.ts';
import { TUNING } from '../../src/data/index.ts';
import { createGame, terrainHeight } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';

const HOUR = TUNING.time.hourSeconds;
const at = (hour: number): number => 2 * TUNING.time.daySeconds + hour * HOUR;
const world = (state: GameState, people: World['people'] = []): World => ({ time: state.time, hour: hourAt(state.time), state, people });

/** A camera at a point, looking at another. */
function eye(x: number, z: number, lookX: number, lookZ: number, height = 4): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 1700);
  camera.position.set(x, height, z);
  camera.lookAt(lookX, 0, lookZ);
  camera.updateMatrixWorld();
  return camera;
}

describe('the wildlife of the lake country', () => {
  const animals = new Animals(null);

  it('lives in the country, keeping the colonies and signs from LORE.md', () => {
    const counts = census(animals.animals);
    console.log('animals', JSON.stringify(counts));
    for (const kind of ANIMAL_KINDS) expect(counts[kind], kind).toBeGreaterThan(0);
    // A pair on each of the five main lakes and on Button Lake, the chick on Kettle, one at Whistle Rock.
    // A visitor at Trout Dam surfaces at a delivery.
    expect(counts.loon).toBe(5 * 2 + 2 + 1 + 1 + 1);
    // And their sign: the two nests, stumps by every beaver, a slide by every otter family, tracks by every moose, the white rocks.
    const sign = animals.animals.filter((animal) => animal.sign);
    console.log('sign', sign.map((animal) => animal.id).join(' '));
    expect(sign.filter((animal) => animal.model === 'loonNest')).toHaveLength(2);
    expect(sign.filter((animal) => animal.model === 'beaverStumps')).toHaveLength(counts.beaver);
    expect(sign.filter((animal) => animal.model === 'mooseTracks')).toHaveLength(counts.moose);
    expect(sign.filter((animal) => animal.model === 'otterSlide').length).toBeGreaterThanOrEqual(2);
    expect(sign.filter((animal) => animal.model === 'whiteRock').length).toBeGreaterThanOrEqual(2);
    // A heron at every fishing spot.
    expect(animals.animals.filter((animal) => animal.kind === 'heron').length).toBe(animals.animals.filter((animal) => animal instanceof HeronHabit).length);
    expect(new Set(animals.animals.map((animal) => animal.id)).size).toBe(animals.animals.length);
  });

  it('draws each model in parts, at its true size', () => {
    // Metres from the origin to the farthest point, folded wings and all: a loon is 80 cm, a moose 2.9 m long.
    const size: Record<ModelName, [number, number]> = {
      squirrel: [.4, .55], hare: [.5, .68],
      loon: [0.45, 0.8], loonChick: [0.2, 0.4], heron: [1.1, 1.4], beaver: [0.5, 1.8], otter: [0.7, 1.3], moose: [2, 3],
      gull: [0.55, 0.9], gullYoung: [0.55, 0.9], jay: [0.15, 0.35], raven: [0.55, 0.9],
      loonNest: [0.3, 0.6], beaverStumps: [0.8, 1.6], otterSlide: [2.2, 3.4], mooseTracks: [1.4, 2.5], whiteRock: [1, 5],
    };
    for (const name of Object.keys(MODELS) as ModelName[]) {
      const model = animals.model(name);
      expect(model.radius, name).toBeGreaterThan(size[name][0]);
      expect(model.radius, name).toBeLessThan(size[name][1]);
      if (!['loonNest', 'beaverStumps', 'otterSlide', 'mooseTracks', 'whiteRock'].includes(name)) expect(model.parents.length, name).toBeGreaterThan(2);
      // A model alone never takes a quarter of the room. The moose alone may take a third: it is the painted one
      // (moose.ts, sculpted and furred), and its brief (2026-11-17) gave it up to 8000 triangles, the game's biggest
      // animal drawn to the concept Luc picked. It is out only at first light, one to a marsh.
      expect(model.triangles, name).toBeLessThan(name === 'moose' ? 8000 : ANIMAL_TRIANGLES / 4);
    }
  });

  it('keeps the joints and scale of each of the eight close drawings inside the flock budget', () => {
    for (const name of ['loon', 'loonChick', 'heron', 'beaver', 'otter', 'gull', 'jay', 'raven'] as const) {
      const far = animals.model(name);
      const near = illustratedModel(name)!;
      expect(near.partNames, name).toEqual(expect.arrayContaining(far.partNames));
      expect(Math.abs(near.radius / far.radius - 1), name).toBeLessThan(0.1);
      expect(near.triangles, name).toBeLessThan(ANIMAL_TRIANGLES / 4);
      expect(near.position.every(Number.isFinite), name).toBe(true);
      expect(near.normal.every(Number.isFinite), name).toBe(true);
    }
  });

  it('holds the close heron drawing across a small change of distance in either direction', () => {
    const flock = new Animals(null);
    flock.calm = true;
    const heron = flock.animals.find((animal) => animal instanceof HeronHabit)!;
    const { x, z } = heron.home;
    const state = createGame(7);
    state.time = at(10);
    const close = (distance: number) => {
      const report = flock.update(state, eye(x, z + distance, x, z, 1.2));
      return report.list.find((entry) => entry.id === heron.id)?.detailed;
    };
    expect(close(6)).toBe(true);
    expect(close(50)).toBe(true);
    expect(close(65)).toBe(false);
    expect(close(50)).toBe(false);
    expect(close(40)).toBe(true);
    flock.mesh.geometry.dispose();
  });

  it('gives the viewer every pose of every model, and measures what the pose draws', () => {
    for (const name of Object.keys(MODELS) as ModelName[]) {
      for (const pose of posesOf(name)) {
        const { mesh, dispose } = animalMesh(name, pose);
        expect(mesh.geometry.getAttribute('position').count, `${name} ${pose}`).toBeGreaterThan(30);
        dispose();
      }
    }
    // A perched heron's open wings are folded away and not counted; in the air they are.
    const perched = animalMesh('heron', 'rest');
    const flying = animalMesh('heron', 'fly');
    expect(flying.mesh.geometry.getAttribute('position').count).toBeGreaterThan(perched.mesh.geometry.getAttribute('position').count);
    perched.dispose();
    flying.dispose();
  });
});

describe('the heron is the spot\'s light (LORE.md: "a heron stands at every fishing spot that is ready")', () => {
  it('stands at a ready spot, flies off as it is fished out, is gone while it rests, and comes back when it is ready', () => {
    const animals = new Animals(null);
    const heron = animals.animals.find((animal): animal is HeronHabit => animal instanceof HeronHabit)!;
    const state = createGame(7);
    state.time = at(10);
    expect(heron.ready(state)).toBe(true);
    expect(heron.update(world(state))).toBe(true);
    expect(heron.act.fly).toBe(0);
    // Fished out now: ready again in ten minutes.
    const spent = state.time;
    state.nodes[heron.node.id] = { readyAt: [spent + TUNING.nodes.refillSeconds], leftover: [] };
    expect(heron.ready(state)).toBe(false);
    state.time = spent + 1;
    expect(heron.update(world(state))).toBe(true);
    expect(heron.act.fly).toBeGreaterThan(0);
    state.time = spent + HERON_FLIGHT_SECONDS + 1;
    expect(heron.update(world(state))).toBe(false);
    state.time = spent + TUNING.nodes.refillSeconds - 1;
    expect(heron.update(world(state))).toBe(false);
    // Ready: it flies in, and stands.
    state.time = spent + TUNING.nodes.refillSeconds + 1;
    expect(heron.update(world(state))).toBe(true);
    expect(heron.act.fly).toBeGreaterThan(0);
    state.time = spent + TUNING.nodes.refillSeconds + HERON_FLIGHT_SECONDS + 1;
    expect(heron.update(world(state))).toBe(true);
    expect(heron.act.fly).toBe(0);
  });

  it('flies off when someone comes within 10 m and comes back once they leave', () => {
    const animals = new Animals(null);
    const heron = animals.animals.find((animal): animal is HeronHabit => animal instanceof HeronHabit)!;
    const state = createGame(7);
    state.time = at(10);
    heron.update(world(state));
    const stand = { x: heron.at.x, z: heron.at.z };
    const near = [{ x: stand.x + 8, z: stand.z, afloat: true }];
    state.time += 0.5;
    heron.update(world(state, near));
    state.time += 2;
    expect(heron.update(world(state, near))).toBe(true);
    expect(heron.act.fly).toBeGreaterThan(0);
    state.time += 10;
    expect(heron.update(world(state, near))).toBe(false);
    // Nobody near for a while: back on its spot.
    for (let step = 0; step < 80; step += 1) {
      state.time += 1;
      heron.update(world(state));
    }
    expect(heron.update(world(state))).toBe(true);
    expect(heron.act.fly).toBe(0);
    expect(Math.hypot(heron.at.x - stand.x, heron.at.z - stand.z)).toBeLessThan(0.01);
  });
});

describe('habits by the hour and the place', () => {
  const animals = new Animals(null);
  const out = (kind: string, hour: number): Habit[] => {
    const state = createGame(7);
    state.time = at(hour);
    return animals.animals.filter((animal) => animal.kind === kind && !animal.sign && animal.update(world(state)));
  };

  it('keeps the family moving through the afternoon at Otter Rock', () => {
    const family = animals.animals.filter(a => a.id.startsWith('otter.otter_rock.'));
    expect(family).toHaveLength(4);
    const state = createGame(7);
    for (const otter of family) {
      const samples: { x: number; z: number; look: number }[] = [];
      for (let frame = 0; frame < 180; frame++) {
        state.time = at(14) + frame / 30;
        if (otter.update(world(state))) samples.push({ x: otter.at.x, z: otter.at.z, look: otter.act.look });
      }
      expect(samples.length).toBeGreaterThan(30);
      if (otter.act.extra === 1) {
        expect(samples.some(s => Math.abs(s.look - samples[0].look) > .3)).toBe(true);
      } else {
        expect(samples.some(s => Math.hypot(s.x - samples[0].x, s.z - samples[0].z) > 1)).toBe(true);
      }
    }
  });

  it('keeps each kind to its hours', () => {
    expect(out('beaver', 12)).toHaveLength(0);
    expect(out('moose', 13)).toHaveLength(0);
    expect(out('moose', 6).length).toBeGreaterThan(0);
    expect(out('jay', 1)).toHaveLength(0);
    expect(out('jay', 11).length).toBeGreaterThan(0);
    expect(out('loon', 2).length).toBeGreaterThan(0);
    expect(out('otter', 8).length).toBeGreaterThan(0);
    // Beavers at dusk and dawn: across the hour each is out some of the time.
    const seen = new Set<string>();
    for (let minute = 0; minute < 180; minute += 1) for (const beaver of out('beaver', 19 + minute / 60)) seen.add(beaver.id);
    expect(seen.size).toBe(animals.animals.filter((animal) => animal.kind === 'beaver' && !animal.sign).length);
  });

  it('keeps swimmers on the water and the rest on the ground, round the clock', () => {
    const state = createGame(7);
    for (let minute = 0; minute < 24 * 60; minute += 7) {
      state.time = at(minute / 60);
      for (const animal of animals.animals) {
        if (!animal.update(world(state))) continue;
        if (animal.sign) {
          // Sign lies on the ground, or at the waterline.
          expect(Math.abs(animal.at.y - Math.max(terrainHeight(animal.at.x, animal.at.z), -0.05)), animal.id).toBeLessThan(0.05);
          continue;
        }
        const ground = terrainHeight(animal.at.x, animal.at.z);
        if (animal.id === 'beaver.heron_marsh' && animal.at.z > 600.5) {
          // The lodge is above the lake. The last leg is on foot.
          expect(animal.at.y, animal.id).toBeGreaterThan(ground - .025);
          if (ground > .15) expect(animal.act.lift).toBe(1);
        } else if (animal.kind === 'loon' || animal.kind === 'beaver' || (animal.kind === 'otter' && animal.act.extra === 0)) {
          expect(ground, `${animal.id} at ${minute} min`).toBeLessThan(-0.3);
        } else {
          // Never under the ground, and a moose never deeper than its belly.
          expect(animal.at.y, `${animal.id} at ${minute} min`).toBeGreaterThan(Math.min(ground, 0) - 0.05 - (animal.kind === 'moose' ? 0 : 0.5));
          if (animal.kind === 'moose') expect(ground, animal.id).toBeGreaterThan(-1.2);
        }
      }
    }
  });

  it('raises its breast on the stretch, tips forward to dive and leaves the rings behind it', () => {
    const loon = new Animals(null).animals.find(animal => animal.id === 'loon.trout')!;
    const state = createGame(3);
    const start = at(18.5);
    const sample = (age: number, alarms?: number[]) => {
      state.lodgeAlarms = alarms;
      state.time = start + 56 + age;
      const rings = Array.from({ length: 3 }, () => new THREE.Vector4(0, 0, 0, 0));
      troutRings(state.time, alarms, rings);
      return { visible: loon.update(world(state)), pitch: loon.at.pitch, rings };
    };
    const stretch = sample(4.24);
    expect(stretch.visible).toBe(true);
    expect(stretch.pitch).toBeGreaterThan(.4);
    const [a, b] = stretch.rings;
    expect(a.w).toBeGreaterThan(0);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(1.18);
    const dive = sample(29.28);
    expect(dive.pitch).toBeLessThan(-.25);
    const after = sample(30.47);
    expect(after.visible).toBe(false);
    expect(after.rings[0].x).toBeCloseTo(dive.rings[0].x);
    expect(after.rings[0].z).toBeGreaterThan(dive.rings[0].z);
    expect(after.rings[0].w).toBeLessThan(dive.rings[0].w);
    expect(sample(32.6).rings[0].w).toBe(0);
    const missed = sample(4.24, [start + 8]);
    expect(missed.visible).toBe(false);
    expect(missed.rings[0].w).toBe(0);
  });

  it('a loon goes down when a canoe comes within 28 m, and comes up far off', () => {
    const fresh = new Animals(null);
    const loon = fresh.animals.find((animal) => animal.id === 'loon.c-waist.a')!;
    const state = createGame(7);
    state.time = at(10) + 0.25;
    // A moment it is up of its own accord.
    while (!loon.update(world(state))) state.time += 1;
    const before = { x: loon.at.x, z: loon.at.z };
    const canoe = [{ x: before.x + 20, z: before.z, afloat: true }];
    state.time += 0.1;
    loon.update(world(state, canoe));
    // No visible jump to the surfacing point as the bird starts to dive.
    expect(Math.hypot(loon.at.x - before.x, loon.at.z - before.z)).toBeLessThan(.24);
    state.time += 3;
    expect(loon.update(world(state, canoe))).toBe(false);
    state.time += 25;
    loon.update(world(state));
    // Out of the reach that frightened it.
    expect(Math.hypot(loon.at.x - before.x, loon.at.z - before.z)).toBeGreaterThan(28);
  });
});

describe('look only, the same on every screen, inside the budget', () => {
  it('never changes the state', () => {
    const animals = new Animals(null);
    const state = createGame(7);
    const first = animals.animals[0];
    for (let step = 0; step < 50; step += 1) {
      state.time = at(6.5) + step * 0.4;
      const before = JSON.stringify(state);
      animals.update(state, eye(first.home.x + 30, first.home.z, first.home.x, first.home.z));
      expect(JSON.stringify(state)).toBe(before);
    }
  });

  it('is the same on two screens fed the same state', () => {
    const one = new Animals(null);
    const two = new Animals(null);
    const state = createGame(7);
    for (const hour of [5.2, 6.5, 10, 19.4]) {
      state.time = at(hour);
      for (let index = 0; index < one.animals.length; index += 1) {
        const a = one.animals[index];
        const b = two.animals[index];
        expect(a.update(world(state))).toBe(b.update(world(state)));
        expect([a.at.x, a.at.y, a.at.z, a.at.heading, a.act.feed, a.act.fly]).toEqual([b.at.x, b.at.y, b.at.z, b.at.heading, b.act.feed, b.act.fly]);
      }
    }
  });

  it('draws one mesh, at most the budget\'s triangles, nearest first, from every animal\'s home at every hour', () => {
    expect(ANIMAL_TRIANGLES).toBeLessThanOrEqual(ANIMAL_BUDGET.animals * ANIMAL_BUDGET.trianglesEach);
    const animals = new Animals(null);
    const state = createGame(7);
    let dearest = 0;
    for (const hour of [6.5, 11, 19.5]) {
      state.time = at(hour);
      for (const animal of animals.animals) {
        const report = animals.update(state, eye(animal.home.x + 12, animal.home.z + 12, animal.home.x, animal.home.z));
        dearest = Math.max(dearest, report.triangles);
        expect(report.triangles).toBeLessThanOrEqual(ANIMAL_TRIANGLES);
        const distances = report.list.map((item) => item.distance);
        expect(Math.max(0, ...distances)).toBeLessThanOrEqual(420 * 1.06);
      }
    }
    console.log(`animals: dearest eye ${dearest} triangles of ${ANIMAL_TRIANGLES}`);
    expect(animals.mesh.isMesh).toBe(true);
    expect(animals.mesh.children).toHaveLength(0);
  });

  it('holds the cap when more are out than it has room for, nearest first', () => {
    const animals = new Animals(null);
    // Every animal in reach of one eye high over the middle of the country, looking straight down.
    for (const animal of animals.animals) Object.assign(animal, { reach: 1e5 });
    const state = createGame(7);
    state.time = at(6.5);
    const camera = new THREE.PerspectiveCamera(170, 1, 1, 1e5);
    camera.position.set(0, 3000, 0);
    camera.lookAt(0, 0, 1);
    camera.updateMatrixWorld();
    const report = animals.update(state, camera);
    expect(report.out).toBeGreaterThan(report.drawn);
    expect(report.triangles).toBeLessThanOrEqual(ANIMAL_TRIANGLES);
    expect(report.triangles).toBeGreaterThan(ANIMAL_TRIANGLES * 0.9);
  });

  it('draws them nearer on the ladder\'s low rungs, so fewer', () => {
    expect(reachShare(0)).toBe(1);
    expect(reachShare(6)).toBeLessThan(1);
    expect(reachShare(11)).toBeLessThan(reachShare(6));
    const animals = new Animals(null);
    const state = createGame(7);
    state.time = at(11);
    const colony = animals.animals.find((animal) => animal.id === 'gull.silo_twins.0')!;
    const camera = eye(colony.home.x + 160, colony.home.z, colony.home.x, colony.home.z, 10);
    const top = animals.update(state, camera, 0).drawn;
    const low = animals.update(state, camera, 11).drawn;
    expect(top).toBeGreaterThan(low);
  });

  it('moves each vertex by its part in the game\'s own shader, and says so if that shader changes', () => {
    const shader = boneShader(inkMaterial.vertexShader);
    expect(shader).toContain('M = M * animalBone();');
    expect(shader).toContain('uniform highp sampler2D tBones;');
    expect(() => boneShader(inkMaterial.vertexShader.replace('vec4 wp = M * vec4(position, 1.);', 'vec4 wp = vec4(position, 1.);'))).toThrow();
  });
});
