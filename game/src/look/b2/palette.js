// Ink & Wash — palette, shared uniforms and the two surface materials.
// Everything that defines "what colour and how it is shaded" lives here.
// (The pen marks drawn inside a wash are in detail.js.)
import * as THREE from 'three';
import { GROUND_MARKS } from './ground-marks.js';
import { DETAIL, KIND } from './detail.js';
import { CABIN } from './cabin.js';
import { SPRAY_INK } from '../art/sprays.ts';
import { WAVES, WAVE_UNIFORMS, WET_MARGIN } from './waves.js';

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
  uLanding: { value: new THREE.Vector4() },
  uDrying: { value: new THREE.Vector4() },
  uCairn: { value: new THREE.Vector4() },
  uTrout: { value: new THREE.Vector4() },
  uShingle: { value: new THREE.Vector4() },
  uWalker: { value: new THREE.Vector4(0, 0, 0, 0) },
  uWalls: { value: new THREE.Vector4(4.4, 4.4, 4.4, 4.4) },
  uFittings: { value: new THREE.Vector4(4.4, 4.4, 4.4, 0) },
  uWorkSpace: { value: 0 },
  uBoots: { value: [new THREE.Vector3(), new THREE.Vector3()] },
  uTimber: { value: new THREE.Vector4() },
  tRest: { value: null },
  uHearth: { value: new THREE.Vector4(0,0,0,0) },
  uSoles: { value: Array.from({length: 8}, () => new THREE.Vector4(0,0,0,0)) },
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
#ifdef FOREST
uniform highp sampler2D tCrowns;
#ifdef TREELINE
uniform vec3 uLightDir;
out vec2 vBranch;
#endif
#endif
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
#if (defined(USE_INSTANCING) && !defined(UNDERGROWTH) && !defined(CANOPY)) || (defined(LIVE_ANIMAL) && defined(MIRROR))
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
attribute float aTransition;
float crownShare(float reach) {
  float open = smoothstep(0., float(SAPLING_FADE), uTime + 1. - abs(aTransition));
  float age = aTransition < 0. ? 1. - open : open;
  return age * (1. - smoothstep(9., 14., reach));
}
uniform vec4 uReach;
uniform vec4 uPaws;
uniform float uSprayRows;

// Each row holds either a tapered bole or one branch with three faces.
// Geometry and wind are shared with the mirror and the shadow map.
void youngTree(mat4 M) {
  vec2 root = M[3].xz;
  float tint = aInst.z;
  float part = -1. - aInst.w;
  float width = length(M[0].xz);
  float height = M[1].y;
  float rise = aInst.y < .5 ? 1. : min(1., .29 + width / height * (1.01 + .44 * tint));
  bool pine = aInst.x == float(JACKPINE_CELL);
  bool larch = aInst.x == float(TAMARACK_CELL);
  if (pine) rise = min(1., .22 + 1.09 * width / height);
  if (larch) rise = min(rise, .19 + 1.18 * width / height);
  float range = distance(root, uReach.xy);
  float cover = crownShare(range);
  vec3 sight = cameraPosition - M[3].xyz;
#if !defined(CASTING) && !defined(MIRROR)
  if (aInst.y < .5) {
    float radius = 1.44 + .61 * width;
    cover *= smoothstep(radius, radius + .69, length(vec3(sight.xz, max(0., sight.y - .89 * height))));
  }
#endif
  float s = aTex.x;
  float face = aTex.z;
  float side = aTex.y - .5;
  float cell, level;
  vec3 pos, colour, n;
  vec2 uv;
  if (part < .5) {
    float angle = (face + 1. + aTex.y) * 2.0943951;
    float r = mix(.026, .002, s);
    level = mix(-.083,.82,s);
    n = vec3(cos(angle),.13,sin(angle));
    pos = vec3(n.x * r, level, n.z * r);
    cell = float(BARK_CELL);
    uv = vec2(.19 + aTex.y * .59, .04 + .92 * s);
    colour = vec3(.85 + .32 * s);
  } else {
    bool cedar = aInst.x == float(CEDAR_CELL);
    float t = (part - 1.) / float(SAPLING_TIPS);
    // A short season leaves several sockets close together, then
    // a long bare leader. Keep sibling branches on the same bole.
    float season = sin(part * 1.34 + tint * 19.);
    float phase = part * 2.39996 + .41 * sin(part * 13.3 + tint * 5.) + .27 * season;
    vec2 arm = vec2(cos(phase), sin(phase));
    vec2 across = vec2(-arm.y, arm.x);
    float turn = fract(part * .712 + tint * 7.11);
    level = .079 + .748 * t + .029 * turn + .026 * season;
    float reach = (.48 + .085 * sin(part * 1.23 + tint)) * (1. - t * t * .87);
    if (pine) {
      level = .30 + t * .53 + .032 * turn + .031 * season;
      reach = (.29 + .24 * turn) * (1. - .55 * t*t);
    }
    if (larch) reach *= .86;
    // A windward gap on one side and shorter broken-off lower limbs.
    // The opposite side gets the full fan of green.
    float exposure = max(0., dot(arm, vec2(cos(tint * 23.), sin(tint * 23.))));
    reach *= 1.06 - (.11 + .29 * tint) * exposure * exposure;
    reach *= mix(.27, 1., smoothstep(.024,.19,turn + .14 * t));
    // Two smaller forks grow from separate sockets on the main limb.
    // Droop the heavier forks. Tips turn up towards the sky.
    float fork = abs(face);
    float socket = fork * (.095 + .13 * turn + .052 * face);
    float dip = (.11 + turn * .28) * (cedar ? .63 : 1.) - t * .19;
    float along = mix(s, socket + s * (.58 + .19 * turn), fork);
    float bend = s * (.29 + .18 * turn) * face;
    // A narrow socket fans into a full brush of needles. Let one
    // drooping fork catch the edge light with the reverse of the fan.
    float spread = mix(.53, .39, fork) * (.58 + .42 * s);
    spread *= .86 + .22 * fract(1.77 * turn + face * .31);
    vec2 xz = arm * along + across * (bend + side * spread);
    // The forks start on the sloping parent, including its lift.
    float lift = .07 + .15 * turn + .36 * smoothstep(.62,1.,t);
    float mainY = -dip + lift;
    float forkY = -.31 + .23 * t + .26 * season + .21 * face * turn;
    // Twist the outer third into the light. A longer, heavier
    // fork can hang down, but never plunge below its root flare.
    float twist = .18 * season + .09 * face;
    float slope = mix(mainY, forkY, fork);
    float roll = face * (.12 + .33 * turn) + mix(-twist, twist, s);
    float y = socket * mainY + s * max(slope, -.72 * level * height / max(.01, reach * width))
            + side * roll * (.32 + .68 * s);
    pos = vec3(xz.x * reach, level + y * reach * width / height, xz.y * reach);
    // Fold the highlight over the crown, then into a cool, dark
    // underside on the hanging tips. Rotate in world space below.
    vec2 facing = arm * (.63 + .37 * s) + across * (side * 1.31 - 1.21 * roll);
    n = vec3(facing.x, .41 + .56 * s + .64 * slope, facing.y);
    cell = float(${SPRAY_INK.needleOld}) - (cedar ? 2. : 0.) + step(.41, turn + .14 * t + face * .21);
    if (pine) cell = float(${SPRAY_INK.pineOld}) + step(.45, t + .21 * face);
    if (larch) cell = float(${SPRAY_INK.larchGreen}) + step(.58, fract(tint * 5.71) + t * .23);
    uv = vec2(s, aTex.y);
    colour = mix(vec3(.71,.81,.87), vec3(1.18,1.16,1.03), .51 * t + .49 * s);
  }
  pos.y *= rise;
  pos.x += (tint - .5) * .264 * pos.y;
  pos.z += .09 * sin(17. * tint) * pos.y;
  vec4 wp = M * vec4(pos, 1.);
  wp.xz += mix(.71, .32, aInst.y) * breeze(root) * max(0., pos.y * height) * (.114 + pos.y);
  vWorld = wp.xyz;
  vObj = pos + tint * 10.;
  vN = mat3(M) * n;
  vN.y *= width / height;
  vSpent = 0.;
  vInfo = vec4(.12 + .73 * tint, part, uWalker.w > 0. ? 1. : 0., cover);
  vL = vec3((vec2(mod(cell,4.), floor(cell * .25)) + .012 + .976 * uv) / vec2(4.,uSprayRows), level);
  vColor = colour * (.86 + tint * .27);
  gl_Position = projectionMatrix * viewMatrix * wp;
}

// Each pair of triangles shares an edge with the neighbouring bevel.
// Use the same six shoulders for the cap and both halves of the rim.
void granite(mat4 M) {
  float part = aInst.w - 2.;
  float side = aTex.z + 1.;
  bool lid = part == 2.;
  bool centre = lid && aTex.x + aTex.y == 0.;
  float i = lid ? 2. * side + (aTex.x == 1. ? aTex.y : 2.) : 3. * part + side + aTex.x;
  float a = mod(i, 6.) * 1.04719755;
  vec2 point = vec2(cos(a), sin(a));
  float tint = aInst.z;
  // Each cleft leaves one high shoulder and an opposite worn lip.
  // The chip faces and the lid must meet at precisely the same points.
  float cut = tint * 73.;
  vec2 high = vec2(cos(cut), sin(cut));
  float height;
  vec2 edge;
  bool chip = M[1].y <= .03;
  if (chip) {
    height = min(1., .65 + .32 * dot(high, point) + .10 * sin(3. * a + cut));
    edge = point * (.72 + .14 * cos(2. * a + cut) + .11 * dot(high, point));
  } else {
    // Wear down the exposed ends at different rates. Pull shoulders
    // toward the high side, inside the same buried six-sided footprint.
    float slope = dot(high, point);
    float fracture = sin(2. * a + cut);
    // A low, worn shoulder and an off-centre ridge. Keep the foot
    // inside the original seating test, including the broken ends.
    float wear = .5 + .5 * sin(cut * .61);
    height = clamp(.46 + .24 * slope + .10 * fracture, .17, .77) * (1. - .27 * wear);
    edge = point * (.59 + .08 * fracture - .10 * slope) + .11 * high;
  }
  if (!lid && aTex.y == 0.) {
    edge = point;
    height = -2.;
  }
  if (centre) {
    edge = high * (chip ? .25 : .31);
    height = chip ? 1. : .79 - .11 * sin(cut * .61);
  }
  float reach = distance(M[3].xz, uReach.xy);
  float scale = 1. - smoothstep(.72 * uReach.w, uReach.w - 2., reach);
  vec4 wp = M * vec4(edge.x, mix(-2., height, scale), edge.y, 1.);
  vWorld = wp.xyz;
  vObj = wp.xyz - M[3].xyz;
  vec2 face = lid ? -.24 * high + .59 * (edge - high * .25)
                  : vec2(cos(a + (.5 - aTex.x) * 1.04719755), sin(a + (.5 - aTex.x) * 1.04719755));
  vec3 up = normalize(cross(M[2].xyz, M[0].xyz));
  vN = normalize(M[0].xyz) * face.x + normalize(M[2].xyz) * face.y + up * (lid ? 1. : .33);
  if (!chip) vN = mix(vN, up + normalize(M[0].xyz) * edge.x + normalize(M[2].xyz) * edge.y, .47);
  vColor = mix(vec3(.34,.38,.45), vec3(.58,.48,.39), tint) * (lid ? 1.16 + .13 * height : .85 + .09 * height);
  // A chip low enough to walk over catches a thin bevel of light.
  // Leave the silhouette to that edge instead of a heavy ink ring.
  vInfo = vec4(chip ? .99609375 : .24 + .54 * tint, 0., -1., 1.);
  vSpent = 0.;
  vL = vec3(centre ? 0. : 1., chip ? .75 + tint : -height - 2., lid ? 1. : 0.);
  gl_Position = projectionMatrix * viewMatrix * wp;
}

// Nine creeping juniper shoots on the near side of a ridge.
// Adjacent quads use the same tangent and width at their shared ring.
void juniper(mat4 M) {
  vec2 root = M[3].xz;
  // A small upright spray follows the keel of each lateral fan.
  bool wood = aInst.w >= 68.;
  bool spine = aInst.w >= 23. && !wood;
  float wing = mod(aInst.w - 5., 2.);
  float branch = spine ? aInst.w - 23. : floor((aInst.w - 5.) * .5);
  if (wood) branch = aInst.w - 68.;
  bool fruit = aInst.w >= 32. && !wood;
  if (fruit) {
    float pair = floor((aInst.w - 32.) * .25);
    float stem = floor(pair / 3.);
    float crop = fract(aInst.z + stem * .38);
    branch = 3. * stem + (crop < .16 ? 0. : crop < .81 ? 1. : 2.);
  }
  float twist = aInst.z;
  float seed = fract(twist * 7.13 + branch * .618);
  // Three runners leave the root in different directions. Follow
  // each to its first crook before the leader and two laterals part.
  float runner = floor(branch / 3.);
  float fork = mod(branch,3.) - 1.;
  float age = fract(twist * 3.37 + runner * .618);
  float bearing = runner * 2.0944 + age * .91 + 5.39 * twist;
  vec2 axis = vec2(cos(bearing), sin(bearing));
  float angle = bearing + fork * (.59 + .57 * seed);
  vec2 ray = vec2(cos(angle), sin(angle));
  vec2 tangent = vec2(-ray.y,ray.x);
  // The middle row of wood runs from the ground to the crook,
  // the outer rows run from that shared crook to the side shoots.
  float u = (aTex.z + 1. + aTex.y) / 3.;
  float t = (1. + 2. * u) / 3.;
  if (fruit) t = seed > .16 ? 7./9. : 5./9.;
  if (wood) t = (aTex.x + abs(fork)) / 3.;
  float side = spine || wood ? 0. : .5 * (wing + aTex.x - 1.);
  float start = min(1., t * 3.);
  float reach = max(0., 1.5 * t - .5);
  float bend = 4. * reach * (1. - reach);
  // Wind-cut mats have long, almost level runners. Sheltered
  // plants turn up earlier, especially on the leeward side.
  float shelter = fract(4.73 * twist);
  float wind = sin(angle - twist * 7.2);
  float low = .59 * age + .25 * abs(fork) + .16 * (1. - shelter);
  float arc = .077 + .262 * low + .061 * seed - .041 * wind;
  float lift = (1.12 - .97 * low + .22 * (seed - .5)) * (.85 + .26 * shelter + .15 * wind);
  float roll = .28 * sin(angle * 2.1 + 2.8 * t + seed);
  float heel = .022 + .048 * age;
  float rise = .18 - .108 * age;
  vec2 xz = axis * (heel * start) + ray * arc * reach;
  xz += tangent * (.046 * bend * (seed - .5) + side * (.30 + .076 * seed) * (.81 * start + .19 * bend));
  float h = -.039 + rise * start + lift * reach + .064 * bend;
  h += roll * side * t;
  // Keep one edge high as the opposite one bends towards the rock.
  h -= abs(side) * (.17 + .12 * seed) * (.65 * t + .51 * bend);
  // The smaller shoot springs from the same fork. Turn it up at
  // the second node, keeping fruit, wings and wood rooted together.
  if (spine) {
    float span = fruit ? .036 : aTex.x - .5;
    float splay = sin(angle * 4.3 + twist * 2.1);
    xz += tangent * (.103 * splay * reach + (.073 + .12 * reach) * span);
    xz -= ray * (.082 * reach + (.16 + .044 * seed) * span);
    h += span * (.24 + .22 * low) + (.27 * low - .069 + .072 * splay) * reach;
  }
  vec3 local = vec3(xz.x, h, xz.y);
  vec4 wp = M * vec4(local,1.);
  wp.xz += breeze(root) * max(0., h * M[1].y) * t * .71;
  vWorld = wp.xyz;
  vObj = local + twist * 10.;
  vN = mat3(M) * vec3(xz.x, .37, xz.y);
  vSpent = 0.;
  float cover = 1. - smoothstep(6.,10.,distance(root,uReach.xy));
  vInfo = vec4(.99609375, 0., uWalker.w > 0. ? 1. : 0., cover);
  if (wood) {
    // Three-sided stems taper through both segments of the fork.
    float a = mod(aTex.z + 1. + aTex.y, 3.) * 2.094395;
    // Keep each ring perpendicular to its own limb on a slope.
    vec2 run = fork == 0. ? axis * heel : .5 * ray * arc + tangent * (.046 * (seed - .5));
    float dy = fork == 0. ? rise : .5 * lift + .064;
    vec3 along = normalize(mat3(M) * vec3(run.x, dy, run.y));
    vec3 across = normalize(cross(along, M[1].xyz));
    vec3 n = across * cos(a) + cross(along, across) * sin(a);
    float size = mix(.018, .0037, 1.5 * t) * cover;
    wp.xyz += size * n;
    vN = n;
    vWorld = wp.xyz;
    vColor = vec3(.95,.78,.61) * (.78 + .28 * seed + .29 * aTex.x);
    vL = vec3((.12 + .77 * aTex.x) * .25, (floor(float(BARK_CELL) * .25) + .07 + .86 * aTex.y) / uSprayRows, .09);
    gl_Position = projectionMatrix * viewMatrix * wp;
    return;
  }
  if (fruit) {
    // Two rounded shoulders share their six-sided rim with a belt.
    // Knit the three quads to the caps without a seam in the wash.
    bool belt = mod(aInst.w - 32., 4.) > 1.5;
    float point = belt ? aTex.z + 1. + aTex.y + 3. * wing
                       : 2. * (aTex.z + 1.) + aTex.x + aTex.y;
    float azimuth = mod(point, 6.) * 1.04719755 + angle;
    float pole = 1. - 2. * (belt ? aTex.x : wing);
    vec3 radial = !belt && aTex.x < aTex.y ? vec3(0.,pole,0.) :
      vec3(.9 * cos(azimuth),pole * .44,.9 * sin(azimuth));
    // Small, irregular clusters appear at a fork. The two lateral
    // cones share the same attachment and move with the middle one.
    float cone = mod(floor((aInst.w - 32.) * .25), 3.) - 1.;
    float crop = fract(8.23 * twist + .81 * runner);
    float radius = (.012 + .004 * seed - .002 * abs(cone)) * cover;
    radius *= .73 + .27 * smoothstep(.12, .44, crop + .17 * cone);
    float offset = 1. - abs(cone);
    float turn = 2.16 * cone + 4.91 * seed;
    vec2 radialOffset = ray * cos(turn) + tangent * sin(turn);
    vec3 stem = normalize(M[0].xyz) * radialOffset.x + normalize(M[2].xyz) * radialOffset.y;
    wp.xyz += .014 * cover * stem * (.73 + .31 * crop);
    wp.y += cover * (.009 * cone + .01 * offset + .004);
    wp.xyz += radial * .002 * offset * cover;
    wp.xyz += radius * radial;
    vN = radial;
    vWorld = wp.xyz;
    vColor = mix(vec3(.277,.37,.15), vec3(.177,.236,.347), smoothstep(.12,.31,crop + .13 * cone));
    vColor *= .83 + .28 * offset + .21 * cone;
    vInfo = vec4(.99609375,0.,-2.,1.);
    vL = radial;
    gl_Position = projectionMatrix * viewMatrix * wp;
    return;
  }
  float cell = float(${SPRAY_INK.juniperTip}) + floor(fract(seed + (spine ? .38 : 0.)) * 4.);
  vec2 uv = vec2(u, spine ? aTex.x : .5 + (seed < .35 ? -side : side));
  vL = vec3((vec2(mod(cell,4.), floor(cell*.25)) + .012 + .976 * uv) / vec2(4.,uSprayRows), h);
  // Older runners grow in shade beneath the fresh, yellow-green ends.
  float sun = .5 + .5 * cos(angle - 2. * twist);
  // Keep the illuminated side legible, but avoid a hard line of
  // yellow on all nine tips when the whole plant is backlit.
  vColor = mix(vec3(.47,.55,.61), vec3(.99,1.04,1.09), t);
  vColor *= .76 + .34 * seed + .13 * bend;
  vColor *= mix(vec3(.84,.88,1.02), vec3(1.12,1.08,.95), sun * (.6 + .4 * t));
  vColor *= mix(vec3(.83,.94,1.01), vec3(1.04,1.,.86), shelter);
  gl_Position = projectionMatrix * viewMatrix * wp;
}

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
  if (aInst.w < -.5) {
    youngTree(M);
    return;
  }
  if (aInst.w > 4.5) {
    juniper(M);
    return;
  }
  if (aInst.w > 1.) {
    granite(M);
    return;
  }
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
  if (aInst.y < -.5) {
    float range = distance(root, uReach.xy);
    coverage *= aInst.x == ${SPRAY_INK.juniper}. ? smoothstep(6.,10.,range) : 1. - crownShare(range);
  }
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
  float footCell = aInst.y < -.5 ? -1. - aInst.y : aInst.y;
  float cell = aTex.z < 0. && shrub ? aCompanion : lowFan > .5 ? footCell : aInst.x;
  vec2 sprayUV = aTex.xy;
  vec3 sight = cameraPosition - M[3].xyz;
  float range = max(length(sight), .01);
#if !defined(CASTING) && !defined(MIRROR)
  // Large, soft saplings can envelop the lens as the chase camera
  // crosses a thicket. Fade the whole plant before the safety aperture
  // cuts its leaves in half. Leave its shadow and reflection in place.
  if (aInst.w < .5 && M[1].y > 1.2 && range < 12.) {
    float radius = 1.44 + .61 * width;
    float gap = length(vec3(sight.xz, max(0., sight.y - .89 * M[1].y)));
    coverage *= smoothstep(radius, radius + .69, gap);
  }
#endif
  // A short leafy spray behind the lower fronds. A second upright
  // wooden fork here would make a flat cross.
  bool matAtFork = aInst.x > float(BARK_CELL);
  bool roots = matAtFork || (aInst.x >= float(FIRST_ROOT) && aInst.x <= float(LAST_ROOT));
  // The bank beyond the walking limit has view-dependent silhouettes.
  // On the path every fan stays rooted at its planted size, even edge-on.
  bool soft = aInst.w < .5 || roots;
  float steep = soft ? 0. : smoothstep(.39, .89, sight.y / range);
  if (roots && aTex.z < 0.) cell = matAtFork ? aInst.y : float(BARK_CELL) + 1. + min(2., floor(3. * aInst.z));
  if ((roots || shrub || (soft && !crown)) && aInst.z < .5) sprayUV.x = 1. - sprayUV.x;
  if (crown) {
    // Keep each branch at its natural spread. Compressing the texture
    // of an end-on fan into the stem left tall streaks through the tree.
    vec2 facing = normalize((mat3(M) * vec3(normal.x, 0., normal.z)).xz);
    float across = abs(dot(facing, sight.xz)) / max(.01, length(sight.xz));
    // At head height the eye can look down at a root but still see
    // the branches edge-on. Open them fully only above the crown.
    vec3 toBough = sight - vec3(0., .48 * abs(M[1].y), 0.);
    float over = smoothstep(.36, .87, toBough.y / max(.01, length(toBough)));
#ifndef CASTING
    coverage *= mix(smoothstep(.19, .38, across), 1., over);
#endif
    stem = aBough.xyz;
    // Give the saplings on the boundary a broader habit. On the thin
    // side of a ledge the same drawing used to stretch threefold,
    // turning even a wide cedar into a column. Keep the foot planted.
    float room = width / max(.01, M[1].y);
    float rise = soft ? 1. : min(1., .29 + room * (1.01 + .44 * aInst.z));
    if (aInst.x == float(TAMARACK_CELL)) rise = min(rise, .19 + room * 1.18);
    // Tilt the three shoulders independently. Change only the outer
    // vertices so every side still shares the same foot and leader.
    float sweep = fract(7.17 * aInst.z + aTex.z * .371);
    float reachOut = abs(aBough.w) * 2.;
    stem.y += reachOut * (sweep - .57) * mix(.16, .26, aTex.y);
    stem.y *= rise;
    stem.xz *= mix(.84, 1.24, fract(5.83 * aInst.z - .393 * aTex.z));
    stem.x += (aInst.z - .5) * .178 * stem.y;
    // Reverse an entire profile, never an individual half. Flipping
    // only the second fan duplicated the cedar's right side and hid
    // the errant left-hand fork on the two faces most often in view.
    bool fork = aInst.x != float(SPRUCE_CELL) && aInst.z < .5;
    sprayUV.x = .5 + (fork ? -aBough.w : aBough.w);
    cell = aInst.x;
    // The three fans meet at the same trunk. The third one would
    // otherwise repeat the first fan, down to every tip and gap.
    // Pick its other profile in object space so the shadow agrees.
    // The painted join at the trunk must meet itself on every side.
    float age = fract(aInst.z * 5.71 + lowFan * .5);
    if (cell == float(SPRUCE_CELL) && age < .66)
      cell = age < .33 ? ${SPRAY_INK.spruceGap}. : ${SPRAY_INK.spruceShelf}.;
    if (cell == float(CEDAR_CELL) && age < .54) cell = ${SPRAY_INK.cedarFork}.;
    if (cell == float(TAMARACK_CELL) && age < .4) cell = ${SPRAY_INK.tamarackGold}.;
    // From the hill, look over the shoulders of the boughs. Roll the
    // outer tips apart while holding the shared leader and foot together.
    stem.xz += vec2(-aBough.z, aBough.x) * (aTex.y - .28) * over;
    stem.xz *= 1. - .16 * over;
    stem.xz *= .65 / max(.65, length(stem.xz));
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
      // A jack pine is a spreading tree, even when planted in a tight
      // gap. Avoid stretching its crown vertically on the steep banks.
      float space = width / max(.01, M[1].y);
      rise *= min(1., .22 + 1.09 * space);
      stem.xz *= 1.14;
    }
    if (cell == float(${SPRAY_INK.coppice})) {
      // Bow the upper shoots into the light above the lower fork.
      stem.xz += vec2(axis.y, -axis.x) * (.36 * (aInst.z - .5) * aTex.y);
      rise *= .86 + .17 * aInst.z + .12 * aTex.x;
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
      if (aInst.x == float(${SPRAY_INK.coppice}) || aInst.x == float(${SPRAY_INK.rowan})) {
        // Preserve the arc of a fine wood stem as it turns away.
        // Thin the leaves at grazing angles without making a spear.
        coverage *= smoothstep(.055, .24, broadside);
        cover = .52 + .48 * cover;
      }
      if (shrub) {
        // Seen edge-on, close the leaves into their twig. Pulling the
        // entire shoot down to the soil here makes it blink on a turn.
        stem.xz *= mix(.22, 1., cover);
      } else {
        stem.xz *= mix(.26, 1., cover);
      }
    }
  }
  // Ground blades share a narrow crown at soil level. Taller blades
  // bend together while the two low sprays fall away at different angles.
  if (aInst.w < .5 && (aInst.x == float(GRASS_CELL) || aInst.x == float(OAT_CELL))) {
    float bud = aTex.y - .114;
    float phase = aInst.z * 5.3 + aTex.z * 2.09;
    float lower = .5 + .5 * sin(phase);
    float tuftHeight = .85 + .29 * lower - .16 * lowFan;
    stem.y = position.y * tuftHeight;
    stem.xz *= .69 + .24 * lower;
    stem.xz += bud * (.16 * vec2(sin(phase),cos(phase)) - .08 * uWind.xy);
  }
  // The fronds meet at the painted crown and then open out on
  // different bearings. The same angle determines the grazing fade.
  vec3 bladeNormal = normal;
  bool oldFrond = cell == float(FERN_CURL) || cell == float(BRACKEN_CURL);
  bool frond = aInst.w < .5 && (oldFrond || cell == float(FERN_CELL) || cell == float(BRACKEN_CELL));
  if (frond) {
    // Avoid a second identical fan crossing the first through the crown.
    bool brown = cell == float(BRACKEN_CELL) || cell == float(BRACKEN_CURL);
    if (aTex.z < 0.) {
      cell = oldFrond ? (brown ? float(BRACKEN_CELL) : float(FERN_CELL))
                      : (brown ? float(BRACKEN_CURL) : float(FERN_CURL));
    }
    float t = aTex.y - .049;
    vec2 ray = normalize(normal.xz);
    float arc = .29 + .11 * aInst.z + .072 * abs(aTex.z);
    float lift = .92 - .23 * abs(aTex.z) - .09 * lowFan;
    // A fern on a steep bank spreads sideways into air. Cancel the
    // downhill fall along the stalk, leaving the crown itself seated.
    vec2 grade = vec2(M[0].y, M[2].y) / M[1].y;
    float drop = max(0., -dot(ray, grade));
    lift += arc * drop * .83;
    vec2 across = vec2(ray.y, -ray.x);
    stem.xz = across * (aTex.x - .5) * (.53 + .31 * aTex.y) + ray * t * arc;
    stem.y = t * lift;
    bladeNormal = vec3(ray.x * lift, -arc, ray.y * lift);
  }
  // Lichen spreads over a rock. Fold the three sprigs down into a
  // low cushion on the sampled ground plane, sharing a central ridge.
  // The lichen behind a fern shares its ground plane, never its
  // upright stature. Flatten just the companion in a mixed tuft.
  bool cushion = cell == float(LICHEN_CELL) && aInst.w < .5;
  // Junipers creep out from a woody centre. Spread each branch
  // into its own sector rather than crossing upright slabs.
  if (aInst.w < .5 && cell == ${SPRAY_INK.juniper}.) {
    vec2 ray = aTex.z < -.5 ? vec2(-.866,-.5) : aTex.z > .5 ? vec2(.866,-.5) : vec2(0.,1.);
    vec2 across = vec2(ray.y,-ray.x);
    float t = aTex.y - .05;
    float size = fract(7.61 * aInst.z + aTex.z * .38);
    // The two shorter sprays lie closer to the granite. The crown
    // stays above them, leaving a gap between the tips on each side.
    float side = abs(aTex.z);
    float arc = .24 + .12 * size + .17 * side;
    float lift = 1.06 + .32 * size - .61 * side;
    stem.xz = ray * (t * arc + .069) + across * (aTex.x - .5) * (.43 + .47 * aTex.y);
    stem.y = t * lift;
    bladeNormal = vec3(ray.x * lift, -arc, ray.y * lift);
    // Flip the lower two sprays independently, leaving the central
    // stem fixed so that the tallest leaders do not mirror each other.
    if (aTex.z * (aInst.z - .5) > 0.) sprayUV.x = 1. - sprayUV.x;
  }
  if (cushion) {
    vec2 ray = aTex.z < -.5 ? vec2(-.866,-.5) : aTex.z > .5 ? vec2(.866,-.5) : vec2(0.,1.);
    float t = aTex.y;
    vec2 across = vec2(ray.y,-ray.x);
    // Each lichen colony has one strong lobe and two shorter ones.
    // Leave breaks between cushions and turn their forks independently.
    float growth = fract(7.81 * aInst.z + .382 * aTex.z);
    float spread = .36 + .27 * growth;
    if (growth < .37) sprayUV.x = 1. - sprayUV.x;
    stem.xz = ray*(spread*t-.10) + across*(aTex.x-.5)*(.48+.21*t+.21*growth);
    stem.y = (.34 + .19*growth) * (1. - t) - .10*t;
    if (aInst.x != aInst.y) {
      stem.xz = .58 * stem.xz + .04 * ray + .22 * across * (aInst.z > .5 ? 1. : -1.);
      stem.y = .1 - .145*t;
    }
  }
#ifndef CASTING
  // Looking directly along a folded frond reveals a blade-thin stripe
  // across its neighbour. Stipple that fan out at grazing angles. Use
  // both tangents so the contact shear on steep slopes is included.
  if (aInst.w < .5 && !cushion && !crown && range < 12.) {
    vec3 side = vec3(bladeNormal.z, 0., -bladeNormal.x);
    vec3 face = cross(mat3(M) * side, mat3(M) * cross(bladeNormal, side));
    float broadside = abs(dot(normalize(face), sight)) / range;
    float visible = frond ? smoothstep(.185, .37, broadside) : smoothstep(.045, .205, broadside);
    coverage *= mix(visible, 1., smoothstep(8.,12.,range));
  }
#endif
  // The sun sees the uncut shrub even if the walker stands inside it.
#ifdef CASTING
  // At shadow-map scale a few fine blades can occupy one texel.
  // Require more leaf coverage for short tufts to cast a solid mark.
  if (aInst.w < .5 && (aInst.x == float(GRASS_CELL) || aInst.x == float(OAT_CELL))) {
    coverage *= mix(.46, .92, smoothstep(.18, .76, M[1].y));
  }
  bool bendShrub = false;
#else
  bool bendShrub = shrub && uWalker.w > 0. && uWorkSpace == 0.;
#endif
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
  // Keep the mip filter away from the neighbouring atlas cell when
  // the sky is showing through a bare fork or a fine reed tip.
  bool birchLeaf = cell == float(${SPRAY_INK.coppice});
  if (birchLeaf) {
    // Let neighbouring stems break at different heights. One root
    // can carry a tall fork above shorter shoots on the shaded side.
    float age = fract(7.38 * aInst.z + .38 * aTex.z);
    if (age < .8) cell = float(${SPRAY_INK.birchSpur}) + floor(5. * age);
  }
  sprayUV = .012 + .976 * sprayUV;
  vec3 local = wp.xyz - M[3].xyz;
  float level = mix(aTex.y, .114 + local.y / M[1].y, aInst.w);
  if (cushion) level = .26 + .37 * aInst.z - .16*aTex.y;
  vL = vec3((vec2(mod(cell, 4.), floor(cell * .25)) + sprayUV) / vec2(4., uSprayRows), level);
  vColor = mix(vec3(.67, .78, .75), vec3(1.04,1.02,.96), level) * (.9 + .2 * aInst.z);
  // Separate shaded, woody thickets from soft plants on the trail.
  float family = sin(dot(root, vec2(.146, .203))) * .54 + aInst.z - .5;
  vColor *= vec3(1. + .104 * family, 1. + .021 * family, 1. - .1 * family);
  vColor *= mix(vec3(1.), mix(vec3(.62,.755,.81), vec3(.93,.965,1.), smoothstep(.1,.82,level)), aInst.w);
  // A few exposed thickets are already turning bronze. Keep quiet,
  // cool green pockets on the shaded bank. All fans at a root share
  // the same seasonal wash, with a separate value for young tips.
  float warm = sin(root.x * .098 + root.y * .161) * .52
             + cos(root.y * .132 - root.x * .082) * .31 + .48 * (aInst.z - .5);
  float bronze = smoothstep(.33, .86, warm) * smoothstep(.13,.76,level);
  float blue = 1. - smoothstep(-.75,-.28,warm);
  vColor *= mix(vec3(1.),vec3(.76,.97,1.22),blue * .84);
  vColor *= mix(vec3(1.),vec3(1.48,1.08,.69),bronze);
  vColor *= mix(.86,1.09,smoothstep(.16,.72,level));
  // Broadleaf thickets turn in pockets along the same bank. Keep the
  // shaded foot green and let copper colour climb into the sun.
  if (aInst.w > .5 && !crown && !roots && aInst.x != float(JACKPINE_CELL)) {
    float bank = .47 * sin(dot(root,vec2(.32,-.16))) + .42 * cos(dot(root,vec2(.11,.46)));
    float flame = smoothstep(-.15, .66, bank + .5 * (aInst.z - .5));
    vec3 rust = mix(vec3(1.42,1.16,.68),vec3(1.86,.87,.61),aInst.z);
    vColor *= mix(vec3(1.), rust, flame * smoothstep(.05,.55,level));
  }
  // Some young birches are still green at the heel of the stand.
  // Reserve the brightest gold for the upper leaves, outside shade.
  if (birchLeaf) {
    float season = smoothstep(.22,.86, .42 * family + .46 * aInst.z + .34 * level);
    vColor *= mix(vec3(.58,.91,1.35), vec3(.9,1.03,.97), season);
  }
  // The silhouette of a young tree gets the same pen as a mature tree.
  // All its half-crowns share one id so the folded join stays invisible.
  float ink = crown ? .12 + .73 * aInst.z : .99609375;
  vInfo = vec4(ink, 0., walkThrough ? 1. : 0., coverage);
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
  #ifdef FOREST
  // The camera and its water reflection share a horizontal position.
  // Positive w identifies a silhouette (plus 8 when a detailed tree is
  // present). Negative w encodes the row of a detailed model.
  float reach = distance(M[3].xz, cameraPosition.xz);
  float fine = 1. - smoothstep(60., 88., reach);
  bool branchRow = aInst.w < 0.;
  float species = aInst.w > 8. ? aInst.w - 8. : aInst.w;
  vec3 stem = position, pigment = aColor, face = normal;
  vec4 pen = aInfo, grain = aTex;
  #ifdef TREELINE
  vBranch = vec2(-1.);
  if (!branchRow) {
    // Three layers, four quads each, leave four triangles for a
    // tapered trunk. The middle tree shares the 28-triangle near buffer.
    int v = gl_VertexID;
    float top = species == 6. ? 6.4 : 7.45;
    float girth = species == 6. ? 2.36 : species == 5. ? 2.67 : 1.91;
    if (v < 72) {
      int point = v % 6;
      float right = float(point == 1 || point == 4 || point == 5);
      float high = float(point == 2 || point == 3 || point == 5);
      float sheet = float(v / 24);
      float u = (float((v / 6) % 4) + right) * .25;
      // One softly curved crown faces the eye. Transform the view
      // bearing into the planted tree's frame, preserving its lean.
      vec2 sight = cameraPosition.xz - M[3].xz;
      vec2 eye = vec2(dot(sight,M[0].xz),dot(sight,M[2].xz));
      eye = dot(eye,eye) > .000001 ? normalize(eye) : vec2(0.,1.);
      vec3 tangent = vec3(eye.y,0.,-eye.x);
      vec3 axis = vec3(eye.x,0.,eye.y);
      float r = 2.*u - 1.;
      float breezeSide = sin(.029 * M[3].x - .048 * M[3].z);
      float exposure = .6*breezeSide + .4*sin(aInst.z*5.);
      float lift = 1. - .031*abs(r) + r*.072*exposure;
      float shoulder = 1. - .21 * r * exposure;
      if (species == 5.) shoulder *= 1.19 - .17*fract(aInst.z);
      if (species == 6.) shoulder *= 1.04 + .18*sin(aInst.z*3.2);
      // Let open white pine crowns spread well beyond the upright
      // birches, while spruce narrow in the lee of the shoreline.
      girth *= (species == 5. ? 1.24 : 1.08) * (.84 + .31*aInst.x);
      lift *= .935 + .13*fract(aInst.z);
      stem = girth * ((r*shoulder + high * .13 * exposure) * tangent + axis*(.135 - .21*r*r));
      stem.y = mix(.03, top*lift, high);
      face = normalize(tangent*r*.72 + axis*.8 + vec3(0.,.38+high,0.));

      int cell = species < 5. ? int(species)-1 : (species == 5. ? 4 : 6) + int(mod(sheet + floor(aInst.z),2.));
      float form = floor(3. * fract(5.37 * aInst.z + .17));
      // Secondary growth follows the grove, not the grid. It is only
      // part of the distant silhouette, beyond the playable foreground.
      if (sheet > 1.5) {
        float group = sin(M[3].x * .093 + M[3].z * .135) + .62 * sin(M[3].z * .34);
        float youth = fract(aInst.z * 1.17);
        float gap = smoothstep(-.17,.63, group + youth - .48);
        float side = (aInst.x < .49 ? -1. : 1.);
        float shift = 1.18 + 1.07 * fract(aInst.z * 7.);
        float size = (.32 + .28*youth) * gap * smoothstep(77.,119.,reach);
        stem = tangent * (side * shift + 2.27*r*size) + axis * (-.35 + .11*size*(1.-r*r));
        stem.y = mix(-.78, 7.53*size, high);
        if (size < .05) stem = vec3(0.);
        form = 1.;
        cell = int(mod(floor(aInst.z*31.),4.));
      } else if (sheet > .5) {
        float growth = fract(aInst.z * 2.91);
        float skirt = smoothstep(51.,90.,reach) * smoothstep(.07,.32,growth);
        float sway = 2. * fract(aInst.z * 5.1) - 1.;
        stem = tangent * (r * (1.87 + 1.11*growth) + .78*sway) + axis * (.44 - .53*r*r);
        stem.y = mix(-.45, .95 + 1.36 * growth, high);
        stem *= skirt;
        cell = int(floor(aInst.z));
        form = 3.;
      }
      vBranch = (vec2(float(cell), form) + vec2(u,high)) / vec2(8.,4.);
      pigment = vec3(.81+.29*aInst.x,.89+.19*aInst.x,1.16-.26*aInst.x) * (.82 + high*.29);
      // Carry cool shade into the recesses, leaving a broken
      // yellow-green rim on the side where the light catches.
      float sunward = dot(normalize(mat3(M)*tangent), uLightDir);
      float rimLight = .5 + .5*r*sunward;
      pigment *= mix(vec3(.59,.69,.82), vec3(1.28,1.18,1.02), high * (.57 + rimLight*.55));
      if (sheet > 1.5) pigment *= vec3(.74,.82,.89);
      if (sheet < .5) {
        // Dawn and dusk catch the tips of the upper boughs, with
        // cooler needles visible inside a widening birch or pine.
        float edge = max(0.,sunward * r) * high;
        pigment *= vec3(1.) + vec3(.53,.25,.054) * edge;
        float grove = .5 + .33 * sin(M[3].z*.074) + .17 * sin(M[3].x*.138);
        pigment *= mix(vec3(.71,.91,1.21),vec3(1.26,1.13,.78),grove);
        pigment *= 1. + .19 * exposure * r;
      }
      pen = vec4(.117,0.,0.,0.);
    } else {
      int point = v % 3;
      float angle = (float((v-72)/3) + float(point == 1)) * 1.5707963;
      face = vec3(cos(angle),0.,sin(angle));
      stem = point == 2 ? vec3(0.,top*.81,0.) : face*.135 - vec3(0.,.29,0.);
      pen = vec4(.111,0.,2.,0.);
      pigment = species == 6. ? vec3(.78,.73,.58) : vec3(.31,.234,.175);
    }
    grain = vec4(stem, aInst.x);
  } else
  #endif
  if (branchRow || species >= 5.) {
    int row = branchRow ? int(-aInst.w) - 1 : int(species) - 5;
    ivec2 cell = ivec2(3 * gl_VertexID, row);
    vec4 p = texelFetch(tCrowns, cell, 0);
    vec4 n = texelFetch(tCrowns, cell + ivec2(1, 0), 0);
    vec4 c = texelFetch(tCrowns, cell + ivec2(2, 0), 0);
    stem = p.xyz;
    pigment = c.rgb;
    if (n.w == 4.) {
      pigment *= vec3(.91 + .16 * aInst.x, .86 + .22 * aInst.x, .8 + .06 * aInst.z);
      pigment = mix(pigment, vec3(.30, .42, .35), smoothstep(59., 175., reach));
    }
    if (n.w == 3.) pigment *= vec3(.90 + .19 * aInst.x, 1., 1.14 - .25 * aInst.x);
    face = n.xyz;
    pen = vec4(p.w, 0., n.w, 1.);
    grain = vec4(stem, c.w);
    #ifdef BOUGHS
    if (p.w < 0.) {
      pen.x = .117;
      grain = vec4(100., -1. - p.w, c.w, .5);
    }
    #endif
  } else if (aInfo.z == 3.) {
    // Break the even tier edges and lift the lower whorls on older trees.
    float age = aInst.x;
    float low = 1. - position.y / 7.45;
    float offset = sin(aInst.z * 7. + dot(position, vec3(2.3, 4.1, 1.7)));
    stem.xz *= (.82 + .24 * age) * (1. + .21 * offset);
    stem.y += low * (.9 * age + .39 * offset);
    pigment *= vec3(.88 + .25 * age, .96 + .11 * offset, 1.15 - .31 * age);
  }
  // Keep one crown at full width through the exchange. Collapse unused
  // triangles to a single point before wind can bend them into slivers.
  float spread = branchRow ? min(1., fine * 1.8) : aInst.w > 8. ? 1. - smoothstep(.5, .98, fine) : 1.;
  // The same tree keeps its stance when the individual branch rows give
  // way to painted fans. Broaden one shoulder and let the leader curve
  // back over the trunk. The roots stay at their surveyed positions.
  // Lift the whorls on trees in open groups and let older branches
  // hang on one side. This continuous bend leaves joined pieces joined.
  float bend = 2. * aInst.x - 1.;
  if (branchRow) {
    float habit = sin(aInst.z * 2.33 + M[3].x * .023);
    float span = clamp(dot(stem.xz,stem.xz) * .23, 0., 1.);
    float mid = smoothstep(.62, 2.23, stem.y) * (1. - smoothstep(5.06, 7.32, stem.y));
    stem.y += mid * ((stem.y - 3.93)*habit*.24 + span*(.57*bend + .16*stem.x));
    stem.xz *= 1. + mid*(.17*habit + .087*stem.z);
    pigment *= mix(vec3(.85,.88,.89), vec3(1.13,1.04,.91), smoothstep(2.65,7.,stem.y));
  }
  float shoulder = smoothstep(.64, 7.1, stem.y);
  stem.xz *= 1. + shoulder * vec2(.17*bend, .21 - .38*fract(aInst.z));
  stem.z += bend * shoulder * (1.37 - shoulder);
  stem.x += (.022 * aInst.z - .088) * max(stem.y, 0.);
  // Scale height along with width. Flattening a crown on just X/Z
  // leaves bright vertical wires behind the other tree at the handoff.
  stem *= spread;
  vec4 wp = M * vec4(spread == 0. ? vec3(0.) : stem, 1.);
  #else
  vec4 wp = M * vec4(position, 1.);
  #endif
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
  #ifndef FOREST
  #ifdef USE_INSTANCING
  // Let neighbouring trees seek different gaps above the walking
  // band. Use the same instance seeds and world height for every LOD.
  vec2 lean = (aInst.xz - vec2(.5, 4.)) * vec2(.32, .028);
  float high = max(0., wp.y - M[3].y - 3.2);
  // Bring the lean in over the first two metres above the clearance
  // line. The slope is continuous at both ends.
  float slope = min(1., high * .5);
  float rise = (high - slope) * slope;
  float growth = .32 * aInst.x - .16;
  wp.xz += lean * rise;
  wp.y += growth * rise;
  // Shear the roots onto the rock. The stem returns to upright
  // below the first living branch, including in the shadow pass.
  if (aInst.w > 1023. && position.y < 1.25) {
    vec2 rise = (vec2(floor(aInst.w / 1024.), mod(aInst.w, 1024.)) - 512.) / 128.;
    vec2 reachXZ = wp.xz - M[3].xz;
    float toe = smoothstep(.18, .58, length(position.xz));
    wp.y += (dot(reachXZ, rise) - .46 * toe * M[1].y) * (1. - smoothstep(.11, 1.25, position.y));
  }
  #endif
  float reach = distance(M[3].xz, cameraPosition.xz);
  #endif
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
  #ifdef FOREST
  vObj = stem + aInst.z * vec3(37.1, 11.3, 23.7);
  vN = mat3(M) * face;
  vColor = pigment;
  vInfo = vec4(pen.xyz, grain.w + aInst.z);
  #else
  vObj = position + aInst.z * vec3(37.1, 11.3, 23.7);   // each instance gets its own stretch of the object-anchored noise
  vN = mat3(M) * normal;
  #if defined(CANOPY) && defined(USE_INSTANCING)
  // Inverse transpose of the same shear and stretch for the high wood.
  vN.y = (vN.y - slope * dot(lean, vN.xz)) / (1. + growth * slope);
  // Needles on neighbouring trees catch different colour in the light.
  // Keep the trunk, shadows and lower edges of the walking route stable.
  float wash = (fract(aInst.z * .61) - .5) * slope;
  vColor = aColor * (1. + vec3(.38, .12, -.24) * wash);
  #else
  vColor = aColor;
  #endif
  vInfo = vec4(aInfo.xyz, aTex.w + aInst.z);
  #endif
  // instances of one mesh must not share ink ids, or two neighbours would merge: shift each one's ids (never the THIN id)
  if (aInst.x > 0. && vInfo.x < .99) vInfo.x = (16. + mod(floor(vInfo.x * 2048. + .5) - 16. + floor(aInst.x * 2003.), 2003.)) / 2048.;
  #ifdef CABIN
  vec3 fittingNormal = normal;
  fittings(M, wp, fittingNormal, vColor, vInfo.y);
  vN = mat3(M) * fittingNormal;
  vWorld = wp.xyz;
  #endif
  vSpent = aInst.y;
  // turn the local frame so x runs along the piece (grain, lay, brush drag)
  #ifdef FOREST
    vL = grain.yzx;
  #elif defined(TERRAIN)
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
#ifdef TREELINE
uniform sampler2D tTreeline;
in vec2 vBranch;
#endif
#ifdef BOUGHS
uniform sampler2D tBoughs;
#endif
${SHADOW_WASH}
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
#if defined(TERRAIN)
uniform vec4 uSoles[8];
uniform vec4 uHearth;
uniform vec4 uTimber;
uniform sampler2D tRest;
#endif
uniform float uContact;
uniform vec4 uLampTint[4];
uniform int uPass;
uniform float uSteadyInk;
${NOISE}
#ifdef TERRAIN
${WET_MARGIN}
#endif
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
uniform vec4 uTrout;
uniform vec4 uLanding, uShingle, uDrying, uCairn;
uniform vec4 uMoss;   // flattest slope moss grows on (normal.y), lowest height, bias, tuft strength
uniform vec2 uBeds;   // bedding spacing, joint spacing (metres)
${GROUND_MARKS}
#endif
const vec3 INK = ${glsl(PAL.ink)};
void main(){
  float mirrorHeight = 0.;
#if defined(ANIMAL) && defined(MIRROR)
  mirrorHeight = waveSurface(vWorld.xz);
#endif
#ifdef MIRROR
  // the mirrored pass keeps only what stands above the water. Only the mirror's twin of each material has this
  // line: a shader that can discard is shaded before the graphics card knows what hides it, so the colour and
  // ink passes go without it and shade each pixel once.
  if (uFlip < 0. && vWorld.y > mirrorHeight) discard;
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
  vec3 P = vec3(vWorld.x, vWorld.y * uFlip + 2. * mirrorHeight, vWorld.z);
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
    // A broadening aperture around the lens keeps close boughs from
    // filling the frame while leaving a canopy over the trail beyond.
    float lens = smoothstep(.36, 1., t);
    float edge = length(gap) - (.63 + .32*t + 1.32*lens + uWorkSpace);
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
  #ifdef TREELINE
  if (vBranch.x >= 0.) {
    vec4 needles = texture(tTreeline, vBranch);
    if (needles.a < .4) discard;
    base *= needles.rgb / needles.a;
    // A continuous crown normal across planes avoids a hard light seam.
    n = normalize(n * .42 + vec3(0.,.79,0.));
  }
  #endif
#ifdef BOUGHS
  // The third grain coordinate flags an atlas tile. Opaque stems and
  // inner growth keep the normal local frame and bark wash.
  if (vL.z > 99.) {
    vec4 pigment = texture(tBoughs, vL.xy, -.48);
    if (pigment.a < mix(.48, .38, smoothstep(5., 32., dist))) discard;
    vec3 wash = pigment.rgb / pigment.a;
    float leaf = step(3.5, vInfo.z);
    base *= mix(vec3(.36, .31, .25) + wash * vec3(1.42, 1.27, 1.17),
                vec3(.32, .44, .53) + wash * vec3(.92, 1., 1.26), leaf);
    n = normalize(n + vec3(0., .36, 0.));
  }
#endif
#ifdef UNDERGROWTH
  // Powder bloom catches a blue sky reflection above the dark fruit.
  if (vInfo.z < -1.5) {
    base *= .75 + .62 * gn.y;
    base += vec3(.42,.53,.59) * smoothstep(.55, .98, dot(gn,vec3(.37,.87,-.32)));
  } else if (vInfo.z < 0.) {
    if (vL.y > .5) {
      float seam = vnoise(P.xz * 3.8 + P.y * 6.);
      float moss = vL.z * smoothstep(.55, .65, seam);
      base = mix(base, vec3(.28,.32,.125), .79 * moss);
      base *= .94 + .18 * seam + .28 * smoothstep(.78, .84, seam);
      // Worn tops catch a narrow band of skylight. Use the world
      // position across both the cap and the sides so the seams meet.
      vec2 q = P.xz + vec2(.55, -.37) * P.y;
      vec4 grit = vnoise4(q * 63.);
      float vein = dot(q, vec2(9., 5.)) + vL.y * 56. + .13 * (grit.b - .5);
      float quartz = 1. - smoothstep(.016, .088, abs(fract(vein) - .5));
      float nearChip = 1. - smoothstep(6., 14., dist);
      float lip = smoothstep(.54, 1., vL.x + .36 * (grit.r - .5));
      float edge = smoothstep(.81, 1., vL.x + .17 * (grit.r - .5));
      float light = mix(.67, .99 - .29 * lip + .23 * edge, vL.z);
      base *= light * (.78 + .31 * seam);
      base = mix(base, vec3(.24, .27, .16), edge * smoothstep(.29, .65, seam) * .67);
      base += vec3(.18,.155,.112) * nearChip * ((grit.r - .5) * .61
           + .51 * quartz * smoothstep(.34,.73,grit.a) + .53 * smoothstep(.71,.87,grit.g));
    } else {
      // Independent projections keep the moss from stretching into
      // stripes wherever a slanted lip lines up with one noise axis.
      vec4 bed = vnoise4(P.xz * 2.6);
      vec4 grain = vnoise4(vec2(.66 * P.x - .75 * P.z, P.y) * 4.7 + .55 * bed.xy);
      vec4 flake = vnoise4(P.zx * 16. + vec2(3., -4.) * P.y + 1.1 * grain.xy);
      // A darker damp foot and a broken vein at the edge. Keep the
      // grain continuous over the crease between the sides and the top.
      float dry = smoothstep(-.09, .45, -vL.y - 2. + .27 * (flake.g - .5));
      float close = 1. - smoothstep(8., 19., dist);
      float crack = abs(mix(bed.b, grain.b, .32) - .48 + .055 * (flake.r - .5));
      float line = smoothstep(.28, .48, flake.a) * (1. - smoothstep(.006, .029, crack));
      base *= (.68 + .32 * dry) * (.79 + .23 * grain.g + .24 * flake.r - .32 * close * line);
      base += vec3(.15,.135,.09) * close * smoothstep(.74, .87, flake.b);
      float cover = mix(bed.r, grain.r, .46) + .39 * (flake.b - .5) + .17 * vL.z + .15 * (1. - dry);
      // Trace the bedding planes across the sides as well as the lid.
      // Slightly broken lips catch light over the darker clefts.
      float strata = dot(P, vec3(.58, 2.68, .39)) + .43 * grain.r + .11 * flake.b;
      float seam = abs(fract(strata) - .5);
      float open = (1. - smoothstep(.011, .085, seam)) * smoothstep(.15, .67, bed.a);
      float lip = (1. - smoothstep(.015, .06, abs(fract(strata) - .59))) * flake.r;
      base *= 1. - .55 * close * open;
      base += vec3(.27, .24, .19) * close * lip;
      float moss = smoothstep(.655, .75, cover);
      vec3 lichen = mix(vec3(.144,.19,.084), vec3(.47,.453,.183), flake.g);
      vec3 crust = mix(lichen, vec3(.57,.59,.435), .68 * smoothstep(.48,.78,grain.a));
      base = mix(base, crust * (.65 + .35 * dry), .88 * moss);
      base += vec3(.19,.18,.085) * close * moss * smoothstep(.63,.84,flake.b);
    }
  } else {
    // Premultiplied mip levels keep fine stems free of dark box edges.
    // Let the next row of trees recede into cool reflected skylight.
    // Take a softer mip there so fine jets of light stay on the near boughs.
    float recess = smoothstep(11., 25., dist);
    vec4 spray = texture(tSprays, vL.xy, (vInfo.x < .99 ? -.57 : 0.) + .97 * recess);
    if (spray.a < mix(.48, .29, smoothstep(4., 24., dist))) discard;
    // Stipple in the painted texture so the pattern follows the branches
    // and stays still when the camera turns. Keep normal depth writes.
    if (vInfo.w < 1.) {
      vec2 texel = floor(vL.xy * vec2(textureSize(tSprays, 0)));
      // A thinning tree sheds sprays at their frayed edges first.
      // Hold the opaque core of a leaf until the tip has receded.
      // Near grass and flower heads fade on the original fine grain.
      if (vInfo.x < .99) {
        float cutoff = mix(hash12(texel), 1. - spray.a, .42);
        if (cutoff >= vInfo.w) discard;
      } else if (hash12(texel) >= vInfo.w) discard;
    }
    // A tuft can brush the boots. Only tall leaves crossing the torso
    // or face need a window, including when looking up a steep bank.
    if (uFlip > 0. && vInfo.z > .5 && dist < uWalker.w + 1.) {
      vec3 line = cameraPosition - uWalker.xyz;
      vec3 here = vWorld - uWalker.xyz;
      float t = clamp(dot(here, line) / (uWalker.w * uWalker.w), 0., 1.);
      vec3 gap = here - line * t;
      // Project a tapered opening around the whole figure, including
      // the boots. Widen it near the lens so no leaf fills the frame.
      gap.y *= gap.y < 0. ? mix(.53, 1., t) : .55;
      float aperture = .6 + .35 * t + uWorkSpace;
      if (length(gap) < aperture || dist < 1.1) discard;
    }
    base *= spray.rgb / spray.a;
    // Branches sample a broad patch of sky. Keep cool shadow inside
    // dense shrubs instead of lighting each fan the same way.
    float branch = vnoise(O.xy*3.3 + O.z*1.84);
    n = normalize(n * .56 + vec3(.03, .39 + .24 * branch, 0.));
    base *= .90 + .20 * branch;
    if (vInfo.x < .99) {
      // Cool hollows under the needles and distinct, sunlit tips. Tie
      // the light to the printed strokes so it travels with the wind.
      float pigment = spray.g / spray.a;
      float lit = smoothstep(.36, .72, pigment);
      float fleck = smoothstep(.23,.71,branch) * lit;
      // A broad wash across each branch holds it together at
      // distance. Save the palest greens for the sunward rim.
      if (vInfo.y > .5) {
        float rim = smoothstep(.43, .92, dot(n, uLightDir));
        vec3 cold = vec3(.83,.96,1.17);
        vec3 warm = vec3(1.23,1.14,.98);
        base *= mix(cold, warm, rim * (.38 + .38 * lit + .24 * fleck));
        base = mix(base, vec3(.19,.34,.21), .19 * lit);
      } else {
        base *= mix(vec3(.81,.88,.96), vec3(1.45,1.24,1.07), .61 * lit + .39 * fleck);
      }
    }
    base = mix(base, vec3(.115, .209, .21), .39 * recess);
  }
#endif
#ifdef ANIMAL
  // Behind an otter, wet silt merges with the bank in short
  // broken streaks. Preserve shell fragments in a separate material.
  if (vInfo.z == ${KIND.SLIDE}.) {
    vec2 run = vec2(vL.x * vL.y, vL.z);
    float bed = vnoise(P.xz * 8. + 12.);
    float grain = vnoise(P.xz * 41.);
    float fringe = abs(vL.x + .37 * (bed - .5) + .16 * (grain - .5));
    float reaches = smoothstep(-.15,.38,run.y + .24 * (bed - .5));
    float fade = smoothstep(.026,.157,vL.y) * (.29 + .71 * reaches);
    float press = 1. - smoothstep(.13,.94,fringe);
    if (fade * (.23 + .76 * press) < .21 + .37 * grain + .25 * bed) discard;
    // Dry banksides break into warm ochre, rubbed earth into grey.
    float drift = vnoise(vec2(vL.x * 6., run.y * 4.2));
    vec3 mud = mix(vec3(.246,.169,.118), vec3(.485,.37,.244), bed);
    vec3 wetClay = vec3(.187,.149,.116) * (.79 + .59 * drift);
    base = mix(mud, wetClay, press * (.54 + .44 * grain)) * (.71 + .55 * grain);
    base *= 1. + .17 * smoothstep(.52,.72,drift);
    // Water collects in the shallow rut and catches streaks of sky.
    // Bend the thin highlights along the animal's path.
    float groove = run.x + .022 * (drift - .5) + .037 * (bed - .5);
    float stria = vnoise(vec2(groove * 105.,run.y * 9.));
    float channel = 1. - smoothstep(.021,.094,abs(groove));
    float glaze = (.18 + .46 * channel) * smoothstep(.35,.69,bed + .24 * (grain - .5));
    float gleam = smoothstep(.57,.83,stria) * channel;
    base = mix(base, vec3(.195,.234,.221),glaze);
    base += vec3(.116,.131,.123) * gleam * smoothstep(.33,.75,grain);
    base *= .85 + .29 * stria;
  }
#endif
#ifdef TRAIL
  // The first footprints on a beach are intermittent. Let the actual
  // shore show through gaps, narrowing the wash near both ends.
  if (abs(vInfo.z - 16.) < .5) {
    float footprint = max(length(dFdx(O.xz)), length(dFdy(O.xz)));
    float dust = vnoise(O.xz * 3.3);
    float grit = vnoise(O.xz * 15.2);
    float stain = vnoise(O.xz * .79);
    float end = smoothstep(0., 4.3, vInfo.w);
    float run = vnoise(O.xz * .41 + 37.);
    float fringe = abs(vL.y + .63 * (stain - .5) + .37 * (dust - .5) + .17 * (run - .5));
    float wear = (1. - smoothstep(.65, 1.63, fringe)) * (.18 + .82 * end);
    float chip = .47 * dust + .28 * grit + .25 * stain;
    if (wear < .075 + .88 * chip) discard;
    vec3 sand = mix(vec3(.49, .43, .35), vec3(.71, .64, .51), dust);
    base = mix(sand, base, .16 + .84 * end);
    // The trail darkens where boots wear the soil away, independent
    // of the triangle columns. Let each side take a different line.
    float centre = 1. - smoothstep(.05, .79, fringe + .31 * (grit - .5));
    base *= mix(vec3(1.), vec3(.77,.72,.69), centre * end);
    float scatter = .27 * (dust - .5) + .38 * (grit - .5);
    float edge = smoothstep(.42, 1.12, fringe + scatter);
    vec3 grass = mix(vec3(.238,.31,.171), vec3(.49,.46,.205), smoothstep(.28,.69,run));
    vec3 thatch = mix(base, grass, .32 + .53 * smoothstep(.3,.63,dust));
    base = mix(base, thatch, edge * end);
    base *= .79 + .46 * chip;
    // Low quartz chips gather at the lip. Warm sand and grey scree
    // share the same shadow, including where boots have worn a hollow.
    vec2 stone = pebbles(O.xz, .22, .47, 57., footprint);
    float bank = smoothstep(.35,.85,edge + dust - .23);
    vec3 chipInk = mix(vec3(.28,.23,.165), vec3(.72,.65,.51), grit);
    base = mix(base, chipInk, stone.x * (.24 + .67 * bank));
    base *= 1. - .61 * bank * stone.y;
    // Needles lie in bunches beside the packed strip. A few
    // curled yellow leaves catch light against the cool ground.
    float litter = smoothstep(.25,.87,stain + .42 * edge + .17 * dust - .24);
    float straw = flecks(O.xz, .121, .038, .0045, .57, 29., footprint);
    float leaf = flecks(O.xz, .33, .035, .018, .5, 91., footprint);
    base = mix(base, vec3(.159,.096,.061), straw * litter * .82);
    base = mix(base, mix(vec3(.34,.12,.044),vec3(.92,.53,.134),grit), leaf * litter);
    base *= 1. - .18 * smoothstep(.63, .82, grit) * (1. - smoothstep(.4, 1., fringe));
  }
#endif
  float id = vInfo.x;
  #ifdef UNDERGROWTH
  // Young conifers keep the branch index here. No leaf emits light.
  float glow = 0.;
#else
  float glow = vInfo.y * (1. - vSpent);
#endif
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
  // Above the low banks the humus slides off the face. Keep the broad
  // crowns green and let a little grass hang on even in the steep joints.
  float bluff = uFromMap * smoothstep(1.6, 5.6, h) * (1. - smoothstep(.79, .992, up));
  float lv = vnoise(P.xz * 2.7 + 40.);
  if (bluff > 0.) {
    float outcrop = vnoise(P.xz * .114 + h * .06);
    // Break the moss edge with the same flecks of lichen in both passes.
    float edge = .16 * (lv - .5) * (1. - smoothstep(.045, .16, dist * uPxK));
    mossV -= bluff * (.22 + .57 * (outcrop - .5) + .18 * (n2 - .5) + edge);
  }
  // A steep trail exposes the Shield even where the coarse cover still
  // reads as soil. Follow the rendered slope under the switchbacks.
  float climb = uFromMap * smoothstep(.7, 2.4, h) * (1. - smoothstep(.71, .955, n.y));
  mossV -= climb * (.2 + .32 * (lv - .5) + .18 * (n2 - .5));
  // Feather the pigment on a close moss bed, but keep the exact
  // terrain IDs the ink pass recognises. Intermediate IDs turn the
  // entire transition into a solid black outline.
  float fringe = uFromMap * (1. - smoothstep(.018,.058,dist*uPxK));
  mossV += .084 * fringe * (lv - .5);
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
    #ifdef ANIMAL
    // A swimmer's own wake draws the contact edge. Taper the contour
    // into a fine line just as it reaches the moving surface (THIN).
    if (abs(P.y) < 2. && abs(P.y - waveSurface(P.xz)) < .018 + min(.024, dist * .002)) id = .99609375;
    #else
    if (abs(P.y) < 2.) nearWater = step(abs(P.y - waveSurface(P.xz)), .11);
    #ifdef TERRAIN
    if (nearWater > .5 && dist < 24. && dist < 12. + 12. * vnoise(P.xz * 3.)) {
      id = .99609375;
      nearWater = 0.;
    }
    #else
    // The dark water stain defines the edge of a drowned tree. A full
    // foam ring under every trunk makes the wood look cut off.
    if (nearWater > .5 && vInfo.z == ${KIND.SNAG}.) {
      id = .99609375;
      nearWater = 0.;
    }
    #endif
    #endif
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
  // Sand feathers out into a broken fringe of moss. The wet side
  // follows the height of the bank, the dry side follows its cover.
  float scale = 1. - smoothstep(.055,.18,gq);
  float spit = uFromMap * scale * (.26 * (n2 - .5) + .18 * (lv - .5));
  float sandC = washSoft(sandV + spit, .5, fwidth(sandV) + .14 * scale * uFromMap);
  float mossC = washSoft(mossV, 0., fwidth(mossV) + .087*fringe) * washSoft(h, mossFloor, fwidth(h) + .22*fringe) * (1. - sandC);
  float rockC = (1. - mossC) * (1. - sandC);
  // Follow the same strike in the long bands of feldspar and the
  // breaks across a slab. Keep some pink even on the shaded side.
  vec2 strike = mat2(.86,-.51,.51,.86) * Q + vec2(.17,.23) * h;
  float blush = washSoft(n1 + .23 * (n2 - .5), .49, fwidth(n1) + .14);
  vec3 rock = mix(uRockA, uRockB, blush);
  rock = mix(rock, uRockDark, washSoft(n2, .67, fwidth(n2) + .086) * .45);
  rock = mix(rock, uLichen, washSoft(lv, .77, fwidth(lv) + .084) * .34);
  float mv = vnoise(Q * .7 + 70.);
  float mv2 = vnoise(Q * 2.4 + 13.);
  // Seen a hand's width from the moss, a hard threshold through a
  // metre-wide wash looks like a straight seam. Let the darker stain
  // feather along the finer one. Keep the distant silhouettes crisp.
  float feather = 1. - smoothstep(.008,.045,gq);
  float mossTone = washSoft(mv + .076 * feather * (mv2 - .5), .51, fwidth(mv) + .073 * feather);
  vec3 moss = mix(uMossA, uMossB, mossTone);
  moss = mix(moss, mix(uMarshA, uMarshB, mossTone), washSoft(marshV, .5, fwidth(marshV)) * uFromMap);
  // canopy: the map's share inland (the vertex colour's red below 0), a darker, cooler green with a broken edge.
  float canopyV = max(-vColor.r, 0.) * uFromMap;
  canopyV += (vnoise(P.xz * .07 + 71.) - .5) * .5 * step(.02, canopyV);
  moss = mix(moss, moss * vec3(.62, .73, .78), washSoft(canopyV, .5, fwidth(canopyV)));
  moss = mix(moss, moss * 1.09, washSoft(mv2, .66, fwidth(mv2)) * .7);
  float mineralMask = 0.;
  vec3 sandCol = uSand;
  float sv = vnoise(Q * 1.3 + 51.);
  // Pale dry quartz catches the sun above a narrower wash of wet,
  // iron-stained gravel. Stray tongues of each run across the other.
  float grainEdge = h + .22 * (n2 - .5) + .10 * (sv - .5) + .05 * (lv - .5);
  float shingle = smoothstep(.24, .73, .59 * n1 + .41 * n2);
  vec2 bay = Q - uLanding.xy;
  vec2 localBank = vec2(dot(bay, uLanding.wz * vec2(1.,-1.)), dot(bay, uLanding.zw));
  float localWash = uFromMap * uShingle.w * (1. - smoothstep(9.,16.,length(bay)));
  float curl = sin(localBank.x * .77 + uShingle.y * 32.);
  float fan = localBank.y + .72 * curl + .54 * (n2 - .5) + .21 * (lv - .5);
  float shoal = 1. - smoothstep(.19,1.26, abs(fan - .55));
  float bars = smoothstep(.39,.71, .47 * n1 + .53 * sv + .16 * curl);
  shingle = mix(shingle, clamp(.11 + .51 * uShingle.x + .49 * bars + .34 * shoal,0.,1.), localWash);
  float damp = 1. - smoothstep(.1, .47, grainEdge + .17 * (shingle - .5));
  vec3 mica = mix(vec3(1.03,.97,.83), vec3(.88,.91,.97), shingle);
  sandCol *= mix(mica, vec3(.91, .76, .69), damp);
  float streak = washSoft(sv, .58, fwidth(sv)) * .8;
  sandCol *= 1. - streak * (.05 + .1 * shingle);
  sandCol *= 1. + .09 * smoothstep(.54,.71, n2);
  float scree = localWash * shingle * (.42 * shoal + .63 * bars);
  sandCol *= mix(vec3(1.),vec3(.65,.69,.79),scree);

  if (fine > 0.) {
    // (every screen derivative is taken here, before the per-region branches below)
    // Interpolate the noise linearly so the fractures break into
    // short, straight runs. The long joint wanders with the strata.
    vec4 split = textureLod(tNoise, (strike * 1.13 + .5) / 256., 0.);
    vec4 chip = textureLod(tNoise, (strike * 6.1 + .5) / 256., 0.);
    // Adjacent slabs open out, pinch together or disappear along
    // their length. Shift the whole field before measuring the pen.
    vec4 slab = textureLod(tNoise, (vec2(strike.x * .47, strike.y / uBeds.x) + .5) / 256., 0.);
    vec2 joints = vec2(strike.y, strike.x - strike.y * .34)
      + .72 * (vec2(n2, mv) - .5) + .53 * abs(split.xy - .5)
      + .074 * (chip.xy - .5) + .78 * uBeds * (slab.xy - .5);
    vec2 jointWidth = fwidth(joints);
    float tl = h + (n2 - .5) * .08;
    float gT = fwidth(tl);
    float along = dot(Q, vec2(.8, .6));
    if (rockC > .01) {
      vec2 fold = strike * vec2(.48, 2.51) + .54 * split.xy + vec2(.2,.89) * n2;
      vec4 band = vnoise4(fold);
      float tone = .78 * band.y + .22 * lv;
      float blue = washSoft(tone, .62, .086 + 2.4 * gq);
      float rose = washSoft(band.z + .18 * (chip.x - .5), .61, .15 + 2.4 * gq);
      vec3 mineral = mix(rock, uRockB * vec3(1.1,.93,.89), .44 * rose);
      mineral = mix(mineral, uRockDark * vec3(.61,.76,.93), .56 * blue);
      mineral *= 1. + .35 * (tone - .5) + .27 * (band.w - .5);
      rock = mix(rock, mineral, 1. - smoothstep(.08,.22,gq));
      vec2 gap = (fract(joints / uBeds + .5) - .5) * uBeds;
      vec2 coverage = smoothstep(vec2(.33,.47), vec2(.59,.67), split.zw + .32 * (chip.zw - .5))
        * (1. - .63 * climb) * mix(1., fine, .75) * (1. - smoothstep(.06,.19,gq));
      coverage.x *= smoothstep(.23,.53,slab.w);
      // Most hairline cracks start on an exposed edge. Fade the
      // branch with its parent and let one side run farther inland.
      float reach = mix(.13,.42,slab.z);
      coverage.y *= coverage.x * (1. - smoothstep(.01,reach,abs(gap.x - .33 * reach)));
      // A planar wash gives the two sides of a parting distinct
      // values. Let it dissolve where the joint itself disappears.
      float shelf = (1. - smoothstep(.0,.14 + .24 * split.w,abs(gap.x))) * coverage.x;
      float upper = washSoft(gap.x, .0, jointWidth.x);
      rock *= 1. + shelf * mix(vec3(-.35,-.24,-.16), vec3(.24,.18,.1), upper);
      // A chipped lip catches a broken stroke of light above the cut.
      float lip = .004 + .015 * chip.w;
      float crack = penLine(abs(gap.x), lip, jointWidth.x) * coverage.x;
      float crossCut = penLine(abs(gap.y), .007, jointWidth.y) * coverage.y;
      float shadow = penLine(abs(gap.x + lip), lip * 2.8, jointWidth.x);
      float glint = penLine(abs(gap.x - lip * 1.8), lip, jointWidth.x);
      rock *= 1. - .31 * shadow * coverage.x;
      rock += vec3(.23,.208,.17) * glint * coverage.x * smoothstep(.25,.55,chip.z);
      rock *= 1. - .55 * max(crack, crossCut);
      if (gq < .065) {
        vec4 flake = vnoise4(strike * 17. + chip.xy * .73);
        // Small lenses of milky quartz and dark mica stretch along
        // the bands. A few grains break loose from the pale streaks.
        vec4 grit = vnoise4(mat2(29., 21., -21., 29.) * strike + 1.25 * flake.xy);
        float dust = 1. - smoothstep(.005,.018,gq);
        float grain = .19 * (grit.x - .5) * dust;
        float quartz = .5 * band.w + .31 * chip.z + .19 * flake.w + grain;
        float pale = washSoft(quartz,.692,.046 + 5.9 * gq);
        float mica = washSoft(.38 * flake.z + .62 * grit.y,.788,.035 + 17. * gq)
          * smoothstep(.21,.65,band.y);
        float close = 1. - smoothstep(.018,.065,gq);
        // Short, dry streaks split off the milky veins in the direction
        // of the grain. Leave gaps where the brush grazes the stone.
        float ribbon = strike.y + .29 * split.x + .048 * chip.x;
        float vein = abs(fract(ribbon * 4.1) - .5);
        float drag = penLine(vein, .046 + .115 * chip.z, .053 + 5.2 * gq)
          * smoothstep(.455,.742,quartz);
        rock += vec3(.235,.22,.19) * (.76 * pale + .81 * drag) * close * (1. - crack);
        rock *= 1. + grain - .25 * mica * dust;
        // Lichen thins to isolated flecks around the edge of a colony.
        float dampCut = max(shelf, coverage.y * (1. - smoothstep(.04,.21,abs(gap.y))));
        float colony = .37 * lv + .38 * chip.y + .25 * flake.x + .11 * dampCut + .63 * grain;
        float edge = .035 + 6. * gq;
        float crust = washSoft(colony, .715, edge);
        float heart = washSoft(colony, .755, edge);
        vec3 sage = mix(vec3(.115,.165,.088),vec3(.327,.397,.211),flake.w);
        vec3 lichen = mix(sage, uLichen * 1.06, smoothstep(.36,.71,band.x));
        float load = close * (1. - .79 * crack);
        rock *= 1. - .42 * (crust - heart) * load;
        rock = mix(rock, lichen * (.61 + .89 * flake.y), .88 * heart * load);
      }
    }
    if (sandC > .01) {
      // sand: pebbles, tide lines that follow the shore, a few grains
      float scatter = .08 + .49 * shingle * damp + .41 * scree + .18 * smoothstep(.34,.61,sv);
      sandCol = beachFlint(sandCol, Q, gq, uLightDir.xz, scatter, mineralMask);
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
  float cliffSize = max(gq, fwidth(h));
  float relief = max(bluff, .49 * climb) * (.84 + .16 * rockC) * (1. - smoothstep(.24, .72, cliffSize));
  if (relief > .001) {
    float sun = (1. - uDark) * smoothstep(-.29, .67, dot(n, uLightDir));
    base = mix(base, rockLedges(base, P, cliffSize, mossC, sun, fine, n.y), relief);
  }
  // The beaver pond sits above lake level. Carry its dark peat into
  // the flat sedge beds and let the drier moss show on the rising bank.
  vec2 trout = Q - uTrout.xy;
  float marshBed = 0.;
  if (uFromMap > 0. && dot(trout, trout) < 10000. && dot(uTrout.zw, uTrout.zw) > .5) {
    vec2 bank = vec2(dot(trout, uTrout.wz * vec2(1.,-1.)), dot(trout, uTrout.zw));
    float basin = length((bank - vec2(52., 53.)) * vec2(1., .83)) - 10.;
    float neck = length((bank - vec2(44., 34.)) * vec2(1., .68)) - 6.;
    float edge = min(basin, neck) + 3.8 * (n2 - .5) + 2.1 * (mv2 - .5) + .78 * (lv - .5);
    marshBed = (1. - smoothstep(1., 7., edge)) * (1. - smoothstep(2.58, 3.31, h));
    float seep = marshBed * (.77 + .38 * (mv2 - .5) + .32 * (lv - .5));
    vec3 bankPeat = mix(vec3(.27,.187,.11), vec3(.068,.175,.157), smoothstep(.44,.81,seep));
    base = mix(base, bankPeat * (.66 + .65 * n2), .85 * smoothstep(.09, .84, seep));
  }
  // The soil around each root carries a cooler wash and fallen needles.
  // The map is snapped to world metres, so the small marks stand still.
  float rootBed = 0., pathWear = 0., traverse = 0.;
  vec2 nest = (Q - uLitter.xy) * uLitter.z;
  if (uFromMap > .5 && uLitter.z > 0. && max(abs(nest.x),abs(nest.y)) < .5) {
    vec2 soil = texture(tLitter, nest + .5).rg;
    float nearBed = 1. - smoothstep(.33, .49, max(abs(nest.x),abs(nest.y)));
    // The top-down soil map would pull a dark stain down a cliff.
    // Keep the strongest contacts on ledges and let the bare faces show.
    float dark = soil.r * nearBed * mix(.24, 1., smoothstep(.41, .84, up));
    if (soil.g > .0) {
      // Dull umber margins break into cool mud under the reeds. Break
      // the pool edge along the grain already used for the shoreline.
      float wetSoil = soil.g * nearBed * max(marshBed, 1. - smoothstep(.38, 1.08, h));
      float mud = smoothstep(.13, .74, wetSoil + .26 * (lv - .5) + .18 * (mv2 - .5));
      vec3 peat = mix(vec3(.22,.145,.085), vec3(.077,.133,.114), smoothstep(.48,.92,wetSoil));
      base = mix(base, peat * (.64 + .67 * n2), mud * .78);
    }
    // Dark soil catches beneath rooted stems where the moss has
    // slipped off the incline. The small break follows the hill.
    float earth = smoothstep(.06,.44,dark + (lv - .46) * .084) * climb;
    base = mix(base, vec3(.22,.147,.081) * (.82 + .41 * mv2), earth * .67);
    rootBed = dark;
    base *= mix(vec3(1.), vec3(.49,.64,.68), dark * (.73 + .27 * n2));
    float litter = smoothstep(.07,.33,dark) * smoothstep(.55,.7,lv) * (1. - smoothstep(.45,.92,dark));
    base = mix(base, vec3(.69,.51,.23), litter * .39);
  }
  // Feet wear two uneven washes into the moss. Signed metres come from
  // the same lane left clear by the plants. No extra coplanar geometry.
  if (uFromMap > .5 && abs(vL.z) > .99 && abs(vL.x) < 3.) {
    // Follow the worn traverse even where the face drops steeply
    // across it. That cross slope says little about the walked grade.
    traverse = step(vL.z, -.99) * smoothstep(-.8,2.,vL.y);
    float grade = max(traverse, smoothstep(.0,.43,climb));
    float offset = vL.x + ((n1 - .5) * 2.3 + (mv - .5) * .49) * (1. - .78 * grade);
    float verge = abs(offset) + (mv2 - .5) * .4 + (lv - .5) * .18;
    // Scalloped moss overhangs the outside edge. Keep the boot line
    // continuous where tufts nibble at a narrow section of track.
    verge += traverse * (n2 - .5) * (.15 + .39 * smoothstep(.1,.8,verge));
    // On bare slopes a little more grit collects in the centre of a worn
    // switchback. Leave the same faded ends where it meets the beach.
    float worn = smoothstep(-1.6, 1.4, vL.y + n2) * smoothstep(.51,.84,up)
      * mix(.28 + .35 * smoothstep(.7, 3.2, h), 1., mossC);
    // At a tight uphill turn, let bare rock show through the grit
    // on the bank above the tread. Leave a lit line down the middle.
    float steep = traverse * (1. - smoothstep(.815,.93,n.y));
    float bank = steep * smoothstep(.05,.8,verge);
    worn = max(worn, traverse * (.87 + .13 * n2) * (1. - .61 * bank));
    worn *= 1. - .88 * steep;
    pathWear = worn * (1. - smoothstep(.52,1.23,verge));
    vec3 soil = mix(vec3(.62,.50,.345), vec3(.84,.72,.51), sv * .8);
    soil = mix(soil, vec3(.773,.607,.395) * (.79 + .38 * sv), traverse);
    base = mix(base, soil, (1. - smoothstep(.82,1.38,verge)) * worn * .32);
    base = mix(base, soil, (1. - smoothstep(.47,.76,verge)) * worn * (.46 + .29 * n2));
    base *= 1. - .15 * worn * (1. - smoothstep(.025,.095,abs(verge - .63)));
    // A broken bank of peat curls in over the ochre. A few grains
    // of the pale subsoil sit on the upper edge of the cut.
    float lip = verge - .84 + .17 * (mv - .5);
    float humus = traverse * smoothstep(.33,.69,mv) * (1. - smoothstep(.037,.12,cliffSize));
    base *= 1. - .31 * humus * penLine(abs(lip), .052, .055 + 1.5 * cliffSize);
    base += vec3(.126,.106,.056) * humus * penLine(abs(lip - .1), .052, .07 + 1.5 * cliffSize);
    if (grade > .0 && cliffSize < .115) {
      base = trailLedges(base, Q, h, mv2, grade * smoothstep(1.,4.,vL.y), offset, verge, cliffSize, traverse, steep, pathWear);
    }
  }
  if (uFromMap > 0. && uShingle.z == 2. && length(bay) < 40.) {
    vec3 gull = gullRock(base, localBank, h, gq, fine);
    base = mix(base, gull, uShingle.w * (1. - .65 * rootBed));
  }
  float bareSlab = 0.;
  if (uFromMap > 0. && uShingle.z == 6. && length(bay) < 46.) {
    vec3 slab = whistleRock(localBank, h, gq);
    float span = length((localBank - vec2(0.,20.)) * vec2(1.,.84));
    float wash = (1. - smoothstep(19.,25.,span)) * smoothstep(-.33,.18,h);
    bareSlab = wash * uShingle.w * (1. - .84 * rootBed);
    base = mix(base, slab, .88 * bareSlab);
  }
  // Drying Rocks has a broad open apron, visible well past the landing.
  vec2 terrace = Q - uDrying.xy;
  if (uFromMap > 0. && dot(terrace,terrace) < 88. * 88. && dot(uDrying.zw,uDrying.zw) > .5) {
    vec2 uv = vec2(dot(terrace, uDrying.wz * vec2(1.,-1.)), dot(terrace, uDrying.zw));
    float apron = length((uv - vec2(-1.,34.)) * vec2(1.4,.71));
    float stone = 1. - smoothstep(19.,32.,apron + 7. * (n1 - .5));
    bareSlab = stone * smoothstep(-.07,.32,h) * (1. - .9 * rootBed);
    base = mix(base, dryingRocks(uv, gq), .96 * bareSlab);
  }
  // The Cairn stands on a long exposed spine. Hold the stone in
  // world coordinates even when the camera leaves the landing.
  vec2 endRock = Q - uCairn.xy;
  if (uFromMap > 0. && dot(endRock,endRock) < 81. * 81. && dot(uCairn.zw,uCairn.zw) > .5) {
    vec2 uv = vec2(dot(endRock, uCairn.wz * vec2(1.,-1.)), dot(endRock, uCairn.zw));
    float island = length((uv - vec2(0.,24.)) * vec2(1.,.71));
    float spine = (1. - smoothstep(19.,34.,island + 6. * (n1 - .5))) * smoothstep(.04,.47,h);
    float outcrop = smoothstep(.24,.54,.57 * n2 + .22 * mv + .21 * sv);
    vec3 shale = mix(vec3(.23,.28,.31),vec3(.68,.621,.506),.64 * n1 + .36 * lv);
    // Long tongues of weathering on either side of the approach
    // expose the pale grey spine. Let pieces vanish in the moss.
    vec2 plane = vec2(uv.x + .39 * n2 + .54 * sin(uv.y * .23), uv.y);
    vec4 sheets = vnoise4(plane * vec2(.54,.113));
    vec4 flakes = vnoise4(plane * vec2(1.46,.42) + .51 * sheets.xy);
    float exposure = .41 * sheets.y + .37 * sheets.w + .22 * flakes.b;
    float band = smoothstep(.33,.74,exposure + .17 * mv);
    float seam = penLine(abs(exposure - .46), .012, .012 + .51 * gq);
    vec3 clean = mix(vec3(.367,.42,.481),vec3(.777,.739,.644),sheets.x);
    shale = mix(shale, clean, .83 * band);
    shale *= 1. - .39 * seam * smoothstep(.21,.68, flakes.g);
    shale *= .79 + .42 * flakes.r;
    base = mix(base,shale,spine * max(outcrop * .81,band) * (1. - .9 * rootBed));
  }
  float splash = h + (n2 - .5) * .12 + sandC * (.11 * (lv - .5) + .08 * (sv - .5));
  float wet = 1. - smoothstep(.13 - .03 * sandC, .17 + .14 * sandC, splash);
  base *= mix(vec3(1.), vec3(.70, .72, .78), wet);
  // Exposed granite carries its own mineral grain. Leave a few
  // washed stones at the waterline, below the gull's footprints.
  float exposed = bareSlab * mix(.37, 1., smoothstep(.21,.53,splash));
  if (fine > 0. && gq < .15 && exposed < 1.) {
    vec3 marks = groundMarks(base, P, n, mossC, sandC, pathWear, gq, rootBed, uMoss.w);
    base = mix(marks, base, exposed);
  }
  if (fine > 0. && localWash > 0. && uShingle.z > .5 && h > .01 && h < 1.) {
    float cover = localWash * (1. - mineralMask) * smoothstep(.01,.13,h);
    if (uShingle.z == 6.) {
      // A gull has walked out of the water to the low perch on Whistle Rock.
      vec2 walk = mat2(.8,-.6,.6,.8) * (localBank - vec2(-3.06,1.58));
      cover *= 1. - smoothstep(-.2,.01,walk.x);
      base = shoreTracks(base, walk + vec2(0.,1.22), gq, 2., cover);
    } else {
      base = shoreTracks(base, localBank, gq, uShingle.z, cover);
    }
  }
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
  // Let watercolour bleed across the curved cheek instead of cutting
  // a straight, graphic line from the ear to the chin.
  if (vInfo.z == ${KIND.SKIN}.) aa += .26;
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
    // Reflected warmth under the brow and along the turning edge.
    if (vInfo.z == ${KIND.SKIN}.) {
      float facing = clamp(dot(n, normalize(cameraPosition - vWorld)), 0., 1.);
      float bounce = day * (1. - bHi) * (.22 + .27 * (1. - bLo));
      c = mix(c, base * vec3(1.14, .998, .91), bounce);
      c += vec3(.057,.024,.01) * day * (1. - smoothstep(.18,.68,facing));
    }
  #endif
  // A raised ribbon of trail covers the terrain wash, including
  // the two shadows immediately beneath the boots.
  #if defined(TERRAIN) || defined(TRAIL)
    if (uContact > 0. && dist < 22.) {
      // The wash directly under each sole follows the stride and lifts on a jump.
      vec3 l = (P - uBoots[0]) * vec3(1., .82, 1.);
      vec3 r = (P - uBoots[1]) * vec3(1., .82, 1.);
      float foot = min(dot(l,l), dot(r,r));
      float contact = (1. - smoothstep(.004, .088, foot)) * (1. - smoothstep(15., 22., dist));
      c *= mix(vec3(1.), vec3(.51,.603,.7), contact * uContact);
    }
  #endif
  #ifdef TERRAIN
    // In dappled shade the pale track picks up reflected light.
    // Let the contact darks under boots and tree feet show through.
    float gravel = traverse * pathWear;
    float shade = shadowWash(P);
    float shadeEdge = smoothstep(.015, .89, shade * (1. + (n2 - .5) * .14));
    // Cool skylight softens the long cast shadows on exposed faces,
    // particularly where the light skims the plane of the cliff.
    float bounce = relief * rockC * (.79 - .32 * smoothstep(.02,.69,lit));
    float fill = max(bounce, .54 * gravel);
    c *= mix(vec3(1.),vec3(.42,.57,.72),shadeEdge*day*(1. - fill));
    // The sun gives long sharp shapes. Where wood enters soil,
    // indirect light falls away even on an overcast morning.
    if (dist < 23. && dot(uTimber.zw,uTimber.zw) > .001) {
      vec2 uv = mat2(uTimber.w, uTimber.z, -uTimber.z, uTimber.w) * (P.xz-uTimber.xy) + .5;
      if (all(lessThan(abs(uv-.5),vec2(.5)))) {
        float foot = texture(tRest,uv).r;
        c *= mix(vec3(1.),vec3(.38,.42,.47),foot*(1.-smoothstep(14.,23.,dist)));
      }
    }
    // The illustrated fire ring, billets and seat share one rigid frame.
    // Project onto the actual terrain so the edge follows each slope.
    vec2 fromFire = P.xz - uHearth.xy;
    if (dot(uHearth.zw,uHearth.zw) > .5 && dot(fromFire,fromFire) < 5. && dist < 18.) {
      vec2 local = mat2(uHearth.z, uHearth.w, -uHearth.w, uHearth.z) * fromFire;
      vec2 seat = local - vec2(-1.343,-.691);
      vec2 span = vec2(.346,1.606);
      seat -= span * clamp(dot(seat,span) / dot(span,span),0.,1.);
      vec2 pile = max(vec2(0.),abs(local - vec2(1.238,.054)) - vec2(.19,.265));
      float a = 1. - smoothstep(.43,.772,length(local));
      a = max(a,1. - smoothstep(.025,.262,length(seat)));
      a = max(a,1. - smoothstep(.018,.188,length(pile)));
      c *= mix(vec3(1.),vec3(.29,.35,.44),a * (1.-smoothstep(12.,18.,dist)));
    }
    if (uSoles[0].w > 0. && dist < 14.) {
      // Distance to the posed sole in 3D, so shadows release as the
      // foot rises and cannot transfer onto a rock above the animal.
      float weight = 0.;
      for (int i = 0; i < 8; i += 2) {
        vec4 pad = uSoles[i];
        if (pad.w == 0.) break;
        vec3 to = P - pad.xyz, axis = uSoles[i+1].xyz - pad.xyz;
        vec3 gap = to - axis * clamp(dot(to,axis) / max(dot(axis,axis),.000001),0.,1.);
        gap.y *= 1.24;
        float d = dot(gap,gap) / (pad.w * pad.w);
        weight = max(weight, (1. - smoothstep(.06, 1.4, d)) / (1. + 2.1 * d));
      }
      c *= mix(vec3(1.), vec3(.44,.48,.56), weight * (1. - smoothstep(7.,14.,dist)));
    }
    if (uPaws.w > 0. && dist < 32.) {
      vec3 paw = (P - uPaws.xyz) * vec3(1., .96, 1.);
      // The coat already casts a shaped shadow. Pool contact pigment
      // directly underneath it, falling away quickly beside the paws.
      float radius2 = dot(paw, paw) / uPaws.w;
      float contact = (1. - smoothstep(.0, .81, radius2)) / (1. + 1.85 * radius2);
      contact *= 1. - .38 * shadeEdge * day;
      c *= mix(vec3(1.), vec3(.53,.61,.675), contact * (1. - smoothstep(21., 32., dist)));
    }
    float swath = fbm(vec2(P.x*.17,P.z*.31))+(.13*n2);
    c = mix(c, vec3(.623,.55,.256), mossC*day*.39*(1. - gravel)*smoothstep(.71,.757,swath));
    float sunSpot = smoothstep(.48,.51,fbm(P.xz*.075+9.)+.05*n2);
    c = mix(c, c*vec3(.76,.9,.97), (.23+.62*sunSpot)*day*(1. - .61 * gravel));
  #endif
  float tint = smoothstep(.25,.78,lit + wob);
  c = mix(c, c * vec3(1.065,1.021,.943), day*tint*.82);
  // Under the canopy, recover the diffuse sky light at the top of a
  // rounded form, a narrow stroke of reflected earth along its underside.
  // Bias the receiver towards the light to avoid striping on thin rails.
  float occluded = 0.;
  #if !defined(TERRAIN) && !defined(UNDERGROWTH)
  if (fine > 0. && uShadeStrength > 0. && dist < 86.) {
    vec3 sun = -normalize(vec3(uShadeMatrix[0].z,uShadeMatrix[1].z,uShadeMatrix[2].z));
    float turn = abs(dot(sun,n));
    vec3 offset = sun * (.039 + .084 * (1. - turn));
    occluded = shadowWash(P + offset) * (1. - smoothstep(60.,86.,dist));
    // Preserve reflected fill on the dark side of the figure.
    float darken = mix(.32,.82,bLo) * (1. - glow);
    c *= mix(vec3(1.),vec3(.54,.68,.82),occluded * darken);
  }
  #endif
  #ifndef TERRAIN
  if (fine > 0. && dist < 60.) {
    float fill = (1. - bHi) * day * (1. - glow) * (1. - smoothstep(28.,60.,dist));
    c += fill * raw * mix(vec3(.13,.075,.042),vec3(.049,.09,.144),smoothstep(-.65,.42,n.y));
  }
  #endif
  // Thin leaves transmit warm light through the sunny margins. Keep
  // this on the painted surface so it moves with the branch and stays
  // out of the shadows, granite, bark and night scenes.
  #if defined(CANOPY) || defined(UNDERGROWTH)
    #ifdef UNDERGROWTH
      float foliage = step(.5, vInfo.z) * smoothstep(.09,.72,vL.z);
      float exposure = shadowWash(P + vec3(0.,.095,0.));
    #else
      float foliage = float(vInfo.z == 3. || vInfo.z == 4.);
      #ifdef TREELINE
      if (vBranch.x >= 0.) foliage = .7;
      #endif
      float exposure = occluded;
    #endif
    vec3 towardEye = normalize(cameraPosition - vWorld);
    float scatter = .29 + .71 * smoothstep(-.58, .72, dot(-towardEye, uLightDir));
    float sunlight = foliage * day * (1. - exposure) * (1. - uVeil) * (1. - smoothstep(66.,148.,dist));
    float facing = smoothstep(-.16,.87,dot(n,uLightDir) + wob);
    float tips = smoothstep(.32,.89, 1. - abs(dot(towardEye, n)));
    vec3 through = base * vec3(.61,.34,.072) + vec3(.049,.018,.001);
    c += sunlight * scatter * through * (.15 + .58 * facing + .47 * tips);
  #endif
  // Slanting highlights along the lit side of each form.
  vec3 eye = normalize(cameraPosition-vWorld);
  float rimDot = 1. - abs(dot(eye,gn));
  float dry = smoothstep(.68,.84,rimDot + wob);
  #ifdef UNDERGROWTH
    dry = 0.;
    c *= mix(vec3(1.), vec3(.58,.69,.81), exposure * day);
  #endif
  #ifdef TERRAIN
    dry *= (1. - shadeEdge) * rockC * .25;
  #endif
  float gold = dry * tint * day * .55 * (1. - occluded);
  c = mix(c, vec3(1.,.845,.513), gold);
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
  // On standing bark the shadow strokes follow the local growth axis.
  #ifdef CANOPY
  if (vInfo.z == ${KIND.BARK}.) {
    if (dist < 25.) {
      vec2 grain = vec2(vL.x * 9.2, (vL.y + vL.z * .79) * 23.) + vInfo.w * 29.;
      float cut = vnoise(grain);
      float edge = vnoise(grain * vec2(1.35, 1.78) + vec2(.3, cut));
      float g = max(length(Lx), length(Ly)) * 23.;
      float fissure = penLine(abs(edge - .5), .057, g) * smoothstep(.34, .73, cut);
      float barkDetail = crowd(g) * (1. - smoothstep(16., 25., dist));
      float dark = max(.17 * fine, hatch * .65);
      c = mix(c, INK, fissure * barkDetail * dark);
      // Thin patches of pale cambium catch sunlight along the torn lip.
      float pale = penLine(abs(edge - .62), .057, g) * smoothstep(.34,.73,cut);
      c += vec3(.051,.035,.018) * pale * barkDetail * bLo * fine;
    }
    hatch = 0.;
  }
  #endif
  // A soft, broken half-tone over the cheek. Keep hard diagonal
  // hatching for shadowed fabric and timber.
  if (vInfo.z == ${KIND.SKIN}. && hatch > 0.) {
    float strokes = vnoise(vec2(hc * 220., dot(O, HATCH_ALONG) * 85.));
    hatch *= .45 * smoothstep(.28, .62, strokes) * crowd(hg * 56.);
  }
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
  #ifdef TERRAIN
  if (abs(P.y) < 1.5 && dist < 24. && uFlip > 0.) {
    float dry = P.y - waveSurface(P.xz);
    if (abs(dry) < .12) c = wetMargin(c, P.xz, dry, 1. - smoothstep(11., 24., dist), uLight);
  }
  #endif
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
  #ifndef MIRROR
  // In low light the mist catches the same broken light as the forest
  // floor. Integrate only the nearby air along the ray, in shadow space.
  // One filtered comparison per step, restricted to the high shadow rung.
  if (fine > 0. && uShadeStrength > .01 && dist > 2. && textureSize(uShadeDepth,0).x >= 2048) {
    float path = min(33., dist);
    vec3 start = (uShadeMatrix * vec4(cameraPosition, 1.)).xyz * .5 + .5;
    vec3 stepSun = (uShadeMatrix * vec4(-eye, 0.)).xyz * (.5 * path / 12.);
    float dust = 0.;
    float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    vec3 at = start + jitter * stepSun;
    for (int i=0; i<12; i++) {
      float fade = 1. - smoothstep(.34,.485,max(abs(at.x-.5),abs(at.y-.5)));
      dust += texture(uShadeDepth, at) * fade;
      at += stepSun;
    }
    float clear = dust / 12.;
    float forward = smoothstep(-.4,.91,dot(-eye,uLightDir));
    float strength = uShadeStrength * (1.-glow) * smoothstep(2.,26.,path) * day;
    float amber = strength * (.058+.114*forward) * clear;
    c = mix(c, vec3(1.,.839,.54) * uLight, amber);
  }
  #endif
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
export const trailMaterial = make({ TRAIL: 1 });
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
export const paintedCanopyMaterial = make({ CANOPY: 1, BOUGHS: 1 }, { tBoughs: { value: null } });
// A landmark shares the branch atlas. Its wood, stones and carved signs
// stay fixed, outside the moving canopy's wind and lens aperture.
export const landmarkBoughMaterial = make({ BOUGHS: 1 }, { tBoughs: paintedCanopyMaterial.uniforms.tBoughs });
export function forestMaterial(texture, painted) {
  if (painted) return make({ CANOPY: 1, FOREST: 1, TREELINE: 1, BOUGHS: 1 },
    { tCrowns: { value: texture }, tTreeline: { value: painted }, tBoughs: paintedCanopyMaterial.uniforms.tBoughs });
  return make({ CANOPY: 1, FOREST: 1 }, { tCrowns: { value: texture } });
}
export const mistMaterial = make({ MIST: 1 });
for (const bank of [mistMaterial, mistMaterial.userData.mirror]) {
  bank.transparent = true;
  bank.depthWrite = false;
  bank.forceSinglePass = true;
}

export function undergrowthMaterial(atlas, reach) {
  return make({ UNDERGROWTH: 1, GRASS_CELL: -1, OAT_CELL: -1, FERN_CELL: -1, BRACKEN_CELL: -1, FERN_CURL: -1, BRACKEN_CURL: -1, LICHEN_CELL: -1, JACKPINE_CELL: -1, SPRUCE_CELL: -1, CEDAR_CELL: -1,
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
