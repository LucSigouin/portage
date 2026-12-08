/**
 * Things drawn as their models. Each mesh the old look builds for a catalogue thing (a prop, a node, a landmark) is
 * found by its geometry (`catalogueIdOf`). When the model table has that id, the original is kept, with its
 * watchers and its culling, but no longer drawn (`HIDDEN_LAYER`); the model rides on it as children, so whatever
 * hides the original hides the model. An instanced original is split by distance from the eye: its full model near,
 * its far copy (`.far.glb`) beyond. A node keeps its two states: a model with parts named for the used-up state
 * (spent, used, empty, stump) draws both; otherwise the model is drawn while the node is fresh, and the original's
 * coded used-up half once it is spent. What has no model stays its coded shape in plain lit colour (`materials.ts`).
 */
import * as THREE from 'three';
import { NODE_TYPE_IDS, nodeGeometry } from '../nodes.ts';
import { coarsePropLibrary, farPropLibrary, finePropLibrary } from '../props.ts';
import { HIDE_GONE, LINE_UNIFORM, NEAR_FADE_FRAGMENT, NEAR_FADE_PARS, NEAR_FADE_VERTEX, SUBJECT_UNIFORM, softThing } from './materials.ts';
import type { Model, ModelLibrary, ModelPart } from './models.ts';
import { SITE_FITTED, fitsByGround, groundFit, walkedOn } from './table.ts';
import { layDock } from './dock.ts';
import { groundHeight } from '../../sim/index.ts';

export const HIDDEN_LAYER = 31;

let idsByPosition: Map<THREE.BufferAttribute | THREE.InterleavedBufferAttribute, string> | null = null;

/** The geometries the old look draws catalogue things from, by their position buffer. Far trees are `prop/<kind>-far`. */
function catalogueGeometries(): Map<THREE.BufferAttribute | THREE.InterleavedBufferAttribute, string> {
  if (idsByPosition) return idsByPosition;
  const ids = new Map<THREE.BufferAttribute | THREE.InterleavedBufferAttribute, string>();
  for (const library of [finePropLibrary(), coarsePropLibrary()]) {
    for (const [kind, variants] of Object.entries(library)) variants.forEach((geometry, variant) => ids.set(geometry.getAttribute('position'), `prop/${kind}-${variant + 1}`));
  }
  for (const [kind, geometry] of Object.entries(farPropLibrary())) if (geometry) ids.set(geometry.getAttribute('position'), `prop/${kind}-far`);
  for (const typeId of NODE_TYPE_IDS) ids.set(nodeGeometry(typeId).getAttribute('position'), `node/${typeId}`);
  idsByPosition = ids;
  return ids;
}

/** The catalogue id a mesh of the old look draws, or null. */
export function catalogueIdOf(mesh: THREE.Mesh): string | null {
  const landmark = mesh.geometry.userData.landmark as string | undefined;
  if (landmark) return `landmark/${landmark}`;
  return catalogueGeometries().get(mesh.geometry.getAttribute('position')) ?? null;
}

/** Part names that belong to a node's used-up state. */
const SPENT_PART = /spent|used|empty|stump|gone|bare/i;

/** A model's material, with the old look's per-instance wash and the node's two halves. Shared per part and kind. */
const materials = new Map<string, THREE.MeshStandardMaterial>();
function modelMaterial(part: ModelPart, gone: boolean, index: number, file: string, solid = false): THREE.MeshStandardMaterial {
  const key = `${file}#${index}#${gone ? 'g' : ''}${solid ? 's' : ''}`;
  const known = materials.get(key);
  if (known) return known;
  const material = part.material.clone();
  material.name = `soft-model-${file}`;
  material.userData.soft = true;
  material.defines = { ...(gone ? { SOFT_GONE: 1 } : {}), ...(solid ? { SOFT_SOLID: 1 } : {}) };
  material.customProgramCacheKey = () => `soft-model-${gone ? 'g' : ''}${solid ? 's' : ''}${material.map ? 'm' : ''}${material.vertexColors ? 'v' : ''}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSoftSubject = SUBJECT_UNIFORM;
    shader.uniforms.uSoftLine = LINE_UNIFORM;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aInst;\n#ifdef SOFT_GONE\nattribute float aGone;\n#endif\nvarying float vSoftSpent;\nvarying float vSoftEye;\nvarying vec3 vSoftView;\nvarying float vSoftHeight;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSoftSpent = aInst.y;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${HIDE_GONE}\n${NEAR_FADE_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vSoftSpent;\n${NEAR_FADE_PARS}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n#ifndef SOFT_SOLID\n${NEAR_FADE_FRAGMENT}\n#endif`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .55, .15))) * .9 + .04, vSoftSpent * .7);');
  };
  materials.set(key, material);
  return material;
}

/** How a model is put on its coded shape: a scale per axis, then a shift. */
interface Fit { scale: readonly number[]; shift: readonly number[] }

/** A model's parts fitted (null: as made), each marked fresh (+1) or spent (-1). Cached per id, copy and fit. */
const fitted = new Map<string, { geometry: THREE.BufferGeometry; part: ModelPart; index: number }[]>();
function fittedParts(model: Model, which: 'full' | 'far', fit: Fit | null): { geometry: THREE.BufferGeometry; part: ModelPart; index: number }[] {
  const key = `${model.id}|${which}|${fit === null ? '' : [...fit.scale, ...fit.shift].map((value) => value.toFixed(4)).join(',')}`;
  const known = fitted.get(key);
  if (known) return known;
  const parts = (which === 'far' ? model.far : model.parts) ?? model.parts;
  const made = parts.map((part, index) => {
    const geometry = part.geometry.clone();
    if (fit) {
      geometry.scale(fit.scale[0], fit.scale[1], fit.scale[2]);
      geometry.translate(fit.shift[0], fit.shift[1], fit.shift[2]);
    }
    const gone = new Float32Array(geometry.getAttribute('position').count).fill(SPENT_PART.test(part.name) ? -1 : 1);
    geometry.setAttribute('aGone', new THREE.BufferAttribute(gone, 1));
    geometry.computeBoundingSphere();
    return { geometry, part, index };
  });
  fitted.set(key, made);
  return made;
}

/** What one dressed original holds. */
interface Dressed {
  id: string;
  original: THREE.Mesh;
  instanced: boolean;
  floats: boolean;
  model: Model;
  /** Children drawn near, and far (the far copy, or the full model again when there is none). */
  full: THREE.Mesh[];
  far: THREE.Mesh[];
  /** Per instance of the near and far children: the original's wash and state, copied at each split. */
  fullInstances: THREE.InstancedBufferAttribute | null;
  farInstances: THREE.InstancedBufferAttribute | null;
  /** The original's matrices as last split: a change (a forest tile, a floating node) splits again. */
  version: number;
  /** The mainland forest: past the far reach a tree is drawn as the old look's three-sided spire (`spire`). */
  spire?: THREE.InstancedMesh;
  /** The forest: trees past the setting's `forestAll` metres are thinned to its `forestKeep` share. */
  thinned?: boolean;
  /** Metres the eye moves before this one is split again (the whole forest is costly to split). */
  step?: number;
  splitAt?: THREE.Vector3;
  /** A site-fitted landmark (the dock): its kind of model and the coded drawing it was last laid along. */
  site?: { kind: 'plain' | 'skids'; laidOn: THREE.BufferGeometry | null };
}

/** A share of trees past `forestAll` metres, the same trees every time: drawn wider so the far hills stay covered. */
export function keepTree(index: number, distance: number, keepAll: number, keep: number): number {
  if (keep >= 1 || distance < keepAll) return 1;
  const hash = (Math.imul(index + 1, 2654435761) >>> 0) / 4294967296;
  return hash < keep ? 1 / Math.sqrt(keep) : 0;
}

/**
 * Metres from the eye inside which a prop's instance is left out: only a far prop (an island's distant stand-in),
 * which never draws by the eye. Near things are no longer left out (trees popped out of sight): every model fades
 * out by the eye instead (`materials.ts` `NEAR_FADE`).
 */
export function propNearest(id: string): number {
  return id.startsWith('prop/') && id.endsWith('-far') ? 60 : 0;
}

/** The dressing of the whole world, kept up as the eye moves. */
export class Dressing {
  private readonly dressed: Dressed[] = [];
  /** Ids drawn as a model, and ids seen with none (drawn as their coded shape). */
  readonly modelled = new Map<string, number>();
  readonly standIns = new Map<string, number>();
  private lastEye = new THREE.Vector3(Infinity, 0, 0);
  private full = 70;
  private far = 220;
  private forestAll = Infinity;
  private forestKeep = 1;

  private readonly library: ModelLibrary;

  constructor(library: ModelLibrary) {
    this.library = library;
  }

  /** Ids whose model was refused (more than 15% off its coded ground, or not laid), with why: drawn as the stand-in. */
  readonly refused = new Map<string, string>();

  private refuse(id: string, count: number, why: string): void {
    this.standIns.set(id, (this.standIns.get(id) ?? 0) + count);
    if (!this.refused.has(id)) {
      this.refused.set(id, why);
      console.info(`soft look: ${id} drawn as its coded stand-in: ${why}`);
    }
  }

  /**
   * A landmark drawn on its own site's ground in the old look (the dock): the model laid along that site's coded
   * drawing (`dock.ts`). The coded drawing can be swapped after this (the island's watcher fits it to its site on its
   * first run): `update` lays it again when it is.
   */
  private attachSite(original: THREE.Mesh, id: string, model: Model): boolean {
    const skids = original.parent?.children.some((sibling) => (sibling as THREE.Mesh).geometry?.userData?.landmark === 'boathouse') ?? false;
    const chosen = (skids ? this.library.get(`${id}~dock_skids`) : null) ?? model;
    const item: Dressed = {
      id, original, instanced: false, floats: false, model: chosen, full: [], far: [], fullInstances: null, farInstances: null, version: -1,
      site: { kind: skids && chosen !== model ? 'skids' : 'plain', laidOn: null },
    };
    if (!this.laySite(item)) return false;
    original.userData.softDressed = true;
    original.layers.set(HIDDEN_LAYER);
    this.dressed.push(item);
    return true;
  }

  /** Lay a site-fitted model along the coded drawing the original holds now (its full one, never its far outline). */
  private laySite(item: Dressed): boolean {
    const geometry = item.original.geometry;
    const coded = (geometry.userData.full as THREE.BufferGeometry | undefined) ?? geometry;
    if (!item.site || item.site.laidOn === coded) return true;
    const laid = layDock(item.model.parts, coded, item.site.kind);
    if (!laid) return false;
    for (const mesh of item.full) {
      item.original.remove(mesh);
      mesh.geometry.dispose();
    }
    item.full = laid.map(({ geometry: made, name, index }) => {
      const gone = new Float32Array(made.getAttribute('position').count).fill(1);
      made.setAttribute('aGone', new THREE.BufferAttribute(gone, 1));
      const mesh = new THREE.Mesh(made, modelMaterial(item.model.parts[index], false, index, item.model.file));
      mesh.name = `model:${item.id}:${item.site!.kind}:${name}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.userData.softDressed = true;
      item.original.add(mesh);
      return mesh;
    });
    item.site.laidOn = coded;
    return true;
  }

  /** Dress every catalogue thing under `root` that has a model. Call once, after the old look has built it. */
  dress(root: THREE.Object3D): void {
    const found: THREE.Mesh[] = [];
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh && !mesh.userData.softDressed && mesh.layers.mask !== 1 << HIDDEN_LAYER) found.push(mesh);
    });
    for (const mesh of found) {
      const id = catalogueIdOf(mesh);
      if (!id) continue;
      const count = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1;
      // Far trees take their kind's first model's far copy.
      const modelId = id.endsWith('-far') ? id.replace(/-far$/, '-1') : id;
      const model = this.library.get(modelId);
      if (!model) {
        this.standIns.set(id, (this.standIns.get(id) ?? 0) + count);
        continue;
      }
      if (SITE_FITTED.has(id)) {
        if (this.attachSite(mesh, id, model)) this.modelled.set(id, (this.modelled.get(id) ?? 0) + count);
        else this.refuse(id, count, 'its model could not be laid along the coded one');
        continue;
      }
      const fit = model.exact && fitsByGround(id) ? fitFor(mesh, id, model, false) : null;
      if (fit && 'refused' in fit) {
        this.refuse(id, count, fit.refused);
        continue;
      }
      this.modelled.set(id, (this.modelled.get(id) ?? 0) + count);
      this.attach(mesh, id, model, id.endsWith('-far'));
    }
    this.lastEye.set(Infinity, 0, 0);
  }

  /**
   * The mainland forest (`forest.ts`): one instanced mesh of the near tiles' trees. Near the eye each is drawn as a
   * spruce model fitted to the coded tree; beyond, as the coded tree itself in soft colour (thousands of them).
   */
  dressForest(near: THREE.InstancedMesh, far?: THREE.InstancedMesh): void {
    const model = this.library.get('prop/spruce-3') ?? this.library.get('prop/spruce-2');
    if (!model) {
      this.standIns.set('forest/tree', near.count);
      return;
    }
    this.modelled.set('forest/tree', near.count);
    this.attach(near, 'forest/tree', model, false, true);
    if (!far) return;
    // Near tiles: the model, then the coded tree to the far reach, then the spire. Far tiles: the spire, thinned.
    const nearItem = this.dressed[this.dressed.length - 1];
    const capacity = near.instanceMatrix.count;
    nearItem.spire = this.spireCopy(far, capacity, 'forest/tree:spire');
    near.add(nearItem.spire);
    nearItem.thinned = true;
    const farCapacity = far.instanceMatrix.count;
    const copy = this.originalCopy(far, farCapacity, 'forest/spire').meshes;
    for (const mesh of copy) mesh.material = lighterSpires(mesh.material);
    far.layers.set(HIDDEN_LAYER);
    this.dressed.push({
      id: 'forest/spire', original: far, instanced: true, floats: false, model,
      full: [], far: copy, fullInstances: null, farInstances: null, version: -1, thinned: true, step: 24,
    });
  }

  /** The old look's far spire, as a child of the near forest with its own matrices. */
  private spireCopy(far: THREE.InstancedMesh, capacity: number, id: string): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(far.geometry, lighterSpires(far.material), capacity);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.userData.softDressed = true;
    mesh.name = `model:${id}`;
    mesh.layers.set(0);
    return mesh;
  }

  private attach(original: THREE.Mesh, id: string, model: Model, farOnly: boolean, farIsOriginal = false): void {
    original.userData.softDressed = true;
    const instanced = (original as THREE.InstancedMesh).isInstancedMesh;
    const node = id.startsWith('node/');
    const hasSpent = model.parts.some((part) => SPENT_PART.test(part.name));
    const chosen = fitFor(original, id, model, farIsOriginal);
    const fit = chosen && 'scale' in chosen ? chosen : null;
    const capacity = instanced ? (original as THREE.InstancedMesh).instanceMatrix.count : 1;
    const make = (which: 'full' | 'far'): { meshes: THREE.Mesh[]; instances: THREE.InstancedBufferAttribute | null } => {
      const instances = instanced ? new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4) : null;
      const meshes = fittedParts(model, which, fit).map(({ geometry, part, index }) => {
        const shared = new THREE.BufferGeometry();
        for (const [name, attribute] of Object.entries(geometry.attributes)) shared.setAttribute(name, attribute);
        shared.setIndex(geometry.index);
        shared.boundingSphere = geometry.boundingSphere;
        if (instances) shared.setAttribute('aInst', instances);
        const lift = instanced ? 0 : benchLift(original, id, part.name, geometry);
        if (lift !== 0) shared.setAttribute('position', geometry.getAttribute('position').clone().applyMatrix4(new THREE.Matrix4().makeTranslation(0, lift, 0)));
        const material = modelMaterial(part, node, index, model.file, walkedOn(id));
        const mesh = instanced ? new THREE.InstancedMesh(shared, material, capacity) : new THREE.Mesh(shared, material);
        if (instanced) {
          const instancedMesh = mesh as THREE.InstancedMesh;
          instancedMesh.count = 0;
          instancedMesh.boundingSphere = (original as THREE.InstancedMesh).boundingSphere;
          instancedMesh.frustumCulled = original.frustumCulled;
        }
        mesh.matrixAutoUpdate = false;
        mesh.castShadow = which === 'full';
        mesh.receiveShadow = true;
        mesh.userData.softDressed = true;
        mesh.name = `model:${id}:${which}`;
        original.add(mesh);
        return mesh;
      });
      return { meshes, instances };
    };
    const full = farOnly ? { meshes: [], instances: null } : make('full');
    const far = farIsOriginal ? this.originalCopy(original as THREE.InstancedMesh, capacity, id) : make('far');
    // A node whose model has no used-up parts: the original still draws its coded used-up half, and only that.
    if (node && !hasSpent) original.material = softThing({ gone: true, bones: false, spentOnly: true });
    else original.layers.set(HIDDEN_LAYER);
    this.dressed.push({
      id, original, instanced, floats: instanced && original.frustumCulled === false, model,
      full: full.meshes, far: far.meshes, fullInstances: full.instances, farInstances: far.instances, version: -1,
    });
  }

  /** The original's own coded shape as the far tier: the same geometry and material, its own matrices. */
  private originalCopy(original: THREE.InstancedMesh, capacity: number, id: string): { meshes: THREE.Mesh[]; instances: null } {
    // The forest's coded far tier is a shade lighter, as its spires are: seen from high up it sits back.
    const mesh = new THREE.InstancedMesh(original.geometry, id === 'forest/tree' ? lighterSpires(original.material) : original.material, capacity);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.userData.softDressed = true;
    mesh.name = `model:${id}:coded-far`;
    original.add(mesh);
    return { meshes: [mesh], instances: null };
  }

  /** The distances the full model and its far copy are drawn to (the setting's). */
  setReach(full: number, far: number, forestAll = Infinity, forestKeep = 1): void {
    if (full === this.full && far === this.far && forestAll === this.forestAll && forestKeep === this.forestKeep) return;
    this.full = full;
    this.far = far;
    this.forestAll = forestAll;
    this.forestKeep = forestKeep;
    this.lastEye.set(Infinity, 0, 0);
    for (const item of this.dressed) item.splitAt = undefined;
  }

  /** Split each instanced original by distance from the eye. Cheap enough every few frames; floating ones every frame. */
  update(eye: THREE.Vector3, force = false): void {
    const moved = force || eye.distanceToSquared(this.lastEye) > 16;
    if (moved) this.lastEye.copy(eye);
    for (const item of this.dressed) {
      if (!item.original.visible) continue;
      if (item.site) {
        this.laySite(item);
        // Near: the laid model. Far: the old look's own drawing in soft colour (its far outline), as other stand-ins.
        if (moved) {
          const near = item.original.getWorldPosition(scratch).distanceTo(eye) < this.far * 0.6 + 50;
          for (const mesh of item.full) mesh.visible = near;
          item.original.layers.set(near ? HIDDEN_LAYER : 0);
        }
        continue;
      }
      if (!item.instanced) {
        if (!moved) continue;
        const position = item.original.getWorldPosition(scratch);
        const near = item.full.length > 0 && position.distanceTo(eye) < this.far * 0.6;
        for (const mesh of item.full) mesh.visible = near;
        for (const mesh of item.far) mesh.visible = !near || item.full.length === 0;
        continue;
      }
      const changed = item.version !== (item.original as THREE.InstancedMesh).instanceMatrix.version;
      if (item.step && !changed) {
        if (item.splitAt && eye.distanceToSquared(item.splitAt) < item.step * item.step) continue;
      } else if (!moved && !changed) continue;
      this.split(item, eye);
    }
  }

  private split(item: Dressed, eye: THREE.Vector3): void {
    const original = item.original as THREE.InstancedMesh;
    item.version = original.instanceMatrix.version;
    const source = original.instanceMatrix.array;
    const perInstance = original.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute | undefined;
    item.splitAt = (item.splitAt ?? new THREE.Vector3()).copy(eye);
    const full2 = this.full * this.full;
    const far2 = this.far * this.far;
    let fullCount = 0;
    let farCount = 0;
    let spireCount = 0;
    const spireMatrices = item.spire?.instanceMatrix.array;
    const fullMatrices = (item.full[0] as THREE.InstancedMesh | undefined)?.instanceMatrix.array;
    const farMatrices = (item.far[0] as THREE.InstancedMesh | undefined)?.instanceMatrix.array;
    const nearest = propNearest(item.id);
    const nearest2 = nearest * nearest;
    for (let index = 0; index < original.count; index += 1) {
      const at = index * 16;
      // A matrix of zeros is an instance the old look has put away (the forest's tiles).
      if (source[at] === 0 && source[at + 5] === 0 && source[at + 10] === 0) continue;
      const dx = source[at + 12] - eye.x;
      const dz = source[at + 14] - eye.z;
      const distance2 = dx * dx + dz * dz;
      if (distance2 < nearest2) continue;
      if (spireMatrices && distance2 >= far2) {
        const widen = keepTree(index, Math.sqrt(distance2), this.forestAll, this.forestKeep);
        if (widen > 0) copyWidened(source, at, spireMatrices, spireCount++ * 16, widen);
        continue;
      }
      if (item.thinned && !spireMatrices) {
        const widen = keepTree(index, Math.sqrt(distance2), this.forestAll, this.forestKeep);
        if (widen === 0) continue;
        if (farMatrices) copyWidened(source, at, farMatrices, farCount++ * 16, widen);
        continue;
      }
      const near = fullMatrices && distance2 < full2;
      const target = near ? fullMatrices : farMatrices;
      const instances = near ? item.fullInstances : item.farInstances;
      if (!target) continue;
      const slot = near ? fullCount++ : farCount++;
      for (let k = 0; k < 16; k += 1) target[slot * 16 + k] = source[at + k];
      if (instances && perInstance) {
        for (let k = 0; k < 4; k += 1) instances.array[slot * 4 + k] = perInstance.array[index * 4 + k];
      }
    }
    for (const mesh of item.full) {
      (mesh as THREE.InstancedMesh).count = fullCount;
      (mesh as THREE.InstancedMesh).instanceMatrix.needsUpdate = true;
    }
    for (const mesh of item.far) {
      (mesh as THREE.InstancedMesh).count = farCount;
      (mesh as THREE.InstancedMesh).instanceMatrix.needsUpdate = true;
    }
    if (item.spire) {
      item.spire.count = spireCount;
      item.spire.instanceMatrix.needsUpdate = true;
    }
    if (item.fullInstances) item.fullInstances.needsUpdate = true;
    if (item.farInstances) item.farInstances.needsUpdate = true;
  }

  /** The used-up state changes on the old look's frame: copy it to the models at once. */
  refreshStates(): void {
    for (const item of this.dressed) {
      if (!item.instanced || !item.id.startsWith('node/') || !item.original.visible) continue;
      this.split(item, this.lastEye);
    }
  }

  /** Numbers for the probe: instances drawn as models and as stand-ins, by id. */
  report(): { models: number; standIns: number; modelled: Record<string, number>; standInIds: Record<string, number>; refused: Record<string, string>; files: string[] } {
    const sum = (map: Map<string, number>): number => [...map.values()].reduce((total, count) => total + count, 0);
    return {
      models: sum(this.modelled), standIns: sum(this.standIns),
      modelled: Object.fromEntries(this.modelled), standInIds: Object.fromEntries(this.standIns), refused: Object.fromEntries(this.refused),
      files: [...new Set(this.dressed.map((item) => item.model.file))].sort(),
    };
  }
}

const scratch = new THREE.Vector3();

/**
 * The far forest's three-sided spires, a shade lighter than the near trees: seen from high up, a hill of them read as
 * dark triangles; lighter, they sit back into the distance as the near spruce models' colour does.
 */
const spireMaterials = new Map<THREE.Material, THREE.Material>();
function lighterSpires(material: THREE.Material | THREE.Material[]): THREE.Material {
  const source = Array.isArray(material) ? material[0] : material;
  let lighter = spireMaterials.get(source);
  if (!lighter) {
    lighter = source.clone();
    lighter.onBeforeCompile = source.onBeforeCompile;
    lighter.customProgramCacheKey = source.customProgramCacheKey;
    (lighter as THREE.MeshStandardMaterial).color?.multiplyScalar(1.35);
    spireMaterials.set(source, lighter);
  }
  return lighter;
}

/**
 * How a model goes on the coded shape `original` draws. A model that came by alias: scaled to the coded height. An
 * exact prop, node or landmark: its ground fitted to the coded box and origin (`groundFit`), or refused with why when
 * it is more than 15% off. Others (the far tier, people): as made.
 */
function fitFor(original: THREE.Mesh, id: string, model: Model, farIsOriginal: boolean): Fit | null | { refused: string } {
  const geometry = (original.geometry.userData.full as THREE.BufferGeometry | undefined) ?? original.geometry;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  if (!model.exact || farIsOriginal) {
    const scale = Math.max(0.05, box.max.y - Math.max(0, box.min.y)) / model.height;
    return { scale: [scale, scale, scale], shift: [0, 0, 0] };
  }
  if (!fitsByGround(id)) return null;
  const fit = groundFit(model.box, [...box.min.toArray(), ...box.max.toArray()]);
  if (!fit.ok) return { refused: `its ground is ${fit.ratios.map((ratio) => `${ratio.toFixed(2)}x`).join(' by ')} its coded shape's (more than 15% off)` };
  return { scale: fit.scale, shift: fit.shift };
}

/**
 * The quarry's benches: the model's block tops lie on a plane (the places fixer's reading of the hill), the rules'
 * on the hill itself plus a lip (`sim/world.ts` `groundHeight`), up to 0.9 m apart on the top row. Each block is
 * lifted so its floor, its widest up-facing face, is the rules' bench top: feet stand on the drawn stone.
 */
export const BENCH_PART = /^block_r(\d+)_c(\d+)$/;
function benchLift(original: THREE.Mesh, id: string, part: string, geometry: THREE.BufferGeometry): number {
  if (id !== 'landmark/quarry_cut' || !BENCH_PART.test(part)) return 0;
  const floor = widestFloor(geometry);
  if (!floor) return 0;
  original.updateWorldMatrix(true, false);
  const at = original.localToWorld(new THREE.Vector3(floor.x, floor.y, floor.z));
  const lift = groundHeight(at.x, at.z) - at.y;
  return Math.abs(lift) < 2 ? lift : 0;
}

/** The middle and height of a geometry's widest up-facing triangle (a block's top), or null. */
export function widestFloor(geometry: THREE.BufferGeometry): { x: number; y: number; z: number } | null {
  const position = geometry.getAttribute('position');
  const index = geometry.index;
  const count = index ? index.count : position.count;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), cross = new THREE.Vector3();
  let best: { x: number; y: number; z: number } | null = null;
  let widest = 0;
  for (let i = 0; i + 2 < count; i += 3) {
    const at = (k: number): number => (index ? index.getX(i + k) : i + k);
    a.fromBufferAttribute(position, at(0)); b.fromBufferAttribute(position, at(1)); c.fromBufferAttribute(position, at(2));
    cross.subVectors(b, a).cross(c.clone().sub(a));
    const area = cross.length() / 2;
    if (area <= widest || cross.y / (2 * area) < 0.95) continue;
    widest = area;
    best = { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3, z: (a.z + b.z + c.z) / 3 };
  }
  return best;
}

/** Copy one instance's matrix, its two ground axes scaled by `widen`. */
function copyWidened(source: ArrayLike<number>, from: number, target: { [index: number]: number }, to: number, widen: number): void {
  for (let k = 0; k < 16; k += 1) target[to + k] = source[from + k];
  if (widen === 1) return;
  for (const k of [0, 1, 2, 8, 9, 10]) target[to + k] *= widen;
}
