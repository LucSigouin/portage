/**
 * A model file in the game (the Tripo trial, `look/model/`): the fit stands any file on the ground, turned to face
 * -z and at the coded moose's size, by measuring it; the two looks' shaders are the game's own with their few lines
 * put in; `?moose=model` takes the coded moose out of the animals' mesh. No graphics card.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { inkMaterial } from '../../src/look/b2/palette.js';
import { Animals, animalMesh } from '../../src/look/animals/index.ts';
import { fitModel, measureFacing, targetOf } from '../../src/look/model/fit.ts';
import { glbJson } from '../../src/look/model/load.ts';
import { inkPassOf, textureShader, uvShader } from '../../src/look/model/material.ts';
import { TUNING } from '../../src/data/index.ts';
import { createGame } from '../../src/sim/index.ts';

/** The coded moose at rest, as triangle corners, and its box. */
function codedMoose(): { corners: Float32Array; box: THREE.Box3 } {
  const { mesh, dispose } = animalMesh('moose', 'rest');
  const corners = Float32Array.from(mesh.geometry.getAttribute('position').array as Float32Array);
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox!.clone();
  dispose();
  return { corners, box };
}

/** Corners moved by a matrix, as a file might hold them. */
function moved(corners: Float32Array, matrix: THREE.Matrix4): Float32Array {
  const out = new Float32Array(corners.length);
  const point = new THREE.Vector3();
  for (let at = 0; at < corners.length; at += 3) point.set(corners[at], corners[at + 1], corners[at + 2]).applyMatrix4(matrix).toArray(out, at);
  return out;
}

/** Where the antlers' tips end up after a fit: the mean z of the highest tenth of the corners. */
function topZ(corners: Float32Array, matrix: THREE.Matrix4): number {
  const placed = moved(corners, matrix);
  let top = -Infinity;
  for (let at = 1; at < placed.length; at += 3) top = Math.max(top, placed[at]);
  let sum = 0;
  let count = 0;
  for (let at = 0; at < placed.length; at += 3) if (placed[at + 1] > top * 0.9) { sum += placed[at + 2]; count += 1; }
  return sum / count;
}

describe('fitting a model file to the game', () => {
  const { corners, box } = codedMoose();
  const target = targetOf(box);

  it('reads the coded moose as facing -z already, at its own size', () => {
    const facing = measureFacing(corners);
    expect(facing.long).toBe('z');
    expect(facing.front).toBe(-1);
    expect(facing.unsure).toBe(false);
    const fit = fitModel(corners, target);
    expect(fit.yaw).toBe(0);
    expect(fit.scale).toBeCloseTo(1, 5);
  });

  // A file made any which way: in centimetres or metres, facing any of the four ways, standing off its origin.
  const cases: [string, number, number, THREE.Vector3][] = [
    ['metres, facing +z', Math.PI, 1, new THREE.Vector3(0, 0, 0)],
    ['centimetres, facing +x, off its origin', -Math.PI / 2, 100, new THREE.Vector3(300, 50, -120)],
    ['half size, facing -x, sunk below its origin', Math.PI / 2, 0.5, new THREE.Vector3(-4, -3, 9)],
    ['twice the size, facing -z', 0, 2, new THREE.Vector3(1, 0, 1)],
  ];
  for (const [name, turn, scale, offset] of cases) {
    it(`stands a file on the ground, facing -z, at the coded moose's size: ${name}`, () => {
      const file = moved(corners, new THREE.Matrix4().compose(offset, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0)), new THREE.Vector3(scale, scale, scale)));
      const fit = fitModel(file, target);
      expect(fit.facing.unsure).toBe(false);
      const placed = new THREE.Box3().setFromArray(moved(file, fit.matrix));
      // on the ground, the coded moose's size and footprint, within a millimetre
      expect(placed.min.y).toBeCloseTo(0, 3);
      expect(placed.max.y).toBeCloseTo(box.max.y - box.min.y, 2);
      expect(placed.max.z - placed.min.z).toBeCloseTo(box.max.z - box.min.z, 2);
      expect(placed.max.x - placed.min.x).toBeCloseTo(box.max.x - box.min.x, 2);
      expect((placed.min.z + placed.max.z) / 2).toBeCloseTo((box.min.z + box.max.z) / 2, 2);
      // the right way round: the antlers sit where the coded moose's do, toward -z
      expect(topZ(file, fit.matrix)).toBeCloseTo(topZ(corners, new THREE.Matrix4()), 2);
    });
  }

  it('takes a turn given by hand over the measured one', () => {
    const fit = fitModel(corners, target, 90);
    expect(fit.yawFrom).toBe('given');
    expect(fit.yaw).toBeCloseTo(Math.PI / 2, 6);
  });

  it('says it is unsure of a shape with no high end (a plain box)', () => {
    const boxCorners = Float32Array.from(new THREE.BoxGeometry(1, 1, 3).toNonIndexed().getAttribute('position').array as Float32Array);
    expect(measureFacing(boxCorners).unsure).toBe(true);
  });
});

describe('the model file reader', () => {
  it('refuses bytes that are not a .glb', () => {
    expect(glbJson(new TextEncoder().encode('not a model file at all, just some words').buffer)).toBeNull();
    expect(glbJson(new ArrayBuffer(4))).toBeNull();
  });

  it('reads the JSON of a .glb', () => {
    const text = new TextEncoder().encode(JSON.stringify({ asset: { version: '2.0' } }).padEnd(28, ' '));
    const bytes = new Uint8Array(20 + text.length);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, 0x46546c67, true);
    view.setUint32(4, 2, true);
    view.setUint32(8, bytes.length, true);
    view.setUint32(12, text.length, true);
    view.setUint32(16, 0x4e4f534a, true);
    bytes.set(text, 20);
    expect(glbJson(bytes.buffer)).toEqual({ asset: { version: '2.0' } });
  });
});

describe('the two looks’ shaders', () => {
  it('passes the texture’s place on, and reads the wash’s colour from the texture', () => {
    const vertex = uvShader(inkMaterial.vertexShader);
    expect(vertex).toContain('vUv = uv;');
    const fragment = textureShader(inkMaterial.fragmentShader);
    expect(fragment).toContain('vec3 base = vColor * texture(tMap, vUv).rgb;');
    expect(fragment).not.toContain('vec3 base = vColor;\n');
    // the painted kinds (fur, antler) are in, as on the coded moose
    expect(fragment).toContain('paintedDetail(');
  });

  it('cuts the game’s own ink pass out whole, for the as-it-comes look', () => {
    const pass = inkPassOf(inkMaterial.fragmentShader);
    expect(pass.startsWith('  if (uPass == 1) {')).toBe(true);
    expect(pass.trimEnd().endsWith('}')).toBe(true);
    expect(pass).toContain('o0 = vec4(vn.x');
  });

  it('throws if the game’s shader loses a line it hangs on', () => {
    expect(() => uvShader('void main(){}')).toThrow(/vertex shader changed/);
    expect(() => inkPassOf('void main(){}')).toThrow(/ink pass changed/);
  });
});

describe('?moose=model takes the coded moose out of the animals’ mesh', () => {
  it('packs no moose triangles while it is replaced, and says where each moose stands', () => {
    const state = createGame(7);
    state.time = 2 * TUNING.time.daySeconds + 6 * TUNING.time.hourSeconds;
    const animals = new Animals(null);
    const moose = animals.animals.find((animal) => animal.id === 'moose.heron_marsh')!;
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 1700);
    camera.position.set(moose.home.x + 12, 4, moose.home.z + 12);
    camera.lookAt(moose.home.x, 0, moose.home.z);
    camera.updateMatrixWorld();
    animals.update(state, camera);
    const drawn = animals.probe().list.filter((item) => item.id === 'moose.heron_marsh');
    expect(drawn.length).toBe(1);
    const whole = animals.mesh.geometry.drawRange.count;
    animals.replace('moose', true);
    animals.update(state, camera);
    const without = animals.mesh.geometry.drawRange.count;
    expect(whole - without).toBeGreaterThanOrEqual(animals.model('moose').vertices);
    expect(animals.placements('moose').map((at) => [at.x, at.z])).toContainEqual([moose.at.x, moose.at.z]);
    animals.replace('moose', false);
    animals.update(state, camera);
    expect(animals.mesh.geometry.drawRange.count).toBe(whole);
  });
});
