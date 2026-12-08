/**
 * The model table: the game's catalogue id (`prop/spruce-1`, `node/berry_bush`, `landmark/lean_to`, `crew/odile`,
 * `animal/moose`, as `scratch/assets/live/assets.json` and the asset viewer name them) to a model file, read once at
 * start from the dev server's `/__soft/models.json` (`serve.ts`: the Blender worker's folder and the art workers'
 * `art/<group>/models/`). A row that names its `id` is used as it is: the art workers make each model true to today's
 * size. The first Blender batch named its files by kind, not by id: `ALIASES` points ids at those, and each is fitted
 * to the height of the coded shape it stands in for. A model that lands is used at the next load with no code change.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/** One row of a folder's `models.json`, as the dev server hands it on. */
export interface ModelRow {
  id?: string;
  name?: string;
  file: string;
  url: string;
  farUrl?: string | null;
  folder: string;
  triangles?: number;
  clips?: string[];
  parts?: string[];
}

/** The first Blender batch's files by name, for the catalogue ids they stand in for (fitted to the coded height). */
export const ALIASES: Readonly<Record<string, string>> = {
  'prop/spruce-1': 'spruce-small', 'prop/spruce-2': 'spruce', 'prop/spruce-3': 'spruce', 'prop/spruce-4': 'spruce-tall',
  'prop/pine-1': 'pine', 'prop/pine-2': 'pine',
  'prop/birch-1': 'birch', 'prop/birch-2': 'birch', 'prop/birch-3': 'birch',
  'prop/scrub-1': 'bush', 'prop/scrub-2': 'bush',
  'prop/boulder-1': 'rock-a', 'prop/boulder-2': 'rock-b', 'prop/boulder-3': 'boulder',
  'prop/reed-1': 'reeds', 'prop/reed-2': 'reeds',
  'node/spruce': 'spruce', 'node/birch': 'birch',
  'animal/moose': 'moose',
  'crew/player-1': 'figure', 'crew/player-2': 'figure', 'crew/player-3': 'figure', 'crew/player-4': 'figure',
  'crew/odile': 'figure', 'crew/wren': 'figure', 'crew/tink': 'figure', 'crew/tom': 'figure',
  // The dense layer's own kinds (`dense.ts`): not in the catalogue, drawn only in the soft look.
  'dense/fern': 'fern', 'dense/deadfall': 'deadfall', 'dense/bush': 'bush', 'dense/rock': 'rock-a', 'dense/reeds': 'reeds',
};

/**
 * Models that landed but do not fit what the rules hold: drawn as their coded stand-in until remade, with the reason.
 * Seen in the soft atlas (`places/quarry_face-close`).
 */
export const MISFITS: Readonly<Record<string, string>> = {
  'landmark/quarry_cut': 'the play camera at the quarry face ends inside the model: the picture is a dark box',
};

export interface TableEntry {
  row: ModelRow;
  /** True when the row named this id itself; false when it came by `ALIASES` (then it is fitted to the coded height). */
  exact: boolean;
}

/** Build the table from the server's rows: exact ids first, then aliases for ids no row names. Pure. */
export function buildTable(rows: readonly ModelRow[]): Map<string, TableEntry> {
  const table = new Map<string, TableEntry>();
  for (const row of rows) {
    if (typeof row.id === 'string' && row.id.includes('/') && !table.has(row.id) && !(row.id in MISFITS)) table.set(row.id, { row, exact: true });
  }
  const byName = new Map<string, ModelRow>();
  for (const row of rows) {
    const name = row.name ?? row.file.replace(/\.glb$/, '');
    if (!byName.has(name)) byName.set(name, row);
  }
  for (const [id, name] of Object.entries(ALIASES)) {
    if (table.has(id)) continue;
    const row = byName.get(name);
    if (row) table.set(id, { row, exact: false });
  }
  return table;
}

/** One part of a model: its geometry in the model's own metres (base at y = 0, front to -z) and its material. */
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
    parts.push({ geometry, material, name: mesh.name || object.parent?.name || '' });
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
        height: Math.max(0.01, box.max.y - Math.min(0, box.min.y)), triangles: countTriangles(full.parts),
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

/** The rows the dev server lists, or none (a build, or no server route). */
export async function fetchRows(): Promise<ModelRow[]> {
  try {
    const response = await fetch('/__soft/models.json', { cache: 'no-store' });
    if (!response.ok) return [];
    const rows = (await response.json()) as unknown;
    return Array.isArray(rows) ? (rows as ModelRow[]).filter((row) => typeof row?.url === 'string' && typeof row?.file === 'string') : [];
  } catch {
    return [];
  }
}

/** Read the table and load every model in it. Never throws: what fails is listed in `failures`. */
export async function loadModels(): Promise<ModelLibrary> {
  const library = new ModelLibrary(await fetchRows());
  await library.loadAll();
  return library;
}
