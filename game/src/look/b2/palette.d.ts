import type { Color, DataTexture, IUniform, ShaderMaterial, Vector2, Vector3, Vector4, Object3D } from 'three';
import type { WAVE_UNIFORMS } from './waves.js';

/** B2's colours, as display values. */
export const PAL: Record<
  | 'paper' | 'paperDeep' | 'ink' | 'inkSoft' | 'mist' | 'skyTop' | 'skyLow' | 'cloud' | 'sun' | 'waterDeep' | 'waterMid'
  | 'waterPale' | 'inkBlue' | 'foam' | 'sage' | 'sageDeep' | 'pine' | 'pineDark' | 'moss' | 'mossDeep' | 'rust' | 'rustLight'
  | 'rustDark' | 'ochre' | 'ochreLight' | 'cream' | 'canvas' | 'canvasSage' | 'granite' | 'granitePink' | 'graniteDark'
  | 'sand' | 'lichen' | 'wood' | 'woodLight' | 'woodDark' | 'driftwood' | 'bark' | 'birch' | 'iron' | 'tin' | 'slate'
  | 'barrelBlue' | 'skin' | 'glow', string>;

export function glsl(hex: string): string;

/** The uniforms every material shares: time, light, mist, pass switches, the time-of-day palette, the water surface. */
export const GU: typeof WAVE_UNIFORMS & {
  uTime: IUniform<number>;
  uLightDir: IUniform<Vector3>;
  uPaper: IUniform<Color>;
  uShadowTint: IUniform<Color>;
  uFogColor: IUniform<Color>;
  uFogDensity: IUniform<number>;
  uFlip: IUniform<number>;
  /** The mirror's reach: two texels as an angle, the water's drag of its read, 1 to leave out what no water can show. */
  uMirror: IUniform<Vector3>;
  uPass: IUniform<number>;
  uSteadyInk: IUniform<number>;
  uFine: IUniform<number>;
  uHatch: IUniform<number>;
  uPxK: IUniform<number>;
  uSc: IUniform<number>;
  uLight: IUniform<Color>;
  uSkyTop: IUniform<Color>;
  uSkyLow: IUniform<Color>;
  uCloud: IUniform<Color>;
  uCloudLight: IUniform<Color>;
  uSunColor: IUniform<Color>;
  uSunDir: IUniform<Vector3>;
  uSunGlow: IUniform<number>;
  uFarTint: IUniform<Color>;
  uOvercast: IUniform<number>;
  uWaterDeep: IUniform<Color>;
  uWaterMid: IUniform<Color>;
  uWaterPale: IUniform<Color>;
  uInkBlue: IUniform<Color>;
  uFoam: IUniform<Color>;
  uLamp: IUniform<Vector4[]>;
  uLampTint: IUniform<Vector4[]>;
  uDark: IUniform<number>;
  uWet: IUniform<number>;
  uRain: IUniform<number>;
  uWind: IUniform<Vector3>;
  uSquall: IUniform<Vector4>;
  uBreeze: IUniform<number>;
  uBell: IUniform<Vector4>;
  uVeil: IUniform<number>;
  uLowMist: IUniform<Vector2>;
  uStars: IUniform<number>;
  uAhead: IUniform<Vector4>;
  uAheadColor: IUniform<Color>;
  uAheadRain: IUniform<number>;
  uWeatherDetail: IUniform<number>;
  tNoise: IUniform<DataTexture>;
  tLitter: IUniform<DataTexture | null>;
  uLitter: IUniform<Vector3>;
  uLanding: IUniform<Vector4>;
  uDrying: IUniform<Vector4>;
  uTrout: IUniform<Vector4>;
  uCairn: IUniform<Vector4>;
  uShingle: IUniform<Vector4>;
  uWalker: IUniform<Vector4>;
  uWalls: IUniform<Vector4>;
  uFittings: IUniform<Vector4>;
  uWorkSpace: IUniform<number>;
  uShadeStrength: IUniform<number>;
  uBoots: IUniform<Vector3[]>;
  uTimber: IUniform<Vector4>;
  tRest: IUniform<DataTexture | null>;
  uHearth: IUniform<Vector4>;
  uSoles: IUniform<Vector4[]>;
  uPaws: IUniform<Vector4>;
  uContact: IUniform<number>;
  uShadeMatrix: IUniform<import('three').Matrix4>;
  uShadeDepth: IUniform<import('three').DepthTexture | null>;
};

export const NOISE: string;

/** The wash-and-pen material for everything built with `Builder`. */
export const trailMaterial: ShaderMaterial;
export const inkMaterial: ShaderMaterial;
export const cabinMaterial: ShaderMaterial;
export const cutawayMaterial: ShaderMaterial;
export const depotMaterial: ShaderMaterial;
export function forestMaterial(texture: DataTexture, painted?: import('three').CanvasTexture | null): ShaderMaterial;
export const paintedCanopyMaterial: ShaderMaterial;
export const landmarkBoughMaterial: ShaderMaterial;
export const canopyMaterial: ShaderMaterial;
export const mistMaterial: ShaderMaterial;
export function undergrowthMaterial(atlas: import('three').Texture, reach: Vector4): ShaderMaterial;

/** What a terrain preset may change. Colours are hex strings. */
export interface TerrainPreset {
  rockA: string; rockB: string; rockDark: string; lichen: string; mossA: string; mossB: string; sand: string;
  /** Moss grows where the ground is flatter than this (normal.y), above `mossFloor` metres. */
  mossSlope: number; mossFloor: number;
  /** Added to the moss rule: positive spreads the green, negative bares the rock. */
  mossBias: number;
  /** Strength of the drawn grass tufts, 0 to 1. */
  tufts: number;
  /** Metres between bedding lines, and between joints on steep faces. */
  bedSpacing: number; jointSpacing: number;
  /** The two greens of marsh, drawn where the map's marsh share (aColor.g) is over a half. */
  marshA: string; marshB: string;
  /** 1: steepness and marsh are read from the map (aColor b and g, the lake country's tiles). 0: from the mesh's normal. */
  fromMap: number;
}
export const TERRAIN_DEFAULTS: TerrainPreset;
export function terrainMaterialFor(preset?: Partial<TerrainPreset>): ShaderMaterial & { uniforms: { uMoss: IUniform<Vector4> } };
/** Put every mesh under `root` in its mirror material ('mirror': it discards below the waterline) or back in its own ('plain'). */
export function wearMaterials(root: Object3D, which: 'mirror' | 'plain'): void;
