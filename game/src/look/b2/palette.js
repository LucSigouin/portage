// Ink & Wash — palette, shared uniforms and the two surface materials.
// Everything that defines "what colour and how it is shaded" lives here.
// (The pen marks drawn inside a wash are in detail.js.)
import * as THREE from 'three';
import { DETAIL, KIND } from './detail.js';
import { CABIN } from './cabin.js';
import { WAVES, WAVE_UNIFORMS } from './waves.js';

// Colours are authored as display values and used as-is (flat washes, no PBR).
THREE.ColorManagement.enabled = false;

export const PAL = {
  // paper + ink
  paper: '#f3ebd9',
  paperDeep: '#e6dbc3',
  ink: '#2a2b33',
  inkSoft: '#5b5f6b',
  // air
  mist: '#e0e2d8',
  skyTop: '#c6d0cf',
  skyLow: '#eee7d6',
  cloud: '#b4c0c4',
  sun: '#fbf3dc',
  // water
  waterDeep: '#587b90',
  waterMid: '#7f9eab',
  waterPale: '#b7c9c9',
  inkBlue: '#36566b',
  foam: '#fcf9f0',
  // greens
  sage: '#93a88a',
  sageDeep: '#6d866b',
  pine: '#4d6759',
  pineDark: '#3b524b',
  moss: '#a4ad7a',
  mossDeep: '#869664',
  // warm accents
  rust: '#b5553a',
  rustLight: '#cd7c5d',
  rustDark: '#8b3f2e',
  ochre: '#d5a542',
  ochreLight: '#e6c877',
  // cloth
  cream: '#efe6cf',
  canvas: '#e7dabd',
  canvasSage: '#a9b397',
  // stone
  granite: '#b6ada3',
  granitePink: '#c9aca0',
  graniteDark: '#8d8886',
  sand: '#e2d2ab',
  lichen: '#c8b77a',
  // wood
  wood: '#b28b5e',
  woodLight: '#d2b385',
  woodDark: '#7a5a40',
  driftwood: '#cfc7b8',
  bark: '#5d4b42',
  birch: '#f1ebdc',
  // metal + misc
  iron: '#4b4d57',
  tin: '#abb2b3',
  slate: '#6b8396',
  barrelBlue: '#55778f',
  skin: '#e8c7a6',
  glow: '#ffd98a',
};

export function glsl(hex) {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
}

// Shared by every material in the scene. Sky/lighting module owns the values.
export const GU = {
  uTime: { value: 0 },
  uShadeMatrix: { value: new THREE.Matrix4() },
  uShadeDepth: { value: null },
  uShadeStrength: { value: 0 },
  tLitter: { value: null },
  uLitter: { value: new THREE.Vector3() },
  uWalker: { value: new THREE.Vector4(0, 0, 0, 0) },
  uWalls: { value: new THREE.Vector4(4.4, 4.4, 4.4, 4.4) },
  uFittings: { value: new THREE.Vector4(4.4, 4.4, 4.4, 0) },
  uWorkSpace: { value: 0 },
  uBoots: { value: [new THREE.Vector3(), new THREE.Vector3()] },
  uPaws: { value: new THREE.Vector4(0, 0, 0, 0) },
  uContact: { value: 0 },
  uLightDir: { value: new THREE.Vector3(-0.52, 0.74, -0.42).normalize() },
  uPaper: { value: new THREE.Color(PAL.paper) },
  uShadowTint: { value: new THREE.Color('#8e97b6') },
  uFogColor: { value: new THREE.Color(PAL.mist) },
  uFogDensity: { value: 0.0025 }, // lighter than B (0.0036): the middle distance keeps its contrast
  uFlip: { value: 1 }, // -1 while the mirrored reflection pass renders
  // the mirror's reach (post.js sets it each frame): x, the angle two of the mirror sheet's texels span, radians;
  // y, the most the water's drag of its read can move it, as radians times metres (water.js: amp falls as 1 / d);
  // z, 1 to leave out what no water can show, 0 to shade every mirrored pixel as before (?mirrorcull=0)
  uMirror: { value: new THREE.Vector3(0, 0, 0) },
  uPass: { value: 0 }, // 0 colour, 1 ink buffer (normal, id, line wobble), 2 reflection colour (no fine pen work)
  uSteadyInk: { value: 0 }, // the centred pen uses the wobble channel to mark objects
  uFine: { value: 1 }, // fine strokes and hatching; the frame-rate ladder turns them off before it touches resolution
  uHero: { value: 0 }, // 1 while the hero pass fills its ink buffer: hero texels are marked, so the pen knows what a hero touches; 2 while it marks the crew's (post.js CREW_LAYER)
  uHatch: { value: 1 },
  uPxK: { value: 0.00086 }, // metres per pixel per metre of distance (set on resize)
  uSc: { value: 1 }, // drawing height / 1080: pen widths scale with the sheet
  // ---- time of day (set by daylight.ts through world-view.ts; the defaults are B2's misty morning) ----
  uLight: { value: new THREE.Color(1, 1, 1) }, // multiplies every lit wash
  uSkyTop: { value: new THREE.Color(PAL.skyTop) },
  uSkyLow: { value: new THREE.Color(PAL.skyLow) },
  uCloud: { value: new THREE.Color(PAL.cloud) },
  uCloudLight: { value: new THREE.Color(PAL.paper) },
  uSunColor: { value: new THREE.Color(PAL.sun) },
  uSunDir: { value: new THREE.Vector3(0.35, 0.115, 0.93).normalize() }, // where the sun is painted (not the shading light)
  uSunGlow: { value: 1 },
  uFarTint: { value: new THREE.Color(1, 1, 1) }, // multiplies the painted far ridges
  uOvercast: { value: 0 },
  uWaterDeep: { value: new THREE.Color(PAL.waterDeep) },
  uWaterMid: { value: new THREE.Color(PAL.waterMid) },
  uWaterPale: { value: new THREE.Color(PAL.waterPale) },
  uInkBlue: { value: new THREE.Color(PAL.inkBlue) },
  uFoam: { value: new THREE.Color(PAL.foam) },
  // ---- lamps and weather (set by lamps.ts and weather.ts through world-view.ts; the defaults are a dry, clear day) ----
  uLamp: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, // each lamp: where it is, and how far its light reaches in metres (0: out)
  uLampTint: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, // its colour and strength
  uDark: { value: 0 }, // the share of lamp light that shows: 0 in daylight, 1 at night
  uWet: { value: 0 }, // rain on the ground and the wood: 0 dry to 1
  uRain: { value: 0 }, // 0 dry, 0.6 steady rain, 1 a full storm
  uWind: { value: new THREE.Vector3(0, -1, 0) }, // the way the wind blows (x, z, unit) and its speed in metres a second
  uSquall: { value: new THREE.Vector4(0, -1, 0, 0) }, // travel bearing x,z, approach, shared game seconds
  uBreeze: { value: 1 },
  uBell: { value: new THREE.Vector4() },
  uVeil: { value: 0 }, // fog weather: 0 clear air to 1
  uLowMist: { value: new THREE.Vector2() }, // strength and paint seconds
  uStars: { value: 0 },
  uAhead: { value: new THREE.Vector4(0, -1, 0, 0) }, // where the next weather comes from (x, z, unit), how near it is (0 to 1), how low its cloud lies (fog: 1)
  uAheadColor: { value: new THREE.Color(PAL.cloud) },
  uAheadRain: { value: 0 }, // the next weather's rain, drawn as a veil under its cloud
  uWeatherDetail: { value: 1 }, // 1 draws the weather's fine work (rings, whitecaps), 0 sheds it: the ladder's first rung
  ...WAVE_UNIFORMS,
};

// One small random texture feeds every noise lookup (a bilinear tap is value noise, and far cheaper than hashing).
const noiseData = new Uint8Array(256 * 256 * 4);
{
  let s = 20261110;
  for (let i = 0; i < noiseData.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    noiseData[i] = s >>> 24;
  }
}
const noiseTex = new THREE.DataTexture(noiseData, 256, 256, THREE.RGBAFormat);
noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
noiseTex.minFilter = noiseTex.magFilter = THREE.LinearFilter;
noiseTex.needsUpdate = true;
GU.tNoise = { value: noiseTex };

export const NOISE = /* glsl */ `
uniform sampler2D tNoise;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec4 vnoise4(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return textureLod(tNoise, (i + f + .5) / 256., 0.); }
float vnoise(vec2 p){ return vnoise4(p).r; }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<3;i++){ s += a*vnoise(p); p = p*2.03 + 17.3; a *= .5; } return s / .875; }
`;

// Soften the whole treeline before the put-in grove ends at 560 m. The lake,
// solid objects and the pen must lose contrast together, even on clear days.
export const HORIZON_MIST = /* glsl */ `
float horizonMist(float metres) {
  return smoothstep(165., 545., metres);
}
`;

// Two shallow washes in lake coordinates. Share the density on the
// banks and the water so the edge doesn't stop at the lapping line.
export const LAKE_MIST = /* glsl */ `
${HORIZON_MIST}
uniform vec2 uLowMist;
float lowMist(vec3 p, float dist) {
  if (uLowMist.x <= 0. || dist < 19. || p.y > 6.) return 0.;
  float reach = smoothstep(19., 94., dist) * uLowMist.x;
  vec2 q = p.xz - uLowMist.y * vec2(.28, .08);
  float bank = vnoise(q * .031);
  float ragged = vnoise(q * .09 + vec2(.02 * uLowMist.y, 9.));
  float h = p.y - 1.16 * (bank - .5) - .39 * (ragged - .5);
  float low = 1. - smoothstep(.14, 1.43, abs(h - .47));
  float high = 1. - smoothstep(.18, 1.13, abs(h - 2.53));
  float run = smoothstep(.28,.72, bank + .23 * (ragged - .5));
  // Thin pockets open first. Denser strips linger in the hollows
  // through sunrise. Both banks and lake use the same clearing.
  reach *= smoothstep(.16 * (1. - run), .44 - .18 * run, uLowMist.x);
  return reach * ((.22 + .59 * run) * low + (.49 - .28 * run) * high);
}
`;

// Wind moves across the lake and the bank in one continuous field. About
// 10 m/s, 12 seconds between crests, with an uneven pause between pushes.
// All passes sample the same world coordinates. No camera-relative phase.
export const SQUALL = /* glsl */ `
uniform vec4 uSquall;
float stormGust(vec2 p) {
  float phase = uSquall.w * .51 - dot(p, uSquall.xy) * .051;
  float across = dot(p, vec2(-uSquall.y, uSquall.x));
  float roll = .5 + .5 * sin(phase + .38 * sin(.43 * phase + across * .024));
  return roll * roll * roll * (.87 + .13 * sin(.63 * phase));
}
`;

const VERT = /* glsl */ `
#include <skinning_pars_vertex>
in vec3 aColor;
in vec4 aInfo;   // ink id, glow, kind, long axis
in vec4 aTex;    // piece-local metres + seed
in vec4 aInst;   // per instance: ink id shift (0..1), washed-out share (used-up loot), noise offset. Zero when not instanced.
out vec3 vColor;
out vec3 vN;
out vec3 vWorld;
out vec3 vObj;
out vec3 vL;
flat out vec4 vInfo;
flat out float vSpent;
#ifdef TERRAIN
in vec4 aSoil;
out vec4 vSoil;
#endif
#ifdef DEPOT
in float aSection;
uniform vec4 uFittings;  // roof, peg board, wheel, bar taken
uniform vec4 uWalls;
flat out float vCut;
#endif
#if defined(USE_INSTANCING) && !defined(UNDERGROWTH) && !defined(CANOPY)
${WAVES}
#elif defined(UNDERGROWTH) || defined(CANOPY) || defined(CABIN)
uniform float uStorm;
#endif
#if defined(UNDERGROWTH) || defined(CANOPY) || defined(CABIN)
uniform vec4 uWalker;
uniform float uWorkSpace;
uniform float uTime;
uniform vec3 uWind;
uniform float uBreeze;
${SQUALL}
vec2 breeze(vec2 root) {
  float fair = (.036 + .012 * uWind.z) * (.66 + .34 * sin(uTime * .59 + dot(root, vec2(.028, .017))));
  float push = uStorm > 0. ? .035 + .53 * stormGust(root) : fair;
  return uBreeze * uWind.xy * mix(fair, push, uStorm);
}
#endif
${CABIN}
#ifdef UNDERGROWTH
attribute float aCompanion;
attribute vec4 aBough;
uniform vec4 uReach;
uniform vec4 uPaws;
uniform float uSprayRows;

// Join the three sides of a tapered branch. The end of one ring is
// the beginning of the next, including while the whole fork fades.
void branch(mat4 M) {
  float corner = aTex.z + 1. + aTex.y;
  vec2 ring = corner == 1. ? vec2(.53, .9) : corner == 2. ? vec2(-1., 0.) : vec2(.53, -.9);
  float size = mix(1., -1. - aInst.x, aTex.x) * (1. - smoothstep(5., 10., distance(aInst.yz, uReach.xy)));
  vec4 wp = M * vec4(aTex.x, ring * size, 1.);
  vWorld = wp.xyz;
  vObj = wp.xyz;
  vN = mat3(M) * vec3(0., ring);
  vColor = vec3(mix(.57, 1., ring.x * .65 + .65));
  // One pen line around the whole limb, none across its elbows.
  vInfo = vec4(.5, 0., 0., 1.);
  vSpent = 0.;
  vec2 grain = mix(vec2(.04), vec2(.96), aTex.xy);
  vL = vec3(grain.x * .25, (floor(float(BARK_CELL) * .25) + grain.y) / uSprayRows, .16);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
#endif
void main(){
#ifdef USE_INSTANCING
  mat4 M = modelMatrix * instanceMatrix;
#else
  mat4 M = modelMatrix;
#endif
  #ifdef UNDERGROWTH
  if (aInst.x < 0.) {
    branch(M);
    return;
  }
  // Fade the painted sprays together, including in the mirror. Never
  // multiply their dimensions by distance: a whole tree shares one root.
  vec2 root = M[3].xz;
  // A soft plant uses the same art on both faces, so its companion
  // byte holds its range. Let the tall bank colours last a little longer.
  float reach = aInst.w > .5 ? uReach.w : aCompanion;
  float falloff = aInst.w < .5 && reach > uReach.z ? .75 : .59;
  float coverage = 1. - smoothstep(reach * (falloff + .13 * aInst.z), reach - 2., distance(root, uReach.xy));
  if (coverage <= 0.) {
    gl_Position = vec4(0., 0., -2., 1.);
    return;
  }
  // A camera orbit may pass behind the walking limit. Part the
  // foreground along the line to the player, including wide low fans.
  vec2 focus = uWalker.w > 0. ? uWalker.xz : uReach.xy;
  vec2 view = cameraPosition.xz - focus;
  float width = length(M[0].xz);
  vec2 gust = mix(.71,.32,aInst.w) * breeze(root);
  // Saplings and dense evergreens share one stem up to the leader.
  bool crown = aInst.x == float(SPRUCE_CELL) || aInst.x == float(CEDAR_CELL) || aInst.x == float(TAMARACK_CELL);
  bool shrub = aInst.w > .5 && aCompanion != aInst.x;
  vec3 stem = position;
  float lowFan = max(0., aTex.z);
  float skirt = aInst.w * lowFan;
  float cell = aTex.z < 0. && shrub ? aCompanion : lowFan > .5 ? aInst.y : aInst.x;
  vec2 sprayUV = aTex.xy;
  vec3 sight = cameraPosition - M[3].xyz;
  float range = max(length(sight), .01);
  // A short leafy spray behind the lower fronds. A second upright
  // wooden fork here would make a flat cross.
  bool matAtFork = aInst.x > float(BARK_CELL);
  bool roots = matAtFork || (aInst.x >= float(FIRST_ROOT) && aInst.x <= float(LAST_ROOT));
  // The bank beyond the walking limit has view-dependent silhouettes.
  // On the path every fan stays rooted at its planted size, even edge-on.
  bool soft = aInst.w < .5 || roots;
  float steep = soft ? 0. : smoothstep(.39, .89, sight.y / range);
  if (roots && aTex.z < 0.) cell = matAtFork ? aInst.y : float(BARK_CELL) + 1. + min(2., floor(3. * aInst.z));
  if ((roots || shrub) && aInst.z < .5) sprayUV.x = 1. - sprayUV.x;
  if (crown) {
    // Ease an end-on branch into the stem without changing its height
    // there. Scaling a whole fan independently splits the trunk in two.
    vec2 facing = normalize((mat3(M) * vec3(normal.x, 0., normal.z)).xz);
    float across = abs(dot(facing, sight.xz)) / max(.01, length(sight.xz));
    // At head height the eye can look down at a root but still see
    // the branches edge-on. Open them fully only above the crown.
    vec3 toBough = sight - vec3(0., .48 * abs(M[1].y), 0.);
    float over = soft ? 0. : smoothstep(.36, .87, toBough.y / max(.01, length(toBough)));
    float openBough = soft ? 1. : mix(smoothstep(.28, .62, across), 1., over);
    stem = mix(vec3(0., aTex.y - .114, 0.), aBough.xyz, openBough);
    stem.x += (aInst.z - .5) * .094 * stem.y;
    // Carry the cedar's longer fork on the low, outward-facing side.
    // Alternate which way the tamarack's sparse side faces.
    bool fork = aInst.x == float(CEDAR_CELL) && aTex.z != 0.;
    if (aInst.x == float(TAMARACK_CELL) && aInst.z < .5) fork = true;
    sprayUV.x = .5 + (fork ? -aBough.w : aBough.w);
    cell = aInst.x;
    // From the hill, look over the shoulders of the boughs. Roll the
    // outer tips apart while holding the shared leader and foot together.
    stem.xz += vec2(-aBough.z, aBough.x) * (aTex.y - .28) * over;
    stem.xz *= 1. - .16 * over;
  } else {
    // Shrub shoots open away from one another. Only plants with different
    // upright drawings fork like this. Keep the other trunks together.
    float shoot = shrub || (roots && !matAtFork) ? 1. - lowFan : 0.;
    float leanScale = 1. - aInst.w + 1.68 * skirt + shoot;
    if (!roots) leanScale += steep * (1.27 - .62 * lowFan) * (1. - .67 * shoot) * (1. - .64 * skirt);
    // Narrow the skirt as it leans out to keep the same radial clearance.
    float span = 1. - .28 * skirt;
    float rise = 1. - .63 * skirt;
    vec2 axis = normalize(normal.xz);
    // Align the skirt with the root at soil level, .114 up its .34 lean.
    float lean = aInst.w * leanScale * (lowFan > .5 ? .34 : aTex.z < 0. ? .26 : .1);
    stem.xz = span * stem.xz + axis * ((leanScale - span) * dot(axis, stem.xz) - .114 * lean);
    // Flare one shoulder of the shrub, keeping the lower stems together
    // and the taller sides at different heights around the root.
    if (shrub || roots) {
      stem.xz += axis * (aTex.x - .5) * aTex.y * (.13 + aInst.z * .18);
      rise *= .96 + (aTex.x - .5) * (.28 - .44 * aInst.z);
      if (roots) span = .78 + .13 * aInst.z;
      else span = lowFan > .5 ? .86 : 1.;
      stem.xz *= span;
    }
    // The painted jackpine stem bends left by about four texels in its
    // lower quarter. Centre that stroke on both fans to avoid two trunks.
    if (aInst.x == float(JACKPINE_CELL) && aTex.z < .5) {
      stem.xz += vec2(axis.y, -axis.x) * (.002 + .061 * aTex.y);
    }
    // Tilting into view must not widen the path-side planting envelope.
    if (aInst.w > .5) stem.xz *= .65 / max(.65, length(stem.xz));
    stem.y *= rise;
    // Looking down a sloping leaf can show an edge even when the bearing
    // is broadside. Count the lean, scale and wind, including beyond the
    // walking limit where the biggest fans are several metres wide.
    if (!soft) {
      vec3 face = mat3(M) * normal;
      face.y *= leanScale * width * width / max(.0001, rise * M[1].y * M[1].y);
      face.y -= .886 * dot(face.xz, gust);
      float broadside = abs(dot(normalize(face), sight)) / range;
      float cover = mix(smoothstep(.146, .45, broadside), 1., .72 * steep);
      if (shrub) {
        // Seen edge-on, close the leaves into their twig. Pulling the
        // entire shoot down to the soil here makes it blink on a turn.
        stem.xz *= mix(.22, 1., cover);
      } else {
        stem.xz *= mix(.26, 1., cover);
      }
    }
  }
  bool bendShrub = shrub && uWalker.w > 0. && uWorkSpace == 0.;
  float along = dot(root - focus, view) / max(.01, dot(view, view));
  vec2 clearance = root - focus - view * clamp(along, 0., 1.);
  float offset = length(clearance);
  // Never scale roots to get them out of the camera's way. Leave
  // branches full size and open a window only in the obstructing pixels.
  bool walkThrough = uWalker.w > 0.;
  vec4 wp = M * vec4(stem, 1.);
  // Keep the stems rooted. Only the soft tips give way around an ankle
  // or a passing hare. Shrubs past the walking limit stay solid.
  if (aInst.w < .5 && aTex.y > .5) {
    vec2 brush = root - uReach.xy;
    float weight = 1. - smoothstep(.12, 1.02, length(brush));
    vec2 track = root - uPaws.xz;
    float stepAway = uPaws.w > 0. ? 1. - smoothstep(.05, .78, length(track)) : 0.;
    vec2 lean = weight * brush + stepAway * track;
    float tip = max(0., wp.y - M[3].y);
    wp.xz += lean * min(.47, .54 * tip);
  }
  wp.xz += abs(wp.y - M[3].y) * aTex.y * gust;
  if (bendShrub) {
    // Fold only the reaching tips away from the walker and sightline.
    // Pin the foot by taking the same amount off both lower corners.
    vec2 away = clearance / max(.01, offset);
    float run = dot(wp.xz - root, away);
    float roomToLean = max(.025, offset - .52);
    float bent = max(-roomToLean, run);
    if (aTex.y < .5) bent = min(bent, roomToLean);
    wp.xz += away * (bent - run);
  }
  // At a crossing the same point on two fans needs the same wash,
  // height tint and ink wobble, even when their atlas coordinates differ.
  vec3 local = wp.xyz - M[3].xyz;
  float level = mix(aTex.y, .114 + local.y / M[1].y, aInst.w);
  vL = vec3((vec2(mod(cell, 4.), floor(cell * .25)) + sprayUV) / vec2(4., uSprayRows), level);
  vColor = mix(vec3(.67, .78, .75), vec3(1.04,1.02,.96), level) * (.9 + .2 * aInst.z);
  vInfo = vec4(.99609375, 0., walkThrough ? 1. : 0., coverage);
  vSpent = 0.;
  // Shade one round crown. A normal per sheet cuts a dark crease
  // straight through the leaves wherever two fans cross.
  vN = vec3(local.x, width * .27, local.z);
  vObj = mix(position, local / width, aInst.w) + aInst.z * 10.;
  vWorld = wp.xyz;
  #else
  // Crew portraits turn above their collars in both the hero and mirror
  // passes. Keep the grain and pen marks in the drawing's original frame.
  #ifdef USE_SKINNING
  mat4 portrait = skinWeight.x * getBoneMatrix(skinIndex.x) + skinWeight.y * getBoneMatrix(skinIndex.y);
  M = M * (bindMatrixInverse * portrait * bindMatrix);
  #endif
  vec4 wp = M * vec4(position, 1.);
  #if defined(USE_INSTANCING) && !defined(CANOPY)
  // A rod stands on the bank. Only the cork and hanging line move. Use
  // one sample for the whole cork so the stripe and spindle stay rigid.
  if (aInst.w < 0. && position.z < -2.39) {
    vec3 cork = (M * vec4(.57, .22, -2.628, 1.)).xyz;
    float drop = waveSurface(cork.xz) + .023 - cork.y;
    wp.y += drop * clamp((1.68 - position.y) / 1.29, 0., 1.);
  }
  #endif
  #ifdef CANOPY
  float reach = distance(M[3].xz, cameraPosition.xz);
  if (reach < 92.) {
    float h = max(0., wp.y - M[3].y);
    // Short, flexible reed stems and the less yielding tree trunks.
    float stiffness = aInfo.x > .99 && h < 2. ? .54 : .026;
    // Bow continuously from a pinned root, with the longest lever at
    // the leader. A hard cap here made the tops move as a rigid block.
    float flex = h * h * stiffness;
    wp.xz += breeze(M[3].xz) * (6. * flex / (6. + flex)) * (1. - smoothstep(46., 92., reach));
  }
  #endif
  vWorld = wp.xyz;
  vObj = position + aInst.z * vec3(37.1, 11.3, 23.7);   // each instance gets its own stretch of the object-anchored noise
  vN = mat3(M) * normal;
  vColor = aColor;
  float id = aInfo.x;
  // instances of one mesh must not share ink ids, or two neighbours would merge: shift each one's ids (never the THIN id)
  if (aInst.x > 0. && id < .99) id = (16. + mod(floor(id * 2048. + .5) - 16. + floor(aInst.x * 2003.), 2003.)) / 2048.;
  vInfo = vec4(id, aInfo.y, aInfo.z, aTex.w + aInst.z);
  #ifdef CABIN
  vec3 fittingNormal = normal;
  fittings(M, wp, fittingNormal, vColor, vInfo.y);
  vN = mat3(M) * fittingNormal;
  vWorld = wp.xyz;
  #endif
  vSpent = aInst.y;
  // turn the local frame so x runs along the piece (grain, lay, brush drag)
  #ifdef TERRAIN
    vL = aTex.xyz;
    vSoil = aSoil;
  #else
    vL = aInfo.w < .5 ? aTex.xyz : aInfo.w < 1.5 ? aTex.yzx : aTex.zxy;
  #endif
  #endif
  gl_Position = projectionMatrix * viewMatrix * wp;
#ifdef DEPOT
  // The nail stays on the peg board after the crew takes the bar.
  if (aSection == 7. && uFittings.w > .5) gl_Position = vec4(0., 0., -2., 1.);
  vCut = 5.;
  #ifndef MIRROR
  if (aSection >= 1. && aSection <= 4.) vCut = uWalls[int(aSection) - 1];
  if (aSection == 5.) vCut = uFittings.x;
  if (aSection == 6. || aSection == 7.) vCut = uFittings.y;
  if (aSection == 8.) vCut = uFittings.z;
  #endif
#endif
}`;

// One depth map, projected onto the land and lake with a soft edge at its limit.
export const SHADOW_WASH = /* glsl */ `
uniform highp sampler2DShadow uShadeDepth;
uniform mat4 uShadeMatrix;
uniform float uShadeStrength;
float shadowWash(vec3 point) {
  if (uShadeStrength <= 0.) return 0.;
  vec3 p = (uShadeMatrix * vec4(point, 1.)).xyz * .5 + .5;
  float fade = 1. - smoothstep(.37, .492, max(abs(p.x - .5), abs(p.y - .5)));
  if (fade <= 0.) return 0.;
  float pitch = .62 / float(textureSize(uShadeDepth, 0).x);
  p.z -= .000045;
  // Four overlapping bilinear comparison taps. Never snap to a whole texel
  // as a boot or the edge of a tree moves through the light.
  vec3 d = vec3(pitch, pitch, 0.);
  vec3 e = vec3(pitch, -pitch, 0.);
  float lit = texture(uShadeDepth, p + d) + texture(uShadeDepth, p - d)
            + texture(uShadeDepth, p + e) + texture(uShadeDepth, p - e);
  return fade * uShadeStrength * (1. - .25 * lit);
}
`;

const FRAG = /* glsl */ `
precision highp float;
in vec3 vColor;
in vec3 vN;
in vec3 vWorld;
in vec3 vObj;
in vec3 vL;
flat in vec4 vInfo;
flat in float vSpent;
#ifdef TERRAIN
in vec4 vSoil;
#endif
#ifdef DEPOT
flat in float vCut;
#endif
layout(location = 0) out vec4 o0;

#ifdef UNDERGROWTH
uniform sampler2D tSprays;
#endif
#if defined(TERRAIN) || defined(UNDERGROWTH)
${SHADOW_WASH}
#endif
uniform vec3 uLightDir, uPaper, uShadowTint, uFogColor, uLight;
uniform float uFogDensity, uFlip, uTime, uFine, uHatch, uPxK, uSc, uHero, uDark, uWet, uVeil;
uniform vec3 uMirror;
#if defined(CUTAWAY) || defined(UNDERGROWTH) || defined(CANOPY)
uniform vec4 uWalker;
uniform float uWorkSpace;
#endif
uniform vec4 uLamp[4];
uniform vec3 uBoots[2];
uniform vec4 uPaws;
uniform float uContact;
uniform vec4 uLampTint[4];
uniform int uPass;
uniform float uSteadyInk;
${NOISE}
${LAKE_MIST}
${DETAIL}
${WAVES}
#ifdef TERRAIN
// the region preset (presets.ts): which stone, which green, where the moss grows, how the rock is bedded
uniform vec3 uRockA, uRockB, uRockDark, uLichen, uMossA, uMossB, uSand, uMarshA, uMarshB;
// 1 on the lake country's ground: how steep it is and how much marsh come from the map (aColor b and g), so a
// patch keeps its shape when a tile swaps its fine and coarse drawing. 0: steepness from the mesh's own normal.
uniform float uFromMap;
uniform sampler2D tLitter;
uniform vec3 uLitter;
uniform vec4 uMoss;   // flattest slope moss grows on (normal.y), lowest height, bias, tuft strength
uniform vec2 uBeds;   // bedding spacing, joint spacing (metres)
#endif
const vec3 INK = ${glsl(PAL.ink)};
void main(){
#ifdef MIRROR
  // the mirrored pass keeps only what stands above the water. Only the mirror's twin of each material has this
  // line: a shader that can discard is shaded before the graphics card knows what hides it, so the colour and
  // ink passes go without it and shade each pixel once.
  if (uFlip < 0. && vWorld.y > 0.) discard;
  // And what no water can show. A mirrored point is seen through the water where the eye's line to it crosses the
  // waterline, at C, dC metres off on the flat, at tan b = H / dC under the horizon. The water drags its read of the
  // mirror (water.js) by at most uMirror.y / d radians at d metres, plus two of the sheet's texels (uMirror.x), and
  // its surface stands up to a metre off the waterline: so only water within (H + 1 + y s) / (H / dC - x s) of the
  // eye on that line (s = 1 + tan^2 b) can read it, plus y metres to the side. Farther from any water the shore map
  // knows (its third channel: shoremap.ts dryField), it is never read, and it is left out before any shading.
  if (uFlip < 0. && uMirror.z > .5 && cameraPosition.y > .3) {
    float eyeH = cameraPosition.y;
    vec2 C = cameraPosition.xz + (vWorld.xz - cameraPosition.xz) * (eyeH / (eyeH - vWorld.y));
    float dC = max(distance(C, cameraPosition.xz), .5);
    float tanB = eyeH / dC;
    float sec2 = 1. + tanB * tanB;
    float under = tanB - uMirror.x * sec2;
    if (under > 0.) {
      vec2 g = clamp((C - uShoreMap.xy) / uShoreMap.z, vec2(0.), uShoreSize.xy);
      float dry = textureLod(tShore, (g + .5) / uShoreSize.zw, 0.).b;
      if (dry > (eyeH + 1. + uMirror.y * sec2) / under - dC + uMirror.y + 6.) discard;
    }
  }
#endif
  vec3 P = vec3(vWorld.x, vWorld.y * uFlip, vWorld.z);
#ifdef MIST
  // A fog bank is three unturned ellipsoids. In their roughly spherical
  // frame a grazing ray has almost no mist to cross. Keep the centre
  // dense and let long, windblown washes break the top and sides.
  vec3 stretch = vec3(.66, 2.95, 1.);
  vec3 edge = normalize(vL * stretch);
  vec3 ray = normalize((vWorld - cameraPosition) * vec3(1., uFlip, 1.) * stretch);
  float chord = abs(dot(ray, edge));
  vec2 banks = P.xz * .032 + P.y * vec2(.18, .107);
  float soft = fbm(banks + vec2(uTime * .009, 0.));
  float wisp = vnoise(banks * 2. + vec2(1., .46) * P.y + uTime * .038);
  float reach = chord + (soft - .55) * .99 + (wisp - .5) * .24;
  float opacity = smoothstep(.33, .94, reach);
  vec3 wash = mix(uFogColor, vColor * uLight, .34);
  wash *= .866 + soft * .17 + .065 * smoothstep(.51, .62, wisp);
  if (vInfo.y > .9) {
    float beam = max(0., 1. - abs(P.y - 6.) / 8.);
    o0 = vec4(vec3(1.,.87,.57), opacity * .21 * beam * (1.-uDark));
  } else o0 = vec4(wash, opacity * .84 * .8);
  return;
#endif
  vec3 O = vObj;                       // every texture below rides on the object, not the world or the screen
  vec3 gn = normalize(vN);
  #ifndef UNDERGROWTH
  if (!gl_FrontFacing) gn = -gn;
  #endif
  vec3 n = vec3(gn.x, gn.y * uFlip, gn.z);
  float dist = length(vWorld - cameraPosition);
  #ifdef DEPOT
  if (vObj.y > vCut) discard;
  #endif
  #if defined(CANOPY) && !defined(MIRROR)
  // Cut only the small part of a tree covering the character. Never pull
  // its crown into the ground as the camera moves across the trunk.
  if (uWalker.w > 0. && dist < uWalker.w + 3.) {
    vec3 line = cameraPosition - uWalker.xyz;
    vec3 here = vWorld - uWalker.xyz;
    float t = clamp(dot(here, line) / (uWalker.w * uWalker.w), 0., 1.);
    vec3 gap = here - t * line;
    gap.y *= .66;
    float edge = length(gap) - (.62 + .34 * t + uWorkSpace);
    if (edge < .2 && edge < .36 * (vnoise(vObj.xz * 2. + vObj.y * 1.4) - .5)) discard;
  }
  #endif
  #if defined(CUTAWAY) && !defined(MIRROR)
  // Only the intervening part of a bough or crag lifts away. The other
  // half keeps its place as the camera passes it, as do its cast shadows.
  if (uWalker.w > 0. && dist < uWalker.w + 3.) {
    vec3 line = cameraPosition - uWalker.xyz;
    vec3 here = vWorld - uWalker.xyz;
    float along = dot(here, line) / (uWalker.w * uWalker.w);
    if (vInfo.z == ${KIND.NEEDLE}. || vInfo.z == ${KIND.BARK}.) {
      // The quarry's short firs are baked into the stone mesh. Cut a
      // vertical swath, so an upper tier never hangs above a missing stem.
      float t = dot(here.xz, line.xz) / max(.01, dot(line.xz, line.xz));
      if (t > .02 && distance(here.xz, clamp(t, 0., 1.) * line.xz) < 2.15 + uWorkSpace) discard;
    } else if (along > .03 && here.y > -1.) {
      float width = mix(1.21, 2.6, smoothstep(.28, 1., along)) + uWorkSpace;
      float gap = length(here - along * line) - width;
      if (gap < .15 && gap < .3 * (vnoise(vObj.xz * 2. + vObj.y * 1.4) - .5)) discard;
    }
  }
  #endif
  vec3 base = vColor;
#ifdef UNDERGROWTH
  // Premultiplied mip levels keep fine stems free of dark box edges.
  vec4 spray = texture(tSprays, vL.xy);
  if (spray.a < mix(.48, .29, smoothstep(4., 24., dist))) discard;
  // Stipple in the painted texture so the pattern follows the branches
  // and stays still when the camera turns. Keep normal depth writes.
  if (vInfo.w < 1.) {
    vec2 texel = floor(vL.xy * vec2(textureSize(tSprays, 0)));
    if (hash12(texel) >= vInfo.w) discard;
  }
  // A tuft can brush the boots. Only tall leaves crossing the torso
  // or face need a window, including when looking up a steep bank.
  if (uFlip > 0. && vInfo.z > .5 && dist < uWalker.w + 1.) {
    vec3 line = cameraPosition - uWalker.xyz;
    vec3 here = vWorld - uWalker.xyz;
    float t = clamp(dot(here, line) / (uWalker.w * uWalker.w), 0., 1.);
    vec3 gap = here - line * t;
    gap.y *= gap.y < 0. ? 1.5 : .52;
    if (length(gap) < .48 + .26 * t + uWorkSpace) discard;
  }
  base *= spray.rgb / spray.a;
  n = normalize(n * .36 + vec3(.03, .53, 0.));
#endif
  float id = vInfo.x;
  float glow = vInfo.y * (1. - vSpent);
#ifdef TERRAIN
  float h = P.y;
  float n2 = vnoise(P.xz * .55 + 9.);
  float up = mix(n.y, vColor.b, uFromMap);
  // marsh: a share from the map, its edge broken by noise. Green to the waterline, no sand.
  float marshV = vColor.g * uFromMap + (vnoise(P.xz * .21 + 33.) - .5) * .24 * step(.02, vColor.g);
  float marshS = smoothstep(.42, .58, marshV);
  float mossFloor = mix(uMoss.y, .04, marshS);
  // A high cliff can still expose rock. Don't let elevation overwhelm slope.
  float mossV = (up - uMoss.x) + (fbm(P.xz * .33 + 20.) - .5) * .42 + min(.13, (h - 1.6) * .03) + uMoss.z + marshS * .5;
  float mossM = step(0., mossV) * step(mossFloor, h);
  float sandV = max(vColor.r, 0.) * (1. - marshS) * (1. - smoothstep(.75, 1.15, h + (n2 - .5) * .5));
  float sand = step(.5, sandV);
  id = mix(mix(.11, .35, mossM), .52, sand);
  glow = 0.;
#endif

  if (uPass == 1) {
    // ---- ink buffer: what the pen needs ----
    vec3 vn = normalize(mat3(viewMatrix) * gn);
    // (the surface is read only where it can be: no wave stands 2 m off the still water, and the read is a texture's)
    float nearWater = 0.;
    if (abs(P.y) < 2.) nearWater = step(abs(P.y - waveSurface(P.xz)), .11);
    // The steady pen never displaces a line. Use the free part of b to
    // distinguish objects from terrain, even where their ink ids coincide.
    // The half-unit water flag stays independent. THIN draws its own line.
    if (uSteadyInk > .5) {
      float piece = 0.;
#ifndef TERRAIN
      piece = .25 * step(.0015, abs(id - .99609375));
#endif
      o0 = vec4(vn.x * .5 + .5 + uHero * 2., vn.y * .5 + .5, nearWater * .5 + piece, id);
      return;
    }
    // How the pen wavers on this object: noise on the object itself, at whichever scale spans about
    // 160 pixels from here (two octaves cross-faded by distance). So it is slow enough that a line
    // bends but never doubles, near or far, and it rides with the object when the camera turns.
    // (Per pixel, not per vertex: neighbouring pieces must agree on it where they meet.)
    float lw = log2(max(dist * uPxK, 1e-5) * 160.);
    float l0 = floor(lw);
    float f0 = exp2(-l0);
    vec2 wq = O.xz + O.y * vec2(1.21, .87);
    float wv = mix(vnoise(wq * f0 + 7.), vnoise(wq * f0 * .5 + 7.), lw - l0);
    // b: near-water flag in the top half, the pen-wobble value in the bottom
    // (a hero's normal.x is stored 2 higher: a mark the pen reads, see post.js. Normals only ever meet as differences.)
    o0 = vec4(vn.x * .5 + .5 + uHero * 2., vn.y * .5 + .5, nearWater * .5 + wv * .45, id);
    return;
  }

  // ---- colour ----
  float px = dist * uPxK;                                  // metres per pixel at this distance
  float fine = uPass == 0 ? uFine : 0.;
  vec3 Lx = dFdx(vL);
  vec3 Ly = dFdy(vL);
  float gOy = abs(dFdx(O.y)) + abs(dFdy(O.y));
  float hc = dot(O, HATCH_DIR);
  float hg = length(vec2(dFdx(hc), dFdy(hc)));
#ifdef TERRAIN
  vec2 Q = P.xz;
  float gq = length(fwidth(Q)) * .7071;
  float n1 = fbm(Q * .11 + 3.);
  float sandC = washSoft(sandV, .5, fwidth(sandV));
  float mossC = washSoft(mossV, 0., fwidth(mossV)) * washSoft(h, mossFloor, fwidth(h)) * (1. - sandC);
  float rockC = (1. - mossC) * (1. - sandC);
  // granite: two washes, darker seams of mineral, lichen
  vec3 rock = mix(uRockA, uRockB, washSoft(n1, .5, fwidth(n1)));
  rock = mix(rock, uRockDark, washSoft(n2, .67, fwidth(n2)) * .45);
  float lv = vnoise(Q * 2.7 + 40.);
  rock = mix(rock, uLichen, washSoft(lv, .77, fwidth(lv)) * .34);
  float mv = vnoise(Q * .7 + 70.);
  vec3 moss = mix(uMossA, uMossB, washSoft(mv, .51, fwidth(mv)));
  float mv2 = vnoise(Q * 2.4 + 13.);
  moss = mix(moss, mix(uMarshA, uMarshB, washSoft(mv, .51, fwidth(mv))), washSoft(marshV, .5, fwidth(marshV)) * uFromMap);
  // canopy: the map's share inland (the vertex colour's red below 0), a darker, cooler green with a broken edge.
  float canopyV = max(-vColor.r, 0.) * uFromMap;
  canopyV += (vnoise(P.xz * .07 + 71.) - .5) * .5 * step(.02, canopyV);
  moss = mix(moss, moss * vec3(.62, .73, .78), washSoft(canopyV, .5, fwidth(canopyV)));
  moss = mix(moss, moss * 1.09, washSoft(mv2, .66, fwidth(mv2)) * .7);
  vec3 sandCol = uSand;
  float sv = vnoise(Q * 1.3 + 51.);
  sandCol = mix(sandCol, sandCol * vec3(.93, .92, .9), washSoft(sv, .58, fwidth(sv)) * .8);

  if (fine > 0.) {
    // (every screen derivative is taken here, before the per-region branches below)
    float steep = 1. - smoothstep(.62, .9, n.y);
    float bed = h + (vnoise(Q * .13 + 31.) - .5) * 1.5 + P.x * .05;
    float gBed = fwidth(bed);
    float jx = dot(Q, vec2(.83, .56)) + (vnoise(vec2(h * .9, dot(Q, vec2(-.56, .83)) * .4)) - .5) * .7 + (vnoise(Q * .3 + 77.) - .5) * 2.6;
    float gJ = fwidth(jx);
    float crv = fbm(Q * .4 + vec2(h * .8, 0.) + 60.) - .5;
    float gC = fwidth(crv) + 1e-5;
    float hv = vnoise(Q * 1.1 + vec2(0., h * 1.6) + 12.) - .5;
    float gH = fwidth(hv) + 1e-5;
    float tl = h + (n2 - .5) * .08;
    float gT = fwidth(tl);
    float along = dot(Q, vec2(.8, .6));
    if (rockC > .01) {
      // pen work on the rock: bedding lines that follow the ledges, joints on the steep faces, cracks, crystals
      // On B2's ledged knoll a bedding line was a hand wide. On the game's gentle domes the same height band
      // would be a broad stripe, so its width is capped on the ground (2 cm either side).
      float bedPen = .02 * gBed / max(gq, 1e-5);
      float a1 = bed / uBeds.x + .31;
      float k1 = floor(a1 + .5);
      float beds = penLine(abs(a1 - k1) * uBeds.x, min(.011, bedPen), gBed) * smoothstep(.34, .5, vnoise(vec2(along * .3, k1 * 3.7)));
      float bedFine = uBeds.x * .25;
      float a2 = bed / bedFine + .31;
      float k2 = floor(a2 + .5);
      float fineBeds = penLine(abs(a2 - k2) * bedFine, min(.006, bedPen * .6), gBed) * smoothstep(.5, .62, vnoise(vec2(along * .55, k2 * 5.3)))
        * crowd(gBed / bedFine) * mix(.35, 1., steep);
      float a3 = jx / uBeds.y;
      float k3 = floor(a3 + .5);
      float joints = penLine(abs(a3 - k3) * uBeds.y, .008, gJ) * smoothstep(.45, .6, vnoise(vec2(k3 * 5.1, h * .8 + dot(Q, vec2(-.56, .83)) * .35))) * mix(.35, 1., steep) * crowd(gJ / uBeds.y);
      float crack = clamp(.7 - abs(crv) / gC + .5, 0., 1.) * smoothstep(.3, .5, vnoise(Q * .23 + 5.));
      float hair = clamp(.5 - abs(hv) / gH + .5, 0., 1.) * smoothstep(.55, .7, vnoise(Q * .31 + 31.)) * (1. - smoothstep(.012, .05, px));
      float crystals = flecks(Q, .21, .03, .0055, .42, 3., gq);
      float rockInk = max(max(beds * .62, fineBeds * .42), max(max(joints * .55, crack * .62), max(hair * .36, crystals * .3)));
      rock = mix(rock, vec3(.27, .27, .32), rockInk * mix(1., fine, .75));
      rock = mix(rock, rock * 1.08 + .02, flecks(Q + 3.7, .26, .035, .007, .3, 11., gq) * .7);
    }
    // moss: tufts
    if (mossC > .01) moss = mix(moss, moss * .6, tufts(Q, .3, .12, .55, 5., gq) * .7 * uMoss.w);
    if (sandC > .01) {
      // sand: pebbles, tide lines that follow the shore, a few grains
      vec2 pb = pebbles(Q, .36, .42, 9., gq);
      float pt = hash12(floor(Q / .36) + 4.);
      sandCol = mix(sandCol, mix(uRockA, uRockB, pt) * (.92 + .16 * pt), pb.x);
      sandCol = mix(sandCol, vec3(.27, .27, .32), pb.y * .7);
      float at = tl / .095;
      float kt = floor(at + .5);
      float tide = penLine(abs(at - kt) * .095, .004, gT) * step(kt, 4.5) * step(.5, kt) * smoothstep(.42, .56, vnoise(vec2(along * 1.3, kt * 7.))) * crowd(gT / .095);
      sandCol = mix(sandCol, sandCol * .74, tide * .8);
      sandCol = mix(sandCol, sandCol * .7, flecks(Q + 1.3, .09, .006, .004, .5, 17., gq) * .6);
    }
  }
  // Broad washes for each bank, with a second pass of pigment inside
  // the first. Break their edges with the ground's smaller marks.
  if (uFromMap > .5) {
    vec4 fields = vnoise4(Q * vec2(.21,.34) + 42.).grba;
    fields += vec4(mv, lv, n2, mv) * vec4(.33,.48,.32,.48) - vec4(.165,.24,.16,.24);
    fields += .16 * (mv2 - .5);
    vec4 width = fwidth(fields) + .024;
    vec4 light = clamp((fields - vec4(.37,.38,.32,.30)) / width + .5, 0., 1.);
    vec4 deep = clamp((fields - vec4(.59,.61,.56,.53)) / width + .5, 0., 1.);
    vec4 pigment = vSoil * (.49 * light + .34 * deep + .17 * fields);
    vec3 straw = mix(vec3(.39,.29,.098), vec3(.69,.56,.21), mv);
    vec3 bog = mix(vec3(.087,.156,.132), vec3(.135,.25,.191), mv);
    vec3 soot = mix(vec3(.135,.121,.128), vec3(.25,.19,.15), washSoft(n2, .53, fwidth(n2)));
    moss = mix(moss, straw, pigment.r * .79);
    moss = mix(moss, bog, pigment.b * .81);
    moss = mix(moss, rock * vec3(.89,.85,.80), pigment.g * .91);
    moss = mix(moss, soot, pigment.a * .88);
    if (fine > 0. && gq < .105) {
      float litter = smoothstep(.42,.8, fields.r + .38 * (mv2 - .5));
      float leaf = flecks(Q, .24, .037, .023, .68, 73., gq);
      vec3 leafInk = mix(vec3(.27,.089,.027), vec3(.94,.62,.105), smoothstep(.3,.58, lv));
      moss = mix(moss, leafInk, leaf * litter * vSoil.r * smoothstep(.18,.63,vSoil.r));
      if (pigment.g > .07) {
        vec2 shale = pebbles(Q + 3.5, .41, .56, 5., gq) * pigment.g;
        moss = mix(moss, rock * (.67 + .73 * mv2), shale.x);
        moss *= 1. - .63 * shale.y;
      }
    }
  }
  // pigment pooled at the edge of each wash
  moss *= 1. - .16 * (1. - smoothstep(0., .05, mossV));
  sandCol *= 1. - .1 * (1. - smoothstep(.5, .62, sandV));
  base = rock * rockC + moss * mossC + sandCol * sandC;
  // The soil around each root carries a cooler wash and fallen needles.
  // The map is snapped to world metres, so the small marks stand still.
  vec2 nest = (Q - uLitter.xy) * uLitter.z;
  if (uFromMap > .5 && uLitter.z > 0. && max(abs(nest.x),abs(nest.y)) < .5) {
    float bed = texture(tLitter, nest + .5).r;
    float nearBed = 1. - smoothstep(.33, .49, max(abs(nest.x),abs(nest.y)));
    float dark = bed * nearBed;
    base *= mix(vec3(1.), vec3(.49,.64,.68), dark * (.73 + .27 * n2));
    float litter = smoothstep(.07,.33,dark) * smoothstep(.55,.7,lv) * (1. - smoothstep(.45,.92,dark));
    base = mix(base, vec3(.69,.51,.23), litter * .39);
  }
  // Feet wear two uneven washes into the moss. Signed metres come from
  // the same lane left clear by the plants. No extra coplanar geometry.
  if (uFromMap > .5 && vL.z > .99 && abs(vL.x) < 3.) {
    float offset = vL.x + (n1 - .5) * 2.3 + (mv - .5) * .49;
    float verge = abs(offset) + (mv2 - .5) * .4 + (lv - .5) * .18;
    // On bare slopes a little more grit collects in the centre of a worn
    // switchback. Leave the same faded ends where it meets the beach.
    float worn = smoothstep(-1.6, 1.4, vL.y + n2) * smoothstep(.51,.84,up)
      * mix(.28 + .35 * smoothstep(.7, 3.2, h), 1., mossC);
    vec3 soil = mix(vec3(.62,.50,.345), vec3(.84,.72,.51), sv * .8);
    base = mix(base, soil, (1. - smoothstep(.82,1.38,verge)) * worn * .32);
    base = mix(base, soil, (1. - smoothstep(.47,.76,verge)) * worn * (.46 + .29 * n2));
    base *= 1. - .15 * worn * (1. - smoothstep(.025,.095,abs(verge - .63)));
  }
  float wet = 1. - smoothstep(.13, .17, h + (n2 - .5) * .12);
  base *= mix(vec3(1.), vec3(.70, .72, .78), wet);
#elif !defined(UNDERGROWTH)
  if (fine > 0.) base = drawDetail(int(vInfo.z + .5), base, vL, Lx, Ly, vec4(vL, vInfo.w), O.y, gOy, fine, px);
#endif
  // (raw: the thing's own colours, before the hour's light. Rain darkens what faces the sky.)
  vec3 raw = mix(base, vec3(dot(base, vec3(.3, .5, .2))) * .55 + uPaper * .4, vSpent * .7);
  raw *= mix(vec3(1.), vec3(.8, .83, .9), uWet * smoothstep(.15, .6, n.y));
  // The paint's local colour stays strong on the sunlit side.
  raw = mix(vec3(dot(raw, vec3(.28, .55, .17))), raw, 1. + .15 * (1. - uDark));
  base = raw * uLight;
  // 3 flat tones with a hand-wobbled terminator
  float lit = dot(n, uLightDir) * .8 + n.y * .2;
  vec4 slow = vnoise4(O.xz * 1.9 + O.y * 1.6 + 2.);       // one lookup: terminator wobble (r), bloom (g)
  float wob = (slow.r - .5) * .2;
  float aa = fwidth(lit) * 1.5 + .004;
  float bHi = smoothstep(-aa, aa, lit + wob - .40);
  float bLo = smoothstep(-aa, aa, lit + wob + .16);
  vec3 c = mix(base * uShadowTint, base, bLo);
  c = mix(c, mix(base, uPaper, .2), bHi);
  // Warm the lightest band, retaining the original pigment in painted fur and bone.
  c += bHi * (vec3(.203, .16, .108) * base - .12 * uPaper) * (1. - uDark);
  float day = 1. - uDark;
  #ifndef TERRAIN
    float softFill = (1. - bLo) * smoothstep(.22,.74,dot(n,normalize(cameraPosition-vWorld))) * (1. - smoothstep(10.,27.,dist));
    c = mix(c,base * vec3(.99,.95,.92),softFill * .73 * day);
  #endif
  #ifdef TERRAIN
    float shade = shadowWash(P);
    float shadeEdge = smoothstep(.015, .89, shade * (1. + (n2 - .5) * .14));
    c *= mix(vec3(1.),vec3(.455,.63,.75),shadeEdge*day);
    if (uContact > 0. && dist < 22.) {
      // The wash directly under each sole follows the stride and lifts on a jump.
      vec3 l = (P - uBoots[0]) * vec3(1., .82, 1.);
      vec3 r = (P - uBoots[1]) * vec3(1., .82, 1.);
      float foot = min(dot(l,l), dot(r,r));
      float contact = (1. - smoothstep(.004, .088, foot)) * (1. - smoothstep(15., 22., dist));
      c *= mix(vec3(1.), vec3(.51,.603,.7), contact * uContact);
    }
    if (uPaws.w > 0. && dist < 32.) {
      vec3 paw = (P - uPaws.xyz) * vec3(1., .96, 1.);
      float contact = 1. - smoothstep(.002, uPaws.w, dot(paw, paw));
      c *= mix(vec3(1.), vec3(.48,.57,.64), contact * (1. - smoothstep(21., 32., dist)));
    }
    float swath = fbm(vec2(P.x*.17,P.z*.31))+(.13*n2);
    c = mix(c, vec3(.623,.55,.256), mossC*day*.39*smoothstep(.71,.757,swath));
    float sunSpot = smoothstep(.48,.51,fbm(P.xz*.075+9.)+.05*n2);
    c = mix(c, c*vec3(.76,.9,.97), (.23+.62*sunSpot)*day);
  #endif
  float tint = smoothstep(.25,.78,lit + wob);
  c = mix(c, c * vec3(1.065,1.021,.943), day*tint*.82);
  // Slanting highlights along the lit side of each form.
  vec3 eye = normalize(cameraPosition-vWorld);
  float rimDot = 1. - abs(dot(eye,gn));
  float dry = smoothstep(.68,.84,rimDot + wob);
  #ifdef UNDERGROWTH
    dry = 0.;
    c *= mix(vec3(1.), vec3(.52,.68,.75), shadowWash(P) * day);
  #endif
  #ifdef TERRAIN
    dry *= (1. - shadeEdge) * rockC * .25;
  #endif
  c = mix(c, vec3(1.,.845,.513), dry * tint * day * .55);
  #ifndef TERRAIN
    if(vInfo.z==3.) {
      float sunSide = smoothstep(-.4,.48,lit+wob);
      c = mix(c, c * vec3(.49,.755,.82),.86);
      float jade = vnoise(P.xz * .096 + 3.75);
      c *= vec3(.72+.5*jade,.83+.26*jade,.945+.04*jade);
      c += vec3(.077, .086, .013) * sunSide * day * (.2+jade);
      c *= mix(.71,1.085,smoothstep(0.,7.,P.y));
    }
    // The pond is on a peat terrace above the lake. Break the sky colour
    // into the same short moving flecks as the water below. The front of
    // the dam runs in local +z, with longer strokes down the spill.
    #ifndef ANIMAL
    if (vInfo.z == ${KIND.CASCADE}.) {
        float d = vL.y;
        float cut = vnoise(vec2(vL.x * 2.4, d*.54 - uTime*2.8));
        float streak = vnoise(vec2(vL.x * 14. + .5*cut, d*1.6 - uTime*7.));
        float back = vnoise(vec2(vL.x * 3.6, d*.18));
        float wash = .45*cut + .39*back + .16*streak;
        vec3 flow = mix(vec3(.045,.204,.227),vec3(.38,.684,.656),smoothstep(.12,.56,wash));
        float cream = smoothstep(.53,.67,wash+.12*(streak-.5)+.13*smoothstep(0.,5.,d));
        c = mix(flow,vec3(.91,.962,.842),cream)*uLight;
    } else if (vInfo.z == ${KIND.POND}.) {
      float falls = smoothstep(.13, .34, O.y);
      vec2 wash = O.xz * mix(vec2(.96, 7.4), vec2(13., 2.6), falls);
      float run = vnoise(wash + vec2(uTime * .27, -uTime * (.67 + 3.6 * falls)));
      float turn = vnoise(wash * .42 + vec2(-uTime * .25, -uTime * .21));
      float stroke = smoothstep(.698, .81, .65 * run + .35 * turn);
      float ripple = 0.;
      if (uContact > 0.) {
        float foot = min(distance(P, uBoots[0]), distance(P, uBoots[1]));
        float ring = abs(foot - .27 - .036 * sin(uTime * 3.1) + .06 * (turn - .5));
        ripple = uContact * (.34 + .56 * turn) * (1. - smoothstep(.003, .039, ring));
        c *= 1. - uContact * (1. - smoothstep(.04, .32, foot)) * .45;
      }
      c = mix(c * (.85 + .23 * turn), vec3(.84,.99,.94) * uLight,
        max(ripple, (.65 + .27 * falls) * stroke) * (1. - smoothstep(19., 46., dist)));
    }
    #endif
  #endif
  // Broad cloud shadows travel across the hills while sunlit gaps move down the slope.
  #if defined(TERRAIN) || defined(CANOPY) || defined(UNDERGROWTH)
    float lightGap = vnoise(P.xz * .013 + vec2(uTime * .026, -uTime * .014));
    c *= mix(vec3(.76,.84,.93),vec3(1.07,1.045,1.),smoothstep(.31,.62,lightGap)) * day + (1. - day);
  #endif
  // pen hatching in the shadow tone, cut through the object so it stays put when the camera turns
  float hatch = (1. - bLo) * (1. - glow) * uHatch * fine * (1. - smoothstep(25., 150., dist));
  if (hatch > 0.) c = mix(c, INK, hatchLines(hc, hg, dot(O, HATCH_ALONG), uSc) * hatch * .42);   // (no hatching in the light or far off: nothing to work out)
  // pigment: slow blooms, then granulation at two sizes, each fading before it would turn to noise
  float bloom = slow.g;
  float gran1 = vnoise(O.xz * 7. + O.y * 5.);
  float gran2 = vnoise(O.xz * 29. + O.y * 23. + 5.);
  c *= .95 + .1 * mix(bloom, gran1, .5 * (1. - smoothstep(.02, .07, px)));
  c *= 1. + .075 * (gran2 - .5) * (1. - smoothstep(.005, .014, px));
  // Separate moonlit forms from the pen, even before a lamp is built.
  #ifdef UNDERGROWTH
    c += vec3(.027, .045, .059) * uDark * vL.z;
  #elif !defined(TERRAIN)
    c += vec3(.135, .169, .219) * uDark * (.25 + bHi * .75) * (1. - smoothstep(14., 42., dist));
  #endif
  if (uDark > 0.) {
    // lamp light: a warm pool in two flat tones with a hand-wobbled edge. Inside it a thing has its own colours back.
    float best = 0.;
    vec3 tint = vec3(0.);
    for (int i = 0; i < 4; i++) {
      vec3 d = uLamp[i].xyz - P;
      float far = length(d);
      // 1 at the flame, 0 where its reach ends; faces turned to the flame take more of it
      float v = (1. - far / max(uLamp[i].w, 1e-3)) * (.6 + .4 * dot(n, d) / max(far, 1e-3)) * uLampTint[i].a;
      if (v > best) { best = v; tint = uLampTint[i].rgb; }
    }
    float lv = best + wob * .35;
    float la = fwidth(lv) * 1.2 + .004;
    float pool = smoothstep(-la, la, lv - .07) * .42 + smoothstep(-la, la, lv - .36) * .58;
    #ifdef CABIN
    // The tin overhang stops lamplight from shining through the roof.
    pool *= 1. - smoothstep(2.28, 2.8, vObj.y);
    #endif
    c = mix(c, raw * tint * (.94 + .12 * bloom), pool * uDark * .9);
  }
  c = mix(c, vColor * mix(uLight, vec3(1.), smoothstep(.3, .9, glow)), glow);
  // morning mist
  float fog = 1. - exp(-dist * uFogDensity);
  float distant = smoothstep(22.,192.,dist);
  c = mix(c, c*vec3(.76,.91,1.016)+vec3(.022,.071,.09),distant*day);
  fog = mix(fog, 1., .30 * smoothstep(100., 450., dist) * day);
  // (in fog weather the mist lies thick on the water: the foot of a near island softens before its top does)
  float baseMist = smoothstep(70., 320., dist) * (1. - smoothstep(0., 7., P.y)) * .16;
  float veil = uVeil * smoothstep(20., 130., dist) * (1. - smoothstep(1., 6.1, P.y)) * .28;
  // Each layer covers only the detail still visible through the last.
  // Adding their densities clipped far banks to an opaque strip.
  fog = mix(fog, 1., baseMist + veil);
  fog = mix(fog, 1., lowMist(P, dist));
  fog = mix(fog, 1., horizonMist(dist));
  c = mix(c, uFogColor, fog * (1. - glow * .6));
  o0 = vec4(c, 1.);
}`;

// Each material has a twin for the mirrored pass (userData.mirror, and userData.plain back): the same shader
// and the same uniforms, plus the line that cuts everything off at the waterline.
function make(defines, extra) {
  const uniforms = extra ? { ...GU, ...extra } : GU;
  const [plain, mirror] = [defines, { ...defines, MIRROR: 1 }].map((variant) => new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    defines: variant,
    side: THREE.DoubleSide,
  }));
  plain.userData.mirror = mirror;
  mirror.userData.plain = plain;
  plain.addEventListener('dispose', () => mirror.dispose());
  return plain;
}

// Put every mesh under `root` in its mirror material ('mirror') or back in its own ('plain').
export function wearMaterials(root, which) {
  root.traverse((object) => {
    const twin = object.material?.userData[which];
    if (twin) object.material = twin;
  });
}

export const inkMaterial = make({});
export const cabinMaterial = make({ CABIN: 1 });
for (const cabin of [cabinMaterial, cabinMaterial.userData.mirror]) {
  cabin.defaultAttributeValues.aBell = [0, 0, 0, 0];
}
export const cutawayMaterial = make({ CUTAWAY: 1 });
export const depotMaterial = make({ DEPOT: 1 });
for (const shed of [depotMaterial, depotMaterial.userData.mirror]) {
  shed.defaultAttributeValues.aSection = [0];
}
export const canopyMaterial = make({ CANOPY: 1 });
export const mistMaterial = make({ MIST: 1 });
for (const bank of [mistMaterial, mistMaterial.userData.mirror]) {
  bank.transparent = true;
  bank.depthWrite = false;
  bank.forceSinglePass = true;
}

export function undergrowthMaterial(atlas, reach) {
  return make({ UNDERGROWTH: 1, JACKPINE_CELL: -1, SPRUCE_CELL: -1, CEDAR_CELL: -1,
    TAMARACK_CELL: -1, BARK_CELL: -1, FIRST_ROOT: -1, LAST_ROOT: -1 },
    { tSprays: { value: atlas }, uReach: { value: reach }, uSprayRows: { value: atlas.image.height / 256 } });
}

// B2's own island: grey and pink granite, moss on the flats, a sand beach. presets.ts varies it by region.
export const TERRAIN_DEFAULTS = {
  rockA: PAL.granite, rockB: PAL.granitePink, rockDark: PAL.graniteDark, lichen: PAL.lichen,
  mossA: PAL.moss, mossB: PAL.mossDeep, sand: PAL.sand,
  mossSlope: 0.86, mossFloor: 0.8, mossBias: 0, tufts: 1, bedSpacing: 1.25, jointSpacing: 1.1,
  // marsh green, and whether steepness and marsh are read from the map (the lake country's tiles) or from the mesh
  marshA: '#9aa873', marshB: '#7f9163', fromMap: 0,
};

// A terrain material for one preset. Every preset shares the palette, the noise and the pass switches.
export function terrainMaterialFor(preset = {}) {
  const p = { ...TERRAIN_DEFAULTS, ...preset };
  const material = make({ TERRAIN: 1 }, {
    uRockA: { value: new THREE.Color(p.rockA) },
    uRockB: { value: new THREE.Color(p.rockB) },
    uRockDark: { value: new THREE.Color(p.rockDark) },
    uLichen: { value: new THREE.Color(p.lichen) },
    uMossA: { value: new THREE.Color(p.mossA) },
    uMossB: { value: new THREE.Color(p.mossB) },
    uSand: { value: new THREE.Color(p.sand) },
    uMarshA: { value: new THREE.Color(p.marshA) },
    uMarshB: { value: new THREE.Color(p.marshB) },
    uFromMap: { value: p.fromMap },
    uMoss: { value: new THREE.Vector4(p.mossSlope, p.mossFloor, p.mossBias, p.tufts) },
    uBeds: { value: new THREE.Vector2(p.bedSpacing, p.jointSpacing) },
  });
  material.defaultAttributeValues.aSoil = [0, 0, 0, 0];
  return material;
}
