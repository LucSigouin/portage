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
  const circles = keepOutCircles(island);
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
    placements.push({ kind, x: point.x, y: Math.max(height, kind === 'reeds' ? -0.3 : height), z: point.z, yaw, scale: size, roll: random() });
  }
  return placements;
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
interface IslandLayer { island: IslandDefinition; holder: THREE.Group; drawn: Drawn[]; centre: THREE.Vector3; radius: number }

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

  constructor(library: ModelLibrary, islands: readonly { definition: IslandDefinition; group: THREE.Group }[]) {
    this.coded.userData.soft = true;
    this.coded.name = 'soft-dense';
    const models = new Map<DenseKind, Model | null>(DENSE_KINDS.map((kind) => [kind, MODEL_OF[kind] ? library.get(MODEL_OF[kind]!.id) : null]));
    const geometries = new Map<DenseKind, THREE.BufferGeometry>();
    for (const kind of DENSE_KINDS) {
      this.kinds.set(kind, models.get(kind) ? 'model' : 'coded');
      if (!models.get(kind)) geometries.set(kind, codedGeometry(kind));
    }
    for (const { definition, group } of islands) {
      const placements = densePlacements(definition);
      this.placedCount += placements.length;
      const holder = new THREE.Group();
      holder.name = `dense:${definition.id}`;
      holder.matrixAutoUpdate = false;
      group.add(holder);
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
      this.layers.push({ island: definition, holder, drawn, centre: new THREE.Vector3(definition.center.x, 0, definition.center.z), radius: Math.max(definition.radiusX, definition.radiusZ) });
    }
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
