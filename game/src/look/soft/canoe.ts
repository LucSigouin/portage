/**
 * The canoe in the soft look, drawn from its Blender models (`art/canoe`, shipped in `public/soft/canoe/`): the four
 * hulls, the sixteen things that ride on it, the six stations while the rules still bolt them on, and the paddle in
 * every paddler's hands. The old look keeps building, placing, turning, carrying and unshipping the canoe as it
 * always has (`look/canoe.ts`): this rides on what it builds. Its hull and pieces stay in the scene for their
 * measures (what the paddle clears, what is unshipped on a carry) but are no longer drawn (`HIDDEN_LAYER`); each
 * model sits where its coded piece sits and moves by the game's own state. It holds no rule and writes no state.
 *
 * Frames, from the models' own notes (`art/canoe/NOTES.md`, "What the game code needs"):
 * - a hull is in the hull frame (keel amidships at y 0, bow -z) and sits at y = -draft in canoe space;
 * - each of the sixteen has its origin at its mount on the reference hull, unturned: a child of the old look's mount
 *   holder, with no offset (the long hull's shifted mounts are the holder's own);
 * - a station is in the ground frame: on the canoe it is fitted to its coded piece's box (`groundFit`);
 * - the paddle stands with its grip's pivot where the figure's own prop has it (`grip`).
 * Every moving part's point (a hinge, the glow, the aft spar) is read from the file (`pivots`, written by the sync).
 */
import * as THREE from 'three';
import { HULL_TIERS } from '../../data/index.ts';
import type { AttachmentId } from '../../data/index.ts';
import type { CanoeState, GameState } from '../../sim/index.ts';
import type { CanoeView } from '../canoe.ts';
import { sparsAlong } from '../canoe/deck-parts.ts';
import { HIDDEN_LAYER } from './dress.ts';
import type { Model, ModelLibrary } from './models.ts';
import { groundFit } from './table.ts';

/** The four hulls, by tier. */
export const HULL_IDS = ['hull/leaky_canoe', 'hull/patched_canoe', 'hull/ribbed_canoe', 'hull/long_canoe'] as const;
/** The six that leave the canoe (DESIGN.md 11): while the rules still bolt one on, its station model is fitted to the coded piece. */
export const ASHORE: ReadonlySet<string> = new Set(['firebox', 'workbench', 'smoker', 'forge', 'planter', 'rain_catcher']);
/** The tier the sixteen were modelled on (data/canoe.ts `REFERENCE_HULL_TIER`): the outriggers' aft spar slides from there. */
const REFERENCE_TIER = 2;
/** The old hull space's children, as `CanoeView.tierMeshes` adds them: hull, kit, bilge, then the patched hull's mends and sheets. Later ones are the crewed kit. */
const OLD_KIT_INDEX = 1;
const oldBaseCount = (tier: number): number => (tier === 1 ? 5 : 3);

export type Pivots = Readonly<Record<string, readonly number[]>>;

/** The catalogue id a tier's hull is drawn as. */
export function hullIdOf(tier: number): string {
  return HULL_IDS[Math.max(0, Math.min(HULL_IDS.length - 1, tier))];
}

/** The catalogue id an attachment is drawn as: a station's own row while it rides on the canoe. */
export function attachmentIdOf(key: string): string {
  return `attachment/${key}`;
}

/**
 * The bilge, as the old look keeps it (`canoe.ts`): seen once the water level passes 1, never in a hull carried upside
 * down; rising from just over the floor toward the gunwale as the canoe fills, and spreading as the hull widens.
 * `floor` is the model's own water pivot (its floor), `depth` the rules' depth: returns the lift over the floor. Pure.
 */
export function bilge(waterLevel: number, depth: number, floor: number, carried: boolean): { visible: boolean; lift: number; spreadX: number; spreadZ: number } {
  const flooded = Math.max(0, Math.min(1, waterLevel / 100));
  return {
    visible: waterLevel > 1 && !carried,
    lift: 0.012 + flooded * Math.max(0, depth - floor - 0.07),
    spreadX: 1 + flooded * 0.55,
    spreadZ: 1 + flooded * 0.5,
  };
}

/** How far the outriggers' aft spar slides from where it was modelled (the reference tier's), along z. Pure. */
export function sparShift(tier: number): number {
  return sparsAlong(tier)[2] - sparsAlong(REFERENCE_TIER)[2];
}

/** The rudder blade's turn from the canoe's turning, radians a second: against the turn, eased by the caller. Pure. */
export function rudderTurn(turnRate: number): number {
  return Math.max(-0.55, Math.min(0.55, -turnRate * 0.9));
}

/**
 * Which named parts show, by the game's own state, as the old look's pieces do: the sail set or furled; the canopy
 * closed over a beached canoe and rolled afloat; nothing else hides. Pure.
 */
export function shownParts(key: string, canoe: Pick<CanoeState, 'sailRaised' | 'beached'>): Record<string, boolean> {
  if (key === 'mast_sail') return { sail: canoe.sailRaised, sail_furled: !canoe.sailRaised };
  if (key === 'canopy') return { cloth: canoe.beached, cloth_rolled: !canoe.beached };
  return {};
}

/** One model drawn: its root, and each named part (a part with a pivot sits in a holder at that pivot, so it turns about it). */
export interface Drawn {
  id: string;
  root: THREE.Group;
  parts: Map<string, THREE.Object3D>;
  pivots: Pivots;
  triangles: number;
}

/** Build one model's meshes, sharing its geometry and materials. A part with a pivot turns and lifts about it. */
export function drawModel(model: Model, pivots: Pivots, shadows = true): Drawn {
  const root = new THREE.Group();
  root.name = `soft-canoe:${model.id}`;
  const parts = new Map<string, THREE.Object3D>();
  for (const part of model.parts) {
    const mesh = new THREE.Mesh(part.geometry, part.material);
    mesh.name = part.name;
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    mesh.userData.softCanoe = true;
    const pivot = pivots[part.name];
    if (pivot && !parts.has(part.name)) {
      const holder = new THREE.Group();
      holder.name = part.name;
      holder.position.set(pivot[0], pivot[1], pivot[2]);
      holder.userData.rest = holder.position.clone();
      mesh.position.set(-pivot[0], -pivot[1], -pivot[2]);
      holder.add(mesh);
      root.add(holder);
      parts.set(part.name, holder);
    } else {
      root.add(mesh);
      if (!parts.has(part.name)) parts.set(part.name, mesh);
    }
  }
  return { id: model.id, root, parts, pivots, triangles: model.triangles };
}

/** Hide an old-look object from every camera (its measures stay), as the dressing hides what it dresses. */
function hide(object: THREE.Object3D): void {
  object.traverse((child) => {
    if ((child as THREE.Mesh).isMesh && !child.userData.softCanoe) child.layers.set(HIDDEN_LAYER);
  });
}

/** The box of an object's meshes in `space`'s frame (the old pieces, to fit a station to). */
function boxIn(object: THREE.Object3D, space: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  const toSpace = new THREE.Matrix4().copy(space.matrixWorld).invert();
  const piece = new THREE.Box3();
  object.updateMatrixWorld(true);
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.softCanoe) return;
    mesh.geometry.computeBoundingBox();
    if (mesh.geometry.boundingBox) box.union(piece.copy(mesh.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(toSpace, mesh.matrixWorld)));
  });
  return box;
}

interface Paddle {
  drawn: Drawn;
  skinned: THREE.SkinnedMesh;
  bone: number;
}

/** The figure's prop: shrunk to a thousandth about this point in its chest at rest, its pivot (the grip) placed by the clip (`blender/src/figure.py`). */
const PROP_REST = new THREE.Vector3(0, 1.25, 0);
const PROP_SHRINK = 0.001;

export interface SoftCanoeReport {
  hull: string | null;
  /** The canoe's things drawn as models, by attachment id, and any drawn in the old shape (no model). */
  things: string[];
  oldShapes: string[];
  paddles: number;
  triangles: number;
  lantern: [number, number, number] | null;
}

export class SoftCanoe {
  private readonly library: ModelLibrary;
  private readonly canoe: CanoeView;
  /** In canoe space (a child of the old look's canoe group): goes wherever the canoe goes, over on a carry too. */
  private readonly hullRoot = new THREE.Group();
  private readonly hulls = new Map<number, Drawn>();
  private hullShown: Drawn | null = null;
  private readonly seenTiers = new Map<THREE.Object3D, number>();
  private readonly seenCounts = new Map<THREE.Object3D, number>();
  private readonly things = new Map<THREE.Object3D, { key: string; drawn: Drawn | null }>();
  private readonly paddles = new Map<THREE.Object3D, Paddle | null>();
  private readonly paddleRoot = new THREE.Group();
  private readonly glowLit: Map<THREE.Material, THREE.MeshStandardMaterial> = new Map();
  private lastHeading: number | null = null;
  private steer = 0;
  private lanternAt: [number, number, number] | null = null;
  private readonly point = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly propFrame = new THREE.Matrix4();
  private readonly parentInverse = new THREE.Matrix4();

  constructor(library: ModelLibrary, canoe: CanoeView) {
    this.library = library;
    this.canoe = canoe;
    this.hullRoot.name = 'soft-canoe:hull';
    this.canoe.group.add(this.hullRoot);
    this.paddleRoot.name = 'soft-canoe:paddles';
    this.paddleRoot.matrixAutoUpdate = false;
    // The figure's prop frame: its pivot (the grip) from the file, shrunk about the rest point as the figure holds it.
    const grip = this.pivotsOf('item/paddle').grip ?? [0, 1.4, 0];
    this.propFrame.makeTranslation(PROP_REST.x, PROP_REST.y, PROP_REST.z)
      .multiply(new THREE.Matrix4().makeScale(PROP_SHRINK, PROP_SHRINK, PROP_SHRINK))
      .multiply(new THREE.Matrix4().makeTranslation(-grip[0], -grip[1], -grip[2]));
  }

  /** The group the paddles ride in: add it to the scene (their matrices are worked out in the world). */
  get paddleGroup(): THREE.Object3D {
    return this.paddleRoot;
  }

  private pivotsOf(id: string): Pivots {
    const row = this.library.table.get(id)?.row as { pivots?: Pivots } | undefined;
    return row?.pivots ?? {};
  }

  private draw(id: string): Drawn | null {
    const model = this.library.get(id);
    return model ? drawModel(model, this.pivotsOf(id)) : null;
  }

  /** After the old look has moved the canoe and its crew this frame (`CanoeView.sync`, `SoftFigures.syncCrew`). */
  sync(state: GameState, seconds: number, time: number): void {
    const canoe = state.canoe;
    const [hullSpace, attachments] = this.canoe.group.children;
    const carried = canoe.portagedBy.length > 0;
    this.syncHull(canoe, hullSpace, carried);
    this.syncThings(canoe, attachments, seconds, time);
    this.syncPaddles();
  }

  private syncHull(canoe: CanoeState, hullSpace: THREE.Object3D | undefined, carried: boolean): void {
    // The old tiers: hull, bilge, mends and sheets hidden; the paddler's kit (and the kit shoved up for a kneeler) kept.
    for (const group of hullSpace?.children ?? []) {
      if (!this.seenTiers.has(group)) this.seenTiers.set(group, canoe.hullTier);
      if (this.seenCounts.get(group) === group.children.length) continue;
      this.seenCounts.set(group, group.children.length);
      const base = oldBaseCount(this.seenTiers.get(group)!);
      group.children.forEach((child, index) => {
        if (index !== OLD_KIT_INDEX && index < base) hide(child);
      });
    }
    const tier = canoe.hullTier;
    let drawn = this.hulls.get(tier);
    if (!drawn) {
      const made = this.draw(hullIdOf(tier));
      if (!made) return;
      drawn = made;
      drawn.root.position.y = -HULL_TIERS[tier].dimensions.draft;
      this.hulls.set(tier, drawn);
      this.hullRoot.add(drawn.root);
    }
    if (this.hullShown !== drawn) {
      for (const other of this.hulls.values()) other.root.visible = other === drawn;
      this.hullShown = drawn;
    }
    const water = drawn.parts.get('water');
    if (water) {
      const floor = drawn.pivots.water?.[1] ?? HULL_TIERS[tier].dimensions.draft + 0.05;
      const level = bilge(canoe.waterLevel, HULL_TIERS[tier].dimensions.depth, floor, carried);
      water.visible = level.visible;
      const rest = water.userData.rest as THREE.Vector3 | undefined;
      if (rest) water.position.set(rest.x, rest.y + level.lift, rest.z);
      water.scale.set(level.spreadX, 1, level.spreadZ);
    }
  }

  private syncThings(canoe: CanoeState, attachments: THREE.Object3D | undefined, seconds: number, time: number): void {
    const holders = attachments?.children ?? [];
    for (const holder of [...this.things.keys()]) if (!holders.includes(holder)) this.things.delete(holder);
    // The steering, read from the canoe's turning: the blade eases toward it.
    if (seconds > 0 && this.lastHeading !== null) {
      let turn = canoe.heading - this.lastHeading;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      this.steer += (rudderTurn(turn / seconds) - this.steer) * Math.min(1, seconds * 4);
    }
    this.lastHeading = canoe.heading;
    this.lanternAt = null;
    holders.forEach((holder, index) => {
      const key = canoe.attachments[index] as AttachmentId | undefined;
      if (!key) return;
      let entry = this.things.get(holder);
      if (!entry || entry.key !== key) {
        entry = { key, drawn: this.placeThing(holder, key, canoe.hullTier) };
        this.things.set(holder, entry);
      }
      const drawn = entry.drawn;
      if (!drawn) return;
      for (const [name, show] of Object.entries(shownParts(key, canoe))) {
        const part = drawn.parts.get(name);
        if (part) part.visible = show;
      }
      if (key === 'rudder') drawn.parts.get('blade')?.rotation.set(0, this.steer, 0);
      if (key === 'flag') drawn.parts.get('cloth')?.rotation.set(0, 0.18 * Math.sin(time * 1.9) + 0.06 * Math.sin(time * 4.3), 0);
      if (key === 'rain_catcher') {
        const water = drawn.parts.get('water');
        if (water) {
          const share = Math.max(0, Math.min(1, canoe.rainProgress));
          water.visible = share > 0.02;
          water.scale.y = Math.max(0.02, share);
        }
      }
      if (key === 'lantern_mast') {
        const glow = drawn.parts.get('glow');
        if (glow) {
          this.lightGlow(glow, canoe.lanternLit);
          if (holder.visible) {
            glow.updateMatrixWorld(true);
            this.lanternAt = glow.getWorldPosition(this.point).toArray() as [number, number, number];
          }
        }
      }
    });
  }

  /** The glow's lamp glass, warm and bright when the lantern is lit, as the old look swaps its lit and dark lamp. */
  private lightGlow(glow: THREE.Object3D, lit: boolean): void {
    glow.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      const base = (mesh.userData.baseMaterial ??= mesh.material) as THREE.MeshStandardMaterial;
      let bright = this.glowLit.get(base);
      if (!bright) {
        bright = base.clone();
        bright.emissive = new THREE.Color(0xffa64a);
        bright.emissiveIntensity = 1.6;
        bright.emissiveMap = base.map;
        this.glowLit.set(base, bright);
      }
      mesh.material = lit ? bright : base;
    });
  }

  /** A new holder from the old look: its coded piece hidden, the model put in its place. */
  private placeThing(holder: THREE.Object3D, key: string, tier: number): Drawn | null {
    const drawn = this.draw(attachmentIdOf(key));
    if (!drawn) return null;
    if (ASHORE.has(key)) {
      // A station is modelled to stand on the ground: on the canoe it takes its coded piece's place and size.
      const model = this.library.get(attachmentIdOf(key))!;
      const coded = boxIn(holder, holder);
      if (!coded.isEmpty()) {
        const fit = groundFit(model.box, [...coded.min.toArray(), ...coded.max.toArray()]);
        drawn.root.scale.set(...fit.scale);
        drawn.root.position.set(fit.shift[0], coded.min.y - model.box[1] * fit.scale[1], fit.shift[2]);
      }
    }
    if (key === 'outrigger_port' || key === 'outrigger_starboard') {
      const spar = drawn.parts.get('spar_aft');
      if (spar) spar.position.z += sparShift(tier);
    }
    hide(holder);
    holder.add(drawn.root);
    return drawn;
  }

  /** Each paddler's paddle: the model in the figure's hands, where the clip puts the figure's own prop (hidden). */
  private syncPaddles(): void {
    const roots = this.canoe.figures().map((report) => this.canoe.figureOf(report.id)).filter((root): root is THREE.Object3D => root !== null);
    for (const root of [...this.paddles.keys()]) {
      if (!roots.includes(root)) {
        const gone = this.paddles.get(root);
        if (gone) this.paddleRoot.remove(gone.drawn.root);
        this.paddles.delete(root);
      }
    }
    for (const root of roots) {
      let paddle = this.paddles.get(root) ?? null;
      if (!paddle) {
        paddle = this.makePaddle(root);
        this.paddles.set(root, paddle);
        if (!paddle) continue;
      }
      const { skinned, bone, drawn } = paddle;
      const shown = root.visible && skinned.parent !== null && this.visibleUp(root);
      drawn.root.visible = shown;
      if (!shown) continue;
      skinned.updateMatrixWorld(true);
      skinned.skeleton.bones[bone].updateMatrixWorld(true);
      // Where the skin puts a point of the prop at rest: the mesh, its bind, the bone and its inverse bind.
      this.matrix.copy(skinned.matrixWorld).multiply(skinned.bindMatrixInverse)
        .multiply(skinned.skeleton.bones[bone].matrixWorld).multiply(skinned.skeleton.boneInverses[bone])
        .multiply(skinned.bindMatrix).multiply(this.propFrame);
      this.paddleRoot.parent?.updateMatrixWorld();
      if (this.paddleRoot.parent) this.matrix.premultiply(this.parentInverse.copy(this.paddleRoot.parent.matrixWorld).invert());
      drawn.root.matrix.copy(this.matrix);
      drawn.root.matrixWorldNeedsUpdate = true;
    }
  }

  private visibleUp(object: THREE.Object3D): boolean {
    for (let at: THREE.Object3D | null = object; at; at = at.parent) if (!at.visible) return false;
    return true;
  }

  /** The paddle for a figure the soft figures have dressed (its model holds `prop_paddle`); null until it is dressed. */
  private makePaddle(root: THREE.Object3D): Paddle | null {
    let skinned: THREE.SkinnedMesh | null = null;
    root.traverse((child) => {
      if (!skinned && (child as THREE.SkinnedMesh).isSkinnedMesh && /^prop_?paddle/i.test(child.name)) skinned = child as THREE.SkinnedMesh;
    });
    const found = skinned as THREE.SkinnedMesh | null;
    if (!found) return null;
    const bone = found.skeleton.bones.findIndex((each) => each.name.replace(/[^a-z]/gi, '').toLowerCase() === 'proppaddle');
    const drawn = this.draw('item/paddle');
    if (bone < 0 || !drawn) return null;
    found.layers.set(HIDDEN_LAYER);
    drawn.root.matrixAutoUpdate = false;
    this.paddleRoot.add(drawn.root);
    return { drawn, skinned: found, bone };
  }

  /** The lamps the look lights the night with: the lantern's from its model's glow, the rest as the old look has them. */
  lights(old: { lantern: [number, number, number] | null; firebox: [number, number, number] | null }): { lantern: [number, number, number] | null; firebox: [number, number, number] | null } {
    return { lantern: old.lantern ? (this.lanternAt ?? old.lantern) : null, firebox: old.firebox };
  }

  report(): SoftCanoeReport {
    const things: string[] = [];
    const oldShapes: string[] = [];
    let triangles = this.hullShown?.root.visible ? this.hullShown.triangles : 0;
    for (const { key, drawn } of this.things.values()) {
      if (drawn) {
        things.push(key);
        triangles += drawn.triangles;
      } else oldShapes.push(key);
    }
    const paddles = [...this.paddles.values()].filter((paddle) => paddle?.drawn.root.visible).length;
    return { hull: this.hullShown?.id ?? null, things: things.sort(), oldShapes: oldShapes.sort(), paddles, triangles, lantern: this.lanternAt };
  }

  dispose(): void {
    this.hullRoot.removeFromParent();
    this.paddleRoot.removeFromParent();
    for (const material of this.glowLit.values()) material.dispose();
  }
}
