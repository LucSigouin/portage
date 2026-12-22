/** A single, local sun shadow shared by the shore and the water. The preview
 * drew the whole forest here. Only stems inside the light's reach can cast. */
import * as THREE from 'three';
import { GU } from './b2/palette.js';
import type { ShadowQuality } from '../settings/index.ts';

const HALF = 48;
const REFILL = 16;
// Projecting the tilted square onto ground reaches 90 m at the corners.
// Allow room for crowns, slopes and travel between refills.
export const TREE_SHADOW_REACH = 155;
/** Vertical component before normalization, also used to bound projected shadows at the put-in. */
export const CASTING_SUN_HEIGHT = 0.82;

export function shadowSize(setting: ShadowQuality, fine: number, forest: number): number {
  if (setting === 'off' || !forest) return 0;
  return setting === 'high' && fine ? 2048 : 1024;
}

/** Copy only the local block of the packed forest. This never touches the
 * matrices or draw count used for the colour, mirror or outline passes. */
export function nearbyTrees(source: THREE.InstancedMesh, target: THREE.InstancedMesh, x: number, z: number): void {
  const matrices = source.instanceMatrix.array;
  const local = target.instanceMatrix;
  let count = 0;
  for (let i = 0; i < source.count * 16; i += 16) {
    const dx = matrices[i + 12] - x;
    const dz = matrices[i + 14] - z;
    if (dx * dx + dz * dz > TREE_SHADOW_REACH * TREE_SHADOW_REACH) continue;
    local.array.set(matrices.subarray(i, i + 16), count++ * 16);
  }
  target.count = count;
  local.clearUpdateRanges();
  if (count) {
    local.addUpdateRange(0, count * 16);
    local.needsUpdate = true;
  }
}

export class LocalShadows {
  private readonly camera = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 1, 540);
  private readonly depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false });
  private readonly centre = new THREE.Vector3();
  private readonly hidden: THREE.Object3D[] = [];
  private target: THREE.WebGLRenderTarget | null = null;
  private local: THREE.InstancedMesh | null = null;
  private version = -1;
  private x = Infinity;
  private z = Infinity;
  readonly stats = { size: 0, trees: 0, calls: 0, triangles: 0 };

  private prepare(x: number, z: number, size: number): void {
    if (this.target?.width !== size) {
      this.target?.dispose();
      const depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
      // Filter the four visibility tests around a texel, never the depths.
      depthTexture.compareFunction = THREE.LessEqualCompare;
      depthTexture.minFilter = depthTexture.magFilter = THREE.LinearFilter;
      this.target = new THREE.WebGLRenderTarget(size, size, {
        depthTexture,
        format: THREE.RedFormat, generateMipmaps: false,
      });
    }
    const light = this.camera;
    // The disk is low in the illustration. Raise the casting sun to keep the
    // shadows short, maintaining its bearing. Snap in light space to stop crawl.
    light.position.copy(GU.uSunDir.value);
    light.position.y = CASTING_SUN_HEIGHT;
    light.position.normalize().multiplyScalar(260);
    light.lookAt(0, 0, 0);
    light.updateMatrixWorld();
    const texel = (2 * HALF) / size;
    const centre = this.centre.set(x, 0, z).applyMatrix4(light.matrixWorldInverse);
    centre.x = Math.round(centre.x / texel) * texel;
    centre.y = Math.round(centre.y / texel) * texel;
    light.position.add(centre.applyMatrix4(light.matrixWorld));
    light.updateMatrixWorld();
    GU.uShadeMatrix.value.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse);
    GU.uShadeDepth.value = this.target.depthTexture;
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, subject: { x: number; z: number }, size: number,
    trees: THREE.InstancedMesh | null, excluded: readonly THREE.Object3D[]): void {
    const strength = GU.uSunGlow.value * (1 - GU.uDark.value) * (1 - GU.uVeil.value);
    const stats = this.stats;
    stats.size = stats.trees = stats.calls = stats.triangles = 0;
    GU.uShadeStrength.value = 0;
    if (!size || strength <= 0.001) {
      GU.uShadeDepth.value = null;
      if (!size && this.target) {
        this.target.dispose();
        this.target = null;
      }
      return;
    }
    const { x, z } = subject;
    this.prepare(x, z, size);
    if (trees?.visible && trees.parent?.visible) {
      if (!this.local) {
        this.local = new THREE.InstancedMesh(trees.geometry, this.depth, trees.instanceMatrix.count);
        this.local.frustumCulled = false;
        this.local.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.local.name = 'local shadow casters';
        scene.add(this.local);
      }
      if (this.version !== trees.instanceMatrix.version || Math.hypot(x - this.x, z - this.z) > REFILL) {
        nearbyTrees(trees, this.local, x, z);
        this.x = x;
        this.z = z;
        this.version = trees.instanceMatrix.version;
      }
      this.local.visible = this.local.count > 0;
      stats.trees = this.local.count;
    }
    const previous = scene.overrideMaterial;
    const target = renderer.getRenderTarget();
    for (const object of excluded) {
      if (!object.visible) continue;
      this.hidden.push(object);
      object.visible = false;
    }
    const { calls, triangles } = renderer.info.render;
    try {
      scene.overrideMaterial = this.depth;
      renderer.setRenderTarget(this.target);
      renderer.clear(false, true, false);
      renderer.render(scene, this.camera);
      stats.size = size;
      stats.calls = renderer.info.render.calls - calls;
      stats.triangles = renderer.info.render.triangles - triangles;
      GU.uShadeStrength.value = Math.min(1, strength);
    } finally {
      renderer.setRenderTarget(target);
      scene.overrideMaterial = previous;
      if (this.local) this.local.visible = false;
      for (const object of this.hidden) object.visible = true;
      this.hidden.length = 0;
    }
  }

  dispose(): void {
    this.local?.removeFromParent();
    this.local?.dispose();
    if (GU.uShadeDepth.value === this.target?.depthTexture) {
      GU.uShadeDepth.value = null;
      GU.uShadeStrength.value = 0;
    }
    this.target?.dispose();
    this.depth.dispose();
  }
}
