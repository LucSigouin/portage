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
 * - a station is in the ground frame: on the canoe it is fitted inside its coded piece's footprint (`stationFit`);
 * - the paddle stands with its grip's pivot where the figure's own prop has it (`grip`).
 * Every moving part's point (a hinge, the glow, the aft spar) is read from the file (`pivots`, written by the sync).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HULL_TIERS } from '../../data/index.ts';
import type { AttachmentId } from '../../data/index.ts';
import type { CanoeState, GameState } from '../../sim/index.ts';
import type { CanoeView } from '../canoe.ts';
import { sparsAlong } from '../canoe/deck-parts.ts';
import { HIDDEN_LAYER } from './dress.ts';
import type { Model, ModelLibrary, ModelPart } from './models.ts';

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

/** One model drawn: its root, and each part the soft canoe moves or shows by state (`movingPartsOf`; one with a pivot sits in a holder at that pivot, so it turns about it). */
export interface Drawn {
  id: string;
  root: THREE.Group;
  parts: Map<string, THREE.Object3D>;
  pivots: Pivots;
  triangles: number;
}

/**
 * The parts the soft canoe shows, hides or moves by the game's state, by model: each kept as its own mesh (in a holder
 * at its pivot when it has one). Every other part never moves and is merged into one mesh a material. The models
 * have more named parts (lids, winch arm, lens, doors, embers, smoke, fish, plants): the game keeps no state that
 * moves them, so they are drawn still.
 */
export function movingPartsOf(id: string): readonly string[] {
  if (id.startsWith('hull/')) return ['water'];
  switch (id) {
    case 'attachment/mast_sail': return ['sail', 'sail_furled'];
    case 'attachment/canopy': return ['cloth', 'cloth_rolled'];
    case 'attachment/rudder': return ['blade'];
    case 'attachment/lantern_mast': return ['glow'];
    case 'attachment/flag': return ['cloth'];
    case 'attachment/rain_catcher': return ['water'];
    case 'attachment/outrigger_port':
    case 'attachment/outrigger_starboard': return ['spar_aft'];
    default: return [];
  }
}

/** The rest of a model, one mesh for each material: what never moves is one draw, not one per part. Made once per model. */
const stillOf = new WeakMap<Model, { geometry: THREE.BufferGeometry; material: THREE.Material }[]>();

function stillParts(model: Model, apart: (name: string) => boolean): { geometry: THREE.BufferGeometry; material: THREE.Material }[] {
  let still = stillOf.get(model);
  if (still) return still;
  const byMaterial = new Map<string, ModelPart[]>();
  for (const part of model.parts) {
    if (apart(part.name)) continue;
    const material = part.material;
    const key = `${material.map?.uuid ?? ''}|${material.color?.getHexString() ?? ''}|${material.vertexColors}|${Object.keys(part.geometry.attributes).sort().join(',')}|${part.geometry.index ? 1 : 0}`;
    let list = byMaterial.get(key);
    if (!list) byMaterial.set(key, (list = []));
    list.push(part);
  }
  still = [];
  for (const list of byMaterial.values()) {
    const geometry = list.length === 1 ? list[0].geometry : mergeGeometries(list.map((part) => part.geometry), false);
    if (geometry) still.push({ geometry, material: list[0].material });
    else for (const part of list) still.push({ geometry: part.geometry, material: part.material });
  }
  stillOf.set(model, still);
  return still;
}

/**
 * The still part's material drawn on its outer faces only: the canoe models are closed and wound outward (the hull's
 * inside is its own skin, facing in), so their backs are never seen, and drawing them twice cost a fifth of a frame
 * up close. The moving parts keep both faces (a sail, a flag, a cloth is one sheet). One copy per material.
 */
const oneSidedOf = new WeakMap<THREE.Material, THREE.Material>();
function oneSided(material: THREE.Material): THREE.Material {
  let front = oneSidedOf.get(material);
  if (!front) {
    front = material.clone();
    front.side = THREE.FrontSide;
    oneSidedOf.set(material, front);
  }
  return front;
}

/** Build one model's meshes, sharing its geometry and materials: its moving parts apart (one with a pivot turns and lifts about it), the rest merged. */
export function drawModel(model: Model, pivots: Pivots, shadows = true, moving: readonly string[] = movingPartsOf(model.id)): Drawn {
  const root = new THREE.Group();
  root.name = `soft-canoe:${model.id}`;
  const parts = new Map<string, THREE.Object3D>();
  const apart = (name: string): boolean => moving.includes(name);
  const dress = (mesh: THREE.Mesh, name: string): THREE.Mesh => {
    mesh.name = name;
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    mesh.userData.softCanoe = true;
    return mesh;
  };
  for (const still of stillParts(model, apart)) root.add(dress(new THREE.Mesh(still.geometry, oneSided(still.material)), 'still'));
  for (const part of model.parts) {
    if (!apart(part.name)) continue;
    const mesh = dress(new THREE.Mesh(part.geometry, part.material), part.name);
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

/** A paddler's half width and a margin: a station beside the centreline keeps this far out from it. */
export const CENTRE_CLEAR = 0.25;

/**
 * A station model on the canoe, while the rules still bolt it on (DESIGN.md 11 sends the six ashore): kept in its
 * own proportions, turned a quarter when that fits the coded piece's footprint better, made as large as fits inside
 * that footprint (so it clears what the coded piece cleared), centred on it and standing on its floor. `coded` is in
 * the holder's frame; a holder off the centreline at `mountX` keeps its station out of the middle of the hull, where
 * the paddlers sit (`CENTRE_CLEAR`). Sets and returns `root`.
 */
export function stationFit(modelBox: readonly number[], codedBox: THREE.Box3, root: THREE.Object3D, mountX = 0): THREE.Object3D {
  const coded = codedBox.clone();
  if (mountX < 0) coded.max.x = Math.max(coded.min.x + 0.05, Math.min(coded.max.x, -CENTRE_CLEAR - mountX));
  if (mountX > 0) coded.min.x = Math.min(coded.max.x - 0.05, Math.max(coded.min.x, CENTRE_CLEAR - mountX));
  const modelX = Math.max(1e-6, modelBox[3] - modelBox[0]);
  const modelZ = Math.max(1e-6, modelBox[5] - modelBox[2]);
  const codedX = coded.max.x - coded.min.x;
  const codedZ = coded.max.z - coded.min.z;
  const straight = Math.min(codedX / modelX, codedZ / modelZ);
  const quarter = Math.min(codedX / modelZ, codedZ / modelX);
  const turn = quarter > straight * 1.05 ? Math.PI / 2 : 0;
  const scale = turn ? quarter : straight;
  // The model's footprint centre, turned as the root turns it (a turn about y takes x, z to x cos + z sin, z cos - x sin).
  const centreX = (modelBox[0] + modelBox[3]) / 2;
  const centreZ = (modelBox[2] + modelBox[5]) / 2;
  const turnedX = centreX * Math.cos(turn) + centreZ * Math.sin(turn);
  const turnedZ = centreZ * Math.cos(turn) - centreX * Math.sin(turn);
  root.rotation.set(0, turn, 0);
  root.scale.setScalar(scale);
  root.position.set((coded.min.x + coded.max.x) / 2 - turnedX * scale, coded.min.y - modelBox[1] * scale, (coded.min.z + coded.max.z) / 2 - turnedZ * scale);
  return root;
}

/** Hide an old-look object from every camera (its measures stay), as the dressing hides what it dresses. */
function hide(object: THREE.Object3D): void {
  object.traverse((child) => {
    if ((child as THREE.Mesh).isMesh && !child.userData.softCanoe) child.layers.set(HIDDEN_LAYER);
  });
}

/** The box of an object's meshes in `space`'s frame (the old pieces, to fit a station to). */
export function boxIn(object: THREE.Object3D, space: THREE.Object3D): THREE.Box3 {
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

/** The gunwale rails along the hull, in canoe space: for each slice of `step` metres from `start`, the rails' outer half width and top. */
export interface RailProfile {
  start: number;
  step: number;
  outer: number[];
  top: number[];
}

/** A hull model's rails as a profile, read from its `rails` part (hull frame) set at y = -draft. Pure. */
export function railProfile(rails: THREE.BufferGeometry, draft: number, step = 0.1): RailProfile {
  const position = rails.getAttribute('position');
  let low = Infinity;
  let high = -Infinity;
  for (let vertex = 0; vertex < position.count; vertex += 1) {
    low = Math.min(low, position.getZ(vertex));
    high = Math.max(high, position.getZ(vertex));
  }
  const count = Math.max(1, Math.ceil((high - low) / step) + 1);
  const outer = new Array<number>(count).fill(0);
  const top = new Array<number>(count).fill(-Infinity);
  // Every edge of every triangle, walked in half slices: a long rail has few corners along it.
  const index = rails.index;
  const corners = index ? index.count : position.count;
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const point = new THREE.Vector3();
  for (let corner = 0; corner < corners; corner += 1) {
    const first = index ? index.getX(corner) : corner;
    const next = corner % 3 === 2 ? corner - 2 : corner + 1;
    const second = index ? index.getX(next) : next;
    from.fromBufferAttribute(position, first);
    to.fromBufferAttribute(position, second);
    const steps = Math.max(1, Math.ceil(from.distanceTo(to) / (step / 2)));
    for (let along = 0; along <= steps; along += 1) {
      point.lerpVectors(from, to, along / steps);
      const slice = Math.max(0, Math.min(count - 1, Math.floor((point.z - low) / step)));
      outer[slice] = Math.max(outer[slice], Math.abs(point.x));
      top[slice] = Math.max(top[slice], point.y - draft);
    }
  }
  return { start: low, step, outer, top };
}

/** The rails at a point along the hull (the wider and higher of the slices either side); null past the ends. Pure. */
export function railAt(profile: RailProfile, z: number): { outer: number; top: number } | null {
  const at = (z - profile.start) / profile.step;
  if (at < -0.5 || at > profile.outer.length - 0.5) return null;
  const slices = [Math.floor(at - 0.5), Math.floor(at + 0.5)].filter((slice) => slice >= 0 && slice < profile.outer.length);
  return { outer: Math.max(...slices.map((slice) => profile.outer[slice])), top: Math.max(...slices.map((slice) => profile.top[slice])) };
}

/** How far inside the rails' outer edge, and under their top, the water lid lies. */
const LID_INSET = 0.04;
const LID_DROP = 0.02;

/**
 * The hull's water lid: a sheet across the hull just under the rails, drawn into depth only, after everything solid and
 * before the lake (`WATER_LID_ORDER`), so the lake is never painted inside the hull (its floor stands only 5 cm over
 * the waterline, and a wave or a heel would put the lake over it). In canoe space. Pure.
 */
export function waterLid(profile: RailProfile): THREE.BufferGeometry {
  const positions: number[] = [];
  const slices = profile.outer.map((outer, slice) => ({ z: profile.start + (slice + 0.5) * profile.step, half: outer - LID_INSET, y: profile.top[slice] - LID_DROP }))
    .filter((slice) => slice.half > 0.02 && Number.isFinite(slice.y));
  for (let at = 0; at + 1 < slices.length; at += 1) {
    const [a, b] = [slices[at], slices[at + 1]];
    positions.push(-a.half, a.y, a.z, a.half, a.y, a.z, -b.half, b.y, b.z, a.half, a.y, a.z, b.half, b.y, b.z, -b.half, b.y, b.z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

/** The lid draws among the see-through things, before the lake (the soft water's `renderOrder` is 5). */
export const WATER_LID_ORDER = 4;

/**
 * How far to roll a paddle outboard about its grip (radians, about the canoe's length; + takes the tip to +x) so it
 * crosses the gunwale's height outside the rails: the clip was made on one hull, the rails stand wider on others.
 * `grip` and `tip` are canoe space (x across, y up); `margin` is the paddle's own half width where it crosses.
 * Zero when it already clears, or when the tip is above the rails. Pure.
 */
export function outboardTilt(grip: { x: number; y: number }, tip: { x: number; y: number }, rail: { outer: number; top: number }, margin: number): number {
  const side = Math.sign(tip.x - grip.x) || Math.sign(tip.x) || 1;
  const crossing = (angle: number): number | null => {
    const dx = tip.x - grip.x;
    const dy = tip.y - grip.y;
    const turnedX = dx * Math.cos(angle) - dy * Math.sin(angle);
    const turnedY = dx * Math.sin(angle) + dy * Math.cos(angle);
    if (grip.y + turnedY >= rail.top || grip.y <= rail.top) return null;
    return grip.x + turnedX * ((rail.top - grip.y) / turnedY);
  };
  for (let step = 0; step <= 60; step += 1) {
    const angle = side * step * 0.01;
    const x = crossing(angle);
    if (x === null || side * x >= rail.outer + margin) return angle;
  }
  return side * 0.6;
}

/** The paddle model's blade (the wide part of its lower half; the grip at the top is wide too): how high it reaches from the tip, and its half width. Pure. */
export function bladeOf(model: Pick<Model, 'parts'>): { top: number; half: number } {
  const positions = model.parts.map((part) => part.geometry.getAttribute('position'));
  let length = 0;
  for (const position of positions) for (let vertex = 0; vertex < position.count; vertex += 1) length = Math.max(length, position.getY(vertex));
  let half = 0;
  for (const position of positions) for (let vertex = 0; vertex < position.count; vertex += 1) if (position.getY(vertex) < length / 2) half = Math.max(half, Math.abs(position.getX(vertex)));
  let top = 0;
  for (const position of positions) for (let vertex = 0; vertex < position.count; vertex += 1) if (position.getY(vertex) < length / 2 && Math.abs(position.getX(vertex)) > half * 0.5) top = Math.max(top, position.getY(vertex));
  return { top, half };
}

const tiltGrip = new THREE.Vector3();
const tiltTip = new THREE.Vector3();
const tiltTurn = new THREE.Matrix4();

/** A paddle's shaft is thinner than its blade by this much at the crossing, and keeps this far off the rails. */
const SHAFT_HALF = 0.025;
const RAIL_GAP = 0.015;

/**
 * Roll a paddle's matrix (canoe space, model frame: tip at the origin, grip up y) outboard about its grip, by
 * `outboardTilt` at the rails where it crosses their height. Returns the angle (0 when it clears). Pure but for `matrix`.
 */
export function clearRails(matrix: THREE.Matrix4, gripHeight: number, blade: { top: number; half: number }, profile: RailProfile): number {
  const grip = tiltGrip.set(0, gripHeight, 0).applyMatrix4(matrix);
  const tip = tiltTip.set(0, 0, 0).applyMatrix4(matrix);
  if (tip.y >= grip.y) return 0;
  const middle = railAt(profile, (grip.z + tip.z) / 2);
  if (!middle) return 0;
  const share = Math.max(0, Math.min(1, (grip.y - middle.top) / (grip.y - tip.y)));
  const rail = railAt(profile, grip.z + share * (tip.z - grip.z)) ?? middle;
  const onBlade = (1 - share) * gripHeight <= blade.top + 0.02;
  const angle = outboardTilt(grip, tip, rail, (onBlade ? blade.half : SHAFT_HALF) + RAIL_GAP);
  if (angle !== 0) {
    tiltTurn.makeTranslation(grip.x, grip.y, grip.z).multiply(new THREE.Matrix4().makeRotationZ(angle)).multiply(new THREE.Matrix4().makeTranslation(-grip.x, -grip.y, -grip.z));
    matrix.premultiply(tiltTurn);
  }
  return angle;
}

interface Paddle {
  drawn: Drawn;
  skinned: THREE.SkinnedMesh;
  bone: number;
}

/** The figure's prop: shrunk to a thousandth about this point in its chest at rest, its pivot (the grip) placed by the clip (`blender/src/figure.py`). */
const PROP_REST = new THREE.Vector3(0, 1.25, 0);
const PROP_SHRINK = 0.001;

/** The figure's prop frame for the paddle model: its grip (from the file) put where the figure's shrunk prop has its pivot. Pure. */
export function propFrameOf(grip: readonly number[], target = new THREE.Matrix4()): THREE.Matrix4 {
  return target.makeTranslation(PROP_REST.x, PROP_REST.y, PROP_REST.z)
    .multiply(new THREE.Matrix4().makeScale(PROP_SHRINK, PROP_SHRINK, PROP_SHRINK))
    .multiply(new THREE.Matrix4().makeTranslation(-grip[0], -grip[1], -grip[2]));
}

/**
 * Where the skin puts the paddle model, in the world: the mesh, its bind, the bone the clip moves and its inverse
 * bind, then the prop frame. The bones' world matrices must be current.
 */
export function paddleMatrix(skinned: THREE.SkinnedMesh, bone: number, propFrame: THREE.Matrix4, target = new THREE.Matrix4()): THREE.Matrix4 {
  return target.copy(skinned.matrixWorld).multiply(skinned.bindMatrixInverse)
    .multiply(skinned.skeleton.bones[bone].matrixWorld).multiply(skinned.skeleton.boneInverses[bone])
    .multiply(skinned.bindMatrix).multiply(propFrame);
}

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
  private readonly canoeInverse = new THREE.Matrix4();
  private readonly rails = new Map<number, RailProfile | null>();
  private readonly lidMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, transparent: true, side: THREE.DoubleSide });
  private blade: { top: number; half: number } | null = null;
  private gripHeight = 1.4;
  private carried = false;
  private tier = 0;

  constructor(library: ModelLibrary, canoe: CanoeView) {
    this.library = library;
    this.canoe = canoe;
    this.hullRoot.name = 'soft-canoe:hull';
    this.canoe.group.add(this.hullRoot);
    this.paddleRoot.name = 'soft-canoe:paddles';
    this.paddleRoot.matrixAutoUpdate = false;
    // The figure's prop frame: its pivot (the grip) from the file, shrunk about the rest point as the figure holds it.
    const grip = this.pivotsOf('item/paddle').grip ?? [0, 1.4, 0];
    this.gripHeight = grip[1];
    propFrameOf(grip, this.propFrame);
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
    this.carried = carried;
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
    this.tier = tier;
    let drawn = this.hulls.get(tier);
    if (!drawn) {
      const made = this.draw(hullIdOf(tier));
      if (!made) return;
      drawn = made;
      drawn.root.position.y = -HULL_TIERS[tier].dimensions.draft;
      const rails = this.library.get(hullIdOf(tier))?.parts.find((part) => part.name === 'rails');
      const profile = rails ? railProfile(rails.geometry, HULL_TIERS[tier].dimensions.draft) : null;
      this.rails.set(tier, profile);
      if (profile) {
        // In the hull's frame, as the profile is (canoe space lifted by the draft).
        const lid = new THREE.Mesh(waterLid(profile), this.lidMaterial);
        lid.name = 'water-lid';
        lid.position.y = HULL_TIERS[tier].dimensions.draft;
        lid.renderOrder = WATER_LID_ORDER;
        lid.userData.softCanoe = true;
        drawn.root.add(lid);
      }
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
      if ((key as string) === 'rain_catcher') { // the rain catcher stands ashore since wave B: kept until the six leave this file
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
            glow.updateWorldMatrix(true, false);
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
      const coded = boxIn(holder, holder);
      if (!coded.isEmpty()) stationFit(this.library.get(attachmentIdOf(key))!.box, coded, drawn.root, holder.position.x);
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
      // Each matrix up its own line of parents only: the canoe and the crew are not walked again for every paddle.
      skinned.updateWorldMatrix(true, false);
      skinned.skeleton.bones[bone].updateWorldMatrix(true, false);
      paddleMatrix(skinned, bone, this.propFrame, this.matrix);
      // Aboard, the paddle crosses the gunwale outside the rails of whichever hull it is on.
      const hullSpace = this.canoe.group.children[0];
      const profile = this.rails.get(this.tier) ?? null;
      if (profile && this.blade && !this.carried && root.parent === hullSpace) {
        this.canoe.group.updateWorldMatrix(true, false);
        this.matrix.premultiply(this.canoeInverse.copy(this.canoe.group.matrixWorld).invert());
        clearRails(this.matrix, this.gripHeight, this.blade, profile);
        this.matrix.premultiply(this.canoe.group.matrixWorld);
      }
      this.paddleRoot.parent?.updateWorldMatrix(true, false);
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
    const model = this.library.get('item/paddle');
    if (model && !this.blade) this.blade = bladeOf(model);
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
    this.lidMaterial.dispose();
  }
}
