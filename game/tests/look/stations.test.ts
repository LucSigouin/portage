/**
 * Camp things on the ground, from their own meshes with no graphics card (wave B, `look/stations.ts`,
 * `look/soft/stations.ts`): each of the six is drawn within its footprint and stands on the ground, turned as the
 * rules turn its footprint; the layer follows `state.placed`; the ghost shows pale or red; the soft look takes a model
 * from the table by `station/<id>` and the coded drawing where there is none.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PLACEABLES, PLACEABLE_IDS } from '../../src/data/index.ts';
import { createGame, footprintPoints, terrainHeight } from '../../src/sim/index.ts';
import type { PlacedThing } from '../../src/sim/index.ts';
import { GHOST_REFUSED, PlacedThings, codedStation, fitToFootprint } from '../../src/look/stations.ts';
import { STATION_MODEL_IDS, softStations } from '../../src/look/soft/stations.ts';
import type { Model } from '../../src/look/soft/models.ts';
import { HOME, openGround } from '../ashore-support.ts';

const boxOf = (object: THREE.Object3D): THREE.Box3 => {
  object.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(object);
};

describe('each camp thing drawn for the ground', () => {
  for (const kind of PLACEABLE_IDS) {
    it(`${kind}: inside its footprint, foot on the ground, as large as it`, () => {
      const { width, depth } = PLACEABLES[kind].size;
      const box = boxOf(fitToFootprint(kind, codedStation(kind)));
      const size = box.getSize(new THREE.Vector3());
      expect(box.min.y).toBeCloseTo(0, 3);
      expect(size.x).toBeLessThanOrEqual(width + 1e-6);
      expect(size.z).toBeLessThanOrEqual(depth + 1e-6);
      // It fills the footprint on one side at least: no doll's-house bench on a full-size footprint.
      expect(Math.max(size.x / width, size.z / depth)).toBeGreaterThan(0.85);
      expect(size.y).toBeGreaterThan(0.3);
    });
  }
});

describe('the layer follows the rules', () => {
  it('draws each thing set down where it stands, turned as its footprint, and drops one taken up', () => {
    const state = createGame(5);
    const spot = openGround(state, 'workbench');
    const turn = 0.7;
    const thing: PlacedThing = { id: 1, kind: 'workbench', x: spot.x, z: spot.z, turn, islandId: HOME, store: [], progress: 0 };
    state.placed = [thing, { ...thing, id: 2, kind: 'firebox', x: spot.x + 30 }];
    const layer = new PlacedThings();
    layer.sync(state);
    expect(layer.counts.things).toBe(2);
    const bench = layer.group.children.find((child) => child.userData.placedId === 1)!;
    expect(bench.position.x).toBeCloseTo(spot.x);
    expect(bench.position.y).toBeCloseTo(Math.max(0, terrainHeight(spot.x, spot.z)));
    // The drawing's long side lies along the footprint's long side, as the rules turn it.
    const corners = footprintPoints('workbench', spot.x, spot.z, turn);
    const spanX = Math.max(...corners.map((point) => point.x)) - Math.min(...corners.map((point) => point.x));
    const spanZ = Math.max(...corners.map((point) => point.z)) - Math.min(...corners.map((point) => point.z));
    const drawn = boxOf(bench).getSize(new THREE.Vector3());
    expect(Math.sign(drawn.x - drawn.z)).toBe(Math.sign(spanX - spanZ));
    // Its corner in its own frame lands on the rules' own corner of the footprint.
    const corner = bench.localToWorld(new THREE.Vector3(0.75, 0, 0.5));
    expect(Math.min(...corners.map((point) => Math.hypot(point.x - corner.x, point.z - corner.z)))).toBeLessThan(1e-6);
    state.placed = [thing];
    layer.sync(state);
    expect(layer.counts.things).toBe(1);
  });

  it('the ghost shows where the player would set it down, red where the rules refuse it, and goes when placing ends', () => {
    const state = createGame(5);
    const layer = new PlacedThings();
    layer.sync(state, { kind: 'smoker', x: 10, z: 20, turn: 0, refused: false });
    expect(layer.counts).toMatchObject({ things: 0, ghost: true, ghostRefused: false });
    const ghost = layer.group.getObjectByName('station_ghost')!;
    expect(ghost.position.x).toBeCloseTo(10);
    layer.sync(state, { kind: 'smoker', x: 10, z: 20, turn: 0, refused: true });
    expect(layer.counts.ghostRefused).toBe(true);
    const material = (ghost.getObjectByProperty('isMesh', true) as THREE.Mesh).material as THREE.MeshBasicMaterial;
    expect(`#${material.color.getHexString()}`).toBe(GHOST_REFUSED);
    layer.sync(state, null);
    expect(layer.counts.ghost).toBe(false);
  });
});

describe('the soft look', () => {
  it('asks the model table for station/<id>, one id a kind', () => {
    expect(STATION_MODEL_IDS).toEqual(PLACEABLE_IDS.map((id) => `station/${id}`));
  });

  it('uses a model where the table has one, fitted to the footprint, and the coded drawing where not', () => {
    const geometry = new THREE.BoxGeometry(3, 2, 6);
    const model = { parts: [{ geometry, material: new THREE.MeshStandardMaterial(), name: 'bench' }] } as unknown as Model;
    const asked: string[] = [];
    const maker = softStations({ get: (id: string) => (asked.push(id), id === 'station/workbench' ? model : null) });
    const bench = fitToFootprint('workbench', maker('workbench'));
    const meshes: THREE.Mesh[] = [];
    bench.traverse((child) => { if ((child as THREE.Mesh).isMesh) meshes.push(child as THREE.Mesh); });
    expect(meshes).toHaveLength(1);
    expect(meshes[0].geometry).toBe(geometry);
    const size = boxOf(bench).getSize(new THREE.Vector3());
    expect(size.x).toBeLessThanOrEqual(1.5 + 1e-6);
    const forge = maker('forge');
    expect(asked).toEqual(['station/workbench', 'station/forge']);
    expect(boxOf(forge).isEmpty()).toBe(false);
  });
});
