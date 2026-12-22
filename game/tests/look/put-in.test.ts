import * as THREE from 'three';
import { expect, it } from 'vitest';
import { PUT_IN, SHORE_PLANTS } from '../../src/data/putin.ts';
import { Swimmer } from '../../src/look/animals/swimming.ts';
import { dressPutIn, PUT_IN_REACH } from '../../src/look/put-in.ts';
import { createGame, terrainHeight, waveHeight, waterRoughnessAt } from '../../src/sim/index.ts';

it('steers the loon family around a passing bow and a wader without jumping onto land or back to a loop', () => {
  const state = createGame(3, { start: 'island', crew: 2 });
  const shore = dressPutIn();
  const camera = new THREE.PerspectiveCamera(43, 16 / 9, .3, 1700);
  const birds = shore.group.children.filter(obj => obj instanceof THREE.Group);
  const visitor = state.players[1];
  const positions = () => {
    shore.update(state, camera, state.players[0].position, false);
    return birds.map(bird => bird.position.clone());
  };
  try {
    let before = positions();
    expect(before.length).toBe(3);
    const { x, z } = before[2];
    visitor.mode = 'foot';
    const boat = state.canoe;
    boat.heading = 0;
    boat.speed = 5;
    boat.position.x = x;
    boat.position.z = z + 17;
    const dt = 1/20;
    for (let frame = 0; frame < 470; frame++) {
      state.playedSeconds += dt;
      state.time += dt;
      boat.position.z -= boat.speed * dt;
      if (frame === 105) boat.speed = 0;
      if (frame === 131) {
        visitor.position.x = before[2].x;
        visitor.position.z = before[2].z - .65;
      }
      if (frame === 160) visitor.position = {...state.players[0].position};
      const after = positions();
      for(let i = 0; i < 3; i++) {
        const { x, y, z } = after[i];
        expect(Math.hypot(x-before[i].x,z-before[i].z)).toBeLessThan(2.2 * dt);
        expect(y).toBeCloseTo(waveHeight(x,z,state.time,waterRoughnessAt(x,z,state.weather.stormLevel))+.011, 5);
        expect(terrainHeight(x,z)).toBeLessThan(-.3);
        if (Math.abs(z - boat.position.z) <= 2.45) expect(Math.abs(x - boat.position.x)).toBeGreaterThan(.94);
      }
      if (frame === 158) expect(after[2].distanceTo(new THREE.Vector3(visitor.position.x,0,visitor.position.z))).toBeGreaterThan(2);
      before=after;
    }
    expect(before[2].distanceTo(before[0])).toBeLessThan(4.1);
  } finally {
    shore.dispose();
  }
});

it('gives the bow and a backing stern room, then swims on from the clear side', () => {
  for (const speed of [5.25, -2]) {
    const state = createGame(3, { start: 'island' });
    const swimmer = new Swimmer();
    const course = { x: -350, z: 1229, heading: Math.PI / 2 };
    const boat = state.canoe;
    boat.hullTier = 3;
    boat.heading = 0;
    boat.speed = speed;
    boat.position.x = course.x;
    boat.position.z = course.z + Math.sign(speed) * 12;
    swimmer.advance(state, 0, course, .5, 20);
    let before = swimmer.x;
    for (let i = 1; i <= 200; i++) {
      boat.position.z -= speed / 20;
      swimmer.advance(state, i / 20, course, .5, 20);
      if (Math.abs(boat.position.z - swimmer.z) <= 3.2) expect(Math.abs(swimmer.x - boat.position.x)).toBeGreaterThan(1);
      expect(swimmer.x).toBeGreaterThanOrEqual(before);
      before = swimmer.x;
    }
    expect(swimmer.x).toBeGreaterThan(course.x + 5.5);
  }
});

it('keeps one painted crown per tree across the north approach, the old 82 m cut and a return trip', () => {
  const state = createGame(1138735010, { start: 'island' });
  const shore = dressPutIn(240);
  const camera = new THREE.PerspectiveCamera(60, 1.6, .3, 1700);
  const matrix = new THREE.Matrix4();
  const trees = SHORE_PLANTS.filter(([k]) => k === 'pine' || k === 'birch' || k === 'spruce');
  function approach(distance: number) {
    const x = PUT_IN.edge.x + distance * .71, z = PUT_IN.edge.z + distance * Math.sqrt(1 - .71 ** 2);
    camera.position.set(x + 5, 4, z + 7);
    camera.lookAt(x, 1, z);
    camera.updateMatrixWorld();
    shore.update(state, camera, { x, y: 0, z }, false);
    const crowns = new Map<string, number[]>();
    let calls = 0, triangles = 0, height = 0;
    shore.group.traverseVisible(mesh => {
      if (!(mesh instanceof THREE.Mesh)) return;
      calls++;
      const count = mesh instanceof THREE.InstancedMesh ? mesh.count : 1;
      triangles += count * (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3;
      if (!(mesh instanceof THREE.InstancedMesh) || !trees.some(([kind]) => kind === mesh.name)) return;
      const ink = mesh.geometry.getAttribute('aInst');
      for (let i = 0; i < count; i++) {
        mesh.getMatrixAt(i, matrix);
        const [u, y, v] = matrix.elements.slice(12);
        const key = [mesh.name, u, v].join(',');
        expect(crowns.has(key)).toBe(false);
        crowns.set(key, [y, ink.getX(i), ink.getZ(i)]);
        height = Math.max(height, matrix.elements[5] * mesh.geometry.boundingBox!.max.y);
      }
    });
    return { calls, triangles, height, crowns };
  }
  try {
    const far = approach(240);
    expect(far.calls).toBe(3);
    expect(far.triangles).toBeLessThan(17_000);
    expect(far.crowns.size).toBe(trees.length);
    expect(far.height).toBeGreaterThan(12);
    for (const d of [130, 119, 112, 105, 96, 85.08, 82.01, 81.99, 81.62, 72, 61, 48, 32]) {
      const view = approach(d);
      expect(view.crowns, String(d)).toEqual(far.crowns);
      expect(Math.abs(view.height - far.height)).toBeLessThan(.2);
      // Three additional batches for the road, wagon and bridge. Keep the original total triangle budget.
      expect(view.calls).toBeLessThanOrEqual(26);
      expect(view.triangles).toBeLessThanOrEqual(387_218);
    }
    expect(approach(82.01)).toEqual(approach(81.99));
    expect(approach(32).triangles).toBeGreaterThan(350_000);
    expect(approach(240)).toEqual(far);
    expect(approach(PUT_IN_REACH - 1).height).toBeLessThan(.01);
    expect(approach(PUT_IN_REACH + 1).calls).toBe(0);
  } finally {
    shore.dispose();
  }
});

it('leaves the woods behind the opening camera out of the draw and restores the same ink after an orbit', () => {
  const state = createGame(32, { start: 'island' });
  const player = state.players[0].position;
  const shore = dressPutIn();
  const batches = shore.group.children.filter((item): item is THREE.InstancedMesh => item instanceof THREE.InstancedMesh);
  const camera = new THREE.PerspectiveCamera(43.1, 16 / 9, 0.3, 1700);
  const matrix = new THREE.Matrix4();
  const read = () => {
    const plants = new Map<string, number[]>();
    for (const mesh of batches) {
      const ink = mesh.geometry.getAttribute('aInst');
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        const [x, , z] = matrix.elements.slice(12);
        plants.set([mesh.name, x, z].join(','), [ink.getX(i), ink.getZ(i)]);
      }
    }
    return plants;
  };
  const turn = (degrees: number, shadows = false) => {
    const a = degrees * Math.PI / 180;
    const x = player.x - 1.234 * Math.cos(a), z = player.z - 1.234 * Math.sin(a);
    camera.position.set(x - 5.83 * Math.sin(a), player.y + 1.765, z + 5.83 * Math.cos(a));
    camera.lookAt(x, player.y + 1.126, z);
    camera.updateMatrixWorld();
    shore.update(state, camera, player, shadows);
    return read();
  };
  const all = read();
  const opening = turn(148);
  expect(opening.size).toBeGreaterThan(0);
  expect(opening.size).toBeLessThan(all.size * 0.8);
  const casting = turn(148, true);
  for (const [plant, ink] of opening) expect(casting.get(plant)).toEqual(ink);
  expect(casting.size).toBeLessThan(all.size);
  const reverse = turn(328);
  expect([...reverse.keys()].some((plant) => !opening.has(plant))).toBe(true);
  for (const [plant, ink] of [...opening, ...reverse]) expect(ink).toEqual(all.get(plant));
  expect(turn(148)).toEqual(opening);
  shore.dispose();
});

it('does not rewind a swimming bird to the start of its course after a short frame stall', () => {
  const state = createGame(3, { start: 'island' });
  const swimmer = new Swimmer();
  const course = {x: -350, z: 1229, heading: Math.PI / 2};
  for (let i = 0; i <= 80; i++) swimmer.advance(state, i / 10, course, .5, 20);
  const x = swimmer.x;
  expect(x - course.x).toBeGreaterThan(3);
  swimmer.advance(state, 11, course, .5, 20);
  expect(swimmer.x).toBeGreaterThan(x);
  expect(swimmer.x - x).toBeLessThanOrEqual(1.01);
});

it('dives ahead of an approaching canoe, leaves rings and comes up on the clear side', () => {
  const state = createGame(3, { start: 'island' });
  const swimmer = new Swimmer();
  const course = {x: -350, z: 1229, heading: Math.PI / 2};
  const boat = state.canoe;
  boat.beached = false;
  boat.heading = 0;
  boat.position.x = course.x;
  boat.speed = 4;
  const splashes: number[] = [];
  const ring = (x: number) => splashes.push(x);
  let before = 0, deepest = 0;
  for (let i = 0; i <= 180; i++) {
    const time = i / 30;
    boat.position.z = course.z + 8 - boat.speed * time;
    swimmer.advance(state, time, course, .5, 20);
    const dive = swimmer.dive(state, time, ring);
    expect(swimmer.dive(state, time, ring)).toBe(dive);
    expect(Math.abs(dive - before)).toBeLessThan(.1);
    before = dive;
    deepest = Math.max(deepest, dive);
  }
  expect(deepest).toBe(1);
  expect(before).toBe(0);
  expect(splashes).toHaveLength(2);
  expect(splashes[1] - splashes[0]).toBeGreaterThan(1);
});
