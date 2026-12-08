/**
 * The animals as their Blender models (`public/soft/living/`: loon, heron, beaver, otter, moose, gulls, whisky jack,
 * raven, the young and the signs they leave). The old look keeps deciding everything (`look/animals/`): which are
 * out, where each is, which way it faces, what it is doing (its `act`), and which are near enough to draw, nearest
 * first within its budget. Here each kind that has a model is taken out of the coded mesh (`Animals.replace`) and
 * drawn as its model, at the coded one's place and size, playing the clip that fits what the coded one is doing
 * (`animalState`, `ANIMAL_CLIPS`). A state with no clip of its own holds the nearest (`HELD_ANIMAL_CLIPS`).
 *
 * Near or far, an animal is drawn by the same model wherever the coded one would be drawn, so nothing swaps as the
 * eye comes near: past the setting's `animalsMove` metres its clip holds still (a few pixels; it still moves and
 * turns), and past `shadowReach` it casts no shadow. A kind with no model stays the coded shape in soft colour.
 */
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { terrainHeight } from '../../sim/index.ts';
import { animalMesh } from '../animals/index.ts';
import type { Animals } from '../animals/index.ts';
import { MODEL_NAMES } from '../animals/habits.ts';
import type { Habit, ModelName } from '../animals/habits.ts';
import { placementMatrix } from '../animals/rig.ts';
import type { Act } from '../animals/rig.ts';
import type { Model, ModelLibrary } from './models.ts';

/** What the game says an animal is doing, read from its act (and, for a moose, whether it took fright lately). */
export type AnimalState =
  | 'standing' | 'walking' | 'swimming' | 'wading' | 'feeding' | 'diving' | 'alert' | 'fleeing' | 'flying' | 'gliding'
  | 'calling' | 'begging' | 'stretching' | 'slapping' | 'towing' | 'resting';

/** Where the animal is: on water (the ground under it well below the surface), and whether it took fright lately. */
export interface AnimalContext {
  afloat: boolean;
  fleeing: boolean;
}

/** Each kind's states, to the clip of its model that shows each. A state not named here holds `HELD_ANIMAL_CLIPS`. */
export const ANIMAL_CLIPS: Readonly<Record<string, Partial<Record<AnimalState, string>>>> = {
  loon: { standing: 'idle', swimming: 'swim', diving: 'dive', stretching: 'stretch' },
  loonChick: { standing: 'idle', swimming: 'swim' },
  heron: { standing: 'idle', walking: 'wade', wading: 'wade', feeding: 'strike', alert: 'alert', flying: 'fly', gliding: 'fly' },
  beaver: { standing: 'idle', swimming: 'swim', walking: 'walk', slapping: 'slap', feeding: 'gnaw' },
  otter: { standing: 'idle', swimming: 'swim', walking: 'lope', resting: 'doze' },
  moose: { standing: 'idle', walking: 'walk', wading: 'wade', fleeing: 'trot', feeding: 'graze', alert: 'alert' },
  gull: { standing: 'idle', walking: 'walk', flying: 'fly', gliding: 'glide' },
  gullYoung: { standing: 'idle', walking: 'walk', flying: 'fly', begging: 'beg' },
  jay: { standing: 'idle', walking: 'hop', feeding: 'peck', flying: 'fly', gliding: 'fly' },
  raven: { standing: 'idle', walking: 'hop', calling: 'croak', flying: 'fly', gliding: 'glide' },
};

/** States the game draws that have no clip of their own in that kind's model, and the clip held for each. */
export const HELD_ANIMAL_CLIPS: Readonly<Record<string, Partial<Record<AnimalState, string>>>> = {
  loonChick: { diving: 'swim', stretching: 'idle' },
  beaver: { towing: 'swim' },
  otter: { diving: 'swim', alert: 'idle' },
  gull: { calling: 'idle' },
  gullYoung: { gliding: 'fly' },
  raven: { feeding: 'idle' },
};

/** What an animal is doing, from its act: pure. `model` is the drawn model's name (`loonChick`, `gullYoung`, ...). */
export function animalState(model: ModelName | string, act: Act, context: AnimalContext): AnimalState {
  if (act.fly > 0.5) return act.flap > 0.5 || model === 'heron' ? 'flying' : 'gliding';
  switch (model) {
    case 'loon':
    case 'loonChick':
      if (act.feed > 0.02) return 'diving';
      if (act.lift > 0.05) return 'stretching';
      return act.gait > 0.05 ? 'swimming' : 'standing';
    case 'heron':
      if (act.feed > 0.3) return 'feeding';
      if (act.lift > 0.5) return 'alert';
      return act.gait > 0.3 ? (context.afloat ? 'wading' : 'walking') : 'standing';
    case 'beaver':
      if (act.feed > 0.05) return 'slapping';
      if (act.gait > 0.1) return context.afloat ? (act.extra > 0.5 ? 'towing' : 'swimming') : 'walking';
      return 'standing';
    case 'otter':
      if (act.extra > 0.5) return 'resting';
      if (act.lift > 0.5) return 'alert';
      if (act.feed > 0.2) return 'diving';
      return act.gait > 0.1 ? (context.afloat ? 'swimming' : 'walking') : 'standing';
    case 'moose':
      if (act.lift > 0.5) return 'alert';
      if (act.gait > 0.3) return context.fleeing ? 'fleeing' : context.afloat ? 'wading' : 'walking';
      return act.feed > 0.3 ? 'feeding' : 'standing';
    case 'gull':
      return act.lift > 0.5 ? 'calling' : act.gait > 0.3 ? 'walking' : 'standing';
    case 'gullYoung':
      return act.feed > 0.3 ? 'begging' : act.gait > 0.3 ? 'walking' : 'standing';
    case 'jay':
      return act.feed > 0.5 ? 'feeding' : act.gait > 0.3 ? 'walking' : 'standing';
    case 'raven':
      if (act.extra > 0.3) return 'calling';
      if (act.feed > 0.5) return 'feeding';
      return act.gait > 0.5 ? 'walking' : 'standing';
    default:
      return 'standing';
  }
}

/** The clip for a state of a kind: its own, the held one, or `idle`; null for a model with no clips (a sign). */
export function clipOf(model: string, state: AnimalState, clips: readonly string[]): { clip: string | null; held: boolean } {
  if (clips.length === 0) return { clip: null, held: false };
  const own = ANIMAL_CLIPS[model]?.[state];
  if (own && clips.includes(own)) return { clip: own, held: false };
  const held = HELD_ANIMAL_CLIPS[model]?.[state];
  if (held && clips.includes(held)) return { clip: held, held: true };
  return { clip: clips.includes('idle') ? 'idle' : clips[0], held: true };
}

/**
 * Kinds kept as their coded shape although a model exists, and why (each is in `soft-live/wanted.md` for the models).
 */
export const KEEP_CODED: Readonly<Record<string, string>> = {
  whiteRock: 'the model is a whole 12 m rock dome with the white on it; the coded sign is only the white, painted on the shore the gulls stand on, so the model would bury the colony',
};

/**
 * States whose clip carries the body's own tilt (the loon rearing or going under, the otter curled asleep, the beaver's
 * slap): the coded look tilts its shape for these, the model is drawn level and lets its clip do it.
 */
export const TILT_IN_CLIP: ReadonlySet<AnimalState> = new Set(['diving', 'stretching', 'resting', 'slapping']);

/** A moose is fleeing while it walks within this many seconds of its alert (the long walk off after the stare). */
export const FLEE_SECONDS = 120;
/** The loon's dive clip is at its deepest this far in: the dive is played up to there as the coded loon sinks. */
export const DIVE_DEEPEST = 0.67;

/** A model's box and the coded shape's, each [width, height, length]. */
export type Size3 = readonly [number, number, number];

/**
 * The scale that sets a model at its coded shape's size: by length and height together (a sign lying flat: by length
 * and width). The models were made within 20% of today's; this takes the rest out.
 */
export function animalScale(coded: Size3, model: Size3): number {
  const flat = coded[1] < 0.06;
  const a = flat ? coded[0] : coded[1];
  const b = flat ? model[0] : model[1];
  const scale = Math.sqrt((coded[2] ** 2 + a ** 2) / Math.max(1e-6, model[2] ** 2 + b ** 2));
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

/**
 * How far a model is lowered: a swimmer whose coded shape stands on its waterline (part of it under its origin) is
 * lowered by its model's waterline (the model's base is at 0, its waterline above); others stand on their base.
 */
export function waterDrop(codedMinY: number, waterline: number | null, scale: number): number {
  return codedMinY < -0.03 && waterline !== null ? waterline * scale : 0;
}

interface Kind {
  name: ModelName;
  model: Model;
  scale: number;
  drop: number;
  clips: string[];
}

interface Drawn {
  kind: Kind;
  body: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  actions: Map<string, THREE.AnimationAction>;
  clip: string | null;
  state: AnimalState;
  held: boolean;
  /** The animal's own clock at the last update: the clip moves as the animal's time does (held still when paused). */
  lastT: number;
  alertAt: number;
  shadow: boolean;
}

/** What the models drew last frame. */
export interface SoftAnimalsReport {
  /** Kinds drawn as their model, and kinds left coded (no model in this copy). */
  models: string[];
  coded: string[];
  /** Each model's scale to its coded size, and how far it is lowered to its waterline. */
  fit: Record<string, { scale: number; drop: number }>;
  drawn: number;
  triangles: number;
  /** Each drawn animal: id, state and clip (`*` after a held clip), metres from the eye. */
  list: { id: string; model: string; state: AnimalState; clip: string | null; held: boolean; distance: number; moving: boolean }[];
  milliseconds: number;
}

const matrix = new THREE.Matrix4();
const fitMatrix = new THREE.Matrix4();
const eyeAt = new THREE.Vector3();

function prepare(body: THREE.Object3D): void {
  body.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const material = mesh.material as THREE.MeshStandardMaterial;
    if (material.map) material.map.colorSpace = THREE.SRGBColorSpace;
    material.roughness = Math.max(0.6, material.roughness ?? 0.88);
    material.metalness = 0;
    material.userData.soft = true;
  });
}

/** A sign (no clips): its parts as plain meshes sharing the library's geometry and material. */
function signBody(model: Model): THREE.Object3D {
  const group = new THREE.Group();
  for (const part of model.parts) {
    const mesh = new THREE.Mesh(part.geometry, part.material);
    part.material.userData.soft = true;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

export class SoftAnimals {
  readonly holder = new THREE.Group();
  private readonly library: ModelLibrary;
  private animals: Animals | null = null;
  private readonly kinds = new Map<ModelName, Kind>();
  private readonly byPlace = new Map<object, Habit>();
  private readonly drawn = new Map<string, Drawn>();
  private eye: () => THREE.Vector3 = () => eyeAt;
  /** Metres within which a clip moves, and within which an animal casts a shadow: the setting's. */
  moveReach = 120;
  shadowReach = 60;
  private report_: SoftAnimalsReport = { models: [], coded: [], fit: {}, drawn: 0, triangles: 0, list: [], milliseconds: 0 };

  constructor(library: ModelLibrary) {
    this.library = library;
    this.holder.name = 'soft-animals';
    this.holder.matrixAutoUpdate = false;
  }

  /**
   * Take each kind that has a model out of the coded mesh and draw it here. The holder must come after the animals'
   * mesh in the scene: the coded frame (who is drawn, where, doing what) is worked out as the renderer reaches it.
   */
  attach(animals: Animals | null, eye: () => THREE.Vector3): THREE.Object3D {
    this.animals = animals;
    this.eye = eye;
    const coded: string[] = [];
    if (animals) {
      for (const habit of animals.animals) this.byPlace.set(habit.at, habit);
      for (const name of MODEL_NAMES) {
        const model = this.library.get(`animal/${name}`);
        if (!model || (model.clips.length > 0 && !model.scene) || name in KEEP_CODED) {
          coded.push(name);
          continue;
        }
        const { mesh, dispose } = animalMesh(name, 'rest');
        mesh.geometry.computeBoundingBox();
        const box = mesh.geometry.boundingBox!;
        dispose();
        const codedSize: Size3 = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z];
        // The model's size as its maker measured it (a skinned file's own geometry is in its bones' units, not metres).
        const row = this.library.table.get(`animal/${name}`)?.row as { sizeMetres?: number[]; water?: { waterline?: number } } | undefined;
        const [x0, y0, z0, x1, y1, z1] = model.box;
        const made = row?.sizeMetres?.length === 3 ? row.sizeMetres as unknown as Size3 : [x1 - x0, y1 - Math.min(0, y0), z1 - z0] as const;
        const scale = animalScale(codedSize, made);
        const waterline = row?.water?.waterline ?? null;
        this.kinds.set(name, { name, model, scale, drop: waterDrop(box.min.y, waterline, scale), clips: model.clips.map((clip) => clip.name) });
        animals.replace(name, true);
      }
    }
    this.report_.models = [...this.kinds.keys()];
    this.report_.coded = coded;
    this.report_.fit = Object.fromEntries([...this.kinds.values()].map((kind) => [kind.name, { scale: Number(kind.scale.toFixed(3)), drop: Number(kind.drop.toFixed(3)) }]));
    const update = this.holder.updateMatrixWorld.bind(this.holder);
    this.holder.updateMatrixWorld = (force?: boolean): void => {
      this.frame();
      update(force);
    };
    return this.holder;
  }

  private body(kind: Kind): Omit<Drawn, 'state' | 'held' | 'lastT' | 'alertAt' | 'shadow'> {
    if (!kind.model.scene || kind.clips.length === 0) return { kind, body: signBody(kind.model), mixer: null, actions: new Map(), clip: null };
    const body = cloneSkinned(kind.model.scene);
    prepare(body);
    const mixer = new THREE.AnimationMixer(body);
    const actions = new Map(kind.model.clips.map((clip) => [clip.name, mixer.clipAction(clip)]));
    return { kind, body, mixer, actions, clip: null };
  }

  /** Each animal the coded look would draw this frame, as its model. */
  private frame(): void {
    const animals = this.animals;
    if (!animals) return;
    const from = performance.now();
    const eye = this.eye();
    const seen = new Set<string>();
    const list: SoftAnimalsReport['list'] = [];
    let triangles = 0;
    for (const kind of this.kinds.values()) {
      for (const at of animals.placements(kind.name)) {
        const habit = this.byPlace.get(at);
        if (!habit) continue;
        seen.add(habit.id);
        let entry = this.drawn.get(habit.id);
        if (!entry) {
          entry = { ...this.body(kind), state: 'standing', held: false, lastT: habit.act.t, alertAt: -Infinity, shadow: true };
          entry.body.name = `animal:${habit.id}`;
          entry.body.matrixAutoUpdate = false;
          this.holder.add(entry.body);
          this.drawn.set(habit.id, entry);
        }
        entry.body.visible = true;
        const distance = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z);
        const moving = this.play(entry, habit, distance <= this.moveReach);
        const level = entry.clip !== null && !entry.held && TILT_IN_CLIP.has(entry.state);
        placementMatrix(level ? { ...at, pitch: 0, roll: 0 } : at, matrix);
        fitMatrix.makeScale(kind.scale, kind.scale, kind.scale).setPosition(0, -kind.drop, 0);
        entry.body.matrix.multiplyMatrices(matrix, fitMatrix);
        entry.body.matrixWorldNeedsUpdate = true;
        const shadow = distance < this.shadowReach;
        if (shadow !== entry.shadow && entry.mixer) {
          entry.body.traverse((object) => { if ((object as THREE.Mesh).isMesh) object.castShadow = shadow; });
          entry.shadow = shadow;
        }
        triangles += kind.model.triangles;
        list.push({ id: habit.id, model: kind.name, state: entry.state, clip: entry.clip, held: entry.held, distance: Math.round(distance), moving });
      }
    }
    for (const [id, entry] of this.drawn) if (!seen.has(id)) entry.body.visible = false;
    this.report_ = { ...this.report_, drawn: list.length, triangles, list, milliseconds: performance.now() - from };
  }

  /** Pick the clip for what the animal does now and move it on by the animal's own time. True when it moved. */
  private play(entry: Drawn, habit: Habit, near: boolean): boolean {
    const act = habit.act;
    const seconds = act.t - entry.lastT;
    entry.lastT = act.t;
    if (act.lift > 0.5) entry.alertAt = act.t;
    const afloat = terrainHeight(habit.at.x, habit.at.z) < -0.3;
    entry.state = animalState(entry.kind.name, act, { afloat, fleeing: act.t - entry.alertAt < FLEE_SECONDS });
    if (!entry.mixer) return false;
    const { clip, held } = clipOf(entry.kind.name, entry.state, entry.kind.clips);
    entry.held = held;
    if (!clip) return false;
    const step = seconds > 0 && seconds < 0.5 ? seconds : 0;
    if (entry.clip !== clip) {
      const next = entry.actions.get(clip)!;
      const last = entry.clip ? entry.actions.get(entry.clip) : undefined;
      next.reset().play();
      if (last && step > 0) next.crossFadeFrom(last, 0.3, false);
      else last?.stop();
      entry.clip = clip;
      // A new clip starts where its animal's own clock has it, so two of a kind never move as one.
      if (clip !== 'dive') next.time = (Math.abs(act.t) % next.getClip().duration);
      entry.mixer.update(0);
    }
    if (clip === 'dive') {
      // The dive follows the coded loon's sink: down to the deepest frame as it goes under.
      entry.actions.get('dive')!.time = Math.min(1, act.feed) * DIVE_DEEPEST;
      entry.mixer.update(0);
      return true;
    }
    if (!near || step === 0) return false;
    entry.mixer.update(step);
    return true;
  }

  report(): SoftAnimalsReport {
    return this.report_;
  }
}
