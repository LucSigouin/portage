/**
 * The model table: the game's catalogue id (`prop/spruce-1`, `node/berry_bush`, `landmark/lean_to`, `crew/odile`,
 * `animal/moose`, as `scratch/assets/live/assets.json` and the asset viewer name them) to a model file, read once at
 * start from `soft/models.json` under the game's base (`game/public/soft/`, copied from the Blender worker's folder and
 * the art workers' `art/<group>/models/` by `tools/sync-soft-models.mjs`). A row that names its `id` is fitted to its coded shape's ground box and
 * origin, or refused when it is more than 15% off (`table.ts` `groundFit`). The first Blender batch named its files by kind, not by id: `ALIASES` points ids at those, and each is fitted
 * to the height of the coded shape it stands in for. A model that lands is used at the next load with no code change.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

import { buildTable } from './table.ts';
import type { ModelRow, TableEntry } from './table.ts';

export { ALIASES, FIT_TOLERANCE, MISFITS, SITE_FITTED, buildTable, groundFit } from './table.ts';
export type { Box6, GroundFit, ModelRow, TableEntry } from './table.ts';

/** One part of a model: its geometry in the model's own metres (base at y = 0, front to -z) and its material. */
/** A model part that is a chimney's smoke, by its name in the file. */
export const SMOKE_PART = /^smoke(?:[._]\d+)?$/i; // the whole name: the smoker's own body is a part named smoker

export interface ModelPart {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  name: string;
}

export interface Model {
  id: string;
  file: string;
  exact: boolean;
  parts: ModelPart[];
  far: ModelPart[] | null;
  height: number;
  /** The full model's box in its own metres: [min x, y, z, max x, y, z]. */
  box: number[];
  triangles: number;
  /** The whole file, for things that move (a skinned figure with clips). */
  scene: THREE.Object3D | null;
  clips: THREE.AnimationClip[];
}

let loader: GLTFLoader | null = null;
function gltfLoader(): GLTFLoader {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader;
}

/** A file's meshes as parts, their node transforms baked in. Skinned files keep their scene for the clips. */
async function readFile(url: string): Promise<{ parts: ModelPart[]; scene: THREE.Object3D; clips: THREE.AnimationClip[]; skinned: boolean }> {
  const gltf = await gltfLoader().loadAsync(url);
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const parts: ModelPart[] = [];
  let skinned = false;
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if ((object as THREE.SkinnedMesh).isSkinnedMesh) skinned = true;
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrixWorld);
    const source = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    if (source.map) source.map.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshStandardMaterial({
      map: source.map ?? null, color: source.color ?? new THREE.Color(0xffffff), vertexColors: source.vertexColors,
      roughness: Math.max(0.6, source.roughness ?? 0.88), metalness: 0, side: THREE.DoubleSide,
    });
    const name = mesh.name || object.parent?.name || '';
    // A chimney's smoke (farmhouse, forge, ranger hut, scrap stack): drawn as soft smoke, not solid balls (`softSmoke`).
    if (SMOKE_PART.test(name)) material.userData.softSmoke = true;
    parts.push({ geometry, material, name });
  });
  return { parts, scene: root, clips: gltf.animations, skinned };
}

const countTriangles = (parts: readonly ModelPart[]): number => parts.reduce((sum, part) => sum + (part.geometry.index ? part.geometry.index.count : part.geometry.getAttribute('position').count) / 3, 0);

/** The models, loaded once each (several ids may share a file). */
export class ModelLibrary {
  readonly table: Map<string, TableEntry>;
  private readonly files = new Map<string, Promise<Awaited<ReturnType<typeof readFile>> | null>>();
  private readonly models = new Map<string, Model>();
  readonly failures: string[] = [];

  constructor(rows: readonly ModelRow[]) {
    this.table = buildTable(rows);
  }

  private file(url: string): Promise<Awaited<ReturnType<typeof readFile>> | null> {
    let loading = this.files.get(url);
    if (!loading) {
      loading = readFile(url).catch((error: unknown) => {
        this.failures.push(`${url}: ${String((error as Error)?.message ?? error)}`);
        return null;
      });
      this.files.set(url, loading);
    }
    return loading;
  }

  /** Load every model in the table. */
  async loadAll(): Promise<void> {
    await Promise.all([...this.table.entries()].map(async ([id, entry]) => {
      const full = await this.file(entry.row.url);
      if (!full) return;
      const far = entry.row.farUrl ? await this.file(entry.row.farUrl) : null;
      const box = new THREE.Box3();
      for (const part of full.parts) {
        part.geometry.computeBoundingBox();
        box.union(part.geometry.boundingBox!);
      }
      this.models.set(id, {
        id, file: entry.row.file, exact: entry.exact, parts: full.parts, far: far?.parts ?? null,
        height: Math.max(0.01, box.max.y - Math.min(0, box.min.y)), box: [...box.min.toArray(), ...box.max.toArray()], triangles: countTriangles(full.parts),
        scene: full.skinned || full.clips.length > 0 ? full.scene : null, clips: full.clips,
      });
    }));
  }

  get(id: string): Model | null {
    return this.models.get(id) ?? null;
  }

  ids(): string[] {
    return [...this.models.keys()].sort();
  }
}

/**
 * Where the manifest is: `soft/models.json` under the game's own base (`game/public/soft/`, copied in by
 * `tools/sync-soft-models.mjs`), resolved against the page, so a build served under a sub-path (`/portage/`) finds
 * it as the dev server does.
 */
export function manifestUrl(base: string = import.meta.env?.BASE_URL ?? './', page: string = globalThis.document?.baseURI ?? 'http://localhost/'): URL {
  return new URL('soft/models.json', new URL(base, page));
}

/** The manifest's rows, each url made whole against the manifest's own address. None when there is no manifest. */
export async function fetchRows(): Promise<ModelRow[]> {
  try {
    const at = manifestUrl();
    const response = await fetch(at, { cache: 'no-cache' });
    if (!response.ok) return [];
    const rows = (await response.json()) as unknown;
    if (!Array.isArray(rows)) return [];
    return (rows as ModelRow[])
      .filter((row) => typeof row?.url === 'string' && typeof row?.file === 'string')
      .map((row) => ({ ...row, url: new URL(row.url, at).href, farUrl: row.farUrl ? new URL(row.farUrl, at).href : null }));
  } catch {
    return [];
  }
}

declare const __PORTAGE_SOFT__: boolean | undefined;

/** Whether this copy carries the models (`vite.config.ts`: PORTAGE_SOFT=1, or the dev server). True where nothing says. */
export const MODELS_SHIPPED: boolean = typeof __PORTAGE_SOFT__ === 'boolean' ? __PORTAGE_SOFT__ : true;

/** The one console line of a copy built without the models. */
export const NOT_SHIPPED_LINE = 'Portage soft look: the models are not in this build (built without PORTAGE_SOFT=1), so the coded shapes are drawn in soft colour.';

/**
 * Read the table and load every model in it. Never throws: what fails is listed in `failures`. A copy built without
 * the models asks for nothing: an empty table (every thing its coded stand-in) and one console line.
 */
export async function loadModels(shipped: boolean = MODELS_SHIPPED): Promise<ModelLibrary> {
  if (!shipped) {
    console.info(NOT_SHIPPED_LINE);
    return new ModelLibrary([]);
  }
  const library = new ModelLibrary(await fetchRows());
  await library.loadAll();
  return library;
}
