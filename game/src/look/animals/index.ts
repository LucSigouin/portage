/**
 * The animals of the lake country, drawn: LORE.md, section 6. Eight kinds (loon, heron, beaver, otter, moose, gulls,
 * whisky jack, raven), each a drawn model at its true size in the game's line and wash (`birds.ts`, `beasts.ts`),
 * living by its habits (`habits.ts`): from the world clock, the place and a seed, the same on every screen.
 *
 * One mesh, one draw call a pass, whatever the count: the animals near the eye are packed into it (`pack`), each
 * vertex naming its part's row in a texture of matrices that the frame writes (`material.ts`, `rig.ts`). Nothing is
 * drawn far from the eye, and the whole is held to `ANIMAL_BUDGET` (`look/budget.ts`): at most 60 animals' worth of
 * triangles, nearest first. The ladder's low rungs draw them nearer and fewer.
 *
 * The world view mounts it with one line: `createAnimals(host)` returns the mesh, which works out its frame itself
 * the first time the renderer looks at it each frame (`updateMatrixWorld`), before any pass draws it.
 *
 * Look-only switches: `?animals=0` draws none (to measure what they cost), `&animalhour=H` gives the animals the hour
 * H whatever the clock says (the light stays the game's): to see the dusk's beavers at noon. `&animalcalm=1`: nobody
 * frightens them, for a close picture.
 */
import * as THREE from 'three';
import { TUNING } from '../../data/index.ts';
import type { GameState } from '../../sim/index.ts';
import { ANIMAL_BUDGET } from '../budget.ts';
import { beaverModel, otterModel, poseBeaver, poseOtter } from './beasts.ts';
import { mooseModel, poseMoose } from './moose.ts';
import { gullModel, gullYoungModel, heronModel, jayModel, loonChickModel, loonModel, poseGull, poseHeron, poseJay, poseLoon, poseRaven, ravenModel } from './birds.ts';
import { disturb, populate } from './habits.ts';
import { SIGN_MODELS } from './sign.ts';
import type { AnimalKind, Habit, ModelName, Person, World } from './habits.ts';
import { BONE_ROWS, animalMaterial, boneTexture, stillAnimalMaterial } from './material.ts';
import { Pose, writePose } from './rig.ts';
import type { Act, Model } from './rig.ts';

/** Triangles of one pass the animals may draw: the budget's room, 60 animals of 400. */
export const ANIMAL_TRIANGLES = ANIMAL_BUDGET.animals * ANIMAL_BUDGET.trianglesEach;

/** Sign lies still. */
function still(pose: Pose): void {
  pose.reset();
}

/** The models and the pose each takes. */
export const MODELS: Record<ModelName, { build: () => Model; pose: (pose: Pose, act: Act) => void }> = {
  loon: { build: loonModel, pose: poseLoon },
  loonChick: { build: loonChickModel, pose: poseLoon },
  heron: { build: heronModel, pose: poseHeron },
  beaver: { build: beaverModel, pose: poseBeaver },
  otter: { build: otterModel, pose: poseOtter },
  moose: { build: mooseModel, pose: poseMoose },
  gull: { build: gullModel, pose: poseGull },
  gullYoung: { build: gullYoungModel, pose: poseGull },
  jay: { build: jayModel, pose: poseJay },
  raven: { build: ravenModel, pose: poseRaven },
  loonNest: { build: SIGN_MODELS.loonNest, pose: still },
  beaverStumps: { build: SIGN_MODELS.beaverStumps, pose: still },
  otterSlide: { build: SIGN_MODELS.otterSlide, pose: still },
  mooseTracks: { build: SIGN_MODELS.mooseTracks, pose: still },
  whiteRock: { build: SIGN_MODELS.whiteRock, pose: still },
};

/** How much of its reach an animal is drawn at, by the ladder's rung: the low rungs draw them nearer, so fewer. */
export function reachShare(rung: number): number {
  return rung <= 3 ? 1 : rung <= 7 ? 0.75 : 0.5;
}

/** What the world view hands the animals: the state, its camera, the ladder's rung. */
export interface AnimalsHost {
  state(): GameState | null;
  camera: THREE.Camera;
  rung(): number;
}

/** What the animals drew last frame: for the tests and the notes. */
export interface AnimalsReport {
  /** Animals in the country. */
  living: number;
  /** Out now (by their hours and habits), anywhere. */
  out: number;
  /** Drawn: out, near enough, in front of the eye, within the budget. */
  drawn: number;
  triangles: number;
  /** Milliseconds the script spent on them last frame: habits, pick, pack and poses. */
  milliseconds: number;
  /** Each drawn one: its id, kind, place and metres from the eye. */
  list: { id: string; kind: AnimalKind; x: number; y: number; z: number; distance: number }[];
}

const MAX_VERTICES = ANIMAL_TRIANGLES * 3;

/** Who the animals mind: every crew member ashore, and the canoe with whoever is aboard. */
export function peopleOf(state: GameState): Person[] {
  const people: Person[] = state.players.filter((player) => player.mode !== 'canoe').map((player) => ({ x: player.position.x, z: player.position.z, afloat: false }));
  if (!state.canoe.beached || state.players.some((player) => player.mode === 'canoe')) people.push({ x: state.canoe.position.x, z: state.canoe.position.z, afloat: true });
  return people;
}

/** The hour of the day at a world time, 0 to 24. */
export const hourAt = (time: number): number => (((time % TUNING.time.daySeconds) + TUNING.time.daySeconds) % TUNING.time.daySeconds) / TUNING.time.hourSeconds;

export class Animals {
  readonly mesh: THREE.Mesh;
  readonly animals: Habit[];
  private readonly models = new Map<ModelName, Model>();
  private readonly poses = new Map<ModelName, Pose>();
  private readonly bones = boneTexture();
  private readonly geometry = new THREE.BufferGeometry();
  private readonly attributes: Record<string, THREE.BufferAttribute>;
  private readonly scratch = Array.from({ length: 32 }, () => new THREE.Matrix4());
  /** Animals packed in the mesh now, by index into `animals`, in the order they were packed. */
  private packed: number[] = [];
  private readonly shown = new Set<number>();
  private lastKey = '';
  private report: AnimalsReport = { living: 0, out: 0, drawn: 0, triangles: 0, milliseconds: 0, list: [] };
  /** False: no work and nothing drawn (to measure what they cost, inside one page). */
  enabled = true;
  private readonly frustum = new THREE.Frustum();
  private readonly viewProjection = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere();
  private readonly eye = new THREE.Vector3();
  /** `&animalhour=H`: the hour the animals keep, whatever the clock says. */
  hourOverride: number | null = null;
  /** `&animalcalm=1`: nobody frightens them, for a close picture. Never in play. */
  calm = false;
  /**
   * Kinds drawn by something else (`?moose=model`, the Tripo trial: `look/model/game.ts`): still worked out, picked
   * and listed as before, but not copied into the mesh. Empty in play. Changed by `replace`.
   */
  readonly replaced = new Set<ModelName>();

  /** Draw a kind elsewhere (true) or in the mesh again (false): the mesh is packed afresh on the next frame. */
  replace(name: ModelName, elsewhere: boolean): void {
    if (elsewhere) this.replaced.add(name);
    else this.replaced.delete(name);
    this.packed = [];
    this.lastKey = '';
  }

  private readonly host: AnimalsHost | null;
  constructor(host: AnimalsHost | null = null) {
    this.host = host;
    this.animals = populate();
    for (const name of Object.keys(MODELS) as ModelName[]) {
      const model = MODELS[name].build();
      this.models.set(name, model);
      this.poses.set(name, new Pose(model));
    }
    const buffer = (size: number): THREE.BufferAttribute => new THREE.BufferAttribute(new Float32Array(MAX_VERTICES * size), size).setUsage(THREE.DynamicDrawUsage);
    this.attributes = { position: buffer(3), normal: buffer(3), aColor: buffer(3), aInfo: buffer(4), aTex: buffer(4), aInst: buffer(4), aBone: buffer(1) };
    for (const [name, attribute] of Object.entries(this.attributes)) this.geometry.setAttribute(name, attribute);
    this.geometry.setDrawRange(0, 0);
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
    this.mesh = new THREE.Mesh(this.geometry, animalMaterial(this.bones));
    this.mesh.name = 'animals';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    // The frame is worked out when the renderer first looks at the scene each frame: before any pass draws it.
    const update = this.mesh.updateMatrixWorld.bind(this.mesh);
    this.mesh.updateMatrixWorld = (force?: boolean): void => {
      this.frame();
      update(force);
    };
    this.geometry.addEventListener('dispose', () => {
      this.bones.dispose();
      (this.mesh.material as THREE.Material).dispose();
    });
  }

  model(name: ModelName): Model {
    return this.models.get(name)!;
  }

  /** The frame, from the host: once a frame, however many passes look at the mesh. */
  private frame(): void {
    const host = this.host;
    this.mesh.visible = this.enabled;
    if (!host || !this.enabled) return;
    const state = host.state();
    if (!state) return;
    const elements = host.camera.matrixWorld.elements;
    const key = `${state.time}|${elements[12]}|${elements[13]}|${elements[14]}|${elements[8]}|${elements[10]}|${host.rung()}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const from = performance.now();
    this.update(state, host.camera, host.rung());
    this.report.milliseconds = performance.now() - from;
  }

  /** Work out every animal, pick the ones to draw, pack them if the pick changed, and write their parts' matrices. */
  update(state: GameState, camera: THREE.Camera, rung = 0): AnimalsReport {
    const world: World = { time: state.time, hour: this.hourOverride ?? hourAt(state.time), state, people: this.calm ? [] : peopleOf(state) };
    disturb(world);
    camera.updateMatrixWorld();
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.viewProjection);
    const share = reachShare(rung);
    const candidates: { index: number; distance: number }[] = [];
    let out = 0;
    this.animals.forEach((animal, index) => {
      // Too far to be drawn even at the edge of where it roams: no need to work it out.
      const homeDistance = Math.hypot(animal.home.x - this.eye.x, animal.home.z - this.eye.z) - animal.roam;
      const reach = animal.reach * share * (this.shown.has(index) ? 1.06 : 1);
      if (homeDistance > reach) {
        this.shown.delete(index);
        return;
      }
      if (!animal.update(world)) {
        this.shown.delete(index);
        return;
      }
      out += 1;
      const at = animal.at;
      const distance = Math.hypot(at.x - this.eye.x, at.y - this.eye.y, at.z - this.eye.z);
      const model = this.models.get(animal.model)!;
      this.sphere.center.set(at.x, at.y, at.z);
      this.sphere.radius = model.radius * at.scale * 1.5 + 0.5;
      if (distance > reach || !this.frustum.intersectsSphere(this.sphere)) {
        this.shown.delete(index);
        return;
      }
      candidates.push({ index, distance });
    });
    // Nearest first, within the budget's triangles and the texture's rows.
    candidates.sort((first, second) => first.distance - second.distance);
    const chosen: number[] = [];
    let triangles = 0;
    let rows = 0;
    for (const { index } of candidates) {
      const model = this.models.get(this.animals[index].model)!;
      if (triangles + model.triangles > ANIMAL_TRIANGLES || rows + model.parents.length > BONE_ROWS) continue;
      triangles += model.triangles;
      rows += model.parents.length;
      chosen.push(index);
    }
    this.shown.clear();
    for (const index of chosen) this.shown.add(index);
    // Pack in a fixed order (by index), so a change of who is nearest does not repack the mesh.
    chosen.sort((first, second) => first - second);
    if (chosen.length !== this.packed.length || chosen.some((index, at) => index !== this.packed[at])) this.pack(chosen);
    // Each drawn one's pose, into its rows.
    const data = this.bones.image.data as Float32Array;
    let row = 0;
    for (const index of this.packed) {
      const animal = this.animals[index];
      const pose = this.poses.get(animal.model)!;
      MODELS[animal.model].pose(pose, animal.act);
      writePose(pose, animal.at, data, row, this.scratch);
      row += pose.model.parents.length;
    }
    if (this.packed.length > 0) this.bones.needsUpdate = true;
    this.report = {
      living: this.animals.length,
      out,
      drawn: this.packed.length,
      triangles,
      milliseconds: 0,
      list: this.packed.map((index) => {
        const animal = this.animals[index];
        return { id: animal.id, kind: animal.kind, x: animal.at.x, y: animal.at.y, z: animal.at.z, distance: Math.hypot(animal.at.x - this.eye.x, animal.at.y - this.eye.y, animal.at.z - this.eye.z) };
      }),
    };
    return this.report;
  }

  /** Copy the chosen animals' models into the mesh, each with its rows and its own ink ids and wash noise. */
  private pack(chosen: number[]): void {
    const { position, normal, aColor, aInfo, aTex, aInst, aBone } = this.attributes;
    const arrays = {
      position: position.array as Float32Array, normal: normal.array as Float32Array, aColor: aColor.array as Float32Array,
      aInfo: aInfo.array as Float32Array, aTex: aTex.array as Float32Array, aInst: aInst.array as Float32Array, aBone: aBone.array as Float32Array,
    };
    let vertex = 0;
    let row = 0;
    for (const index of chosen) {
      const animal = this.animals[index];
      const model = this.models.get(animal.model)!;
      if (this.replaced.has(animal.model)) {
        // drawn by something else: its rows are kept (the poses are written in the same order), no triangles
        row += model.parents.length;
        continue;
      }
      arrays.position.set(model.position, vertex * 3);
      arrays.normal.set(model.normal, vertex * 3);
      arrays.aColor.set(model.color, vertex * 3);
      arrays.aInfo.set(model.info, vertex * 4);
      arrays.aTex.set(model.tex, vertex * 4);
      // Its own ink ids (so two side by side keep a line between them) and its own stretch of the wash's noise.
      const shift = ((index * 389) % 1997 + 3) / 2003;
      const noise = (index * 0.618) % 1 * 40;
      for (let at = 0; at < model.vertices; at += 1) {
        const offset = (vertex + at) * 4;
        arrays.aInst[offset] = shift;
        arrays.aInst[offset + 1] = 0;
        arrays.aInst[offset + 2] = noise;
        arrays.aInst[offset + 3] = 0;
        arrays.aBone[vertex + at] = row + model.part[at];
      }
      vertex += model.vertices;
      row += model.parents.length;
    }
    for (const [name, attribute] of Object.entries(this.attributes)) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, vertex * attribute.itemSize);
      attribute.needsUpdate = true;
      void name;
    }
    this.geometry.setDrawRange(0, vertex);
    this.packed = chosen.slice();
  }

  /** Where each drawn animal of a kind stands now: for a kind drawn by something else (`replaced`). */
  placements(name: ModelName): Habit['at'][] {
    return this.packed.filter((index) => this.animals[index].model === name).map((index) => this.animals[index].at);
  }

  /** What was drawn last frame. */
  probe(): AnimalsReport {
    return this.report;
  }
}

/**
 * The world view's one line: the animals' mesh, which runs its own frame. `?animals=0` gives an empty group.
 * The handle is left on `globalThis.portageAnimals` for the browser tests and the pictures.
 */
export function createAnimals(host: AnimalsHost): THREE.Object3D {
  const switches = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
  if (switches.get('animals') === '0') return new THREE.Group();
  const animals = new Animals(host);
  const hour = Number(switches.get('animalhour'));
  if (switches.has('animalhour') && Number.isFinite(hour)) animals.hourOverride = ((hour % 24) + 24) % 24;
  animals.calm = switches.get('animalcalm') === '1';
  (globalThis as { portageAnimals?: Animals }).portageAnimals = animals;
  // `?moose=model`: the moose from a model file, in place of the coded one (the Tripo trial, look/model/game.ts).
  if (switches.get('moose') === 'model') {
    const group = new THREE.Group();
    group.name = 'animals-and-model';
    group.add(animals.mesh);
    void import('../model/game.ts').then(({ modelMooseHolder }) => group.add(modelMooseHolder(animals, switches)));
    return group;
  }
  return animals.mesh;
}

/** What the viewer can ask an animal to do: a name, and the numbers of its act. */
export const ANIMAL_POSES: Record<string, { label: string; act: Partial<Act> }> = {
  rest: { label: 'At rest', act: {} },
  move: { label: 'Walking, wading or swimming', act: { gait: 1, t: 0.4 } },
  feed: { label: 'Feeding, striking, pecking or diving', act: { feed: 1 } },
  alert: { label: 'Alert: head up, or the loon’s stretch', act: { lift: 1, t: 0.2 } },
  fly: { label: 'In the air', act: { fly: 1, flap: 1, t: 0.1 } },
  extra: { label: 'Its own: a branch towed, drips, a croak, an otter’s doze', act: { extra: 1, gait: 0.5 } },
};

/** Which poses mean something for a model. */
export function posesOf(name: ModelName): string[] {
  const flies = ['heron', 'gull', 'gullYoung', 'jay', 'raven'].includes(name);
  const own = ['beaver', 'otter', 'moose', 'raven'].includes(name);
  return Object.keys(ANIMAL_POSES).filter((pose) => (pose !== 'fly' || flies) && (pose !== 'extra' || own));
}

/**
 * One animal alone, posed and held still, standing at the origin (the viewer's). Its pose is baked into a plain
 * mesh of the game's own material, with the parts its pose folds away (a perched bird's open wings) left out, so
 * the viewer measures what is drawn. In the game the same triangles are moved by the bone texture instead.
 */
export function animalMesh(name: ModelName, poseName: string): { mesh: THREE.Mesh; dispose: () => void } {
  const entry = MODELS[name];
  const model = entry.build();
  const pose = new Pose(model);
  entry.pose(pose, { ...ACT_DEFAULTS, ...(ANIMAL_POSES[poseName] ?? ANIMAL_POSES.rest).act });
  const rows = new Float32Array(model.parents.length * 16);
  writePose(pose, { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, scale: 1 }, rows, 0, Array.from({ length: 32 }, () => new THREE.Matrix4()));
  const matrices = model.partNames.map((_, index) => new THREE.Matrix4().fromArray(rows, index * 16));
  const kept: number[] = [];
  for (let vertex = 0; vertex < model.vertices; vertex += 3) if (Math.abs(matrices[model.part[vertex]].determinant()) > 1e-6) kept.push(vertex);
  const count = kept.length * 3;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const colour = new Float32Array(count * 3);
  const info = new Float32Array(count * 4);
  const tex = new Float32Array(count * 4);
  const point = new THREE.Vector3();
  const turn = new THREE.Matrix3();
  let at = 0;
  for (const first of kept) {
    for (let corner = 0; corner < 3; corner += 1) {
      const vertex = first + corner;
      const matrix = matrices[model.part[vertex]];
      point.fromArray(model.position, vertex * 3).applyMatrix4(matrix).toArray(position, at * 3);
      point.fromArray(model.normal, vertex * 3).applyMatrix3(turn.getNormalMatrix(matrix)).normalize().toArray(normal, at * 3);
      colour.set(model.color.subarray(vertex * 3, vertex * 3 + 3), at * 3);
      info.set(model.info.subarray(vertex * 4, vertex * 4 + 4), at * 4);
      tex.set(model.tex.subarray(vertex * 4, vertex * 4 + 4), at * 4);
      at += 1;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colour, 3));
  geometry.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
  geometry.setAttribute('aTex', new THREE.BufferAttribute(tex, 4));
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, stillAnimalMaterial());
  return { mesh, dispose: () => geometry.dispose() };
}

const ACT_DEFAULTS: Act = { t: 0, gait: 0, fly: 0, flap: 0, feed: 0, lift: 0, look: 0, extra: 0 };
