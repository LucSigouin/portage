/**
 * The soft look's surfaces. Every mesh the old look builds keeps its geometry; its material is swapped for a lit one
 * (`softSurface`): three.js's standard material, sun and sky light, soft shadows, fog, and no ink. What the old
 * shaders read from the geometry is read the same way:
 * - `aColor`: the thing's colour, a display value (turned linear here);
 * - `aInfo.y`: glow (a lamp's glass, embers), drawn as its own light;
 * - `aInst.y`: a used-up instance, washed out; `aGone`: the half of a node that does not belong to its state is not drawn;
 * - `aBone` and the bone texture: an animal's parts (`animals/material.ts`).
 * The ground's material (`TERRAIN`) carries no colour but shares: sand, marsh, steepness and forest shade
 * (`look/ground.ts`, `terrain.ts`); `softTerrain` paints those in the soft palette, with the region's own rock.
 */
import * as THREE from 'three';
import { GU } from '../b2/palette.js';

/** What a swapped material needs from its source. */
interface Flags { gone: boolean; bones: boolean; spentOnly?: boolean }

const VERTEX_INPUTS = /* glsl */ `
attribute vec3 aColor;
attribute vec4 aInfo;
attribute vec4 aInst;
varying vec3 vSoftColour;
varying float vSoftGlow;
#ifdef SOFT_GONE
attribute float aGone;
#endif
#ifdef SOFT_BONES
attribute float aBone;
uniform highp sampler2D tBones;
mat4 softBone(){
  int row = int(aBone + .5);
  return mat4(texelFetch(tBones, ivec2(0, row), 0), texelFetch(tBones, ivec2(1, row), 0), texelFetch(tBones, ivec2(2, row), 0), texelFetch(tBones, ivec2(3, row), 0));
}
#endif
`;

/**
 * A node's two halves (`world/spent.ts`): a vertex of the half that does not belong to the instance's state is put
 * outside the view. `SOFT_SPENT_ONLY`: the fresh half is never drawn (its model is drawn in its place, `dress.ts`).
 */
/**
 * A model near the eye fades out instead of filling the picture (a crown, a wall the camera stands in): gone under
 * `NEAR_FADE.gone` metres, whole from `NEAR_FADE.whole`, a screen-door dither between (still drawn opaque: no sorting).
 */
export const NEAR_FADE = { gone: 1.2, whole: 3.5 };
/**
 * Where the one the camera follows is, in the eye's space (set each frame by the view): a model between the eye and
 * them fades the same way within `SUBJECT_CLEAR` metres of the line of sight, so a wall never hides the player.
 */
export const SUBJECT_UNIFORM = { value: new THREE.Vector3(0, 0, 1e6) };
export const SUBJECT_CLEAR = { gone: 0.7, whole: 1.6 };
/**
 * The eye's and the followed one's chest height, world metres (set each frame by the view): only what stands near the
 * eye's own height fades for being near, and only what reaches toward the line of sight fades for hiding the player.
 * A floor under the eye, a bench top the camera looks down on, stays whole (the quarry's benches were dithered away
 * across the lower half of the play view). The default (far under everything) fades as before: the mirror.
 */
export const LINE_UNIFORM = { value: new THREE.Vector2(-1e6, -1e6) };
/** Under the eye by more than this, a surface never fades for being near. */
export const NEAR_FLOOR = 1.0;
/** Under the line of sight by more than this, a surface never fades for hiding the player. */
export const LINE_FLOOR = 0.9;
/** Does a surface at `height` fade for being near an eye at `eyeY`? (The shader's rule, for the tests.) */
export function nearMayFade(height: number, eyeY: number): boolean {
  return height > eyeY - NEAR_FLOOR;
}
/** Does a surface at `height`, `along` the way from the eye to the chest, fade for hiding the player? */
export function lineMayFade(height: number, eyeY: number, chestY: number, along: number): boolean {
  return height > eyeY + (chestY - eyeY) * along - LINE_FLOOR;
}
export const NEAR_FADE_VERTEX = /* glsl */ `
  vSoftEye = length(mvPosition.xyz);
  vSoftView = mvPosition.xyz;
  {
    vec4 softWorld = vec4(transformed, 1.);
    #ifdef USE_INSTANCING
      softWorld = instanceMatrix * softWorld;
    #endif
    vSoftHeight = (modelMatrix * softWorld).y;
  }
`;
export const NEAR_FADE_PARS = /* glsl */ `
uniform vec3 uSoftSubject;
uniform vec2 uSoftLine;
varying float vSoftEye;
varying vec3 vSoftView;
varying float vSoftHeight;
`;
export const NEAR_FADE_FRAGMENT = /* glsl */ `
  {
    float keep = vSoftHeight > uSoftLine.x - ${NEAR_FLOOR.toFixed(2)} ? smoothstep(${NEAR_FADE.gone.toFixed(2)}, ${NEAR_FADE.whole.toFixed(2)}, vSoftEye) : 1.;
    float reach = dot(uSoftSubject, uSoftSubject);
    float along = reach > 0. ? dot(vSoftView, uSoftSubject) / reach : 2.;
    if (along > 0. && along < 1. - 0.8 / max(sqrt(reach), 0.8) && vSoftHeight > mix(uSoftLine.x, uSoftLine.y, along) - ${LINE_FLOOR.toFixed(2)}) {
      keep = min(keep, smoothstep(${SUBJECT_CLEAR.gone.toFixed(2)}, ${SUBJECT_CLEAR.whole.toFixed(2)}, length(vSoftView - uSoftSubject * along)));
    }
    if (keep < 1.) {
      vec2 cell = mod(floor(gl_FragCoord.xy), 4.);
      float bayer = mod(cell.x * 4. + cell.y * 9., 16.) / 16. + 1. / 32.;
      if (keep < bayer) discard;
    }
  }
`;

export const HIDE_GONE = /* glsl */ `
#ifdef SOFT_GONE
  if (aGone * (aInst.y - .5) > 0.) gl_Position = vec4(0., 0., -2., 1.);
#endif
#ifdef SOFT_SPENT_ONLY
  if (aGone > 0.) gl_Position = vec4(0., 0., -2., 1.);
#endif
`;

/** A used-up instance's colour is washed toward a dry grey, as the old look washes it out. */
const VERTEX_COLOUR = /* glsl */ `
  vec3 softLinear = pow(max(aColor, vec3(0.)), vec3(2.2));
  float softLevel = dot(softLinear, vec3(.3, .55, .15));
  vSoftColour = mix(softLinear, vec3(softLevel) * .9 + .04, aInst.y * .7);
  vSoftGlow = aInfo.y * (1. - aInst.y);
`;

let thingMaterials: Map<string, THREE.MeshStandardMaterial> | null = null;

/** The lit material for things drawn from coded shapes (one per kind of source, shared). */
export function softThing(flags: Flags): THREE.MeshStandardMaterial {
  thingMaterials ??= new Map();
  const key = `${flags.gone ? 'g' : ''}${flags.bones ? 'b' : ''}${flags.spentOnly ? 's' : ''}`;
  const known = thingMaterials.get(key);
  if (known) return known;
  const material = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0, side: THREE.DoubleSide, color: 0xffffff });
  material.name = `soft-thing-${key || 'plain'}`;
  material.userData.soft = true;
  material.defines = { ...(flags.gone ? { SOFT_GONE: 1 } : {}), ...(flags.bones ? { SOFT_BONES: 1 } : {}), ...(flags.spentOnly ? { SOFT_SPENT_ONLY: 1 } : {}) };
  material.customProgramCacheKey = () => `soft-thing-${key}`;
  material.onBeforeCompile = (shader) => {
    if (flags.bones) shader.uniforms.tBones = bonesUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_INPUTS}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n#ifdef SOFT_BONES\n  objectNormal = mat3(softBone()) * objectNormal;\n#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_COLOUR}\n#ifdef SOFT_BONES\n  transformed = (softBone() * vec4(transformed, 1.)).xyz;\n#endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${HIDE_GONE}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSoftColour;\nvarying float vSoftGlow;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vSoftColour;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vSoftColour * vSoftGlow * 1.6;');
  };
  thingMaterials.set(key, material);
  return material;
}

/** The bone texture of the animals: one texture for them all (`animals/index.ts`), handed in by the first source seen. */
const bonesUniform: { value: THREE.Texture | null } = { value: null };

/** The region's colours of a terrain source material, softened: its rock kept, its moss and sand pulled to the soft palette. */
interface TerrainColours { rockA: THREE.Color; rockB: THREE.Color; moss: THREE.Color; mossDeep: THREE.Color; sand: THREE.Color; fromMap: number; mossSlope: number; mossFloor: number; mossBias: number }

const linear = (hex: string): THREE.Color => new THREE.Color(hex);
const SOFT_GRASS = linear('#5a7a34');
const SOFT_GRASS_DEEP = linear('#46632b');
const SOFT_SAND = linear('#cdb98d');

function terrainColours(source: THREE.ShaderMaterial): TerrainColours {
  const read = (name: string, fallback: string): THREE.Color => {
    const value = source.uniforms[name]?.value as THREE.Color | undefined;
    // The old look's colours are display values held as they are (it turns colour management off): turn them linear.
    return value ? new THREE.Color().setRGB(value.r, value.g, value.b, THREE.SRGBColorSpace) : linear(fallback);
  };
  const moss = read('uMossA', '#a4ad7a');
  const mossDeep = read('uMossB', '#869664');
  const vector = (source.uniforms.uMoss?.value as THREE.Vector4 | undefined) ?? new THREE.Vector4(0.86, 0.8, 0, 1);
  return {
    rockA: read('uRockA', '#b6ada3').multiplyScalar(0.95).lerp(SOFT_SAND, 0.3),
    rockB: read('uRockB', '#c9aca0').multiplyScalar(0.95).lerp(SOFT_SAND, 0.3),
    moss: SOFT_GRASS.clone().lerp(moss.multiplyScalar(0.55), 0.3),
    mossDeep: SOFT_GRASS_DEEP.clone().lerp(mossDeep.multiplyScalar(0.55), 0.3),
    sand: SOFT_SAND.clone().lerp(read('uSand', '#e2d2ab').multiplyScalar(0.85), 0.3),
    fromMap: Number(source.uniforms.uFromMap?.value ?? 0),
    mossSlope: vector.x, mossFloor: vector.y, mossBias: vector.z,
  };
}

const TERRAIN_VERTEX = /* glsl */ `
attribute vec3 aColor;
varying vec3 vSoftShares;
varying vec3 vSoftWorld;
varying float vSoftUp;
`;

const TERRAIN_FRAGMENT = /* glsl */ `
varying vec3 vSoftShares;
varying vec3 vSoftWorld;
varying float vSoftUp;
uniform sampler2D tSoftNoise;
uniform vec3 uRockA, uRockB, uMoss, uMossDeep, uSoftSand, uWetSand, uLakebed, uForestFloor, uMarsh;
uniform vec4 uMossRule;   // slope, floor, bias, from the map (1) or the mesh (0)
uniform float uWetGround;
float softNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(tSoftNoise, (i + f + .5) / 256., 0.).r; }
vec3 softGround(){
  vec3 P = vSoftWorld;
  float h = P.y;
  float n1 = softNoise(P.xz * .11 + 3.);
  float n2 = softNoise(P.xz * .55 + 9.);
  float n3 = softNoise(P.xz * .031 + 41.);
  float marsh = smoothstep(.42, .58, vSoftShares.g * uMossRule.w + (softNoise(P.xz * .21 + 33.) - .5) * .24 * step(.02, vSoftShares.g));
  float up = mix(vSoftUp, vSoftShares.b, uMossRule.w);
  float mossV = (up - uMossRule.x) + (n1 - .5) * .42 + (h - 1.6) * .03 + uMossRule.z + marsh * .5;
  float mossFloor = mix(uMossRule.y, .04, marsh);
  float moss = smoothstep(-.06, .06, mossV) * smoothstep(mossFloor - .15, mossFloor + .15, h);
  float sandV = max(vSoftShares.r, 0.) * (1. - marsh) * (1. - smoothstep(.75, 1.15, h + (n2 - .5) * .5));
  float sand = smoothstep(.42, .58, sandV);
  vec3 rock = mix(uRockA, uRockB, smoothstep(.35, .65, n1));
  rock *= .88 + .2 * n2;
  vec3 grass = mix(uMoss, uMossDeep, smoothstep(.3, .7, n3));
  // Dry, sunlit patches tens of metres across, and the small mottle of clumps.
  float dry = smoothstep(.55, .8, softNoise(P.xz * .06 + 17.));
  grass = mix(grass, uMoss * vec3(1.32, 1.22, .82), dry * .55);
  grass *= .8 + .32 * n2 * softNoise(P.xz * 1.7 + 5.);
  // The marsh's tint: a soft wash whose edge wanders (the share's own edge runs straight for tens of metres along the
  // lake data's noise line, and at full strength it read from above as a hard olive band across the forest).
  float marshTint = smoothstep(.25, .75, vSoftShares.g * uMossRule.w + (softNoise(P.xz * .045 + 61.) - .5) * .7 * step(.02, vSoftShares.g));
  grass = mix(grass, uMarsh, marshTint * .45);
  float canopy = max(-vSoftShares.r, 0.) * uMossRule.w;
  canopy += (softNoise(P.xz * .07 + 71.) - .5) * .5 * step(.02, canopy);
  grass = mix(grass, uForestFloor, smoothstep(.35, .65, canopy) * .75);
  vec3 c = mix(rock, grass, moss);
  vec3 sandColour = mix(uSoftSand, uWetSand, smoothstep(.55, .05, h)) * (.94 + .1 * n2);
  c = mix(c, sandColour, sand);
  // Under the water: sand to the lakebed with depth.
  c = mix(c, mix(uWetSand, uLakebed, smoothstep(-.1, -1.4, h)), smoothstep(.02, -.18, h));
  // Rain darkens the ground.
  c *= 1. - uWetGround * .22;
  return c;
}
`;

const terrainCache = new Map<THREE.Material, THREE.MeshStandardMaterial>();
const wetGround = { value: 0 };

/** Rain on the ground: 0 dry to 1 (the old look's `wetFor`). */
export function setWetGround(wet: number): void {
  wetGround.value = wet;
}

/** The soft ground for one terrain source material (one per region preset, and one for the lake country's tiles). */
export function softTerrain(source: THREE.ShaderMaterial): THREE.MeshStandardMaterial {
  const known = terrainCache.get(source);
  if (known) return known;
  const colours = terrainColours(source);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0, color: 0xffffff, side: THREE.FrontSide });
  material.name = 'soft-terrain';
  material.userData.soft = true;
  material.customProgramCacheKey = () => 'soft-terrain';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      tSoftNoise: GU.tNoise,
      uRockA: { value: colours.rockA }, uRockB: { value: colours.rockB }, uMoss: { value: colours.moss }, uMossDeep: { value: colours.mossDeep },
      uSoftSand: { value: colours.sand }, uWetSand: { value: linear('#9c8a66') }, uLakebed: { value: linear('#5d5c45') },
      uForestFloor: { value: linear('#3d4a22') }, uMarsh: { value: linear('#6f7d3c') },
      uMossRule: { value: new THREE.Vector4(colours.mossSlope, colours.mossFloor, colours.mossBias, colours.fromMap) },
      uWetGround: wetGround,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${TERRAIN_VERTEX}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSoftShares = aColor;\n  vSoftWorld = (modelMatrix * vec4(position, 1.)).xyz;\n  vSoftUp = normalize(mat3(modelMatrix) * normal).y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${TERRAIN_FRAGMENT}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= softGround();');
  };
  terrainCache.set(source, material);
  return material;
}

/**
 * The fade a landmark the walker stands on keeps (the quarry's benches, a dock, a dam's crest): it never fades for
 * being near the eye (the play camera rides inside the bench a row up and sees out through the block's back faces), but
 * a block that stands between the eye and the player, above the line of sight, fades as any model does: a loose block
 * never hides the player (wave B: the player was half hidden at the quarry where today's look shows them whole).
 */
/** On a walk-on landmark, only what lies this share of the way or more from the eye to the player fades for the player. */
export const WALK_ON_SEE_FROM = 0.45;
/** ... and only what lies right on the line of sight: a cliff face beside it stays whole (it showed the hill through). */
export const WALK_ON_CLEAR = { gone: 0.25, whole: 0.6 } as const;
export const SUBJECT_FADE_FRAGMENT = /* glsl */ `
  {
    float reach = dot(uSoftSubject, uSoftSubject);
    float along = reach > 0. ? dot(vSoftView, uSoftSubject) / reach : 2.;
    // Only the stretch nearer the player than the eye (WALK_ON_SEE_FROM of the way): the bench the camera rides in,
    // or the wall it hugs, stays whole; a block in front of the player fades.
    if (along > ${WALK_ON_SEE_FROM.toFixed(2)} && along < 1. - 0.8 / max(sqrt(reach), 0.8) && vSoftHeight > mix(uSoftLine.x, uSoftLine.y, along) - ${LINE_FLOOR.toFixed(2)}) {
      float keep = smoothstep(${WALK_ON_CLEAR.gone.toFixed(2)}, ${WALK_ON_CLEAR.whole.toFixed(2)}, length(vSoftView - uSoftSubject * along));
      vec2 cell = mod(floor(gl_FragCoord.xy), 4.);
      float bayer = mod(cell.x * 4. + cell.y * 9., 16.) / 16. + 1. / 32.;
      if (keep < bayer) discard;
    }
  }
`;

/**
 * Cut stone, not one flat grey: the quarry's blocks shaded by world-placed strata (the rock's beds, a few centimetres
 * to half a metre) and a slow mottle, as today's look draws its rock with marks. Shares of the model's own colour.
 */
export const STONE = { beds: 0.08, mottle: 0.1, bedMetres: 0.42 } as const;
const STONE_FRAGMENT = /* glsl */ `
  {
    float bed = sin(vSoftStone.y / ${STONE.bedMetres.toFixed(2)} * 6.2832 + sin(vSoftStone.x * 0.37 + vSoftStone.z * 0.23) * 1.7);
    float mottle = sin(vSoftStone.x * 1.3 + sin(vSoftStone.z * 0.9) * 2.0) * sin(vSoftStone.z * 1.1 - vSoftStone.y * 0.7);
    diffuseColor.rgb *= 1. + bed * ${STONE.beds.toFixed(2)} + mottle * ${STONE.mottle.toFixed(2)};
  }
`;

const seeThroughCache = new Map<string, THREE.MeshStandardMaterial>();

/**
 * A walk-on landmark's model material (`dress.ts` gives these `SOFT_SOLID`: no fade at all) with the subject's fade put
 * back (`SUBJECT_FADE_FRAGMENT`) and, for stone (`stone`), the quarry's strata. Cached by source.
 */
export function seeThrough(source: THREE.MeshStandardMaterial, stone: boolean): THREE.MeshStandardMaterial {
  const key = `${source.uuid}#${stone ? 's' : ''}`;
  const known = seeThroughCache.get(key);
  if (known) return known;
  const material = source.clone();
  // A standard material's copy puts its own defines back (`STANDARD` alone): the source's (SOFT_SOLID, SOFT_GONE) kept.
  material.defines = { ...source.defines };
  material.name = `${source.name}-see-through${stone ? '-stone' : ''}`;
  material.userData = { ...source.userData, soft: true, softSeeThrough: true };
  const base = source.onBeforeCompile.bind(source);
  const baseKey = source.customProgramCacheKey.bind(source);
  material.customProgramCacheKey = () => `${baseKey()}-see-through${stone ? '-stone' : ''}`;
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    if (stone) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSoftStone;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n  vSoftStone = (modelMatrix * vec4(transformed, 1.)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSoftStone;')
        .replace('#include <color_fragment>', `#include <color_fragment>\n${STONE_FRAGMENT}`);
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${SUBJECT_FADE_FRAGMENT}`);
  };
  seeThroughCache.set(key, material);
  return material;
}

/**
 * The night's colour (wave B): by moonlight the eye loses colour, so at night every soft surface's own colour is taken
 * toward its grey by `NIGHT_GREY` of the night's depth and the cold moon and sky light paint it blue. A green lawn read
 * green under the blue light (green takes little blue); today's look washes the night blue. A lamp or a fire still
 * lights the grey warm, so the firelight keeps its colour. `NIGHT_UNIFORM` is the palette's night (0 day, 1 deep night).
 */
export const NIGHT_GREY = 0.7;
export const NIGHT_UNIFORM = { value: 0 };
export const NIGHT_FRAGMENT = /* glsl */ `
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .55, .15))), uSoftNight * ${NIGHT_GREY.toFixed(2)});
`;
/** The share of a surface's own colour left at a night's depth (the shader's rule, for the tests). */
export function nightGrey(colour: readonly [number, number, number], night: number): [number, number, number] {
  const level = colour[0] * 0.3 + colour[1] * 0.55 + colour[2] * 0.15;
  const share = Math.min(1, Math.max(0, night)) * NIGHT_GREY;
  return [colour[0] + (level - colour[0]) * share, colour[1] + (level - colour[1]) * share, colour[2] + (level - colour[2]) * share];
}

/**
 * Puts the night's grey into a soft material, in place, once (`userData.softNight`): its own shader step runs first,
 * then the grey once the colour is known (just before the light takes it: every own step has painted it by then). Its program key gains `-night`, so it is built again.
 */
export function nightWash(material: THREE.Material): void {
  if (material.userData.softNight || !(material as THREE.MeshStandardMaterial).isMeshStandardMaterial) return;
  material.userData.softNight = true;
  const base = material.onBeforeCompile;
  const ownKey = material.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey;
  const baseKey = ownKey ? material.customProgramCacheKey.bind(material) : () => base.toString();
  material.customProgramCacheKey = () => `${baseKey()}-night`;
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer);
    shader.uniforms.uSoftNight = NIGHT_UNIFORM;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSoftNight;')
      .replace('#include <lights_physical_fragment>', `${NIGHT_FRAGMENT}\n#include <lights_physical_fragment>`);
  };
  material.needsUpdate = true;
}

/**
 * A chimney's smoke (wave B): the models carry it as round puffs, drawn solid they read as a stack of grey balls. Here
 * see-through, pale, thinning to nothing at each puff's rim (where the eye looks along its surface),
 * no shadow, a little light of its own (`SMOKE.glow`: smoke against the sky is pale, not a dark stain): a soft plume.
 */
export const SMOKE = { opacity: 0.6, rim: 1.5, colour: '#e6e4de', glow: 0.35 } as const;
let smokeMaterial: THREE.MeshStandardMaterial | null = null;
export function softSmoke(): THREE.MeshStandardMaterial {
  if (smokeMaterial) return smokeMaterial;
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(SMOKE.colour), roughness: 1, metalness: 0, transparent: true, opacity: SMOKE.opacity, depthWrite: false,
    side: THREE.FrontSide, emissive: new THREE.Color(SMOKE.colour).multiplyScalar(SMOKE.glow),
  });
  material.name = 'soft-smoke';
  material.userData = { soft: true, softSmokeDrawn: true };
  material.customProgramCacheKey = () => 'soft-smoke';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSoftRim;\nvarying vec3 vSoftLook;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vSoftRim = normalize(normalMatrix * objectNormal);\n  vSoftLook = -mvPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSoftRim;\nvarying vec3 vSoftLook;')
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>\n${SMOKE_FRAGMENT}`);
  };
  smokeMaterial = material;
  return material;
}
export const SMOKE_FRAGMENT = /* glsl */ `
  diffuseColor.a *= pow(abs(dot(normalize(vSoftRim), normalize(vSoftLook))), ${SMOKE.rim.toFixed(2)});
`;

/** What a source material becomes: a soft one, or null when the soft look leaves it as it is (effects, marks, the sky). */
export function softSurface(source: THREE.Material): THREE.Material | null {
  if (source.userData.soft) return source;
  const shader = source as THREE.ShaderMaterial;
  if (!shader.isShaderMaterial || typeof shader.vertexShader !== 'string') return null;
  if (shader.defines?.TERRAIN) return softTerrain(shader);
  const vertex = shader.vertexShader;
  if (!vertex.includes('in vec3 aColor')) return null;
  const bones = vertex.includes('animalBone');
  if (bones && !bonesUniform.value) bonesUniform.value = (shader.uniforms.tBones?.value as THREE.Texture | undefined) ?? null;
  return softThing({ gone: vertex.includes('in float aGone'), bones });
}

/** Every material the soft look made, for disposal. */
export function disposeSoftMaterials(): void {
  for (const material of thingMaterials?.values() ?? []) material.dispose();
  for (const material of terrainCache.values()) material.dispose();
  for (const material of seeThroughCache.values()) material.dispose();
  smokeMaterial?.dispose();
  smokeMaterial = null;
  thingMaterials = null;
  terrainCache.clear();
  seeThroughCache.clear();
}
