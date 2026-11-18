/**
 * A model file in the game (the Tripo trial, branch `asset-model`): read a `.glb` with three's own `GLTFLoader`, packed
 * or not (Draco and meshopt, with the decoders that ship inside the three package, served by the dev server itself:
 * `vite.config.ts`, `modelsPlugin`), fit it to the coded moose (`fit.ts`), and dress it for one of two looks
 * (`material.ts`). The file is never part of the game: it lives outside the repository, in the folder the dev server
 * serves at `MODEL_ROUTE`.
 *
 * A model file has no joints the game can move: it stands still, as it was made.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { nextId } from '../b2/geo.js';
import { PAINTED } from '../animals/sculpt.ts';
import { fitModel } from './fit.ts';
import type { Fit, Target } from './fit.ts';
import { modelMaterial, whiteTexture } from './material.ts';
import type { ModelLook } from './material.ts';

/** Where the dev server serves the model files and the decoders (`vite.config.ts`). */
export const MODEL_ROUTE = '/__models';

/** One drawn piece of the file: one mesh and one material, baked into the file's scene frame. */
export interface ModelPart {
  geometry: THREE.BufferGeometry;
  /** The colour texture, or null. Its numbers are read as they are (see material.ts). */
  map: THREE.Texture | null;
  /** The material's own colour (multiplies the texture). */
  colour: [number, number, number];
  /** The file's colours a corner, when it has them and its material asks for them. */
  cornerColours: boolean;
}

/** A file, read: its parts and what it is made of. */
export interface ModelFile {
  name: string;
  bytes: number;
  /** Milliseconds from asking for the file to its last texture decoded. */
  loadMs: number;
  parts: ModelPart[];
  triangles: number;
  /** Each colour texture's size, in pixels. */
  textures: { width: number; height: number }[];
  /** The glTF extensions the file uses (KHR_draco_mesh_compression, EXT_meshopt_compression...). */
  extensions: string[];
  /** It has a skeleton: drawn in its bind pose, still. */
  skinned: boolean;
  /** The file's generator line and its own notes (a stand-in says so in `extras.standin`). */
  generator: string;
  standin: boolean;
}

let loader: GLTFLoader | null = null;
function gltfLoader(): GLTFLoader {
  if (!loader) {
    const draco = new DRACOLoader();
    draco.setDecoderPath(`${MODEL_ROUTE}/draco/`);
    loader = new GLTFLoader();
    loader.setDRACOLoader(draco);
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader;
}

/** The first four bytes of every `.glb`. */
const GLB_MAGIC = 0x46546c67;

/** The JSON chunk of a `.glb`, or null if the bytes are not one. */
export function glbJson(bytes: ArrayBuffer): Record<string, unknown> | null {
  if (bytes.byteLength < 20) return null;
  const view = new DataView(bytes);
  if (view.getUint32(0, true) !== GLB_MAGIC) return null;
  const length = view.getUint32(12, true);
  if (view.getUint32(16, true) !== 0x4e4f534a || 20 + length > bytes.byteLength) return null;
  try {
    return JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, length))) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Read a `.glb` at an address. Throws with a plain message if it is not one, or three cannot read it. */
export async function loadModelFile(url: string): Promise<ModelFile> {
  const started = performance.now();
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`model: no file at ${url} (${response.status})`);
  const bytes = await response.arrayBuffer();
  const json = glbJson(bytes);
  if (!json) throw new Error(`model: ${url} is not a .glb file (binary glTF)`);
  const gltf = await gltfLoader().parseAsync(bytes, '');
  const parts: ModelPart[] = [];
  const textures: { width: number; height: number }[] = [];
  let skinned = false;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) skinned = true;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const groups = Array.isArray(mesh.material) && mesh.geometry.groups.length > 0 ? mesh.geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
    for (const group of groups) {
      const material = materials[group.materialIndex ?? 0] as THREE.MeshStandardMaterial;
      let geometry = mesh.geometry.clone();
      if (groups.length > 1) geometry = pickRange(geometry, group.start, group.count);
      for (const name of Object.keys(geometry.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) geometry.deleteAttribute(name);
      geometry.applyMatrix4(mesh.matrixWorld);
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      const map = material.map ?? null;
      if (map) {
        map.colorSpace = THREE.NoColorSpace;
        map.anisotropy = 4;
        map.needsUpdate = true;
        const image = map.image as { width: number; height: number };
        textures.push({ width: image.width, height: image.height });
      }
      const colour = material.color ? (material.color.toArray() as [number, number, number]) : [1, 1, 1] as [number, number, number];
      parts.push({ geometry, map, colour, cornerColours: Boolean(material.vertexColors && geometry.getAttribute('color')) });
    }
  });
  if (parts.length === 0) throw new Error(`model: ${url} has no mesh in it`);
  const asset = (json.asset ?? {}) as { generator?: string };
  const scenes = (json.scenes ?? []) as { extras?: { standin?: boolean } }[];
  return {
    name: url.split('/').pop() ?? url,
    bytes: bytes.byteLength,
    loadMs: performance.now() - started,
    parts,
    triangles: parts.reduce((sum, part) => sum + trianglesOf(part.geometry), 0),
    textures,
    extensions: (json.extensionsUsed as string[] | undefined) ?? [],
    skinned,
    generator: asset.generator ?? '',
    standin: scenes.some((scene) => scene.extras?.standin === true),
  };
}

function trianglesOf(geometry: THREE.BufferGeometry): number {
  return (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3;
}

/** One material's range of a geometry, as a geometry of its own. */
function pickRange(geometry: THREE.BufferGeometry, start: number, count: number): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const out = new THREE.BufferGeometry();
  const end = Math.min(start + count, flat.getAttribute('position').count);
  for (const [name, attribute] of Object.entries(flat.attributes)) {
    const size = attribute.itemSize;
    const array = new Float32Array((end - start) * size);
    for (let at = start; at < end; at += 1) for (let k = 0; k < size; k += 1) array[(at - start) * size + k] = attribute.getComponent(at, k);
    out.setAttribute(name, new THREE.BufferAttribute(array, size));
  }
  return out;
}

/** Every triangle's corners, three numbers a corner: what the fit measures. */
export function cornersOf(file: ModelFile): Float32Array {
  const out: number[] = [];
  for (const part of file.parts) {
    const position = part.geometry.getAttribute('position');
    const index = part.geometry.index;
    const count = index ? index.count : position.count;
    for (let at = 0; at < count; at += 1) {
      const vertex = index ? index.getX(at) : at;
      out.push(position.getX(vertex), position.getY(vertex), position.getZ(vertex));
    }
  }
  return Float32Array.from(out);
}

/** A colour texture's pixels, for the CPU (which parts are antler). Null where it cannot be read. */
export type Sampler = (u: number, v: number) => [number, number, number];

function samplerOf(map: THREE.Texture | null): Sampler | null {
  const image = map?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!image || typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0);
  const data = context.getImageData(0, 0, image.width, image.height).data;
  const flipY = map!.flipY;
  return (u, v) => {
    const x = Math.min(image.width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * image.width)));
    const vv = v - Math.floor(v);
    const y = Math.min(image.height - 1, Math.max(0, Math.floor((flipY ? 1 - vv : vv) * image.height)));
    const at = (y * image.width + x) * 4;
    return [data[at] / 255, data[at + 1] / 255, data[at + 2] / 255];
  };
}

/** The file fitted and dressed: geometry with the game's attributes, ready for either look. */
export interface PreparedModel {
  file: ModelFile;
  fit: Fit;
  parts: { geometry: THREE.BufferGeometry; map: THREE.Texture }[];
  /** Corners told to draw as antler (pale and high), of all. */
  antlerShare: number;
}

/**
 * Fit the file and give each corner what the game's shader reads: `aColor` (white under a texture, else the file's
 * colour), `aInfo` (one ink id for the whole model, the painted fur kind or antler where the texture is pale and high,
 * the axis the fur strokes run along), `aTex` (the fur's frame: the corner's own metres in the fitted frame, and a
 * seed), `aInst` (zero: not instanced).
 *
 * The fur runs along the body on the back and flanks, and down on the legs, the chest, the face and the rump (the
 * coded moose's own rule: strokes never form rings).
 */
export function prepareModel(file: ModelFile, target: Target, yawDegrees: number | null = null): PreparedModel {
  const fit = fitModel(cornersOf(file), target, yawDegrees);
  const height = fit.after.height;
  const id = nextId();
  let antler = 0;
  let total = 0;
  const parts = file.parts.map((part, partIndex) => {
    const geometry = part.geometry.clone();
    geometry.applyMatrix4(fit.matrix);
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const uv = geometry.getAttribute('uv');
    const colours = part.cornerColours ? geometry.getAttribute('color') : null;
    const count = position.count;
    const aColor = new Float32Array(count * 3);
    const aInfo = new Float32Array(count * 4);
    const aTex = new Float32Array(count * 4);
    const sample = samplerOf(part.map);
    const seed = 0.37 + partIndex * 0.21;
    for (let vertex = 0; vertex < count; vertex += 1) {
      const y = position.getY(vertex);
      const ny = normal.getY(vertex);
      const nz = normal.getZ(vertex);
      for (let k = 0; k < 3; k += 1) aColor[vertex * 3 + k] = part.colour[k] * (colours ? colours.getComponent(vertex, k) : 1);
      const texel = sample && uv ? sample(uv.getX(vertex), uv.getY(vertex)) : null;
      const shade = texel ?? [aColor[vertex * 3], aColor[vertex * 3 + 1], aColor[vertex * 3 + 2]];
      const light = shade[0] * 0.3 + shade[1] * 0.5 + shade[2] * 0.2;
      const isAntler = y > height * 0.62 && light > 0.45 && shade[0] >= shade[2];
      if (isAntler) antler += 1;
      total += 1;
      const down = Math.abs(nz) > 0.65 || y < height * 0.42 || Math.abs(ny) < 0.25 && y < height * 0.55;
      aInfo.set([id, 0, isAntler ? PAINTED.ANTLER : PAINTED.FUR, down ? 1 : 2], vertex * 4);
      aTex.set([position.getX(vertex), y, position.getZ(vertex), seed], vertex * 4);
    }
    geometry.setAttribute('aColor', new THREE.BufferAttribute(aColor, 3));
    geometry.setAttribute('aInfo', new THREE.BufferAttribute(aInfo, 4));
    geometry.setAttribute('aTex', new THREE.BufferAttribute(aTex, 4));
    geometry.setAttribute('aInst', new THREE.BufferAttribute(new Float32Array(count * 4), 4));
    if (!uv) geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    return { geometry, map: part.map ?? whiteTexture() };
  });
  return { file, fit, parts, antlerShare: total > 0 ? antler / total : 0 };
}

/** The prepared model as a drawn thing in one look: one mesh a part, sharing the prepared geometry. */
export function modelObject(prepared: PreparedModel, look: ModelLook): THREE.Group {
  const group = new THREE.Group();
  group.name = `model-${look}`;
  for (const part of prepared.parts) {
    const mesh = new THREE.Mesh(part.geometry, modelMaterial(look, part.map));
    mesh.name = `${prepared.file.name}-${look}`;
    group.add(mesh);
  }
  return group;
}

/**
 * What the file asks of the graphics card, worked out from its own sizes (WebGL cannot tell how much memory the card
 * really gives it): every buffer the prepared model uploads, and each texture with its smaller copies (a third more).
 */
export function cardBytes(prepared: PreparedModel): { geometry: number; textures: number } {
  let geometry = 0;
  for (const part of prepared.parts) {
    for (const attribute of Object.values(part.geometry.attributes)) geometry += (attribute.array as Float32Array).byteLength;
    if (part.geometry.index) geometry += (part.geometry.index.array as Uint32Array).byteLength;
  }
  const textures = prepared.file.textures.reduce((sum, texture) => sum + texture.width * texture.height * 4 * (4 / 3), 0);
  return { geometry, textures };
}
