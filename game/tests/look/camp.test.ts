import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ATTACHMENTS, ATTACHMENT_IDS } from '../../src/data/canoe.ts';
import { CanoeView } from '../../src/look/canoe.ts';
import { crewOf } from '../../src/look/crew.ts';
import { boxTouchesTriangle, slabsOf, trianglesOf } from './canoe-geometry.ts';
import { CHARACTER_IDS } from '../../src/data/cast.ts';
import { createCrew } from '../../src/look/b2/canoe.js';
import { CREW_LAYER } from '../../src/look/b2/post.js';
import { CampView } from '../../src/look/camp.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { CAMP_STATIONS, createGame } from '../../src/sim/index.ts';

describe('the portable camp', () => {
  it('marks the first crossing with one wind-driven wisp that stops drawing out of range', () => {
    const camp = new CampView();
    const state = createGame(3);
    const here = state.players[0].position;
    camp.addHearth(new THREE.Vector3(here.x, 1, here.z + 160), true);
    camp.addHearth(new THREE.Vector3(here.x - 90, 3, here.z + 165));
    camp.sync(state, null, 6);
    const smoke = camp.group.getObjectByName('First Fire smoke') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    expect(smoke.visible).toBe(true);
    expect(smoke.material.depthWrite).toBe(false);
    expect(smoke.material.uniforms.t.value).toBe(6);
    here.z -= 320;
    camp.sync(state, null, 6);
    expect(smoke.visible).toBe(false);
    camp.dispose();
  });
  it('draws each station on the ground, animates by the game clock and reuses it across moves', () => {
    const view = new CampView();
    const state = createGame(7);
    state.camp = CAMP_STATIONS.map((station, i) => ({
      station, owner: 0, islandId: 'home_knoll', position: { x: -279 + 2.4 * i, z: 1305 }, heading: Math.PI / 3,
    }));
    view.sync(state, null, 1);
    expect(view.group.children).toHaveLength(CAMP_STATIONS.length);
    let triangles = 0;
    let draws = 0;
    view.group.traverseVisible((mesh) => {
      if (!(mesh instanceof THREE.Mesh)) return;
      draws++;
      triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3
        * (mesh instanceof THREE.InstancedMesh ? mesh.count : 1);
    });
    expect(draws).toBeLessThanOrEqual(CAMP_STATIONS.length + 3);
    expect(triangles).toBeLessThan(12_000);
    for (const piece of state.camp) {
      const mesh = view.group.getObjectByName('camp:' + piece.station)!;
      const { x, z } = piece.position!;
      expect(mesh.position.toArray()).toEqual([x, nearGroundAt(x, z), z]);
      expect(mesh.rotation.y).toBeCloseTo(-piece.heading);
    }
    const fire = view.group.getObjectByName('camp:fire')!;
    const flames = fire.getObjectByName('flames') as THREE.InstancedMesh;
    const forge = view.group.getObjectByName('camp:forge')!;
    const forgeHeat = forge.getObjectByName('flames')!;
    view.group.updateMatrixWorld();
    expect(forgeHeat.matrix.elements[13]).toBeGreaterThan(0.7);
    const before = flames.instanceMatrix.array.slice();
    view.sync(state, null, 1);
    expect(flames.instanceMatrix.array).toEqual(before);
    view.sync(state, null, 1.1);
    expect(flames.instanceMatrix.array).not.toEqual(before);

    state.camp[0].position = null;
    state.camp[0].islandId = null;
    view.sync(state, null, 2);
    expect(fire.visible).toBe(false);
    expect(forge.visible).toBe(true);
    state.camp[0].position = { x: -280, z: 1305 };
    state.camp[0].islandId = 'home_knoll';
    view.sync(state, null, 3);
    expect(view.group.getObjectByName('camp:fire')).toBe(fire);
    expect(fire.visible).toBe(true);
    expect(fire.position.x).toBe(-280);
    view.dispose();
    expect(view.group.children).toHaveLength(0);
  });

  it.each(CHARACTER_IDS)('attaches a single pack to the %s torso only when carrying their own camp on foot', (character) => {
    const state = createGame(7, { crew: 2 });
    const view = new CampView();
    const figure = createCrew({}, character);
    figure.stand(0);
    state.players[0].mode = 'foot';
    state.camp = CAMP_STATIONS.map((station) => ({ station, owner: 1, position: null, islandId: null, heading: 0 }));
    const guest = createCrew({}, character);
    state.players[1].mode = 'foot';
    const draw = () => {
      view.sync(state, { figureOf: (id) => id === 0 ? figure.root : guest.root }, 1);
      return figure.root.getObjectsByProperty('name', 'camp pack');
    };
    expect(draw()).toHaveLength(0);
    expect(guest.root.getObjectsByProperty('name', 'camp pack')).toHaveLength(1);
    for (const piece of state.camp) piece.owner = 0;
    const packs = draw();
    expect(packs).toHaveLength(1);
    expect(guest.root.getObjectsByProperty('name', 'camp pack')).toHaveLength(0);
    expect(packs[0].parent).toBe(figure.root.children[0]);
    expect(packs[0].layers.isEnabled(CREW_LAYER)).toBe(true);
    figure.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(packs[0], true);
    expect(box.min.y).toBeGreaterThan(0.72);
    expect(box.max.y).toBeLessThan(1.5);
    expect(box.min.z).toBeLessThan(-0.35);
    state.players[0].asleep = true;
    expect(draw()).toHaveLength(0);
    state.players[0].asleep = false;
    state.players[0].mode = 'canoe';
    expect(draw()).toHaveLength(0);
    state.players[0].mode = 'foot';
    expect(draw()[0]).toBe(packs[0]);
    view.dispose();
    expect(packs[0].parent).toBeNull();
  });
});

describe('the camp aboard', () => {
  it('ties one pack per connected owner, reuses the rack across frames and clears it on landing or unpacking', () => {
    const state = createGame(3, { crew: 2 });
    const view = new CanoeView();
    const sync = () => {
      view.sync(state, crewOf(state), 0, 0, true, true);
      return view.group.getObjectByName('stowed camp') as THREE.Mesh | undefined;
    };
    expect(sync()).toBeUndefined();
    state.camp = CAMP_STATIONS.map((station) => ({ station, owner: 0, position: null, islandId: null, heading: 0 }));
    const rack = sync()!;
    expect(rack.userData.packs).toBe(1);
    expect(sync()).toBe(rack);
    let disposed = false;
    rack.geometry.addEventListener('dispose', () => {
      disposed = true;
    });
    state.camp[0].owner = 1;
    expect(sync()?.userData.packs).toBe(2);
    expect(disposed).toBe(true);
    state.players[1].connected = false;
    expect(sync()?.userData.packs).toBe(1);
    state.players[0].mode = 'foot';
    expect(sync()).toBeUndefined();
    state.players[1].connected = true;
    expect(sync()?.userData.packs).toBe(1);
    state.camp[0].position = { x: 0, z: 0 };
    state.camp[0].islandId = 'home_knoll';
    expect(sync()).toBeUndefined();
    view.dispose();
  });

  it.each([0, 1, 2, 3])('keeps a parked paddle clear when a kneeler steps ashore on hull %i', (tier) => {
    const state = createGame(3, { crew: 3 });
    const view = new CanoeView();
    state.canoe.hullTier = tier;
    state.canoe.beached = true;
    state.canoe.position = { x: 0, y: 0, z: 0 };
    state.canoe.heading = 0;
    state.camp = state.players.map((player) => ({ station: 'fire', owner: player.id, position: null, islandId: null, heading: 0 }));
    const kneeler = state.players.find((player) => player.seat === 2)!;
    view.sync(state, crewOf(state), 0, 0, true, true);
    kneeler.mode = 'foot';
    kneeler.seat = null;
    view.sync(state, crewOf(state), 0, 0.03, true, true);
    view.group.updateMatrixWorld(true);
    const rack = view.group.getObjectByName('stowed camp') as THREE.Mesh;
    expect(rack.userData.packs).toBe(2);
    const { members } = view as unknown as { members: Map<number, { berth: THREE.Group }> };
    const berth = members.get(kneeler.id)!.berth;
    expect(berth.visible).toBe(true);
    const triangles = trianglesOf(rack);
    const paddle = new THREE.Box3().setFromObject(berth, true);
    expect(paddle.isEmpty()).toBe(false);
    expect(boxTouchesTriangle(paddle, triangles)).toBe(false);
    view.dispose();
  });

  it.each([0, 1, 2, 3])('leaves all four seats and the paddle path clear on hull %i', (tier) => {
    const state = createGame(3, { crew: 4 });
    const view = new CanoeView();
    state.canoe.hullTier = tier;
    state.canoe.position = { x: 0, y: 0, z: 0 };
    state.canoe.heading = 0;
    state.canoe.attachments = ATTACHMENT_IDS.filter((id) => ATTACHMENTS[id].minimumHullTier <= tier);
    state.camp = state.players.map((player) => ({ station: 'fire', owner: player.id, position: null, islandId: null, heading: 0 }));
    for (const player of state.players) player.paddling = true;
    const crew = crewOf(state);
    view.sync(state, crew, 0, 0, true, true);
    view.group.updateMatrixWorld(true);
    const rack = view.group.getObjectByName('stowed camp') as THREE.Mesh;
    expect(rack.userData.packs).toBe(4);
    const box = new THREE.Box3().setFromObject(rack);
    expect(box.min.z).toBeGreaterThan(-0.3);
    expect(box.max.z).toBeLessThan(0.22);
    const triangles = trianglesOf(rack);
    for (let step = 0; step < 13; step++) {
      view.sync(state, crew, 1 / 12, step / 12, true, false);
      view.group.updateMatrixWorld(true);
      for (const player of state.players) {
        const figure = view.figureOf(player.id)!;
        figure.traverseVisible((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          for (const slab of slabsOf(child, 0.05)) {
            if (box.intersectsBox(slab)) expect(boxTouchesTriangle(slab, triangles), 'seat ' + player.seat).toBe(false);
          }
        });
      }
    }
    view.dispose();
  });
});
