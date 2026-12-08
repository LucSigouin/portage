/**
 * Dense islands, by rule. Every island gets an undergrowth the soft look draws and the rules never see: ferns, grass
 * tufts, flowers, low bushes and pebbles on the dry land, reeds along the waterline. Only things a walker passes
 * through are added, so what blocks the walker is still exactly what the rules block (`sim/solids.ts`). The game's
 * own keep-out circles (`keepOutCircles`: the landing and its lane, the way up to the camp, the camp's clearing, every
 * landmark's clearance and footprint, every node, every survivor) stay bare, so paths, landings and camps stay open.
 * Placements come from the island's id (seeded): the same island is filled the same way every time.
 *
 * Drawn near the eye only: full to half the setting's reach, then thinning out to nothing at the reach.
 */
import * as THREE from 'three';
import { NODES_BY_ISLAND, spotPosition } from '../../data/index.ts';
import type { IslandDefinition } from '../../data/index.ts';
import { hashText, islandHectares, keepOutCircles, seededRandom, terrainHeight } from '../../sim/index.ts';
import { CAMP_CLEARING } from '../../sim/scatter.ts';
import { COUNTRY } from '../../data/country.ts';
import { dryRows, trailRows } from '../portage-trails.ts';
import type { ModelLibrary, Model } from './models.ts';

export type DenseKind = 'fern' | 'grass' | 'flowers' | 'bush' | 'pebble' | 'reeds';
export const DENSE_KINDS: readonly DenseKind[] = ['fern', 'grass', 'flowers', 'bush', 'pebble', 'reeds'];

export interface DensePlacement { kind: DenseKind; x: number; y: number; z: number; yaw: number; scale: number; roll: number }

/** Things a hectare of dry land holds, and the most an island gets. */
export const DENSE_PER_HECTARE = 2600;
export const DENSE_MOST = 9000;

/** The tallest a dense thing stands, metres: low enough that walking through it reads as walking through undergrowth. */
export const DENSE_TALLEST = 0.9;

/** Each kind's model, by catalogue id, and its size against the model as made. */
const MODEL_OF: Readonly<Record<DenseKind, { id: string; scale: number } | null>> = {
  fern: { id: 'dense/fern', scale: 0.9 },
  grass: { id: 'prop/sedge-1', scale: 1 },
  flowers: null,
  bush: { id: 'prop/scrub-1', scale: 0.55 },
  pebble: { id: 'prop/boulder-1', scale: 0.35 },
  reeds: { id: 'prop/reed-1', scale: 0.8 },
};

/** The undergrowth of one island. Pure: the same island always gives the same list. */
export function densePlacements(island: IslandDefinition): DensePlacement[] {
  const random = seededRandom(hashText(`${island.id}.dense`));
  // The camp's clearing (`CAMP_CLEARING` round its fire) is no longer bare: low cover grows in it, but never on the way
  // up, round the fire and the camp's furniture, nor on a node (those circles stay).
  const camp = island.camp ? spotPosition(island, island.camp.spot) : null;
  const circles = keepOutCircles(island).filter((circle) => !(camp && circle.x === camp.x && circle.z === camp.z && circle.radius === CAMP_CLEARING));
  const nodes = NODES_BY_ISLAND[island.id] ?? [];
  const count = Math.min(DENSE_MOST, Math.round(islandHectares(island) * DENSE_PER_HECTARE));
  const placements: DensePlacement[] = [];
  // Undergrowth grows in clumps: a clump's middle, then a few of the same kind round it.
  let clump = { x: 0, z: 0, left: 0, pick: 0 };
  for (let attempt = 0; placements.length < count && attempt < count * 6; attempt += 1) {
    if (clump.left <= 0) {
      const angle = random() * Math.PI * 2;
      const reach = Math.sqrt(random()) * 1.02;
      const middle = spotPosition(island, { along: Math.cos(angle) * reach, across: Math.sin(angle) * reach });
      clump = { x: middle.x, z: middle.z, left: 3 + Math.floor(random() * 5), pick: random() };
    }
    clump.left -= 1;
    const spread = random() * 2.2;
    const turn = random() * Math.PI * 2;
    const point = { x: clump.x + Math.cos(turn) * spread, z: clump.z + Math.sin(turn) * spread };
    const height = terrainHeight(point.x, point.z);
    const roll = random();
    const yaw = random() * Math.PI * 2;
    const size = 0.9 + random() * 0.7;
    if (circles.some((circle) => Math.hypot(circle.x - point.x, circle.z - point.z) < circle.radius)) continue;
    if (nodes.some((node) => Math.hypot(node.position.x - point.x, node.position.z - point.z) < 2.4)) continue;
    let kind: DenseKind | null = null;
    if (height > -0.35 && height < 0.2) kind = roll < 0.55 ? 'reeds' : roll < 0.75 ? 'pebble' : null;
    else if (height >= 0.3) {
      const pick = random() < 0.75 ? clump.pick : random();
      kind = pick < 0.34 ? 'fern' : pick < 0.74 ? 'grass' : pick < 0.84 ? 'flowers' : pick < 0.93 ? 'bush' : 'pebble';
    }
    if (!kind) continue;
    // Inside the camp's ring: only what is walked through ankle-deep (grass, flowers, ferns), smaller, half as thick.
    const inRing = camp !== null && Math.hypot(camp.x - point.x, camp.z - point.z) < CAMP_CLEARING;
    if (inRing && (kind === 'bush' || kind === 'pebble' || kind === 'reeds' || roll > 0.5)) continue;
    placements.push({ kind, x: point.x, y: Math.max(height, kind === 'reeds' ? -0.3 : height), z: point.z, yaw, scale: inRing ? size * 0.75 : size, roll: random() });
  }
  // The camp's ring on foot: ankle-deep grass and flowers (cheap coded tufts) all round it (the clumps above leave it thin), off the same circles.
  if (camp) {
    for (let attempt = 0; attempt < CAMP_RING_TUFTS && placements.length < DENSE_MOST; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const out = Math.sqrt(random()) * CAMP_CLEARING;
      const point = { x: camp.x + Math.cos(angle) * out, z: camp.z + Math.sin(angle) * out };
      const pick = random();
      const yaw = random() * Math.PI * 2;
      const size = 0.6 + random() * 0.35;
      const height = terrainHeight(point.x, point.z);
      if (height < 0.3) continue;
      if (circles.some((circle) => Math.hypot(circle.x - point.x, circle.z - point.z) < circle.radius)) continue;
      if (nodes.some((node) => Math.hypot(node.position.x - point.x, node.position.z - point.z) < 2.4)) continue;
      placements.push({ kind: pick < 0.7 ? 'grass' : 'flowers', x: point.x, y: height, z: point.z, yaw, scale: size, roll: random() });
    }
  }
  return placements;
}

/** Tries at ankle-deep tufts in a camp's ring, beyond the island's own clumps. */
export const CAMP_RING_TUFTS = 420;

/** Metres either side of a carry's trail its undergrowth grows in, past the trail's own edge. */
export const CARRY_BAND = { from: 0.7, to: 9 };

/**
 * The mainland by the carries: undergrowth either side of each carry's trail (`portage-trails.ts` rows, as the old look
 * lays the trail), off the trail itself and on dry ground only, thicker near it. The rules' thick bush already stops a
 * walker a few metres off the trail, so nothing here stands where a walker goes. Pure and seeded, per carry.
 */
export function carryPlacements(): { id: string; placements: DensePlacement[]; centre: { x: number; z: number }; radius: number }[] {
  const out: { id: string; placements: DensePlacement[]; centre: { x: number; z: number }; radius: number }[] = [];
  COUNTRY.links.forEach((link, linkIndex) => {
    if (link.kind !== 'portage') return;
    const rows = dryRows(trailRows(link, 7300 + linkIndex * 97), (x, z) => terrainHeight(x, z));
    if (rows.length < 3) return;
    const random = seededRandom(hashText(`carry.${linkIndex}.dense`));
    const placements: DensePlacement[] = [];
    let west = Infinity;
    let east = -Infinity;
    let north = Infinity;
    let south = -Infinity;
    for (const row of rows) {
      for (let each = 0; each < 7; each += 1) {
        const side = random() < 0.5 ? -1 : 1;
        // Thicker by the trail: the square of a share puts most of it close in.
        const off = row.half + CARRY_BAND.from + random() * random() * (CARRY_BAND.to - CARRY_BAND.from);
        const x = row.x + row.acrossX * side * off + (random() - 0.5) * 0.8;
        const z = row.z + row.acrossZ * side * off + (random() - 0.5) * 0.8;
        const height = terrainHeight(x, z);
        const pick = random();
        if (height < 0.3) continue;
        const kind: DenseKind = pick < 0.36 ? 'fern' : pick < 0.7 ? 'grass' : pick < 0.8 ? 'flowers' : pick < 0.94 ? 'bush' : 'pebble';
        placements.push({ kind, x, y: height, z, yaw: random() * Math.PI * 2, scale: 0.9 + random() * 0.7, roll: random() });
        west = Math.min(west, x);
        east = Math.max(east, x);
        north = Math.min(north, z);
        south = Math.max(south, z);
      }
    }
    out.push({ id: `carry-${linkIndex}`, placements, centre: { x: (west + east) / 2, z: (north + south) / 2 }, radius: Math.hypot(east - west, south - north) / 2 });
  });
  return out;
}

/** A coded tuft for a kind with no model: crossed blades (grass) or the same with bright heads (flowers). Plain colour. */
function codedGeometry(kind: DenseKind): THREE.BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const blade = new THREE.Color(kind === 'flowers' ? '#6f8f3a' : '#6d8a35');
  const heads = [new THREE.Color('#f0e6f2'), new THREE.Color('#e8c23a'), new THREE.Color('#c86fa0')];
  const random = seededRandom(kind === 'flowers' ? 71 : 37);
  const blades = kind === 'flowers' ? 7 : 9;
  for (let index = 0; index < blades; index += 1) {
    const angle = (index / blades) * Math.PI * 2 + random();
    const lean = 0.08 + random() * 0.12;
    const tall = (kind === 'flowers' ? 0.32 : 0.42) * (0.7 + random() * 0.6);
    const cx = Math.cos(angle) * 0.06;
    const cz = Math.sin(angle) * 0.06;
    const side = 0.03;
    const tipX = cx + Math.cos(angle) * lean;
    const tipZ = cz + Math.sin(angle) * lean;
    positions.push(cx - side * Math.sin(angle), 0, cz + side * Math.cos(angle), cx + side * Math.sin(angle), 0, cz - side * Math.cos(angle), tipX, tall, tipZ);
    const shade = 0.85 + random() * 0.3;
    for (let corner = 0; corner < 3; corner += 1) colours.push(blade.r * shade * (corner === 2 ? 1.25 : 0.8), blade.g * shade * (corner === 2 ? 1.2 : 0.8), blade.b * shade);
    if (kind === 'flowers') {
      const head = heads[index % heads.length];
      const r = 0.035;
      positions.push(tipX - r, tall, tipZ, tipX + r, tall, tipZ, tipX, tall + r * 1.6, tipZ, tipX, tall, tipZ - r, tipX, tall, tipZ + r, tipX, tall + r * 1.6, tipZ);
      for (let corner = 0; corner < 6; corner += 1) colours.push(head.r, head.g, head.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  // Blades take the light of the ground they stand on: their normals point up.
  const normal = geometry.getAttribute('normal');
  for (let index = 0; index < normal.count; index += 1) normal.setXYZ(index, 0, 1, 0);
  return geometry;
}

interface Drawn { kind: DenseKind; meshes: THREE.InstancedMesh[]; placements: DensePlacement[]; scale: number }
interface IslandLayer { id: string; holder: THREE.Group; drawn: Drawn[]; centre: THREE.Vector3; radius: number }

const matrix = new THREE.Matrix4();
const position = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
const scaleVector = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** The undergrowth of every island, kept up as the eye moves. */
export class DenseLayer {
  private readonly layers: IslandLayer[] = [];
  private readonly lastEye = new THREE.Vector3(Infinity, 0, 0);
  private reach = 110;
  private share = 1;
  /** Things drawn at the last update, and placed in all. */
  drawnCount = 0;
  placedCount = 0;
  readonly kinds = new Map<DenseKind, 'model' | 'coded'>();
  private readonly coded = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });

  constructor(library: ModelLibrary, islands: readonly { definition: IslandDefinition; group: THREE.Group }[], world: THREE.Object3D | null = null) {
    this.coded.userData.soft = true;
    this.coded.name = 'soft-dense';
    const models = new Map<DenseKind, Model | null>(DENSE_KINDS.map((kind) => [kind, MODEL_OF[kind] ? library.get(MODEL_OF[kind]!.id) : null]));
    const geometries = new Map<DenseKind, THREE.BufferGeometry>();
    for (const kind of DENSE_KINDS) {
      this.kinds.set(kind, models.get(kind) ? 'model' : 'coded');
      if (!models.get(kind)) geometries.set(kind, codedGeometry(kind));
    }
    const add = (id: string, placements: DensePlacement[], parent: THREE.Object3D, centre: { x: number; z: number }, radius: number): void => {
      this.placedCount += placements.length;
      const holder = new THREE.Group();
      holder.name = `dense:${id}`;
      holder.matrixAutoUpdate = false;
      parent.add(holder);
      const drawn: Drawn[] = [];
      for (const kind of DENSE_KINDS) {
        const ofKind = placements.filter((placement) => placement.kind === kind);
        if (ofKind.length === 0) continue;
        const model = models.get(kind);
        const parts = model ? model.parts.map((part) => ({ geometry: part.geometry, material: softModelMaterial(part.material) })) : [{ geometry: geometries.get(kind)!, material: this.coded }];
        const meshes = parts.map(({ geometry, material }) => {
          const mesh = new THREE.InstancedMesh(geometry, material, ofKind.length);
          mesh.count = 0;
          mesh.castShadow = false;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          mesh.matrixAutoUpdate = false;
          mesh.name = `dense:${kind}`;
          holder.add(mesh);
          return mesh;
        });
        drawn.push({ kind, meshes, placements: ofKind, scale: model ? MODEL_OF[kind]!.scale * fitTo(model, kind) : 1 });
      }
      this.layers.push({ id, holder, drawn, centre: new THREE.Vector3(centre.x, 0, centre.z), radius });
    };
    for (const { definition, group } of islands) {
      add(definition.id, densePlacements(definition), group, definition.center, Math.max(definition.radiusX, definition.radiusZ));
    }
    // The carries' undergrowth hangs on the world itself (it belongs to no island).
    if (world) for (const carry of carryPlacements()) add(carry.id, carry.placements, world, carry.centre, carry.radius);
  }

  /** The setting's reach and the share of the undergrowth planted. */
  setReach(reach: number, share: number): void {
    if (reach === this.reach && share === this.share) return;
    this.reach = reach;
    this.share = share;
    this.lastEye.set(Infinity, 0, 0);
  }

  /** Every holder, for a pass that must leave the undergrowth out (the mirror). */
  holders(): THREE.Object3D[] {
    return this.layers.map((layer) => layer.holder);
  }

  update(eye: THREE.Vector3): void {
    if (eye.distanceToSquared(this.lastEye) < 16) return;
    this.lastEye.copy(eye);
    const reach2 = this.reach * this.reach;
    let total = 0;
    for (const layer of this.layers) {
      const near = Math.hypot(layer.centre.x - eye.x, layer.centre.z - eye.z) - layer.radius < this.reach;
      layer.holder.visible = near;
      if (!near) continue;
      for (const drawn of layer.drawn) {
        let count = 0;
        for (const placement of drawn.placements) {
          const dx = placement.x - eye.x;
          const dz = placement.z - eye.z;
          const distance2 = dx * dx + dz * dz;
          if (distance2 > reach2) continue;
          // Full to half the reach, then thinner to nothing at the reach; the setting's share on top.
          const keep = Math.min(1, 2 - (2 * Math.sqrt(distance2)) / this.reach) * this.share;
          if (placement.roll > keep) continue;
          position.set(placement.x, placement.y, placement.z);
          quaternion.setFromAxisAngle(UP, placement.yaw);
          scaleVector.setScalar(placement.scale * drawn.scale);
          matrix.compose(position, quaternion, scaleVector);
          for (const mesh of drawn.meshes) mesh.setMatrixAt(count, matrix);
          count += 1;
        }
        for (const mesh of drawn.meshes) {
          mesh.count = count;
          mesh.instanceMatrix.needsUpdate = true;
        }
        total += count;
      }
    }
    this.drawnCount = total;
  }
}

/** A model made for something taller, brought down to undergrowth height. */
function fitTo(model: Model, kind: DenseKind): number {
  const tallest = kind === 'reeds' ? 1.5 : DENSE_TALLEST;
  return model.height > tallest ? tallest / model.height : 1;
}

const softened = new WeakMap<THREE.Material, THREE.MeshStandardMaterial>();
function softModelMaterial(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  let made = softened.get(material);
  if (!made) {
    made = material.clone();
    made.userData.soft = true;
    softened.set(material, made);
  }
  return made;
}
