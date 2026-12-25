/**
 * Where the heroes are on the window. The heroes (the crew and the canoe)
 * are drawn apart from the world, at the window's own size, inside one
 * rectangle of the screen per hero: its window. This file works those
 * rectangles out. See "The hero pass" in b2/post.js.
 */
import * as THREE from 'three';

/** A rectangle of the canvas in pixels, measured from the bottom left. */
export interface HeroWindow { x: number; y: number; w: number; h: number }

const worldToClip = new THREE.Matrix4();
const meshToClip = new THREE.Matrix4();
const intersection = new THREE.Vector4();
const corners = Array.from({ length: 8 }, () => new THREE.Vector4());
/** The twelve edges of a box, as pairs of corner numbers (bit 0 x, bit 1 y, bit 2 z). */
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;

/**
 * Project each part before taking their union. A single box around a canoe puts the mast's height
 * and the floats' width at the stern, much closer to the camera than either part really is.
 * Matrices must be up to date. The margin is in pixels and includes the reach of the pen.
 */
export function heroWindow(hero: THREE.Object3D, camera: THREE.Camera, width: number, height: number, margin: number): HeroWindow | null {
  worldToClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  let [left, right, bottom, top] = [Infinity, -Infinity, Infinity, -Infinity];
  const reach = ({ x, y, w }: THREE.Vector4): void => {
    left = Math.min(left, x / w);
    right = Math.max(right, x / w);
    bottom = Math.min(bottom, y / w);
    top = Math.max(top, y / w);
  };
  hero.traverseVisible((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox;
    if (!box || box.isEmpty()) return;
    meshToClip.multiplyMatrices(worldToClip, mesh.matrixWorld);
    let inside = 0;
    for (let i = 0; i < 8; i += 1) {
      const clip = corners[i].set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z, 1);
      clip.applyMatrix4(meshToClip);
      if (clip.z + clip.w >= 0) {
        reach(clip);
        inside += 1;
      }
    }
    // Only a box crossing the near plane needs its edges clipped. Include each crossing
    // before dividing by w, even when the camera is inside this part of the hero.
    if (inside === 8 || inside === 0) return;
    for (const [from, to] of EDGES) {
      const a = corners[from];
      const b = corners[to];
      const da = a.z + a.w;
      const db = b.z + b.w;
      if ((da >= 0) !== (db >= 0)) reach(intersection.lerpVectors(a, b, da / (da - db)));
    }
  });
  if (left >= 1 || right <= -1 || bottom >= 1 || top <= -1 || left > right) return null;
  const x0 = Math.max(0, Math.floor((left * 0.5 + 0.5) * width) - margin);
  const x1 = Math.min(width, Math.ceil((right * 0.5 + 0.5) * width) + margin);
  const y0 = Math.max(0, Math.floor((bottom * 0.5 + 0.5) * height) - margin);
  const y1 = Math.min(height, Math.ceil((top * 0.5 + 0.5) * height) + margin);
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

const overlap = (first: HeroWindow, second: HeroWindow): boolean =>
  first.x < second.x + second.w && second.x < first.x + first.w && first.y < second.y + second.h && second.y < first.y + first.h;

/** One window per hero on screen, with windows that overlap joined, so no pixel is drawn twice. */
export function heroWindows(heroes: readonly THREE.Object3D[], camera: THREE.Camera, width: number, height: number, margin: number): HeroWindow[] {
  const windows: HeroWindow[] = [];
  for (const hero of heroes) {
    let next = heroWindow(hero, camera, width, height, margin);
    while (next) {
      const joined: HeroWindow = next;
      const at = windows.findIndex((other) => overlap(other, joined));
      if (at < 0) break;
      const [other] = windows.splice(at, 1);
      const x = Math.min(other.x, joined.x);
      const y = Math.min(other.y, joined.y);
      next = { x, y, w: Math.max(other.x + other.w, joined.x + joined.w) - x, h: Math.max(other.y + other.h, joined.y + joined.h) - y };
    }
    if (next) windows.push(next);
  }
  return windows;
}

/**
 * Pixels to leave round a hero, at a canvas this tall. Its pen lines and foam reach 7 pixels past its outline
 * at 1080p, and the pen at such a pixel reads the ink buffer 7 pixels further still.
 */
export function heroMargin(canvasHeight: number): number {
  return Math.ceil(14 * (canvasHeight / 1080)) + 2;
}
