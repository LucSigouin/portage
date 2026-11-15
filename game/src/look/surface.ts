/**
 * The numbers the shaders need to know where the water is, packed from the
 * rules engine's own tables. Pure, so the tests can check the packing against
 * `waveHeight` without a graphics card.
 *
 * `mirrorWaveSum` repeats waves.js `waveSum` and water.js `waveSurface` line for line (the two shaders take the
 * same sum, with the roughness each reads from the shore map): keep them in step.
 * The ground the water sees is not here: it is the shore map (`shoremap.ts`).
 */
import { TUNING, WAVE_TABLE } from '../data/index.ts';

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

/**
 * Seabed depth, shelf width in radii, valley wall slope, bump height. Read by no shader any more: the water takes its
 * ground from the shore map. It stays until `world-view.ts` stops setting `uGround` from it (builder 1a's line).
 */
export const GROUND_UNIFORM: Vector4Tuple = [TUNING.world.seabedDepth, TUNING.world.shelfWidth, TUNING.world.valleyWallSlope, TUNING.world.bumpHeight];

/**
 * waves.js `waveSum` and water.js `waveSurface` (inside the fine part of the water mesh), in JavaScript: the surface
 * the shaders draw. `roughness` is the shore map's, read at the point (`readShoreRoughness`).
 */
export function mirrorWaveSum(waves: Vector4Tuple[], roughness: number, storm: number, x: number, z: number): number {
  let height = 0;
  for (const wave of waves) height += wave[2] * Math.sin(wave[0] * x + wave[1] * z + wave[3]);
  return (roughness + storm) * height;
}
