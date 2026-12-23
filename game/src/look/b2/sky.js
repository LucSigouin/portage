// Ink & Wash — sky, far ridges and light. Overcast, misty morning.
// The ridges are painted into the dome as stacked washes that dissolve into mist at the waterline.
import * as THREE from 'three';
import { GU, NOISE, glsl } from './palette.js';


const FRAG = /* glsl */ `
precision highp float;
in vec3 vDir;
layout(location = 0) out vec4 oColor;
uniform float uTime;
uniform int uPass;
uniform float uDark, uFogDensity, uOvercast, uSunGlow, uStars, uStorm, uVeil;
uniform vec4 uAhead;
uniform vec3 uAheadColor;
uniform float uAheadRain, uBreeze;
uniform vec3 uFogColor, uSkyTop, uSkyLow, uCloud, uCloudLight, uSunColor, uSunDir, uFarTint;
${NOISE}
const float TAU = 6.28318530718;
float washCloud(vec2 p){ return smoothstep(.45, .55, vnoise(p)); }

// The horizon is a loop. Each octave must contain an integer number of cells around
// it, including the small displacement of the wet edges. Interpolate the last cell
// back to the first, using the same cubic curve as the noise texture uses elsewhere.
float wrapCell(float x, float cells) {
  float halfWidth = floor(cells * .5);
  return mod(x + halfWidth, cells) - halfWidth;
}
vec4 skyNoise(vec2 p, float cells) {
  p.x = wrapCell(p.x, cells);
  float last = ceil(cells * .5) - 1.;
  if (p.x < last) return vnoise4(p);
  return mix(vnoise4(vec2(last, p.y)), vnoise4(vec2(-floor(cells * .5), p.y)), smoothstep(last, last + 1., p.x));
}
float skyWash(vec2 p, float cells) {
  float weight = .5, sum = 0.;
  for (int i = 0; i < 3; i++) {
    sum += weight * skyNoise(p, cells).r;
    float nextCells = round(cells * 2.03);
    p = p * vec2(nextCells / cells, 2.03) + 17.3;
    cells = nextCells;
    weight *= .5;
  }
  return sum / .875;
}

// one wash of forested hills: returns its top edge (in elevation) at this azimuth
float ridge(float az, vec2 circ, float f, float base, float amp, float trees, float treeH, float seed){
  float h = base + amp * (fbm(circ * f + seed) - .44);
  h += amp * .24 * (fbm(circ * f * 4.5 + seed * 9.) - .45);
  float j = vnoise(circ * 31. + seed);
  float x = az * trees / TAU + j * .75 + vnoise(circ * 125. + seed * 2.) * 1.1;
  float tr = abs(fract(x) - .5) * 2.;
  float big = vnoise(vec2(wrapCell(floor(x + .5), trees) * 3.7, seed));
  // spires, not a saw: each tree a narrow point with its own height
  return h + treeH * pow(tr, 1.6) * (.12 + 1.28 * big*big);
}


// Two pressure-tapered pen marks for a bird seen high over the far bank.
float wings(vec2 p,float span,float tilt,float beat,float aa){
  p.y -= p.x * tilt;
  vec2 f=p/span;
  float side=abs(f.x);
  float line = side*(.57+.32*sin(beat))-.41*side*side;
  float width=.128-.112*smoothstep(.17,1.,side);
  return (1.-smoothstep(width-aa/span,width+aa/span,abs(f.y-line)))*(1.-smoothstep(.78,1.08,side));
}
void main(){
  // ink buffer: sky is id 1
  if (uPass == 1) { oColor = vec4(.5, .5, 0., 1.); return; }
  vec3 d = normalize(vDir);
  float el = d.y;
  if (el < -.004) { oColor = vec4(uFogColor, 1.); return; }   // under the horizon there is only mist
  float az = atan(d.x, d.z);
  float turn = az / TAU;
  vec2 circ = vec2(cos(az), sin(az));

  vec3 c = mix(uSkyLow, uSkyTop, smoothstep(.0, .315, el));

  // cloud washes with a wet edge
  vec2 cp = d.xz / (abs(d.y) + .32);
  float cl = fbm(cp * 1.25 + vec2(uTime * .006, 3.));
  float ce = .5 - .3 * uOvercast;                        // weather closes the cloud in
  float cm = smoothstep(ce, ce + .03, cl) * smoothstep(.05, .28, el);
  c = mix(c, uCloud, cm * (.5 + .35 * uOvercast));
  c *= 1. - .05 * (smoothstep(ce, ce + .03, cl) - smoothstep(ce + .03, ce + .1, cl)) * smoothstep(.05, .28, el);
  float cl2 = fbm(cp * 2.6 + vec2(-uTime * .004, 11.));
  c = mix(c, uCloudLight, smoothstep(.6, .63, cl2) * .35 * smoothstep(.03, .2, el) * (1. - uOvercast));

  // Layered wet strokes catching light on their lower edges.
  float clear = (1. - uOvercast) * (1. - uDark);
  const float strokes = 30.;
  vec2 sheet = vec2(turn * strokes, el * 13. + cl2 * .35) + .165 * skyNoise(vec2(turn * 132., el * 32.), 132.).xy;
  float cloudShape = skyWash(sheet + vec2(uTime * .002, 12.), strokes) + .12 * cl2
    + .13 * skyWash(sheet * 4.9, strokes * 4.9) + .044 * skyWash(sheet * 13.3, strokes * 13.3);
  float edge = smoothstep(.57,.605,cloudShape);
  float bankLight = smoothstep(.065,.145,el) * (1. - smoothstep(.78,.97,el)) * clear;
  c = mix(c, mix(uCloudLight,vec3(1.,.824,.659),.35 * clear), edge * .59 * bankLight);
  c = mix(c, mix(uCloudLight,uCloud,.47), smoothstep(.65,.69,cloudShape) * .74 * bankLight);
  c = mix(c, uCloudLight, (edge - smoothstep(.59,.67,cloudShape)) * bankLight * .54);
  // a storm's cloud hangs low and heavy: a second, darker wash under the first, down to the ridges
  if (uStorm > 0.) {
    float sc = .55*fbm(cp * .76 + vec2(uTime * .009, 21.))
      +.32*cloudShape + .13*skyWash(sheet*3.+vec2(uTime*.013,3.),strokes*3.);
    float low = (.42*smoothstep(.38,.46,sc)+.36*smoothstep(.47,.5,sc)+.22*smoothstep(.54,.555,sc)) * smoothstep(.02, .12, el);
    c = mix(c, uCloud * vec3(.56,.68,.79), low * uStorm * .84);
    float sheetLight = max(0., 1. - abs(mod(uTime, 19.) - 5.) * 2.8);
    c += vec3(.57,.63,.84) * low * uStorm * uBreeze * sheetLight * sheetLight;
    c *= 1. - .06 * uStorm * (low - smoothstep(.43, .5, sc) * smoothstep(.02, .12, el));
  }

  // what is coming: the next weather's cloud stands on the upwind horizon and climbs as its time nears.
  // (fb: the pixel's size in elevation, taken here so no screen derivative sits inside the branch)
  float fb = fwidth(el) * 1.5 + 1e-6;
  float squall = 0.;
  float shade = 0.;
  float curtain = 0.;
  if (uAhead.z > 0.) {
    float toward = dot(normalize(d.xz + 1e-5), uAhead.xy);     // 1 looking upwind
    float top = uAhead.z * mix(.07, .71, smoothstep(-.6, 1., toward)) * mix(1., .2, uAhead.w) * (.72 + .56 * fbm(circ * 2.1 + 40.));
    // The same broken brush edges as the fair-weather clouds. Drag
    // them up over the ridge in three overlapping layers as the bank gains.
    float clock = uTime * uBreeze;
    vec2 drift = vec2(turn * 19. + clock * .012, el * 16. - top * 7.);
    float tufts = skyWash(drift + .44 * cl2, 19.);
    float lip = top - el + smoothstep(.0, .15, top) *
      (.39 * (tufts - .48) + .19 * (cloudShape - .59) + .11 * (cl2 - .48));
    float feather = max(.006, fb);
    float bank = smoothstep(-feather, feather, lip) * smoothstep(.0, .065, top);
    float middle = smoothstep(.018, .034, lip + .14 * (cl - .56));
    vec3 litSide = mix(uCloudLight, uAheadColor, .42 + .32 * middle);
    c = mix(c, litSide, bank * .93);
    c = mix(c, uAheadColor, bank * middle * .68);
    if (uAheadRain > .001) {
      // A line of slate comes over the far hills first. The broken
      // curtains of rain reach the lower slopes before the lake lifts.
      float crosswind = dot(normalize(d.xz + 1e-5), vec2(-uAhead.y, uAhead.x));
      float across = crosswind + .22 * el - .012 * uTime * uBreeze;
      float front = smoothstep(-.3, .82, toward + .46 * uAhead.z);
      squall = uAheadRain * front * smoothstep(.015, .24, uAhead.z);
      float shower = vnoise(vec2(5.2 * across, 2.43 + .43 * el + .49 * uAhead.z))
        + .23 * (vnoise(vec2(across * 37., 6.7 + el * 2.6)) - .5);
      curtain = smoothstep(.31, .72, shower);
      shade = squall * bank;
      float roll = tufts * .72 + cl * .28 + (cloudShape - .59) * .24;
      vec3 slate = uAheadColor * vec3(.81, .94, 1.08);
      slate = mix(slate, uFogColor, .14 * (1. - smoothstep(.065, .24, el)));
      vec3 scud = mix(slate, uCloudLight, .16 - .13 * smoothstep(.39, .425, roll));
      scud = mix(scud, slate * .76, .91 * smoothstep(.56, .604, roll));
      c = mix(c, scud, shade * (.21 + .79 * smoothstep(.028, .103, lip)));
    }
  }

  // stars: ink-dot points fixed on the dome, a few of them bigger. They do not twinkle. Cloud hides them.
  // (fs: a pixel's size in star cells, taken here so no screen derivative sits inside the branch)
  vec2 sg = cp * 26.;
  float fs = length(fwidth(sg)) * .7071;
  if (uStars > 0.) {
    vec2 si = floor(sg);
    float sr = hash12(si);
    vec2 sp = vec2(hash12(si + 7.3), hash12(si + 31.1)) * .6 + .2;
    float rad = max(.03 + .07 * step(.992, sr), fs * .8);       // never under a pixel across: a point that small would shimmer as the view turns
    float star = (1. - smoothstep(rad - fs, rad + fs, distance(fract(sg), sp))) * step(.93, sr) * mix(.4, 1., fract(sr * 37.));
    c = mix(c, uSunColor, star * uStars * (1. - cm) * (1. - shade) * smoothstep(.05, .16, el));
  }

  // the sun, seen through mist
  float sd = dot(d, uSunDir);
  float sun = uSunGlow * (1. - shade);
  c = mix(c, uSunColor, smoothstep(.925, 1., sd) * .48 * sun);
  float halo = smoothstep(.98, 1., sd) * uSunGlow;
  c = mix(c, vec3(1.,.799,.511), .47 * halo * clear * (1. - shade));
  c = mix(c, uSunColor, smoothstep(.9976, .9992, sd) * .44 * sun);
  c = mix(c, uSunColor, smoothstep(.99856,.99869,sd) * min(1.,sun));

  // A loose flight. They move with the game's clock and disappear into cloud.
  float birdAz = .552 + uTime * .014;
  vec2 birds = vec2(sin(az-birdAz),el-.213);
  if(cos(az-birdAz)>.9 && abs(birds.x)<.105 && abs(birds.y)<.055){
    float flap = uTime * 4.52;
    float w = wings(birds,.0125,.08,flap,fb*.49);
    w=max(w,wings(birds-vec2(-.033,.013),.009,-.18,flap+1.8,fb*.49));
    w=max(w,wings(birds-vec2(.046,-.012),.0096,-.05,flap+2.5,fb*.49));
    w=max(w,wings(birds-vec2(.072,-.020),.0068,.25,flap+4.2,fb*.49));
    w=max(w,wings(birds-vec2(-.073,.011),.007,.07,flap+.52,fb*.49));
    c=mix(c,vec3(.135,.176,.193),w*clear*.8);
  }
  // Everything below is the low band above the horizon: ridges, mist, far shore. Higher up the sky is
  // just its washes, so the work is skipped there. (fe: the pixel's size in elevation, taken out here
  // so no screen derivative sits inside the branch.)
  float fe = fwidth(el) * 1.5 + 1e-6;
  if (el < .28) {
    // three ridges, far to near
    float h1 = ridge(az, circ, 3.7, .093, .151, 1350., .0023, 1.7);
    { float t = clamp((h1 - el) / h1, 0., 1.);
      vec3 rc = ${glsl('#82a4b2')} * uFarTint * (1. - .07 * smoothstep(.004, 0., h1 - el));
      c = mix(c, mix(rc, uFogColor, sqrt(t) * .86), clamp((h1 - el) / fe + .5, 0., 1.)); }
    float h2 = ridge(az, circ, 4.85, .079, .096, 970., .0050, 5.2);
    { float t = clamp((h2 - el) / h2, 0., 1.);
      vec3 rc = ${glsl('#567f8f')} * uFarTint * (1. - .08 * smoothstep(.004, 0., h2 - el));
      c = mix(c, mix(rc, uFogColor, sqrt(t) * .92), clamp((h2 - el) / fe + .5, 0., 1.)); }
    float h3 = ridge(az, circ, 6.25, .060, .068, 585., .010, 9.4);
    { float t = clamp((h3 - el) / max(h3, .001), 0., 1.);
      vec3 rc = ${glsl('#386270')} * uFarTint * (1. - .09 * smoothstep(.004, 0., h3 - el));
      c = mix(c, mix(rc, uFogColor, sqrt(t) * .86), clamp((h3 - el) / fe + .5, 0., 1.)); }

    // Warm mist gathers against the far slope.
    float haze = smoothstep(.049,.139,el) * smoothstep(.79,1.,sd);
    c = mix(c,vec3(.98,.769,.526),haze * clear * .29 * (1.-smoothstep(h1-.002,h1+.002,el)));
    // Stray wisps on the hills.
    float veil = skyWash(vec2(turn * 31. + 3., el * 111. - uTime * .002), 31.);
    c = mix(c, uFogColor, .28 * clear * smoothstep(.594,.627,veil) * (1. - smoothstep(.045,.10,el)));
    // Rain can obscure one ridge while leaving the next ridge bright.
    float sweep = smoothstep(.04, .54, uAhead.z) * (1. - smoothstep(.15, .265, el));
    c = mix(c, mix(uAheadColor, uFogColor, .08), shade * (.25 + .58 * curtain) * sweep);
    // At the lake's draw distance the trees have faded to uFogColor.
    // Carry that colour above their crowns before revealing the hills.
    // The real shoreline supplies the trees right down to the water.
    float band = skyWash(vec2(turn * 19. + uTime * .01, el * 26.), 19.);
    float damp = smoothstep(.002, .008, uFogDensity);
    float bankTop = .098 + .038 * band + .024 * damp;
    c = mix(uFogColor, c, smoothstep(.040, bankTop, el));
  }
  // fog weather closes the sky: the ridges and the far shore go into it, and the height keeps only a little of its own tone
  float lowSky = 1. - smoothstep(.18, .46, el);
  float cover = mix(uVeil * .55, smoothstep(0., .8, uVeil), lowSky);
  c = mix(c, uFogColor, cover);

  oColor = vec4(c, 1.);
}`;

export function createSky() {
  const geo = new THREE.SphereGeometry(1300, 48, 24);
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      uTime: GU.uTime, uPass: GU.uPass, uFogDensity: GU.uFogDensity, uFogColor: GU.uFogColor, tNoise: GU.tNoise,
      uAheadRain: GU.uAheadRain, uBreeze: GU.uBreeze,
      uDark: GU.uDark, uOvercast: GU.uOvercast, uSunGlow: GU.uSunGlow, uStars: GU.uStars, uStorm: GU.uStorm, uVeil: GU.uVeil, uAhead: GU.uAhead, uAheadColor: GU.uAheadColor, uSkyTop: GU.uSkyTop, uSkyLow: GU.uSkyLow, uCloud: GU.uCloud,
      uCloudLight: GU.uCloudLight, uSunColor: GU.uSunColor, uSunDir: GU.uSunDir, uFarTint: GU.uFarTint,
    },
    vertexShader: /* glsl */ `
      out vec3 vDir;
      void main(){ vDir = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }`,
    fragmentShader: FRAG,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10; // drawn last, behind everything: only the sky you can see is painted
  return {
    mesh,
    update(camera) {
      mesh.position.set(camera.position.x, 0, camera.position.z);
    },
  };
}
