/**
 * The animals' material: the game's own wash-and-pen shader (`b2/palette.js`, `inkMaterial`), word for word, with one
 * change in the vertex stage: each vertex is moved by its part's matrix, read from a texture the frame writes
 * (`rig.ts`, `writePose`). So every animal on screen is one mesh and one draw call a pass, and every texture of the
 * look (the wash's blooms, the hatching, the pen's waver) rides on the animal, not on the world: `position` stays the
 * bind pose, as an instanced thing's does.
 *
 * Its twin for the mirrored pass is made the way `palette.js` makes every other (`userData.mirror`).
 */
import * as THREE from 'three';
import { GU, inkMaterial } from '../b2/palette.js';

/** The line of the game's vertex shader the bone goes in front of, and the line the inputs go after. */
const WORLD_LINE = 'vec4 wp = M * vec4(position, 1.);';
const INPUT_LINE = 'in vec4 aInst;';

const BONE = /* glsl */ `
in float aBone;
uniform highp sampler2D tBones;
mat4 animalBone(){
  int row = int(aBone + .5);
  return mat4(texelFetch(tBones, ivec2(0, row), 0), texelFetch(tBones, ivec2(1, row), 0), texelFetch(tBones, ivec2(2, row), 0), texelFetch(tBones, ivec2(3, row), 0));
}`;

/** The game's vertex shader with the bone put in. Throws if the game's shader no longer has the two lines it hangs on. */
export function boneShader(source: string): string {
  if (!source.includes(WORLD_LINE) || !source.includes(INPUT_LINE)) throw new Error('animals: the game\'s vertex shader changed: look at material.ts');
  return source.replace(INPUT_LINE, `${INPUT_LINE}${BONE}`).replace(WORLD_LINE, `M = M * animalBone();\n  ${WORLD_LINE}`);
}

/** Rows of matrices the texture holds: one a part of every animal drawn. */
export const BONE_ROWS = 2048;

export function boneTexture(): THREE.DataTexture {
  const texture = new THREE.DataTexture(new Float32Array(BONE_ROWS * 4 * 4), 4, BONE_ROWS, THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export function animalMaterial(bones: THREE.Texture): THREE.ShaderMaterial {
  const uniforms = { ...GU, tBones: { value: bones } };
  const vertexShader = boneShader(inkMaterial.vertexShader);
  const [plain, mirror] = [{}, { MIRROR: 1 }].map((defines) => new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader,
    fragmentShader: inkMaterial.fragmentShader,
    uniforms,
    defines,
    side: THREE.DoubleSide,
  }));
  plain.userData.mirror = mirror;
  mirror.userData.plain = plain;
  plain.addEventListener('dispose', () => mirror.dispose());
  return plain;
}
