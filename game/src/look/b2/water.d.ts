import type { Camera, IUniform, Mesh, Texture, Vector2, Vector3, Vector4, WebGLRenderer } from 'three';

export interface Water {
  mesh: Mesh;
  uniforms: {
    uDrift: IUniform<Vector2>;
    uBedGrid: IUniform<Vector3>;
    uWildRings: IUniform<Vector4[]>;
    uWade: IUniform<Vector4[]>;
    uShoreRings: IUniform<Vector4[]>;
    /** The shore map: ground height and roughness, baked by `look/shoremap.ts`. */
    tShore: IUniform<Texture>;
    uReflect: IUniform<number>;
  } & Record<string, IUniform>;
  /** Metres between vertices where the waves are drawn. */
  setDetail(cellSize: number): void;
  readonly cell: number;
  /** A white brush ring on the water: a paddle dip, a splash. */
  ring(x: number, z: number, strength?: number, size?: number): void;
  /** Lay the wake. Bow position, heading as a unit vector, speed. */
  update(
    seconds: number, bowX: number, bowZ: number, forwardX: number, forwardZ: number, speed: number,
    driftX?: number, driftZ?: number, halfBeam?: number, pull?: number,
  ): void;
  follow(camera: Camera, x: number, z: number): void;
  renderWake(renderer: WebGLRenderer): void;
  dispose(): void;
}
/**
 * `shore` is `shoreMapTexture(bakeShoreMap())` from `look/shoremap.ts`: the ground and the roughness the water reads.
 * The water owns it from here on and disposes of it.
 */
export function createWater(reflection: Texture, resolution: Vector2, shore: Texture): Water;
/** The shore map's GLSL (lattice, roughness, ground height) for a shore layout (`texture.userData.shore`). */
export function shoreChunk(layout: unknown): string;
/** The water surface's GLSL: the rules engine's wave sum, laid flat beyond the fine part of the mesh. Needs `shoreChunk` first. */
export const SURFACE: string;
