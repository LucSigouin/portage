/**
 * The soft sky: a dome from the haze at the horizon to the zenith, the sun's disc and glow, the moon, stars at night,
 * soft clouds that thicken with the weather and drift with the wind, and the coming weather standing upwind
 * (the old look's `uAhead`). It follows the eye, and is drawn behind everything.
 */
import * as THREE from 'three';
import { GU } from '../b2/palette.js';
import type { SoftPalette } from './palette.ts';

export interface SoftSky {
  mesh: THREE.Mesh;
  /** The palette's sky, and where the eye is. */
  update(palette: SoftPalette, eye: THREE.Vector3): void;
  /**
   * For the water's mirror: the sun's disc left out (true) or put back (false). The mirrored disc was a white blotch
   * behind the canoe at noon; the water's own glint stands for the sun on the water.
   */
  mirrorPass(on: boolean): void;
}

const colour = (target: THREE.Color, value: readonly [number, number, number]): THREE.Color => target.setRGB(value[0], value[1], value[2], THREE.SRGBColorSpace);

export function createSoftSky(): SoftSky {
  const uniforms = {
    uZenith: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSunColour: { value: new THREE.Color() },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uMoon: { value: new THREE.Vector3(0, 1, 0) },
    uShown: { value: new THREE.Vector3() },
    uCloudColour: { value: new THREE.Color() },
    uCloud: { value: 0.4 },
    uTime: GU.uTime,
    uWind: GU.uWind,
    uAhead: GU.uAhead,
    uAheadColour: { value: new THREE.Color() },
  };
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith, uHorizon, uSunColour, uSun, uMoon, uShown, uCloudColour, uAheadColour;
      uniform float uCloud, uTime;
      uniform vec3 uWind;
      uniform vec4 uAhead;
      varying vec3 vDirection;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) { float s = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vDirection);
        float up = max(d.y, 0.0);
        vec3 colour = mix(uHorizon, uZenith, pow(up, 0.55));
        // The coming weather: a band of its own colour on the upwind horizon, higher as it nears.
        float upwind = max(dot(normalize(d.xz + 1e-4), uAhead.xy), 0.0);
        float bank = uAhead.z * smoothstep(0.35, 1.0, upwind) * (1.0 - smoothstep(0.0, 0.08 + 0.25 * uAhead.z, d.y));
        colour = mix(colour, uAheadColour, bank * 0.8);
        // Stars, then the moon and the sun.
        vec2 starUv = d.xz / max(d.y, 0.05) * 180.0;
        float star = step(0.9975, hash(floor(starUv))) * smoothstep(0.02, 0.25, d.y) * uShown.z;
        colour += vec3(star * 0.9);
        float toMoon = max(dot(d, uMoon), 0.0);
        colour += vec3(0.85, 0.9, 1.0) * (smoothstep(0.99955, 0.9997, toMoon) * 1.3 + pow(toMoon, 60.0) * 0.12) * uShown.y;
        float toSun = max(dot(d, uSun), 0.0);
        colour += uSunColour * (pow(toSun, 9.0) * 0.32 + pow(toSun, 900.0) * 5.0) * uShown.x;
        // Clouds: thicker with the weather, drifting with the wind.
        vec2 drift = uWind.xy * uWind.z * uTime * 0.0015;
        vec2 cloudUv = d.xz / max(d.y, 0.06) * 0.9 + drift;
        float cover = mix(0.78, 0.38, uCloud);
        float cloud = smoothstep(cover - 0.18, cover + 0.12, fbm(cloudUv + vec2(3.1, 1.7))) * smoothstep(0.0, 0.18, d.y);
        vec3 lit = uCloudColour + uSunColour * pow(toSun, 4.0) * 0.35 * uShown.x;
        colour = mix(colour, lit, cloud * mix(0.75, 0.95, uCloud));
        // Overcast: one flat sheet over everything.
        colour = mix(colour, uCloudColour, smoothstep(0.75, 1.0, uCloud) * 0.7 * smoothstep(-0.05, 0.3, d.y));
        if (d.y < 0.0) colour = uHorizon;
        gl_FragColor = vec4(colour, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.name = 'soft-sky';
  material.userData.soft = true;
  let sunShown = 0;
  return {
    mesh,
    mirrorPass(on) {
      if (on) {
        sunShown = uniforms.uShown.value.x;
        uniforms.uShown.value.x = 0;
      } else {
        uniforms.uShown.value.x = sunShown;
      }
    },
    update(palette, eye) {
      colour(uniforms.uZenith.value, palette.zenith);
      colour(uniforms.uHorizon.value, palette.horizon);
      colour(uniforms.uSunColour.value, palette.sunColour);
      colour(uniforms.uCloudColour.value, palette.cloudColour);
      uniforms.uSun.value.set(...palette.sun);
      uniforms.uMoon.value.set(...palette.moon);
      uniforms.uShown.value.set(palette.sunShown, palette.moonShown, palette.stars);
      uniforms.uCloud.value = palette.cloud;
      const ahead = GU.uAheadColor.value as THREE.Color;
      uniforms.uAheadColour.value.setRGB(ahead.r, ahead.g, ahead.b, THREE.SRGBColorSpace).multiplyScalar(1 - palette.night * 0.7);
      mesh.position.copy(eye);
      mesh.updateMatrixWorld();
    },
  };
}
