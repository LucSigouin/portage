/** One small sheet of chalk drawings. The broken circle turns with the gear.
 * The sketch inside it stays readable from either side of the clearing. */
import * as THREE from 'three';
import { CAMP_RADIUS, CAMP_STATIONS } from '../data/camp.ts';
import { GU, PAL } from './b2/palette.js';

export const TILES = ['ring', ...CAMP_STATIONS, 'site'] as const;
const TILE = 192;
const CHALK = '#fff2c6';
const GOLD = '#ffda72';
const EMBER = '#e46235';
const INK = '#202b30';
export const RIM = CAMP_RADIUS * 96 / 70;
export const CENTRE = .68;

function sheet(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 4 * TILE;
  canvas.height = 2 * TILE;
  const c = canvas.getContext('2d');
  if (!c) return null;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const line = (path: Path2D, colour: string, weight: number) => {
    c.lineWidth = weight;
    c.strokeStyle = colour;
    c.stroke(path);
  };
  // Give the whole silhouette a pale edge, including the fine curls of smoke.
  // Dark sand and pale rock both have to work as a page.
  const sketch = (...parts: [string, string?, number?][]) => {
    const paths = parts.map(([d, fill, width = 8]) => ({ path: new Path2D(d), fill, width }));
    for (const { path, width } of paths) line(path, CHALK, width + 10);
    for (const { path, fill, width } of paths) {
      if (fill) {
        c.fillStyle = fill;
        c.fill(path);
      }
      line(path, INK, width);
    }
  };
  for (const [index, kind] of TILES.entries()) {
    c.setTransform(1, 0, 0, 1, index % 4 * TILE, Math.floor(index / 4) * TILE);
    switch (kind) {
      case 'ring':
        // Leave one dash out for the red, split-tailed point at local +Z.
        for (let i = 0; i < 15; i++) {
          c.save();
          c.translate(96, 96);
          c.rotate(.5 + i * (2 * Math.PI - 1) / 14);
          const dash = new Path2D(i % 3 ? 'M-7 69 Q-1 71 8 69.5' : 'M-7 70 Q0 69 9 69');
          line(dash, INK, 6.6);
          line(dash, GOLD, 3.5);
          c.restore();
        }
        sketch(['M76 158 L96 164 116 157 96 181 Z', EMBER, 4]);
        break;
      case 'fire':
        sketch(
          ['M46 133 L138 116 146 132 53 150 Z', PAL.wood],
          ['M47 115 L144 134 139 150 42 130 Z', PAL.woodLight],
          ['M95 21 Q133 51 121 76 L140 61 C164 108 126 128 96 127 C62 128 37 103 56 61 L72 78 Q68 56 95 21Z', EMBER],
          ['M96 73 Q129 116 97 125 Q67 119 96 73Z', GOLD, 5],
        );
        break;
      case 'bench':
        sketch(
          ['M62 87 L50 145 M130 85 L143 145 M56 121 L136 120', undefined, 14],
          ['M44 79 L52 59 104 60 103 80Z', PAL.woodLight],
          ['M120 74 L119 42 145 44 143 77Z', PAL.barrelBlue],
          ['M103 54 L122 54 M104 44 L103 65'],
          ['M25 75 L166 73 165 96 26 98Z', GOLD],
          ['M46 87 L78 86', undefined, 4],
        );
        break;
      case 'smoker':
        sketch(
          ['M83 48 C69 36 94 33 83 19 M111 43 C98 32 118 28 111 20'],
          ['M45 87 L96 54 145 85 144 148 47 147 Z', PAL.rustLight],
          ['M34 81 L95 44 158 80 152 92 95 63 39 93Z', PAL.barrelBlue],
          ['M64 145 L63 94 129 93 128 146Z', INK, 5],
          ['M71 108 L85 115 Q106 93 124 121 Q107 145 85 126 L70 133 Z', GOLD, 4],
          ['M111 118 L112 118', undefined, 5],
        );
        break;
      case 'forge':
        sketch(
          ['M65 53 L55 39 M94 47 L93 23 M123 53 L136 36', undefined, 10],
          ['M24 70 L132 67 Q134 84 166 88 L162 102 119 104 Q108 120 126 134 L137 134 136 149 55 149 54 134 68 133 Q84 120 69 103 Q36 99 24 70Z', PAL.tin],
          ['M28 72 L129 70 M57 134 L135 134 M69 103 L117 103', undefined, 7],
        );
        break;
      case 'bed':
        sketch(
          ['M41 132 L62 111 M42 111 L63 134 M131 132 L151 110 M130 110 L152 132', undefined, 10],
          ['M29 94 L163 92 163 112 29 115 Z', PAL.woodLight],
          ['M33 93 Q30 69 52 69 Q76 68 76 93Z', PAL.cream],
          ['M73 58 Q111 55 157 63 L160 97 73 99 Z', PAL.rust],
          ['M83 58 L84 98 M124 60 L126 96 M138 61 L140 96', undefined, 5],
        );
        break;
      case 'site':
        // Several Build buttons can share this spot before a choice is made.
        sketch(['M80 31 L112 30 113 79 160 78 161 111 112 111 111 161 79 162 80 111 31 112 30 80 80 79 Z', GOLD]);
        break;
    }
  }
  const atlas = new THREE.CanvasTexture(canvas);
  atlas.flipY = false;
  atlas.premultiplyAlpha = true;
  atlas.anisotropy = 4;
  return atlas;
}

export function chalkMaterial(): THREE.ShaderMaterial {
  const atlas = sheet();
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true,
    uniforms: { atlas: { value: atlas }, uPass: GU.uPass, fog: GU.uFogDensity },
    vertexShader: /* glsl */ `
      attribute float tile;
      uniform int uPass;
      uniform float fog;
      varying vec2 paper;
      varying float strength;
      void main() {
        // Pre-inked. Leave the pen's normal buffer and the lake mirror alone.
        if (uPass != 0) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec2 at = uv;
        if (tile > .5) {
          vec2 right = normalize(vec2(viewMatrix[0][0], viewMatrix[2][0]));
          at = vec2(dot(uv, right), dot(uv, vec2(-right.y, right.x)));
        }
        paper = (vec2(mod(tile, 4.), floor(tile / 4.)) + .5 + at * .5) / vec2(4., 2.);
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        strength = exp(eye.z * fog * .55);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D atlas;
      varying vec2 paper;
      varying float strength;
      void main() {
        gl_FragColor = texture2D(atlas, paper) * strength;
      }`,
  });
  material.addEventListener('dispose', () => atlas?.dispose());
  return material;
}
