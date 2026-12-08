/**
 * Dense islands (wave B): every island and every shore the player lands on filled by rule, each island its own
 * (`dense/character.ts`), with small scenes (`dense/scenes.ts`). The rules never see any of it: only things a walker
 * passes through are added, and a hard thing taller than a step stands only where the rules already stop a walker
 * (`dense/ground.ts`, `refusal`), so what blocks the walker is still exactly what the rules block (`sim/solids.ts`).
 * The game's own keep-out circles (`keepOutCircles`: the landing and its lane, the way up to the camp, the camp's
 * clearing but for ankle-deep cover in its ring, every landmark's clearance and footprint, every node, every
 * survivor) stay bare, so paths, landings and camps stay open; round a thing the player gathers only low cover grows.
 * Placements come from the island's id (seeded): the same island is filled the same way every time.
 *
 * Drawn near the eye only, each kind to its own share of the setting's reach (small things go first), thinning out
 * from half of it; every kind is one instanced draw for the whole world, its matrices worked out once.
 */
import * as THREE from 'three';
import { spotPosition } from '../../data/index.ts';
import type { IslandDefinition } from '../../data/index.ts';
import { hashText, keepOutCircles, seededRandom, terrainHeight } from '../../sim/index.ts';
import { CAMP_CLEARING } from '../../sim/scatter.ts';
import { NODES_BY_ISLAND } from '../../data/index.ts';
import { COUNTRY } from '../../data/country.ts';
import { dryRows, trailRows } from '../portage-trails.ts';
import type { ModelLibrary, ModelPart } from './models.ts';
import { DENSE_KINDS, KINDS, LOD_SHARE } from './dense/kinds.ts';
import type { DenseKind, DensePlacement } from './dense/kinds.ts';
import { codedGeometry } from './dense/coded.ts';
import { growIsland } from './dense/grow.ts';

export { DENSE_KINDS };
export type { DenseKind, DensePlacement };

/** The most an island gets. */
export const DENSE_MOST = 26000;

/** The tallest a thing a walker passes through stands, metres: low enough that walking through it reads as undergrowth. */
export const DENSE_TALLEST = 1.15;

/** The undergrowth of one island. Pure: the same island always gives the same list. */
export function densePlacements(island: IslandDefinition): DensePlacement[] {
  const placements = growIsland(island).placements;
  const random = seededRandom(hashText(`${island.id}.dense`));
  const camp = island.camp ? spotPosition(island, island.camp.spot) : null;
  const circles = keepOutCircles(island).filter((circle) => !(camp && circle.x === camp.x && circle.z === camp.z && circle.radius === CAMP_CLEARING));
  const nodes = NODES_BY_ISLAND[island.id] ?? [];
  // The camp's ring on foot: ankle-deep grass and flowers (cheap coded tufts) all round it, off the same circles.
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
  return placements.slice(0, DENSE_MOST);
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


/** Metres a side of the cells each island's placements are filed in, so the eye's reach is tried cell by cell. */
const FILE_CELL = 8;

/** One kind's placements of one island, filed by cell: each cell a run of the arrays. */
interface Filed { xs: Float32Array; zs: Float32Array; rolls: Float32Array; matrices: Float32Array; colours: Float32Array; cells: { x: number; z: number; start: number; end: number }[] }
interface Source { centre: THREE.Vector3; radius: number; byKind: Map<DenseKind, Filed> }
/** One instanced draw: a kind's model (or coded shape) near, or its coded stand-in past `LOD_SHARE` of its reach. */
interface Draw { meshes: THREE.InstancedMesh[]; matrices: THREE.InstancedBufferAttribute; colours: THREE.InstancedBufferAttribute; capacity: number; count: number }
interface KindDraw { kind: DenseKind; near: Draw; far: Draw | null; reach: number }

/** The share of a kind's reach it is drawn whole to; past it, thinner to nothing at the reach. */
const THIN_FROM = 0.6;

/** The most of one kind drawn at once. */
const KIND_CAPACITY = 30000;
/** Kinds that cast a shadow: what stands up and is solid-looking. */
const CASTS: ReadonlySet<DenseKind> = new Set(['log', 'rock', 'birchling', 'spruceling', 'stumps', 'shrub']);

const matrix = new THREE.Matrix4();
const position = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
const scaleVector = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

const heightOf = (geometry: THREE.BufferGeometry): number => {
  geometry.computeBoundingBox();
  return Math.max(0.01, geometry.boundingBox!.max.y - Math.min(0, geometry.boundingBox!.min.y));
};

/** The undergrowth of every island and carry, kept up as the eye moves. */
export class DenseLayer {
  private readonly sources: Source[] = [];
  private readonly draws: KindDraw[] = [];
  private readonly holder = new THREE.Group();
  private readonly lastEye = new THREE.Vector3(Infinity, 0, 0);
  private reach = 110;
  private share = 1;
  /** Things drawn at the last update, and placed in all. */
  drawnCount = 0;
  placedCount = 0;
  readonly kinds = new Map<DenseKind, 'model' | 'coded'>();
  private readonly coded = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });

  constructor(library: ModelLibrary, islands: readonly { definition: IslandDefinition; group?: THREE.Group }[], world: THREE.Object3D | null = null) {
    this.coded.userData.soft = true;
    this.coded.name = 'soft-dense';
    this.holder.name = 'dense';
    this.holder.matrixAutoUpdate = false;
    world?.add(this.holder);
    // Each kind's parts and the scale that brings its source to the kind's tallest; its coded stand-in made to match.
    const shapes = new Map<DenseKind, { parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[]; fit: number; far: THREE.BufferGeometry | null }>();
    for (const kind of DENSE_KINDS) {
      const spec = KINDS[kind];
      const model = spec.model ? library.get(spec.model) : null;
      if (model) {
        const parts: ModelPart[] = spec.far && model.far ? model.far : model.parts;
        const fit = spec.tallest / model.height;
        let far: THREE.BufferGeometry | null = null;
        if (spec.lod) {
          const coded = codedGeometry(spec.lod);
          far = coded.clone();
          far.scale(spec.tallest / heightOf(coded) / fit, spec.tallest / heightOf(coded) / fit, spec.tallest / heightOf(coded) / fit);
        }
        shapes.set(kind, { parts: parts.map((part) => ({ geometry: part.geometry, material: softModelMaterial(part.material) })), fit, far });
        this.kinds.set(kind, 'model');
      } else {
        const geometry = codedGeometry(spec.coded);
        // A coded kind is made at its size; a model kind with no model fits its stand-in to the kind's height.
        shapes.set(kind, { parts: [{ geometry, material: this.coded }], fit: spec.model ? spec.tallest / heightOf(geometry) : 1, far: null });
        this.kinds.set(kind, 'coded');
      }
    }
    const totals = new Map<DenseKind, number>();
    const add = (placements: readonly DensePlacement[], centre: { x: number; z: number }, radius: number): void => {
      this.placedCount += placements.length;
      const byKind: Source['byKind'] = new Map();
      for (const kind of DENSE_KINDS) {
        const cellOf = (placement: DensePlacement): string => `${Math.floor(placement.x / FILE_CELL)},${Math.floor(placement.z / FILE_CELL)}`;
        const ofKind = placements.filter((placement) => placement.kind === kind).map((placement) => ({ placement, cell: cellOf(placement) }));
        if (ofKind.length === 0) continue;
        ofKind.sort((a, b) => (a.cell < b.cell ? -1 : a.cell > b.cell ? 1 : 0));
        totals.set(kind, (totals.get(kind) ?? 0) + ofKind.length);
        const fit = shapes.get(kind)!.fit;
        const filed: Filed = { xs: new Float32Array(ofKind.length), zs: new Float32Array(ofKind.length), rolls: new Float32Array(ofKind.length), matrices: new Float32Array(ofKind.length * 16), colours: new Float32Array(ofKind.length * 3), cells: [] };
        ofKind.forEach(({ placement, cell }, index) => {
          filed.xs[index] = placement.x;
          filed.zs[index] = placement.z;
          filed.rolls[index] = placement.roll;
          position.set(placement.x, placement.y, placement.z);
          quaternion.setFromAxisAngle(UP, placement.yaw);
          scaleVector.setScalar(placement.scale * fit);
          matrix.compose(position, quaternion, scaleVector);
          matrix.toArray(filed.matrices, index * 16);
          filed.colours.set(placement.tint ?? [1, 1, 1], index * 3);
          const last = filed.cells[filed.cells.length - 1];
          if (index > 0 && ofKind[index - 1].cell === cell) last.end = index + 1;
          else {
            const [column, row] = cell.split(',').map(Number);
            filed.cells.push({ x: (column + 0.5) * FILE_CELL, z: (row + 0.5) * FILE_CELL, start: index, end: index + 1 });
          }
        });
        byKind.set(kind, filed);
      }
      this.sources.push({ centre: new THREE.Vector3(centre.x, 0, centre.z), radius, byKind });
    };
    for (const { definition } of islands) {
      add(densePlacements(definition), definition.center, Math.max(definition.radiusX, definition.radiusZ) + 45);
    }
    // The carries' undergrowth belongs to no island.
    if (world) for (const carry of carryPlacements()) add(carry.placements, carry.centre, carry.radius + 10);
    const makeDraw = (kind: DenseKind, parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[], capacity: number, suffix: string): Draw => {
      const matrices = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 16), 16);
      const colours = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
      matrices.setUsage(THREE.DynamicDrawUsage);
      colours.setUsage(THREE.DynamicDrawUsage);
      const meshes = parts.map(({ geometry, material }) => {
        const mesh = new THREE.InstancedMesh(geometry, material, capacity);
        mesh.instanceMatrix = matrices;
        mesh.instanceColor = colours;
        mesh.count = 0;
        mesh.castShadow = CASTS.has(kind) && suffix === '';
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.name = `dense:${kind}${suffix}`;
        this.holder.add(mesh);
        return mesh;
      });
      return { meshes, matrices, colours, capacity, count: 0 };
    };
    for (const kind of DENSE_KINDS) {
      const total = totals.get(kind) ?? 0;
      if (total === 0) continue;
      const capacity = Math.min(KIND_CAPACITY, total);
      const shape = shapes.get(kind)!;
      this.draws.push({
        kind, reach: KINDS[kind].reach,
        near: makeDraw(kind, shape.parts, capacity, ''),
        far: shape.far ? makeDraw(kind, [{ geometry: shape.far, material: this.coded }], capacity, ':far') : null,
      });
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
    return [this.holder];
  }

  update(eye: THREE.Vector3): void {
    if (eye.distanceToSquared(this.lastEye) < 16) return;
    this.lastEye.copy(eye);
    const near = this.sources.filter((source) => Math.hypot(source.centre.x - eye.x, source.centre.z - eye.z) - source.radius < this.reach);
    const half = FILE_CELL * Math.SQRT1_2;
    let total = 0;
    for (const draw of this.draws) {
      const reach = this.reach * draw.reach;
      const reach2 = reach * reach;
      const split = draw.far ? reach * LOD_SHARE : Infinity;
      const split2 = split * split;
      const nearMatrices = draw.near.matrices.array as Float32Array;
      const nearColours = draw.near.colours.array as Float32Array;
      const farMatrices = draw.far ? (draw.far.matrices.array as Float32Array) : nearMatrices;
      const farColours = draw.far ? (draw.far.colours.array as Float32Array) : nearColours;
      let nearCount = 0;
      let farCount = 0;
      for (const source of near) {
        const filed = source.byKind.get(draw.kind);
        if (!filed) continue;
        for (const cell of filed.cells) {
          const cellDistance = Math.hypot(cell.x - eye.x, cell.z - eye.z);
          if (cellDistance - half > reach) continue;
          for (let index = cell.start; index < cell.end; index += 1) {
            const dx = filed.xs[index] - eye.x;
            const dz = filed.zs[index] - eye.z;
            const distance2 = dx * dx + dz * dz;
            if (distance2 > reach2) continue;
            // Full to `THIN_FROM` of the reach, then thinner to nothing at the reach; the setting's share on top.
            const keep = Math.min(1, (1 - Math.sqrt(distance2) / reach) / (1 - THIN_FROM)) * this.share;
            if (filed.rolls[index] > keep) continue;
            const isFar = distance2 > split2 && draw.far !== null;
            const at = isFar ? farCount : nearCount;
            if (at >= draw.near.capacity) continue;
            (isFar ? farMatrices : nearMatrices).set(filed.matrices.subarray(index * 16, index * 16 + 16), at * 16);
            const colours = isFar ? farColours : nearColours;
            colours[at * 3] = filed.colours[index * 3];
            colours[at * 3 + 1] = filed.colours[index * 3 + 1];
            colours[at * 3 + 2] = filed.colours[index * 3 + 2];
            if (isFar) farCount += 1; else nearCount += 1;
          }
        }
      }
      for (const [part, count] of [[draw.near, nearCount], [draw.far, farCount]] as const) {
        if (!part) continue;
        part.count = count;
        for (const mesh of part.meshes) mesh.count = count;
        part.matrices.needsUpdate = true;
        part.colours.needsUpdate = true;
      }
      total += nearCount + farCount;
    }
    this.drawnCount = total;
  }

  /** Things drawn now, by kind (near and far), for the bench's probe and the tests. */
  drawnByKind(): Record<string, number> {
    return Object.fromEntries(this.draws.flatMap((draw) => [[draw.kind, draw.near.count], ...(draw.far ? [[`${draw.kind}:far`, draw.far.count]] : [])]));
  }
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
