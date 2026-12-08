/**
 * Camp things on the ground (wave B, `sim/placed.ts`): the firebox, workbench, smoker, forge, planter and rain catcher
 * the crew set down, and the ghost of one being placed.
 *
 * - Each stands where the rules say, on the ground, turned by `-turn` about the up axis (the footprint's own turn,
 *   `footprintPoints`), sized to its footprint: what you walk into is what you see.
 * - Today's look draws the workbench, smoker, forge and planter with the canoe's own drawings of them (`canoe/*-parts.ts`),
 *   which stood on a deck at the mount's height; the firebox and the rain catcher, whose canoe drawings hang off the
 *   hull, get a drawing of their own for the ground here.
 * - Another look hands its own maker to `PlacedThings` (`look/soft/stations.ts`: a model by `station/<id>` where there
 *   is one). The ghost is a see-through copy, pale where the thing may stand and red where the rules refuse it.
 */
import * as THREE from 'three';
import { PLACEABLES } from '../data/index.ts';
import type { PlaceableId } from '../data/index.ts';
import type { FrameInfo } from '../client/contracts.ts';
import type { GameState, PlacedThing } from '../sim/index.ts';
import { terrainHeight } from '../sim/index.ts';
import { KIND } from './b2/detail.js';
import { Builder } from './b2/geo.js';
import { PAL } from './b2/palette.js';
import { forgePart, planterPart, smokerPart, workbenchPart } from './canoe/deck-parts.ts';
import { CANVAS_LIGHT, EMBER, IRON, SOOT, WATER } from './canoe/kit.ts';
import type { AttachmentContext } from './canoe/kit.ts';

/** Makes the drawing of one camp thing, standing on y = 0 with its middle at the origin, any size: it is fitted after. */
export type StationMaker = (kind: PlaceableId) => THREE.Object3D;

/** Share of the footprint the drawing fills: a hair inside, so it never shows over the edge a walker stops at. */
export const FOOTPRINT_FILL = 0.92;
/** The ghost's colours: pale where it may stand, red where it may not. */
export const GHOST_OK = '#f3ecd6';
export const GHOST_REFUSED = '#d0482f';

/** A deck piece drawn at the origin: the canoe drawings place themselves by their mount, so the mount is the origin. */
const atOrigin = (part: (context: AttachmentContext) => { object: THREE.Object3D }): THREE.Object3D =>
  part({ hullTier: 1, shape: null as never, halfBeam: 0.5, gunwaleY: 0, mount: [0, 0, 0] }).object;

/** The firebox on the ground: an iron box on a ring of stones, its grate glowing, a pot hook over it. */
function groundFirebox(): THREE.Object3D {
  const b = new Builder(207);
  for (let stone = 0; stone < 9; stone += 1) {
    const angle = (stone / 9) * Math.PI * 2;
    b.box(0.2, 0.12, 0.16, stone % 2 ? PAL.granite : PAL.graniteDark, { pos: [Math.cos(angle) * 0.42, 0.06, Math.sin(angle) * 0.42], rot: [0, -angle, 0], kind: KIND.STONE });
  }
  b.box(0.5, 0.26, 0.4, IRON, { pos: [0, 0.2, 0], kind: KIND.METAL });
  b.box(0.42, 0.02, 0.32, EMBER, { pos: [0, 0.335, 0], kind: KIND.PLAIN });
  for (const bar of [-0.12, 0, 0.12]) b.box(0.46, 0.02, 0.02, SOOT, { pos: [0, 0.35, bar], kind: KIND.METAL });
  b.beam([-0.3, 0.05, 0], [-0.3, 0.75, 0], 0.016, SOOT, { kind: KIND.METAL }, 5);
  b.beam([0.3, 0.05, 0], [0.3, 0.75, 0], 0.016, SOOT, { kind: KIND.METAL }, 5);
  b.beam([-0.3, 0.75, 0], [0.3, 0.75, 0], 0.014, SOOT, { kind: KIND.METAL }, 5);
  b.cyl(0.11, 0.09, 0.14, SOOT, { pos: [0, 0.55, 0], kind: KIND.METAL }, 10);
  return b.mesh();
}

/** The rain catcher on the ground: a canvas funnel on four poles over a pail. */
function groundRainCatcher(): THREE.Object3D {
  const b = new Builder(211);
  for (const [x, z] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]] as const) {
    b.beam([x, 0, z], [x * 0.9, 1.02, z * 0.9], 0.022, PAL.wood, {}, 5);
  }
  b.cyl(0.46, 0.1, 0.3, CANVAS_LIGHT, { pos: [0, 0.88, 0], kind: KIND.CLOTH }, 12);
  b.beam([0, 0.73, 0], [0, 0.32, 0], 0.02, CANVAS_LIGHT, { kind: KIND.CLOTH }, 5);
  b.cyl(0.17, 0.14, 0.3, PAL.tin, { pos: [0, 0.15, 0], kind: KIND.METAL }, 12);
  b.cyl(0.16, 0.16, 0.01, WATER, { pos: [0, 0.27, 0], kind: KIND.PLAIN }, 12);
  return b.mesh();
}

/** Today's look: the canoe's drawings where they suit the ground, the firebox and rain catcher drawn for it here. */
export const codedStation: StationMaker = (kind) => {
  switch (kind) {
    case 'firebox': return groundFirebox();
    case 'rain_catcher': return groundRainCatcher();
    case 'workbench': return atOrigin(workbenchPart);
    case 'smoker': return atOrigin(smokerPart);
    case 'forge': return atOrigin(forgePart);
    case 'planter': return atOrigin(planterPart);
  }
};

/**
 * A drawing fitted to its footprint: its long side along the footprint's long side (turned a quarter if not), its
 * middle on the origin, its foot on y = 0, and as large as fits `FOOTPRINT_FILL` of the footprint.
 */
export function fitToFootprint(kind: PlaceableId, drawing: THREE.Object3D): THREE.Group {
  const { width, depth } = PLACEABLES[kind].size;
  const turned = new THREE.Group();
  turned.add(drawing);
  let box = new THREE.Box3().setFromObject(drawing);
  const drawnWide = box.max.x - box.min.x >= box.max.z - box.min.z;
  if (drawnWide !== width >= depth && Math.abs(width - depth) > 1e-6) {
    drawing.rotation.y += Math.PI / 2;
    drawing.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(drawing);
  }
  const size = box.getSize(new THREE.Vector3());
  const scale = Math.min((width * FOOTPRINT_FILL) / Math.max(size.x, 1e-3), (depth * FOOTPRINT_FILL) / Math.max(size.z, 1e-3));
  const centre = box.getCenter(new THREE.Vector3());
  drawing.position.set(-centre.x, -box.min.y, -centre.z);
  turned.scale.setScalar(scale);
  const fitted = new THREE.Group();
  fitted.add(turned);
  fitted.name = `station_${kind}`;
  return fitted;
}

/** A see-through copy for the ghost: every mesh in one flat colour, never in the shadow pass, left alone by other looks. */
function ghostOf(object: THREE.Object3D, material: THREE.Material): THREE.Object3D {
  const copy = object.clone(true);
  copy.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = material;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 3;
  });
  return copy;
}

/** Where a thing stands in the world: on the ground at its spot, never under the still water. */
export function standAt(object: THREE.Object3D, x: number, z: number, turn: number): void {
  object.position.set(x, Math.max(0, terrainHeight(x, z)), z);
  object.rotation.set(0, -turn, 0);
}

/** The camp things set down, and the ghost of one being placed, kept in step with the rules each frame. */
export class PlacedThings {
  readonly group = new THREE.Group();
  private maker: StationMaker;
  private readonly drawn = new Map<number, { kind: PlaceableId; object: THREE.Object3D }>();
  private readonly fitted = new Map<PlaceableId, THREE.Group>();
  private ghost: { kind: PlaceableId; object: THREE.Object3D } | null = null;
  private readonly ghostMaterial = Object.assign(
    new THREE.MeshBasicMaterial({ color: GHOST_OK, transparent: true, opacity: 0.45, depthWrite: false }),
    { name: 'station-ghost', userData: { softKept: true } },
  );

  constructor(maker: StationMaker = codedStation) {
    this.maker = maker;
    this.group.name = 'placed_things';
  }

  /** Another look's maker: everything drawn so far is drawn again with it. */
  setMaker(maker: StationMaker): void {
    this.maker = maker;
    this.fitted.clear();
    for (const { object } of this.drawn.values()) this.group.remove(object);
    this.drawn.clear();
    if (this.ghost) this.group.remove(this.ghost.object);
    this.ghost = null;
  }

  /** One drawing of a kind, fitted once and copied for each thing of that kind. */
  private drawing(kind: PlaceableId): THREE.Object3D {
    let fitted = this.fitted.get(kind);
    if (!fitted) {
      fitted = fitToFootprint(kind, this.maker(kind));
      this.fitted.set(kind, fitted);
    }
    return fitted.clone(true);
  }

  sync(state: GameState, ghost: FrameInfo['placingGhost'] = null): void {
    const things: readonly PlacedThing[] = state.placed ?? [];
    const seen = new Set<number>();
    for (const thing of things) {
      seen.add(thing.id);
      let entry = this.drawn.get(thing.id);
      if (entry && entry.kind !== thing.kind) {
        this.group.remove(entry.object);
        entry = undefined;
      }
      if (!entry) {
        entry = { kind: thing.kind, object: this.drawing(thing.kind) };
        entry.object.userData.placedId = thing.id;
        this.drawn.set(thing.id, entry);
        this.group.add(entry.object);
      }
      standAt(entry.object, thing.x, thing.z, thing.turn);
    }
    for (const [id, entry] of this.drawn) {
      if (seen.has(id)) continue;
      this.group.remove(entry.object);
      this.drawn.delete(id);
    }
    this.syncGhost(ghost ?? null);
  }

  private syncGhost(ghost: FrameInfo['placingGhost']): void {
    if (!ghost) {
      if (this.ghost) this.ghost.object.visible = false;
      return;
    }
    if (!this.ghost || this.ghost.kind !== ghost.kind) {
      if (this.ghost) this.group.remove(this.ghost.object);
      this.ghost = { kind: ghost.kind, object: ghostOf(this.drawing(ghost.kind), this.ghostMaterial) };
      this.ghost.object.name = 'station_ghost';
      this.group.add(this.ghost.object);
    }
    this.ghostMaterial.color.set(ghost.refused ? GHOST_REFUSED : GHOST_OK);
    this.ghost.object.visible = true;
    standAt(this.ghost.object, ghost.x, ghost.z, ghost.turn);
  }

  /** How many things are drawn now, and whether the ghost shows: for tests and the bench. */
  get counts(): { things: number; ghost: boolean; ghostRefused: boolean } {
    return { things: this.drawn.size, ghost: this.ghost?.object.visible === true, ghostRefused: this.ghostMaterial.color.getHexString() === new THREE.Color(GHOST_REFUSED).getHexString() };
  }
}
