/**
 * Tools of the Tripo trial, run in a browser by the picture scripts (`scratch/portage/assets/tripo/tools/`), never by
 * the game: make a stand-in model file from the coded moose, and make lighter copies of a file with three's own
 * `SimplifyModifier`. Each answers the bytes of a `.glb`.
 */
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { animalMesh } from '../animals/index.ts';
import { MODEL_ROUTE, loadModelFile } from './load.ts';

async function exportGlb(scene: THREE.Object3D): Promise<ArrayBuffer> {
  const result = await new GLTFExporter().parseAsync(scene, { binary: true, maxTextureSize: 4096 });
  return result as ArrayBuffer;
}

/** A small seeded random. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * The coded moose as a textured model file, the way a model maker hands one over: its colours baked into a texture
 * (each triangle its own patch of an atlas, dabbed so the texture has a grain of its own), smooth normals, a standard
 * material. Stand-in `a`: as the game builds it (metres, facing -z). Stand-in `b`: a different file to the reader: cut
 * finer (over 20,000 triangles), in centimetres, facing +x, standing off its origin, a smaller texture saved as JPEG.
 */
export async function makeStandIn(which: 'a' | 'b'): Promise<ArrayBuffer> {
  const { mesh, dispose } = animalMesh('moose', 'rest');
  let geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', mesh.geometry.getAttribute('position').clone());
  geometry.setAttribute('normal', mesh.geometry.getAttribute('normal').clone());
  geometry.setAttribute('color', mesh.geometry.getAttribute('aColor').clone());
  dispose();
  if (which === 'b') geometry = new TessellateModifier(0.06, 3).modify(geometry);
  const triangles = geometry.getAttribute('position').count / 3;
  const side = Math.ceil(Math.sqrt(triangles));
  const size = which === 'a' ? 2048 : 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#5a4030';
  context.fillRect(0, 0, size, size);
  const cell = size / side;
  const pad = 0.18;
  const uv = new Float32Array(triangles * 3 * 2);
  const colour = geometry.getAttribute('color');
  const dab = random(which === 'a' ? 11 : 23);
  for (let triangle = 0; triangle < triangles; triangle += 1) {
    const cx = triangle % side;
    const cy = Math.floor(triangle / side);
    // uv: three's frame (v up); the exporter writes the picture the right way up for it
    const corners = [[cx + pad, cy + pad], [cx + 1 - pad, cy + pad], [cx + pad, cy + 1 - pad]];
    corners.forEach(([u, v], corner) => {
      uv[(triangle * 3 + corner) * 2] = u / side;
      uv[(triangle * 3 + corner) * 2 + 1] = v / side;
    });
    let r = 0;
    let g = 0;
    let b = 0;
    for (let corner = 0; corner < 3; corner += 1) {
      r += colour.getX(triangle * 3 + corner) / 3;
      g += colour.getY(triangle * 3 + corner) / 3;
      b += colour.getZ(triangle * 3 + corner) / 3;
    }
    const x = cx * cell;
    const y = size - (cy + 1) * cell;
    const css = (k: number): string => `rgb(${Math.round(Math.min(1, r * k) * 255)},${Math.round(Math.min(1, g * k) * 255)},${Math.round(Math.min(1, b * k) * 255)})`;
    context.fillStyle = css(1);
    context.fillRect(x, y, cell, cell);
    for (let mark = 0; mark < 3; mark += 1) {
      context.fillStyle = css(0.8 + dab() * 0.4);
      context.fillRect(x + dab() * cell * 0.7, y + dab() * cell * 0.7, cell * 0.25, cell * 0.25);
    }
  }
  geometry.deleteAttribute('color');
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const texture = new THREE.CanvasTexture(canvas);
  if (which === 'b') texture.userData.mimeType = 'image/jpeg';
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, metalness: 0 });
  const model = new THREE.Mesh(geometry, material);
  model.name = which === 'a' ? 'moose-standin-a' : 'moose-standin-b';
  const scene = new THREE.Scene();
  scene.userData = { standin: true, note: 'Not Tripo’s model: the coded moose of branch asset-pass, exported by look/model/tools.ts.' };
  if (which === 'b') {
    const holder = new THREE.Group();
    holder.name = 'offset';
    holder.position.set(300, 50, -120);
    holder.rotation.y = -Math.PI / 2;
    holder.scale.setScalar(100);
    holder.add(model);
    scene.add(holder);
  } else {
    scene.add(model);
  }
  const bytes = await exportGlb(scene);
  geometry.dispose();
  texture.dispose();
  return bytes;
}

/**
 * A lighter copy of a served file at about `triangles` triangles: each part cut by three's `SimplifyModifier` in
 * proportion, in the file's own frame, its texture kept. Answers the bytes and the triangles it came to.
 */
export async function simplifyFile(name: string, triangles: number): Promise<{ bytes: ArrayBuffer; triangles: number }> {
  const file = await loadModelFile(`${MODEL_ROUTE}/${name}`);
  const share = Math.min(1, triangles / file.triangles);
  const scene = new THREE.Scene();
  scene.userData = { simplifiedFrom: name };
  let made = 0;
  const modifier = new SimplifyModifier();
  for (const part of file.parts) {
    const source = part.geometry.clone();
    if (source.getAttribute('color')) source.deleteAttribute('color');
    // Welded first, as the modifier does: it takes the corners to take away and keeps (1 - count / corners) of the index.
    const welded = source.index ? source : mergeVertices(source);
    const remove = Math.max(0, Math.floor(welded.getAttribute('position').count * (1 - share)));
    const simple = await modifier.modify(welded, remove);
    made += (simple.index ? simple.index.count : simple.getAttribute('position').count) / 3;
    const material = new THREE.MeshStandardMaterial({ map: part.map, color: new THREE.Color(...part.colour), roughness: 0.9, metalness: 0 });
    scene.add(new THREE.Mesh(simple, material));
  }
  return { bytes: await exportGlb(scene), triangles: made };
}
