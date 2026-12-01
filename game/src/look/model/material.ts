/**
 * Two ways to draw a model file (the Tripo trial), both under the game's light and inside the game's pen:
 *
 * - `lookMaterial`: the game's look. The animals' own shader (`animals/material.ts`: the game's wash and pen word for
 *   word, plus the painted fur and antler kinds) with one change: the wash's colour is read from the file's texture
 *   instead of a colour a corner. So the three tones, the shade's hatching, the fur strokes and the pen all ride on it
 *   as they ride on the coded moose.
 * - `asIsMaterial`: as it comes. The file's own texture, lit softly by the game's light and fogged by its fog: no
 *   tones, no hatching, no fur strokes. In the ink pass it writes what every drawn thing writes, so the game's pen
 *   still outlines it, as it outlines everything on screen.
 *
 * The texture's numbers are used as they are (no sRGB decoding), as the game's hex colours are: `THREE.ColorManagement`
 * is off for the whole game (`b2/palette.js`).
 */
import * as THREE from 'three';
import { GU, NOISE, inkMaterial } from '../b2/palette.js';
import { WAVES } from '../b2/waves.js';
import { paintedShader } from '../animals/material.ts';

const UV_IN = 'in vec4 aInst;';
const UV_OUT = '  vColor = aColor;';
const BASE = '  vec3 base = vColor;\n';

/** The game's vertex shader with the texture's place passed on. Throws if the game's shader lost its lines. */
export function uvShader(source: string): string {
  if (!source.includes(UV_IN) || !source.includes(UV_OUT)) throw new Error('model: the game\'s vertex shader changed: look at model/material.ts');
  return source.replace(UV_IN, `${UV_IN}\nout vec2 vUv;`).replace(UV_OUT, `${UV_OUT}\n  vUv = uv;`);
}

/** The animals' colour stage with the wash's colour read from the texture. */
export function textureShader(source: string): string {
  const painted = paintedShader(source);
  if (painted.split(BASE).length !== 2) throw new Error('model: the game\'s fragment shader changed (base): look at model/material.ts');
  return painted
    .replace('const vec3 INK = ', 'in vec2 vUv;\nuniform sampler2D tMap;\nconst vec3 INK = ')
    .replace(BASE, '  vec3 base = vColor * texture(tMap, vUv).rgb;\n');
}

/** The ink pass of the game's own shader, cut out word for word, for the as-it-comes shader. */
export function inkPassOf(source: string): string {
  const start = source.indexOf('  if (uPass == 1) {');
  const end = source.indexOf('    return;\n  }\n', start);
  if (start < 0 || end < 0) throw new Error('model: the game\'s ink pass changed: look at model/material.ts');
  return source.slice(start, end + '    return;\n  }\n'.length);
}

function asIsFragment(): string {
  return /* glsl */ `
precision highp float;
in vec3 vColor;
in vec3 vN;
in vec3 vWorld;
in vec3 vObj;
in vec3 vL;
in vec2 vUv;
flat in vec4 vInfo;
flat in float vSpent;
layout(location = 0) out vec4 o0;
uniform vec3 uLightDir, uShadowTint, uFogColor, uLight;
uniform float uFogDensity, uFlip, uPxK, uHero, uVeil;
uniform int uPass;
uniform sampler2D tMap;
${NOISE}
${WAVES}
void main(){
#ifdef MIRROR
  if (uFlip < 0. && vWorld.y > 0.) discard;
#endif
  vec3 P = vec3(vWorld.x, vWorld.y * uFlip, vWorld.z);
  vec3 O = vObj;
  vec3 gn = normalize(vN);
  if (!gl_FrontFacing) gn = -gn;
  vec3 n = vec3(gn.x, gn.y * uFlip, gn.z);
  float dist = length(vWorld - cameraPosition);
  float id = vInfo.x;
${inkPassOf(inkMaterial.fragmentShader)}
  // the file's own colour, lit softly by the game's light: shade takes the game's shadow tint, nothing is banded
  vec3 base = vColor * texture(tMap, vUv).rgb * uLight;
  float lit = dot(n, uLightDir) * .8 + n.y * .2;
  vec3 c = mix(base * uShadowTint, base * 1.06, smoothstep(-.45, .55, lit));
  float fog = 1. - exp(-dist * uFogDensity);
  fog = clamp(fog + smoothstep(70., 320., dist) * smoothstep(7., 0., P.y) * .16 + uVeil * smoothstep(20., 130., dist) * smoothstep(10., 0., P.y) * .34, 0., 1.);
  o0 = vec4(mix(c, uFogColor, fog), 1.);
}`;
}

export type ModelLook = 'look' | 'asis';

/** A pair of materials, plain and mirrored, as `palette.js` makes every other (`userData.mirror`). */
function pair(vertexShader: string, fragmentShader: string, map: THREE.Texture): THREE.ShaderMaterial {
  const uniforms = { ...GU, tMap: { value: map } };
  const [plain, mirror] = [{}, { MIRROR: 1 }].map((defines) => new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader,
    fragmentShader,
    uniforms,
    defines,
    side: THREE.DoubleSide,
  }));
  plain.userData.mirror = mirror;
  mirror.userData.plain = plain;
  plain.addEventListener('dispose', () => mirror.dispose());
  return plain;
}

/** The material of one look, over one texture (a white one when the file has none: its colours are then a corner's). */
export function modelMaterial(look: ModelLook, map: THREE.Texture): THREE.ShaderMaterial {
  const vertex = uvShader(inkMaterial.vertexShader);
  return pair(vertex, look === 'look' ? textureShader(inkMaterial.fragmentShader) : asIsFragment(), map);
}

let white: THREE.DataTexture | null = null;
/** One white texel: the texture of a file that has none. */
export function whiteTexture(): THREE.DataTexture {
  if (!white) {
    white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    white.needsUpdate = true;
  }
  return white;
}
