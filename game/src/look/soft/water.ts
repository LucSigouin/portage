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
  update(palette: SoftPalette, reflection: THREE.Texture | null, mirror: THREE.Matrix4 | null, fog: THREE.Color, fogDensity: number, lamps?: readonly THREE.PointLight[]): void;
}

/** How many of the view's lamps light the water (all of them: `LAMP_SLOTS`). */
export const WATER_LAMPS = 4;
/** A lamp's strength on the water, against three's own units on the ground (the water's body is dark: it needs more). */
export const WATER_LAMP_SHARE = 0.35 / Math.PI;

/**
 * The water's lamp uniforms from the view's point lights: where each is and where it ends (`at`), its colour times its
 * strength and its fall-off (`tint`); a light that is off leaves its slot dark.
 */
export function setWaterLamps(lamps: readonly THREE.PointLight[], at: THREE.Vector4[], tint: THREE.Vector4[]): void {
  for (let slot = 0; slot < at.length; slot += 1) {
    const lamp = lamps[slot];
    if (!lamp || !lamp.visible || lamp.intensity <= 0) {
      tint[slot].set(0, 0, 0, 2);
      continue;
    }
    at[slot].set(lamp.position.x, lamp.position.y, lamp.position.z, lamp.distance || 1e4);
    const strength = lamp.intensity * WATER_LAMP_SHARE;
    tint[slot].set(lamp.color.r * strength, lamp.color.g * strength, lamp.color.b * strength, lamp.decay);
  }
}

const colour = (target: THREE.Color, value: readonly [number, number, number]): THREE.Color => target.setRGB(value[0], value[1], value[2], THREE.SRGBColorSpace);

/** Small ripples as a normal map, made here from a few sine waves (the scene trial's): smooth at every scale. */
function rippleTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const waves = [[3, 1, 0.5], [1, 4, 0.35], [5, -2, 0.25], [-2, 7, 0.18], [7, 5, 0.12]];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let dx = 0;
      let dy = 0;
      for (const [kx, ky, amplitude] of waves) {
        const phase = ((kx * x + ky * y) / size) * Math.PI * 2;
        dx += Math.cos(phase) * amplitude * kx * 0.12;
        dy += Math.cos(phase) * amplitude * ky * 0.12;
      }
      const length = Math.hypot(dx, dy, 1);
      const at = (y * size + x) * 4;
      data[at] = Math.round(((-dx / length) * 0.5 + 0.5) * 255);
      data[at + 1] = Math.round(((-dy / length) * 0.5 + 0.5) * 255);
      data[at + 2] = 255;
      data[at + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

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
    tRipples: { value: rippleTexture() },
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
    // The lamps and fires (the view's point lights): where each is and how far it reaches, its colour times its strength.
    uLampAt: { value: Array.from({ length: WATER_LAMPS }, () => new THREE.Vector4(0, -1e4, 0, 1)) },
    uLampTint: { value: Array.from({ length: WATER_LAMPS }, () => new THREE.Vector4(0, 0, 0, 2)) },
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
      uniform sampler2D tRipples;
      uniform vec4 uLampAt[${WATER_LAMPS}];
      uniform vec4 uLampTint[${WATER_LAMPS}];
      // A lamp on the water: the lake under it lit as the ground is (with the square of the distance), and its glint.
      vec3 lampsOn(vec3 body, vec3 normal, vec3 toEye) {
        vec3 lit = vec3(0.0);
        for (int i = 0; i < ${WATER_LAMPS}; i++) {
          vec3 toLamp = uLampAt[i].xyz - vWorld;
          float range = length(toLamp);
          if (range >= uLampAt[i].w || uLampTint[i].r + uLampTint[i].g + uLampTint[i].b <= 0.0) continue;
          vec3 l = toLamp / range;
          float cut = pow(clamp(1.0 - pow(range / uLampAt[i].w, 4.0), 0.0, 1.0), 2.0);
          float reach = cut / pow(max(range, 0.3), uLampTint[i].w);
          float shine = pow(max(dot(normal, normalize(l + toEye)), 0.0), 60.0);
          lit += uLampTint[i].rgb * reach * (max(dot(normal, l), 0.0) * (body * 0.6 + 0.015) + shine * 1.2);
        }
        return lit;
      }
      vec3 rippleNormal(vec2 p, float scale, vec2 flow) {
        vec2 n = texture2D(tRipples, p * scale + flow).xy * 2.0 - 1.0;
        return vec3(n.x, 0.0, n.y);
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
        vec3 n = rippleNormal(vWorld.xz, 0.21, flow * 0.21) * 0.5 + rippleNormal(vWorld.xz, 0.045, flow * 0.05) + rippleNormal(vWorld.xz, 0.013, flow * 0.012) * 1.2;
        float fade = 1.0 / (1.0 + distance / 120.0);
        vec3 normal = normalize(vec3(n.x * rough * patches, 2.6, n.z * rough * patches));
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
          // The sun's own disc in the mirror is far brighter than anything else: kept to the sky's brightness, it reads
          // as a sheen, not a white blotch behind the canoe.
          mirrored = min(mirrored, sky * 1.25 + 0.05);
        }
        vec3 body = mix(uShallow, uDeep, smoothstep(0.0, 0.55, deep));
        float through = 1.0 - smoothstep(0.0, 0.3, deep);
        vec3 c = mix(body, mirrored, clamp(fresnel * 1.1 + 0.18, 0.0, 0.92));
        c += lampsOn(body, normal, toEye);
        vec3 halfway = normalize(uKey + toEye);
        // The sun's glint: sharp sparks on the ripples and a faint sheen round them, never a white blotch.
        float facing = max(dot(normal, halfway), 0.0);
        c += uKeyColour * min(1.0, pow(facing, 1600.0) * 0.5 + pow(facing, 160.0) * 0.02) * uKeyShown;
        // Foam: a thin line at the shore, the wake behind the canoe, whitecaps in a storm.
        float shoreFoam = smoothstep(0.05, 0.0, deep) * (0.55 + 0.45 * textureLod(tSoftNoise, (vWorld.xz * 2.0 + uTime * 0.3) / 256.0, 0.0).r);
        vec2 wk = (vWorld.xz - uWakeRect.xy) / uWakeRect.z + 0.5;
        float wake = all(greaterThan(wk, vec2(0.0))) && all(lessThan(wk, vec2(1.0))) ? texture2D(tWake, wk).r : 0.0;
        float caps = smoothstep(0.86, 0.97, textureLod(tSoftNoise, (vWorld.xz * 0.55 + flow * 2.0) / 256.0, 0.0).r) * smoothstep(0.4, 1.0, uStorm) * fade;
        // The wake as broken foam that thins behind the canoe, not a white sheet.
        wake = smoothstep(0.2, 1.0, wake) * 0.45;
        float foam = clamp(shoreFoam * 0.8 + wake + caps * 0.6, 0.0, 1.0);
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
  material.userData.soft = true;
  return {
    material,
    update(palette, reflection, mirror, fog, fogDensity, lamps) {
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
      setWaterLamps(lamps ?? [], uniforms.uLampAt.value, uniforms.uLampTint.value);
    },
  };
}
