// Ink & Wash — the water surface, shared by every shader that needs to know where the water is.
// It evaluates the rules engine's own wave sum (WAVE_TABLE) with the roughness of the place on the map, read from
// the shore map's second channel as the water's own shader reads it (water.js shoreRoughness: keep the two in step),
// so the drawn surface is the surface the canoe floats on in every lake. The waves arrive as uniforms from
// world-view.ts, the shore map through setShoreMap below.
import * as THREE from 'three';

export const WAVE_COUNT = 4;
// The most the chop reaches per point of roughness, metres: the amplitudes of the rules' WAVE_TABLE added up, without
// its longest wave. (Whitecaps are drawn from the chop: several of its crests are in any view, so the white on the
// water stays even. The long swell would whiten the whole view at once and clear it again, every few seconds.)
export const WAVE_CHOP = 0.092;

const vec4s = (count) => Array.from({ length: count }, () => new THREE.Vector4());

export const WAVE_UNIFORMS = {
  uWave: { value: vec4s(WAVE_COUNT) }, // wavenumber * directionX, wavenumber * directionZ, amplitude, phase right now
  tShore: { value: null }, // the shore map (look/shoremap.ts): r ground height, g roughness without weather
  uShoreMap: { value: new THREE.Vector4(0, 0, 4, 0) }, // the lattice's west x, north z, metres a cell
  uShoreSize: { value: new THREE.Vector4(1, 1, 1, 1) }, // the lattice's last column and row, the texture's width and height
  uWaveArea: { value: new THREE.Vector4(0, 0, 36, 48) }, // centre x, centre z, full-height reach, flat beyond
  uStorm: { value: 0 },
};

export const WAVES = /* glsl */ `
uniform vec4 uWave[${WAVE_COUNT}];
uniform sampler2D tShore;
uniform vec4 uShoreMap, uShoreSize;
uniform vec4 uWaveArea;
uniform float uStorm;
float waterRoughness(vec2 p){
  vec2 g = clamp((p - uShoreMap.xy) / uShoreMap.z, vec2(0.), uShoreSize.xy);
  return textureLod(tShore, (g + .5) / uShoreSize.zw, 0.).g + uStorm;
}
// the rules engine's surface, everywhere
float waveSum(vec2 p){
  float h = 0.;
  for (int i = 0; i < ${WAVE_COUNT}; i++) h += uWave[i].z * sin(dot(uWave[i].xy, p) + uWave[i].w);
  return waterRoughness(p) * h;
}
// the surface as drawn: the same sum, laid flat beyond the fine part of the water mesh
float waveSurface(vec2 p){
  float d = max(abs(p.x - uWaveArea.x), abs(p.y - uWaveArea.y));
  return waveSum(p) * (1. - smoothstep(uWaveArea.z, uWaveArea.w, d));
}
`;

// Give every shader built from WAVES the shore map to read its roughness from. `texture` is look/shoremap.ts
// `shoreMapTexture(...)`: its userData.shore says where the lattice stands in it.
export function setShoreMap(texture) {
  const layout = texture.userData.shore;
  WAVE_UNIFORMS.tShore.value = texture;
  WAVE_UNIFORMS.uShoreMap.value.set(layout.westX, layout.northZ, layout.cell, 0);
  WAVE_UNIFORMS.uShoreSize.value.set(layout.columns - 1, layout.rows - 1, layout.width, layout.height);
}
