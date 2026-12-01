/**
 * Model files in the viewer (the Tripo trial, branch `asset-model`, `look/model/`): on the dev server, every `.glb`
 * in its model folder is read once before the viewer opens, fitted to the coded moose, and listed under the animals
 * as "Moose (model file)", beside the coded moose (which stays as it is). A build, or a folder with no file, adds
 * nothing. `?mooseyaw=<degrees>` gives the turn by hand when the facing cannot be measured.
 */
import * as THREE from 'three';
import { MODEL_ROUTE, loadModelFile, modelObject, prepareModel } from '../look/model/load.ts';
import type { PreparedModel } from '../look/model/load.ts';
import type { ModelLook } from '../look/model/material.ts';
import { mooseTarget } from '../look/model/game.ts';
import { modelSubject } from './subjects.ts';
import type { Entry, Options } from './types.ts';

const prepared = new Map<string, PreparedModel>();
const failed = new Map<string, string>();

/** Read every model file the dev server has. Never throws: a file that fails is listed in `modelFailures`. */
export async function preloadModels(search = window.location.search): Promise<void> {
  if (!import.meta.env.DEV) return;
  let names: string[] = [];
  try {
    const response = await fetch(`${MODEL_ROUTE}/index.json`, { cache: 'no-store' });
    if (!response.ok) return;
    names = ((await response.json()) as { name: string }[]).map((row) => row.name);
  } catch {
    return;
  }
  const yawText = new URLSearchParams(search).get('mooseyaw');
  const yaw = yawText !== null && Number.isFinite(Number(yawText)) ? Number(yawText) : null;
  const target = mooseTarget();
  for (const name of names) {
    try {
      prepared.set(name, prepareModel(await loadModelFile(`${MODEL_ROUTE}/${name}`), target, yaw));
    } catch (error) {
      failed.set(name, String(error));
      console.error(error);
    }
  }
}

/** The files that could not be read, and why. */
export function modelFailures(): Record<string, string> {
  return Object.fromEntries(failed);
}

/** A prepared file, by name: for the picture tools. */
export function preparedModel(name: string): PreparedModel | undefined {
  return prepared.get(name);
}

const LOOKS: { value: ModelLook; label: string }[] = [
  { value: 'look', label: 'In the game’s look (wash and pen)' },
  { value: 'asis', label: 'As it comes (the file’s own colours)' },
];

/** The viewer's entry for the model files: none when there is no file. */
export function modelEntries(): Entry[] {
  const names = [...prepared.keys()];
  if (names.length === 0) return [];
  const first = names.includes('moose.glb') ? 'moose.glb' : names[0];
  return [{
    id: 'animal/moose-model',
    group: 'animal',
    name: 'Moose (model file)',
    description: 'The Tripo trial: a model file fitted to the coded moose, standing still (a model file has no joints).',
    source: ['src/look/model/load.ts', 'src/look/model/fit.ts', 'src/look/model/material.ts'],
    controls: [
      { key: 'file', label: 'File', choices: names.map((name) => ({ value: name, label: name })), default: first },
      { key: 'look', label: 'Drawn', choices: LOOKS, default: 'look' },
    ],
    flat: false,
    build: (options: Options) => {
      const model = prepared.get(options.file ?? first) ?? prepared.get(first)!;
      const look: ModelLook = options.look === 'asis' ? 'asis' : 'look';
      const object = modelObject(model, look);
      const fit = model.fit;
      const notes = [
        `${model.file.name}: ${model.file.triangles.toLocaleString('en')} triangles, ${(model.file.bytes / 1e6).toFixed(2)} MB, textures ${model.file.textures.map((t) => `${t.width}x${t.height}`).join(', ') || 'none'}.`,
        `Fitted: turned ${THREE.MathUtils.radToDeg(fit.yaw).toFixed(0)}° (${fit.yawFrom}${fit.facing.unsure ? ', unsure: give ?mooseyaw=' : ''}), scaled ${fit.scale.toPrecision(3)}, ${fit.after.length.toFixed(2)} m long, ${fit.after.height.toFixed(2)} m high.`,
        'Stands still: a model file has no joints, so it cannot wade or feed.',
      ];
      return modelSubject(object, notes);
    },
  }];
}
