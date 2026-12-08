/**
 * Walk-on landmarks (wave B, the quarry): a model the player stands on keeps `SOFT_SOLID` (no near fade, no rings) but
 * gets the subject's fade back, so a loose block in front of the player never hides them; quarry stone gets its beds.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SUBJECT_FADE_FRAGMENT, disposeSoftMaterials, seeThrough } from '../../../src/look/soft/materials.ts';

function fakeShader() {
  return {
    uniforms: {},
    vertexShader: '#include <common>\nvoid main() {\n#include <project_vertex>\n}',
    fragmentShader: '#include <common>\nvoid main() {\n#include <clipping_planes_fragment>\n#include <color_fragment>\n}',
  } as unknown as THREE.WebGLProgramParametersWithUniforms;
}

function walkOnSource() {
  const source = new THREE.MeshStandardMaterial({ color: 0x8a8378 });
  source.defines = { STANDARD: '', SOFT_SOLID: 1 };
  source.userData = { soft: true };
  source.customProgramCacheKey = () => 'soft-thing-landmark';
  return source;
}

describe('soft walk-on landmarks: see-through', () => {
  it('keeps the source defines (SOFT_SOLID) and adds the subject fade after clipping', () => {
    disposeSoftMaterials();
    const source = walkOnSource();
    const material = seeThrough(source, false);
    expect(material).not.toBe(source);
    expect(material.defines?.SOFT_SOLID).toBe(1);
    expect(material.userData.softSeeThrough).toBe(true);
    const shader = fakeShader();
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    const at = shader.fragmentShader.indexOf(SUBJECT_FADE_FRAGMENT);
    expect(at).toBeGreaterThan(shader.fragmentShader.indexOf('#include <clipping_planes_fragment>'));
    expect(shader.fragmentShader).not.toContain('vSoftStone');
    expect(material.customProgramCacheKey()).toBe('soft-thing-landmark-see-through');
  });

  it('gives stone its beds only when asked, and caches one copy a source and kind', () => {
    disposeSoftMaterials();
    const source = walkOnSource();
    const stone = seeThrough(source, true);
    const shader = fakeShader();
    stone.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    expect(shader.vertexShader).toContain('vSoftStone = (modelMatrix');
    expect(shader.fragmentShader).toContain('diffuseColor.rgb *= 1. + bed');
    expect(stone.customProgramCacheKey()).toBe('soft-thing-landmark-see-through-stone');
    expect(seeThrough(source, true)).toBe(stone);
    expect(seeThrough(source, false)).not.toBe(stone);
  });
});
