/** A single, local sun shadow shared by the shore and the water. The preview
 * drew the whole forest here. Only stems inside the light's reach can cast. */
import * as THREE from 'three';
import { GU, landmarkBoughMaterial, paintedCanopyMaterial } from './b2/palette.js';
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
  const ink = source.geometry.getAttribute('aInst');
  const copy = target.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute | undefined;
  let count = 0;
  // Branch detail follows the base trees in the same instance buffer.
  const trees = source.userData.treeCount ?? source.count;
  for (let i = 0; i < trees * 16; i += 16) {
    const dx = matrices[i + 12] - x;
    const dz = matrices[i + 14] - z;
    if (dx * dx + dz * dz > TREE_SHADOW_REACH * TREE_SHADOW_REACH) continue;
    // The base instance identifies the species. The extra bit marks a
    // detailed colour drawing, which must never hide the shadow caster.
    if (copy && ink) copy.setXYZW(count, ink.getX(i / 16), 0, ink.getZ(i / 16), ink.getW(i / 16) % 8);
    local.array.set(matrices.subarray(i, i + 16), count++ * 16);
  }
  target.count = count;
  local.clearUpdateRanges();
  if (count) {
    local.addUpdateRange(0, count * 16);
    local.needsUpdate = true;
    if (copy) {
      copy.clearUpdateRanges();
      copy.addUpdateRange(0, count * 4);
      copy.needsUpdate = true;
    }
  }
}

// Reuse the actual vertex program. A generic depth material turns a
// birch into a spruce and fills the transparent parts of painted foliage.
function caster(source: THREE.InstancedMesh, foliage: boolean) {
  const ink = source.material as THREE.ShaderMaterial;
  const depth = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: ink.vertexShader,
    uniforms: ink.uniforms, defines: { ...ink.defines, CASTING: 1 },
    colorWrite: false, side: THREE.DoubleSide, allowOverride: false,
    fragmentShader: foliage ? `in vec3 vL;
      flat in vec4 vInfo;
      uniform sampler2D tSprays;
      void main() {
        if (vInfo.z >= 0. && texture(tSprays, vL.xy).a * vInfo.w < .43) discard;
      }` : ink.defines.TREELINE ? `in vec2 vBranch;
      uniform sampler2D tTreeline;
      void main() {
        if (vBranch.x >= 0. && texture(tTreeline, vBranch).a < .4) discard;
      }` : 'void main() {}',
  });
  const mesh = new THREE.InstancedMesh(foliage ? source.geometry : source.geometry.clone(), depth,
    foliage ? 0 : source.instanceMatrix.count);
  if (foliage) mesh.instanceMatrix = source.instanceMatrix;
  else mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.name = foliage ? 'Leaf and stone shadows' : 'Local tree shadows';
  mesh.frustumCulled = mesh.visible = false;
  return mesh;
}

// Use the appropriate vertex program for moving and stationary foliage.
// Only vertices explicitly marked with an atlas frame can have holes.
function boughDepth(ink: THREE.ShaderMaterial) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: ink.vertexShader,
    uniforms: ink.uniforms, defines: ink.defines,
    colorWrite: false, allowOverride: false, side: THREE.DoubleSide,
    fragmentShader: `in vec3 vL;
      uniform sampler2D tBoughs;
      void main() {
        if (vL.z > 99. && texture(tBoughs, vL.xy).a < .38) discard;
      }`,
  });
}

export class LocalShadows {
  private readonly camera = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 1, 540);
  private readonly depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false });
  private readonly centre = new THREE.Vector3();
  private readonly posed = new Map<THREE.Mesh, THREE.Material>();
  private readonly boughDepth = boughDepth(paintedCanopyMaterial);
  private readonly landmarkDepth = boughDepth(landmarkBoughMaterial);
  private readonly propCasters = new Map<THREE.Mesh, THREE.Mesh>();
  private readonly hidden: THREE.Object3D[] = [];
  private target: THREE.WebGLRenderTarget | null = null;
  private local: ReturnType<typeof caster> | null = null;
  private foliage: ReturnType<typeof caster> | null = null;
  private version = -1;
  private x = Infinity;
  private z = Infinity;
  readonly stats = { size: 0, trees: 0, calls: 0, triangles: 0 };

  /** The ground is hidden for the sun pass. Reuse just the raised
   * wood and stonework. They are static and authored in world space. */
  addGroundProps(scene: THREE.Scene, trails: readonly THREE.Mesh[]): void {
    for (const trail of trails) {
      const positions = trail.geometry.getAttribute('position');
      const starts: number[] = trail.userData.shadowStarts;
      // Cull the two cairns and the rest separately. Sharing one
      // bounding sphere would keep an entire carry in the sun pass.
      for (const [j, start] of starts.entries()) {
        const end = starts[j+1] ?? positions.count;
        if (end <= start) continue;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', positions);
        geometry.setDrawRange(start, end - start);
        const box = new THREE.Box3();
        const point = new THREE.Vector3();
        for (let i = start; i < end; i++) box.expandByPoint(point.fromBufferAttribute(positions, i));
        geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
        const proxy = new THREE.Mesh(geometry, this.depth);
        proxy.userData.soil = trail.userData.contacts?.[j];
        proxy.name = 'Shadow of ' + trail.name;
        proxy.visible = proxy.matrixAutoUpdate = false;
        this.propCasters.set(proxy, trail);
        scene.add(proxy);
      }
    }
  }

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
    trees: THREE.InstancedMesh | null, excluded: readonly THREE.Object3D[], brush?: THREE.InstancedMesh): void {
    // Sample the closest marker or canoe rest. The wash fades at 23 metres.
    const timber = GU.uTimber.value;
    timber.set(0, 0, 0, 0);
    GU.tRest.value = null;
    let nearest = 48;
    if (size) for (const [proxy, trail] of this.propCasters) {
      const soil = proxy.userData.soil;
      if (!soil || !trail.visible) continue;
      const distance = Math.hypot(soil.frame.x - subject.x, soil.frame.y - subject.z);
      if (distance >= nearest) continue;
      nearest = distance;
      timber.copy(soil.frame);
      GU.tRest.value = soil.map;
    }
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
        this.local = caster(trees, false);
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
    if (brush?.visible && size >= 2048) {
      if (!this.foliage) {
        this.foliage = caster(brush, true);
        scene.add(this.foliage);
      }
      this.foliage.count = brush.count;
      this.foliage.visible = brush.count > 0;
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
      for (const [proxy, trail] of this.propCasters) proxy.visible = trail.visible;
      // The sun sees the holes between the needles, including those
      // behind the walker that the main camera temporarily parts.
      scene.traverseVisible(object => {
        if (!(object instanceof THREE.Mesh)) return;
        const depth = object.material === paintedCanopyMaterial ? this.boughDepth
          : object.material === landmarkBoughMaterial ? this.landmarkDepth : object.material.userData?.posedDepth;
        if (depth) {
          this.posed.set(object, object.material);
          object.material = depth;
        }
      });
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
      for (const proxy of this.propCasters.keys()) proxy.visible = false;
      if (this.local) this.local.visible = false;
      if (this.foliage) this.foliage.visible = false;
      for (const object of this.hidden) object.visible = true;
      this.hidden.length = 0;
      for (const [mesh, material] of this.posed) mesh.material = material;
      this.posed.clear();
    }
  }

  dispose(): void {
    for (const proxy of this.propCasters.keys()) {
      proxy.removeFromParent();
      proxy.geometry.dispose();
    }
    this.propCasters.clear();
    this.local?.removeFromParent();
    this.local?.geometry.dispose();
    this.local?.material.dispose();
    this.local?.dispose();
    this.foliage?.removeFromParent();
    this.foliage?.material.dispose();
    this.foliage?.dispose();
    if (GU.uShadeDepth.value === this.target?.depthTexture) {
      GU.uShadeDepth.value = null;
      GU.uShadeStrength.value = 0;
    }
    this.target?.dispose();
    this.boughDepth.dispose();
    this.landmarkDepth.dispose();
    this.depth.dispose();
  }
}
