/**
 * The animals' material: the game's own wash-and-pen shader (`b2/palette.js`, `inkMaterial`), word for word, with one
 * change in the vertex stage: each vertex is moved by its part's matrix, read from a texture the frame writes
 * (`rig.ts`, `writePose`). So every animal on screen is one mesh and one draw call a pass, and every texture of the
 * look (the wash's blooms, the hatching, the pen's waver) rides on the animal, not on the world: `position` stays the
 * bind pose, as an instanced thing's does.
 *
 * Its twin for the mirrored pass is made the way `palette.js` makes every other (`userData.mirror`).
 *
 * The animal pass shades fur (17), antler (18), beaver scales (20) and down (21).
 * Hair follows the grain in two widths. On the loon chick, short bent locks
 * catch light at one edge. The same cool shade and warm light fall across
 * each surface, with a little reflected sky along the turned-away edge.
 */
import * as THREE from 'three';
import { PAINTED } from './sculpt.ts';
import { FLUNG, KEPT_RINGS, STRUCK } from './ripples.ts';
import { WAVES, WAVE_UNIFORMS } from '../b2/waves.js';
import { shoreChunk } from '../b2/water.js';
import { GU, inkMaterial } from '../b2/palette.js';

/** The line of the game's vertex shader the bone goes in front of, and the line the inputs go after. */
const WORLD_LINE = 'vec4 wp = M * vec4(position, 1.);';
const INPUT_LINE = 'in vec4 aInst;';

/**
 * What lies flat on the lake is drawn a little nearer to the eye than the lake is, along the line of sight, so that it covers just the water it
 * stands for. How far over the lake that is, metres: a wave is a little higher between two corners of the lake's mesh.
 */
export const ON_LAKE = `vec3 onLake(vec3 p) {
  return mix(p, cameraPosition, min(.3, (.016 + .02 * waterRoughness(p.xz)) / max(.1, cameraPosition.y - p.y)));
}`;

/** A part's matrix, from its row of the texture the frame writes (`rig.ts`, `writePose`). */
export const JOINTS = `uniform highp sampler2D tBones;
mat4 jointMatrix(int row){
  return mat4(texelFetch(tBones, ivec2(0, row), 0), texelFetch(tBones, ivec2(1, row), 0), texelFetch(tBones, ivec2(2, row), 0), texelFetch(tBones, ivec2(3, row), 0));
}`;

const BONE = /* glsl */ `
#ifndef MIRROR
${WAVES}
#endif
uniform float uTime, uPxK;
in vec3 aBone;
#ifdef LAKE
out float vPush;
// How far up the coat it is wet here, this place's own height over the sole, and how wet it is all in all (ripples.ts, soak).
out vec3 vSoak;
#endif
${JOINTS}
${KEPT_RINGS}
mat4 animalBone(){
  mat4 base = jointMatrix(int(aBone.x + .5));
  if (aBone.z != 0.) base = base * (1. - aBone.z) + jointMatrix(int(aBone.y + .5)) * aBone.z;
  #ifdef LAKE
    vSoak = vec3(0.);
  #endif
  if (aInfo.z != ${PAINTED.BEAVER_WAKE}.) {
    #ifdef LAKE
      vSoak = vec3(mix(base[0].w, base[1].w, smoothstep(-.5, .7, position.z)) * smoothstep(37., 31., distance(base[3].xyz, cameraPosition)), position.y, base[2].w);
      // No two legs are wet to the same height.
      vec2 leg = clamp(position.xz * vec2(12., 4.), -1., 1.);
      vSoak.x += (.045 * leg.x * leg.y + .03 * leg.x) * smoothstep(.1, .4, vSoak.x);
    #endif
    base[0].w = base[1].w = base[2].w = 0.;
  }
  return base;
}`;

/** The game's vertex shader with the bone put in. Throws if the game's shader no longer has the two lines it hangs on. */
export function boneShader(source: string): string {
  if (!source.includes(WORLD_LINE) || !source.includes(INPUT_LINE)) throw new Error('animals: the game\'s vertex shader changed: look at material.ts');
  return '#define LIVE_ANIMAL\n' + source.replace(INPUT_LINE, `${INPUT_LINE}${BONE}`).replace(WORLD_LINE, `M = M * animalBone();
  ${WORLD_LINE}
  #if defined(LAKE) && defined(MIRROR)
    // Tracks and other marks on the ground are nothing the lake shows (index.ts, pack).
    vPush = aInst.w < -10. ? 1. : 0.;
  #endif
  // Pin every crest to its own patch of water, including the far
  // ends as the animal passes from a trough to the next swell.
  if (aInfo.z == ${PAINTED.BEAVER_WAKE}.) {
    // Water climbing a wading leg stands a little higher, the harder it is pushed. A splash's push runs down from 1
    // to 0: its drops go up and come back over that time, and its rings break up.
    float push = M[1].y;
    #ifdef LAKE
      vPush = push;
    #endif
    wp.w = 1.;
    if (aTex.z > 2.5) {
      // What lies flat on the lake is painted there by a shader of its own (lake-marks.ts). Here it is folded away.
      wp.xyz = M[3].xyz;
      #if defined(LAKE) && defined(MIRROR)
        // Round a shank two fingers wide the lake would show the dark of the far bank and not the shank. It lies still there and holds
        // the sky: a sheet of it as wide as the ripples go, on the lake to the eye, and a stride behind the limb to whatever stands there.
        vec2 view = wp.xz - cameraPosition.xz;
        float away = length(view), eye = cameraPosition.y - waveSurface(wp.xz), wide = position.x * length(M[0].xz);
        view /= max(away, .01);
        if (aTex.z > 4.5 && aTex.z < 5.5 && eye > .1 && wide != 0.) {
          float past = 1. + 1.3 / away;
          wp.xz = cameraPosition.xz + (wp.xz + 10.6 * (vec2(-view.y, view.x) * position.x + view * position.y) - cameraPosition.xz) * past;
          wp.y = -eye * (past - 1.);
        } else wp.y = 0.;
        wp.y -= waveSurface(wp.xz);
      #endif
    } else {
    if (aTex.z > 2.) {
      // The first of them trail from a hoof and its shin as it is drawn out of the lake, and fall back by the way it went (ripples.ts, dropLeaves).
      // The others fall from a wet leg ashore (tread), fewer and fewer as it runs dry.
      bool ashore = M[0].x == 0. && M[0].z == 0.;
      float one = mod(aTex.y, 16.), patch_ = floor(aTex.y / 16.), own = .618 * one + .29 * (5. - patch_), beat = uTime * 1.3 + own, fall = fract(beat), full = 0., up = 0., tall = 1.;
      if (one < ${FLUNG}.) {
        // Each leg's drops go by one of the last four rings, whichever leg made it.
        mat4 rings = jointMatrix(int(aBone.x + patch_ + .5));
        vec2 kept = patch_ < 2.5 ? rings[2].zw : patch_ < 3.5 ? rings[2].xy : patch_ < 4.5 ? vec2(rings[1].x, rings[1].z) : vec2(rings[0].z, rings[3].w);
        vec4 ring = trailRing(kept, rings[3].xz);
        float strong = fract(ring.w) / .98, key = ringKey(vec2(floor(kept.x / 4096.), mod(kept.x, 4096.))), left = ringLeft(ring);
        vec2 walks = trailWay(rings[3].y);
        vec4 from = dropLeaves(key, one, walks);
        float rises = dropRises(key, one), gone = left - from.w;
        ashore = false;
        wp.xz = rings[3].xz + ring.xy + from.xy + .8 * walks * max(0., gone);
        if (left > 0. && gone > 0. && gone < dropFalls(rises, from.z)) {
          full = (.66 + .26 * fract(key + one * .618)) * smoothstep(.02, .2, strong) * smoothstep(0., .04, gone) * (one < 3.5 ? 1. : smoothstep(.1, .35, length(walks)));
          up = from.z + rises * gone - 4.9 * gone * gone;
          // The faster it goes the longer it is drawn.
          tall = 1.7 + .5 * min(2.5, abs(rises - 9.8 * gone));
        }
      } else {
        wp.xz = M[3].xz;
        // Off the toe of a hoof that is lifted, a slim one now and then. Down a leg that stands the water only runs, and shines (SOAKED).
        float hit = ashore ? 0. : floor(M[2].y) / 63.;
        if (hit > .01) {
          // Where a hoof has just come down: a few small ones, up and out from the spot and in again.
          vec2 spot = M[3].xz + M[2].xz;
          vec4 rand = dropRand(mod(dot(floor(spot * 3.1), vec2(.37, .83)), 50.), one);
          float gone = fract(M[2].y) / .98 * ${STRUCK.toFixed(2)} - .03 * rand.w, rises = (.8 + .9 * rand.x) * sqrt(min(1., 1.6 * hit)), turn = 1.0472 * (one + .7 * rand.y);
          if (gone > 0. && gone < rises / 4.9) {
            wp.xz = spot + vec2(sin(turn), cos(turn)) * (.09 + (.35 + .5 * rand.z) * gone);
            full = (.6 + .25 * rand.w) * smoothstep(0., .04, gone);
            up = rises * gone - 4.9 * gone * gone;
            tall = 1.1 + .35 * min(2., abs(rises - 9.8 * gone));
          }
        }
        if (ashore) full = step(fract(own * 7.31 + floor(beat) * .382), .55 * M[0].w) * smoothstep(0., .1, fall) * smoothstep(.05, .13, -M[0].y - .5) * .6;
      }
      // Never less than a dot of the page.
      full *= max(1., distance(M[3].xyz, cameraPosition) * uPxK / .016);
      vec2 sight = normalize(wp.xz - cameraPosition.xz + 1e-4);
      wp.xz += vec2(-sight.y, sight.x) * (position.x + position.z) * full;
      #ifdef LAKE
        vPush = 1.;
      #endif
      up = full > 0. ? max(0., up + position.y * full * .7 * tall) : 0.;
      if (ashore) {
        #ifdef LAKE
          vPush = .5;
        #endif
        vec2 spread = .07 * vec2(sin(own * 41. + floor(beat)), cos(own * 67. + floor(beat)));
        wp.xz = M[3].xz + spread + vec2(-sight.y, sight.x) * (position.x + position.z) * full * .62;
        up = M[3].y - waveSurface(wp.xz) + max(0., (-M[0].y - .5) * (1. - fall * fall) + position.y * full * (.8 + .8 * fall));
      }
      wp.y = waveSurface(wp.xz) + up;
      #ifdef MIRROR
        wp.y = -waveSurface(wp.xz) - up;
      #endif
    } else {
    if (aTex.z > 1.5) push = 4. * push * (1. - push);
    float crest = .012 + max(0., position.y - .012) * push;
    if (aTex.z > .5 && aTex.z < 1.5) {
      // What stands up out of the lake round a leg: the crown a hoof throws as it goes in, gone in a quarter of a second (ripples.ts, crown).
      float wide = length(M[0].xz), top = step(aTex.y, 0.), show = 0.;
      vec2 way = normalize(position.xz), spot = M[3].xz;
      crest = 0.;
      if (wide > .001) {
        vec2 beam = M[0].xz / wide, fore = vec2(beam.y, -beam.x), out_ = beam * way.x - fore * way.y;
        // Which way it goes, or, for a hoof that has just come down, the bull.
        vec2 goes = floor(M[2].y) < .5 && dot(M[2].xz, M[2].xz) > 1e-5 ? normalize(M[2].xz) : fore;
        float ahead = dot(out_, goes), turn = atan(out_.y, out_.x);
        // No limb stands where a hoof has just come up.
        if (M[0].y >= 0.) {
          float hide = 1. / length(way / max(vec2(M[0].y, M[3].y), .001));
          float hit = floor(M[2].y) / 63., flown = min(1., fract(M[2].y) / .98 * ${STRUCK.toFixed(2)} / .25), crown = hit * 2.6 * sqrt(flown) * (1. - flown);
          float cut_ = smoothstep(0., .2, crown);
          crest = top * crown * (.16 + .06 * clamp(push - 2.3, 0., 1.)) * (.8 + .25 * ahead + .2 * sin(2. * turn + dot(spot, vec2(7., 5.))));
          wp.xz = spot + out_ * (hide + mix(.11, .05 + .3 * flown, cut_) + top * mix(-.05, .05 + .13 * flown, cut_));
          show = crown;
        }
      }
      if (show <= .01) wp.xz = spot;
      crest += .006;
      #ifdef LAKE
        vPush = show;
      #endif
    }
    #ifdef MIRROR
      wp.y = -waveSurface(wp.xz) - crest;
    #else
      wp.y = waveSurface(wp.xz) + crest;
    #endif
    }
    }
  }
  #ifdef MIRROR
    // The scene has already reflected the pose about zero. Bring the
    // double to the wave the animal is riding, even in a deep trough.
    wp.y += 2. * waveSurface(wp.xz);
  #endif
  `);
}

/** Where the game's vertex shader hands over the finished place of a vertex. */
const PLACE_LINE = '  gl_Position = projectionMatrix * viewMatrix * wp;';

/**
 * The land and the lake take their shade from the sun's own picture of the scene (`ANIMAL_SUN`). It is made of squares five to nine
 * centimetres across: a shank no wider than one or two of them threw a smear, and a bull stood beside its shade and not on it.
 * There a limb is drawn wider by what `aInst.w` gives it: across the light and no nearer to it, so it does not shade itself.
 * Less than nothing says how high over the ground a piece hangs, and so how soft the edge of its shade is (`SUN_PICTURE`).
 */
function shankShader(source: string): string {
  const at = source.lastIndexOf(PLACE_LINE);
  if (at < 0 || !source.includes(INPUT_LINE)) throw new Error('animals: the game\'s vertex shader changed: look at material.ts');
  const end = at + PLACE_LINE.length;
  return `${source.slice(0, end)}
  #ifdef MIRROR
    // The double rides the wave, and the bank in the mirror does not: on a crest its brim came out in front of the shank above the hoof.
    vec4 forward = projectionMatrix * (viewMatrix * wp + vec4(0., 0., min(1.6, 11. * max(0., waveSurface(wp.xz))), 0.));
    gl_Position.z = forward.z / forward.w * gl_Position.w;
  #endif
  #ifdef ANIMAL_SUN
    vec3 faces = mat3(viewMatrix) * normalize(vN + vec3(0., 1e-6, 0.));
    gl_Position.xy += max(0., aInst.w) * faces.xy * vec2(projectionMatrix[0].x, projectionMatrix[1].y);
    vHung = vec2(max(0., -aInst.w), faces.z);
  #endif${source.slice(end)}`.replace(INPUT_LINE, `${INPUT_LINE}
#ifdef ANIMAL_SUN
out vec2 vHung;
#endif`);
}

/**
 * A hoof stands on its shade and the shade of the shank is as sharp as the shank, but the trunk hangs a metre and more over the ground: there
 * the shade is thinner and its edge runs out softly, as a wet brush leaves it. The sun's picture knows only lit and shaded, so squares of it
 * are left out, more of them towards the outline. They lie still on the ground, no two rows alike, and the land blurs them into one another.
 */
const SUN_PICTURE = /* glsl */ `
precision highp float;
in vec2 vHung;
void main() {
  if (vHung.x > 0.) {
    float order = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
    if (order > mix(1., .68 * smoothstep(.02, .6, abs(vHung.y)), min(1., vHung.x))) discard;
  }
}`;

/** Rows of matrices the texture holds: one a part of every animal drawn. */
export const BONE_ROWS = 2048;

export function boneTexture(rows = BONE_ROWS): THREE.DataTexture {
  const texture = new THREE.DataTexture(new Float32Array(rows * 4 * 4), 4, rows, THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/** The lines of the game's fragment shader the painted kinds hang on: each must be there exactly once. */
const PAINT_LINES = {
  functions: 'const vec3 INK = ',
  base: '  vec3 base = vColor;\n',
  detail: '  if (fine > 0.) base = drawDetail(int(vInfo.z + .5), base, vL, Lx, Ly, vec4(vL, vInfo.w), O.y, gOy, fine, px);',
  edge: '  float aa = fwidth(lit) * 1.5 + .004;',
  tones: '  c = mix(c, mix(base, uPaper, .2), bHi);',
  hatch: '  float hatch = (1. - bLo)',
  pen: '    vec3 vn = normalize(mat3(viewMatrix) * gn);',
  mist: '  float fog = 1. - exp(-dist * uFogDensity);',
  out: '  o0 = vec4(c, 1.);',
} as const;

const GOLD_EDGE = '  float gold = dry * tint * day * .55 * (1. - occluded);';

/** The lake where it is painted over or stood in: how deep it is, and its colour. Needs the ground under it first (`lakeBed`). */
export const LAKE_TONES = /* glsl */ `
// Metres of water at a spot, over the ground in the triangles it is drawn in (water.js).
float lakeDepth(vec2 p, float level) {
  if (uBedGrid.z == 0.) return level - groundAt(p);
  vec2 cell = (p - uBedGrid.xy) / uBedGrid.z, f = fract(cell);
  float flip = step(1., f.x + f.y);
  vec2 a = (floor(cell) + flip) * uBedGrid.z + uBedGrid.xy, side = vec2(uBedGrid.z * (1. - 2. * flip), 0.);
  float base = groundAt(a);
  return level - base - dot(vec2(groundAt(a + side), groundAt(a + side.yx)) - base, mix(f, 1. - f, flip));
}

// How far up the hide the lake laps at a spot, 0 to 1: nowhere level, and never still. The hide and the lake both ask here, so the two edges meet.
float lakeLap(vec2 p) {
  return smoothstep(.34, .95, .8 * vnoise(p * 10.7 + vec2(.61, -.43) * uTime) + .2 * vnoise(p * 23. + vec2(-.5, .7) * uTime + 9.));
}

// About what the lake is painted there: its own middle wash, the green of a shoal over that and sand through the last hand of water
// (water.js). Last, how much of what stands in it those leave of its picture.
vec4 lakeTone(float depth) {
  float shoal = .62 * (1. - smoothstep(1.3, 1.6, depth)), sand = .5 * (1. - smoothstep(0., .3, depth));
  vec3 c = mix(uWaterMid, uSkyLow * uLight, .42) * vec3(1.06, 1.12, 1.22);
  c = mix(c, vec3(.184, .418, .356) * uLight, shoal);
  return vec4(mix(c, vec3(.807, .645, .305) * uLight, sand) * vec3(1.02, 1.06, 1.12), (1. - shoal) * (1. - sand));
}`;

const PAINTED_FUNCTIONS = /* glsl */ `
#ifdef LAKE
in float vPush;
in vec3 vSoak;
#endif
uniform vec3 uSkyLow, uWaterDeep, uWaterMid, uInkBlue, uSunDir, uSunColor, uFoam;
uniform float uRain, uSunGlow;
// The painted animals' surfaces. L: the fur's own frame (x along the hair, metres), s: the piece's seed.
// Short, tapering locks with a bent centre and a paler edge. Locating
// them in the chick's own brush frame keeps them still during a turn.
float downLock(vec2 uv, float aa) {
  uv.x += .77 * hash12(vec2(floor(uv.y), 2.));
  vec2 cell = floor(uv);
  float tilt = hash12(cell) - .5;
  float tone = hash12(cell + 34.) - .54;
  vec2 p = fract(uv) - .5;
  p.y += tilt * (p.x * .52 + .13) + .43 * (p.x * p.x - .14);
  float width = (.19 + .09 * tilt) * (1. + 1.56 * p.x);
  float feather = .048 + .52 * aa;
  float line = 1. - smoothstep(width - feather, width + feather, abs(p.y));
  float edge = 1. - smoothstep(.01, .09 + feather, abs(p.y - width * .56));
  float ends = 1. - smoothstep(.21, .49, abs(p.x));
  return ends * (tone * line + .21 * edge) * (1. - smoothstep(.24, .76, aa));
}

vec3 downDetail(vec3 c, vec3 L, vec3 dx, vec3 dy, float fine) {
  float aa = max(length(dx.xy), length(dy.xy)) * 17.;
  if (aa >= .76 || fine == 0.) return c;
  vec2 uv = vec2(L.x + .11 * L.y, L.y - .24 * L.x);
  float wash = vnoise(uv * vec2(7., 9.)) - .5;
  uv.y += wash * .039;
  float tuft = downLock(uv * vec2(6.8, 17.), aa);
  float barb = downLock(uv * vec2(14., 32.) + vec2(1.4, 7.5), aa * 1.88);
  float nap = downLock(uv * vec2(19., 59.) + vec2(.7, 4.7), aa * 3.47);
  float mark = .27 * tuft + .35 * barb + .35 * nap;
  float stain = .14 * wash * (1. - smoothstep(.31, .76, aa));
  return c + fine * (c * (mark + stain) + vec3(.069, .044, .029) * max(mark, 0.));
}
// Small lozenges in the skin of the paddle. Its local coordinates wrap
// with the tail, including under the water and through a tail slap.
vec3 paddleDetail(vec3 base, vec2 uv, vec2 dx, vec2 dy, float fine) {
  float pixel = max(length(dx), length(dy)) * 42.;
  // Shorter scales follow the rounded tip and catch light on one lip.
  uv.y += 1.65 * uv.x * uv.x;
  vec2 cell = mat2(46., -46., 38., 38.) * uv;
  cell += .52 * vec2(vnoise(cell * .68), vnoise(cell * .69 + 17.));
  vec2 p = fract(cell) - .5;
  vec2 d = abs(p);
  float rim = max(d.x, d.y) + .13 * min(d.x, d.y);
  float cut = smoothstep(.39 - pixel, .53 + pixel, rim);
  float light = 1. - smoothstep(.018, .087 + pixel, abs(rim - .348));
  float tone = .71 + .55 * vnoise(floor(cell) * 1.65);
  float glint = light * clamp(.42 + p.x + p.y, .0, 1.);
  vec3 scute = base * tone * (1. - .32 * cut) + vec3(.092, .081, .072) * glint;
  return mix(base, scute, fine * (1. - smoothstep(.20, .62, pixel)));
}
// A loaded brush leaves a curved stroke with a darker foot and a
// hairline of sun at one edge. Stagger the rows across the grain.
float guardHair(vec2 uv, float pixel) {
  uv.x += hash12(vec2(floor(uv.y), 31.));
  vec2 cell = floor(uv);
  vec2 p = fract(uv) - .5;
  float tilt = hash12(cell) - .5;
  float pigment = hash12(cell + 51.);
  p.y += tilt * (.54 * p.x + .13) + .31 * (p.x * p.x - .14);
  float width = (.14 + .072 * tilt) * (1. - 1.48 * p.x);
  float ends = 1. - smoothstep(.26, .49, abs(p.x));
  float feather = .046 + .44 * pixel;
  float paint = 1. - smoothstep(width - feather, width + feather, abs(p.y));
  float edge = 1. - smoothstep(.0, .055 + feather, abs(p.y + width * .56));
  return ends * ((pigment - .55) * paint + .23 * edge) * (1. - smoothstep(.24, .79, pixel));
}

// Short, broken brush marks in the otter's bind frame. Switch between
// the cheek and throat projections with the surface normal. This keeps
// the stroke widths even across the shoulder, neck and wrist joints.
vec3 otterCoat(vec3 base, vec3 p, vec3 dx, vec3 dy, float fine) {
  float pixel = max(length(dx), length(dy));
  if (fine == 0. || pixel > .013) return base;
  vec3 axis = cross(dx,dy);
  float fleck = vnoise(vec2(p.z * 31. + p.x * 12., p.y * 49. + p.x * 27.)) - .5;
  float curl = .006 * sin(15. * p.y + p.z * 22.) + .006 * fleck;
  float rise = .064*smoothstep(-.322,-.138,p.z)-.037*smoothstep(-.513,-.37,p.z);
  vec2 flank = vec2(p.z - .26*p.y, p.y + curl + rise + .13*p.z);
  vec2 crest = vec2(p.z, p.x + curl);
  vec2 breast = vec2(p.y, p.x + curl + sin(p.y * 14.) * p.x * .24);
  vec3 grad = axis*axis / max(1e-20, dot(axis,axis));
  float locks = guardHair(flank * vec2(42., 140.), pixel*140.)*grad.x
              + guardHair(crest * vec2(49., 173.), pixel*173.)*grad.y
              + guardHair(breast * vec2(57., 159.), pixel*159.)*grad.z;
  float tips = guardHair((flank + vec2(.027,.013) + p.x*.24) * vec2(68.,219.),pixel*219.)*grad.x
            + guardHair((crest + vec2(.014,.009) + p.y*.16) * vec2(77.,224.),pixel*224.)*grad.y
            + guardHair((breast + vec2(.005,.021) + p.z*.11) * vec2(83.,217.),pixel*217.)*grad.z;
  float wash = fleck*.24 * (1.-smoothstep(.003,.013,pixel));
  float paint = locks*.59 + tips*.49;
  return base + (base * (wash + paint) + vec3(.08,.04,.02)*max(0.,paint)) * fine;
}

// One blade of a wing. L: how far along its shaft (0 to 1), how far across (-1 the edge the next blade in lies over, 1 its free
// edge) and how far along it the row above reaches. Seen from beneath, the other edge is the free one.
vec3 featherBlade(vec3 base, vec3 L, vec3 dx, vec3 dy, float s, float fine, bool beneath) {
  float pixel = length(vec2(dx.y, dy.y));
  float drawn = fine * (1. - smoothstep(.7, 1.7, pixel));
  float y = beneath ? -L.y : L.y;
  float grit = vnoise(vec2(L.x * 8. + s * 31., y * 1.9 + s * 7.)) - .5;
  // Barbs slant out from the shaft to the tip, a stroke here and there.
  float barb = vnoise(vec2((L.x * 1.2 - abs(L.y) * .13) * 41. + s * 19., L.y * 1.3 + s * 3.)) - .5;
  // One with no row over it comes up out of the skin, and has nothing over its edge there either.
  float hid = (1. - smoothstep(-1., -.12 + .3 * grit, y)) * (L.z > 0. ? 1. : smoothstep(.02, .4, L.x));
  float roofed = 1. - smoothstep(L.z - .05, L.z + .19, L.x + .07 * grit);
  float worn = smoothstep(.6 - .5 * pixel, .96, y + .22 * grit) * smoothstep(L.z, L.z + .14, L.x);
  float shaft = 1. - smoothstep(.03, .09 + .55 * pixel, abs(L.y));
  vec3 c = base * (1. + (.3 * barb + .2 * grit) * drawn);
  c *= 1. - mix(.17, .46 * hid, drawn);
  c *= 1. - .44 * roofed * L.z / (L.z + .05);
  c += vec3(.13, .16, .17) * worn * drawn;
  c = mix(c, c * 1.35 + vec3(.035), .6 * shaft * drawn * (1. - roofed));
  return beneath ? c * vec3(.83, .86, .89) : c;
}

// Small body feathers lie over each other like slates. L: along the bird and round it, and how plainly they show.
vec3 slates(vec3 base, vec3 L, vec3 dx, vec3 dy, float s, float fine) {
  L.xy *= 17.;
  float pixel = 17. * max(length(dx.xy), length(dy.xy));
  float drawn = fine * L.z * (1. - smoothstep(.28, .62, pixel));
  float wash = vnoise(L.xy * .31 + s * 9.) - .5;
  vec3 c = base * (1. + .2 * wash);
  if (drawn <= 0.) return c;
  vec2 uv = L.xy + .62 * (vec2(vnoise(L.xy * .43 + 3.), vnoise(L.xy * .43 + 31.)) - .5);
  float row = floor(uv.x);
  vec2 p = vec2(uv.x - row, fract(uv.y + .5 * mod(row, 2.)) - .5);
  float tone = hash12(vec2(row, floor(uv.y + .5 * mod(row, 2.))) + 7.) - .5;
  // Where this one ends, and the next row comes out from under it.
  float past = p.x - (.97 - 1.9 * p.y * p.y);
  float worn = smoothstep(-.3 - pixel, -.03, past) * (1. - smoothstep(0., .03 + pixel, past));
  float shade = smoothstep(-pixel, .02 + pixel, past) * (1. - smoothstep(.03, .42, past));
  float shaft = (1. - smoothstep(.02, .07 + pixel, abs(p.y))) * smoothstep(.45, .7, p.x) * step(past, 0.);
  c *= 1. + drawn * (.22 * tone - .3 * shade - .06 * shaft);
  return c + vec3(.075, .09, .1) * worn * drawn;
}

// Over them on a big bird, long soft feathers a finger wide, in the same lie. They still tell from a canoe, where slates have run together.
vec3 longFeathers(vec3 base, vec2 L, vec2 dx, vec2 dy, float fine) {
  vec2 uv = L * vec2(4.4, 13.);
  uv.y += .5 * sin(L.x * 2.9) + .6 * (vnoise(L * vec2(2.3, 3.7)) - .5);
  float pixel = max(length(dx), length(dy)) * 13.;
  float mark = guardHair(uv, pixel) + .7 * guardHair(uv * vec2(1.6, 1.9) + 3.3, pixel * 1.9);
  return base * (1. + fine * (.55 * max(0., mark) + .75 * min(0., mark)));
}

#ifdef LAKE
uniform vec3 uBedGrid;
LAKE_BED
${LAKE_TONES}
#endif

vec3 mooseCoat(vec3 base, vec3 L, vec3 dx, vec3 dy, float fine) {
  float pixel = max(length(dx.xy), length(dy.xy));
  if (pixel > .037 || fine == 0.) return base;
  vec2 uv = L.xy;
  float tint = vnoise(uv * vec2(5., 9.)) - .5;
  uv.y += tint * .038;
  float broad = guardHair(uv * vec2(6.7, 24.), pixel * 24.);
  float tip = guardHair((uv + vec2(.036, .019)) * vec2(10., 43.), pixel * 43.);
  float hair = guardHair(uv * vec2(18.3, 72.), pixel * 72.);
  float marks = .51 * broad + .49 * tip + .46 * hair;
  float wash = tint * .26 * (1. - smoothstep(.01, .037, pixel));
  return base + (base * (wash + marks) + vec3(.059, .031, .014) * max(0., marks)) * fine * L.z;
}

// The bull's outer coat over that: locks a hand wide, dark at the root and lit along one edge, lying over each other
// down the neck, the hump and the shoulder. They are broad enough to read as hair from a canoe, where single hairs
// have already run together.
vec3 shaggyCoat(vec3 base, vec3 L, vec3 dx, vec3 dy, float fine) {
  float pixel = max(length(dx.xy), length(dy.xy));
  vec2 uv = L.xy;
  uv.y += .05 * sin(uv.x * 4.7) + .034 * (vnoise(uv * vec2(3.1, 5.3)) - .5);
  float reach = smoothstep(.45, 1., L.z);
  float under = guardHair(uv * vec2(2.3, 8.7) + vec2(.4, .21), pixel * 8.7);
  float over = guardHair(uv * vec2(3.7, 14.6), pixel * 14.6);
  float mark = (.62 * under + .58 * over) * reach;
  // The lit edge stays inside the coat's own browns; the roots go darker than the light goes bright.
  vec3 c = base * (1. + .78 * max(0., mark) + 1.12 * min(0., mark)) + vec3(.058, .027, .008) * max(0., mark);
  #ifdef LAKE
    // Hair soaks a hand above the lake and dries there in points.
    float soaked = abs(vWorld.y) + .07 * vnoise(vec2(uv.y * 11., .5)) - .035;
    c *= mix(vec3(.5, .5, .56), vec3(1.), smoothstep(.02, .13, soaked));
  #endif
  return mooseCoat(c, L, dx, dy, fine);
}

vec3 paintedDetail(bool horn, vec3 base, vec3 L, vec3 Lx, vec3 Ly, float s, float fine){
  vec3 c = base;
  if (horn) {
    // Antler. L: the share of the way up to the web, the flutes left at its place on the web, and metres in from the rim (less
    // than nothing on the rear side). The first two make the flute it lies on: whole in the valley between two points, a
    // half along the back of one.
    float out_ = length(vObj - vec3(sign(vObj.x) * .16, 1.95, -1.17));
    float inner = abs(L.z);
    float flute = L.x * L.y;
    float across = max(abs(Lx.x * L.y + L.x * Lx.y), abs(Ly.x * L.y + L.x * Ly.y));
    float turn = flute + .16 * (vnoise(vec2(out_ * 6., flute * 1.1) + 5.) - .5);
    // Bone a hundred days in the weather: blooms of tan and grey, longer than they are wide.
    c *= .95 + .1 * vnoise(vec2(out_ * 4.3, flute * 1.9) + s * 13.);
    c = mix(c, c * vec3(.96, .98, 1.03), smoothstep(.55, .9, vnoise(vec2(out_ * 9., flute * 2.7) + 31.)) * .5);
    // The flutes: a lit back that leads out into each point, and a broad soft shade between two of them.
    float valley = .5 + .5 * cos(6.2832 * turn);
    float held = smoothstep(.012, .06, inner) * (1. - smoothstep(.25, .6, across));
    c = mix(c * (1. + .08 * held), c * vec3(.88, .79, .68), .72 * held * valley * valley);
    // The points grow up out of the palm: the hollow between two of them lies deep, and so does the blade close in under its rolled rim.
    float web = smoothstep(.5, .9, L.x) * (1. - smoothstep(.985, 1., L.x));
    c *= mix(vec3(1.), vec3(.7, .58, .48), web * valley * smoothstep(.02, .05, inner) * (L.z > 0. ? .8 : .5));
    float tucked = smoothstep(.022, .036, inner) * (1. - smoothstep(.05, .115, inner)) * (1. - smoothstep(.96, .99, L.x));
    c *= mix(vec3(1.), vec3(.76, .65, .55), tucked * (L.z > 0. ? .75 : .45));
    // Where blood ran under the velvet: a few thin branching grooves, a lit lip on one side of each.
    float cell = floor(turn * 2.);
    float vein = fract(turn * 2. + .3 * sin(out_ * 11. + cell * 2.) * smoothstep(.1, .4, out_)) - .5;
    float ran = smoothstep(.42, .62, vnoise(vec2(out_ * 5.2, cell * 3.7 + s * 5.))) * held * fine * (1. - smoothstep(.06, .2, across));
    float wide = .035 + 2.6 * across;
    c *= 1. - .19 * ran * (1. - smoothstep(.3 * wide, wide, abs(vein)));
    c *= 1. + .1 * ran * (1. - smoothstep(.3 * wide, wide, abs(vein - 1.5 * wide)));
    return c;
  }
  // Fur is a two-coordinate surface. Positive z gives the strength
  // of the moose's guard hairs, negative z quiets the squirrel hatch.
  if (L.z > 0.) return shaggyCoat(c, L, Lx, Ly, fine);
  L.z = 0.;
  Lx.z = 0.;
  Ly.z = 0.;
  // fur: soft blooms of warmer and cooler brown, then the brush laid along the hair at two sizes
  float m1 = vnoise(vec2(L.x * 1.7, L.y * 2.3) + s * 17.);
  float m2 = vnoise(vec2(L.x * 5.3, L.y * 4.1) + s * 5. + 3.);
  c *= .9 + .2 * m1;
  c = mix(c, c * vec3(1.1, 1., .86), smoothstep(.5, .85, m2) * .55);
  float coarseD = grainLines(L, Lx, Ly, s, .04, .07, .4, .007, .12);
  float coarseL = grainLines(L, Lx, Ly, s + .37, .055, .06, .3, .0065, .12);
  float fineD = grainLines(L, Lx, Ly, s + .19, .014, .04, .55, .0024, .03);
  float fineL = grainLines(L, Lx, Ly, s + .61, .02, .036, .4, .0022, .03);
  float dark = max(coarseD * .32, fineD * .36) * fine;
  float light = max(coarseL * .26, fineL * .28) * fine;
  c = mix(c, c * .62, dark);
  c = mix(c, c * 1.32 + vec3(.03, .02, 0.), light);
  return c;
}
`;

const PAINTED_TONES = /* glsl */ `
  if (painted) {
    // painted modelling over the three tones: a cool shade side eased into a warm light side
    float g = smoothstep(-.5, .8, lit + wob);
    // The shade on bone is warm: the light comes a little way through it.
    vec3 cool = base * (horn ? vec3(.83, .73, .66) * mix(uShadowTint, vec3(1.), .75) : mix(uShadowTint, vec3(1.), .35) * .95);
    // Sun on a blue-grey back stays blue-grey: the coat's own warm light would turn it green.
    // Bone is pale enough already: lit any harder its red runs out first and the ivory goes lemon.
    vec3 warm = base * (feather || slate ? vec3(1.12, 1.07, 1.) : horn ? vec3(1.1, 1.04, .93) : vec3(1.13, 1.04, .9));
    vec3 paintedC = mix(cool, warm, g);
    paintedC = mix(paintedC, warm * 1.12 + uPaper * .04, bHi * .5);
    // The sky lights a palm from above. Its underside is left in a soft brown shade, and so is the far side of every point.
    if (horn) paintedC *= mix(vec3(.85, .78, .73), vec3(1.05, 1.04, 1.02), smoothstep(-.85, .45, n.y));
    // Bone is as round as a finger: along a point, a beam or a rolled rim the paint darkens where it turns away, most on the side from the sun.
    if (horn) paintedC *= mix(vec3(.6, .49, .41), vec3(1.), max(smoothstep(.08, .74, abs(dot(n, normalize(cameraPosition - vWorld)))), .62 * g));
    // the sky's cool caught along the edge turned from the light
    float rim = pow(1. - abs(dot(n, normalize(cameraPosition - vWorld))), 3.) * (1. - bLo * .7) * (horn ? .4 : 1.);
    paintedC = mix(paintedC, uSkyLow * .55 + paintedC * .5, rim * .35);
    c = mix(c, paintedC, .78);
    // Wet underfur picks up the water colour, then grades into dry
    // guard hairs in a broken band above the moving waterline.
    if (otter && abs(P.y) < .68 && vL.y - P.y > .095) {
      float air = P.y - waveSurface(P.xz);
      float wet = smoothstep(.095,.184,vL.y-P.y);
      float fringe = vnoise(vL.xz * vec2(102.,58.) + .17 * vL.y);
      float soak = wet * (1. - smoothstep(-.009, .069 + .039 * fringe, air));
      float sky = wet * (1. - smoothstep(.002, .045, abs(air-.018*fringe)));
      c = mix(c, c * vec3(.47,.63,.72) + uSkyLow * vec3(.038,.07,.103), soak);
      c += sky * vec3(.042,.078,.093) * (.53 + .47*fringe);
    }
    #ifndef LAKE
    // Keep the wet band attached to the moving wave and break the
    // upper edge along the grain. Compare with the bind height so a
    // standing leg in the viewer or on a low bank keeps its dry coat.
    if (vInfo.z < 17.5 && vL.z > 0. && abs(P.y) < 1.42 && vObj.y - P.y > .16) {
      float air = P.y - waveSurface(P.xz);
      float fringe = vnoise(vL.xy * vec2(16., 48.));
      float damp = 1. - smoothstep(.017, .134 + .072 * fringe, air);
      float pool = 1. - smoothstep(.0, .058, air);
      float wet = smoothstep(.16, .36, vObj.y - P.y);
      c *= 1. - wet * damp * vec3(.42,.36,.24);
      c = mix(c, uSkyLow * vec3(.21,.32,.34), pool * wet * .39);
    }
    #endif
  }`;

/**
 * A coat that stands in the lake, or has just been lifted out of it: soaked dark as far up as the lake has reached, with an edge that runs up the
 * locks, and thin runs of light going down it. At the foot of that the lake laps the hide, here a hand's breadth up it and there not at all.
 */
const SOAKED = /* glsl */ `
  #ifdef LAKE
  if (vInfo.z < 17.5 && vInfo.z > 16.5 && vL.z > 0.) {
    float air = P.y - waveSurface(P.xz), deep = air < .9 && abs(P.y) < 1.42 ? lakeDepth(P.xz, P.y - air) : 0.;
    float lock = vnoise(vL.xy * vec2(11., 46.)), stands = smoothstep(.01, .07, deep);
    // As high over the sole as the lake is deep here, a lifted leg is as wet as a planted one.
    float above = vSoak.y > 0. ? min(air, vSoak.y - deep) : air, damp = stands * (1. - smoothstep(.05, .13 + .16 * lock, above));
    // And once it is out it stays wet as far up as the lake has stood on it. That edge comes down as the coat dries, sooner here than there.
    // It ends in points and runs, a hand long at most.
    float across = dot(vObj.xz, vec2(.77, .64)), runs = .62 * vnoise(vec2(across * 34., vSoak.y * 2.1)) + .38 * vnoise(vec2(across * 83. + 5., vSoak.y * 3.7));
    float under = vSoak.x - vSoak.y + .24 * (runs - .5) + .03 * (lock - .5), streams = smoothstep(.66, 1., vSoak.z);
    damp = max(damp, smoothstep(-.015, .05, under) * mix(.72, 1., smoothstep(.04, .3, under)) * smoothstep(0., .08, vSoak.x) * smoothstep(0., .4, vSoak.z) * .5);
    if (damp > 0.) {
      c *= 1. - damp * vec3(.48, .42, .32);
      // A wet coat shines, cool and soft, all down the side the light falls on, in runs that slip down it while the water still streams.
      float slips = vnoise(vec2(across * 27. + 11., vSoak.y * 2.4 + uTime * 1.5 * streams)), sheen = smoothstep(.3, .9, dot(n, uLightDir)) * (.25 + .75 * smoothstep(.35, .7, slips));
      c = mix(c, mix(uSkyLow, vec3(.6, .72, .84), .7) * uLight, damp * (.17 + .27 * streams) * sheen);
    }
    if (deep > .01) {
      // The last hand's breadth over the lake is soaked nearly black, and takes the lake's own colour down at the line: the leg goes in, it does not end there.
      float foot_ = stands * (1. - smoothstep(.02, .15 + .05 * lock, air));
      c *= 1. - foot_ * vec3(.5, .44, .34);
      c = mix(c, lakeTone(deep).rgb * .42, .62 * stands * (1. - smoothstep(0., .075, air)));
      float lap = .085 * lakeLap(P.xz) * stands, edge = air - lap, dot_ = max(px, .001);
      if (edge < 4. * dot_) {
        vec3 lake = mix(lakeTone(deep).rgb, uWaterDeep * .5, .62);
        // The water is thin where it climbs: the hide shows through it, less and less toward the foot.
        c = mix(c, lake, mix(.85, .3, clamp(air / .06, 0., 1.)) * smoothstep(dot_, -dot_, edge) * smoothstep(0., .012, lap));
        float lip = vnoise(vec2(vL.y * 21. + 5., uTime * .7 + vInfo.w * 31.));
        c = mix(c, mix(lake, uSkyLow * uLight, .6), .3 * (1. - smoothstep(.45, 1.35, abs(edge) / (.0016 + dot_ * (.4 + .8 * lip)))) * smoothstep(.3, .52, lip) * smoothstep(.05, .35, lap / .085));
      }
    }
  }
  #endif`;

/** How the shader reads the ground under the lake: as the lake itself does, or straight off the map's lattice where no map is laid out yet. */
export function lakeBed(): string {
  const layout: unknown = WAVE_UNIFORMS.tShore.value?.userData.shore;
  if (layout) return shoreChunk(layout).replace('uniform sampler2D tShore;', '');
  return 'float groundAt(vec2 p) { return textureLod(tShore, (clamp((p - uShoreMap.xy) / uShoreMap.z, vec2(0.), uShoreSize.xy) + .5) / uShoreSize.zw, 0.).r; }';
}

/** The game's fragment shader with the painted kinds put in. Throws if the game's shader no longer has its lines. */
export function paintedShader(source: string): string {
  let out = source;
  for (const [name, line] of Object.entries(PAINT_LINES)) {
    if (out.split(line).length !== 2) throw new Error(`animals: the game's fragment shader changed (${name}): look at material.ts`);
  }
  out = out.replace(PAINT_LINES.functions, `${PAINTED_FUNCTIONS.replace('LAKE_BED', lakeBed())}${PAINT_LINES.functions}`);
  out = out.replace(PAINT_LINES.base, `${PAINT_LINES.base}  bool scales = abs(vInfo.z - 20.) < .5;\n  bool horn = abs(vInfo.z - ${PAINTED.ANTLER}.) < .5;\n  bool down = abs(vInfo.z - 21.) < .5;\n  bool face = abs(vInfo.z - ${PAINTED.BEAVER_FACE}.) < .5;\n  bool coat = abs(vInfo.z - ${PAINTED.BEAVER_COAT}.) < .5;\n  bool otter = abs(vInfo.z - 35.) < .5;\n  bool feather = abs(vInfo.z - ${PAINTED.FEATHER}.) < .5;\n  bool plumes = abs(vInfo.z - ${PAINTED.PLUMES}.) < .5;\n  bool slate = plumes || abs(vInfo.z - ${PAINTED.PLUMAGE}.) < .5;\n  bool painted = slate || feather || otter || coat || (face && vL.z > 0.) || scales || down || (vInfo.z > 16.5 && vInfo.z < 18.5);\n`);
  out = out.replace(PAINT_LINES.detail, `  if (feather) base = featherBlade(base, vL, Lx, Ly, vInfo.w, fine, !gl_FrontFacing);\n  else if (slate) {\n    if (plumes) base = longFeathers(base, vL.xy, Lx.xy, Ly.xy, fine);\n    base = vL.z > .02 ? slates(base, vL, Lx, Ly, vInfo.w, fine) : paintedDetail(false, base, vec3(vL.xy, 0.), Lx, Ly, vInfo.w, fine);\n  }\n  else if (otter) base = otterCoat(base,vL,Lx,Ly,fine);\n  else if (face || coat) base = mooseCoat(base, vL, Lx, Ly, fine);\n  else if (down) base = downDetail(base, vL, Lx, Ly, fine);\n  else if (scales) base = paddleDetail(base, vL.xy, Lx.xy, Ly.xy, fine);\n  else if (painted) base = paintedDetail(horn, base, vL, Lx, Ly, vInfo.w, fine);\n  else${PAINT_LINES.detail.slice(1)}`);
  // The pen draws a seam wherever a surface turns fast. The rolled rim of an antler does so all the way round, a pixel or two
  // wide: it would come out as a row of dots beside the outline. The light on the roll says it better.
  // The shade on the page is paint: were it a surface to the pen, a grey rim would follow the edge of its triangles.
  out = out.replace(PAINT_LINES.pen, `${PAINT_LINES.pen}\n    if (vInfo.z == ${PAINTED.ANTLER}.) vn *= .5;\n    if (vInfo.z == ${PAINTED.BEAVER_WAKE}. && vL.z > 5.5) discard;`);
  out = out.replace(PAINT_LINES.edge, `${PAINT_LINES.edge.slice(0, -1)} + (painted ? .09 : 0.);`);
  out = out.replace(PAINT_LINES.tones, `${PAINT_LINES.tones}${PAINTED_TONES}`);
  out = out.replace(PAINT_LINES.hatch, `  bool fur = otter || coat || abs(vInfo.z - 17.) < .5 || (face && vL.z > 0.);
  float furHatch = otter ? .18 : vL.z < -.5 ? .11 : vL.z > 0. ? .24 : .55;
  float hatch = (feather || slate ? .12 : fur ? furHatch : down ? .16 : scales ? .55 : painted ? .08 : 1.) * (1. - bLo)`);
  // The game lays a flat gold light along every lit edge. On a coat this long it catches the tips of the hair instead: flat,
  // it was a pale band a hand wide across the bull's back. Without that line in the game's shader the coat simply keeps it.
  out = out.replace(GOLD_EDGE, `${GOLD_EDGE}\n  if (feather || slate) gold *= .3;\n  if (horn) gold *= .22;\n  if (abs(vInfo.z - 17.) < .5 && vL.z > 0.) gold *= .2 + .8 * smoothstep(.8, 1.35, dot(raw, vec3(1.)) / max(.001, dot(vColor, vec3(1.))));
  #ifdef LAKE
  if (painted) {
    // Seen against a low sun its light comes round the edge and through the ends of the hair: a bright fringe along whatever
    // of the outline stands before it, broken where the locks lie over each other, and along the rolled rim of an antler.
    vec2 sunward = normalize(uSunDir.xz + 1e-5), away = normalize(-eye.xz + 1e-5);
    float against = smoothstep(.62, .97, dot(sunward, away)) * (1. - smoothstep(.2, .55, uSunDir.y)) * min(1., uSunGlow) * day * (1. - .8 * uRain);
    if (against > 0.) {
      float tuft = clamp(dot(raw, vec3(1.)) / max(.001, dot(vColor, vec3(1.))), .4, 1.7) - 1.;
      float through = smoothstep(.4, .68, 1. - abs(dot(eye, n)) + (horn ? 0. : .42 * tuft) + .4 * wob);
      if (horn) through = max(through, 1. - smoothstep(.004, .034, abs(vL.z)));
      float faced = smoothstep(-.2, .5, dot(n, normalize(vec3(sunward.x, .75, sunward.y))));
      vec3 lit_ = uSunColor * (horn ? vec3(1.3, 1.18, .93) : slate || feather ? vec3(1.2, 1.15, 1.05) : vec3(1.42, .98, .5));
      c = mix(c, lit_, against * through * faced * .82);
    }
  }
  #endif`);
  out = out.replace(PAINT_LINES.mist, `  if (vInfo.z == ${PAINTED.POPLAR_LEAF}.) {
    // A pale midrib and curved secondary veins on a poplar blade.
    // Lose the fine marks before the whole leaf becomes a fleck.
    float y = abs(vL.y);
    float pixel = max(length(Lx.xy), length(Ly.xy));
    float mid = 1. - smoothstep(.005, .019 + pixel, y);
    float rib = abs(fract(6. * (vL.x - .33 * y - .35 * y * y)) - .5);
    float veins = 1. - smoothstep(.0, .068 + 5. * pixel, rib);
    float blade = smoothstep(.16,.28,vL.x) * (1. - smoothstep(.81,1.,vL.x));
    float stripe = (.41 * mid + .19 * veins) * blade * (1. - smoothstep(.03,.12,pixel));
    c = mix(c, vec3(.97,.84,.42), stripe);
    c += vColor * vec3(.34,.39,.13) * uDark * (.71 + .51 * smoothstep(2.,8.,dist));
  }
  if (vInfo.z == ${PAINTED.BEAVER_WAKE}.) {
    // Reflected highlights run aft with the bow wave.
    float ripple = vnoise(vec2(12. * vL.y - uTime * 6.4, vL.x * 21.));
    // Round a leg the strokes part and close again as they run outwards.
    // Foam is the colour of the sky on the lake, whatever the sun does to the coat over it.
    // Before sunrise it is only a little lighter than the lake it breaks.
    if (vL.z > 0.) c = mix(c, vColor * (dot(c, vec3(.333)) / max(.01, dot(vColor, vec3(.333)))), .8) * mix(1., .72, uDark);
    #ifdef LAKE
      if (vL.z > 1.5 && vL.z < 2.1 && vnoise(vec2(vL.x * 3.1, vL.y * 1.3 - uTime * .8)) > .15 + .85 * sqrt(vPush)) discard;
      // What stands up round a leg. A crown is three low tongues that lean out, thin at their ends, no two as high or as broad, and gone in a quarter of a second. 
      if (vL.z > 1.5 && vL.z < 2.5 && vL.x > 50.) {
        // A drop: round, a little drawn out.
        vec2 in_ = vec2(vL.x - 100., (vL.z - 2.25) * 10.);
        if (length(in_ * vec2(1. + .35 * in_.y, 1.)) > 1.) discard;
      }
      float high = .5 - .5 * vL.y, bright = 0., shade = 0., du = fwidth(vL.x), dh = .5 * fwidth(vL.y);
      if (vL.z > .5 && vL.z < 1.5) {
        float band = floor(vL.x), turn = fract(vL.x), seed = 9. * hash12(vec2(band, 4.3));
        float cut_ = smoothstep(.02, .3, vPush), at = 3. * turn, one = floor(at), lean = hash12(vec2(one, seed + 8.1)) - .5;
        float own = hash12(vec2(one, seed + 3.7)), wide_ = hash12(vec2(one, seed + 1.3)), torn = step(.7, fract(own * 5.7)) * smoothstep(.45, 1., cut_);
        float top = mix(1., mix(.3, 1., own * own), cut_), tip = high / top;
        // Broad where it leaves the wall, drawn out to a blunt tip that leans over, and no two set as far apart.
        float x = at - one - .5 - .3 * (hash12(vec2(one, seed + 5.9)) - .5) * cut_ - .55 * lean * tip * tip * cut_;
        float ends = mix(1., .7, torn), run = tip / ends, half_ = run < 1. ? mix(.6, .2 * pow(1. - run, .75) * mix(.6, 1.2, wide_), cut_) : 0.;
        // The end of one here and there has come off it and flies on by itself, a drop.
        float drop = (tip - .87) / .13;
        if (torn > 0. && abs(drop) < 1.) half_ = max(half_, .05 * torn * sqrt(1. - drop * drop) * (1. - .3 * drop));
        x += .05 * cut_ * sin(9. * high + 40. * own);
        float inside = min((half_ - abs(x)) / (3. * du + 1e-4), (1. - tip) * top / (dh + 1e-4));
        if (inside < 0.) discard;
        bright = max(.95 * (1. - smoothstep(.9, 2., inside)) * smoothstep(.12, .6, tip), .85 * smoothstep(.45, 1., tip) * cut_);
        shade = .3 * cut_ * smoothstep(-.05, .3, x) * smoothstep(.1, .4, high) * (1. - bright) + .3 * smoothstep(.2, 0., high);
        // Thick and of the lake's own colour only at its foot: the farther out the thinner it is, and the more light comes through.
        bright = max(bright, cut_ * (.06 + .42 * smoothstep(.1, .95, tip) - .12 * smoothstep(.02, .2, x) * (1. - .6 * tip)));
      }
    #endif
    c = mix(c, vec3(.63,.8,.91), .74 * uDark) * (.84 + .29 * ripple);
    #ifdef LAKE
    // Each ripple round a limb: a light crest and the dark of the lake in its trough.
    if (vL.z > .5 && vL.z < 1.5) {
      vec3 lake = lakeTone(lakeDepth(vWorld.xz, vWorld.y)).rgb;
      c = mix(mix(mix(lake * vec3(1.16, 1.22, 1.22), uSkyLow * uLight, .14), uWaterDeep * .55, .8 * shade), uFoam, .92 * bright);
    }
    if (vL.z > 1.5 && vL.z < 2.5 && vL.x > 50.) {
      // The lake's own colour, a dark line round it and one light high on one side: the ones that fly are big and hold more of the sky.
      vec2 in_ = vec2(vL.x - 100., (vL.z - 2.25) * 10.);
      bool flies = vPush > .8;
      vec3 lake = lakeTone(.6).rgb;
      c = mix(lake * (flies ? 1.3 : 1.05), uWaterDeep * .62, .8 * smoothstep(.55, .95, length(in_ + vec2(.12, -.12))));
      c = mix(c, uFoam, (flies ? .96 : .85) * smoothstep(flies ? .78 : .5, flies ? .5 : .25, length((in_ - vec2(-.2, .22)) * vec2(1.25, 1.))));
    }
    if (vL.z > 2.5) {
      // Still water, in the mirror: ragged where the ripples take over from it.
      if (length(vL.xy) > .7 + .5 * vnoise(vL.xy * vec2(9., 2.3) + vInfo.w * 37.)) discard;
      c = mix(lakeTone(lakeDepth(vWorld.xz, vWorld.y)).rgb, uSkyLow * uLight, .3);
    }
    #else
    if (vL.z > 5.5) {
      // The shade an animal throws on the page of the field guide: one loaded brush the length of its trunk, drawn out dry at the
      // edges, and over that the shade of each leg, a full dark blot under its foot that runs out thinner along the shank.
      bool limb = vL.z > 6.5;
      vec2 lie = vObj.xz * vInfo.w;
      float drag = .6 * vnoise(vec2(lie.y * 1.7, lie.x * 7.) + 11.) + .4 * vnoise(vec2(lie.y * 4.4, lie.x * 25.) + 23.);
      float deep = limb ? 2. * vColor.r - 1. : 1. - length(vL.xy);
      // It runs dry before it reaches the end of the brush, in streaks.
      float load = 2.1 * deep + 1.15 * (drag - .56) - .4 * (1. - smoothstep(0., .13, deep));
      float inside = 1. - length(vec2(min(vL.x, 0.), vL.y));
      // A planted leg's holds, no darker than the trunk's, until it is in under the trunk; one that is off the page dies away.
      float held = vColor.g > .6 ? (1. - .56 * smoothstep(.2, .6, vL.x)) * (1. - smoothstep(.86, 1., vL.x)) : 1. - smoothstep(.2, 1., vL.x);
      float over = limb ? smoothstep(.02, .62, inside + (vColor.g > .6 ? .3 : 1.1) * (drag - .5)) * mix(.88, .5, smoothstep(0., .3, vL.x)) * held * vColor.g : 0.;
      // A heavy animal's lifted hoof has no blot of its own: the shade of the whole leg comes down from the trunk's, soft all along, and thins out under the
      // hoof, the more so the higher that is (ground-wash.ts gives .42 on the page to .1 at its highest). It gathers dark again only as the hoof comes down.
      bool lifted = limb && vColor.g < .6 && vInfo.w < 2.2;
      if (lifted) {
        float low = smoothstep(.34, .42, vColor.g), out_ = length(vec2(min(vL.x, 0.), vL.y));
        float thin = 1. - smoothstep(0., 1., out_ + .25 * (drag - .5));
        over = thin * mix(mix(.05, .3, low * low), .38, smoothstep(.05, .5, vL.x)) * (1. - smoothstep(.7, 1., vL.x));
      }
      // Where another leg's shade lies under this one's, the darker of the two holds. A wash has an edge, however thin it is laid.
      over = limb ? max(over, vColor.b * (.9 + .2 * drag)) : over;
      // Out on the bare page the light comes in under the trunk from all round: only the sole itself is dark there.
      // Right under a planted sole the weight presses the light out altogether.
      float press = limb && vColor.g > .6 && vInfo.w < 2.2 ? smoothstep(.72, .3, length(vec2(vL.x < 0. ? vL.x : 2.8 * vL.x, vL.y)) + .2 * (drag - .5)) : 0.;
      if (limb) over *= mix(lifted ? .9 : mix(.58, .95, press), 1., smoothstep(-.15, .35, deep));
      over = max(over, .84 * press);
      over *= lifted ? smoothstep(.0, .05, over) : smoothstep(.06, .1, over);
      // A pixel of water between the wet edge of the wash and the dry page.
      float brim = clamp(fwidth(load), .004, .12), laid = smoothstep(.16 - .7 * brim, .16 + .7 * brim, load);
      if (limb ? over < (lifted ? .012 : .05) : laid < .04) discard;
      vec3 paper = uPaper * uLight, wash = mix(vec3(.29, .36, .47), vec3(.39, .37, .42), vnoise(lie * 1.9 + 31.));
      c = mix(paper, wash, laid * (.17 + .22 * smoothstep(.16, 1.2, load) + .16 * (drag - .5)));
      // Thin, it is the same wash as the trunk's; full, it is nearly ink.
      c = mix(c, mix(wash * .62, vec3(.11, .122, .165), smoothstep(.25, .7, over)), over);
    }
    #endif
  }
  if (coat) {
    // Keep a warm shoulder visible across a dark cove. Small brush
    // marks merge at paddling distance, so lift their middle values.
    float reach = smoothstep(2., 9., dist);
    float warmth = (.26 + .33 * reach) * uDark;
    c = mix(c, c * vec3(.75,.63,.61) + vColor * vec3(.86,.83,.65), warmth);
    float lip = smoothstep(.62 - .17 * reach, .92, 1. - abs(dot(n, eye)));
    float sky = smoothstep(-.29, .51, n.y);
    c += vec3(.29,.40,.55) * lip * sky * (.27 + .4 * reach) * (.34 + .66 * uDark);
  }
  if (horn) {
    // Where the light is full on bone its red gives out first and leaves lemon. A painter goes to warm white there.
    float full = dot(c, vec3(.35, .4, .25));
    c = mix(c, vec3(1.02, .972, .875) * min(full, 1.05), .8 * smoothstep(.65, 1.03, full));
    #ifdef MIRROR
      // The lake sees a rack from below, on its shaded side and against the sky: pale on pale, it went out of the picture.
      c *= vec3(.7, .66, .64);
    #endif
  }
  // A dark iris still surrounds its pin of reflected sky at dawn.
  if (face && uDark > 0.) {
    float pigment = smoothstep(.045, .37, vColor.r);
    vec3 ink = c * mix(.33, .91, pigment);
    float reflected = vL.z > 0. ? .42 : .91;
    vec3 sheen = vColor * vec3(.38, .38, .44) * reflected;
    c = mix(c, ink + sheen, uDark * (1. - smoothstep(8., 18., dist)));
  }
${SOAKED}
${PAINT_LINES.mist}`);
  // In the lake's mirror the fourth channel, which nothing else reads, tells the animals from what is behind them.
  out = out.replace(PAINT_LINES.out, `#if defined(LAKE) && defined(MIRROR)\n  o0 = vec4(c, vInfo.z == ${PAINTED.BEAVER_WAKE}. ? 1. : vPush);\n#else\n${PAINT_LINES.out}\n#endif`);
  // The animal shader uses material 17 for fur. The world uses it for pond foam.
  return '#define ANIMAL\n' + out;
}

/** A pair of materials, plain and mirrored, of these shaders and uniforms (as `palette.js` makes them). */
function pair(vertexShader: string, uniforms: Record<string, THREE.IUniform>, world: Record<string, number> = {}): THREE.ShaderMaterial {
  const fragmentShader = paintedShader(inkMaterial.fragmentShader);
  const [plain, mirror] = [{}, { MIRROR: 1 }].map((defines) => new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader,
    fragmentShader,
    uniforms,
    defines: { ...defines, ...world },
    side: THREE.DoubleSide,
  }));
  plain.userData.mirror = mirror;
  mirror.userData.plain = plain;
  plain.addEventListener('dispose', () => mirror.dispose());
  return plain;
}

/** The animals' material in the game: bones in the vertex stage, the painted kinds in the colour stage. */
export function animalMaterial(bones: THREE.Texture): THREE.ShaderMaterial {
  const colour = pair(shankShader(boneShader(inkMaterial.vertexShader)), { ...GU, tBones: { value: bones }, uBedGrid: { value: new THREE.Vector3() } }, { LAKE: 1 });
  // A generic depth override would draw the whole flock at its bind-pose
  // origin. Use the live bone palette for the sun as well as the camera.
  const depth = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: colour.vertexShader, uniforms: colour.uniforms, defines: { ANIMAL_SUN: 1 },
    fragmentShader: SUN_PICTURE, side: THREE.DoubleSide, colorWrite: false, allowOverride: false,
  });
  colour.userData.posedDepth = depth;
  colour.addEventListener('dispose', () => depth.dispose());
  return colour;
}

let still: THREE.ShaderMaterial | null = null;
/** The same without bones, for an animal baked still (the viewer's): the game's material plus the painted kinds. */
export function stillAnimalMaterial(): THREE.ShaderMaterial {
  still ??= pair(inkMaterial.vertexShader, GU);
  return still;
}
