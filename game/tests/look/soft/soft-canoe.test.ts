/**
 * The soft canoe (`look/soft/canoe.ts`): the shipped canoe files hold what it reads (ids, named parts, pivots), each
 * hull's box is the rules' within 2%, and its pure parts (bilge, spar, rudder, shown parts, a pivoted part, the
 * station fit, the rails and the paddle's roll) do what the game's state asks.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ATTACHMENT_IDS, HULL_TIERS, attachmentTransformForHull } from '../../../src/data/canoe.ts';
import {
  ASHORE, CENTRE_CLEAR, HULL_IDS, attachmentIdOf, movingPartsOf, bilge, bladeOf, drawModel, hullIdOf, outboardTilt, railAt, railProfile, waterLid, rudderTurn, shownParts, sparShift, stationFit,
} from '../../../src/look/soft/canoe.ts';
import { sparsAlong } from '../../../src/look/canoe/deck-parts.ts';
import { rowOf, shippedRows } from './canoe-files.ts';
import { modelOf } from './canoe-scene.ts';

const rows = shippedRows();

describe('the shipped canoe files hold what the soft canoe reads', () => {
  it('every id the soft canoe draws is in the manifest, from the canoe folder, with its pivots', () => {
    const ids = [...HULL_IDS, ...ATTACHMENT_IDS.map(attachmentIdOf), ...[...ASHORE].map((key) => `station/${key}`), 'item/paddle'];
    expect(ids).toHaveLength(4 + 16 + 6 + 1); // sixteen ride the canoe since the six went ashore
    for (const id of ids) {
      const row = rowOf(id, rows);
      expect(row.folder, id).toBe('canoe');
      expect(row.pivots, id).toBeTypeOf('object');
    }
  });

  it('each named part the soft canoe moves is in its file, and each pivot it turns about', async () => {
    const wanted: [string, string[], string[]][] = [
      ...HULL_IDS.map((id): [string, string[], string[]] => [id, ['hull', 'rails', 'water'], ['water']]),
      ['attachment/mast_sail', ['sail', 'sail_furled'], []],
      ['attachment/canopy', ['cloth', 'cloth_rolled'], []],
      ['attachment/rudder', ['blade'], ['blade']],
      ['attachment/lantern_mast', ['glow'], ['glow']],
      ['attachment/flag', ['cloth'], ['cloth']],
      ['attachment/rain_catcher', ['water'], ['water']],
      ['attachment/outrigger_port', ['spar_aft'], ['spar_aft']],
      ['attachment/outrigger_starboard', ['spar_aft'], ['spar_aft']],
      ['item/paddle', ['paddle'], ['grip', 'hand']],
    ];
    for (const [id, parts, pivots] of wanted) {
      const { model, row } = await modelOf(id);
      const names = model.parts.map((part) => part.name);
      for (const part of parts) expect(names, `${id} part ${part}`).toContain(part);
      for (const pivot of pivots) expect(row.pivots?.[pivot], `${id} pivot ${pivot}`).toHaveLength(3);
    }
  });

  it('what never moves is one draw: each model drawn as its moving parts and one mesh for the rest', async () => {
    const ids = [...HULL_IDS, ...ATTACHMENT_IDS.map(attachmentIdOf), 'item/paddle'];
    let meshes = 0;
    for (const id of ids) {
      const { model, row } = await modelOf(id);
      const drawn = drawModel(model, row.pivots ?? {}, false);
      let count = 0;
      drawn.root.traverse((object) => {
        if ((object as THREE.Mesh).isMesh) count += 1;
      });
      expect(count, id).toBe(movingPartsOf(id).length + 1);
      for (const name of movingPartsOf(id)) expect(drawn.parts.has(name), `${id} ${name}`).toBe(true);
      meshes += count;
    }
    // The long canoe fully built, its paddle and the six while bolted on stay near forty meshes (each a draw, and a shadow draw).
    expect(meshes).toBeLessThanOrEqual(45);
  });

  it('the patched hull carries patches and seams, the leaky one seams, the two new hulls neither', async () => {
    const names = async (id: string): Promise<string[]> => (await modelOf(id)).model.parts.map((part) => part.name);
    expect(await names('hull/leaky_canoe')).toContain('seams');
    expect(await names('hull/patched_canoe')).toEqual(expect.arrayContaining(['seams', 'patch']));
    for (const id of ['hull/ribbed_canoe', 'hull/long_canoe']) expect(await names(id)).not.toEqual(expect.arrayContaining(['patch']));
  });
});

describe('each hull is the rules\' hull, within 2%', () => {
  for (const [tier, id] of HULL_IDS.entries()) {
    it(`${id}: length, beam and depth amidships against tier ${tier}`, async () => {
      expect(hullIdOf(tier)).toBe(id);
      const { model } = await modelOf(id);
      const hull = model.parts.find((part) => part.name === 'hull')!;
      hull.geometry.computeBoundingBox();
      const box = hull.geometry.boundingBox!;
      const position = hull.geometry.getAttribute('position');
      let depth = 0;
      for (let vertex = 0; vertex < position.count; vertex += 1) if (Math.abs(position.getZ(vertex)) < 0.15) depth = Math.max(depth, position.getY(vertex));
      const rules = HULL_TIERS[tier].dimensions;
      expect(box.min.y).toBeCloseTo(0, 3);
      for (const [what, made, ruled] of [['length', box.max.z - box.min.z, rules.length], ['beam', box.max.x - box.min.x, rules.beam], ['depth', depth, rules.depth]] as const) {
        expect(Math.abs(made / ruled - 1), `${id} ${what} ${made.toFixed(3)} against ${ruled}`).toBeLessThanOrEqual(0.02);
      }
    });
  }
});

describe('the soft canoe\'s parts follow the game\'s state', () => {
  it('the bilge: unseen when dry or carried, rising and spreading as the canoe fills', () => {
    expect(bilge(0, 0.42, 0.216, false).visible).toBe(false);
    expect(bilge(1, 0.42, 0.216, false).visible).toBe(false);
    expect(bilge(60, 0.42, 0.216, true).visible).toBe(false);
    const some = bilge(20, 0.42, 0.216, false);
    const full = bilge(100, 0.42, 0.216, false);
    expect(some.visible).toBe(true);
    expect(full.lift).toBeGreaterThan(some.lift);
    expect(full.spreadX).toBeGreaterThan(some.spreadX);
    // Full, the water stands below the gunwale (the rules' depth over the keel, the floor at the pivot).
    expect(0.216 + full.lift).toBeLessThan(0.42);
    expect(bilge(500, 0.42, 0.216, false).lift).toBe(full.lift);
  });

  it('the outriggers\' aft spar lands where the rules put it on each hull', () => {
    const pivot = rowOf('attachment/outrigger_port', rows).pivots!.spar_aft;
    for (const tier of [2, 3]) {
      const mount = attachmentTransformForHull('outrigger_port', tier).position[2];
      expect(mount + pivot[2] + sparShift(tier)).toBeCloseTo(sparsAlong(tier)[2], 2);
    }
    expect(sparShift(2)).toBe(0);
    expect(sparShift(3)).toBeGreaterThan(0.2);
  });

  it('the rudder blade turns against the turn, and no further than it can', () => {
    expect(rudderTurn(0)).toBeCloseTo(0, 9);
    expect(rudderTurn(0.3)).toBeLessThan(0);
    expect(rudderTurn(-0.3)).toBeGreaterThan(0);
    expect(rudderTurn(10)).toBe(-0.55);
    expect(rudderTurn(-10)).toBe(0.55);
  });

  it('the sail set or furled, the canopy closed ashore and rolled afloat', () => {
    expect(shownParts('mast_sail', { sailRaised: true, beached: false })).toEqual({ sail: true, sail_furled: false });
    expect(shownParts('mast_sail', { sailRaised: false, beached: false })).toEqual({ sail: false, sail_furled: true });
    expect(shownParts('canopy', { sailRaised: false, beached: true })).toEqual({ cloth: true, cloth_rolled: false });
    expect(shownParts('canopy', { sailRaised: false, beached: false })).toEqual({ cloth: false, cloth_rolled: true });
    expect(shownParts('rudder', { sailRaised: true, beached: true })).toEqual({});
  });

  it('a pivoted part turns about its pivot: the rudder blade\'s pintle stays put', async () => {
    const { model, row } = await modelOf('attachment/rudder');
    const drawn = drawModel(model, row.pivots ?? {}, false);
    const blade = drawn.parts.get('blade')!;
    const pin = new THREE.Vector3(...(row.pivots!.blade as [number, number, number]));
    const box = (): THREE.Box3 => new THREE.Box3().setFromObject(blade);
    drawn.root.updateMatrixWorld(true);
    const before = box();
    // At rest the part is where the file has it.
    const file = model.parts.find((part) => part.name === 'blade')!.geometry;
    file.computeBoundingBox();
    expect(before.min.distanceTo(file.boundingBox!.min) + before.max.distanceTo(file.boundingBox!.max)).toBeLessThan(1e-6);
    expect(blade.position.toArray()).toEqual(pin.toArray());
    blade.rotation.y = 0.5;
    drawn.root.updateMatrixWorld(true);
    expect(blade.getWorldPosition(new THREE.Vector3()).distanceTo(pin)).toBeLessThan(1e-9);
    expect(box().equals(before)).toBe(false);
  });
});

describe('a station on the canoe fits inside its coded piece', () => {
  const coded = new THREE.Box3(new THREE.Vector3(-0.36, -0.07, -0.21), new THREE.Vector3(0.36, 0.03, -0.05));
  const modelBox = [-0.48, 0, -0.24, 0.4, 1.44, 0.24];

  it('kept in proportion, inside the footprint, on its floor', () => {
    const root = stationFit(modelBox, coded, new THREE.Object3D());
    expect(root.scale.x).toBeCloseTo(root.scale.z, 9);
    expect(root.scale.y).toBeCloseTo(root.scale.x, 9);
    root.updateMatrixWorld(true);
    const placed = new THREE.Box3(new THREE.Vector3(...modelBox.slice(0, 3)), new THREE.Vector3(...modelBox.slice(3))).applyMatrix4(root.matrixWorld);
    expect(placed.min.y).toBeCloseTo(coded.min.y, 6);
    for (const axis of ['x', 'z'] as const) {
      expect(placed.min[axis]).toBeGreaterThanOrEqual(coded.min[axis] - 1e-6);
      expect(placed.max[axis]).toBeLessThanOrEqual(coded.max[axis] + 1e-6);
    }
  });

  it('turned a quarter when its long side lies the other way', () => {
    const long = new THREE.Box3(new THREE.Vector3(-0.2, 0, -0.6), new THREE.Vector3(0.2, 1, 0.6));
    expect(stationFit([-0.6, 0, -0.2, 0.6, 1, 0.2], long, new THREE.Object3D()).rotation.y).toBeCloseTo(Math.PI / 2, 9);
    expect(stationFit([-0.2, 0, -0.6, 0.2, 1, 0.6], long, new THREE.Object3D()).rotation.y).toBe(0);
  });

  it('beside the centreline it keeps out of the paddlers\' middle', () => {
    const mountX = -0.3;
    const across = new THREE.Box3(new THREE.Vector3(-0.31, 0, -0.2), new THREE.Vector3(0.36, 0.8, 0.3));
    const root = stationFit([-0.39, 0, -0.33, 0.39, 0.9, 0.33], across, new THREE.Object3D(), mountX);
    root.updateMatrixWorld(true);
    const placed = new THREE.Box3(new THREE.Vector3(-0.39, 0, -0.33), new THREE.Vector3(0.39, 0.9, 0.33)).applyMatrix4(root.matrixWorld);
    expect(mountX + placed.max.x).toBeLessThanOrEqual(-CENTRE_CLEAR + 1e-6);
  });
});

describe('the paddle crosses the gunwale outside the rails', () => {
  // A plain rail: 0.5 out, 0.3 up, from z -1 to 1.
  const rails = new THREE.BufferGeometry();
  rails.setAttribute('position', new THREE.Float32BufferAttribute([0.5, 0.5, -1, 0.5, 0.5, 1, -0.5, 0.5, 1, -0.5, 0.5, -1, 0.5, 0.48, 0, -0.5, 0.48, 0], 3));
  rails.setIndex([0, 1, 4, 2, 3, 5]);
  const profile = railProfile(rails, 0.2);

  it('the profile reads the rails along their length, and nothing past their ends', () => {
    expect(railAt(profile, 0)).toEqual({ outer: expect.closeTo(0.5, 6), top: expect.closeTo(0.3, 6) });
    expect(railAt(profile, 0.73)?.outer).toBeCloseTo(0.5, 6);
    expect(railAt(profile, 3)).toBeNull();
  });

  it('a paddle that would cross inside the rails is rolled out until it clears; one that clears is left', () => {
    const rail = { outer: 0.5, top: 0.3 };
    const grip = { x: 0.2, y: 1.2 };
    const inside = outboardTilt(grip, { x: 0.45, y: -0.1 }, rail, 0.05);
    expect(inside).toBeGreaterThan(0);
    const turnedTip = { x: 0.2 + 0.25 * Math.cos(inside) + 1.3 * Math.sin(inside), y: 1.2 + 0.25 * Math.sin(inside) - 1.3 * Math.cos(inside) };
    const crossX = grip.x + (turnedTip.x - grip.x) * ((rail.top - grip.y) / (turnedTip.y - grip.y));
    expect(crossX).toBeGreaterThanOrEqual(0.55 - 1e-9);
    expect(outboardTilt(grip, { x: 0.9, y: -0.1 }, rail, 0.05)).toBe(0);
    expect(outboardTilt({ x: -0.2, y: 1.2 }, { x: -0.45, y: -0.1 }, rail, 0.05)).toBeLessThan(0);
    expect(outboardTilt(grip, { x: 0.3, y: 0.5 }, rail, 0.05)).toBe(0);
  });

  it('the water lid covers each hull between its rails, under their top and over its floor', async () => {
    for (const [tier, id] of HULL_IDS.entries()) {
      const { model, row } = await modelOf(id);
      const draft = HULL_TIERS[tier].dimensions.draft;
      const profile = railProfile(model.parts.find((part) => part.name === 'rails')!.geometry, draft);
      const lid = waterLid(profile);
      const position = lid.getAttribute('position');
      expect(position.count, id).toBeGreaterThan(60);
      const floor = row.pivots!.water[1] - draft;
      let widest = 0;
      for (let vertex = 0; vertex < position.count; vertex += 1) {
        const rail = railAt(profile, position.getZ(vertex))!;
        expect(Math.abs(position.getX(vertex)), id).toBeLessThan(rail.outer);
        expect(position.getY(vertex), id).toBeLessThan(rail.top);
        expect(position.getY(vertex), id).toBeGreaterThan(floor);
        widest = Math.max(widest, Math.abs(position.getX(vertex)));
      }
      // It spans the hull: within a few centimetres of the rules' half beam amidships.
      expect(widest, id).toBeGreaterThan(HULL_TIERS[tier].dimensions.beam / 2 - 0.06);
    }
  });

  it('the paddle model\'s blade is read from its file', async () => {
    const blade = bladeOf((await modelOf('item/paddle')).model);
    expect(blade.half).toBeCloseTo(0.091, 2);
    expect(blade.top).toBeGreaterThan(0.3);
    expect(blade.top).toBeLessThan(0.86);
  });
});
