import type { DataTexture, IUniform, Vector4 } from 'three';

export const WET_MARGIN: string;
export const WAVE_COUNT: number;
/** The most the chop reaches per point of roughness, metres: the amplitudes of the rules' `WAVE_TABLE` added up, without its longest wave. */
export const WAVE_CHOP: number;
export const WAVE_UNIFORMS: {
  uWave: IUniform<Vector4[]>;
  tShore: IUniform<DataTexture | null>;
  uShoreMap: IUniform<Vector4>;
  uShoreSize: IUniform<Vector4>;
  uWaveArea: IUniform<Vector4>;
  uStorm: IUniform<number>;
};
/** GLSL: `waterRoughness(xz)` (read from the shore map), `waveSum(xz)` (the rules engine's surface) and `waveSurface(xz)` (as drawn). */
export const WAVES: string;
/** Give every shader built from `WAVES` the shore map (`shoreMapTexture(...)` of `look/shoremap.ts`) to read its roughness from. */
export function setShoreMap(texture: DataTexture): void;
