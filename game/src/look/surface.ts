/**
 * The numbers the shaders need to know where the water is, packed from the
 * rules engine's own tables. Pure, so the tests can check the packing against
 * `waveHeight` without a graphics card.
 *
 * `mirrorWaveSum` repeats waves.js `waveSum` line for line, and
 * `mirrorMapWaveSum` repeats water.js `waveSurface`: keep each pair in step.
 * The ground the water sees is not here: it is the shore map (`shoremap.ts`).
 */
import { REGIONS, TUNING, WAVE_TABLE } from '../data/index.ts';

export type Vector4Tuple = [number, number, number, number];

/** Per wave: wavenumber × directionX, wavenumber × directionZ, amplitude, phase at `time`. */
export function waveUniforms(time: number): Vector4Tuple[] {
  // The phase is wrapped here, in double precision, so hours of play lose nothing in the shader's floats.
  return WAVE_TABLE.map((component) => [
    component.wavenumber * component.directionX,
    component.wavenumber * component.directionZ,
    component.amplitude,
    (component.phase - component.angularFrequency * time) % (Math.PI * 2),
  ]);
}

/** Per roughness band: north edge z, south edge z, roughness, roughness of the band to its south (-1: none). */
export function regionUniforms(): Vector4Tuple[] {
  return REGIONS.map((region, index) => [region.northEdgeZ, region.southEdgeZ, region.roughness, index > 0 ? REGIONS[index - 1].roughness : -1]);
}

/**
 * Seabed depth, shelf width in radii, valley wall slope, bump height. Read by no shader any more: the water takes its
 * ground from the shore map. It stays until `world-view.ts` stops setting `uGround` from it (builder 1a's line).
 */
export const GROUND_UNIFORM: Vector4Tuple = [TUNING.world.seabedDepth, TUNING.world.shelfWidth, TUNING.world.valleyWallSlope, TUNING.world.bumpHeight];

const smooth01 = (value: number): number => {
  const share = Math.max(0, Math.min(1, value));
  return share * share * (3 - 2 * share);
};

/** waves.js `waveSum`, in JavaScript: the surface the shader draws from these uniforms. */
export function mirrorWaveSum(waves: Vector4Tuple[], regions: Vector4Tuple[], regionBlend: number, storm: number, x: number, z: number): number {
  let region = z > 0 ? regions[0] : regions[regions.length - 1];
  for (const candidate of regions) if (z > candidate[0] && z <= candidate[1]) region = candidate;
  let roughness = region[2];
  if (region[3] >= 0 && region[3] < region[2]) roughness = region[3] + (region[2] - region[3]) * smooth01((region[1] - z) / regionBlend);
  let height = 0;
  for (const wave of waves) height += wave[2] * Math.sin(wave[0] * x + wave[1] * z + wave[3]);
  return (roughness + storm) * height;
}

/**
 * water.js `waveSurface`, in JavaScript, inside the fine part of the water mesh: the surface the water itself draws.
 * `roughness` is the shore map's, read at the point (`readShoreRoughness`).
 */
export function mirrorMapWaveSum(waves: Vector4Tuple[], roughness: number, storm: number, x: number, z: number): number {
  let height = 0;
  for (const wave of waves) height += wave[2] * Math.sin(wave[0] * x + wave[1] * z + wave[3]);
  return (roughness + storm) * height;
}
