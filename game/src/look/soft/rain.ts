/**
 * Rain in the soft look: pale streaks in a box round the eye, falling along the weather's own velocity
 * (`rainVelocity`), as many as the rain is heavy. Drawn in the world's pass, so a thing in front of the rain hides it.
 */
import * as THREE from 'three';
import { GU } from '../b2/palette.js';

const STREAKS = 9000;
const BOX = 36;

export class SoftRain {
  readonly mesh: THREE.LineSegments;
  private readonly uniforms = {
    uTime: GU.uTime,
    uVelocity: { value: new THREE.Vector3(0, -9, 0) },
    uEye: { value: new THREE.Vector3() },
    uColour: { value: new THREE.Color() },
    uShare: { value: 0 },
  };

  constructor() {
    const positions = new Float32Array(STREAKS * 2 * 3);
    const seeds = new Float32Array(STREAKS * 2 * 4);
    let s = 20261207;
    const random = (): number => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let streak = 0; streak < STREAKS; streak += 1) {
      const seed = [random() * BOX, random() * BOX, random() * BOX, random()];
      for (let end = 0; end < 2; end += 1) {
        positions.set([0, end, 0], (streak * 2 + end) * 3);
        seeds.set(seed, (streak * 2 + end) * 4);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime, uShare;
        uniform vec3 uVelocity, uEye;
        varying float vFade;
        void main() {
          vec3 fallen = aSeed.xyz + uVelocity * uTime;
          // Wrap round the eye: every streak stays in a box ${BOX} m a side centred on it.
          vec3 local = mod(fallen - uEye + ${BOX / 2}.0, ${BOX}.0) - ${BOX / 2}.0;
          vec3 world = uEye + local + uVelocity * 0.045 * position.y;
          vFade = step(aSeed.w, uShare) * (1.0 - smoothstep(${BOX / 4}.0, ${BOX / 2}.0, length(local)));
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColour;
        varying float vFade;
        void main() {
          if (vFade < 0.01) discard;
          gl_FragColor = vec4(uColour, 0.42 * vFade);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.LineSegments(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'soft-rain';
    material.userData.soft = true;
    this.mesh.renderOrder = 8;
  }

  /** `rain`: 0 dry to 1 a full storm. `velocity`: metres a second. `light`: how bright the streaks show. */
  update(rain: number, velocity: readonly [number, number, number], eye: THREE.Vector3, light: number): void {
    this.uniforms.uShare.value = Math.min(1, rain * 1.1);
    this.uniforms.uVelocity.value.set(...velocity);
    this.uniforms.uEye.value.copy(eye);
    this.uniforms.uColour.value.setRGB(0.78 * light, 0.82 * light, 0.86 * light);
    this.mesh.visible = rain > 0.02;
  }
}
