/**
 * The material scavenge nodes are drawn in: B2's ink material, with one line
 * added to its vertex shader. A node's mesh marks each vertex with `aGone`
 * (1: only there while the node is fresh, -1: only once it is used up), and
 * the instance's used-up flag is `aInst.y`. A vertex of the wrong half is put
 * outside the view, so its triangles are never drawn.
 *
 * Same shaders, same shared uniforms, and the same twin for the mirrored pass
 * as every other ink material: nothing else in the look can tell them apart.
 */
import * as THREE from 'three';
import { inkMaterial } from '../b2/palette.js';

const DECLARED = 'in vec4 aInst;';
const PLACED = 'gl_Position = projectionMatrix * viewMatrix * wp;';
const HIDE = 'if (aGone * (aInst.y - .5) > 0.) gl_Position = vec4(0., 0., -2., 1.);';

/** The vertex shader with the used-up switch added. Throws if B2's shader no longer has the two lines it hangs on. */
export function withSpentSwitch(vertexShader: string): string {
  if (!vertexShader.includes(DECLARED) || !vertexShader.includes(PLACED)) throw new Error('The ink vertex shader has changed: world/spent.ts cannot add the used-up switch.');
  // The undergrowth helpers also assign gl_Position before main. A single
  // replacement leaves the ordinary node path showing both states at once.
  return vertexShader.replace(DECLARED, `in float aGone;\n${DECLARED}`).replaceAll(PLACED, `${PLACED}\n  ${HIDE}`);
}

const materials = new Map<THREE.ShaderMaterial, THREE.ShaderMaterial>();

function derive(source: THREE.ShaderMaterial): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: source.glslVersion,
    vertexShader: withSpentSwitch(source.vertexShader),
    fragmentShader: source.fragmentShader,
    uniforms: source.uniforms,
    defines: { ...source.defines },
    side: source.side,
  });
}

/** Reuse the base ink's cutaway where a pickup is a whole building. */
export function nodeMaterial(source = inkMaterial): THREE.ShaderMaterial {
  let material = materials.get(source);
  if (!material) {
    material = derive(source);
    const mirror = derive(source.userData.mirror as THREE.ShaderMaterial);
    material.userData.mirror = mirror;
    mirror.userData.plain = material;
    materials.set(source, material);
  }
  return material;
}

export function disposeNodeMaterial(): void {
  for (const material of materials.values()) {
    material.userData.mirror.dispose();
    material.dispose();
  }
  materials.clear();
}
