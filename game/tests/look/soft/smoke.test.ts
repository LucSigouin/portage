/**
 * Chimney smoke (wave B): the models carry it as round puffs; drawn solid it read as a stack of grey balls at Odile's
 * and Tink's. Every shipped model part named smoke is marked, nothing else is, and the smoke material is see-through,
 * thins at each puff's rim, writes no depth and is pale in its own light.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SMOKE_PART } from '../../../src/look/soft/models.ts';
import { SMOKE, SMOKE_FRAGMENT, disposeSoftMaterials, softSmoke } from '../../../src/look/soft/materials.ts';

// No Node typings in this project: the one Node module needed is asked for by a plain string.
const { readFileSync } = (await import('node:fs' as string)) as { readFileSync(path: URL, encoding: 'utf8'): string };
const manifest = JSON.parse(readFileSync(new URL('../../../public/soft/models.json', import.meta.url), 'utf8')) as { id: string; parts?: string[] }[];

describe('soft chimney smoke', () => {
  it('marks every shipped smoke part (glTF names smoke, smoke_1) and no other part', () => {
    const smoky = manifest.filter((row) => row.parts?.includes('smoke')).map((row) => row.id).sort();
    // Since the canoe's models landed: the stove, the smoker and the forge smoke too, each under its two ids.
    expect(smoky).toEqual(['attachment/firebox', 'attachment/forge', 'attachment/smoker', 'landmark/farmhouse', 'landmark/forge_hearth', 'landmark/ranger_hut', 'landmark/scrap_stack', 'station/firebox', 'station/forge', 'station/smoker']);
    for (const name of ['smoke', 'smoke_1', 'Smoke.001']) expect(SMOKE_PART.test(name), name).toBe(true);
    const others = manifest.flatMap((row) => row.parts ?? []).filter((part) => part !== 'smoke');
    expect(others.filter((part) => SMOKE_PART.test(part))).toEqual([]);
    expect(others).toContain('stovepipe');
  });

  it('draws smoke see-through, rim-thinned, without depth, pale', () => {
    disposeSoftMaterials();
    const material = softSmoke();
    expect(material).toBe(softSmoke());
    expect(material.transparent).toBe(true);
    expect(material.depthWrite).toBe(false);
    expect(material.opacity).toBeLessThanOrEqual(0.7);
    expect(material.userData.softSmokeDrawn).toBe(true);
    expect(material.emissive.r).toBeGreaterThan(0.2);
    const shader = {
      uniforms: {},
      vertexShader: '#include <common>\nvoid main(){\n#include <project_vertex>\n}',
      fragmentShader: '#include <common>\nvoid main(){\n#include <alphamap_fragment>\n}',
    } as unknown as THREE.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain(SMOKE_FRAGMENT);
    expect(shader.vertexShader).toContain('vSoftRim = normalize(normalMatrix * objectNormal)');
    expect(SMOKE.rim).toBeGreaterThanOrEqual(1);
  });
});
