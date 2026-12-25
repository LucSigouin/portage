// Ink & Wash — water. Flat washes stepped toward the horizon, drawn ripple strokes,
// brush-broken reflections, white ink foam at the shore and in the wake.
import * as THREE from 'three';
import { reaches, eddy, creek, point } from '../../data/river.ts';
import { GU, NOISE, SHADOW_WASH, LAKE_MIST, SQUALL, glsl } from './palette.js';
import { WAVE_CHOP, WAVE_COUNT, WET_MARGIN } from './waves.js';

// a whole number as a GLSL float
const fl = (n) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

// The ground under the water and how rough the water is, read from the shore map (look/shoremap.ts): one texture
// baked at load from the rules engine's terrainHeight and baseRoughnessAt, whatever ground they describe. The lattice
// (ground height, roughness) stands in its top-left corner at one sample a cell. Where a shore bends inside a cell,
// the block has a fine page of the same ground, found through the block index. `L` is the texture's ShoreLayout.
// (shoremap.ts readShoreGround and readShoreRoughness repeat these two reads in JavaScript: keep them in step.)
export const shoreChunk = (L) => /* glsl */ `
uniform sampler2D tShore;
const vec2 SHORE_TEXELS = vec2(${fl(L.width)}, ${fl(L.height)});
// where a point stands on the lattice: sample i at i
vec2 shoreLattice(vec2 p){
  return clamp((p - vec2(${fl(L.westX)}, ${fl(L.northZ)})) / ${fl(L.cell)}, vec2(0.), vec2(${fl(L.columns - 1)}, ${fl(L.rows - 1)}));
}
// roughness without weather
float shoreRoughness(vec2 p){
  return textureLod(tShore, (shoreLattice(p) + .5) / SHORE_TEXELS, 0.).g;
}
float groundAt(vec2 p){
  vec2 g = shoreLattice(p);
  vec2 block = min(floor(g / ${fl(L.blockCells)}), vec2(${fl(L.blockColumns - 1)}, ${fl(L.blockRows - 1)}));
  // the block's page: slot column + 1 (0: none), then twice the slot's row, plus one for the slot's second channel
  vec2 slot = texelFetch(tShore, ivec2(block) + ivec2(${L.indexX}, 0), 0).rg;
  if (slot.r < .5) return textureLod(tShore, (g + .5) / SHORE_TEXELS, 0.).r;
  float row = floor(slot.g * .5 + .1);
  vec2 at = vec2(${fl(L.pagesX)} + (slot.r - 1.) * ${fl(L.side)}, row * ${fl(L.side)}) + (g / ${fl(L.blockCells)} - block) * ${fl(L.side - 1)} + .5;
  vec2 pair = textureLod(tShore, at / SHORE_TEXELS, 0.).rg;
  return slot.g - row * 2. > .5 ? pair.g : pair.r;
}
`;

// The water surface: the rules engine's wave sum (waves.js has the same sum for every other shader), with the
// roughness read from the shore map in place of bands of z. Laid flat beyond the fine part of the water mesh.
export const SURFACE = /* glsl */ `
uniform vec4 uWave[${WAVE_COUNT}];
uniform vec4 uWaveArea;
uniform float uStorm;
float waveSurface(vec2 p){
  float h = 0.;
  for (int i = 0; i < ${WAVE_COUNT}; i++) h += uWave[i].z * sin(dot(uWave[i].xy, p) + uWave[i].w);
  float d = max(abs(p.x - uWaveArea.x), abs(p.y - uWaveArea.y));
  return (shoreRoughness(p) + uStorm) * h * (1. - smoothstep(uWaveArea.z, uWaveArea.w, d));
}
`;

// Use the simulation's bearings for brush marks that run with the current.
// Bake the fixed coordinates once when creating the lake shader.
const vec = (p) => `vec2(${fl(p.x)},${fl(p.z)})`;
const runs = reaches.map(r => `
    {
      vec2 delta = vWorld.xz - ${vec(r)};
      vec2 dir = vec2(${Math.cos(r.angle)},${-Math.sin(r.angle)});
      vec2 local = vec2(dot(delta,dir), dot(delta,vec2(-dir.y,dir.x)));
      if (abs(local.x)<33. && abs(local.y)<26.) {
        river = local;
        strength = ${r.rough?'1.':'.78'};
      }
    }`).join('\n');

const fragmentSource = (L) => /* glsl */ `
precision highp float;
in vec3 vWorld;
layout(location = 0) out vec4 oColor;
uniform int uPass;
uniform sampler2D tRefl, tWake;
uniform vec2 uRes, uDrift, uView;
uniform vec3 uWakeRect;   // centre x, centre z, size
uniform vec3 uBedGrid; // west, north, metres per drawn triangle cell
uniform vec4 uWildRings[8];
uniform vec4 uWade[8];
uniform vec4 uShoreRings[3]; // origin, radius and strength in world space
uniform float uReflect;
uniform vec3 uWaterDeep, uWaterMid, uWaterPale, uInkBlue, uFoam, uLight, uSkyTop, uSkyLow;
uniform float uTime, uFogDensity, uFine, uSc, uDark, uRain, uWeatherDetail;

${SHADOW_WASH}
uniform vec3 uWind, uSunDir;
uniform float uBreeze;
${SQUALL}
uniform float uSunGlow;
uniform vec3 uFogColor;
uniform vec4 uLamp[4];
uniform vec4 uLampTint[4];
${NOISE}
${WET_MARGIN}
${LAKE_MIST}
${shoreChunk(L)}
${SURFACE}

// Rain on the water: each cell of the surface takes a drop now and then, and a ring opens from it and fades.
// Returns (dark ring, white ring). A cell keeps its own time, so no two rings open together; a ring is clear
// at both ends of its life, so none ever pops.
vec2 rainRings(vec2 p, float cell, float t, float pxW, mat2 delta, float level){
  if (pxW > cell * .09) return vec2(0.);                 // too small to draw from here
  vec2 g = p / cell;
  vec2 id = floor(g);
  float r = hash12(id + 3.7);
  float clock = t * (.5 + .25 * r) + r * 13.;
  float turn = floor(clock);
  float life = clock - turn;                              // 0 as the drop lands, 1 as its ring is gone
  vec2 h = vec2(hash12(id + turn * 7.13), hash12(id - turn * 3.71 + 11.));
  vec2 offset = (fract(g) - (.28 + .44 * h)) * cell;
  float d = length(offset);
  float weight = fract(13. * h.x + 37. * h.y);
  float rad = cell * (.04 + .22 * sqrt(life)) * mix(.76, 1., weight);
  // A pixel across this arc spans at most sqrt(2) * pxW.
  // The brush and its soft edge reach at most (.74 + .86) * px + .0005.
  if (abs(d - rad) > 2.27 * pxW + .0005) return vec2(0.);
  float on = smoothstep(0., .12, level - hash12(id + turn * 1.37 + 5.) * .9);   // harder rain: more of the cells
  // The pen picks up one lip and a shorter, fainter echo opposite it.
  // The direction belongs to this impact for the life of both arcs.
  vec2 axis = normalize(fract(h * vec2(17., 31.)) - .5 + 1e-5);
  vec2 normal = offset / max(d, .0001);
  float side = dot(axis, normal);
  float lip = smoothstep(.1 - .66 * weight, .91 - .42 * weight, side);
  float echo = smoothstep(.25, .92, r) * smoothstep(.46, .96, -side);
  float press = max(lip, .74 * echo);
  // Measure across the arc. At grazing angles a pixel covers much more
  // water in depth than in width, especially on the sides of the ring.
  float px = length(normal * delta);
  float th = clamp(.009, px * .27, px * .74) * press;
  float aa = px * .86 + .0005;
  float ring = (1. - smoothstep(th, th + aa, abs(d - rad))) * (1. - life) * (1. - life) * smoothstep(0., .1, life);
  ring *= mix(.52, 1.04, weight) * press * on * (1. - smoothstep(cell * .045, cell * .09, pxW));
  return vec2(ring * step(h.x, .45), ring * step(.45, h.x));
}

// one white brush line, a constant few pixels wide whatever the slope of the beach
float foamLine(float d, float g, float wPx){
  return clamp(wPx - abs(d) / (g + 1e-6) + .5, 0., 1.);
}

// one layer of hand-drawn ripple marks; returns (dark stroke, white stroke)
vec2 strokes(vec2 p, float cell, float t, float pxWorld){
  vec2 cs = vec2(1.9, .56) * cell;
  // too small to draw from here, or (the big far-water marks) too close: nothing to work out
  if (pxWorld > cs.y * .42 || (cell > 1.5 && pxWorld < .021 * cell / 9.)) return vec2(0.);
  vec2 g = p / cs;
  float row = floor(g.y);
  g.x += hash12(vec2(row, 7.)) * 9. + t * .05 * (hash12(vec2(row, 3.)) - .5);
  vec2 id = vec2(floor(g.x), row);
  vec2 f = fract(g);
  float r2 = hash12(id + 19.7);
  float len = .21 + .43 * r2;
  float x = (f.x - .5) / (len * .5);
  float ax = abs(x);
  // Beyond the tip, both the pressure and its thinner echo are zero.
  if (ax >= 1.) return vec2(0.);
  float r = hash12(id);
  if (r2 + r * .3 < .3) return vec2(0.);
  // A long rising stroke, a flick of the wrist and a thinner echo.
  // Keep both ends within the cell, even on a short, steep crest.
  float arc = (.055 + .17 * r) * (1. - x * x) * (1. + .46 * (r2 - .5) * x);
  float yc = .43 + arc + x * (r2 - .5) * .21;
  float d = (f.y - yc) * cs.y;
  float pressure = max(0., 1. - ax * ax) * (.89 + .31 * x);
  float th = min(.012 * cell, .026) * pressure;
  float aa = pxWorld * .88 + .0005;
  float line = (1. - smoothstep(th, th + aa, abs(d))) * smoothstep(0., .41, pressure);
  float split = (1. - smoothstep(.58, .94, ax)) * smoothstep(.56, .86, r2);
  float echo = 1. - smoothstep(th * .27, th * .27 + aa, abs(d + (.071 + x * .027) * cs.y));
  line = max(line, echo * split * .61);
  float life = sin(t * (.35 + r * .5) + r * 40.) * .5 + .5;
  float on = smoothstep(.1, .4, life);
  // strokes vanish when a cell is only a few pixels tall
  float vis = 1. - smoothstep(cs.y * .16, cs.y * .42, pxWorld);
  // the big far-water marks must not turn into fat bands up close
  if (cell > 1.5) vis *= smoothstep(.021 * cell / 9., .021 * cell / 4.5, pxWorld);
  line *= on * vis;
  return vec2(line * step(r, .72), line * step(.72, r));
}

// six directions, 30 degrees apart
const vec2 DIRS[6] = vec2[6](vec2(1., 0.), vec2(.866, .5), vec2(.5, .866), vec2(0., 1.), vec2(-.5, .866), vec2(-.866, .5));

void main(){
  // ink buffer: open water is id 0
  if (uPass == 1) { oColor = vec4(.5, .5, 0., 0.); return; }
  vec2 P = vWorld.xz + uDrift;
  float t = uTime;
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  float fres = pow(1. - max(V.y, 0.), 2.6);
  vec2 dPx = dFdx(P);
  vec2 dPy = dFdy(P);
  float footprint = max(length(dPx), length(dPy));

  // washes: tone stepped by view angle, boundaries pushed around by slow noise
  float w1 = fbm(P * .2 + vec2(t * .045, t * .028));
  float w2 = vnoise(P * .85 + vec2(-t * .1, t * .07));
  float w = w1 * .72 + w2 * .28;
  float q = fres * 1.03 + (w - .5) * .59;
  vec3 deep = uWaterDeep;
  vec3 mid = uWaterMid;
  vec3 pale = uWaterPale;
  float s1 = smoothstep(.20, .215, q);
  float s2 = smoothstep(.44, .455, q);
  float s3 = smoothstep(.70, .715, q);
  vec3 body = mix(deep * .93, deep, s1);
  body = mix(body, mid, s2);
  body = mix(body, pale, s3);
  // wet edge on each wash boundary
  float rim = (s1 - smoothstep(.215, .26, q)) + (s2 - smoothstep(.455, .5, q)) + (s3 - smoothstep(.715, .76, q));
  body *= 1. - .09 * clamp(rim, 0., 1.);
  body = mix(body, mix(deep, mid, clamp(w * .97,0.,1.)), .23);
  body *= 1. + (w2 - .5) * .11;

  // reflection, dragged sideways by the ripples and broken into brush marks
  vec2 suv = gl_FragCoord.xy / uRes;
  float amp = .009 / (1. + dist * .045);
  vec4 rw = vnoise4(P * 1.7 + t * .2);
  // Wind folds the reflected trees into bands. The paper-white lip
  // and blue underside follow that same fold through every camera turn.
  // Preserve the extreme UV offsets used to cull the mirror pass.
  vec2 fold = vec2(.5);
  float detail = uFine * (1. - smoothstep(.028, .098, footprint));
  if (detail > 0.) {
    // Crossfade fixed trains instead of rotating lake coordinates with
    // wind changes. A small turn would sweep the far ends of the map.
    vec2 axis = vec2(.8, .6);
    vec2 along = vec2(axis.y, -axis.x);
    vec2 uv = vec2(dot(P, along), dot(P, axis));
    vec2 drift = .94 * (rw.rg - .5) - vec2(.04,.46) * t;
    vec2 a = vnoise4(uv * vec2(2., 6.7) + drift).rg;
    vec2 b = vnoise4(uv.yx * vec2(1.86, 5.3) + drift).ba;
    float lean = smoothstep(.26, .92, abs(dot(axis, uWind.xy)));
    fold = mix(fold, mix(b, a, .17 + .66 * lean), detail);
  }
  float drag = vnoise(P * 3.3 - t * .3);
  suv.x += (rw.r - .5) * amp * 2.9 + (mix(drag, fold.x, .47 * detail) - .5) * amp * 1.4;
  suv.y += (mix(rw.g, fold.y, .44 * detail) - .5) * amp * 1.47;
  vec3 refl = uReflect > .5 ? texture(tRefl, suv).rgb : mix(uSkyLow, uSkyTop, .3);   // no mirrored pass: the water takes the sky
  float k = mix(.20, .91, smoothstep(.17, .89, fres)) * (1. - .4 * min(uRain / .6, 1.));   // rain breaks the mirror up
  float gap = smoothstep(.6, .64, vnoise(P * 1.15 + vec2(t * .08, -t * .2)));
  k *= 1. - gap * .6;
  float darkReflection = 1. - smoothstep(.16, .64, dot(refl, vec3(.23,.6,.17)));
  k = mix(k, .59, darkReflection * .62);
  vec3 c = mix(body, mix(refl, body, .12), k);
  float sheen = uSunGlow * (1. - uDark) * detail * (1. - .78 * uRain);
  float lip = smoothstep(.73, .81, fold.x) * smoothstep(.39, .7, fold.y);
  c *= 1. + (.31 * (fold.y - .5) - .12 * smoothstep(.67, .78, fold.x)) * sheen;
  c = mix(c, uFoam, lip * sheen * (.06 + .17 * fres));

  // The shadow reaches in from the same shore as the approaching bank.
  // Keep the white edges of the landing and the canoe wake legible over it.
  if (uSquall.z > .001) {
    float fromWind = dot(toCam.xz, uWind.xy);
    float edge = mix(260., -32., uSquall.z) + (w1 - .5) * 19.;
    float bank = smoothstep(edge - 25., edge + 25., fromWind) * uSquall.z;
    c *= vec3(1.) - bank * vec3(.32, .25, .18);
  }
  if (uStorm > 0. && uBreeze > 0.) {
    float sweep = stormGust(vWorld.xz) * uStorm;
    c *= 1. - sweep * (.08 + .09 * w1);
  }

  // shore: shallows and foam lines washing in
  float foam = 0.;
  float ground = groundAt(vWorld.xz);
  float depth = vWorld.y - ground;                      // metres of water here, under the surface as drawn
  if (depth < 2.) {                                     // within two metres of the surface: the rest is open water
    // depth per pixel, from the slope of the ground (no screen derivative: we are inside a branch)
    vec2 slope = vec2(groundAt(vWorld.xz + vec2(.25, 0.)) - ground, groundAt(vWorld.xz + vec2(0., .25)) - ground) * 4.;
    // Near an exposed bank, follow the actual triangles under the birds.
    // A bilinear read of the rule grid alone can put the breaking wave
    // behind dry land. Match nearGroundAt and ease back to the map offshore.
    if (uBedGrid.z > 0. && dist < 46. && abs(depth) < 1.45) {
      vec2 cell = (vWorld.xz - uBedGrid.xy) / uBedGrid.z;
      vec2 f = fract(cell);
      float flip = step(1., f.x + f.y);
      vec2 a = (floor(cell) + flip) * uBedGrid.z + uBedGrid.xy;
      vec2 delta = vec2(uBedGrid.z * (1. - 2. * flip), 0.);
      float base = groundAt(a);
      vec2 dy = vec2(groundAt(a + delta), groundAt(a + delta.yx)) - base;
      float bedY = base + dot(dy, mix(f, 1. - f, flip));
      float weight = (1. - smoothstep(24., 46., dist)) * (1. - smoothstep(.75, 1.45, abs(depth)));
      depth = mix(depth, vWorld.y - bedY, weight);
      slope = mix(slope, dy / delta.x, weight);
    }
    float gD = abs(dot(slope, dPx)) + abs(dot(slope, dPy)) + 1e-5;
    float nb = vnoise(P * .7 + 5.);
    float shallow = 1. - smoothstep(1.38, 1.5, depth + (nb - .5) * .7);
    c = mix(c, mix(c, ${glsl('#77ada1')} * uLight, .62), shallow);
    // sand showing through the last hand-depth of water
    c = mix(c, ${glsl('#e8d296')} * uLight, (1. - smoothstep(.0, .3, depth)) * .5);
    // Refract the dappled shoal over a fixed lake bed. Submerged stones
    // stay put while two trains of light slide across their shoulders.
    float bed = shallow * detail * (1. - smoothstep(.23, 1.5, depth)) * (1. - fres);
    if (bed > 0.) {
      vec2 floorUV = vWorld.xz + depth * .091 * (rw.gb + fold - 1.);
      vec4 gravel = vnoise4(floorUV * 4.7 + .49 * rw.ba);
      float stone = smoothstep(.54, .69, gravel.r);
      vec3 mineral = mix(uInkBlue, uWaterPale, .21 + .58 * gravel.g);
      c = mix(c, mineral, stone * bed * .64);
      vec2 rays = vnoise4(floorUV * 2.8 + .62 * rw.rg - .13 * t).rb;
      float caustic = 1. - smoothstep(.022, .12 + footprint, abs(rays.r - rays.g));
      c = mix(c, uFoam, .24 * bed * sheen * caustic * smoothstep(.13,.5,depth));
    }
    float lw = 1.25 * uSc;
    // Little wind-driven ripples arrive in groups. Leave a few
    // quiet stretches of dark water between the broken crests.
    float edge = .06 + sin(t * .9 + nb * 9.) * .035;
    float gust = smoothstep(.31, .72, .71 * nb + .29 * w2);
    float froth = vnoise(P * 3.1 + vec2(t * .1, 0.));
    float lap = foamLine(depth - edge, gD, lw * (.79 + .47 * gust))
              * smoothstep(.26, .61, froth) * (.43 + .57 * gust);
    float film = (1. - smoothstep(-.02, .0, depth - edge)) * .5;
    // two or three lines of foam washing in behind it, broken like dry brush
    float ph = depth * 2.6 + t * .42 + (nb - .5) * 1.6;
    float dph = (fract(ph + .5) - .5) / 2.6;          // back in metres of depth, zero on each line
    float bandF = foamLine(dph, gD, lw) * (1. - smoothstep(.2, 1.25, depth)) * smoothstep(.08, .2, depth);
    bandF *= smoothstep(.34, .5, vnoise(P * 2.1 + vec2(t * .12, 0.)));
    float nearLip = 1. - smoothstep(11.,24.,dist);
    foam = max(max(bandF, lap * (1. - .54 * nearLip)), film * (.17 + .37 * gust) * (1. - .83 * nearLip));
  }

  // wake + paddle rings, thresholded so the white breaks like dry brush
  vec2 wk = (vWorld.xz - uWakeRect.xy) / uWakeRect.z + .5;
  if (wk.x > 0. && wk.x < 1. && wk.y > 0. && wk.y < 1.) {
    float wv = texture(tWake, wk).r;
    // The two noise factors peak at 1.32 and 1.26. Below this
    // threshold even their product cannot reach the first mark.
    if (wv > .025) {
      float waveInk = wv * (.34 + .98*vnoise(P*3.8+2.)) * (.39 + .87*vnoise(P*12.5));
      float line = smoothstep(.238,.395,waveInk);
      float fizz = smoothstep(.045,.082,waveInk);
      foam = max(foam, .58 * line + .24 * fizz);
    }
  }

  // A tail slap, loon or the dock bell. Independent of the small wake texture
  // centred on the canoe, so the shore can be watched from a distance.
  if (uShoreRings[0].w > 0.) {
    float width = min(.19, .029 + .0012 * dist);
    for (int i = 0; i < 3; i++) {
      vec4 ring = uShoreRings[i];
      float edge = abs(length(vWorld.xz - ring.xy) - ring.z);
      float stroke = 1. - smoothstep(width, width * 2.3, edge + .047 * (w2 - .5));
      foam = max(foam, stroke * ring.w * (.52 + .66 * w1));
    }
  }

  // Reflected pigment under the belly, broken by a light and a dark
  // stroke. Wading feet make little round ripples, swimmers longer ones.
  if (dist < 35. && dot(uWildRings[0].zw, uWildRings[0].zw) > 0.) {
    float fade = 1. - smoothstep(19., 35., dist);
    for (int i = 0; i < 8; ++i) {
      vec4 mark = uWildRings[i];
      float radius = length(mark.zw);
      if (radius < .001) break;
      vec2 q = vWorld.xz - mark.xy;
      if (dot(q, q) > 1.44) continue;
      vec2 axis = mark.zw / radius;
      vec2 uv = vec2(dot(axis, q), dot(vec2(-axis.y, axis.x), q));
      vec4 foot = uWade[i];
      bool drinking = foot.w < 0.;
      float swimming = drinking ? 0. : smoothstep(.19, .29, radius);
      float spread = 1. + swimming * (1.02 + .37 * clamp(uv.x / radius, -1., 1.));
      if (drinking) spread = radius / -foot.w;
      float d = length(uv * vec2(1., spread));
      float broken = vnoise(q * vec2(12., 17.) + .41 * t);
      float ring = d - radius + (broken - .5) * (drinking ? .027 : .077);
      if (drinking) {
        float w = .004 + dist * .001;
        float lip = 1. - smoothstep(.5 * w, 2. * w, abs(ring - .018));
        float strength = fade * smoothstep(.0,.057,foot.z);
        float line = 1. - smoothstep(w, 3.6 * w, abs(ring + .004));
        // Near the lip a smaller patch of still water reflects the
        // muzzle itself. Leave broken strokes of blue between folds.
        if (uReflect > .5 && dist < 16. && d < .58) {
          float still = 1. - smoothstep(.1, .58, d);
          vec2 stillUV = mix(suv, gl_FragCoord.xy / uRes, .67 + .29 * still);
          vec3 face = textureLod(tRefl, stillUV, 0.).rgb;
          float pigment = 1. - smoothstep(.13, .41, dot(face, vec3(.23,.6,.17)));
          float wash = still * pigment * (.3 + .38 * broken);
          c = mix(c, face, strength * wash * (1. - smoothstep(9.,16.,dist)));
        }
        c = mix(c, uInkBlue, .52 * strength * line);
        float glint = lip * (.1 + .77 * smoothstep(.29,.71,broken));
        // Outward strokes follow the surface past the muzzle. Let the
        // farther wave weaken and leave gaps along the shaded side.
        float outward = uv.x / max(.01, d);
        float cycle = fract(.51 * t);
        for (int wave = 0; wave < 2; wave++) {
          float fraction = fract(cycle + float(wave) * .5);
          float edge = ring - .042 - .41 * fraction;
          float catchLight = vnoise(q * 9.5 + fraction * 1.6);
          float brokenArc = smoothstep(.27, .64, catchLight);
          float front = smoothstep(-.72,.33,outward);
          float rise = smoothstep(.0,.21,fraction) * (1. - smoothstep(.46,1.,fraction));
          float stroke = 1. - smoothstep(.38*w,1.94*w,abs(edge));
          float foldShade = 1. - smoothstep(.4*w,2.52*w,abs(edge+.018));
          glint = max(glint, stroke * brokenArc * rise * (.32 + .5 * front));
          c *= 1. - .19 * foldShade * rise * strength * (.24 + .76*front) * (.37 + brokenArc);
        }
        foam = max(foam, glint * strength);
        continue;
      }
      float dark = 1. - smoothstep(-.02, .091, ring);
      vec3 tint = mix(uInkBlue, vec3(.25,.16,.11), .16 + .36 * broken);
      c = mix(c, tint, fade * dark * (.22 + .15 * fold.y));
      if (foot.w > .0 && dist < 17.) {
        // The shoal wash can bury a thin reflected shin. Let it show
        // through the pale sand, with less drag right at the ankle.
        if (uReflect > .5 && depth < 1.4) {
          float quiet = 1. - smoothstep(.09,.94,length(q));
          vec3 echoLeg = textureLod(tRefl, mix(suv,gl_FragCoord.xy / uRes,.81 + .16 * quiet),0.).rgb;
          float ink = 1. - smoothstep(.16,.44,dot(echoLeg,vec3(.23,.6,.17)));
          float clear = (1. - smoothstep(10.,17.,dist)) * (1. - smoothstep(.6,1.4,depth));
          c = mix(c,echoLeg,quiet * ink * clear * .6);
        }
        // Refract the view ray through a locally level surface. The dark
        // wash fades as the leg descends into green water.
        vec3 ray = refract(-V, vec3(0.,1.,0.), .75);
        vec2 leg = foot.xy - mark.xy + ray.xz * (foot.z / min(-.01, ray.y));
        float down = clamp(dot(q,leg) / max(.000001,dot(leg,leg)),0.,1.);
        float below = foot.z * down;
        float gap = length(q - down * leg + (rw.gb - .5) * .037 * down);
        float shaft = 1. - smoothstep(.4 * foot.w,1.44 * foot.w + .002, gap);
        float wash = exp(-5.2 * below) * (1. - smoothstep(11.,17.,dist));
        c = mix(c,vec3(.075,.047,.029)*uLight,shaft * wash * .81);
      }
      float pulse = fract(.63 * t + mark.x * .41);
      float echo = .07 + (.19 + .55 * radius) * pulse;
      float crest = smoothstep(0., .09, pulse) * (1. - smoothstep(.48, 1., pulse));
      float w = .005 + dist * .00081;
      float glint = 1. - smoothstep(w, 2.15 * w, abs(ring - .012));
      glint = max(glint, crest * .68 * (1. - smoothstep(.78 * w, 1.94 * w, abs(ring - echo))));
      float shade = 1. - smoothstep(w, 2.5 * w, abs(ring - .07));
      // The bow wave separates at the chest and opens into two short
      // streaks. Stagger their crests so neither is a reflection of the other.
      if (swimming > .0) {
        float behind = .68 - uv.x / radius;
        float side = abs(uv.y) / radius;
        float ridge = .28 + .24 * behind + .084 * (broken - .5);
        float trail = smoothstep(-.08,.35,behind) * (1. - smoothstep(1.04,2.4,behind));
        float delta = (side - ridge) * radius;
        float arc = 1. - smoothstep(.74 * w, 2.3 * w, abs(delta));
        float edge = 1. - smoothstep(w, 3.6 * w, abs(delta + .018));
        float lift = swimming * fade * trail * smoothstep(.2, .67, broken);
        c *= 1. - .26 * edge * lift;
        foam = max(foam, arc * lift * .77);
      }
      c *= 1. - .12 * shade * fade;
      foam = max(foam, .61 * glint * smoothstep(.31, .77, broken) * fade);
    }
  }

  // drawn ripple marks, three sizes so they carry to the horizon
  // (three world-anchored sets, 60 degrees apart; whichever lies across the view is drawn,
  //  so the marks stay level on the page whatever way the canoe points)
  vec2 st = vec2(0.);
  vec2 st1 = vec2(0.);
  for (int k = 0; k < 6; k++) {
    vec2 along = DIRS[k];
    vec2 across = vec2(-along.y, along.x);
    float cv = abs(along.x * uView.y - along.y * uView.x);
    // the three big sets sit 60 degrees apart; the fine set near the camera has six, and only the one
    // lying squarely across the view is drawn, so the small marks never cross each other
    float wgt = mod(float(k), 2.) < .5 ? smoothstep(.6, .95, cv) : 0.;
    float fineW = smoothstep(.93, .985, cv) * uFine;
    if (wgt + fineW < .01) continue;
    vec2 Pr = vec2(dot(P, along), dot(P, across)) + float(k) * 19.3;
    float pxW = abs(dot(dPx, across)) + abs(dot(dPy, across)) + (abs(dot(dPx, along)) + abs(dot(dPy, along))) * .15;
    if (wgt > .01) {
      // (the set a metre across is kept apart as well: near the eye a gale whitens it, see the whitecaps)
      vec2 metre = wgt * strokes(Pr, 1., t, pxW);
      st1 += metre;
      st += metre + wgt * (strokes(Pr + 31.7, 3.6, t * .8, pxW) + strokes(Pr + 77.1, 13., t * .6, pxW));
    }
    if (fineW > .01) st += fineW * strokes(Pr + 11.3, .4, t * 1.1, pxW) * .7;
  }
  if (uWeatherDetail > .5) {
    float pxR = max(length(dPx), length(dPy));
    if (uRain > 0.) {
      // rain: rings where the drops land, two sizes
      mat2 delta = mat2(dPx, dPy);
      vec2 rr = rainRings(P, 1.1, t, pxR, delta, uRain) + rainRings(P + 37.3, .63, t * 1.13, pxR, delta, uRain * .85);
      st += rr * vec2(.8, .95);
    }
    float blow = smoothstep(5.5, 9.5, uWind.z);
    if (blow > 0.) {
      // whitecaps: white dry-brush marks that ride the water, more of them the harder the wind blows and the rougher
      // the region is, and heavier on the crests of the rules' own chop. Each mark comes and goes on its own slow
      // time, as the ripple strokes do, so the white on the water stays even: marks that broke only as a crest
      // passed whitened the whole view and cleared it again every few seconds, and that is a pulse.
      // (the marks are the ripple strokes' own, bigger and all white, laid along the crests of the chop's longest wave)
      vec2 run = normalize(uWave[1].xy);
      vec2 Pc = vec2(dot(P, vec2(-run.y, run.x)), dot(P, run));
      // (up close the big marks are bands ten pixels thick. Within 8 m of the eye the wind whitens the pen's own ripple
      //  strokes instead, the set a metre across: a pen stroke's weight, and no stroke drawn twice. The middle set takes over
      //  by 18 m, and from 30 to 48 m the biggest comes in)
      float capMid = smoothstep(8., 18., dist);
      vec2 caps = vec2(0.);
      if (dist > 8.) caps = capMid * strokes(Pc + 53.1, 2.7, t * .6, pxR);
      if (dist > 30.) caps += smoothstep(30., 48., dist) * strokes(Pc + 19.4, 4.6, t * .5, pxR);
      // Give the fine near strokes enough pigment to read through the
      // cool storm wash. Their width and the open-water bands stay fixed.
      float tips = (1. - capMid) * (st1.x + st1.y) * 1.22;
      float whitecap = clamp(caps.x + caps.y + tips, 0., 1.);
      if (whitecap > 0.) {
        // (the chop: every wave but the long swell: see waves.js)
        float crest = 0.;
        for (int i = 1; i < ${WAVE_COUNT}; i++) crest += uWave[i].z * sin(dot(uWave[i].xy, vWorld.xz) + uWave[i].w);
        float onCrest = smoothstep(-.2, .6, crest / ${WAVE_CHOP.toFixed(4)});
        float rough = clamp((shoreRoughness(vWorld.xz) + uStorm - 1.) / 3., 0., 1.);
        foam = max(foam, whitecap * blow * mix(.6, 1., rough) * mix(.75, 1., onCrest));
      }
    }
  }
  // Pools of the light pigment between the dark marks. Keep open water quiet.
  float broken = smoothstep(.23, .74, w1);
  c = mix(c, uInkBlue, clamp(st.x, 0., 1.) * mix(.16 + .35 * broken, .78, uDark));
  // Rain veils the moon, leaving the brightest marks to the lantern. At
  // noon even a storm only gives lamps .4 of their strength.
  float veiled = uRain * smoothstep(.4, 1., uDark);
  float white = mix(.4 + .5 * broken, .95, uDark);
  c = mix(c, uFoam, clamp(st.y, 0., 1.) * white * (1. - .31 * veiled));
  if (uDark < 1.) {
    // A broken lane directly below the sun. The short strokes sit in lake coordinates.
    vec2 sun = normalize(uSunDir.xz + .00001);
    vec2 crossSun = vec2(sun.y, -sun.x);
    float side = abs(dot(crossSun, V.xz));
    float facing = max(0., -dot(sun,V.xz));
    // Even the widest brush only reaches .121 + .5 * .126.
    if (facing > .84 && side < .185 && uSunGlow > 0.) {
      float along = dot(P, sun);
      vec2 ink = vec2(dot(P,crossSun),along);
      float scale = max(.16, length(dPy) * 1.35);
      float ripple = vnoise(ink * vec2(2.45,11.4) + t*.15);
      float brush = vnoise(ink * vec2(1.2,4.4) - t*.12);
      float sparkle = mix(ripple,brush,smoothstep(.1,.82,scale));
      float path = (1. - smoothstep(.004, .121 + (brush - .5)*.126, side)) * smoothstep(.84,.982,facing) * uSunGlow;
      path *= (1. - smoothstep(1.5,8.,scale)) * (1. - uDark) * (1.-darkReflection) * (.65 + .35*smoothstep(.48,.73,sparkle));
      float gold = smoothstep(.42,.51,sparkle + path * .14);
      c = mix(c, vec3(1.,.777,.443), min(.68, path*(.19+.45*gold)));
      float fleck = smoothstep(.636,.683,sparkle + path * .13);
      c = mix(c, uFoam, min(1.,path * (fleck+st.y*.82) * 1.22));
    }

    float shade = shadowWash(vWorld + vec3((rw.r-.5)*.1,0.,(rw.b-.5)*.1));
    c = mix(c,c*vec3(.52,.716,.787),shade*(1.-uDark));
  }
  if (dist < 125.) {
    vec2 river = vec2(0.);
    float strength = 0.;
    ${runs}
    if (strength > 0.) {
      vec2 uv = river - vec2(t*strength*(2.9+uRain*.88),0.);
      float swell = vnoise(river*vec2(.45,.24)+.13*t);
      float rim = smoothstep(0.,9.,33.-abs(river.x)) * smoothstep(0.,10.,26.-abs(river.y));
      uv.y += .66*swell+.27*sin(.63*river.x+.4*river.y);
      float stream = vnoise(uv*vec2(.51,2.2));
      float curl = vnoise(uv*vec2(1.22,4.4)+stream);
      float dry = vnoise(uv*vec2(2.,10.)+curl);
      float broken = smoothstep(.57,.73,stream*.42+curl*.21+swell*.28+dry*.09);
      float froth = smoothstep(.49,.71,swell) * smoothstep(.52,.73, .5*dry+.5*curl);
      float wash = rim*strength*(1.-smoothstep(68.,125.,dist));
      c = mix(c,vec3(.065,.27,.287),wash*(.27+.47*stream));
      foam = max(foam, wash*min(1.,.16*stream+broken+froth*.89));
    }
    vec2 whorl = vWorld.xz - ${vec(eddy)};
    float radius = length(whorl);
    if(radius<19.){
      float weight = 1.-smoothstep(11.,19.,radius);
      float turn = radius*.37 - t*.115 + .24*w1 + .11*w2;
      vec2 flow = mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*whorl;
      float vein = vnoise(flow*.47+vec2(t*.097,0.));
      float slip = vnoise(flow*1.24+vec2(t*.18,0.));
      c = mix(c,vec3(.015,.094,.116),weight*(.38+.54*(1.-smoothstep(0.,9.,radius))));
      foam = max(foam,weight*(.26+.62*w2)*smoothstep(.54,.78,vein*.55+slip*.25+.2*w2));
    }
    float toe = distance(vWorld.xz,${vec(point(creek,0,8.6))});
    if(toe<11.){
      float swash = 1.-smoothstep(3.,10.,toe+1.8*w2);
      float bubble = vnoise(vWorld.xz*2.1-t*.72);
      foam = max(foam,swash*(.59+.41*smoothstep(.22,.62,bubble)));
    }
  }
  c = mix(c, uFoam, foam * (1. - .38 * veiled));
  if (abs(depth) < .12 && dist < 24.) c = wetMargin(c, vWorld.xz, -depth, 1. - smoothstep(11.,24.,dist), uLight);
  if (uDark > 0.) {
    // lamp light on the water: a warm pool in two flat tones, its edge moved about by the water's own slow noise
    float best = 0.;
    vec3 tint = vec3(0.);
    for (int i = 0; i < 4; i++) {
      float v = (1. - distance(uLamp[i].xyz, vWorld) / max(uLamp[i].w, 1e-3)) * uLampTint[i].a;
      if (v > best) { best = v; tint = uLampTint[i].rgb; }
    }
    float lv = best + (w2 - .5) * .06;
    float la = fwidth(lv) * 1.2 + .004;
    float pool = smoothstep(-la, la, lv - .07) * .4 + smoothstep(-la, la, lv - .36) * .6;
    // the lit water is a thin wash of the lamp's colour, and the pen marks in it carry the light: the white strokes and the
    // foam catch it, and the dark ripple strokes are drawn in lamp light instead. A pool of marks, not one flat wash.
    vec3 lit = mix(c, ${glsl('#9aa9ad')} * tint, .26) + tint * clamp(st.y + foam, 0., 1.) * vec3(.46, .43, .36);
    lit = mix(lit, tint * vec3(1., .96, .86), clamp(st.x, 0., 1.) * .73);
    c = mix(c, lit, pool * uDark);
  }
  // pigment granulation in the wash, drifting with the water
  c *= 1. + .05 * (vnoise(P * 6.5 + 3.) - .5) * (1. - smoothstep(12., 45., dist));

  float fog = 1. - exp(-dist * uFogDensity * 1.25);
  fog = mix(fog, 1., lowMist(vWorld, dist));
  fog = mix(fog, 1., horizonMist(dist));
  c = mix(c, uFogColor, fog);
  oColor = vec4(c, 1.);
}`;

const WAKE_SIZE = 56;

// The water mesh: a fine square of `cell`-metre cells round the subject (the waves live here), then
// rings that grow outward to the horizon (flat: the wave sum is faded out before the cells get coarse).
function waterGrid(cell, fineCells, rings, growth) {
  const half = [0];
  for (let i = 1; i <= fineCells; i++) half.push(i * cell);
  let step = cell;
  for (let i = 0; i < rings; i++) {
    step *= growth;
    half.push(half[half.length - 1] + step);
  }
  const offsets = [...half.slice(1).reverse().map((v) => -v), ...half];
  const n = offsets.length;
  const pos = new Float32Array(n * n * 3);
  let k = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    pos[k++] = offsets[i];
    pos[k++] = 0;
    pos[k++] = offsets[j];
  }
  const idx = [];
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i;
    idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// `shoreTexture` is look/shoremap.ts `shoreMapTexture(bakeShoreMap())`: the ground and the roughness the water reads.
export function createWater(reflectionTexture, resolution, shoreTexture) {
  const shoreLayout = shoreTexture.userData.shore;
  // --- wake target: white strokes drawn top-down, sampled by the water shader ---
  const wakeRT = new THREE.WebGLRenderTarget(1024, 1024, {
    depthBuffer: false,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  const wakeRect = new THREE.Vector3(0, 0, WAKE_SIZE);
  const wakeScene = new THREE.Scene();
  const wakeCam = new THREE.Camera();
  const wakeMatOpts = {
    uniforms: { uRect: { value: wakeRect }, uAlpha: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform vec3 uRect;
      varying float vA; varying vec2 vUv;
      void main(){
        vec4 wp = modelMatrix * vec4(position.x, 0., position.z, 1.);
        vA = position.y; vUv = uv;
        gl_Position = vec4((wp.xz - uRect.xy) / uRect.z * 2., 0., 1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAlpha;
      varying float vA; varying vec2 vUv;
      void main(){
        float prof = 1. - abs(vUv.y * 2. - 1.);
        gl_FragColor = vec4(vec3(vA * uAlpha * smoothstep(0., .5, prof)), 1.);
      }`,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.MaxEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  };

  // ribbons: 2 outer arms, 2 inner arms, 1 centre trail
  const N = 150;
  const RIBBONS = [
    { side: -1, spread: 1.0, w: 0.037, gain: .96 },
    { side: 1, spread: 1.0, w: 0.037, gain: .96 },
    { side: 0, spread: 0, w: 0.18, gain: 0.4 },
  ];
  const samples = []; // {x,z,px,pz,v,age}
  const ribbonMat = new THREE.ShaderMaterial(wakeMatOpts);
  const ribbons = RIBBONS.map((def) => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 2 * 3);
    const uv = new Float32Array(N * 2 * 2);
    const idx = [];
    for (let i = 0; i < N - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    for (let i = 0; i < N; i++) {
      uv[i * 4 + 1] = 0;
      uv[i * 4 + 3] = 1;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, ribbonMat);
    mesh.frustumCulled = false;
    wakeScene.add(mesh);
    return { def, geo, pos };
  });

  // paddle rings, and the chevron arcs the hull leaves behind it
  const band = (inner, start, len) => {
    const g = new THREE.RingGeometry(inner, 1, 28, 1, start, len);
    g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const rr = Math.hypot(p.getX(i), p.getZ(i));
      uv.setXY(i, 0, (rr - inner) / (1 - inner)); // v across the band for the soft profile
      p.setY(i, 1); // alpha rides in y
    }
    return g;
  };
  const ringGeo = band(0.86, 0, Math.PI * 2);
  const arcGeo = band(0.9, Math.PI * 0.2, Math.PI * 0.6); // opens toward the bow, bulges astern
  const rings = [];
  for (let i = 0; i < 14; i++) {
    const mat = new THREE.ShaderMaterial({ ...wakeMatOpts, uniforms: { uRect: { value: wakeRect }, uAlpha: { value: 0 } } });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    wakeScene.add(mesh);
    rings.push({ mesh, mat, age: 99, life: 1, r0: 0.1, r1: 1 });
  }
  let ringNext = 0;
  const arcs = [];
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.ShaderMaterial({ ...wakeMatOpts, uniforms: { uRect: { value: wakeRect }, uAlpha: { value: 0 } } });
    const mesh = new THREE.Mesh(arcGeo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    wakeScene.add(mesh);
    arcs.push({ mesh, mat, age: 99, k: 1 });
  }
  let arcNext = 0;
  let arcAcc = 0;

  const uniforms = {
    tRefl: { value: reflectionTexture },
    tWake: { value: wakeRT.texture },
    uRes: { value: resolution },
    uDrift: { value: new THREE.Vector2() },
    uView: { value: new THREE.Vector2(0, 1) },
    uWakeRect: { value: wakeRect },
    uBedGrid: { value: new THREE.Vector3() },
    uWade: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uWildRings: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uShoreRings: { value: Array.from({length: 3}, () => new THREE.Vector4(0,0,0,0)) },
    tShore: { value: shoreTexture },
    uReflect: { value: 1 },
    uShadeDepth: GU.uShadeDepth,
    uShadeMatrix: GU.uShadeMatrix,
    uShadeStrength: GU.uShadeStrength,
    uTime: GU.uTime,
    uPass: GU.uPass,
    uFine: GU.uFine,
    uSc: GU.uSc,
    uFogDensity: GU.uFogDensity,
    uLowMist: GU.uLowMist,
    uFogColor: GU.uFogColor,
    tNoise: GU.tNoise,
    uWaterDeep: GU.uWaterDeep,
    uWaterMid: GU.uWaterMid,
    uWaterPale: GU.uWaterPale,
    uInkBlue: GU.uInkBlue,
    uFoam: GU.uFoam,
    uLight: GU.uLight,
    uSkyTop: GU.uSkyTop,
    uSkyLow: GU.uSkyLow,
    uLamp: GU.uLamp,
    uLampTint: GU.uLampTint,
    uDark: GU.uDark,
    uRain: GU.uRain,
    uWind: GU.uWind,
    uSquall: GU.uSquall,
    uBreeze: GU.uBreeze,
    uSunDir: GU.uSunDir,
    uSunGlow: GU.uSunGlow,
    uWeatherDetail: GU.uWeatherDetail,
    uWave: GU.uWave,
    uWaveArea: GU.uWaveArea,
    uStorm: GU.uStorm,
  };
  let cell = 1;
  const mesh = new THREE.Mesh(
    waterGrid(1, 48, 24, 1.3),
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms,
      // the surface is the rules engine's wave sum, so the canoe sits on the water that is drawn
      vertexShader: /* glsl */ `
        ${shoreChunk(shoreLayout)}
        ${SURFACE}
        out vec3 vWorld;
        void main(){ vec4 wp = modelMatrix * vec4(position, 1.); wp.y = waveSurface(wp.xz); vWorld = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: fragmentSource(shoreLayout),
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 5; // after everything that floats or stands in it: no water is painted under the canoe or the island

  let emitAcc = 0;
  let emitN = 0;
  const LIFE = 5.5;

  return {
    mesh,
    uniforms,
    // cellSize: metres between vertices where the waves are drawn (the water detail setting)
    setDetail(cellSize) {
      if (cellSize === cell) return;
      cell = cellSize;
      mesh.geometry.dispose();
      mesh.geometry = waterGrid(cell, Math.round(48 / cell), 24, 1.3);
    },
    get cell() {
      return cell;
    },
    ring(x, z, strength = 1, size = 1) {
      const r = rings[ringNext++ % rings.length];
      r.age = 0;
      r.life = 2.6 * size;
      r.r0 = 0.12 * size;
      r.r1 = 0.85 * size;
      r.strength = strength;
      r.mesh.position.set(x, 0, z);
      r.mesh.visible = true;
    },
    // bow position, heading (unit fx,fz), speed; drift = treadmill velocity applied to old samples
    update(dt, bowX, bowZ, fx, fz, speed, driftX = 0, driftZ = 0, halfBeam = 0.2, pull = 0) {
      for (const s of samples) {
        s.age += dt;
        s.x += driftX * dt;
        s.z += driftZ * dt;
      }
      while (samples.length && samples[samples.length - 1].age > LIFE) samples.pop();
      emitAcc += dt;
      if (emitAcc > 0.05) {
        emitAcc = 0;
        // Never paint a bridge across a teleport or a reversal of the
        // leading end. Leave a transparent seam between wake sections.
        const last = samples[0];
        if (last && Math.hypot(last.x - bowX, last.z - bowZ) > 2) {
          last.v = 0;
          speed = 0;
        }
        samples.unshift({ pull, x: bowX, z: bowZ, px: -fz, pz: fx, v: Math.abs(speed), age: 0, hb: halfBeam, j: Math.sin(emitN++ * 1.9) * 0.5 + Math.sin(emitN * 0.61) * 0.5, d: Math.sin(emitN * 0.31) * Math.sin(emitN * 0.113 + 1) });
        if (samples.length > N) samples.pop();
      }
      for (const rb of ribbons) {
        const { def, pos } = rb;
        const n = samples.length;
        for (let i = 0; i < N; i++) {
          // unused tail vertices collapse onto the oldest sample (zero area, zero alpha)
          const s = samples[Math.min(i, n - 1)];
          let a = 0;
          let cx = bowX;
          let cz = bowZ;
          let px = -fz;
          let pz = fx;
          let w = def.w;
          if (s) {
            const k = 1 - s.age / LIFE;
            const vk = Math.min(1, s.v / 1.4);
            a = Math.max(0, k) ** 1.1 * vk * (.93 + .24 * s.pull) * def.gain * Math.min(1, s.age * 3 + 0.25);
            if (def.side !== 0) a *= 0.62 + 0.38 * Math.min(1, Math.max(0, s.d * def.side * 2.2 + 0.75)); // long strokes with gaps, not rails
            const off = def.side * (s.hb + s.age * (0.107 + 0.13 * s.v) * def.spread + s.j * 0.05 * Math.min(1, s.age)) * (def.spread ? 1 : 0);
            cx = s.x + s.px * off;
            cz = s.z + s.pz * off;
            px = s.px;
            pz = s.pz;
            w = def.w * (1 + .35 * s.pull) + s.age * (def.side === 0 ? 0.05 : 0.012);
            if (def.side === 0) a *= Math.min(1, Math.max(0, s.age - 1.5) * 0.7); // trail starts behind the stern
            if (i >= n) a = 0;
          }
          const o = i * 6;
          pos[o] = cx - px * w;
          pos[o + 1] = a;
          pos[o + 2] = cz - pz * w;
          pos[o + 3] = cx + px * w;
          pos[o + 4] = a;
          pos[o + 5] = cz + pz * w;
        }
        rb.geo.attributes.position.needsUpdate = true;
      }
      for (const r of rings) {
        if (!r.mesh.visible) continue;
        r.age += dt;
        r.mesh.position.x += driftX * dt;
        r.mesh.position.z += driftZ * dt;
        const k = r.age / r.life;
        if (k >= 1) {
          r.mesh.visible = false;
          continue;
        }
        const rad = r.r0 + (r.r1 - r.r0) * Math.sqrt(k);
        r.mesh.scale.set(rad, 1, rad);
        r.mat.uniforms.uAlpha.value = (1 - k) ** 1.2 * r.strength;
      }
      // chevrons dropped astern every half metre or so
      arcAcc += Math.abs(speed) * dt;
      if (arcAcc > 0.62 && Math.abs(speed) > 0.4) {
        arcAcc = 0;
        const a = arcs[arcNext++ % arcs.length];
        a.age = 0;
        a.k = Math.min(1, Math.abs(speed) / 1.5);
        a.mesh.position.set(bowX - fx * 5.15, 0, bowZ - fz * 5.15);
        a.mesh.rotation.y = Math.atan2(fx, fz);
        a.mesh.visible = true;
      }
      for (const a of arcs) {
        if (!a.mesh.visible) continue;
        a.age += dt;
        a.mesh.position.x += driftX * dt;
        a.mesh.position.z += driftZ * dt;
        const k = a.age / 4.2;
        if (k >= 1) {
          a.mesh.visible = false;
          continue;
        }
        const rad = 0.42 + 1.5 * Math.sqrt(k);
        a.mesh.scale.set(rad, 1, rad * 0.8);
        a.mat.uniforms.uAlpha.value = Math.sin(Math.min(1, k * 4) * Math.PI * 0.5) * (1 - k) ** 1.3 * 0.85 * a.k;
      }
      wakeRect.x = bowX;
      wakeRect.y = bowZ;
    },
    // centre the fine water on the subject, snapped to the grid so its vertices never swim
    follow(camera, x, z) {
      const ox = Math.round(x / cell) * cell;
      const oz = Math.round(z / cell) * cell;
      mesh.position.set(ox, 0, oz);
      GU.uWaveArea.value.set(ox, oz, 34, 46);
      const e = camera.matrixWorld.elements; // camera looks down its -z
      const l = Math.hypot(e[8], e[10]) || 1;
      uniforms.uView.value.set(-e[8] / l, -e[10] / l);
    },
    renderWake(renderer) {
      renderer.setRenderTarget(wakeRT);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(wakeScene, wakeCam);
    },
    dispose() {
      wakeRT.dispose();
      shoreTexture.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}
