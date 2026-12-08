/**
 * People as their Blender figures, moving by the game's own states. The old look keeps placing, turning and seating
 * every crew figure (`canoe.ts`) and every survivor; here the model rides on that figure's root, its coded parts are
 * no longer drawn, and its clip is picked from what the old look says the figure is doing (`figures()`):
 * aboard, paddling, bailing or sitting; ashore, walking, carrying the canoe, swinging a tool or standing.
 * A state with no clip of its own holds the nearest (`MISSING_CLIPS`). The models' props (paddle, axe, bundle) are
 * part of the clips, and ride shrunk inside the body when unused: they are never culled (`frustumCulled = false`).
 */
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CHARACTER_IDS } from '../../data/cast.ts';
import type { CharacterId } from '../../data/cast.ts';
import type { FigureReport } from '../canoe.ts';
import { HIDDEN_LAYER } from './dress.ts';
import type { Model, ModelLibrary } from './models.ts';

export type Clip = 'idle' | 'walk' | 'paddle' | 'carry' | 'portage' | 'chop' | 'gather' | 'work' | 'sit';

/** States the game draws that have no clip of their own, and the clip held for each. */
export const MISSING_CLIPS: Readonly<Record<string, Clip>> = {
  asleep: 'sit', bailing: 'work', jumping: 'walk', running: 'walk', swimming: 'walk', 'seated at rest': 'sit',
};

/** What a figure is doing, as the old look draws it, to the clip that shows it. Pure. */
export function clipFor(report: Pick<FigureReport, 'seat' | 'paddling' | 'bailing' | 'asleep' | 'walking' | 'carrying' | 'holding'>, exerting = false): Clip {
  if (report.seat !== null) {
    if (report.asleep > 0.5) return MISSING_CLIPS.asleep;
    if (report.paddling > 0.3) return 'paddle';
    if (report.bailing > 0.3) return MISSING_CLIPS.bailing;
    return 'sit';
  }
  if (report.carrying) return 'portage';
  if (report.asleep > 0.5) return MISSING_CLIPS.asleep;
  if (report.walking > 0.2) return 'walk';
  if (exerting) return report.holding === 'hatchet' || report.holding === 'saw' ? 'chop' : 'gather';
  return 'idle';
}

/** The catalogue id a cast member is drawn as: the four people are `crew/player-1` to `-4`, in the cast's order. */
export function crewIdOf(character: CharacterId): string {
  return `crew/player-${Math.max(0, CHARACTER_IDS.indexOf(character)) + 1}`;
}

interface Dressed {
  root: THREE.Object3D;
  model: Model;
  body: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  clip: string;
  id: string;
  /** The model's right hand, and a soft copy of each coded tool the old look has put in the figure's hand. */
  hand: THREE.Object3D | null;
  tools: Map<THREE.Object3D, THREE.Mesh>;
  /** The right arm's bones, posed for the carry while the clip would let them hang; the last pose set, so it is never set twice on one the clip did not write. */
  arm: { upper: THREE.Object3D; fore: THREE.Object3D; set: THREE.Quaternion[] } | null;
}

/**
 * The carry with a tool in hand, in the figure's own frame (it faces +z, its right side is -x): the upper arm hangs a
 * little forward, the forearm points ahead and a little down across the body, so the tool rides ahead of the hip.
 * `swing` is the share of the clip's own upper-arm swing kept in the walk.
 */
export const CARRY = {
  upper: new THREE.Vector3(-0.06, -0.95, 0.28).normalize(),
  fore: new THREE.Vector3(0.2, -0.32, 1).normalize(),
  swing: 0.35,
} as const;
/** Clips whose right arm hangs: a tool held in them is carried ahead instead. */
export const HANGING_CLIPS: ReadonlySet<string> = new Set(['idle', 'walk']);

const boneAt = new THREE.Vector3();
const childAt = new THREE.Vector3();
const want = new THREE.Vector3();
const turn = new THREE.Quaternion();
const worldTurn = new THREE.Quaternion();
const parentTurn = new THREE.Quaternion();
const rootTurn = new THREE.Quaternion();

/** Turn `bone` the least way so the line from it to `child` points along `direction` (world, unit). */
function aim(bone: THREE.Object3D, child: THREE.Object3D, direction: THREE.Vector3): void {
  bone.getWorldPosition(boneAt);
  child.getWorldPosition(childAt);
  turn.setFromUnitVectors(childAt.sub(boneAt).normalize(), direction);
  bone.getWorldQuaternion(worldTurn).premultiply(turn);
  if (bone.parent) bone.parent.getWorldQuaternion(parentTurn);
  else parentTurn.identity();
  bone.quaternion.copy(parentTurn.invert().multiply(worldTurn));
  bone.updateMatrixWorld(true);
}

/**
 * Pose the right arm for the carry (`CARRY`) over what the clip set: the upper arm, then the forearm, aimed in the
 * figure's frame (`root`). `swing` keeps that share of the clip's own upper-arm direction (the walk's swing).
 */
export function carryArm(root: THREE.Object3D, upper: THREE.Object3D, fore: THREE.Object3D, hand: THREE.Object3D, swing = 0): void {
  root.updateMatrixWorld(true);
  root.getWorldQuaternion(rootTurn);
  upper.getWorldPosition(boneAt);
  fore.getWorldPosition(childAt);
  const clipDirection = childAt.sub(boneAt).normalize();
  want.copy(CARRY.upper).applyQuaternion(rootTurn).lerp(clipDirection, swing).normalize();
  aim(upper, fore, want);
  want.copy(CARRY.fore).applyQuaternion(rootTurn);
  aim(fore, hand, want);
}

/** Turn a figure's coded parts off and put the model on in their place. */
function hideCoded(root: THREE.Object3D, keep: THREE.Object3D): void {
  root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh && !isInside(object, keep) && !object.name.startsWith('soft-tool:')) object.layers.set(HIDDEN_LAYER);
  });
}

const handAt = new THREE.Vector3();

function isInside(object: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  for (let parent: THREE.Object3D | null = object; parent; parent = parent.parent) if (parent === ancestor) return true;
  return false;
}

function wear(model: Model): { body: THREE.Object3D; mixer: THREE.AnimationMixer; actions: Map<string, THREE.AnimationAction> } {
  const body = cloneSkinned(model.scene!);
  body.name = `figure:${model.id}`;
  // The models face -z; the game's figures face +z in their own frame.
  body.rotation.y = Math.PI;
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
  const mixer = new THREE.AnimationMixer(body);
  const actions = new Map(model.clips.map((clip) => [clip.name, mixer.clipAction(clip)]));
  return { body, mixer, actions };
}

/** The crew and the survivors as their figures. */
export class SoftFigures {
  private readonly dressed = new Map<THREE.Object3D, Dressed>();
  private readonly library: ModelLibrary;
  /** The clip each crew figure showed at the last sync, by player id: for the probe. */
  readonly shown = new Map<number, string>();

  constructor(library: ModelLibrary) {
    this.library = library;
  }

  private dress(root: THREE.Object3D, id: string): Dressed | null {
    const known = this.dressed.get(root);
    if (known && known.id === id) return known;
    if (known) {
      known.root.remove(known.body);
      this.dressed.delete(root);
    }
    const model = this.library.get(id) ?? this.library.get('crew/player-1');
    if (!model?.scene || model.clips.length === 0) return null;
    const { body, mixer, actions } = wear(model);
    root.add(body);
    hideCoded(root, body);
    const hand = body.getObjectByName('handR') ?? body.getObjectByName('hand.R') ?? null;
    const upper = body.getObjectByName('upper_armR') ?? body.getObjectByName('upper_arm.R');
    const fore = body.getObjectByName('forearmR') ?? body.getObjectByName('forearm.R');
    const entry: Dressed = { root, model, body, mixer, actions, clip: '', id, hand, tools: new Map(), arm: upper && fore ? { upper, fore, set: [] } : null };
    this.dressed.set(root, entry);
    return entry;
  }

  private play(entry: Dressed, clip: string, seconds: number, speed = 1): void {
    const name = entry.actions.has(clip) ? clip : entry.actions.has('idle') ? 'idle' : [...entry.actions.keys()][0];
    if (entry.clip !== name) {
      const next = entry.actions.get(name)!;
      const last = entry.actions.get(entry.clip);
      next.reset().play();
      // A held picture (paused, a jump) changes at once: a fade only moves while time does.
      if (last && seconds > 0) next.crossFadeFrom(last, 0.25, false);
      else last?.stop();
      entry.clip = name;
    }
    entry.actions.get(name)!.timeScale = speed;
    entry.mixer.update(seconds);
  }

  /** Each crew figure the old look shows: `root` is its figure's root, `report` what it is drawn doing. */
  syncCrew(figures: readonly FigureReport[], rootOf: (id: number) => THREE.Object3D | null, exerting: (id: number) => boolean, seconds: number): void {
    this.shown.clear();
    for (const report of figures) {
      const root = rootOf(report.id);
      if (!root) continue;
      const entry = this.dress(root, crewIdOf(report.character));
      if (!entry) continue;
      // The old look's figure can gain parts (a tool picked, a paddle): they are hidden as they come.
      hideCoded(root, entry.body);
      const clip = clipFor(report, exerting(report.id));
      this.play(entry, clip, seconds, clip === 'walk' ? Math.max(0.6, Math.min(1.8, report.walking * 1.4)) : 1);
      this.holdTools(entry);
      this.shown.set(report.id, entry.clip);
    }
  }

  /**
   * The tool in hand (`look/hand-tools.ts`): the old look puts its coded tool at the coded fist, which is hidden. A copy
   * of it is drawn in the model's right hand instead, turned as the old look turns it, shown while the old one is.
   */
  private holdTools(entry: Dressed): void {
    if (!entry.hand) return;
    const holding = [...entry.root.children].some((child) => child.name.startsWith('tool:') && child.visible);
    if (entry.arm) {
      const { upper, fore, set } = entry.arm;
      // The clip writes the arm each frame; where it did not (the same pose as last set), it is not posed again.
      const written = set.length === 0 || !upper.quaternion.equals(set[0]) || !fore.quaternion.equals(set[1]);
      if (holding && HANGING_CLIPS.has(entry.clip) && written) {
        carryArm(entry.root, upper, fore, entry.hand, entry.clip === 'walk' ? CARRY.swing : 0);
        entry.arm.set = [upper.quaternion.clone(), fore.quaternion.clone()];
      }
    }
    entry.root.updateMatrixWorld(true);
    for (const child of entry.root.children) {
      if (!child.name.startsWith('tool:') || !(child as THREE.Mesh).isMesh) continue;
      const coded = child as THREE.Mesh;
      let copy = entry.tools.get(coded);
      if (!copy) {
        copy = new THREE.Mesh(coded.geometry, coded.material);
        copy.name = `soft-${coded.name}`;
        copy.frustumCulled = false;
        copy.castShadow = true;
        entry.root.add(copy);
        entry.tools.set(coded, copy);
      }
      copy.visible = coded.visible;
      if (!coded.visible) continue;
      copy.position.copy(entry.root.worldToLocal(entry.hand.getWorldPosition(handAt)));
      copy.quaternion.copy(coded.quaternion);
      copy.scale.copy(coded.scale);
    }
  }

  /** The survivors, standing at their spots: each in its own model if one landed, idle. */
  syncSurvivors(survivors: readonly THREE.Object3D[], seconds: number): void {
    for (const root of survivors) {
      const id = `crew/${String(root.userData.npcId ?? '')}`;
      if (!this.library.get(id)) continue;
      const entry = this.dress(root, id);
      if (entry && root.visible) this.play(entry, 'idle', seconds);
    }
  }

  /** How many figures wear a model, and which clips are shown. */
  report(): { dressed: number; clips: Record<string, string>; missing: Record<string, string> } {
    return { dressed: this.dressed.size, clips: Object.fromEntries([...this.shown].map(([id, clip]) => [String(id), clip])), missing: { ...MISSING_CLIPS } };
  }
}
