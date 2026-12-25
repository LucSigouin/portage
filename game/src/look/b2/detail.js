// Ink & Wash — drawn interior detail. The pen marks inside a wash: grain, bark, needles, shingles,
// stitches, rope lay, creases. Every mark is computed from the piece's own coordinates (object space),
// so it rides with the piece and never crawls on screen. Each one is anti-aliased against its own
// size on screen and fades out before it would crowd into noise.
//
// No derivative is taken inside a branch: the caller takes dFdx/dFdy of the local frame once and
// every pattern works its pixel size out from those (branch-safe on every graphics driver).
import * as THREE from 'three';

// What a piece is made of. The builder guesses from the colour; pass { kind } to say otherwise.
export const KIND = {
  PLAIN: 0,
  WOOD: 1,
  BARK: 2,
  NEEDLE: 3,
  LEAF: 4,
  CLOTH: 5,
  METAL: 6,
  ROPE: 7,
  SHINGLE: 8,
  STONE: 9,
  DRIFT: 10,
  BIRCH: 11,
  PAINT: 12,
  SIDING: 13, // board lines; seed = board height in metres
  PATCH: 14, // stitched patch: aTex = (x, y, width, height) in metres
  CANE: 15,
  SOIL: 16,
  POND: 17,
  CASCADE: 18,
  LEATHER: 19,
  SLIDE: 30, // a worn lane in the mud beside an otter den
  LOCKS: 31, // curved brush marks following a lock of hair
  SKIN: 29, // soft, short hatching on the face
  SASH: 28, // woven scarf tails, measured from the fringe
  EMBROIDERY: 27, // diamonds on the toque
  POM: 26, // cut tuft at the crown of the toque
  RIB: 25, // stretch cuff and mitten, in rig units
  POCKET: 24, // patch pocket and flap
  MELTON: 23, // brushed wool with panel seams
  SCARF: 22, // ribs around a loosely wrapped wool scarf
  KNIT: 21, // looped wool on the sloping cap and its turned band
  SNAG: 20, // drowned trunks have a wet collar, without the foam of a moving hull
};

// Kinds whose marks run along the piece's long axis (the builder turns the local frame so x is "along").
export const DIRECTIONAL = new Set([KIND.WOOD, KIND.BARK, KIND.DRIFT, KIND.SNAG, KIND.BIRCH, KIND.PAINT, KIND.SHINGLE, KIND.METAL, KIND.ROPE]);

const _c = new THREE.Color();
const _hsl = { h: 0, s: 0, l: 0 };
// The hide colours used in art/drawing.js and the cast. Let a builder
// override these for e.g. the plain leather toe on a fitted boot.
const guessCache = new Map(['#8f4829', '#8c5030', '#73422d'].map(colour => [colour, KIND.LEATHER]));
// Say what one colour is made of, where the guess from its hue would be wrong (rope, canvas, bamboo...).
export function tagColor(color, kind) {
  guessCache.set(color, kind);
}
export function kindOf(color) {
  let k = guessCache.get(color);
  if (k !== undefined) return k;
  _c.set(color).getHSL(_hsl);
  const h = _hsl.h * 360;
  const { s, l } = _hsl;
  if (s < 0.13) k = l > 0.86 ? KIND.CLOTH : KIND.METAL; // greys: iron, tin, steel
  else if (h >= 175 && h < 260) k = KIND.METAL; // painted drums, slate, blued steel
  else if (h >= 62 && h < 175) k = KIND.LEAF;
  else if (l > 0.8 && h >= 28 && h < 62) k = KIND.CLOTH; // cream, canvas
  else if (h >= 16 && h < 48 && s < 0.6) k = KIND.WOOD;
  else k = KIND.PAINT; // rust reds, ochres
  guessCache.set(color, k);
  return k;
}

export const DETAIL = /* glsl */ `
// one pen stroke, anti-aliased. d: distance from the stroke's centre line, hw: half width, g: that unit per pixel.
// A stroke thinner than a pixel stays a pixel wide and goes fainter instead of breaking up.
float penLine(float d, float hw, float g){
  g += 1e-6;
  float w = max(hw, .5 * g);
  return clamp((w - d) / g + .5, 0., 1.) * min(1., hw / (.5 * g));
}
// a hard wash edge without stair-steps. w: how much of x one pixel spans
float washSoft(float x, float edge, float w){
  return clamp((x - edge) / (w + 1e-5) + .5, 0., 1.);
}
// pixel size of a straight-line coordinate dot(grad, L), from the local frame's screen derivatives
float pxOf(vec3 grad, vec3 Lx, vec3 Ly){
  return abs(dot(grad, Lx)) + abs(dot(grad, Ly));
}
// patterns thin out as their spacing nears two pixels: g = spacings per pixel
float crowd(float g){ return 1. - smoothstep(.14, .34, g); }

// long broken lines running along L.x: wood grain, bark, brush streaks, scratches.
// per: spacing, dash: dash length, fill: share of dashes drawn, hw: half width, wav: waviness (all metres)
float grainLines(vec3 L, vec3 Lx, vec3 Ly, float s, float per, float dash, float fill, float hw, float wav){
  float u = L.x;
  float v = L.y * .92 + L.z * .78;
  float c = (v + (vnoise(vec2(u * .8, v * 3.) + s * 31.) - .5) * wav) / per + s * 9.;
  float g = pxOf(vec3(0., .92, .78), Lx, Ly) / per;
  float across = pxOf(vec3(1., 0., 0.), Lx, Ly);
  g += across * wav / per;
  float k = floor(c + .5);
  float d = abs(c - k);
  float hk = hash12(vec2(k, s * 57.));
  float q = u / dash + hk * 11.;
  float seg = floor(q);
  float e = q - seg;
  float on = step(1. - fill, hash12(vec2(k * 1.7 + 3., seg + s * 13.)));
  float taper = smoothstep(0., .1, e) * (1. - smoothstep(.82, 1., e));
  float hwc = hw / per * (.6 + .8 * hash12(vec2(seg, k)));
  return penLine(d, hwc, g) * on * taper * crowd(g) * crowd(across / dash);
}

// short marks across the long axis: lenticels on birch
float crossTicks(vec3 L, vec3 Lx, vec3 Ly, float s, float per, float arc, float fill, float hw){
  float c = L.x / per + s * 5.;
  float g = pxOf(vec3(1., 0., 0.), Lx, Ly) / per;
  float k = floor(c + .5);
  float d = abs(c - k);
  float v = (L.y * .9 + L.z * .8) / arc + hash12(vec2(k, s)) * 7.;
  float seg = floor(v);
  float e = v - seg;
  float on = step(1. - fill, hash12(vec2(k + 5., seg + s * 3.)));
  return penLine(d, hw / per, g) * on * smoothstep(0., .15, e) * (1. - smoothstep(.8, 1., e)) * crowd(g);
}

// a wandering pen line: the middle contour of a noise field (folds, scuffs). f: wiggles per metre, px: metres per pixel
float wander(vec2 p, float f, float px){
  float v = abs(vnoise(p * f) - .5);
  float w = f * px * 1.3;
  return (1. - smoothstep(w * .35, w * 1.35, v)) * (1. - smoothstep(.1, .25, f * px));
}

// scattered short marks, one per cell, each at its own angle. g: metres per pixel on this surface
float flecks(vec2 p, float cell, float len, float hw, float fill, float seed, float g){
  vec2 q = p / cell;
  vec2 i = floor(q);
  vec2 f = q - i;
  float r = hash12(i + seed);
  float r2 = hash12(i + seed + 7.3);
  float r3 = hash12(i + seed + 19.1);
  vec2 c = vec2(.32 + .36 * r2, .32 + .36 * r3);
  float ang = r * 43.;
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 d = (f - c) * cell;
  float t = clamp(dot(d, dir), -len, len);
  float dd = length(d - dir * t);
  return penLine(dd, hw, g) * step(r, fill) * smoothstep(3., 7., cell / (g + 1e-6));
}

// pebbles: one flattened stone per cell. Returns (body, inked underside)
vec2 pebbles(vec2 p, float cell, float fill, float seed, float g){
  vec2 q = p / cell;
  vec2 i = floor(q);
  vec2 f = q - i;
  float r = hash12(i + seed);
  vec2 c = vec2(.3 + .4 * hash12(i + seed + 5.3), .3 + .4 * hash12(i + seed + 2.9));
  vec2 d = (f - c) * cell;
  float rad = cell * (.1 + .16 * hash12(i + seed + 8.8));
  d.y *= 1.5;
  float dist = length(d) - rad;
  float lod = step(r, fill) * smoothstep(3.5, 8., cell / (g + 1e-6));
  float body = clamp(-dist / (g + 1e-6) + .5, 0., 1.);
  float rim = penLine(abs(dist), .004, g) * smoothstep(-.4, .5, d.y / rad);
  return vec2(body, rim) * lod;
}

// dashed running stitch just inside the border of a rectangle. T = (x, y, width, height) in metres
float stitches(vec4 T, float g){
  vec2 e = min(T.xy, T.zw - T.xy);
  float d = min(e.x, e.y);
  float along = e.x < e.y ? T.y : T.x;
  return penLine(abs(d - .032), .0065, g) * step(.42, fract(along / .062)) * smoothstep(3., 7., .06 / (g + 1e-6));
}

// A knot is an eye, a gap and a thin lip on the high side. Draw
// grouped rings over the long grain. The eye and all
// its rings end inside the cell, including on narrow rail sections.
vec2 knot(vec3 L, float s, float g){
  vec2 q = vec2(L.x, dot(L.yz, vec2(.92, .78))) / vec2(.78, .195) + vec2(s, s * .33) * 11.;
  vec2 cell = floor(q);
  vec2 f = fract(q) - .5;
  float r = hash12(cell + s * 17.);
  vec2 d = f - .47 * (vec2(hash12(cell + 6.3), hash12(cell - 3.1)) - .5);
  d.y += d.x * (r - .5) * .52;
  float eye = length(d * vec2(1., 1.27)) + .12 * d.x;
  float w = g * 6.8;
  float line = penLine(abs(eye - .119), .013, w);
  float cut = penLine(abs(eye - .18), .01, w) * smoothstep(.02, .09, abs(d.y));
  float heart = 1. - washSoft(eye, .055 + .02 * r, w);
  float lip = penLine(abs(eye - .091), .012, w) * smoothstep(-.02, .06, d.y);
  return vec2(max(heart, .81 * line + .62 * cut), lip) * step(.39, r) * crowd(w);
}

// One pointed brush print with a darker belly and a light-loaded tip.
// Offset each row, vary the pressure, and leave some of the wash unmarked.
vec2 leafPrint(vec2 p, float s, float g){
  vec2 q = p * vec2(3.5, 4.7) + s * 15.;
  q.x += .48 * floor(q.y);
  vec2 cell = floor(q);
  float r = hash12(cell + s);
  vec2 d = fract(q) - .5 - .25 * (vec2(r, hash12(cell - 7.)) - .5);
  d.y += d.x * (1.4 * r - .65);
  float profile = (.19 - .07 * r) * (1. - 12. * d.x * d.x);
  float edge = abs(d.y) - profile;
  float w = g * 5.;
  float print = (1. - washSoft(edge, 0., w)) * step(.27, r) * crowd(w);
  float split = washSoft(d.y + .1 * d.x, .01, w);
  return vec2(1. - split, split) * print;
}

// Twill has alternating dark and pale runs. Fade both thread directions
// together as soon as either is too fine to resolve.
float twill(vec3 L, vec3 Lx, vec3 Ly, float s) {
  vec2 q = vec2(L.x + L.z * .47, L.y - L.z * .81) / .024 + s * 7.;
  float g = max(pxOf(vec3(1., 0., .47), Lx, Ly), pxOf(vec3(0., 1., -.81), Lx, Ly)) / .024;
  float diagonal = q.x + .5 * q.y;
  float ridge = penLine(abs(fract(diagonal) - .5), .14, g);
  float gap = penLine(abs(fract(diagonal + .5) - .5), .16, g);
  return (ridge - gap) * crowd(1.5 * g);
}

// The marks for one piece. Returns the wash colour with its pen work on it.
// L: piece-local metres (x runs along the grain) with screen derivatives Lx, Ly; T: raw local frame + seed;
// Oy: object-space height with its pixel size gOy; px: metres per pixel at this distance
vec3 drawDetail(int kind, vec3 base, vec3 L, vec3 Lx, vec3 Ly, vec4 T, float Oy, float gOy, float fine, float px){
  float s = T.w;
  vec3 c = base;
  float dark = 0.;
  float light = 0.;
  if (kind == 1) { // wood: heartwood, knots and split grain
    c *= 1. - .07 * washSoft(vnoise(vec2(L.x * .45, (L.y + L.z) * 5.) + s * 40.), .66, px * 12.);
    float g = max(px, max(length(Lx), length(Ly)));
    vec2 ring = knot(L, s, g);
    dark = max(.82 * ring.x, grainLines(L, Lx, Ly, s, .048, .8, .66, .0042, .04) * .71);
    light = max(.32 * ring.y, .17 * grainLines(L + vec3(0., .011, 0.), Lx, Ly, s, .048, .8, .66, .003, .04));
  } else if (kind == 2) { // bark: short dense strokes
    c *= 1. - .1 * washSoft(vnoise(vec2(L.x * 1.4, (L.y - L.z) * 7.) + s * 23.), .55, px * 16.);
    // The dark furrows and ochre shoulders of overlapping scales.
    float g = max(px, max(length(Lx), length(Ly)));
    vec2 bark = vec2(L.x * 4.7, (L.y + L.z * .87) * 14.) + s * 19.;
    // Tilt the fissures with the growth of the trunk, breaking the
    // grid of the noise so the shoulders of a scale are not square.
    float lift = vnoise(bark * vec2(.62,.73) + 17.) - .5;
    bark += vec2(.4 * lift, .69 * lift + .21 * sin(bark.x * 2.27));
    float furrow = vnoise(bark) - .5;
    float groove = penLine(abs(furrow), .048, g * 16.) * crowd(g * 11.);
    c *= 1. + (.31 * furrow + .19 * lift) * crowd(g * 7.);
    dark = max((.57 + lift * .43) * groove, grainLines(L, Lx, Ly, s, .029, .19, .53, .0033, .049) * .65);
    light = .24 * penLine(abs(furrow - .116), .034, g * 16.) * crowd(g * 11.);
    // A finer, interrupted grain along the edges of the plates.
    float splinter = vnoise(bark * vec2(2.71,3.63) + lift * 1.46);
    float tooth = crowd(g * 34.);
    dark = max(dark * (1. - .37 * splinter * tooth), .49 * tooth * (1. - smoothstep(.12,.33,splinter)));
    light = max(light, .34 * tooth * smoothstep(.66,.88,splinter));
    c *= 1. + .27 * (splinter - .5) * tooth;
  } else if (kind == 3) { // conifer bough: needle strokes raking outward, clusters of darker wash
    float rho = length(L.xz);
    float th = atan(L.z, L.x + 1e-6);
    c *= 1. - .2 * washSoft(vnoise(L.xz * 2.1 + L.y * 1.3 + s * 17.), .56, px * 5.);
    c = mix(c, c * 1.12 + .02, washSoft(vnoise(L.xz * 3.3 + s * 5.), .72, px * 8.) * .6);
    vec2 tip = leafPrint(L.xz + L.y * vec2(.32, .58), s, max(px, max(length(Lx), length(Ly))));
    c *= 1. - .35 * tip.x + .33 * tip.y;
    float n = 30.;
    float a = th / 6.2832 * n + s * 13. + (vnoise(vec2(rho * 3., th * 2.) + s) - .5) * .5;
    float k = floor(a + .5);
    float gA = (length(abs(Lx.xz) + abs(Ly.xz)) / max(rho, .05)) * n / 6.2832;
    float q = rho / .2 + hash12(vec2(k, s)) * 9.;
    float seg = floor(q);
    float e = q - seg;
    float on = step(.4, hash12(vec2(k + 2., seg + s * 7.)));
    dark = penLine(abs(a - k), .085, gA) * on * smoothstep(0., .2, e) * (1. - smoothstep(.7, 1., e)) * crowd(gA) * .8;
  } else if (kind == 4) { // leaves and brush: dabs and short leaf ticks
    vec2 q2 = vec2(L.x + L.z * .55, L.y + L.z * .3);
    float gq = length(abs(vec2(Lx.x + Lx.z * .55, Lx.y + Lx.z * .3)) + abs(vec2(Ly.x + Ly.z * .55, Ly.y + Ly.z * .3))) * .7071;
    c *= 1. - .12 * washSoft(vnoise(q2 * 4.2 + s * 9.), .55, px * 10.);
    c = mix(c, c * 1.12, washSoft(vnoise(q2 * 6.5 + s * 3. + 9.), .72, px * 16.) * .6);
    vec2 leaf = leafPrint(q2, s, max(px, gq));
    c *= 1. - .26 * leaf.x;
    dark = max(leaf.x * .52, flecks(q2, .11, .03, .0045, .6, s * 19., gq) * .55);
    light = leaf.y * .29;
  } else if (kind == 5) { // cloth: soft folds and a few creases
    float fold = vnoise(vec2(L.x * 4., L.y * 1.9 + L.z * 3.1) + s * 12.);
    c *= 1. - .12 * washSoft(fold, .6, px * 8.) + .13 * twill(L, Lx, Ly, s);
    light = .13 * penLine(abs(fold - .47), .046, px * 6.) * crowd(px * 5.);
    dark = max(grainLines(L, Lx, Ly, s, .034, .06, .2, .0022, .0), grainLines(L.yxz, Lx.yxz, Ly.yxz, s + .31, .034, .06, .16, .0022, .0)) * .34;
  } else if (kind == 21 || kind == 22 || kind == 28) { // ribbing and stocking stitch
    // Follow the raised ribs. A whole number of columns closes the
    // seam at the back. Use local derivatives to filter the far edge.
    bool scarf = kind == 22;
    bool tail = kind == 28;
    vec2 axis = scarf ? L.xz + vec2(0.,.007) : L.xz;
    float radius = max(.028, length(axis));
    vec2 dir = axis / radius;
    float theta = atan(dir.x, dir.y + .00001);
    float row = scarf ? L.y + dot(dir, vec2(.029,.018)) : L.y;
    // The crown decreases in twelve panels between the raised ribs.
    // Knit one fewer stitch per panel as each row narrows.
    float columns = scarf ? 8. : clamp(floor(radius * 40. + .5), 2., 8.);
    vec2 course = vec2(theta * 1.909859 * columns, row * 91.);
    float nap = vnoise(vec2(L.x + .42 * L.z, L.y - L.z) * 25. + s);
    if (tail) course = vec2(L.x * 84., L.y * 91.);
    // One side of each loop picks up more light. A change of yarn
    // tension bends several stitches together across a course.
    float fibre = vnoise(vec2(L.x + L.z, L.y) * 107. + s * 5.);
    float tension = vnoise(vec2(L.x - L.z, L.y) * vec2(42.,76.) + 4. * s);
    course += vec2(.24, .38) * (nap - .5) + .18 * (tension - .5);
    if (scarf) {
      course.x += 16. * L.y;
      float fold = abs(row - .478 + .009 * (nap - .5));
      c *= .92 + .13 * smoothstep(.0,.014,fold);
    }
    float g = max(px, max(length(Lx), length(Ly))) * (tail ? 91. : max(91., 1.91 * columns / radius));
    vec2 stitch = fract(course) - .5;
    float v = abs(stitch.x + .08 * stitch.y) - .18 - .31 * stitch.y - .24 * stitch.y * stitch.y;
    float strand = .077 + .098 * tension + .043 * (fibre - .5);
    float loop = penLine(abs(v), strand, g);
    float relief = cos(course.x * 3.14159265);
    float wale = abs(fract(theta * 1.909859 + .5) - .5);
    float valley = !scarf && row > .79 ? penLine(abs(wale - .066), .036, .13 * g) : 0.;
    c *= 1. + (scarf || tail ? .12 : .063) * relief * crowd(.46 * g)
            + .2 * (fibre - .5) * crowd(g) + .14 * (nap - .5);
    dark = crowd(g) * (.24 * (1. - loop) + .19 * valley);
    light = crowd(g) * loop * (.153 - .185 * stitch.y - .21 * stitch.x + .13 * (tension - .5));
    if (tail) {
      float edge = .5 * L.z - abs(L.x);
      light += .36 * penLine(abs(edge - .007), .0016, g / 91.);
      dark += .27 * penLine(abs(edge - .011), .001, g / 91.);
      c *= .71 + .29 * smoothstep(.0,.034,abs(L.y - .269 + .19 * L.x));
    }
  } else if (kind == 23) {
    int pattern = int(s);
    s = fract(s);
    // Short brushed fibres fill broad, broken folds. Trace two seams
    // round the side panels in the garment's own frame.
    float g = max(px, max(length(Lx), length(Ly)));
    float side = abs(L.x);
    vec2 lay = vec2(side + L.z * .17, L.y);
    float grain = vnoise(lay * vec2(67., 94.) + s * 17.);
    float fuzz = flecks(lay, .009, .0021, .0007, .72, s * 13., g);
    float cut = vnoise(lay * vec2(39., 14.) + s * 11.);
    float crease = vnoise(vec2(L.x * 17. + L.z * 11., L.y * 4.) + 31. * s);
    float seam = abs(side * .49 - abs(L.z) + .014 * L.y);
    float stitch = abs(fract((L.y + .08 * L.z) * 91.) - .5);
    float close = crowd(g * 52.);
    float body = smoothstep(.082,.16,length(L.xz));
    float join = body * penLine(seam, .0025, g);
    float thread = penLine(abs(seam - .006), .001, g) * penLine(stitch, .33, g * 91.);
    c *= .91 + .12 * crease + .046 * smoothstep(.44,.82,crease) + .08 * (cut - .5)
       + (.12 * (grain - .5) - .16 * fuzz) * close;
    dark = .43 * join + .13 * (1. - smoothstep(.1,.35,crease));
    light = .5 * body * close * thread + .13 * close * smoothstep(.61,.87,grain);
    if (pattern == 4) {
      // The two lips of the elbow crease taper in opposite directions.
      float curl = .014 * (cut - .5) + .004 * (grain - .5);
      float top = L.y + .043 + .5 * L.z + .19 * L.x - curl;
      float under = L.y - .064 - .41 * L.z + .32 * L.x + curl;
      float a = 1. - smoothstep(.012,.069,abs(L.z - .011));
      float b = 1. - smoothstep(.014,.074,abs(L.x + .022));
      float fold = min(abs(top), abs(under));
      float dye = a * (1. - smoothstep(.001,.017,abs(top)))
                + b * (1. - smoothstep(.002,.021,abs(under)));
      float join = abs(L.z + .006 * L.y);
      float wrist = smoothstep(.178,.204,L.y);
      c *= 1. - .27 * dye - .19 * wrist;
      dark += .26 * penLine(join,.0017,g) + .16 * penLine(fold,.002,g) * max(a,b);
      light += close * (.31 * a * penLine(abs(top + .013),.004,g)
             + .36 * b * penLine(abs(under - .015),.004,g)
             + .44 * penLine(abs(join - .005),.0009,g) * penLine(stitch,.29,g * 91.));
    }
    // Cast a wash under the horn toggles, straps and brass buttons.
    // Project each fastening into the panel it is sewn to.
    if (pattern > 0 && pattern <= 3 && L.z > .066) {
      bool brass = pattern == 3;
      float first = brass ? .042 : pattern == 1 ? .183 : .216;
      float spacing = brass ? .088 : .083;
      float row = clamp(floor((L.y - first) / spacing + .5), 0., brass ? 3. : 2.);
      float below = L.y - (first + spacing * row) + .007;
      vec2 d = vec2(side - (brass ? .069 : .048), below);
      float shadow = length(d * vec2(brass ? 1. : .73, 1.));
      float reach = brass ? .025 : .033;
      float touch = 1. - smoothstep(.011,reach,shadow);
      if (!brass) touch = max(touch, .69 * (1. - smoothstep(.008,.026,abs(below))) * (1. - smoothstep(.023,.04,side)));
      float tug = abs(below - .43 * (side - .048) - .007 * (cut - .5));
      float pinch = penLine(tug, .003, g) * (1. - smoothstep(.066,.113,side)) * smoothstep(.042,.066,side);
      c *= 1. - .39 * touch - .135 * pinch;
      light += .19 * penLine(abs(tug - .006),.0014,g) * (1. - smoothstep(.05,.113,side));
      if (pattern == 1) {
        float collar = L.y - .404 + .11 * L.x;
        c *= 1. - .23 * smoothstep(-.028,.014,collar) * (1. - smoothstep(.118,.183,side));
      }
    }
  } else if (kind == 24) {
    // Patch and flap have different depths, measured in their own
    // frames. Set the seam back from the turned edges at the front.
    float g = max(px, max(length(Lx), length(Ly)));
    bool flap = L.z > .0105;
    vec2 size = flap ? vec2(.107,.035) : vec2(.095,.088);
    vec2 xy = L.xy + .5 * size;
    float d = min(.5 * size.x - abs(L.x), xy.y);
    float thread = stitches(vec4(xy, size) * 6., g * 6.);
    float nap = vnoise(L.xy * vec2(63.,98.) + s * 17.);
    c *= .93 + .14 * nap + .1 * smoothstep(.002,.012,d);
    if (!flap) c *= .8 + .2 * smoothstep(.006,.022,.044 - L.y);
    dark = .28 * penLine(abs(d - .003), .0014, g);
    light = .63 * thread + .14 * penLine(abs(d - .001), .001, g);
  } else if (kind == 25) {
    // The limb rig stores lengths in hand spans. Derive the filter
    // from that frame to keep the stitches still as the wrist turns.
    float g = max(length(Lx), length(Ly));
    float turn = atan(L.x, L.z + .00001);
    bool cuff = s > 1.;
    float loop = turn * (cuff ? 42. : 36.) + L.y * 2.;
    float ridge = .5 + .5 * cos(loop);
    float nap = vnoise(vec2(L.x + .38 * L.z, L.y) * 18. + 8. * s);
    c *= .91 + (.19 * ridge + .12 * (nap - .5)) * crowd(6. * g);
    dark = .31 * crowd(8. * g) * smoothstep(.64,.95,1. - ridge);
    light = .13 * crowd(8. * g) * smoothstep(.64,.95,ridge);
    if (cuff) {
      float course = sin((L.y + .01 * ridge) * 131.);
      float binding = min(abs(L.y - .252), abs(L.y - .37));
      c *= .97 + crowd(g * 17.) * (.093 * course + .076 * ridge);
      dark += .31 * penLine(binding,.008,g);
      light += .19 * penLine(abs(binding - .01),.005,g);
    } else {
      // Scattered lighter stitches and a line of binding traced around
      // the finger pocket. Skip the medallion on the narrow thumb.
      float yarn = sin(38. * L.y + .93 * ridge + .58 * nap);
      c *= .99 + .093 * yarn * crowd(6. * g) + .09 * (nap - .5);
      if (s < .5) {
        vec2 q = vec2(L.x, L.y + .18);
        float border = abs(q.x) + .79 * abs(q.y);
        float medallion = penLine(abs(border - .31), .039, g) + .79 * penLine(border, .087, g);
        float binding = abs(L.z) + .17 * abs(q.y);
        light += crowd(1.4 * g) * (.68 * medallion + .29 * penLine(abs(binding - .18),.035,g));
        dark += .28 * penLine(abs(binding - .115),.032,g);
      }
    }
  } else if (kind == 26) {
    float g = max(px, max(length(Lx), length(Ly)));
    vec2 q = vec2(L.x + L.y * .61, L.z - .8 * L.y);
    float puff = vnoise(q * 63.);
    float yarn = vnoise(q * 198. + puff * 1.2);
    c *= .89 + .17 * puff;
    dark = crowd(g * 102.) * (.28 * smoothstep(.49,.82,yarn));
    light = crowd(g * 91.) * (.34 * smoothstep(.53,.79,1. - yarn));
  } else if (kind == 27) {
    float g = max(px, max(length(Lx), length(Ly)));
    float edge = max(abs(L.x), abs(L.y));
    float braid = .5 + .5 * cos(1580. * (L.x + .14 * L.y));
    c *= .86 + .24 * braid * crowd(g * 252.);
    light = .34 * penLine(abs(edge - .008), .0008, g) +
            .56 * (1. - smoothstep(.002,.003 + g,edge)) * crowd(g * 85.);
  } else if (kind == 6) { // metal: scuffs and one bright streak
    c *= 1. - .08 * washSoft(vnoise(vec2(L.x * 2.2, (L.y + L.z) * 3.1) + s * 33.), .62, px * 6.);
    dark = grainLines(L, Lx, Ly, s, .09, .22, .32, .003, .01) * .4;
    // A broad strip of reflected sky with a broken, polished edge.
    float g = max(px, max(length(Lx), length(Ly)));
    float polish = vnoise(vec2(L.x * 2., (L.y - L.z) * 9.) + 11. * s);
    float glint = penLine(abs(polish - .65), .035, g * 11.) * crowd(g * 8.);
    c *= mix(vec3(1.), vec3(.89,.96,1.09), washSoft(polish, .61, g * 12.) * crowd(g * 5.));
    light = max(.56 * glint, grainLines(L, Lx, Ly, s + .37, .13, .5, .3, .004, .0) * .5);
  } else if (kind == 7) { // rope: the lay of the strands
    // Uneven tension changes the tightness of each twist. Keep
    // the finest fibres to the sunlit shoulder of each strand.
    float g = pxOf(vec3(1., 1.1, 0.), Lx, Ly) / .031;
    float twist = (L.x + L.y * 1.1) / .031;
    float roll = sin(twist * .53 + 5. * s);
    float a = twist + .29 * roll + .16 * sin(44. * L.x + s);
    float soft = crowd(g);
    float ridge = 1. - smoothstep(.14,.46,abs(fract(a)-.51));
    float fibre = penLine(abs(fract(a*3. + roll*.22) - .5), .085, g*3.) * crowd(g*3.);
    dark = penLine(abs(a - floor(a + .5)), .111, g) * soft * (.46 + .12 * roll);
    light = (.21 + .09 * roll) * penLine(abs(fract(a)-.32), .137, g) * soft + fibre*ridge*.24;
    c *= 1. + (.19*ridge-.105)*soft;
  } else if (kind == 8) { // shingles: split shakes, each its own tone
    float a = L.x / .27 + s * 3.;
    float jit = (hash12(vec2(floor(a), s * 91.)) - .5) * .5;
    float a2 = a - jit;
    c *= .9 + .2 * hash12(vec2(floor(a2), s * 37.));
    float g = pxOf(vec3(1., 0., 0.), Lx, Ly) / .27;
    dark = penLine(abs(a2 - floor(a2 + .5)), .028, g) * crowd(g) * .75;
    dark = max(dark, grainLines(L, Lx, Ly, s, .06, .5, .3, .003, .01) * .3);
#ifdef CUTAWAY
  } else if (kind == 9 && s < 0.) { // glacial crag
    // Cross the fold on one oblique plane. Ochre feldspar and slate
    // catch on opposite sides of a dark, thin inclusion.
    vec2 q = vec2(L.x + L.z * .71, L.y - L.x*.28 + L.z*.19);
    float g = max(px, max(length(Lx), length(Ly)));
    vec2 side = vec2(L.z - L.x*.71,L.y + L.x*.04 - L.z*.16);
    vec4 chip = vnoise4(q*17. + s);
    vec4 grit = vnoise4(side*23. + chip.rg*.33);
    chip = mix(chip, grit, .54);
    // Small, irregular grains break the edges of the larger washes.
    vec4 salt = vnoise4(vec2(q.x + side.x*.3, q.y - .62*side.x)*71. + grit.yz);
    salt = mix(vec4(.5), salt, crowd(g*35.));
    vec2 seam = q*vec2(1.7,5.6) + s*7. + chip.xy*.19;
    vec4 layers = mix(vnoise4(seam),vnoise4(side*vec2(2.9,8.2) + chip.xy*.3),.44);
    float grain = layers.y*.51 + .27*layers.x + .18*chip.z + .04*salt.r;
    float rose = sin(s*5.1 + .89);
    float iron = washSoft(grain + rose*.05,.56,g*5.);
    c *= vec3(1.+.112*rose,1.+.021*rose,1.-.083*rose);
    c *= mix(vec3(.91,.94,.99), vec3(1.13,1.04,.9),iron);
    c *= .6 + .41*grain + .23*chip.a + .16*salt.a;
    c *= mix(vec3(.78,.74,.69),vec3(1.),smoothstep(.04,.24,salt.r));
    dark = .31 * penLine(abs(grain-.32),.013,g*4.) * crowd(g*5.);
    light = .34 * penLine(abs(grain-.69),.016,g*4.) * crowd(g*5.);
    // Drag a vein through the fractured rock. An iron shadow runs
    // underneath a broken quartz lip, widening into pale lenses.
    // A single joint per block. A different tilt on each face
    // and interrupted lengths keep parallel bars off the rock.
    float azimuth = s * 5.76;
    float dip = .79 * sin(s*2.71);
    vec3 across = normalize(vec3(cos(azimuth),dip,sin(azimuth)));
    float split = dot(L,across) + .27*rose;
    split += (layers.z-.5)*.14 + (chip.b-.5)*.052 + salt.r*.013;
    float taper = smoothstep(.42,.71,layers.a+.13*(chip.g-.5)) * crowd(4.*g);
    dark = max(dark,.83*taper*penLine(abs(split+.013),.008,g*1.4));
    light = max(light,.91*taper*penLine(abs(split),.004+.018*chip.x,g*1.4));
    // A second, dry fracture is displaced where it crosses the vein.
    float fault = dot(L,vec3(-across.z,.54,across.x)) - .11*rose;
    fault += .104*(layers.r-.5) + .034*chip.g + .046*smoothstep(-.03,.03,split);
    float breakage = smoothstep(.24,.57,grain) * crowd(4.*g);
    dark = max(dark,.73*breakage*penLine(abs(fault),.004+.008*grit.b,1.56*g));
    light = max(light,.56*breakage*penLine(abs(fault+.015),.002+.005*chip.a,1.5*g));
    // Dripping cracks carry a muted olive wash into the granite.
    // Fray the margins with fine grains instead of drawing a contour.
    float soak = vnoise(vec2(q.x*11. + side.x*4., L.y*2.3) + chip.rg*.61);
    float damp = 1. - smoothstep(-1.02, .39, L.y + .45*(grit.x-.5));
    float hairline = min(abs(split),abs(fault));
    float seep = 1. - smoothstep(.014,.23,hairline);
    float wet = .44*damp + .54*seep + .24*soak;
    c *= mix(vec3(1.),vec3(.52,.58,.53),wet*(.38+.41*soak));
    float crust = .36*layers.b + .24*chip.x + .14*grit.y + .12*chip.z + .14*salt.y;
    float root = smoothstep(.55,.69,crust + .23*wet - .085);
    vec3 ochre = mix(vec3(.065,.13,.042),vec3(.43,.38,.117),.5*grit.y+.5*salt.g);
    c = mix(c,ochre,.8*root*fine);
    light = max(light,.37*root*flecks(side,.044,.007,.004,.64,s*.72,g));
    // Small fragments of feldspar glitter through the shadow wash.
    float chips = flecks(q,.067,.007,.002,.36,s*2.17,g);
    dark = max(dark,.29 * chips);
    float mica = flecks(side,.045,.005,.002,.37,s*6.3,g);
    light = max(light,.31*mica);
    // Fine fracture following the quartz, offset where the vein breaks.
    float fork = abs(split-.054-.053*(grit.r-.5));
    light = max(light,.52*penLine(fork,.007,1.9*g)*taper*smoothstep(.41,.67,chip.r));
#endif
  } else if (kind == 9) { // stone: speckle and one crack
    vec2 q2 = vec2(L.x + L.z * .6, L.y - L.z * .4);
    float gq = length(abs(vec2(Lx.x + Lx.z * .6, Lx.y - Lx.z * .4)) + abs(vec2(Ly.x + Ly.z * .6, Ly.y - Ly.z * .4))) * .7071;
    // Broken quartz seams between iron-stained layers of granite.
    vec2 strata = vec2(q2.x * 1.35, (q2.y + q2.x * .28) * 6.) + s * 13.;
    vec2 vein = vnoise4(strata).rg;
    float g = max(gq, px);
    float cut = vein.x + .13 * vein.y;
    float depth = washSoft(cut, .47, g * 8.) * crowd(g * 4.);
    c *= mix(vec3(1.04,1.04,1.06), vec3(.92,.85,.81), depth);
    dark = max(flecks(q2, .05, .008, .004, .5, s * 7., gq) * .45, wander(q2 + s * 13., 5., g) * .5);
    light = .64 * penLine(abs(cut - .52), .031, g * 7.) * crowd(g * 5.) * smoothstep(.3, .68, vein.y);
  } else if (kind == 10 || kind == 20) { // driftwood: silvered, long checks
    if (kind == 20) {
      // All parts share the trunk frame. Surface staining follows the
      // old high-water mark, with a fine moss edge above the dark wood.
      float tide = vnoise(L.yz * 14.) - .5;
      float streak = vnoise(vec2(dot(L.yz,vec2(37., 23.)), L.x * 2.6));
      float stain = L.x - .24 + .13*tide + .14*(streak-.5);
      float edge = smoothstep(-.06,.06,stain);
      c *= mix(vec3(.36,.54,.58),vec3(1.06,1.01,.95),edge);
      float moss = (1. - smoothstep(.014, .097, abs(stain-.058))) * smoothstep(.27,.62,streak);
      c = mix(c, vec3(.115,.134,.045), moss*.81);
      c *= .75 + .48*streak;
    }
    c *= 1. - .06 * washSoft(vnoise(vec2(L.x * .7, (L.y + L.z) * 6.) + s * 11.), .6, px * 12.);
    dark = grainLines(L, Lx, Ly, s, .04, .55, .58, .003, .035) * .5;
  } else if (kind == 11) { // birch: dark lenticels across the trunk
    vec2 paper = vec2(L.x, .77*L.y + .49*L.z);
    float grain = vnoise(vec2(dot(L.yz,vec2(-.53,.87)),L.x)*vec2(19.,15.) + 27.*s);
    float g = max(px, max(length(Lx), length(Ly)));
    float fold = vnoise(paper * vec2(12.,19.) + s * 17.);
    // Fine interrupted peels. Shorten the marks around the
    // circumference so they do not read as rings on a thin stem.
    float scar = vnoise(paper * vec2(28.,20.) + fold * .84 + s * 31.);
    float lifted = washSoft(scar+.19*grain, .85, 25. * g) * crowd(g * 13.);
    c *= mix(vec3(1.), vec3(.41,.32,.29), lifted * (.27+.6*fold));
    c *= mix(vec3(.9,.84,.81), vec3(1.07,1.07,1.02),fold);
    vec3 roll = L;
    roll.x += .026 * (grain - .5);
    dark = crossTicks(roll, Lx, Ly, s, .092, .091, .58, .006) * (.17 + .67*fold);
    dark += crossTicks(roll, Lx, Ly, s + .37, .048, .065, .43, .003) * .46;
    light = .76 * penLine(abs(scar+.19*grain - .78), .052, 25. * g) * crowd(g * 13.);
  } else if (kind == 12) { // paint: brush drag along the piece, a few worn scratches
    c *= .965 + .07 * vnoise(vec2(L.x * .7, (L.y * .9 + L.z * .8) * 11.) + s * 29.) * (1. - smoothstep(.01, .03, px));
    dark = grainLines(L, Lx, Ly, s, .075, .45, .26, .0028, .012) * .42;
    light = grainLines(L, Lx, Ly, s + .5, .11, .3, .2, .0035, .02) * .4;
  } else if (kind == 13) { // siding: board lines
    float per = max(s, .05);
    float a = Oy / per;
    float g = gOy / per;
    float board = hash12(vec2(floor(a), s * 71.));
    c *= 1. + (board - .5) * .26 * crowd(g);
    dark = penLine(abs(a - floor(a + .5)), .05, g) * crowd(g) * .75;
    light = penLine(abs(fract(a) - .135), .035, g) * crowd(g) * .29;
  } else if (kind == 14) { // patch: a running stitch round the edge
    dark = stitches(T, max(abs(Lx.x) + abs(Ly.x), abs(Lx.y) + abs(Ly.y))) * .8;
  } else if (kind == 15) { // cane seat: a woven lattice
    vec2 a = vec2(L.x + L.z, L.x - L.z) / .03;
    vec2 g = vec2(pxOf(vec3(1., 0., 1.), Lx, Ly), pxOf(vec3(1., 0., -1.), Lx, Ly)) / .03;
    float l1 = penLine(abs(a.x - floor(a.x + .5)), .12, g.x);
    float l2 = penLine(abs(a.y - floor(a.y + .5)), .12, g.y);
    dark = max(l1, l2) * crowd(max(g.x, g.y)) * .45;
  } else if (kind == 16) { // soil in the planters: crumbs
    dark = flecks(L.xz, .045, .008, .005, .6, s * 3., length(abs(Lx.xz) + abs(Ly.xz)) * .7071) * .5;
  } else if (kind == 31) {
    // The surface carries its own comb lines. Vary the pressure along each
    // stroke and run a finer, shorter stroke beside a few of the broad ones.
    float g = max(px, max(length(Lx.xy), length(Ly.xy)));
    vec2 p = L.xy + s * .3;
    p.x += .009 * sin(44. * p.y + 16. * p.x) + .003 * sin(97. * p.y + 45. * p.x);
    float tooth = vnoise(p * vec2(1050., 320.));
    vec2 q = p / vec2(.016, .091);
    q.x += .045 * (tooth - .5);
    float k = floor(q.x);
    q.y += hash12(vec2(k, s)) * 13.;
    float r = hash12(floor(q) + s);
    vec2 d = fract(q) - .5;
    float taper = max(0., 1. - d.y * d.y * (4. + r * 5.));
    float w = g / .016;
    float broad = penLine(abs(d.x + .1), taper * (.075 + .11 * r), w);
    float flick = penLine(abs(d.x - .17 - .3 * r * d.y), taper * .044, w);
    float strength = crowd(w) * fine * (.55 + .8 * tooth);
    strength *= 1. - .55 * smoothstep(.18, .65, c.g);
    c *= 1. + strength * (((r < .52 ? -.38 : .41) * broad + .29 * flick) * taper
      + .18 * (vnoise(p * vec2(250., 25.)) - .5));
  } else if (kind == 19) { // leather: burnished creases and pores in the hide
    vec2 hide = vec2(L.x + .6 * L.z, L.y - .7 * L.z) + s * 5.;
    float g = max(px, max(length(Lx), length(Ly)));
    float crease = vnoise(hide * vec2(4., 13.)) - .5;
    c *= 1. + crease * .4 * crowd(g * 9.);
    dark = .42 * flecks(hide, .021, .002, .0017, .48, s, g);
    light = .2 * penLine(abs(crease - .19), .048, g * 15.) * crowd(g * 12.);
  }
  dark *= fine;
  light *= fine;
  c = mix(c, mix(c * .42, vec3(.165, .169, .2), .28), dark);
  c = mix(c, mix(c, vec3(.99, .97, .92), .5), light);
  return c;
}

// pen hatching in the shadow tone: parallel cuts through the object, so the lines follow its form.
// c: dot(objectPosition, HATCH_DIR), g: metres of c per pixel, along: a coordinate along the lines.
// The spacing is picked per octave from the pixel size: as you back away every other line fades out.
const vec3 HATCH_DIR = vec3(.602, .68, .418);
const vec3 HATCH_ALONG = vec3(-.749, .663, 0.);
float hatchLines(float c, float g, float along, float sc){
  g += 1e-6;
  float l = log2(7.5 * sc * g / .02);
  float l0 = floor(l);
  float f = l - l0;
  float per = .02 * exp2(l0);
  float a = c / per;
  float k = floor(a + .5);
  float w = mix(1., 1. - smoothstep(.15, .85, f), mod(k, 2.));
  float line = penLine(abs(a - k) * per, .62 * sc * g, g);
  float br = vnoise(vec2(k * per * 365., along / (per * 7.5)));
  return line * w * smoothstep(.3, .52, br);
}
`;
