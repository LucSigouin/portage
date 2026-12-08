/**
 * The shipped canoe files as the soft canoe draws them, read in the test runner: the manifest rows, each file parsed
 * by three's own loader (with the meshopt decoder the game uses), and the meshes' triangles in a chosen space.
 * The pictures are left out of each file before parsing: the runner has no image decoder and no test here needs colour.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { ModelRow } from '../../../src/look/soft/table.ts';

// No Node typings in this project: the one Node module needed is asked for by a plain string.
const { readFileSync } = (await import('node:fs' as string)) as { readFileSync(path: URL, encoding?: 'utf8'): Uint8Array & string };

const SOFT = new URL('../../../public/soft/', import.meta.url);

export type CanoeRow = ModelRow & { url: string; parts?: string[]; pivots?: Record<string, number[]>; folder?: string };

/** The shipped manifest's rows. */
export function shippedRows(): CanoeRow[] {
  return JSON.parse(readFileSync(new URL('models.json', SOFT), 'utf8')) as CanoeRow[];
}

/** A row by id: fails loudly when it is missing. */
export function rowOf(id: string, rows: readonly CanoeRow[] = shippedRows()): CanoeRow {
  const row = rows.find((each) => each.id === id);
  if (!row) throw new Error(`no row ${id} in the shipped manifest`);
  return row;
}

/** A file without its pictures (images, textures, samplers and every material's texture slots). */
function withoutPictures(bytes: Uint8Array): ArrayBuffer {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength))) as Record<string, unknown> & { materials?: Record<string, Record<string, unknown>>[] };
  delete json.images;
  delete json.textures;
  delete json.samplers;
  for (const material of json.materials ?? []) {
    const pbr = material.pbrMetallicRoughness as Record<string, unknown> | undefined;
    if (pbr) {
      delete pbr.baseColorTexture;
      delete pbr.metallicRoughnessTexture;
    }
    delete material.normalTexture;
    delete material.occlusionTexture;
    delete material.emissiveTexture;
  }
  let text = JSON.stringify(json);
  while (text.length % 4) text += ' ';
  const jsonBytes = new TextEncoder().encode(text);
  const rest = bytes.subarray(20 + jsonLength);
  const out = new Uint8Array(12 + 8 + jsonBytes.length + rest.length);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, 0x46546c67, true);
  outView.setUint32(4, 2, true);
  outView.setUint32(8, out.length, true);
  outView.setUint32(12, jsonBytes.length, true);
  outView.setUint32(16, 0x4e4f534a, true);
  out.set(jsonBytes, 20);
  out.set(rest, 20 + jsonBytes.length);
  return out.buffer;
}

const loaded = new Map<string, Promise<GLTF>>();

/** A shipped file by its manifest url (`canoe/long_canoe.glb`), parsed by three's loader. Parsed once. */
export function loadShipped(url: string): Promise<GLTF> {
  let promise = loaded.get(url);
  if (!promise) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    promise = loader.parseAsync(withoutPictures(readFileSync(new URL(url, SOFT))), '');
    loaded.set(url, promise);
  }
  return promise;
}

/** Triangles, flat: nine numbers each. */
export type Triangles = Float32Array;

/** A mesh's triangles in world space (skinned meshes as the skin puts them now). Its world matrix must be current. */
export function trianglesOf(mesh: THREE.Mesh): Triangles {
  const geometry = mesh.geometry;
  const position = geometry.getAttribute('position');
  const index = geometry.index;
  const count = index ? index.count : position.count;
  const out = new Float32Array(count * 3);
  const point = new THREE.Vector3();
  const skinned = (mesh as THREE.SkinnedMesh).isSkinnedMesh ? (mesh as THREE.SkinnedMesh) : null;
  const cache = new Map<number, THREE.Vector3>();
  for (let corner = 0; corner < count; corner += 1) {
    const vertex = index ? index.getX(corner) : corner;
    let at = cache.get(vertex);
    if (!at) {
      if (skinned) skinned.getVertexPosition(vertex, point);
      else point.fromBufferAttribute(position, vertex);
      at = point.clone().applyMatrix4(mesh.matrixWorld);
      cache.set(vertex, at);
    }
    out[corner * 3] = at.x;
    out[corner * 3 + 1] = at.y;
    out[corner * 3 + 2] = at.z;
  }
  return out;
}

/** The triangles of every visible mesh under `root`, by mesh name, in world space. */
export function meshTriangles(root: THREE.Object3D, keep: (mesh: THREE.Mesh) => boolean = () => true): Map<string, Triangles> {
  root.updateMatrixWorld(true);
  const out = new Map<string, Triangles>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !keep(mesh)) return;
    for (let at: THREE.Object3D | null = mesh; at; at = at.parent) if (!at.visible) return;
    const name = mesh.name || mesh.parent?.name || '';
    const triangles = trianglesOf(mesh);
    const before = out.get(name);
    if (before) {
      const both = new Float32Array(before.length + triangles.length);
      both.set(before);
      both.set(triangles, before.length);
      out.set(name, both);
    } else out.set(name, triangles);
  });
  return out;
}

/** A grid of triangles, for asking which may touch a box. */
export class TriangleGrid {
  private readonly cells = new Map<string, number[]>();
  readonly triangles: Triangles;
  private readonly size: number;

  constructor(triangles: Triangles, size = 0.1) {
    this.triangles = triangles;
    this.size = size;
    for (let triangle = 0; triangle < triangles.length / 9; triangle += 1) {
      this.forCells(triangles, triangle, (key) => {
        let list = this.cells.get(key);
        if (!list) this.cells.set(key, (list = []));
        list.push(triangle);
      });
    }
  }

  private forCells(triangles: Triangles, triangle: number, visit: (key: string) => void): void {
    const base = triangle * 9;
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (let corner = 0; corner < 3; corner += 1) {
      for (let axis = 0; axis < 3; axis += 1) {
        const value = triangles[base + corner * 3 + axis];
        low[axis] = Math.min(low[axis], value);
        high[axis] = Math.max(high[axis], value);
      }
    }
    const [x0, y0, z0] = low.map((value) => Math.floor(value / this.size));
    const [x1, y1, z1] = high.map((value) => Math.floor(value / this.size));
    for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) for (let z = z0; z <= z1; z += 1) visit(`${x},${y},${z}`);
  }

  /** How many of `other`'s triangles cross one of this grid's. */
  crossings(other: Triangles): number {
    let hits = 0;
    const seen = new Set<number>();
    for (let triangle = 0; triangle < other.length / 9; triangle += 1) {
      seen.clear();
      let hit = false;
      this.forCells(other, triangle, (key) => {
        if (hit) return;
        for (const mine of this.cells.get(key) ?? []) {
          if (seen.has(mine)) continue;
          seen.add(mine);
          if (trianglesCross(this.triangles, mine, other, triangle)) {
            hit = true;
            return;
          }
        }
      });
      if (hit) hits += 1;
    }
    return hits;
  }
}

const edgeA = new THREE.Vector3();
const edgeB = new THREE.Vector3();
const across = new THREE.Vector3();
const toStart = new THREE.Vector3();
const lever = new THREE.Vector3();
const start = new THREE.Vector3();
const end = new THREE.Vector3();
const corner0 = new THREE.Vector3();
const corner1 = new THREE.Vector3();
const corner2 = new THREE.Vector3();

/** Does the segment start-end pass through the triangle (Möller and Trumbore)? */
function segmentCrosses(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): boolean {
  const direction = lever.subVectors(end, start);
  edgeA.subVectors(b, a);
  edgeB.subVectors(c, a);
  across.crossVectors(direction, edgeB);
  const determinant = edgeA.dot(across);
  if (Math.abs(determinant) < 1e-12) return false;
  const inverse = 1 / determinant;
  toStart.subVectors(start, a);
  const u = toStart.dot(across) * inverse;
  if (u < 0 || u > 1) return false;
  const q = toStart.cross(edgeA);
  const v = direction.dot(q) * inverse;
  if (v < 0 || u + v > 1) return false;
  const t = edgeB.dot(q) * inverse;
  return t >= 0 && t <= 1;
}

/** Do two triangles cross: an edge of either through the other. Touching flat faces do not count. */
export function trianglesCross(first: Triangles, one: number, second: Triangles, two: number): boolean {
  const pairs: [Triangles, number, Triangles, number][] = [[first, one, second, two], [second, two, first, one]];
  for (const [edges, edgeTriangle, faces, faceTriangle] of pairs) {
    const face = faceTriangle * 9;
    corner0.fromArray(faces, face);
    corner1.fromArray(faces, face + 3);
    corner2.fromArray(faces, face + 6);
    const base = edgeTriangle * 9;
    for (let edge = 0; edge < 3; edge += 1) {
      start.fromArray(edges, base + edge * 3);
      end.fromArray(edges, base + ((edge + 1) % 3) * 3);
      // The edge's own copies (corner0..2 are the face's): segmentCrosses reads start and end.
      if (segmentCrosses(corner0, corner1, corner2)) return true;
    }
  }
  return false;
}
