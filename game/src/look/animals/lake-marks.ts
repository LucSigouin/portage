/**
 * What is painted on the lake round an animal that wades, swims or stands beside it. The animal itself, seen again where the shallows by
 * themselves would show the bottom. A bright line where each limb meets the water, and rings running out from it one after another. The two
 * rings where a big bird springs off the lake or comes down on it. And on land the dark that a planted hoof stands in, too far off for the
 * ground to paint it itself (`uSoles`).
 *
 * It is laid over the finished lake like a wash, so the lake's own strokes show through it, and before the animals are drawn, so they stand in
 * it (`index.ts`, `laid`). The corners are the flock's own (`ripples.ts`, `flatOnLake`), and so are the rows of its parts, from which each dot
 * learns where the limbs stand. The shader is small, for it covers as much of the page as the animal does.
 */
import * as THREE from 'three';
import * as palette from '../b2/palette.js';
import { WAVES } from '../b2/waves.js';
import { JOINTS, LAKE_TONES, ON_LAKE, lakeBed } from './material.ts';
import { FLUNG, KEPT_RINGS, STRUCK } from './ripples.ts';

/** The mist over the lake, as the lake and the banks have it (`b2/palette.js`). */
const { LAKE_MIST } = palette as unknown as { LAKE_MIST?: string };

const VERTEX = /* glsl */ `
${WAVES}
${ON_LAKE}
${JOINTS}
in vec3 aColor, aBone;
in vec4 aTex;
uniform float uReflect;
// The place on the lake a dot of the page covers, with the height of the wave there. Where the sheet or the limb's picture has it, and its paint.
out vec3 vLake, vPaint;
out vec2 vSheet;
// The middle of it all, and how far it reaches, or the row the limbs begin at and how many they are. What it is, and how strong.
flat out vec4 vRoot;
flat out vec3 vKind;
// The rings its last steps left (ripples.ts, trail and KEPT_RINGS).
flat out vec4 vTrail[8];
// Which way the animal walks, and how fast (ripples.ts, trailWay).
flat out float vWalks;
${KEPT_RINGS}
void main() {
  for (int k = 0; k < 8; k++) vTrail[k] = vec4(0.);
  mat4 M = jointMatrix(int(aBone.x + .5));
  vPaint = aColor;
  vSheet = aTex.xy;
  if (aTex.z > 7.5) {
    // Under a hoof on land. Close by, the ground itself paints the dark a planted one stands in (uSoles). A step nearer to the eye than the ground, which is not quite as flat as this.
    vec3 at = M[3].xyz;
    float full = dot(M[0].xz, M[0].xz) > 0. ? 0. : M[2].w, lifted = floor(M[3].w) / 500., weight = fract(M[3].w) / .98;
    if (full > 0.) at += normalize(cross(M[1].xyz, M[2].xyz)) * M[1].w * aTex.x + M[2].xyz * aTex.y;
    vLake = at;
    vRoot = vec4(lifted, weight, mix(smoothstep(6., 13., distance(at, cameraPosition)), 1., smoothstep(.015, .08, lifted)), M[1].w);
    vKind = vec3(aTex.z, full, aTex.w * 37.);
    gl_Position = projectionMatrix * viewMatrix * vec4(at + normalize(cameraPosition - at) * (.1 + .006 * distance(at, cameraPosition)), 1.);
    return;
  }
  // Every corner in one place unless there is something to show: that draws nothing.
  vec2 spot = M[3].xz, view = spot - cameraPosition.xz;
  float away = length(view), eye = cameraPosition.y - waveSurface(spot);
  view /= max(away, .01);
  vec2 aside = vec2(-view.y, view.x);
  bool spent = aTex.z > 6.5, picture = aTex.z < 3.5;
  float push = spent || picture ? M[1].y : M[0].w, reach = M[0].x * (spent ? .6 : 1.);
  if (picture) {
    // A limb seen again: every point up it goes where the eye meets its double. For a lake drawn without its mirror.
    if (uReflect < .5 && eye > .1 && M[0].y >= 0.) {
      float knee = floor(M[1].w) * .01;
      vec2 at = spot + M[1].xz * min(position.y, knee) + vec2(M[0].w, M[2].w) * max(0., position.y - knee);
      spot = cameraPosition.xz + (at - cameraPosition.xz + aside * position.x * length(M[0].xz)) * eye / (eye + position.y);
    }
  } else if (push > 0. && reach > 0. && eye > .3 && (spent || uReflect > .5 || aTex.w > 0.)) {
    // A patch of lake: round an animal, from under its far side to where the top of it comes down as it is seen again; or where a splash opened.
    float along = spent ? away - (reach + .1 * away) * aTex.y
      : eye * mix((away + reach) / (eye + M[1].w), max(.3, away - reach) / (eye + M[1].y), .5 + .5 * aTex.y);
    spot = cameraPosition.xz + view * along + aside * aTex.x * reach;
  }
  vLake = vec3(spot, waveSurface(spot)).xzy;
  vRoot = vec4(M[3].xz, spent ? vec2(M[0].x, 0.) : vec2(aBone.x - aTex.w, aTex.w));
  vKind = vec3(aTex.z, push, aTex.w * 37.);
  vWalks = 0.;
  if (!spent && !picture) {
    vWalks = M[3].y;
    // How far round the animal its picture may lie. The patch goes on as far as the trail does.
    vKind.z = M[0].y;
    vTrail[0] = trailRing(vec2(M[0].z, M[3].w), M[3].xz);
    vTrail[1] = trailRing(vec2(M[1].x, M[1].z), M[3].xz);
    vTrail[2] = trailRing(M[2].xy, M[3].xz);
    vTrail[3] = trailRing(M[2].zw, M[3].xz);
    if (aTex.w > 4.5) {
      mat4 H = jointMatrix(int(aBone.x - aTex.w + 4.5));
      if (dot(H[0].xz, H[0].xz) == 0.) {
        vTrail[4] = trailRing(H[1].xy, M[3].xz);
        vTrail[5] = trailRing(H[1].zw, M[3].xz);
        vTrail[6] = trailRing(H[2].xy, M[3].xz);
        vTrail[7] = trailRing(H[2].zw, M[3].xz);
      }
    }
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(onLake(vLake), 1.);
}`;

const FRAGMENT = /* glsl */ `
precision highp float;
in vec3 vLake, vPaint;
in vec2 vSheet;
flat in vec4 vRoot;
flat in vec3 vKind;
flat in vec4 vTrail[8];
flat in float vWalks;
layout(location = 0) out vec4 o0;
uniform sampler2D tRefl;
uniform highp sampler2D tBones;
uniform vec3 uLight, uLightDir, uFogColor, uFoam, uWaterDeep, uWaterMid, uSkyLow, uBedGrid;
uniform float uTime, uPxK, uSc, uRain, uReflect, uFogDensity;
${palette.NOISE}
${WAVES}
${LAKE_MIST}
LAKE_BED
${LAKE_TONES}

${KEPT_RINGS}
// How strongly the lake mirrors where the eye meets it (water.js).
float lakeMirror(vec3 at) {
  return mix(.2, .91, smoothstep(.17, .89, pow(1. - max(0., normalize(cameraPosition - at).y), 2.6)));
}

// One wash over another: its colour, and how much of what is under it it hides.
void wash(inout vec4 paint, vec3 colour, float share) {
  paint = mix(paint, vec4(colour, 1.), share);
}

// One ring, a light crest and the soft dark of its trough outside it. Measured in dots of the page: how far off its middle, and half its breadth.
vec2 lakeRing(float apart, float heavy) {
  float trough = max(0., 1. - abs(apart - 1.8 * heavy) / (2.3 * heavy + .7));
  return min(1., 2. * heavy) * vec2(clamp(heavy + .5 - abs(apart), 0., 1.), trough * (1.6 - .6 * trough));
}

// A ring as a brush lays it down and no compass: a few strokes that swell in the middle and run out fine, no two as long, as broad or as
// bright, each a little in or out of the round, so that they lie over each other here and leave the lake open there. The looser the ring
// has got, the shorter they are. way: the direction out from its middle; off, radius: metres that way; grain: metres to a dot of the page
// there; heavy: half the breadth of a full stroke, in dots.
vec2 brushRing(vec2 way, float off, float radius, float grain, float heavy, float key, float loose) {
  vec2 ring = vec2(0.);
  if (heavy < .05 || abs(off - radius) > .24 * radius + 4. * heavy * grain) return ring;
  // How far round it is, in turns, near enough.
  float turn = way.y / (abs(way.x) + abs(way.y));
  turn = .25 * (way.x < 0. ? 2. - turn : turn);
  for (int row = 0; row < 2; row++) {
    float many = 2. + float(row), at = fract(turn + hash12(vec2(key, 5.1 * float(row) + 1.7))) * many;
    float a = hash12(vec2(floor(at) + 7. * float(row), key + 3.3)), b = fract(a * 17.3), c = fract(a * 91.7), d = fract(a * 433.1);
    float half_ = .5 * mix(.42, 1., b) * (1. - .56 * loose), x = (fract(at) - .5 - (.5 - half_) * (2. * c - 1.)) / half_, full = 1. - x * x;
    if (full <= 0. || d < .3 * loose) continue;
    float strays = 1. + .16 * (d - .5) + .14 * x * (a - .5) + .02 * sin(31.4 * turn + key);
    ring = max(ring, lakeRing((off - radius * strays) / grain, heavy * mix(.3, 1.4, c * c) * sqrt(full)) * vec2(mix(.26, 1., a), mix(.35, 1., d)));
  }
  return ring;
}

// The one ring of a hoof that came down: it opens fast, heavy, with the dark of its trough beside it, and runs on finer and fainter. strong: how hard the
// hoof came down; high: how many dots of the page go to a metre straight away from the eye.
float footKey(vec2 at) { return mod(dot(floor(at * 3.1), vec2(.37, .83)), 50.); }
vec2 hoofRing(vec2 way, float off, float age, float strong, float grain, float level, float high, float key) {
  float radius = ringReach(age), worn = smoothstep(0., 3., age);
  float heavy = (mix(3.2, .9, sqrt(worn)) * max(uSc, .7) + mix(.024, .007, worn) / grain) * level * smoothstep(0., .1, age) * mix(1., .5, worn);
  return brushRing(way, off, radius, grain, min(heavy, .3 * radius * high) * sqrt(strong), key, .16) * vec2(mix(1., .55, sqrt(worn)), 1.35);
}

// What a hoof does to the lake as it comes down or is drawn out: three pale rings one inside the other, wide and flat, each of a few broken strokes, plain on
// the side to the eye and faint on the far one. In two seconds they are gone, and the one ring above runs on. near: how much that side is the one to the eye.
vec2 stepRings(vec2 way, float off, float age, float strong, float grain, float level, float high, float near, float key) {
  float reach = .24 + .9 * sqrt(age);
  if (age > 1.9 || off > 1.3 * reach) return vec2(0.);
  vec2 ring = vec2(0.);
  float heavy = min((1.5 * max(uSc, .7) + .007 / grain) * mix(.55, 1., level), .2 * reach * high) * smoothstep(0., .3, strong) * (1. - smoothstep(.45, 1.9, age)) * mix(.4, 1., near);
  for (int k = 0; k < 3; k++) {
    float late = age - .1 * float(k);
    ring = max(ring, brushRing(way, off, reach * (1. - .33 * float(k)), grain, heavy * (1. - .24 * float(k)) * smoothstep(0., .12, late), key + 3.7 * float(k), .2));
  }
  // The outer one shows best where it comes toward the eye: one long stroke more, thick here and thin there.
  float front = near * smoothstep(.22, .6, vnoise(way * 1.9 + vec2(key * 1.3, 4.7)));
  ring = max(ring, lakeRing((off - reach * (1. + .03 * sin(3. * way.x + key))) / grain, .8 * heavy * front));
  return vec2(min(1., 1.35 * ring.x) * mix(.5, 1., near), ring.y);
}

// Rings run out from a limb one after another: broad at the sides, fine where they are seen edge on, and never less than a line, however far off.
// off: metres from its hide, that way out from its middle; grain: metres to a dot of the page there. Last, the dark the limb stands in.
// level: how nearly the ring runs level across the page there, 0 at its two ends to 1; deep: metres to a dot of the page straight away from the eye.
// ran: how long they have been running, in lives of a ring.
vec3 limbRings(vec2 way, float off, float reach, float grain, float push, float key, float level, float deep, float ran) {
  if (off > reach || off < -.02) return vec3(0.);
  float pen = .8 * max(uSc, .7);
  // The bright line where the lake laps the hide: here a lip, there a hair. Where the lake climbs the hide the light goes up with it (material.ts).
  float lap = lakeLap(vLake.xz), heavy = (1.5 * pen + .011 / grain) * (1. - .8 * smoothstep(.1, .5, lap)) * smoothstep(.2, .5, vnoise(way * 1.7 + vec2(key * 40., uTime * .35)));
  vec2 ring = lakeRing(off / grain - heavy, heavy) * vec2(.9, 1.);
  for (int k = 0; k < 3; k++) {
    float clock = ran + float(k) / 3., age = fract(clock), turn = 3. * floor(clock) + float(k);
    float load = smoothstep(0., .22, vnoise(way * 1.9 + vec2(5.3, 2.9) * turn) - .36 + .2 * min(push, 1.6)) * smoothstep(0., .12, age) * pow(1. - age, .6);
    // Where they lie closer than the eye can part them, only the outer one is drawn.
    load *= mix(smoothstep(1.5, 3.5, reach / 3. / grain), 1., smoothstep(.4, .6, age));
    // The lake carries each a little off to one side as it grows, so no two share a middle.
    float side = 6.283 * hash12(vec2(turn, key)), radius = reach * (.06 + .94 * age) * (1. + .12 * dot(way, vec2(sin(side), cos(side))));
    ring = max(ring, brushRing(way, off, radius, grain, min((2.1 * pen + .02 / grain) * level, .4 * radius / deep) * load, turn + 31. * key, .85 * age));
  }
  return vec3(ring, 1. - smoothstep(0., .4 * reach, off));
}

// Where the lake lies against the hide of a leg that stands in it: a calm dark line all round, a thin light one outside that, nowhere broken but here
// stronger and there fainter, and two slow rings. calm: 1 for one that stands, less as the leg works. Light, dark, and the dark close about it.
// near: how much this side of the leg is the one to the eye, 0 to 1: there the lake shows a lit lip.
vec3 legStands(vec2 way, float off, float reach, float grain, float key, float level, float deep, float ran, float calm, float near) {
  if (off > reach) return vec3(0.);
  float pen = .8 * max(uSc, .7), turn_ = atan(way.y, way.x) / 6.283 + .02 * uTime * (hash12(vec2(key, 2.9)) - .5);
  // The light the lake catches at the hide: three short arcs, no two as long or as far out, open lake between them, and no dark beyond them.
  float at = fract(turn_ + key) * 3., own = hash12(vec2(floor(at), key + 6.1)), x = (fract(at) - .5) / mix(.16, .4, own);
  vec2 ring = vec2(0.);
  if (abs(x) < 1.) ring.x = mix(.75, 1., own) * lakeRing((off - .014 - pen * grain - .03 * fract(own * 7.3) - .012 * x) / grain, (1.1 * pen + .006 / grain) * sqrt(1. - x * x)).x;
  if (near > 0.) {
    float swells = vnoise(vec2(turn_ * 9., key * 31. + uTime * .2));
    ring = max(ring, vec2(.62, .9) * lakeRing((off - .045 - .03 * swells) / grain, (1.2 * pen + .01 / grain) * sqrt(near) * smoothstep(.3, .62, swells)));
  }
  for (int k = 0; k < 3; k++) {
    float clock = .55 * ran + float(k) / 3., age = fract(clock), turn = 3. * floor(clock) + float(k), side = 6.283 * hash12(vec2(turn, key));
    float load = smoothstep(0., .2, age) * pow(1. - age, .7) * calm, radius = reach * (.08 + .92 * age) * (1. + .1 * dot(way, vec2(sin(side), cos(side))));
    ring = max(ring, vec2(1., .72) * brushRing(way, off, radius, grain, min((2.1 * pen + .02 / grain) * level, .35 * radius / deep) * load, turn + 31. * key, .62));
  }
  // The dark keeps to the leg and runs out into the lake: nowhere does it end in an edge.
  return vec3(ring, 1.08 * exp(-max(0., off) / (.1 + .08 * vnoise(way * 1.3 + vec2(key * 40., uTime * .12)))));
}

// What a leg does to the lake as it is pushed through it: one heavy wave close before it that runs back along either side into two arms, and behind
// it, between those, the dark trough it leaves, that closes to a point. ahead: how far before its middle a dot lies, beside: how far to its right,
// metres; girth: half as broad as the limb; bow: how hard it is pushed. dots: the dots of the page to a metre along a line across the arm there,
// before and beside it. Light, and dark; last, the trough.
vec3 legWake(float ahead, float beside, float off, float girth, float reach, vec2 across, vec2 along, float grain, float down, float key, float bow) {
  float pen = .8 * max(uSc, .7), hand = beside < 0. ? -1. : 1., back = -ahead, out_ = abs(beside), gone = back / reach;
  vec2 wake = vec2(0.);
  float front = smoothstep(-.35, .7, ahead / max(length(vec2(ahead, beside)), .001));
  if (front > 0. && off < .6) {
    vec2 way = normalize(across * beside + along * ahead + 1e-5);
    float step_ = grain * length(vec2(way.x, way.y / down)), heap = .08 + .06 * bow;
    // The swell it pushes is no more than a line of light along its crest, thin and broken, and the soft dark before and behind it.
    float torn = smoothstep(.26, .5, vnoise(way * 2.6 + vec2(key * 37., uTime * .5)));
    wake = lakeRing((off - heap) / step_, min(1.7 * pen + .009 / step_, .5 * heap / step_ + .5) * sqrt(front) * bow * torn) * vec2(.9, 1.);
    wake.y = max(wake.y, 1.1 * bow * front * smoothstep(.1, 0., abs(off - heap - .06)));
    // Two finer ones run on ahead of it.
    for (int k = 1; k < 3; k++) wake = max(wake, lakeRing((off - heap - .13 * float(k) - .012 * sin(way.x * 7. + uTime * 1.6 + float(k))) / step_, (1.5 * pen + .008 / step_) * front * bow * torn / float(k)) * vec2(.7, 1.5));
  }
  if (gone > -.1 && gone < 1.) {
    vec2 lean = normalize(across * hand * .93 + along * .37);
    float step_ = grain * length(vec2(lean.x, lean.y / down)), line = girth + .07 + .05 * bow + .42 * max(0., back) * (1. - .3 * max(0., gone)) + .012 * sin(back * 6. - uTime * 2.2 + key * 31. + hand);
    wake = max(wake, lakeRing(.93 * (out_ - line) / step_, (1.9 * pen + .011 / step_) * mix(.2, 1., smoothstep(.1, .6, abs(lean.y))) * bow * smoothstep(-.1, .06, gone) * pow(1. - max(0., gone), 1.2)) * vec2(mix(1., .55, max(0., gone)), 1.6));
  }
  float tail = max(0., back) / reach, narrow = (girth + .07) * (1. - tail);
  float trough = back > -girth && tail < 1. ? smoothstep(0., .4, 1. - out_ / max(narrow, .001)) * (1. - tail * tail) * smoothstep(-girth, girth * .4, back) : 0.;
  return vec3(wake, bow * trough);
}

// A leg goes on into the lake: seen through the top of it, dark, wavering and soon lost. Where the eye looks through the lake here it meets the leg so far
// under the surface, below: the lake lays it out toward the eye, the longer the flatter that looks, and the picture is as long as the leg is deep. half_: half
// as broad as the leg is across that line. lies: how far beside the middle of the leg, where it is that deep. How plainly it shows.
float legUnder(float below, float lies, float half_, float grain, float key, float reach) {
  if (below < 0. || below > reach || half_ < .001 || reach < .01) return 0.;
  float gone = below / reach, sways = vnoise(vec2(below * 17. - uTime * .3, key * 57.)) - .5 + .6 * (vnoise(vec2(below * 41. - uTime * .45, key * 91.)) - .5);
  float broad = half_ * (1. - .3 * smoothstep(0., .7, gone)), soft = grain * .7 + half_ * (.06 + .5 * gone);
  float inside = smoothstep(soft, -soft, abs(lies + sways * half_ * 1.3 * smoothstep(0., .35, gone)) - broad);
  // It breaks into level strokes on the way down, with more and more of the lake between them.
  float strokes = vnoise(vec2(below * 46. - uTime * .35, key * 23. + 1.2 * lies / half_));
  return inside * smoothstep(.01, .12, reach) * (1. - smoothstep(.28, 1., gone)) * mix(1., smoothstep(.22, .55, strokes + .5 * (1. - gone)), smoothstep(.2, .7, gone));
}

// Where drops fall off a muzzle or a hoof: little rings, each in its own spot and at its own moment. grain: metres to a dot of the page, along it and away.
float dripRings(vec2 at, float key, vec2 aside, vec2 sight, vec2 grain) {
  vec2 cell = floor(at / .19);
  float own = hash12(cell + 40. * key), clock = uTime * (.8 + .5 * own) + 7. * own, age = fract(clock), pick = hash12(cell + floor(clock) * 3.1 + key);
  if (pick < .62) return 0.;
  vec2 from = at - (cell + .5 + .36 * (vec2(fract(pick * 41.), fract(pick * 97.)) - .5)) * .19;
  float off = length(from), step_ = length(vec2(dot(from, aside) * grain.x, dot(from, sight) * grain.y)) / max(off, .001);
  return lakeRing((off - .012 - .055 * age) / step_, .9 * max(uSc, .7) + .004 / step_).x * smoothstep(0., .12, age) * (1. - age * age);
}

void main() {
  if (vKind.x > 7.5) {
    // Darkest close about the hoof, and a dry brush at the rim of it.
    float grit = vnoise(vLake.xz * 23. + vKind.z), off = length(vSheet) + .22 * (grit - .5), far = distance(vLake, cameraPosition);
    // Off the ground it draws in to the hoof and then spreads and pales, with no dark heart left, as the hoof goes up.
    float lifted = vRoot.x, rises = smoothstep(.0, .26, lifted), leaves = smoothstep(.01, .06, lifted);
    float laid = 1. - smoothstep(mix(.12, 0., leaves), mix(1., mix(.8, 1.04, rises), leaves), off);
    laid *= mix(1., laid, leaves * rises);
    vec4 shade = vec4(0.);
    wash(shade, vec3(.11, .12, .15) * uLight, laid * mix(.42 + .3 * laid, mix(.86, .5, rises), leaves) * vRoot.z);
    if (vRoot.y > .01) {
      // What it bears it presses in: a tight dark line round the sole, never whole, and outside that, on soft ground, the lip it has pushed up,
      // light here and dark there, with a few crumbs beyond.
      vec2 at = vSheet * vRoot.w * vec2(1., 1.29);
      float round_ = length(at / vec2(.066, .096)), fine_ = far * uPxK / .08, broken = vnoise(vLake.xz * 41. + 3.), soft = 1. - smoothstep(.7, 1.6, vLake.y);
      // On the wet bank it goes in deeper: darker, and wider by a finger.
      float muddy = 1. - smoothstep(.15, .6, vLake.y), rim = 1.42 + .14 * muddy + .16 * broken;
      wash(shade, vec3(.09, .085, .1) * uLight, vRoot.y * (.5 + .16 * muddy) * (1. - smoothstep(rim, 2.5 + .5 * muddy + .5 * broken, round_)));
      wash(shade, vec3(.075, .066, .072) * uLight, vRoot.y * .92 * (1. - smoothstep(rim, rim + .16 + fine_, round_)));
      // The lip is one broad stroke, light, that runs out on either side.
      float lip = smoothstep(rim + .22, rim + .4, round_) * (1. - smoothstep(rim + .6, rim + .8 + .3 * broken + fine_, round_)) * smoothstep(.42, .62, vnoise(vLake.xz * 7. + 5.)) * soft * vRoot.y;
      wash(shade, vec3(.86, .74, .55) * uLight, .6 * lip);
      float crumb = step(.8, hash12(floor(vLake.xz / .035))) * smoothstep(1.9, 2.3, round_) * (1. - smoothstep(2.6, 3.4, round_)) * soft * vRoot.y * (1. - smoothstep(.012, .02, far * uPxK));
      wash(shade, vec3(.24, .18, .14) * uLight, .7 * crumb);
    }
    if (shade.a <= .004) discard;
    float haze = mix(1. - exp(-far * uFogDensity * 1.25), 1., horizonMist(far));
    o0 = shade * vKind.y * (1. - haze);
    return;
  }
  float dist = distance(vLake, cameraPosition), down = max(.02, (cameraPosition.y - vLake.y) / dist), grain = dist * uPxK;
  vec2 sight = normalize(vLake.xz - cameraPosition.xz), aside = vec2(-sight.y, sight.x), out_ = vLake.xz - vRoot.xy;
  vec4 paint = vec4(0.);
  vec2 ring = vec2(0.);
  float mirrored = 0., pool = 0., shove = 0., left = 0., trough = 0.;
  // The nearest leg seen through the lake: how plainly, how far under, and whether it is a thin one.
  vec3 under = vec3(0.);
  float boil = 0.;
  if (vKind.x > 6.5) {
    // Where a big bird went in or came up: rings, which open together, never whole, and break up into shorter and shorter strokes. Drops fall between them.
    float off = length(out_), wide = grain * length(vec2(dot(out_, aside), dot(out_, sight) / down)) / max(off, .001);
    vec2 way = out_ / max(off, .001);
    float full = smoothstep(0., .3, vKind.y) * mix(.4, 1., smoothstep(0., .5, abs(dot(way, sight))));
    for (int k = 0; k < 3; k++) {
      float key = 11. * float(k) + 3. + vKind.z, swing = 2.4 * key;
      float radius = vRoot.z * (.2 + .15 * float(k)) * (1. + .15 * dot(way, vec2(sin(swing), cos(swing))));
      ring = max(ring, brushRing(way, off, radius, wide, min((1.3 * max(uSc, .7) + .012 / wide) * full, .3 * radius * down / grain), key, mix(1., .42, vKind.y)));
    }
    vec2 cell = out_ / .17, own = floor(cell);
    float fell = hash12(own + 5.), size = .1 + .22 * fract(fell * 13.7);
    float dab = 1. - length(fract(cell) - .5 - (.5 - size) * (2. * fract(fell * vec2(31.1, 57.7)) - 1.)) / size;
    ring.x = max(ring.x, smoothstep(0., .6, dab) * step(.7, fell) * smoothstep(.12, .3, off / vRoot.z) * (1. - smoothstep(.45, .62, off / vRoot.z)) * smoothstep(.2, .7, vKind.y));
  } else if (vKind.x < 3.5) {
    // Bars laid across the limb, some long and some short, moving off from it. Where it leaves the water they run together, and a
    // ripple only cuts in here and there from one side. On the way out they draw apart, slide sideways and thin to dashes.
    float far = clamp(vSheet.y / 9., 0., 1.), v = vSheet.y + 1.3 * vnoise(vec2(vSheet.y * .7, vKind.z)) - uTime * .4;
    float bar = floor(v), pull = hash12(vec2(bar, vKind.z)) - .5, load = hash12(vec2(bar, vKind.z + 7.)), loose = smoothstep(.12, .85, far);
    float sway = (vnoise(vec2(vSheet.y * .5 - uTime * .3, vKind.z + 11.)) - .5) * (.35 + .7 * far);
    float x = (vSheet.x - sway - pull * (.1 + .7 * loose)) / (1. + .22 * (load - .5) + .16 * loose);
    float cut = max(0., pull > 0. ? x : -x), lens = 1. - mix(cut * cut * step(.35, load), x * x, loose);
    float inside = min(.5 * mix(2.4, .34, smoothstep(0., .62, far)) * (.7 + .6 * load) * lens - abs(fract(v) - .5), 2.2 * (1. - abs(x)));
    // The last of them thin out to nothing, each at its own distance.
    float last = .5 + .45 * hash12(vec2(bar, vKind.z + 19.));
    inside -= .6 * smoothstep(last, last + .2, far);
    vec3 limb = vPaint * uLight * (.86 + .62 * x * dot(uLightDir.xz, aside)) * (1. + .22 * (load - .5) * (.3 + far)) * (.62 + .38 * smoothstep(0., .5, vSheet.y));
    float soft = fwidth(inside) + .001;
    wash(paint, limb, smoothstep(-soft, soft, inside) * mix(.84, .4, smoothstep(.2, 3.4, vSheet.y)) * (.86 - .55 * far * far));
  } else {
    // The trail: the ring of each hoof runs on, wider, finer and fainter, round where it stood.
    for (int k = 0; k < 8; k++) {
      vec4 old = vTrail[k];
      float strong = fract(old.w) / .98;
      if (strong <= .01) continue;
      vec2 from = out_ - old.xy;
      float off = length(from), radius = ringReach(old.z), left_ = ringLeft(old);
      if (off > max(1.5 * radius, 2.)) continue;
      vec2 way = from / max(off, .001), spot = floor(mod((vRoot.xy + old.xy) * 100. + .5, 4096.));
      float slack = grain * length(vec2(dot(way, aside), dot(way, sight) / down)), level = mix(.3, 1., smoothstep(.1, .7, abs(dot(way, sight))));
      float near = smoothstep(-.3, .7, -dot(way, sight)), key_ = footKey(vRoot.xy + old.xy);
      // Of the hoof that came down there, and then of the same hoof as it was drawn out.
      if (left_ < 0. || old.z - left_ > .01) ring = max(ring, stepRings(way, off, old.z, strong, slack, level, down / grain, near, key_));
      ring = max(ring, hoofRing(way, off, old.z, strong * smoothstep(1., 2., left_ < 0. ? old.z : left_), slack, level, down / grain, key_));
      if (left_ < 0. || left_ > 2.) continue;
      // Where a hoof came up the lake closes over the place, dark in the middle at first, and is smooth again in a second or two.
      float lasts = strong * smoothstep(0., .14, left_) * (1. - smoothstep(.7, 1.9, left_));
      // A ring of its own runs out from there, and inside it the lake boils up: a smooth pale swelling that spreads, uneven at its rim, with the dark of the
      // lake drawn in round it.
      ring = max(ring, stepRings(way, off, left_, strong, slack, level, down / grain, near, 7. + key_));
      if (off < 1. && lasts > .01) {
        float swell = (.2 + .3 * sqrt(left_)) * (.8 + .4 * vnoise(way * 1.6 + spot * .37 + vec2(.35 * left_, 0.))), rim = (off - swell) / slack;
        boil = max(boil, lasts * smoothstep(1., -1., rim) * mix(.35, 1., smoothstep(.15, .9, off / swell)));
        ring = max(ring, lakeRing(rim, (1.1 * max(uSc, .7) + .008 / slack) * lasts * smoothstep(.3, .6, vnoise(way * 2.3 + spot * .11))) * vec2(.72, 1.5));
      }
      if (off < .5 && lasts > .01) {
        trough = max(trough, lasts * (1. - smoothstep(.02, .16, off)) * (1. - smoothstep(.3, 1., left_)));
      }
      // And a small ring where each drop that trailed from it falls.
      if (k < 4 && off < 2. && left_ > .1) {
        float key = ringKey(spot);
        vec2 walks = trailWay(vWalks);
        for (int one = 0; one < (dot(walks, walks) > .04 ? ${FLUNG} : 4); one++) {
          vec4 leaves = dropLeaves(key, float(one), walks);
          float falls = dropFalls(dropRises(key, float(one)), leaves.z), since = left_ - leaves.w - falls;
          if (since < 0. || since > .8) continue;
          vec2 at = from - leaves.xy - .8 * walks * falls;
          float far_ = length(at), step_ = grain * length(vec2(dot(at, aside), dot(at, sight) / down)) / max(far_, .001);
          ring = max(ring, lakeRing((far_ - .03 - .17 * sqrt(since)) / step_, (.95 * max(uSc, .7) + .003 / step_) * (1. - since / .8) * smoothstep(.04, .3, strong)) * vec2(.7, 1.3));
        }
      }
    }
    for (int i = 0; i < int(vRoot.w + .5); i++) {
      // Each limb's set has a row of its own: which way it faces and how wide the set is, and where it stands. In between, half the girth of the limb (ripples.ts, lay).
      int row = int(vRoot.z + .5) + i;
      vec4 facing = texelFetch(tBones, ivec2(0, row), 0), stands = texelFetch(tBones, ivec2(3, row), 0);
      float wide = length(facing.xz);
      if (wide < .001) continue;
      vec2 from = vLake.xz - stands.xz, way = from / max(length(from), .001);
      // Nothing a limb does to the lake reaches farther than this.
      if (length(from) > max(4.5, .25 * dist + 1.)) continue;
      float level = mix(.4, 1., smoothstep(0., .5, abs(dot(way, sight)))), push = texelFetch(tBones, ivec2(1, row), 0).y;
      float slack = grain * length(vec2(dot(way, aside), dot(way, sight) / down));
      // A hoof has just come up out of it here: the trail has its ring.
      if (facing.y < 0.) continue;
      vec2 beam = facing.xz / wide, fore = vec2(beam.y, -beam.x);
      if (i < 4) {
        // Its girth across the line of sight, and along it.
        vec4 down_ = texelFetch(tBones, ivec2(1, row), 0);
        vec2 slant = down_.xz;
        float half_ = length(vec2(dot(aside, beam) * facing.y, dot(aside, fore) * stands.y)), thick = length(vec2(dot(sight, beam) * facing.y, dot(sight, fore) * stands.y));
        float slope = (cameraPosition.y - vLake.y) / max(.01, distance(cameraPosition.xz, vLake.xz)), below = (-dot(from, sight) - .8 * thick) * slope;
        bool slim = max(facing.y, stands.y) < .05;
        float shows = legUnder(below, dot(from + slant * below, aside), max(half_, slim ? .8 * grain : 0.), grain, .13 + .17 * float(i), min(slim ? .2 : .42, fract(down_.w) / .98));
        if (shows > under.x) under = vec3(shows, below, slim ? 1. : 0.);
      }
      float side = 1. / length(vec2(dot(way, beam), dot(way, fore)) / max(vec2(facing.y, stands.y), .001)), off = length(from) - side;
      bool thin = max(facing.y, stands.y) < .05;
      float key = .13 + .17 * float(i), walks = thin ? 0. : smoothstep(.62, 1.35, push), ran = uTime * (thin ? .2 : i == 4 ? .34 : .23) + key * 9.;
      float reach = thin ? wide * .24 * (1. + .8 * smoothstep(.6, 1.2, push)) : 2.4 * wide / (1. + .75 * wide);
      vec3 round_;
      if (thin || i > 3) round_ = limbRings(way, off, reach, slack, push, key, level, grain / down, ran);
      else {
        round_ = legStands(way, off, reach, slack, key, level, grain / down, ran, smoothstep(0., .4, wide) * (1. - .85 * walks), smoothstep(.1, .9, -dot(way, sight)) * (1. - walks));
        float bow = fract(stands.w) / .98;
        if (bow > .01 && off < 1.8 * reach) {
          vec2 goes = texelFetch(tBones, ivec2(2, row), 0).xz;
          goes = dot(goes, goes) > 1e-5 ? normalize(goes) : fore;
          vec2 over = vec2(-goes.y, goes.x);
          vec3 wake = legWake(dot(from, goes), dot(from, over), off, side, 1.1 * reach, vec2(dot(over, aside), dot(over, sight)), vec2(dot(goes, aside), dot(goes, sight)), grain, down, key, sqrt(bow));
          round_.xy = max(round_.xy, wake.xy);
          trough = max(trough, wake.z);
        }
        // The hoof that has just come down: the lake is pressed down round it, and its ring opens from there.
        vec4 struck = texelFetch(tBones, ivec2(2, row), 0);
        float hit = floor(struck.y) / 63., age = fract(struck.y) / .98 * ${STRUCK.toFixed(2)};
        if (hit > .01) {
          vec2 there = from - struck.xz;
          float out2 = length(there);
          vec2 way2 = there / max(out2, .001);
          float slack2 = grain * length(vec2(dot(way2, aside), dot(way2, sight) / down)), level2 = mix(.3, 1., smoothstep(.1, .7, abs(dot(way2, sight))));
          round_.xy = max(round_.xy, stepRings(way2, out2, age, hit, slack2, level2, down / grain, smoothstep(-.3, .7, -dot(way2, sight)), footKey(stands.xz + struck.xz)));
          trough = max(trough, hit * smoothstep(0., .06, age) * (1. - smoothstep(.12, .5, age)) * (1. - smoothstep(.5, 1., out2 / ringReach(age))));
        }
      }
      if (i == 4 && off > .0 && off < .5) round_.x = max(round_.x, dripRings(from, key, aside, sight, vec2(grain, grain / down)) * (1. - smoothstep(.25, .5, off)));
      ring = max(ring, round_.xy);
      // The rings carry what the lake shows to one side and the other, a band to each: hard by the limb, then less and less. The flatter the
      // eye looks over the lake, the farther before the limb its picture lies, and so must they reach.
      float swayed = max(2.6, .25 * dist), beyond = abs(dot(from, aside));
      if (!thin && off < swayed && beyond < .85) {
        float band = 3. * ((off / reach - .06) / .94 - ran), swing = sin(3.1416 * band);
        shove += swing / sqrt(swing * swing + .1) * mix(.4, 1., hash12(vec2(floor(band), key))) * min(1., 2.2 * wide) * (1. + .2 * walks) * smoothstep(-.02, .05, off) * (1. - smoothstep(.2 * swayed, swayed, off)) * (1. - smoothstep(.3, .85, beyond)) * smoothstep(.8, 5., reach / 3. * down / grain);
      }
      pool = max(pool, round_.z);
    }
    if (uReflect > .5 && abs(dot(out_, aside)) < vKind.z) {
      // The ripples drag the animal's picture aside, and it ends in the level hairs of a dry brush, four dots high whatever the distance.
      vec2 ray = vLake.xz - cameraPosition.xz, size = vec2(textureSize(tRefl, 0));
      vec2 dot_ = vec2(atan(ray.y, ray.x), (cameraPosition.y - vLake.y) / length(ray)) / uPxK;
      vec4 fold = vnoise4(vec2(dot_.x * .016, dot_.y * .05 - uTime * .3));
      float quick = vnoise(vec2(dot_.x * .03 + 7., dot_.y * .21 - uTime * .7)), level = floor(dot_.y * .25 + .6 * fold.r - uTime * .8);
      vec2 page = gl_FragCoord.xy / (1080. * uSc) + vec2(1.3 * (fold.r - .5) + .9 * (quick - .5), .5 * (fold.g - .5)) * .016 / (1. + dist * .045);
      float whole = 1.;
      if (abs(shove) > .01) {
        // What the ripples have pushed away leaves open lake behind.
        whole = textureLod(tRefl, page * vec2(size.y / size.x, 1.), 0.).a;
        page.x += .16 * clamp(shove, -1.4, 1.4) / grain / (1080. * uSc);
      }
      page.x *= size.y / size.x;
      // The fourth channel of the lake's mirror says where in it an animal is (material.ts).
      vec4 seen = textureLod(tRefl, page, 0.);
      float hair = mix(.3, .8, vnoise(vec2(dot_.x * .055 + 31. * hash12(vec2(level, 17.)), level * 7.3)));
      mirrored = smoothstep(hair - .14, hair + .14, 1. - seen.a) * min(1., vKind.y) * (1. - smoothstep(29., 35., dist));
      left = max(0., 1. - whole - mirrored) * min(1., vKind.y) * (1. - smoothstep(29., 35., dist));
      if (mirrored > 0.) {
        // Along its outline the sky behind it is mixed in: take the colour from the animal's own side.
        ivec2 corner = ivec2(floor(page * size - .5));
        for (int i = 0; i < 4 && seen.a > .02; i++) {
          vec4 one = texelFetch(tRefl, clamp(corner + ivec2(i & 1, i >> 1), ivec2(0), ivec2(size) - 1), 0);
          if (one.a < seen.a) seen = one;
        }
        paint = vec4(seen.rgb, fold.b);
      }
    }
  }
  if (max(max(ring.x, ring.y), max(max(max(mirrored, under.x), max(pool, boil)), max(max(left, trough), paint.a))) < .01) discard;
  float depth = lakeDepth(vLake.xz, vLake.y);
  if (depth < .01) discard;
  if (mirrored > 0.) {
    // Over a shoal the lake gives back the bottom and hardly any of what stands over it. A painter lays the animal in all the same. Deep water
    // shows it by itself, and there this is left out. Ripples carry the lake across it in a few broad bands, and rain dulls it as it dulls the lake.
    float clear = lakeTone(depth).a, mirror = lakeMirror(vLake), own = clear * mirror;
    float laid = smoothstep(0., .03, depth) * (1. - smoothstep(.45, .85, clear));
    float drawn = max(.56, .92 * mirror) * mix(1., .62, smoothstep(.52, .8, paint.a)) * (1. - .4 * min(uRain / .6, 1.));
    vec3 seen = paint.rgb;
    paint = vec4(0.);
    wash(paint, seen, mirrored * laid * max(0., drawn - own) / (1. - own));
  }
  wash(paint, lakeTone(depth).rgb, .6 * left);
  // The dark a limb stands in, close about it, and the light and dark of the rings over that.
  wash(paint, uWaterDeep * .5, .6 * min(1.4, pool * pool));
  if (boil > .01) wash(paint, mix(lakeTone(depth).rgb, uSkyLow * uLight, .55) * 1.08, .8 * boil);
  wash(paint, uWaterDeep * .5, .74 * trough);
  if (under.x > 0.) {
    // Wet hide, or a wader's shin, with more and more of the lake over it. It ends where the bottom is.
    vec3 lake = lakeTone(depth).rgb, limb = (under.z > .5 ? vec3(.42, .33, .22) : vec3(.12, .085, .072)) * uLight;
    wash(paint, mix(limb, lake * .5, .16 + .54 * smoothstep(0., .34, under.y)), (under.z > .5 ? .6 : .93) * under.x * (1. - smoothstep(.8, 1.15, under.y / depth)));
  }
  wash(paint, uWaterDeep * .72, .56 * ring.y);
  wash(paint, uFoam, .94 * ring.x);
  float fog = 1. - exp(-dist * uFogDensity * 1.25);
  fog = mix(mix(fog, 1., lowMist(vLake, dist)), 1., horizonMist(dist));
  o0 = vec4(mix(paint.rgb, uFogColor * paint.a, fog), paint.a);
}`;

/** The wash the marks on the lake are laid in, over the lake. `bones`: the rows of the flock's parts. The lake lends its mirror later (`index.ts`, `borrowMirror`). */
export function lakeMarks(bones: THREE.Texture): THREE.ShaderMaterial {
  if (!LAKE_MIST) throw new Error('animals: the look no longer has LAKE_MIST: look at lake-marks.ts');
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT.replace('LAKE_BED', lakeBed()),
    uniforms: { ...palette.GU, tBones: { value: bones }, tRefl: { value: null }, uReflect: { value: 0 }, uBedGrid: { value: new THREE.Vector3() } },
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}
