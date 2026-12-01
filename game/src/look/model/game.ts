/**
 * The moose from a model file, in the game's marsh (the Tripo trial): `?moose=model` draws the file in place of the
 * coded moose, wherever the coded one would be drawn, standing still (a model file has no joints: no wading, no
 * feeding). The coded moose's habits still decide where it is and which way it faces; only its drawing is replaced.
 *
 * Switches, all look-only: `&moosefile=<name>.glb` (default `moose.glb`, from the dev server's model folder),
 * `&mooselook=asis` (the file's own colours; default the game's look), `&mooseyaw=<degrees>` (a turn given by hand
 * when the facing cannot be measured). What it loaded and measured is left on `globalThis.portageMooseModel`.
 */
import * as THREE from 'three';
import type { Animals } from '../animals/index.ts';
import { animalMesh } from '../animals/index.ts';
import { placementMatrix } from '../animals/rig.ts';
import { targetOf } from './fit.ts';
import type { Target } from './fit.ts';
import { MODEL_ROUTE, cardBytes, loadModelFile, modelObject, prepareModel } from './load.ts';
import type { ModelLook } from './material.ts';

/** The coded moose's size, standing at rest, as the viewer and the game build it: what a file is fitted to. */
export function mooseTarget(): Target {
  const { mesh, dispose } = animalMesh('moose', 'rest');
  mesh.geometry.computeBoundingBox();
  const target = targetOf(mesh.geometry.boundingBox!);
  dispose();
  return target;
}

/** What the game loaded, for the pictures and the notes. */
export interface ModelMooseReport {
  state: 'loading' | 'ready' | 'failed';
  file: string;
  look: ModelLook;
  error?: string;
  triangles?: number;
  drawCalls?: number;
  bytes?: number;
  loadMs?: number;
  textures?: string[];
  extensions?: string[];
  yawDegrees?: number;
  yawFrom?: string;
  lean?: number;
  unsure?: boolean;
  scale?: number;
  size?: { length: number; height: number; width: number };
  cardBytes?: { geometry: number; textures: number };
  /** Copies drawn last frame. */
  drawn: number;
  /** At most this many copies drawn (the cost tool's switch). */
  maxCopies?: number;
}

/** The group the animals' switch adds beside their mesh: one copy of the file for each moose drawn. */
export function modelMooseHolder(animals: Animals, switches: URLSearchParams): THREE.Group {
  const holder = new THREE.Group();
  holder.name = 'moose-model';
  const file = switches.get('moosefile') ?? 'moose.glb';
  if (!/^[\w.-]+\.glb$/.test(file)) throw new Error(`moosefile: not a file name: ${file}`);
  const look: ModelLook = switches.get('mooselook') === 'asis' ? 'asis' : 'look';
  const yawText = switches.get('mooseyaw');
  const yaw = yawText !== null && Number.isFinite(Number(yawText)) ? Number(yawText) : null;
  const report: ModelMooseReport = { state: 'loading', file, look, drawn: 0 };
  (globalThis as { portageMooseModel?: ModelMooseReport }).portageMooseModel = report;
  let template: THREE.Group | null = null;
  const copies: THREE.Group[] = [];
  animals.replace('moose', true);
  loadModelFile(`${MODEL_ROUTE}/${file}`).then((loaded) => {
    const prepared = prepareModel(loaded, mooseTarget(), yaw);
    template = modelObject(prepared, look);
    Object.assign(report, {
      state: 'ready',
      triangles: loaded.triangles,
      drawCalls: prepared.parts.length,
      bytes: loaded.bytes,
      loadMs: loaded.loadMs,
      textures: loaded.textures.map((texture) => `${texture.width}x${texture.height}`),
      extensions: loaded.extensions,
      yawDegrees: THREE.MathUtils.radToDeg(prepared.fit.yaw),
      yawFrom: prepared.fit.yawFrom,
      lean: prepared.fit.facing.lean,
      unsure: prepared.fit.facing.unsure,
      scale: prepared.fit.scale,
      size: prepared.fit.after,
      cardBytes: cardBytes(prepared),
    });
  }).catch((error: unknown) => {
    report.state = 'failed';
    report.error = String(error);
    // Nothing to draw it with: the coded moose comes back.
    animals.replace('moose', false);
    console.error(error);
  });
  const update = holder.updateMatrixWorld.bind(holder);
  holder.updateMatrixWorld = (force?: boolean): void => {
    const places = template ? animals.placements('moose').slice(0, report.maxCopies ?? Infinity) : [];
    while (copies.length < places.length && template) {
      const copy = template.clone();
      copy.matrixAutoUpdate = false;
      copies.push(copy);
      holder.add(copy);
    }
    copies.forEach((copy, index) => {
      copy.visible = index < places.length;
      if (copy.visible) {
        placementMatrix(places[index], copy.matrix);
        copy.matrixWorldNeedsUpdate = true;
      }
    });
    report.drawn = places.length;
    update(force);
  };
  return holder;
}
