/** A white pole against clear sky or a white surface tagged as rock or foliage.
 * A distant surface still picks up the blue of the atmosphere, so sample
 * a clean stretch of background on each row as a reference. */
import * as THREE from 'three';
import { Builder, THIN } from '../../src/look/b2/geo.js';
import { createPost } from '../../src/look/b2/post.js';

export function penStrip(height: number, distance: number, inkScale: number, hero: boolean, thickness: number, tilt = 0, ground: boolean | 'foliage' = false): number[][] {
  const width = 256;
  const renderer = new THREE.WebGLRenderer({ depth: false });
  renderer.setSize(width, height);
  renderer.setClearColor(0xffffff, 1);
  renderer.autoClear = false;
  const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 2000);
  camera.position.set(0, 100, distance);
  const pixel = 2 * distance * Math.tan(Math.PI / 6) / height;
  const builder = new Builder(1);
  builder.box(thickness * pixel, 260 * pixel, pixel, '#ffffff', { flat: true, glow: 1, pos: [0, 100, -pixel / 2], rot: [0, 0, tilt] });
  const post = createPost(renderer, camera);
  post.setSize(width, height, 1, inkScale);
  post.pen.uGrain.value = 0;
  const scene = new THREE.Scene();
  const group = new THREE.Group();
  const pole = builder.mesh();
  group.add(pole);
  scene.add(group);
  const backing = new Builder(2);
  if (ground) backing.box(640 * pixel, 640 * pixel, pixel, '#ffffff', { id: ground === 'foliage' ? THIN : 0.11, flat: true, glow: 1, pos: [0, 100, -distance] });
  const rock = ground ? backing.mesh() : null;
  if (rock) scene.add(rock);
  const water = new THREE.Mesh();
  post.render(scene, camera, water, null, false, null, hero ? group : null, [{ x: 0, y: 0, w: width, h: height }]);
  const gl = renderer.getContext();
  const data = new Uint8Array(width * 160 * 4);
  gl.readPixels(0, height / 2 - 80, width, 160, gl.RGBA, gl.UNSIGNED_BYTE, data);
  post.dispose();
  pole.geometry.dispose();
  rock?.geometry.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  // Follow the pole through subpixel positions. At zero tilt these are
  // exactly the two adjacent exterior pixels, the clear margins and centre.
  const column = (offset: number) => Array.from({ length: 160 }, (_, y) => {
    const centre = width / 2 - (y + 0.5 - 80) * Math.tan(tilt);
    const x = Math.ceil(centre + offset / Math.cos(tilt)) - 1;
    return data[(width * y + x) * 4];
  });
  const edge = thickness / 2 + 0.5;
  return [column(-edge), column(edge), column(-5.5), column(5.5), column(0), column(16)];
}
