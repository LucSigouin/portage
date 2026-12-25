/**
 * Keep a close drawing in place of each distant instance. The matrix and pen
 * belong to the individual plant or gatherable even while its neighbours are
 * changing distance, bobbing on the water or being picked. Each of the three
 * batches draws only its occupants. Empty batches cost no draw calls.
 */
import * as THREE from 'three';
import { paintBoughs } from './art/boughs.ts';
import { canopyMaterial, paintedCanopyMaterial, cutawayMaterial, inkMaterial } from './b2/palette.js';
import { KIND } from './b2/detail.js';
import { Builder } from './b2/geo.js';
import { distantTree, treeScale } from './art/nature.js';
import { drawNode, drawFlora, groundScale } from './art/field.js';
import type { FieldNode, FieldFlora } from './art/field.js';
import { nearGroundAt } from './ground.ts';
import type { FloraKind } from './scatter.ts';
import type { NodeTypeId } from '../data/index.ts';

const library = new Map<string, THREE.BufferGeometry>();

function shared(id: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let source = library.get(id);
  if (!source) {
    source = make();
    source.computeBoundingSphere();
    source.name = id;
    library.set(id, source);
  }
  return source;
}

export const closeNode = (id: FieldNode, spent: boolean): THREE.BufferGeometry =>
  shared(id + (spent ? '.spent' : '.ready'), () => drawNode(id, spent, true));

export const closeFlora = (kind: FieldFlora, variant = 0): THREE.BufferGeometry =>
  shared(variant ? kind + '.' + variant : kind, () => {
    const geo = drawFlora(kind, variant, true);
    if (import.meta.env?.MODE !== 'beta' || !variant || (kind !== 'spruce' && kind !== 'birch')) return geo;
    // Carry the plate's seasonal washes onto the real foliage. Retain the
    // ground fits, trunks, gatherable states and existing levels of detail.
    const colour = geo.getAttribute('aColor'), info = geo.getAttribute('aInfo');
    for (let i = 0; i < colour.count; i++) {
      const material = info.getZ(i);
      if (material !== KIND.LEAF && material !== KIND.NEEDLE) continue;
      const r = colour.getX(i), g = colour.getY(i), b = colour.getZ(i);
      if (kind === 'birch') {
        colour.setXYZ(i, g * (variant === 1 ? 1.26 : 1.62), g * (variant === 1 ? .92 : .61), b * .5);
      } else if (kind === 'spruce' && variant % 2) colour.setXYZ(i, r * .83, g * 1.06, b * 1.46);
    }
    return geo;
  });

export function disposeCloseArt(): void {
  for (const geometry of library.values()) geometry.dispose();
  library.clear();
  const atlas = paintedCanopyMaterial.uniforms.tBoughs;
  atlas.value?.dispose();
  atlas.value = null;
}

type Source = (spent: boolean) => THREE.BufferGeometry;
type Batch = { mesh: THREE.InstancedMesh; ink: THREE.InstancedBufferAttribute };
type Place = {
  matrix: THREE.Matrix4;
  pigment: THREE.Vector4;
  batch: number;
  index: number;
  baseOnly: boolean;
};

const rim = Array.from({ length: 8 }, (_, i) => ({ x: Math.cos(i * Math.PI / 4), z: Math.sin(i * Math.PI / 4) }));
const boxRim = rim.map(({ x, z }) => ({ x: Math.round(x), z: Math.round(z) }));

// Half spans of the parts that bear on the ground, in the drawing's frame.
// The wreck rests on its keel. The listing hull and the outboard overhang it.
const supports: Partial<Record<NodeTypeId, [number, number]>> = {
  message_bottle: [.285, .18],
  stone_outcrop: [1.22, 1.1],
  clay_bank: [1.15, 1.08],
  driftwood_pile: [1.3, .65],
  boat_wreck: [.24, 1.35],
  garden_bed: [1.18, .75],
  junk_heap: [.89, .63],
  machinery: [.68, .66],
  shed: [1.1, 1.32],
};

// Fit once at construction. The same rigid transform follows
// each instance across both detail levels and both states of the harvest.
function fitNode(matrix: THREE.Matrix4, id: NodeTypeId, w: number, d: number): boolean {
  const e = matrix.elements, x = e[12], z = e[14];
  const ground = (u: number, v: number) => nearGroundAt(x + u * e[0] + v * e[8], z + u * e[2] + v * e[10]);
  const centre = ground(0, 0);
  if (id === 'shed' || id === 'machinery') {
    // Keep the walls and smokestack plumb. Let the high bank take a bite
    // out of the sill, with the masonry exposed only on the downhill side.
    const high = Math.max(ground(-w, -d), ground(w, -d), ground(-w, d), ground(w, d));
    e[13] = Math.max(centre, Math.min(centre + (id === 'shed' ? .4 : .2), high - .11));
    return true;
  }

  const across = (ground(w, 0) - ground(-w, 0)) / (2 * w);
  // Preserve the drawn list and keep the high rail inside walking clearance.
  const du = id === 'boat_wreck' ? THREE.MathUtils.clamp(across, -.06, .06) : across;
  const dv = (ground(0, d) - ground(0, -d)) / (2 * d);
  const normal = new THREE.Vector3(-du, 1, -dv).normalize();
  const tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
  matrix.multiply(new THREE.Matrix4().makeRotationFromQuaternion(tilt));

  // Across a crease the ends of the tilted base may land on different
  // triangles. Sink it to the lowest intercept under the actual footprint.
  let bed = centre;
  for (const p of id === 'stone_outcrop' ? rim : boxRim) {
    const u = w * p.x, v = d * p.z;
    bed = Math.min(bed, ground(u, v) - u * e[1] - v * e[9]);
  }
  // The broken keel curves up nearly nine centimetres towards the bow.
  e[13] = bed - (id === 'boat_wreck' ? .085 : .018);
  return true;
}

// The small stone, fern and flowers have a moss bed. Seat it once on the
// triangles seen up close. Keep the simple drawing on cliffs or in water.
function fitMoss(matrix: THREE.Matrix4, size: number): boolean {
  const x = matrix.elements[12], z = matrix.elements[14], y = nearGroundAt(x, z);
  matrix.elements[13] = y;
  const scale = size * matrix.getMaxScaleOnAxis(), r = .64 * scale;
  const heights = rim.map(p => nearGroundAt(x + r * p.x, z + r * p.z));
  const dx = (heights[0] - heights[4]) / (2 * r);
  const dz = (heights[2] - heights[6]) / (2 * r);
  if (Math.hypot(dx, dz) > .32) return false;
  // A patch straddling a crease can still have a gentle average grade.
  let bed = y;
  for (let i = 0; i < rim.length; i++) {
    const base = heights[i] - r * (rim[i].x * dx + rim[i].z * dz);
    if (heights[i] < .06 || Math.abs(base - y) > .045 * scale) return false;
    bed = Math.min(bed, base);
  }
  const normal = new THREE.Vector3(-dx, 1, -dz).normalize();
  const tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
  matrix.setPosition(0, 0, 0).premultiply(new THREE.Matrix4().makeRotationFromQuaternion(tilt));
  matrix.setPosition(x, bed - .03 * scale, z);
  return true;
}

export class CloseArt {
  private readonly places: Place[];
  private readonly batches: Batch[];
  private readonly distance: number;
  private readonly source?: Source;
  private readonly size: number;
  private readonly material: THREE.ShaderMaterial;
  private dirty = false;

  constructor(mesh: THREE.InstancedMesh, distance: number, source?: Source, size = 1, material = inkMaterial,
    fit?: (matrix: THREE.Matrix4, size: number) => boolean) {
    this.material = material;
    this.distance = distance;
    this.source = source;
    this.size = size;
    const ink = mesh.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute;
    this.batches = [{ mesh, ink }];
    this.places = Array.from({ length: mesh.count }, (_, index) => {
      const matrix = new THREE.Matrix4();
      mesh.getMatrixAt(index, matrix);
      const baseOnly = fit ? !fit(matrix, size) : false;
      if (fit) mesh.setMatrixAt(index, matrix);
      return { matrix, pigment: new THREE.Vector4().fromBufferAttribute(ink, index), batch: 0, index, baseOnly };
    });
    if (fit) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }

  /** The vertex buffers and material are shared on every island. Only the instance
   * data (including the ink shift and the object's wash) lives on the batch. */
  private batch(which: number): Batch {
    if (this.batches[which]) return this.batches[which];
    const source = this.source!(which === 2);
    const geometry = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(source.attributes)) geometry.setAttribute(name, attr);
    geometry.boundingSphere = source.boundingSphere;
    const ink = new THREE.InstancedBufferAttribute(new Float32Array(this.places.length * 4), 4);
    geometry.setAttribute('aInst', ink);
    if (this.material === paintedCanopyMaterial) this.material.uniforms.tBoughs.value ??= paintBoughs();
    const mesh = new THREE.InstancedMesh(geometry, this.material, this.places.length);
    mesh.name = source.name;
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = this.batches[0].mesh.frustumCulled;
    mesh.count = 0;
    this.batches[0].mesh.parent!.add(mesh);
    return (this.batches[which] = { mesh, ink });
  }

  spent(index: number, spent: boolean): void {
    const place = this.places[index];
    if (place.pigment.y === +spent) return;
    place.pigment.y = +spent;
    if (place.batch) place.batch = spent ? 2 : 1;
    this.dirty = true;
  }

  /** A floating buoy keeps its heading when the waves lift it. */
  elevation(index: number, y: number): void {
    const place = this.places[index];
    place.matrix.elements[13] = y;
    // The destination batch may not exist until the pending harvest or
    // distance change is committed. The new matrix will carry this height.
    if (this.dirty) return;
    const { mesh } = this.batches[place.batch];
    mesh.instanceMatrix.array[place.index * 16 + 13] = y;
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** Called on the world's distance pass. A generous overlap prevents
   * switching back and forth while the camera rocks on a wave. */
  update(eye: THREE.Vector3): void {
    if (!this.source) return;
    for (const place of this.places) {
      if (place.baseOnly) continue;
      const e = place.matrix.elements;
      const reach = place.batch ? this.distance * 1.22 : this.distance;
      const near = (e[12] - eye.x) ** 2 + (e[13] - eye.y) ** 2 + (e[14] - eye.z) ** 2 < reach * reach;
      const batch = near ? 1 + place.pigment.y : 0;
      if (batch === place.batch) continue;
      place.batch = batch;
      this.dirty = true;
    }
    this.commit();
  }

  /** Repack only when a state or distance boundary was crossed. */
  commit(): void {
    if (!this.dirty) return;
    this.dirty = false;
    for (const batch of this.batches) if (batch) batch.mesh.count = 0;
    for (const place of this.places) {
      const { mesh, ink } = this.batch(place.batch);
      const i = (place.index = mesh.count++);
      const p = place.pigment;
      ink.setXYZW(i, p.x, p.y, p.z, p.w);
      mesh.setMatrixAt(i, place.matrix);
      if (place.batch !== 0 && this.size !== 1) {
        const data = mesh.instanceMatrix.array;
        for (let k = i * 16; k < i * 16 + 12; k++) data[k] *= this.size;
      }
    }
    for (const batch of this.batches) {
      if (!batch) continue;
      const { mesh, ink } = batch;
      mesh.visible = mesh.count !== 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      ink.needsUpdate = true;
      if (mesh.frustumCulled) mesh.computeBoundingSphere();
    }
  }
}

export function nodeDetail(mesh: THREE.InstancedMesh, id: NodeTypeId): CloseArt {
  if (id === 'attic') return new CloseArt(mesh, 0);
  if (id === 'fishing_spot') {
    // The float follows the waves. Set the flag before copying each
    // instance so the close, spent and distant batches all carry it.
    const ink = mesh.geometry.getAttribute('aInst');
    for (let i = 0; i < mesh.count; i++) ink.setW(i, -1);
  }
  const tall = id === 'apple_tree' || id === 'birch' || id === 'spruce';
  const support = supports[id];
  return new CloseArt(mesh, tall ? 64 : id === 'message_bottle' ? 24 : 43, (spent) => closeNode(id, spent), 1,
    tall ? paintedCanopyMaterial : inkMaterial, support && ((matrix) => fitNode(matrix, id, ...support)));
}

/** One shared drawing for each species and variant out to the middle shore. */
export function middleTree(key: 'spruce' | 'pine' | 'birch', variant: number): THREE.BufferGeometry {
  return shared(key + '.mid.' + variant, () => {
    const builder = new Builder(300 + variant);
    distantTree(builder, key, variant, false, 'island');
    return builder.geometry();
  });
}

/** Match the authored sizes at the existing scatter sites. The smallest
 * rock patches shelter caps and pinecones, the larger ones are granite. */
export function floraDetail(mesh: THREE.InstancedMesh, kind: FloraKind, variant: number): CloseArt | null {
  if (kind === 'reed') return null;
  const key = kind === 'boulder' && variant ? 'stone' : kind;
  if (key === 'spruce' || key === 'pine' || key === 'birch') {
    // Carry the painted silhouettes to the next level of detail. The
    // same instance data then continues into the coarse distance batch.
    const mid = middleTree(key, variant);
    for (const [name, attr] of Object.entries(mid.attributes)) mesh.geometry.setAttribute(name, attr);
    mesh.geometry.boundingSphere = mid.boundingSphere;
    mesh.computeBoundingSphere();
    mesh.material = paintedCanopyMaterial;
    paintedCanopyMaterial.uniforms.tBoughs.value ??= paintBoughs();
    return new CloseArt(mesh, 42, () => closeFlora(key, variant), treeScale(key, variant)[0], paintedCanopyMaterial);
  }
  const size = key === 'stone' ? .53 + .22 * variant : key === 'boulder' ? .65 : groundScale(key, variant);
  const material = key === 'stone' ? cutawayMaterial : key === 'sedge' ? canopyMaterial : inkMaterial;
  const fit = key === 'stone' ? undefined : fitMoss;
  return new CloseArt(mesh, key === 'stone' ? 28 : 15, () => closeFlora(key, key === 'stone' ? 0 : variant), size, material, fit);
}
