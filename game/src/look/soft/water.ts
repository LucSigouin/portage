/**
 * The soft water, worn by the old look's own water mesh (`b2/water.js`): the same vertices, raised by the same wave
 * sum (`SURFACE`), so the canoe floats on the water that is drawn. Its colour: the lake by depth (the shore map's
 * ground height: clear and sandy at the shore, deep out), a mirror of the land and sky (`reflection`, drawn each frame
 * by the view, or the sky's colour when the setting draws no mirror), broken by ripples that run with the wind and
 * grow with the weather, the sun's glint, foam at the shore and in the canoe's wake (the old look's wake texture).
 */
import * as THREE from 'three';
import { GU } from '../b2/palette.js';
import { SURFACE, shoreChunk } from '../b2/water.js';
import type { SoftPalette } from './palette.ts';

export interface SoftWater {
  material: THREE.ShaderMaterial;
  /** The palette's water, the light, and the mirror (null: none, the sky's colour instead). */
  update(palette: SoftPalette, reflection: THREE.Texture | null, mirror: THREE.Matrix4 | null, fog: THREE.Color, fogDensity: number): void;
}

const colour = (target: THREE.Color, value: readonly [number, number, number]): THREE.Color => target.setRGB(value[0], value[1], value[2], THREE.SRGBColorSpace);

/** `oldUniforms`: the old water's (its shore map and wake texture are read from there). */
export function createSoftWater(oldUniforms: Record<string, THREE.IUniform>, rain: { value: number }): SoftWater {
  const shore = oldUniforms.tShore.value as THREE.Texture;
  const layout = shore.userData.shore as unknown;
  const uniforms = {
    tShore: oldUniforms.tShore,
    tWake: oldUniforms.tWake,
    uWakeRect: oldUniforms.uWakeRect,
    uWave: GU.uWave,
    uWaveArea: GU.uWaveArea,
    uStorm: GU.uStorm,
    uTime: GU.uTime,
    uWind: GU.uWind,
    tSoftNoise: GU.tNoise,
    uRain: rain,
    tReflection: { value: null as THREE.Texture | null },
    uMirror: { value: 0 },
    uReflectionMatrix: { value: new THREE.Matrix4() },
    uDeep: { value: new THREE.Color() },
    uShallow: { value: new THREE.Color() },
    uFoam: { value: new THREE.Color() },
    uSky: { value: new THREE.Color() },
    uZenith: { value: new THREE.Color() },
    uKeyColour: { value: new THREE.Color() },
    uKey: { value: new THREE.Vector3(0, 1, 0) },
    uKeyShown: { value: 1 },
    uFogColour: { value: new THREE.Color() },
    uFogDensity: { value: 0.001 },
    uNight: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      ${shoreChunk(layout)}
      ${SURFACE}
      uniform mat4 uReflectionMatrix;
      varying vec3 vWorld;
      varying vec4 vMirror;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        world.y = waveSurface(world.xz);
        vWorld = world.xyz;
        vMirror = uReflectionMatrix * vec4(world.x, 0.0, world.z, 1.0);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${shoreChunk(layout)}
      uniform sampler2D tWake, tReflection, tSoftNoise;
      uniform vec3 uWakeRect;
      uniform float uTime, uRain, uMirror, uFogDensity, uKeyShown, uNight, uStorm;
      uniform vec3 uWind, uDeep, uShallow, uFoam, uSky, uZenith, uKeyColour, uKey, uFogColour;
      varying vec3 vWorld;
      varying vec4 vMirror;
      vec3 rippleNormal(vec2 p, float scale, vec2 flow) {
        vec2 q = p * scale + flow;
        float e = 0.35;
        float a = textureLod(tSoftNoise, q / 64.0, 0.0).r;
        float bx = textureLod(tSoftNoise, (q + vec2(e, 0.0)) / 64.0, 0.0).r;
        float bz = textureLod(tSoftNoise, (q + vec2(0.0, e)) / 64.0, 0.0).r;
        return vec3(a - bx, 0.0, a - bz) / e;
      }
      void main() {
        float ground = groundAt(vWorld.xz);
        float deep = clamp(-ground / 4.0, 0.0, 1.0);
        float distance = length(cameraPosition - vWorld);
        vec3 toEye = (cameraPosition - vWorld) / distance;
        // The wind: patches ruffled and patches calm; more of both as the weather turns.
        float rough = 0.35 + clamp(shoreRoughness(vWorld.xz) + uStorm, 0.0, 2.0) * 0.6;
        float patches = 0.3 + 0.7 * smoothstep(-0.35, 0.55, sin(vWorld.x * 0.021 + sin(vWorld.z * 0.017) * 2.0) * cos(vWorld.z * 0.019 - vWorld.x * 0.007));
        vec2 flow = uWind.xy * uTime * (0.25 + uWind.z * 0.05);
        vec3 n = rippleNormal(vWorld.xz, 1.9, flow * 1.9) * 0.45 + rippleNormal(vWorld.xz, 0.55, flow * 0.6) + rippleNormal(vWorld.xz, 0.14, flow * 0.2) * 1.3;
        float fade = 1.0 / (1.0 + distance / 120.0);
        vec3 normal = normalize(vec3(n.x * rough * patches * (0.6 + 0.4 * fade), 1.0, n.z * rough * patches * (0.6 + 0.4 * fade)));
        // Rain pocks the surface.
        if (uRain > 0.01) {
          float drops = textureLod(tSoftNoise, vWorld.xz * 0.9 + vec2(uTime * 7.3, uTime * 3.1), 0.0).r;
          normal = normalize(normal + vec3(drops - 0.5, 0.0, 0.5 - drops) * uRain * 0.6 * fade);
        }
        float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(toEye, normal), 0.0), 5.0);
        vec3 sky = mix(uSky, uZenith, 0.25 + 0.35 * clamp(normal.z, 0.0, 1.0));
        vec3 mirrored = sky;
        if (uMirror > 0.5) {
          vec2 shake = normal.xz * vec2(0.02, 0.06) / (1.0 + distance / 150.0);
          mirrored = texture2D(tReflection, clamp(vMirror.xy / vMirror.w + shake, 0.001, 0.999)).rgb;
        }
        vec3 body = mix(uShallow, uDeep, smoothstep(0.0, 0.55, deep));
        float through = 1.0 - smoothstep(0.0, 0.3, deep);
        vec3 c = mix(body, mirrored, clamp(fresnel * 1.1 + 0.18, 0.0, 0.92));
        vec3 halfway = normalize(uKey + toEye);
        c += uKeyColour * pow(max(dot(normal, halfway), 0.0), 280.0) * 1.6 * uKeyShown;
        // Foam: a thin line at the shore, the wake behind the canoe, whitecaps in a storm.
        float shoreFoam = smoothstep(0.05, 0.0, deep) * (0.55 + 0.45 * textureLod(tSoftNoise, vWorld.xz * 0.4 + uTime * 0.05, 0.0).r);
        vec2 wk = (vWorld.xz - uWakeRect.xy) / uWakeRect.z + 0.5;
        float wake = all(greaterThan(wk, vec2(0.0))) && all(lessThan(wk, vec2(1.0))) ? texture2D(tWake, wk).r : 0.0;
        float caps = smoothstep(0.82, 0.95, textureLod(tSoftNoise, vWorld.xz * 0.07 + flow * 0.3, 0.0).r) * smoothstep(0.4, 1.0, uStorm) * fade;
        float foam = clamp(shoreFoam * 0.8 + wake * 0.75 + caps * 0.6, 0.0, 1.0);
        c = mix(c, uFoam, foam);
        float alpha = max(mix(1.0, 0.5, through), foam);
        float fog = 1.0 - exp(-pow(distance * uFogDensity, 2.0));
        c = mix(c, uFogColour, fog);
        gl_FragColor = vec4(c, mix(alpha, 1.0, fog));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  material.name = 'soft-water';
  return {
    material,
    update(palette, reflection, mirror, fog, fogDensity) {
      colour(uniforms.uDeep.value, palette.waterDeep);
      colour(uniforms.uShallow.value, palette.waterShallow);
      colour(uniforms.uFoam.value, palette.foam);
      colour(uniforms.uSky.value, palette.horizon);
      colour(uniforms.uZenith.value, palette.zenith);
      colour(uniforms.uKeyColour.value, palette.keyColour).multiplyScalar(Math.min(1.5, palette.keyIntensity / 2));
      uniforms.uKey.value.set(...palette.key);
      uniforms.uKeyShown.value = Math.max(palette.sunShown, palette.moonShown * 0.6);
      uniforms.uNight.value = palette.night;
      uniforms.tReflection.value = reflection;
      uniforms.uMirror.value = reflection && mirror ? 1 : 0;
      if (mirror) uniforms.uReflectionMatrix.value.copy(mirror);
      uniforms.uFogColour.value.copy(fog);
      uniforms.uFogDensity.value = fogDensity;
    },
  };
}
