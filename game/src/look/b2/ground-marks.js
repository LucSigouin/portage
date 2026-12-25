// Extra pigment over the terrain washes. All distances and seeds belong to the
// ground. The caller supplies the screen footprint before the material split.
export const GROUND_MARKS = /* glsl */ `
// The track runs across the wet margin with alternate feet on either side
// of the trail. Each species leaves a different print in the lake sand.
float wolfPad(vec2 p) {
  vec2 side = vec2(p.x, abs(p.y));
  vec2 toe = side - vec2(.043,.016);
  vec2 outer = side - vec2(.018,.046);
  vec2 heel = side - vec2(-.027,.0);
  float bulb = length(heel * vec2(1.16,1.)) - .038 + .008 * smoothstep(.0,.02,heel.y + heel.x * .33);
  float heelLobe = length(side - vec2(-.043,.021)) - .018;
  float nails = min(length((toe - vec2(.027,.001)) * vec2(.65,1.)), length((outer - vec2(.024,.004)) * vec2(.65,1.))) - .005;
  float toes = min(length(toe * vec2(.71,1.)), length(outer * vec2(.84,1.))) - .014;
  return min(min(bulb, heelLobe), min(nails, toes));
}

// Three spread toes leave a connecting web. The outside toe is
// shorter on the alternating foot and a small heel sinks in deeper.
float gullFoot(vec2 p, float side) {
  p.y *= side;
  p.x += .023;
  float w = abs(p.y);
  float longToe = .053 + .005 * sign(p.y);
  float web = max(w - .83 * p.x, p.x - longToe + .013 * sin(w * 74.));
  float toe = length(vec2(p.x - clamp(p.x,.0,.063), w)) - .006;
  float ankle = length(p * vec2(.8,1.)) - .011;
  return min(ankle, min(toe, web));
}

// A deep split hoof fans out at the heel. The two small marks
// behind it only show where a heavy step bit through damp gravel.
float mooseHoof(vec2 p, float pressure) {
  vec2 q = vec2(p.x, abs(p.y));
  float breadth = .024 - .011 * smoothstep(.01,.067,q.x);
  float cleft = .032 - .011 * smoothstep(-.026,.064,q.x);
  float hoof = length(vec2(q.x * .32, q.y - cleft)) - breadth;
  float spur = length((q - vec2(-.098,.04)) * vec2(.73,1.)) - .013 * pressure;
  return min(hoof,spur);
}

float toeLine(vec2 p, vec2 toe) {
  float t = clamp(dot(p,toe) / dot(toe,toe),0.,1.);
  return length(p - toe * t) - mix(.008,.0035,t);
}

// The long middle toe points ahead. No web joins the toes of a heron.
float heronFoot(vec2 p, float side) {
  p.y *= side;
  p.x += .024;
  float a = min(toeLine(p, vec2(.102,.0)), toeLine(p, vec2(-.061,-.014)));
  float b = min(toeLine(p, vec2(.053,.07)), toeLine(p, vec2(.063,-.055)));
  return min(a,b);
}

float otterFoot(vec2 p, float side) {
  p.y *= side;
  vec2 paw = vec2(p.x, abs(p.y));
  float ball = length(vec2(1.26 * (paw.x + .012),paw.y)) - .033;
  float middle = length((p - vec2(.036,.001)) * vec2(.72,1.)) - .009;
  float pair = length((paw - vec2(.029,.022)) * vec2(.8,1.)) - .009;
  float outer = length((paw - vec2(.01 + .075 * p.y,.038)) * vec2(.76,1.)) - .008;
  return min(min(ball,middle), min(pair,outer));
}

vec3 shoreTracks(vec3 sand, vec2 p, float g, float kind, float cover) {
  if (g > .046 || abs(p.x) > 5.6) return sand;
  float stride = kind == 5. ? .32 : kind == 3. ? .78 : kind == 2. ? .26 : .57;
  float stepNo = floor(p.x / stride + .5);
  float ink = hash12(vec2(stepNo, kind + .21));
  float x = (stepNo + .18 * (ink - .5)) * stride;
  float side = 2. * mod(stepNo, 2.) - 1.;
  float y = kind == 2. ? 1.22 + .19 * sin(2. * x) + .052 * side
                       : 1.54 + .33 * sin(x * 1.08) + .07 * side;
  if (kind == 3.) y = 1.48 + x * .34 + side * .133;
  if (kind == 4.) y = 1.16 + .12 * side - x * .24;
  if (kind == 5.) {
    float slide = p.y - (1.39 + .24 * sin(p.x * 1.34) + .044 * sin(p.x * 5.4));
    float streak = penLine(abs(slide), .031, g) * smoothstep(-.8,.8,sin(3.5 * p.x));
    sand *= 1. - .28 * cover * streak;
    y = 1.39 + .24 * sin(x * 1.34) + side * .092;
  }
  vec2 d = p - vec2(x, y);
  if (dot(d,d) > .024) return sand;
  float curl = .36 * cos(x * 1.08) + .23 * (ink - .5);
  if (kind == 3.) curl = .34 + .14 * side;
  if (kind == 4.) curl = -.24 + side * .14;
  d = mat2(1.,-curl,curl,1.) * d * (.88 + .21 * ink);
  float mark = kind == 5. ? otterFoot(d, side) :
               kind == 4. ? heronFoot(d, side) :
               kind == 3. ? mooseHoof(d, smoothstep(.26,.45,ink)) :
               kind == 2. ? gullFoot(d, side) : wolfPad(d);
  float fade = cover * (.67 + .33 * ink) * (1. - smoothstep(.013,.046,g));
  float edge = 1. - smoothstep(-g, g + .0012,mark);
  float ridge = penLine(abs(mark - .004), .003, g);
  sand *= 1. - .63 * fade * edge;
  sand += vec3(.155,.118,.075) * fade * ridge;
  return sand;
}

// Which way the sand comes on, and how much of it to the metre. It thins out
// round a landing in a ring, and up from the water along any other beach. The
// screen could tell, but not inside a branch: see trailTurn() for the lane.
vec2 sandward(vec2 p) {
  vec2 to = uLanding.xy - p;
  if (dot(uLanding.zw,uLanding.zw) < .5 || dot(to,to) > 196.) to = 20. * vN.xz;
  return .17 * to / max(length(to),1.);
}

// How far up a stone this spot is, so that grass hides only its foot.
float upon = 0.;

// One small stone, half sunk, drawn as if it stood there: half an egg that
// the line of sight meets where it would. So it bulges from any camera and
// never reads as a hole. d: metres of ground from its middle, long: which way
// it lies, R: half its length, H: how far it stands proud.
vec3 pebble(vec3 base, vec2 d, vec2 long_, float R, float H, vec3 paint, float load, float lap) {
  vec3 sight = cameraPosition - vWorld;
  float reach = max(length(sight.xz),.001), px = length(sight) * uPxK;
  vec2 away = -sight.xz / reach;
  float climb = max(sight.y / reach - dot(vN.xz,away) / max(vN.y,.3),.06);
  vec3 sun = -normalize(vec3(uShadeMatrix[0].z,uShadeMatrix[1].z,uShadeMatrix[2].z) + vec3(0.,-1e-5,0.));
  // From here on in the stone's own frame, along it and across. Few numbers to
  // carry: what this routine holds on to slows down every pixel of the ground.
  mat2 lie = mat2(long_.x,-long_.y,long_.y,long_.x);
  d = lie * d; away = lie * away; sun.xz = lie * sun.xz;
  vec2 slant = .9 * H * sun.xz / max(sun.y,.3);
  // Most of its patch is clear of the stone and of its shade.
  float span = 1.3 * R + max(H / climb,length(slant)) + px / climb;
  if (dot(d,d) > span * span) return base;
  vec2 size = 1. / vec2(R,.74 * R), q = d * size, w = away * size;
  float dusk = 1. - .52 * load * (1. - smoothstep(.72,1.06 + px / (climb * R),length((d + slant) * size)));
  base *= mix(vec3(1.,.95,.86),vec3(1.),dusk) * dusk;
  // No stone is a true egg. Flatten one flank and push another out, as long as
  // it is seen from above: from low down the foot would part from the back.
  vec2 u = q / max(length(q),1e-4), odd = sin(vec2(91.,57.) * paint.xz + 40. * R) * smoothstep(.55,1.5,climb * R / H);
  q *= 1. + .1 * odd.x * (u.x * u.x - u.y * u.y) + .14 * odd.y * u.x * (4. * u.x * u.x - 3.) + .11 * odd.x * odd.y * u.y * (4. * u.y * u.y - 3.);
  float a = dot(w,w) + climb * climb / (H * H), b = dot(w,q), c = dot(q,q) - 1., D = b * b - a * c;
  if (D <= 0. || b < 0. && c > 0.) return base;
  // Pixels in from its outline, at the foot or on the far side.
  vec2 steep = (b < 0. ? q : a * q - b * w) * size;
  float edge = (b < 0. ? -c : D) / (2. * px * max(length(vec2(dot(steep,vec2(-away.y,away.x)),dot(steep,away) * sqrt(1. + 1. / (climb * climb)))),1e-6));
  float s = (b + sqrt(D)) / a;
  vec3 N = normalize(vec3((q - w * s) * size,climb * s / (H * H)));
  float lam = dot(N,sun.xzy);
  // Three tones: the side away from the sun, the top under the sky, the sun.
  vec3 stone = paint * mix(vec3(.52,.56,.65),vec3(.86,.88,.92),smoothstep(.4,.62,N.z + .4 * lam));
  stone = mix(stone,paint * vec3(1.16,1.12,1.03),smoothstep(.5,.68,lam));
  // The crown lies under the open sky, the foot does not.
  stone *= .82 + .21 * smoothstep(.25,.97,N.z);
  stone *= 1. - (.58 - .33 * smoothstep(.2,.75,lam)) * (1. - clamp(edge - .7,0.,1.));
  if (lap > 0.) {
    // Moss creeps up from the ground, ragged, and lichen dots what is left.
    vec4 crust = vnoise4((d - s * away + .8 * R * N.xy) * 21. + 57. * paint.xy);
    float age = smoothstep(.04,.12,lap);
    stone *= 1. + .3 * (crust.y - .5);
    stone = mix(stone,vec3(.62,.65,.5) * (.55 + .6 * lam),.6 * age * smoothstep(.6,.68,crust.z));
    stone = mix(base * (.6 + .4 / dusk) * mix(vec3(.6,.7,.58),vec3(1.,1.06,.86),smoothstep(.1,.7,lam)),stone,
      smoothstep(lap - .06,lap + .06,climb * s / H + .5 * age * (crust.x - .5)));
  }
  upon = max(upon,clamp(edge,0.,1.) * load * smoothstep(.15,.4,climb * s / H));
  return mix(base,stone,clamp(edge,0.,1.) * load);
}

// Polished gravel left in drifts and along the last high-water mark. All of it
// goes by the middle of a stone: the caller's own amount changes from one side
// of a stone to the other, and cut them in two.
vec3 beachFlint(vec3 sand, vec2 p, float g, vec2 sun, float amount, out float mineralMask) {
  mineralMask = 0.;
  const mat2 turn = mat2(.8, .6, -.6, .8);
  vec2 q = turn * p / .43;
  vec2 cell = floor(q);
  float r = hash12(cell + 41.);
  if (r > .46) return sand;
  vec2 shift = vec2(hash12(cell - 37.), hash12(cell + .77)) - .5;
  vec2 u = normalize(shift + vec2(.0001, .0));
  vec2 d = (fract(q) - .5 - .3 * shift) * .43, off = d * turn;
  // How far up the beach it lies, and how sandy it is there.
  float h = vWorld.y + dot(vN.xz,off) / max(vN.y,.3);
  float sandy = (vColor.r - dot(sandward(vWorld.xz),off)) * (1. - smoothstep(.75,1.15,h));
  if (sandy < .56) return sand;
  // The big ones lie in the thick of a drift, or down by the water.
  vec4 wave = vnoise4((cell + .5) * .176 + 23.);
  float drift = max(smoothstep(.5,.66,.7 * wave.y + .3 * wave.w),.7 - smoothstep(.1,.36,h)), rank = hash12(cell - 8.);
  float size = (.045 + .22 * rank * rank * (.35 + .65 * drift)) * smoothstep(0.,.05,.012 + .46 * drift - r);
  // Smaller where the sand gives out.
  size *= smoothstep(.56,.68,sandy);
  // It goes once it is down to a pixel or two. A small stone up close is as
  // solid as a large one.
  float lod = smoothstep(.8,2.4,.43 * size / g);
  if (lod <= 0.) return sand;
  float R = size * .43, room = max(.215 - .3 * .43 * max(abs(shift.x),abs(shift.y)) - R,.012);
  float high = min(.5 * R,.8 * room) * (.42 + .58 * fract(9.7 * r)), kind = hash12(cell + 27.);
  // Slate, buff and rose granite, and now and then one of white quartz.
  vec3 mineral = kind > .9 ? vec3(.86,.83,.76) : kind > .62 ? vec3(.68,.49,.4) : mix(vec3(.31,.33,.36),vec3(.72,.66,.54),kind / .62);
  mineralMask = lod * (1. - smoothstep(.9,1.1,length(d) / R));
  sand = pebble(sand,d * turn,u * turn,R,high,mineral,lod,0.);
  // Most have a chip or two of their own kind lying against them.
  for (int j = 0; j < 2; j++) {
    vec2 k = vec2(hash12(cell + 5.3 + 9.1 * float(j)),hash12(cell - 61.7 + 7.7 * float(j)));
    float small = R * (.28 + .3 * k.y), turned = 6.28 * k.x;
    vec2 to = vec2(cos(turned),sin(turned)), mid = .3 * .43 * shift + (.95 * R + small) * to;
    float left_ = .21 - max(abs(mid.x),abs(mid.y)) - small;
    if (left_ < .3 * small || k.y > .8) continue;
    vec2 e = d - (.95 * R + small) * to;
    sand = pebble(sand,e * turn,to.yx * vec2(-1.,1.) * turn,small,min(.55 * small,.8 * left_),mineral * (.85 + .3 * k.x),lod * smoothstep(.8,2.,small / g),0.);
    mineralMask = max(mineralMask,lod * (1. - smoothstep(.9,1.1,length(e) / small)));
  }
  return sand;
}

// Small broken stuff bedded in sand or soil: chips no longer than a finger nail, of
// four or five colours, most of them sunk to the shoulders. amount: how thick.
vec3 gritBed(vec3 base, vec2 p, float g, float amount) {
  float near = 1. - smoothstep(.006,.014,g);
  if (near * amount < .01) return base;
  for (int k = 0; k < 2; k++) {
    float grid = k == 0 ? .058 : .033;
    vec2 q = (k == 0 ? mat2(.8,.6,-.6,.8) : mat2(.36,.93,-.93,.36)) * p / grid, cell = floor(q);
    vec4 r = textureLod(tNoise,(cell + vec2(33.5,201.5) + 40. * float(k)) / 256.,0.);
    if (r.w > amount) continue;
    vec2 e = vec2(cos(6.28 * r.z),sin(6.28 * r.z)), d = (q - cell - .5 - .4 * (r.xy - .5)) * grid;
    float R = grid * (.07 + .3 * r.x * r.x * r.x + .05 * r.y), wide = .58 + .4 * fract(7. * r.y);
    vec2 u = vec2(dot(d,e),dot(d,vec2(-e.y,e.x)) / wide);
    float far = length(u) * (1. + .16 * sin(3. * atan(u.y,u.x) + 9. * r.x)), aa = .8 * g + .0006;
    base *= 1. - .22 * near * (1. - smoothstep(.8 * R,1.4 * R + aa,length(u + e.yx * .3 * R)));
    float hue = fract(11.3 * r.x + 3.1 * r.y);
    vec3 chip = hue < .4 ? mix(vec3(.4,.385,.37),vec3(.56,.51,.44),2.5 * hue) : hue < .8 ? vec3(.62,.51,.37) : hue < .9 ? vec3(.58,.42,.33) : vec3(.86,.82,.72);
    base = mix(base,chip * (.8 + .36 * smoothstep(-.4,.7,d.x / R * uLightDir.x + d.y / R * uLightDir.z)) * (.45 + 1.1 * min(dot(base,vec3(.3,.5,.2)),.6)),.9 * near * (1. - smoothstep(R - aa,R + aa,far)));
  }
  return base;
}

// Bare soil: laid down in three tones that each dried with an edge, crumbly, with
// hair roots over it. amount: how much of this spot it is.
vec3 openSoil(vec3 base, vec2 p, float g, float amount) {
  float near = 1. - smoothstep(.02,.06,g);
  if (near * amount < .02) return base;
  vec4 a = vnoise4(p * 2.3 + 17.), b = vnoise4(p * 8.7 + 1.5 * a.xy), c = vnoise4(p * 31. + b.zw);
  float t = .5 * a.x + .32 * b.x + .18 * (g < .02 ? c.x : .5), aa = .02 + 2. * g;
  vec3 soil = base * mix(vec3(.76,.74,.74),vec3(1.),washSoft(t,.47,aa));
  soil = mix(soil,soil * vec3(1.3,1.22,1.1) + vec3(.012,.008,.003),washSoft(t,.57,aa));
  soil *= 1. - .3 * (penLine(abs(t - .47),.006,aa * .6) + .7 * penLine(abs(t - .57),.005,aa * .6));
  // Hair roots and bits of stalk.
  float root = penLine(abs(b.y - .5 + .1 * (c.y - .5)),.012,1.2 * g * 8.7) * smoothstep(.52,.66,a.z) * (1. - smoothstep(.006,.014,g));
  soil = mix(soil,soil * vec3(.5,.42,.36),.7 * root);
  base = mix(base,soil,near * amount);
  return gritBed(base,p,g,amount * .3 * smoothstep(.45,.62,a.w));
}

vec3 groundScatter(vec3 base, vec2 p, float g, float abundance, float leaves);
vec3 fallenNeedles(vec3 base, vec2 p, float g, float density);
vec3 bedded(vec3 rock, vec2 p, float shade, vec4 a, vec4 b, float g);

// Long joints in bare rock, with short spurs that die out before they
// reach the next one. jointAt() in understory.ts plants along the same
// lines, so change both together. Straight runs, sudden kinks.
// x: signed metres to a joint, y: metres to a spur, w: the number of the
// slab, z: soil. Up to 1 it fills the crack, up to 2 it spreads out of it.
float kink(float t) { return abs(fract(t) - .5) * 4. - 1.; }
// Where heath spreads out from the joints: a few broad islands with long
// stretches of clean rock between. Nothing on the walk or the harvest there.
float heathSpread(vec2 p) {
  return (.5 + .5 * sin(.19 * p.x + .07 * p.y + 1.1 + 1.4 * sin(.12 * p.y - .08 * p.x + 2.)))
    * smoothstep(2.6,5.,abs(p.x)) * smoothstep(2.8,5.,length(p - vec2(7.5,34.3)));
}
// Two shallow pans in the open rock by the landing hold soil of their own.
// Metres out from the edge.
float soilPan(vec2 p) {
  return min(length(vec2(.84 * (p.x + 3.9),p.y - 14.6)) - .95, length(vec2(p.x + 8.1,.8 * (p.y - 8.6))) - .8)
    + .17 * sin(2.3 * p.x + 1.1 * p.y) + .1 * sin(3.1 * p.y - 2.7 * p.x);
}
vec4 rockJoints(vec2 p) {
  float t = .62 * p.x + .785 * p.y;
  float a = .785 * p.x - .62 * p.y + .85 * kink(.061 * t + .2) + .32 * kink(.17 * t + .37);
  float m = a / 8.2 + .17 * sin(.39 * a + .7);
  float k = floor(m + .5), slab = floor(m);
  float along = (m - k) / (.122 + .0663 * cos(.39 * a + .7));
  float b = .36 * p.x + .93 * p.y + 5.3 * fract(.618 * slab + .13) + .42 * kink(.19 * a + .3);
  float n = b / 9.7 + .15 * sin(.33 * b + 2.);
  float j = floor(n + .5);
  float spur = abs(n - j) / (.103 + .0495 * cos(.33 * b + 2.));
  spur += 9. * step(fract(.414 * slab + .732 * j), .36) + 2.6 * smoothstep(.38,.86,m - slab);
  float damp = .5 + .42 * sin(.37 * t + 2.4 * k) + .3 * sin(.91 * t - 1.3 * k);
  // Boots keep the crossing worn down to a crack.
  float soil = clamp(damp,0.,1.) * (.34 + .66 * smoothstep(.8,2.8,abs(p.x)));
  float isle = heathSpread(p);
  soil += smoothstep(.58 - .4 * isle,1. - .24 * isle,damp) * (.1 + 1.2 * isle);
  soil = max(soil,1.5 - 1.5 * smoothstep(.3,1.2,soilPan(p)));
  return vec4(along, spur, soil, slab);
}

// Metres out from the edge of the peat, below zero inside it. A wide bed
// lies more to one side of its joint, with bays and headlands of its own.
// Twin of bed in jointAt().
float peatEdge(vec4 joint, vec2 p) {
  float deep = max(0.,joint.z - 1.), k = joint.w + step(joint.x,0.);
  float crack = min(joint.z,1.);
  float bays = .46 * sin(1.13 * p.x - .62 * p.y + k) + .2 * sin(.71 * p.x + 1.87 * p.y);
  return min(soilPan(p), abs(joint.x - .6 * deep * sin(2.7 * k + 1.)) - .05 - .62 * crack * crack - deep * (1.7 + bays));
}

// Grass is painted on the ground as if it stood there: a blade covers the
// ground that a standing one would hide from here. So it holds its place when
// the camera moves, and it costs no plant.
struct Stance { vec2 away, across; float climb, lean, px, lit; };
Stance stanceAt(vec3 P, vec3 n) {
  vec3 sight = cameraPosition - P;
  float reach = max(length(sight.xz),.001);
  vec2 away = -sight.xz / reach, across = vec2(-away.y,away.x);
  // Height gained per metre of ground behind the foot of a blade. Over uneven
  // ground a foot to one side stands higher or lower as well.
  return Stance(away,across,max(sight.y / reach - dot(n.xz,away) / max(n.y,.3),.05),dot(n.xz,across) / max(n.y,.3),
    length(sight) * uPxK,dot(uLightDir.xz,across) < 0. ? -1. : 1.);
}

// One tuft of it, every blade drawn for itself: its own height, bow, width and
// tone, a line of ink along it, and one side in its own shade. size: half the
// width of its foot, its height, the width of a blade, how far they splay. bow:
// how far the wind has it over.
vec3 tuft(vec3 base, vec2 d, Stance s, vec4 r, vec4 size, float bow, float load, vec3 dark, vec3 light, vec4 dry) {
  float side = dot(d,s.across), up = dot(d,s.away) * s.climb - s.lean * side, tall = size.y, foot = min(size.x,.32 * tall + .012);
  if (up > 1.9 * tall || abs(side) > foot + (.5 + 1.3 * size.w + abs(bow)) * tall) return base;
  // It stands in a little shade of its own.
  // That ends before the cell does, or the cell would show.
  float pool = max(0.,1. - dot(d,d) / ((foot + .035) * (foot + .035)));
  base *= 1. - load * .27 * pool * vec3(1.,.8,.86);
  if (up < -.01) return base;
  // No blade leans out as far as this, nor stands so high.
  if (abs(side) > foot + max(up,0.) * (.8 + 1.4 * (size.w + abs(bow))) + .01) return base;
  // A loop whose end is worked out for each spot makes the whole of this shader
  // seven times as slow, wherever it runs. Count to a fixed number and leave early.
  // Some stand in a fan, some the wind has laid all one way with their tips
  // hanging, and of some there is little left but a few stiff straws.
  float habit = fract(r.y * 13.7 + r.z * 5.3), swept = step(.36,habit) * step(habit,.8), stiff = step(.8,habit), apart = .95 - .62 * swept - .3 * stiff;
  if (swept > 0.) bow = clamp(bow * 1.3 + (bow < 0. ? -.3 : .3),-.85,.85);
  int many = up > 1.06 * tall ? 0 : 5 + int(3.5 * fract(r.z * 5.7 + r.x) * smoothstep(.04,.09,tall)) - 2 * int(stiff);
  float inked = .5 * (1. - smoothstep(.007,.017,s.px));
  for (int i = 0; i < 8; i++) {
    if (i >= many) break;
    float k = float(i), at = 2. * fract(.618034 * k + r.w) - 1.;
    vec4 b = fract(vec4(5.31,9.73,7.17,3.91) * r.yzwx + k * vec4(.618034,.414214,.732051,.236068) + .37);
    float h = tall * (.26 + .4 * b.x + .4 * b.x * b.x) * (1. - .3 * at * at);
    if (up > h) continue;
    float t = up / h, lean = size.w * at * (1. - .55 * swept) + bow + apart * (b.y - .5), arch = lean * (.1 + .8 * b.z) + .25 * (b.w - .5);
    float slope = .5 * lean + 3. * arch * t * t, x = .8 * foot * at + h * t * (.5 * lean + arch * t * t);
    float off = (side - x) * inversesqrt(1. + slope * slope), half_ = max(size.z * (.62 + .7 * b.w) * (.52 + 1.05 * t) * (1. - t * t),.36 * s.px);
    float line = penLine(abs(off),half_ + .0022 + .3 * s.px,s.px);
    if (line < .01) continue;
    float straw = step(b.z,dry.w);
    vec3 paint = mix(mix(dark,light,(.12 + .88 * t) * (.34 + .66 * b.w * b.w)),dry.rgb * (.5 + .5 * t),straw);
    paint *= 1. - .3 * smoothstep(-.3,.7,-s.lit * off / half_) * (1. - smoothstep(.5,1.2,s.px / half_));
    base = mix(base,.42 * dark,load * inked * line);
    base = mix(base,paint,load * penLine(abs(off),half_,s.px));
  }
  // Two stalks have run up to seed over the ones that have gone to straw.
  if (dry.w > .2 - .16 * stiff && tall > .06 && up > .3 * tall && s.px < .012) {
    for (int i = 0; i < 2; i++) {
      float q = fract(r.z * 7.3 + .47 * float(i)), high = tall * (1.25 + .6 * fract(r.x * 9.1 + .61 * float(i))), t = up / high;
      if (t > 1.) continue;
      float off = abs(side - 1.1 * foot * (q - .5) - .8 * (bow + q - .5) * high * t * t);
      float ear = .009 * sin(3.14159 * clamp((t - .64) / .36,0.,1.)) * (.72 + .28 * sin(70. * t + 40. * q));
      base = mix(base,dry.rgb * (t > .64 ? 1.25 : .85),load * penLine(off,max(.0018,ear),s.px));
    }
  }
  return base;
}

// Grass that has seeded itself in an open joint of Drying Rocks, a few tufts to a
// stretch where the damp stays and none where boots cross. joint: rockJoints().
vec3 crackGrass(vec3 slab, vec2 p, vec4 joint) {
  if (abs(joint.x) > .55) return slab;
  Stance s = stanceAt(vWorld,normalize(vN));
  float shown = 1. - smoothstep(.014,.026,s.px);
  if (shown <= 0.) return slab;
  const float grid = .3;
  const vec2 strike = vec2(.62,.785), over = vec2(.785,-.62);
  float t = dot(p,strike), k = joint.w + step(joint.x,0.);
  mat2 lie = mat2(uDrying.w,-uDrying.z,uDrying.z,uDrying.w);
  // The far ones first, and each a step nearer the eye.
  float way = dot(lie * strike,s.away) > 0. ? -1. : 1.;
  for (int i = -1; i < 4; i++) {
    float id = floor(t / grid) + way * float(i);
    vec4 r = textureLod(tNoise,vec2(id + 31.5,17. * k + 117.5) / 256.,0.);
    float at = (id + .5 + .7 * (r.x - .5)) * grid, damp = .5 + .42 * sin(.37 * at + 2.4 * k) + .3 * sin(.91 * at - 1.3 * k);
    if (damp + .5 * sin(2.3 * at + k) < .12 + .75 * r.w) continue;
    vec2 d = (t - at) * strike + (joint.x - .06 * (r.y - .5)) * over;
    if (abs(p.x - d.x) < .8) continue;
    float tall = .06 + .16 * r.z * r.z, ripe = smoothstep(.45,.8,r.y);
    vec3 dark = mix(vec3(.17,.22,.1),vec3(.33,.27,.13),ripe), light = mix(vec3(.55,.64,.24),vec3(.84,.7,.34),ripe);
    slab = tuft(slab,lie * d,s,r,vec4(tall,tall,.0046 + .002 * r.x,.8),.7 * (r.x - .5),shown,dark,light,vec4(.76,.6,.33,.2));
  }
  return slab;
}

// Bare stone was laid on in planes, each with its own brush. In half of them the
// grain sweeps on along the strike, in the rest short strokes cross it. sway:
// how far the edges of the planes stray here.
// lay: this point as that brush lies, fray: how far its strokes have thinned out,
// so that none is cut off at the edge of a plane, load: how hard it was pressed.
struct Plane { vec2 lay; float turn, coarse, fray, load; bool swept; };
Plane brushPlane(vec2 q, vec2 sway) {
  vec2 plot = q * vec2(.43,.31) + sway;
  vec4 seed = textureLod(tNoise,(floor(plot) + vec2(87.5,19.5)) / 256.,0.);
  Plane s;
  s.swept = seed.z > .48;
  s.turn = s.swept ? .7 * (seed.x - .5) : 1.9 * seed.x - .95 + (seed.x > .5 ? .45 : -.45);
  s.coarse = mix(.62,1.5,seed.y * seed.y);
  s.load = seed.w;
  plot = abs(fract(plot) - .5);
  s.fray = .34 * smoothstep(.22,.5,max(plot.x,plot.y));
  s.lay = mat2(cos(s.turn),sin(s.turn),-sin(s.turn),cos(s.turn)) * q / s.coarse;
  return s;
}
// Bristle marks where the brush ran dry. Light strokes run warm and dark ones
// cool, as they do where one pigment lies over another. Under them lie longer
// ones that follow the strike, and the strike itself wanders. q: the stone, its
// strike along the second number. sway: how far the brush strays here. some:
// where the marks show.
vec2 strikeAt(vec2 q) { return vec2(q.x + .8 * sin(.31 * q.y + 1.3 * sin(.19 * q.x + .07 * q.y)),q.y); }
vec3 bristles(vec3 slab, vec2 q, vec2 sway, vec4 chips, vec4 grit, vec2 some, float g) {
  Plane s = brushPlane(q,sway);
  vec4 bristle = vnoise4(s.lay * (s.swept ? vec2(12.,1.25) : vec2(10.,2.2)) + .5 * chips.xy + 41.);
  vec4 sweep = vnoise4((strikeAt(q) + vec2(.1,.3) * sway) * vec2(6.3,1.) + .3 * chips.xy + 17.);
  float dry = some.x * (.45 + .55 * smoothstep(.2,.6,s.load)), thin = .05 + 6. * g, long_ = .17 * some.x * (1. - .7 * smoothstep(.2,.6,s.load));
  vec2 crumbs = .2 * (grit.xy - .5);
  slab *= (1. + long_ * washSoft(sweep.x + 1.6 * crumbs.x,.57,thin)) * (1. - long_ * washSoft(sweep.y + 1.6 * crumbs.y,.57,thin));
  slab *= 1. + dry * vec3(.24,.2,.146) * washSoft(bristle.x + crumbs.x,.57 + s.fray,thin);
  slab *= 1. - dry * vec3(.24,.194,.134) * washSoft(bristle.y + crumbs.y,.585 + s.fray,thin);
  if (g >= .014) return slab;
  // Close to, the single hairs of the brush.
  vec4 hair = vnoise4(s.lay * (s.swept ? vec2(41.,3.3) : vec2(34.,5.3)) + .9 * chips.zw + 5.);
  float laid = some.y * (1. - smoothstep(.005,.014,g)) * (.4 + .6 * smoothstep(.15,.5,s.load));
  return slab * (1. + laid * (.13 * washSoft(hair.x + .3 * (chips.w - .5),.57 + s.fray,.12) - .14 * washSoft(hair.y + .3 * (grit.w - .5),.57 + s.fray,.12)));
}

// Cracks the way frost makes them: one opens at a flaw, wanders off, forks a
// few times and tapers away to nothing in whole stone. One to a cell, and all
// of it inside. No edge of it closes, so no slab is ever cut out.
vec3 frostCracks(vec3 slab, vec2 q, vec2 sun, float size, float share, float wide, float g, vec4 rough) {
  vec2 cell = floor(q / size);
  vec4 r = textureLod(tNoise,(cell + vec2(37.5,91.5)) / 256.,0.);
  if (r.w > share) return slab;
  // Everything below is in cells. It runs more or less with the grain, either way.
  vec2 at = q / size - cell - .5 - .14 * (r.xy - .5), dir = normalize(vec2(1.6 * (r.z - .5),r.x > .5 ? 1. : -1.));
  float line = wide / size, best = 9., load = 0.;
  vec2 node = -.43 * dir, way = dir, foot = vec2(0.);
  for (int i = 0; i < 5; i++) {
    vec4 k = fract(r.yzxw * vec4(7.3,11.9,5.1,9.7) + float(i) * vec4(.37,.61,.23,.47));
    float left_ = 1. - .2 * float(i);
    dir = normalize(dir + 1.2 * (k.x - .5) * vec2(-dir.y,dir.x));
    vec2 leg = dir * (.12 + .11 * k.y), d = at - node;
    float s = clamp(dot(d,leg) / dot(leg,leg),0.,1.);
    vec2 off = d - leg * s;
    float w = line * (left_ - .2 * s) * min(1.,1.5 * (s + float(i))), gap = length(off) - w;
    if (gap < best) { best = gap; load = w; way = dir; foot = off; }
    node += leg;
    // A fork, now to one side and now to the other, at the kink.
    if (k.z > .75 || i == 4) continue;
    vec2 arm = normalize(dir + (fract(.5 * float(i) + r.x) < .5 ? 1. : -1.) * (.55 + .9 * k.w) * vec2(-dir.y,dir.x)), from = node;
    d = at - from;
    // Too far off for any of it to reach.
    if (dot(d,d) > .075 * left_) continue;
    for (int j = 0; j < 2; j++) {
      leg = arm * (.09 + .06 * k.w) * left_ * (1. - .25 * float(j));
      d = at - from;
      s = clamp(dot(d,leg) / dot(leg,leg),0.,1.);
      off = d - leg * s;
      w = .7 * line * (left_ - .2) * (1. - .5 * (float(j) + s));
      gap = length(off) - w;
      if (gap < best) { best = gap; load = w; way = arm; foot = off; }
      from += leg;
      arm = normalize(arm + 1.5 * (fract(k.y * 9.1) - .5) * vec2(-arm.y,arm.x));
    }
  }
  best *= size; load /= line;
  if (best > .3) return slab;
  // One lip has dropped a little and lies in the shade, the other takes the light.
  vec2 up = vec2(-way.y,way.x);
  float pitch = dot(up,sun) * sign(dot(up,foot)), strong = smoothstep(0.,.22,load), aa = .6 * g;
  slab *= 1. - strong * .2 * max(pitch,0.) * exp(-max(best,0.) / (.05 + .1 * load)) * vec3(1.,.93,.82);
  slab += vec3(.17,.145,.1) * strong * max(-pitch,0.) * penLine(abs(best - .5 * wide - aa),.45 * wide,aa) * smoothstep(.3,.6,rough.z);
  slab *= 1. - .72 * strong * (1. - washSoft(best,0.,g)) * mix(1.,.5,smoothstep(0.,3.,g / max(wide * load,1e-4)));
  // Where it stands widest some soil has washed in, and moss lives on that in
  // short runs, with the frayed edge and the lit top of a cushion.
  float run = smoothstep(.47,.6,rough.y) * smoothstep(.4,.75,load) * (1. - smoothstep(.009,.017,g));
  if (run < .02 || best > .09) return slab;
  vec4 fuzz = vnoise4(q * 27. + 19.), nap = vnoise4(q * 97. + .8 * fuzz.xy + 5.);
  float edge = max(best,0.) - run * (.003 + .06 * fuzz.x * rough.w) - .017 * (nap.x - .5);
  slab *= 1. - .3 * run * (1. - smoothstep(-.01,.03,edge)) * vec3(1.,.94,.86);
  float lean = .45 + .3 * dot(normalize(foot + 1e-5),sun) * smoothstep(0.,.02,length(foot) * size) + .5 * (fuzz.y - .5) + .9 * (nap.y - .5);
  vec3 moss = mix(vec3(.12,.155,.085),vec3(.4,.4,.19),smoothstep(.2,.9,lean)) * (.85 + .3 * nap.z);
  return mix(slab,moss,.85 * run * (1. - washSoft(edge,0.,.008 + g)));
}

// Map lichen settles on dry stone in crowds. A crust grows outward as a lobed
// rosette, pale and crisp at its rim and older and greyer in the middle, with
// a lesser one or two against it.
vec3 mapLichen(vec3 slab, vec2 q, vec4 chips, vec4 grit, float crowded, float close, float g) {
  const float room = .6;
  vec2 cell = q / room, id = floor(cell);
  vec4 seed = textureLod(tNoise,(id + .5) / 256.,0.);
  if (seed.w > .01 + .6 * crowded * crowded) return slab;
  vec2 from = (cell - id - .5 - .3 * (seed.xy - .5)) * room + .024 * (chips.zx - .5) + .006 * close * (grit.wy - .5);
  vec3 kind = mix(mix(vec3(.5,.56,.45),vec3(.7,.71,.58),seed.z),vec3(.34,.355,.33),step(.87,seed.x));
  kind = mix(kind,vec3(.7,.53,.23),step(.86,seed.y));
  float far = 1. - smoothstep(.02,.055,g), broad = .03 + .11 * seed.z * seed.z, soft = .004 + g;
  // Most of a cell lies clear of all three of them.
  if (length(from) > 2.25 * broad + soft) return slab;
  for (int i = 0; i < 3; i++) {
    vec4 r = fract(seed.yzxw * vec4(7.1,9.3,5.7,3.3) + float(i) * vec4(.37,.61,.23,.47));
    if (i > 0 && r.w > .6) continue;
    float size = i == 0 ? broad : broad * (.3 + .35 * r.x), turn = 6.28319 * r.y;
    vec2 d = from - (i == 0 ? vec2(0.) : (broad + .7 * size) * vec2(cos(turn),sin(turn)));
    if (length(d) > 1.18 * size + soft) continue;
    float way = atan(d.y,d.x), ring = length(d) - size * (1. + .1 * sin(3. * way + turn) + .075 * sin(7. * way + 9. * r.z));
    float crust = 1. - washSoft(ring,0.,soft);
    if (crust < .01) continue;
    float old = smoothstep(.1,.75,-ring / size);
    vec3 lichen = kind * mix(1.12,.8 + .22 * chips.w,old);
    // Its fruit stands in dark specks round the middle.
    lichen *= 1. - .34 * close * old * washSoft(grit.x + .25 * (chips.y - .5),.6,.08 + 6. * g);
    slab = mix(slab,lichen,far * (.6 + .12 * old) * crust);
    slab *= 1. - .3 * far * crust * (1. - smoothstep(0.,.006 + 1.5 * g,-ring));
  }
  return slab;
}

// Flat chips of bare rock, a few together where the frost split them off.
// Painted on the ground as if they lay there with some height to them, the
// way shortSedge() stands up.
vec3 frostChips(vec3 base, vec2 toSun, float amount) {
  vec3 sight = cameraPosition - vWorld;
  float reach = max(length(sight.xz),.001), px = length(sight) * uPxK;
  float near = 1. - smoothstep(.009,.021,px);
  if (near < .02) return base;
  vec2 away = -sight.xz / reach;
  float climb = max(sight.y / reach,.05);
  const mat2 turn = mat2(.8,.6,-.6,.8), fifth = mat2(.309,.951,-.951,.309);
  vec2 grid = turn * vWorld.xz / 1.9;
  vec4 seed = textureLod(tNoise,(floor(grid) + vec2(133.5,41.5)) / 256.,0.);
  if (seed.w > amount) return base;
  vec2 d = ((fract(grid) - .5) * 1.9) * turn;
  for (int j = 0; j < 5; j++) {
    vec4 r = fract(seed.yzxw * vec4(5.7,9.1,7.3,13.9) + float(j) * vec4(.37,.61,.23,.47));
    if (j > 1 && r.w > .72) continue;
    float wide = j == 0 ? .09 + .07 * r.z : .022 + .06 * r.z * r.z, tall = wide * (.24 + .3 * r.w);
    // Look no further than the chip and its shade can reach. A low camera
    // stretches it away from the eye: stop that before it leaves the cell.
    float lift = min(tall / climb,(j == 0 ? .57 : .34) - 1.39 * wide);
    float span = 1.39 * wide + max(lift,1.2 * tall) + .4 * px / min(climb,.4);
    vec2 q = d - (j == 0 ? .5 : .85) * (r.xy - .5);
    if (dot(q,q) > span * span) continue;
    base *= 1. - .5 * near * (1. - smoothstep(.55 * wide,1.25 * wide + px,length(q + 1.2 * tall * toSun)));
    // Five blunt sides. The top face slides back along the line of sight.
    vec2 side = normalize(r.yz - vec2(.43,.56));
    float top = -1., hull = -1., slope = 0.;
    for (int k = 0; k < 5; k++) {
      float cut = dot(q,side) - wide * (.62 + .5 * fract(r.x * 7.3 + .41 * float(k))), back = lift * dot(away,side);
      if (cut > hull) slope = dot(side,toSun);
      hull = max(hull,cut - max(back,0.));
      top = max(top,cut - back);
      side = fifth * side;
    }
    float soft = px / climb;
    float body = 1. - smoothstep(-.4 * soft,.4 * soft,hull);
    if (body <= 0.) continue;
    float cap = 1. - smoothstep(-.4 * soft,.4 * soft,top);
    vec3 stone = mix(vec3(.4,.42,.45) * (.8 + .5 * slope),mix(base * 1.18,vec3(.8,.72,.62),.55),cap) * (.84 + .3 * r.y);
    stone *= 1. - .6 * (1. - smoothstep(0.,.8 * soft + .004,-hull));
    stone += vec3(.1,.085,.06) * cap * (1. - smoothstep(0.,.8 * soft + .004,abs(top + .004)));
    base = mix(base,stone,near * body);
    // The first is the largest. Nothing balances on top of it.
    if (body > .5) break;
  }
  return base;
}

// Drying Rocks. Dry, matt granite. The ice left long whalebacks, thin
// sheets break away from them toward the lake, and heath takes hold
// wherever a joint opens.
// Close to, bare stone is all grains: pale feldspar, black mica, and pits between.
vec3 grained(vec3 slab, vec2 q, vec4 grit, float g) {
  float near = 1. - smoothstep(.0045,.0095,g);
  if (near <= 0.) return slab;
  vec4 mote = vnoise4(q * vec2(103.,64.) + 2. * grit.xy);
  // In swarms that run with the grain, and hardly any between.
  float some = near * (.16 + .84 * smoothstep(.42,.68,vnoise(q * vec2(3.1,1.2) + .6 * grit.zw)));
  slab *= 1. + some * (.15 * (mote.x - .5) - .22 * smoothstep(.68,.82,mote.z));
  return slab + some * vec3(.085,.075,.055) * smoothstep(.66,.82,mote.y);
}

// Round whatever is rooted on bare stone some grass has seeded itself, thick on
// one side of it and hardly there on the other. at: metres on the map.
vec3 nestGrass(vec3 slab, vec2 at) {
  vec2 nest = (at - uLitter.xy) * uLitter.z;
  if (uLitter.z <= 0. || max(abs(nest.x),abs(nest.y)) > .47) return slab;
  Stance s = stanceAt(vWorld,normalize(vN));
  float shown = 1. - smoothstep(.013,.024,s.px);
  if (shown <= 0. || max(textureLod(tLitter,nest + .5,0.).r,textureLod(tLitter,nest + .5 - .3 * s.away * uLitter.z,0.).r) < .012) return slab;
  const float grid = .27;
  const mat2 turn = mat2(.8,.6,-.6,.8);
  vec2 last = vec2(1e6);
  for (int k = 0; k < 3; k++) {
    vec2 cell = floor(turn * (at - .85 * grid * float(k) * s.away) / grid);
    if (cell == last) continue;
    last = cell;
    vec4 r = textureLod(tNoise,(cell + vec2(9.5,223.5)) / 256.,0.);
    vec2 root = (cell + .5 + .55 * (r.xy - .5)) * grid * turn;
    float foot = textureLod(tLitter,(root - uLitter.xy) * uLitter.z + .5,0.).r;
    if (foot < .03 + .07 * r.z || r.w > .1 + 1.1 * smoothstep(.3,.7,vnoise(root * .9 + 3.))) continue;
    float tall = .045 + .15 * r.z * r.z, ripe = smoothstep(.4,.8,r.y);
    vec3 dark = mix(vec3(.13,.18,.085),vec3(.27,.22,.11),ripe), light = mix(vec3(.4,.5,.2),vec3(.72,.6,.3),ripe);
    slab = tuft(slab,at - root,s,r,vec4(tall,min(tall,1.7 * grid * s.climb),.0044 + .002 * r.x,.7),.7 * (r.x - .5),shown,dark,light,vec4(.7,.55,.3,.2));
  }
  return slab;
}

// Small angular bits of the same rock, lying where they broke off: a lit top, a
// dark side away from the sun and a little shade. One to a cell and inside it.
vec3 rubble(vec3 slab, vec2 p, vec2 toSun, float amount, float grid, float g) {
  const mat2 turn = mat2(.8,.6,-.6,.8);
  vec2 at = turn * p / grid, cell = floor(at);
  vec4 r = textureLod(tNoise,(cell + vec2(19.5,171.5)) / 256.,0.);
  if (r.w > amount) return slab;
  float R = grid * (.1 + .24 * r.z * r.z), way = 6.2831853 * r.x;
  vec2 d = ((at - cell - .5) * grid - (.44 * grid - 1.3 * R) * 2. * (r.xy - .5)) * turn, long_ = vec2(cos(way),sin(way));
  vec2 q = vec2(dot(d,long_),dot(d,vec2(-long_.y,long_.x)) * (1.3 + .9 * r.y));
  float rim = max(max(abs(q.x + .35 * q.y),abs(q.y)),.8 * abs(q.x - .7 * q.y) + .12 * R) - R, aa = .7 * g + .001;
  slab *= 1. - .36 * (1. - smoothstep(-.4 * R,.25 * R + aa,length(d + .35 * R * toSun) - .9 * R));
  float body = 1. - smoothstep(-aa,aa,rim), up = dot(d,toSun) / R;
  vec3 stone = mix(slab,mix(vec3(.47,.46,.45),vec3(.76,.68,.57),r.y),.45) * (.94 + .34 * smoothstep(-.35,.25,up)) * mix(1.,.5,smoothstep(-.3 * R - aa,0.,rim) * smoothstep(.1,-.4,up));
  return mix(slab,stone,body);
}

// Here and there a scale has come off the skin of old rock, longer the way the
// grain runs than across it. It leaves a shallow hollow with a ragged edge, one
// rim in the light and one in the shade, and fresher stone in it.
// some: how many of them, from nought to one. q: the grain runs along the second.
vec3 spalls(vec3 slab, vec2 q, vec2 sun, float some, vec4 chips, vec4 grit, float size, float g) {
  vec2 at = q / size, cell = floor(at);
  vec4 r = textureLod(tNoise,(cell + vec2(141.5,53.5)) / 256.,0.);
  if (r.w > some) return slab;
  float R = size * (.09 + .17 * r.z), way = 1.1 * (r.x - .5);
  vec2 d = (at - cell - .5 - .3 * (r.xy - .5)) * size, along = vec2(sin(way),cos(way));
  vec2 k = vec2(dot(d,vec2(along.y,-along.x)) * (1.5 + r.y),dot(d,along)) + .55 * R * (chips.xy - .5) + .16 * R * (grit.xy - .5);
  float rim = max(max(abs(k.x),abs(k.y)),.72 * (abs(k.x) + abs(k.y))) - R, aa = .8 * g + .0015;
  if (rim > .03) return slab;
  float in_ = 1. - smoothstep(-aa,aa,rim), up = dot(d,sun) / max(length(d),1e-4), soft = .1 * R + 2. * g;
  slab *= 1. + in_ * (mix(-.07,.16,r.x) + .16 * (grit.z - .5)) * vec3(1.05,1.,.9);
  // The rim nearest the sun keeps the light off the floor of it.
  slab *= 1. - .42 * in_ * smoothstep(0.,.7,up) * smoothstep(-soft - .012,0.,rim);
  return slab + vec3(.15,.13,.09) * in_ * smoothstep(0.,.7,-up) * smoothstep(-.4 * soft - .008,0.,rim) * smoothstep(.3,.6,chips.w);
}

// What ice and weather leave on a bare slab, big enough to see from some strides
// away. The slab lies in planes a few strides across, some of them brushed along the
// strike, bent this way and that, and some left quiet. A quiet one stands a shade
// lighter or darker than the next. Old breaks run across the grain, never along it,
// from nowhere to nowhere. Rain stands in a shallow pan here and there, and crusts of
// lichen keep to companies, grey-green and a very few of them orange.
// q: metres with the strike along y, some: how much of all this lies here.
vec3 iceWorn(vec3 slab, vec2 q, vec2 sun, float some, vec4 rough, vec4 chips, vec4 grit, float g) {
  float broad = some * (1. - smoothstep(.16,.42,g));
  if (broad < .02) return slab;
  vec4 land = vnoise4(q * vec2(.27,.17) + .5 * rough.xy + 91.);
  float torn = .1 * (chips.x - .5) + .08 * (rough.z - .5), edge = .02 + g;
  float brushed = washSoft(land.x + torn,.52,.05 + g), set_ = washSoft(land.y - torn,.5,edge), set2 = washSoft(land.z + torn,.57,edge);
  slab *= 1. + broad * (.12 * set_ * vec3(1.1,.95,.7) - .13 * set2 * vec3(1.05,.95,.72));
  // Iron has bled into some of it, in a broad wash that dries to an edge on one side.
  float iron_ = land.w + .7 * torn + .12 * (rough.w - .5);
  slab *= mix(vec3(1.),vec3(1.13,.965,.83),.8 * broad * smoothstep(.44,.6,iron_) * (1. - .75 * washSoft(iron_,.66,edge)));
  slab *= 1. - .16 * broad * penLine(abs(land.y - torn - .492),.004,.007 + .4 * g) * smoothstep(.4,.6,rough.y);
  // The strike wanders, or a whole slope of it is a plank.
  q.x += .55 * sin(.61 * q.y + 2.6 * land.w + .4 * rough.x) + .22 * sin(1.37 * q.y + 5. * land.z);
  // The thick beds, a stride across and many long. They carry as far as the slab is seen.
  vec4 lie = vnoise4(vec2(q.x + 1.3 * (rough.y - .5) + .16 * (chips.y - .5),q.y) * vec2(.97,.16) + 53.), tongue = vnoise4(vec2(q.x + .7 * (rough.x - .5) + .1 * (chips.z - .5),q.y + 1.7 * rough.w) * vec2(2.3,.37) + 7.);
  float dry_ = .22 * (chips.x - .5) + .12 * (rough.z - .5), hem = .03 + .5 * g, sweep = broad * (.16 + .84 * brushed);
  slab *= 1. - sweep * vec3(.11,.1,.085) * washSoft(lie.x + dry_,.56,hem);
  slab += sweep * vec3(.1,.076,.044) * washSoft(lie.y - dry_,.57,hem);
  slab *= 1. - sweep * vec3(.1,.095,.08) * washSoft(tongue.x + dry_,.6,hem) * smoothstep(.3,.6,lie.z);
  slab += sweep * vec3(.085,.058,.027) * washSoft(tongue.y - dry_,.61,hem) * smoothstep(.7,.4,lie.z);
  float shown = some * (1. - smoothstep(.07,.14,g));
  if (shown < .02) return slab;
  float close = 1. - smoothstep(.008,.03,g);
  vec2 bow = vec2(q.x + .34 * (rough.y - .5) + .07 * (chips.x - .5),q.y + .9 * rough.x);
  vec4 bed = vnoise4(bow * vec2(3.3,.6) + 31.), leaf = vnoise4(bow * vec2(9.,1.6) + 77.);
  float laid = (.12 + .88 * brushed) * smoothstep(.4,.62,.55 * rough.z + .3 * rough.x + .15 * chips.w), nib = .1 * (chips.y - .5) + .07 * close * (grit.y - .5);
  slab *= 1. - shown * laid * vec3(.19,.165,.125) * washSoft(bed.x + nib,.57,.03 + 2.6 * g);
  slab += shown * laid * vec3(.095,.077,.047) * washSoft(bed.y - nib,.59,.03 + 2.6 * g);
  slab *= 1. - shown * laid * vec3(.16,.145,.115) * washSoft(leaf.x + nib,.6,.04 + 7. * g);
  slab += shown * laid * vec3(.08,.064,.042) * washSoft(leaf.y - nib,.63,.04 + 7. * g);
  // The breaks. Each kinks as stone does, is widest in the middle and may send a
  // short one off to the side. One lip of it has gone down a finger's width.
  if (g < .06) {
    const float room = 3.1;
    float thin = shown * (1. - smoothstep(.026,.06,g));
    for (int k = 0; k < 2; k++) {
      vec2 at = q / room + (k == 0 ? vec2(.2,.6) : vec2(.7,.1)), cell = floor(at);
      vec4 r = textureLod(tNoise,(cell + vec2(141.5,61.5) + 40. * float(k)) / 256.,0.);
      if (r.w > .5) continue;
      vec2 d = (at - cell - .5 - .16 * (r.xy - .5)) * room;
      float lean = 1.5 * (r.z - .5), len = room * (.17 + .23 * r.x);
      d = vec2(d.x + lean * d.y,d.y - lean * d.x) / sqrt(1. + lean * lean);
      vec2 kinks = vec2(textureLod(tNoise,vec2(2.3 * d.x + 90. * r.x + .5,17.5) / 256.,0.).x,textureLod(tNoise,vec2(9.1 * d.x + 50. * r.y + .5,23.5) / 256.,0.).y) - .5;
      float off = d.y - .42 * kinks.x - .07 * kinks.y - .02 * (chips.y - .5), along = abs(d.x) / len;
      if (along > 1. || abs(off) > .35) continue;
      float taper = 1. - along * along, wide = (.002 + .013 * fract(5.3 * r.y) * chips.z) * taper, sits = thin * smoothstep(0.,.2,taper) * (.55 + .45 * smoothstep(.35,.6,chips.w));
      slab *= 1. - .56 * sits * penLine(abs(off),wide,.003 + g);
      slab *= 1. - .17 * sits * smoothstep(-.3,0.,off) * step(off,0.) * vec3(1.,.93,.82);
      // Rust weeps out of it down the slope, and dries in a ragged hem.
      float weep = (.12 + .3 * r.z) * taper * (.5 + chips.z), run_ = off * (r.y > .5 ? 1. : -1.) + .1 * (rough.z - .5);
      slab *= mix(vec3(1.),vec3(1.05,.955,.86),sits * step(.35,r.x) * (.45 + .9 * smoothstep(.35,.65,rough.y)) * smoothstep(-.02,.03,run_) * (1. - smoothstep(.35 * weep,weep + .02,run_)));
      slab += sits * vec3(.15,.125,.085) * penLine(abs(off - wide - .013),.007,.003 + g) * smoothstep(.4,.62,chips.y);
      float spur = d.x - len * .4 * (r.x - .5) - .6 * off - .1 * kinks.y;
      slab *= 1. - .42 * sits * step(0.,off * (r.y - .5)) * (1. - smoothstep(.12,.33,abs(off))) * penLine(abs(spur),.003,.003 + g);
    }
  }
  // The pans, few and shallow, no more than a stain with a drier rim.
  const float wide = 3.7;
  vec2 cell = floor(q / wide);
  vec4 r = textureLod(tNoise,(cell + vec2(121.5,37.5)) / 256.,0.);
  if (r.w < .3) {
    vec2 d = q - (cell + .5 + .4 * (r.xy - .5)) * wide;
    float R = .22 + .3 * r.z, far = length(d * vec2(1.4,.75 + .4 * r.x)) / R + 1.1 * (rough.w - .5) + .75 * (chips.x - .5) + .14 * close * (grit.x - .5), soft = .1 + 1.6 * g / R;
    if (far < 1.7) {
      float in_ = 1. - washSoft(far,.86,soft + .2 * chips.y);
      slab *= mix(vec3(1.),vec3(.83,.86,.9),shown * in_);
      slab = mix(slab,vec3(.55,.485,.375) * (.8 + .4 * chips.z),.3 * shown * (1. - washSoft(far + .6 * (chips.w - .5),.5,.12 + soft)));
      slab += shown * vec3(.09,.077,.055) * penLine(abs(far - 1.),.05,.03 + soft) * smoothstep(.45,.65,chips.w);
    }
  }
  // The crusts. Each grows out from its middle and wears away there again.
  float many = smoothstep(.53,.68,.55 * rough.y + .3 * bed.z + .15 * chips.z);
  if (g < .045 && many > .02) for (int k = 0; k < 2; k++) {
    float grid = k == 0 ? .52 : .27;
    vec2 at = (k == 0 ? mat2(.8,.6,-.6,.8) : mat2(.36,.93,-.93,.36)) * q / grid;
    cell = floor(at);
    r = textureLod(tNoise,(cell + vec2(9.5,171.5) + 50. * float(k)) / 256.,0.);
    if (r.w > .74 * many) continue;
    vec2 d = (at - cell - .5 - .4 * (r.xy - .5)) * grid;
    float R = grid * (.1 + .2 * r.z), far = length(d * vec2(1. + .5 * r.x,1.)) / R + 1.1 * (grit.x - .5) + .9 * (chips.x - .5), soft = .05 + 1.3 * g / R, body = (1. - washSoft(far,1.,soft)) * shown * (1. - smoothstep(.02,.045,g));
    float hue = fract(9.1 * r.x + 3.7 * r.y);
    vec3 crust = hue < .5 ? vec3(.62,.66,.55) : hue < .8 ? vec3(.72,.71,.6) : hue < .96 ? vec3(.4,.43,.38) : vec3(.63,.46,.26);
    slab *= 1. - .14 * shown * (1. - smoothstep(.9,1.35,far));
    slab = mix(slab,crust * (.62 + .5 * dot(slab,vec3(.4,.4,.2)) + .3 * (grit.z - .5)) * mix(.8,1.08,smoothstep(.45,.85,far)),.62 * body * (1. - .6 * smoothstep(.6,.2,far) * step(.3,r.y)));
  }
  return slab;
}

// Where old stone has given way, always in patches with whole stone between. Iron and
// lime have come out of it and dried in blots with a hard edge. Pale seams cross the
// grain in small companies, rusty along one side. Frost has eaten pits into it, each
// dark under the wall the sun stands behind and lit on the other. In the low spots lies
// gravel, bedded in its own dust. None of it is drawn out along the grain.
// p: metres, sun: toward it, some: how much of all this lies here.
vec3 weathered(vec3 slab, vec2 p, vec2 sun, float some, vec4 rough, vec4 chips, vec4 grit, float g) {
  float seen = some * (1. - smoothstep(.11,.24,g));
  if (seen < .02) return slab;
  float close = 1. - smoothstep(.012,.04,g), soft = .004 + g;
  vec4 area_ = vnoise4(p * .17 + 133.), blot = vnoise4(p * .57 + 1.1 * area_.xy + 61.), lump = vnoise4(p * 1.9 + 1.3 * blot.xy + 17.);
  float torn = .3 * (lump.x - .5) + .16 * (chips.x - .5) + .07 * close * (grit.x - .5);
  // Blots. Each is palest in the middle, and its colour has settled along the rim.
  float rust = blot.x + torn + .5 * (area_.x - .5), lime = blot.y - torn + .5 * (area_.y - .5), aa = .02 + 1.4 * g;
  // Water has run down over them and washed most of the rust out again, in streaks.
  // What it left is cool and grey.
  vec4 run_ = vnoise4(mat2(.37,.93,-.93,.37) * p * vec2(3.3,.36) + .9 * blot.xy + 91.);
  float rinsed = washSoft(run_.x + .22 * (lump.z - .5),.5,.05 + aa);
  float in_ = washSoft(rust,.63,aa) * (1. - .72 * rinsed), on_ = washSoft(lime,.62,aa);
  slab = mix(slab,slab * vec3(.86,.96,1.07),seen * .55 * washSoft(run_.y + .16 * (lump.x - .5),.6,.03 + aa) * smoothstep(.36,.6,area_.z + .3 * (blot.z - .5)));
  slab *= mix(vec3(1.),mix(vec3(1.13,.91,.71),vec3(1.1,.99,.83),smoothstep(.62,.78,rust)),seen * in_ * (.3 + .3 * lump.w) * mix(.62,1.,smoothstep(.004,.016,g)));
  slab *= 1. - seen * .3 * vec3(.55,.9,1.) * penLine(abs(rust - .615),.012,aa) * smoothstep(.3,.55,lump.y);
  slab = mix(slab,mix(slab * 1.14,vec3(.86,.82,.72),.42) * (.92 + .16 * chips.z),seen * .62 * on_ * (.5 + .5 * lump.z));
  slab *= 1. - seen * .16 * penLine(abs(lime - .632),.009,aa) * smoothstep(.35,.6,lump.w);
  if (g > .11) return slab;
  float near_ = some * (1. - smoothstep(.05,.11,g));
  // The seams. Each swells and thins as it goes, breaks off for a hand's breadth and
  // carries on, and sends a thin one off to the side.
  for (int k = 0; k < 2; k++) {
    float room = k == 0 ? 4.7 : 2.9;
    vec2 at = (k == 0 ? mat2(.93,.37,-.37,.93) : mat2(.6,-.8,.8,.6)) * p / room, cell = floor(at);
    if (k == 1 && g > .024) break;
    vec4 r = textureLod(tNoise,(cell + vec2(77.5,191.5) + 30. * float(k)) / 256.,0.);
    if (r.w > .3 + .3 * smoothstep(.4,.6,area_.z)) continue;
    vec2 d = (at - cell - .5 - .14 * (r.xy - .5)) * room;
    float lean = 2.4 * (r.z - .5), len = room * (.24 + .16 * r.x);
    d = vec2(d.x + lean * d.y,d.y - lean * d.x) / sqrt(1. + lean * lean);
    float along = abs(d.x) / len;
    if (along > 1. || abs(d.y) > .8) continue;
    vec4 bends = textureLod(tNoise,vec2(1.7 * d.x + 90. * r.x + .5,117.5) / 256.,0.), jags = textureLod(tNoise,vec2(8.3 * d.x + 50. * r.y + .5,123.5) / 256.,0.);
    float off = d.y - .5 * (bends.x - .5) - .06 * (jags.y - .5) - .016 * (chips.y - .5), taper = 1. - along * along;
    float wide = (.006 + .05 * bends.z * bends.z * fract(5.3 * r.y + .3)) * taper, whole = near_ * (k == 0 ? 1. : 1. - smoothstep(.014,.024,g)) * smoothstep(0.,.15,taper) * smoothstep(.24,.36,jags.z + .3 * taper);
    float hem = (.1 + .3 * r.z * bends.w) * taper;
    slab *= mix(vec3(1.),vec3(1.13,.88,.68),.8 * whole * smoothstep(-.02,.03,off) * (1. - smoothstep(.3 * hem,hem + .03,off + .16 * (lump.y - .5) + .1 * (chips.w - .5))));
    float vein = penLine(abs(off),wide,soft), twig = penLine(abs(d.x - .3 * len * (r.x - .5) - .8 * off - .07 * (jags.x - .5)),.3 * wide + .003,soft) * step(0.,off * (r.y - .5)) * (1. - smoothstep(.2,.55,abs(off)));
    slab = mix(slab,mix(vec3(.9,.84,.73),vec3(.86,.66,.54),smoothstep(.45,.62,jags.w)) * (.8 + .32 * chips.x + .16 * close * (grit.y - .5)),whole * max(.82 * vein,.6 * twig));
    slab *= 1. - .34 * whole * penLine(abs(off + wide + .006),.006,soft) * smoothstep(.3,.6,chips.z);
  }
  // The pits, thick in one place and none in the next.
  float eaten = smoothstep(.46,.62,area_.w + .3 * (blot.w - .5));
  if (eaten > .02 && g < .032) for (int k = 0; k < 2; k++) {
    if (k == 1 && g > .016) break;
    float grid = k == 0 ? .74 : .31;
    vec2 at = (k == 0 ? mat2(.8,.6,-.6,.8) : mat2(.28,.96,-.96,.28)) * p / grid, cell = floor(at);
    vec4 r = textureLod(tNoise,(cell + vec2(201.5,51.5) + 23. * float(k)) / 256.,0.);
    if (r.w > .27 * eaten) continue;
    float R = grid * (.05 + .4 * r.z * r.z * r.z), way = 6.2832 * r.x;
    // Turned back onto the ground, or the light would come from a side of its own.
    vec2 d = (at - cell - .5 - .5 * (r.xy - .5)) * grid * (k == 0 ? mat2(.8,.6,-.6,.8) : mat2(.28,.96,-.96,.28)), u = vec2(cos(way),sin(way));
    float far = length(vec2(dot(d,u),dot(d,vec2(-u.y,u.x)) * (1.15 + .6 * r.y))) / R + .7 * (lump.z - .5) + .55 * (chips.x - .5) + .3 * close * (grit.x - .5), rim = soft / R;
    if (far > 1.9) continue;
    float pit = 1. - washSoft(far,1.,.08 + 1.2 * rim), up = dot(d,sun) / R, own_ = near_ * (1. - smoothstep(.02,.032,g)) * smoothstep(1.,3.,R / g) * (k == 0 ? 1. : 1. - smoothstep(.01,.016,g));
    slab *= 1. - .16 * own_ * (1. - smoothstep(.95,1.6,far)) * smoothstep(-.2,.7,up);
    vec3 floor_ = slab * mix(vec3(.84,.8,.74),vec3(.5,.51,.56),smoothstep(-.35,.6,up + .3 * (chips.w - .5))) * (.86 + .3 * grit.y);
    // Some have caught dust, and a few of the deep ones a pad of moss.
    floor_ = mix(floor_,(r.y > .74 ? vec3(.24,.27,.12) : vec3(.5,.4,.28)) * (.7 + .6 * grit.z),.7 * step(.45,r.y) * (1. - washSoft(far,.62,.1 + rim)));
    slab = mix(slab,floor_,.92 * own_ * pit);
    slab += own_ * vec3(.17,.145,.1) * penLine(abs(far - 1.07),.05,.05 + rim) * smoothstep(.05,-.5,up);
  }
  // Gravel in the low spots.
  float low_ = .55 * vnoise(p * .93 + 7.) + .45 * lump.w + .35 * (area_.z - .5) + .6 * torn, lain = washSoft(low_,.89,aa);
  if (lain > .01) {
    float lies = near_ * lain, deep = washSoft(low_,.95,aa);
    vec3 dust = mix(vec3(.4,.32,.225),vec3(.6,.505,.37),smoothstep(.35,.65,.6 * lump.y + .4 * chips.y)) * (.86 + .28 * mix(.5,grit.z,close));
    slab = mix(slab,mix(slab * vec3(.94,.86,.74),dust,.2 + .42 * deep),.72 * lies);
    slab *= 1. - .3 * near_ * penLine(abs(low_ - .898),.008,aa) * smoothstep(.3,.55,chips.w);
    slab = gritBed(slab,p,g,.2 * lies);
    if (g < .03) {
      float loose = lies * (1. - smoothstep(.018,.03,g));
      slab = rubble(rubble(slab,p + 9.1,sun,.42 * loose,.13,g),p + 4.3,sun,.4 * loose,.29,g);
    }
  }
  return slab;
}

vec3 dryingRocks(vec2 p, float g) {
  const mat2 strike = mat2(.785,.62,-.62,.785);
  vec2 q = strike * p;
  // Drag the washes a hand's breadth this way and that, so that where one ends
  // it ends in bays and points and not in islands.
  vec2 torn = q + .06 * sin(q.yx * vec2(7.3,8.9) + 2. * sin(q * 3.1)) + .025 * sin(q.yx * 23. + 1.7 * sin(q * 11.));
  vec4 bed = vnoise4(torn * vec2(.16,.066) + 17.);
  vec4 grain = vnoise4(torn * vec2(1.31,.74) + bed.xy * 1.7);
  vec4 chips = vnoise4(q * vec2(5.3,4.1) + grain.zw * 1.3);
  float close = 1. - smoothstep(.03,.11,g);
  vec4 grit = close > 0. ? vnoise4(q * vec2(31.,27.) + 2. * chips.xy) : vec4(.5);
  // Every wash ends the way a dry brush lets go: in streaks along the strike,
  // and at the grain of the stone. Not in islands and holes, that is camouflage.
  vec2 bent_ = strikeAt(q);
  vec4 comb = vnoise4(bent_ * vec2(7.9,.83) + .6 * grain.xy + 23.);
  float ragged = .08 * (comb.x - .5) + .12 * (chips.x - .5) + .07 * close * (grit.x - .5);
  float aa = .012 + 1.1 * g;
  float iron = .69 * bed.x + .31 * grain.y + ragged;
  float milk = .63 * bed.z + .37 * grain.w - ragged;
  float cool = .66 * bed.w + .34 * grain.z + ragged;
  // An edge is found here and lost there: most of its way a wash runs out into
  // the next one, and only now and then it dries hard.
  vec4 lost = vnoise4(q * vec2(.71,.47) + 29.);
  vec3 bleed = .012 + aa + .09 * smoothstep(.56,.76,lost.xyz), hard = 1. - smoothstep(.03,.1,bleed);
  vec3 slab = mix(vec3(.57,.552,.51), vec3(.7,.578,.48), .72 * washSoft(iron,.5,bleed.x));
  slab = mix(slab, vec3(.83,.735,.585), .6 * washSoft(milk,.55,bleed.y));
  slab = mix(slab, vec3(.4,.458,.515), .56 * washSoft(cool,.585,bleed.z));
  // Smaller stains, a few strides across, so that no stretch of it is one
  // colour: rust where iron has bled, ochre, and the blue-grey of wet stone.
  // Less of the warm ones where the wash under them is warm already.
  vec4 stain = vnoise4(torn * vec2(.37,.23) + .45 * grain.zw + 53.);
  float cold = 1. - .85 * smoothstep(.09,.26,slab.r - slab.b);
  slab *= mix(vec3(1.),vec3(1.12,.95,.81),.5 * cold * washSoft(stain.x + .12 * (grain.y - .5) + .5 * ragged,.59,.12 + g));
  slab *= mix(vec3(1.),vec3(1.11,1.02,.87),.4 * cold * washSoft(stain.y - .12 * (grain.x - .5) - .5 * ragged,.57,.1 + g));
  slab *= mix(vec3(1.),vec3(.85,.92,.99),.6 * washSoft(stain.z + .1 * (grain.w - .5) + .5 * ragged,.58,.1 + g));
  // Pigment settles where one wash dries against the next.
  slab *= 1. - .12 * hard.x * penLine(abs(iron - .466),.007,.012 + g) - .11 * hard.y * penLine(abs(milk - .551),.007,.012 + g);
  // Keep the finest grain out of the joints or a hairline turns to stitches.
  vec4 joint = rockJoints(p + .13 * (chips.yz - .5) + .012 * close * (grit.yz - .5));
  // Every slab sits at its own tone.
  slab *= .93 + .14 * hash12(vec2(joint.w, 4.));

  // Long swells, planed smooth. A warm wash lies along the shoulder that
  // faces the sun and a cool one behind it, dragged out along the strike.
  // Shade it from the sun that throws the shadows across this rock.
  vec2 noon = -vec2(uShadeMatrix[0].z,uShadeMatrix[2].z);
  vec2 sky = vec2(dot(noon, uDrying.wz * vec2(1.,-1.)), dot(noon, uDrying.zw));
  sky /= max(length(sky),1e-5);
  vec2 sun = strike * sky;
  vec2 sway = 1.2 * (grain.xz - .5) + .2 * (chips.xw - .5);
  vec4 drag = vnoise4(bent_ * vec2(4.3,.5) + .7 * grain.xy);
  // Two trains of swell, one long and one short, bent by the washes. The
  // slope of each toward the sun is exact, so it needs no more lookups.
  float back = .6 * q.x + .11 * q.y + 5.2 * bed.z + .5 * grain.x;
  float knob = 1.63 * q.x - .37 * q.y + 4.1 * bed.x + 1.3 * grain.z;
  float lit = .13 * dot(sun,vec2(.98,.18)) * cos(back) * (.4 + 1.2 * bed.w)
    + .1 * dot(sun,vec2(.975,-.22)) * cos(knob) * (.2 + 1.6 * bed.y);
  // It flattens out under cloud, as the cast shadows do.
  lit *= .45 + .55 * smoothstep(0.,.5,uShadeStrength);
  float brush = lit + .5 * ragged + .13 * (drag.x - .5);
  float crest = washSoft(brush,.095,.024 + 1.3 * g), lee = 1. - washSoft(brush,-.085,.024 + .04 * smoothstep(.35,.65,lost.w) + 1.3 * g);
  slab *= 1. + lit * vec3(.8,.72,.58) + (1. - smoothstep(.06,.2,g)) * .19 * (drag.y - .5);
  slab += vec3(.05,.04,.022) * crest;
  if (close > 0.) slab = bristles(slab,q,sway,chips,grit,vec2(close * smoothstep(.24,.46,.7 * grain.x + .3 * bed.y),smoothstep(.32,.56,.55 * grain.z + .45 * chips.y)),g);
  slab *= 1. - lee * vec3(.17,.115,.05);

  // The outer skin of the rock breaks off in sheets, stepping down to the
  // lake in short straight runs. Each has a sunlit lip, a cool broken face
  // and shade at its foot.
  // The long curves are exact: read from the noise table they climb in
  // steps, and the edge turns into a saw.
  vec4 notch = textureLod(tNoise,vec2(.79 * p.x - .17 * p.y + .5,29.5) / 256.,0.);
  float s1 = .21 * p.x + .085 * p.y + 1., s2 = .39 * p.x - .13 * p.y + 2.;
  float sheet = .137 * p.y - .035 * p.x + .2 * sin(s1) + .1 * sin(s2) + .07 * kink(.093 * p.x + .21)
    + .035 * kink(.23 * p.x + .04 * p.y) + .12 * (notch.y - .5) + .03 * (chips.x - .5);
  vec4 nick = textureLod(tNoise,vec2(3.3 * p.x + .9 * p.y + .5,53.5) / 256.,0.);
  sheet += .022 * (nick.x - .5) + .008 * (grit.x - .5) * close;
  vec2 pitch = vec2(-.035 + .042 * cos(s1) + .039 * cos(s2), .137 + .017 * cos(s1) - .013 * cos(s2));
  float level = floor(sheet), born = hash12(vec2(level,9.));
  float lip = (fract(sheet) - .3 - .4 * born) / length(pitch);
  // Each sheet runs for a dozen metres and dies out in the stone.
  float lifted = smoothstep(.05,.8,sin(.23 * p.x + 5. * born + 2.1 * level + .8 * sin(.13 * p.x + level) + 1.6) + .9 * (bed.w - .5) + .5 * (notch.x - .5));
  float thick = lifted * (.018 + (.1 + .3 * hash12(vec2(level,3.))) * smoothstep(.22,.95,.6 * notch.z + .4 * bed.z)) * (.55 + .9 * nick.z);
  float brink = washSoft(-lip,0.,.012 + g), face = brink - washSoft(-lip,thick,.015 + g);
  float shade = max(0.,brink * (1. - smoothstep(0.,.22 + 1.5 * thick,-lip - thick)) - face);
  float facing = smoothstep(-.5,.5,-sky.y);
  slab *= 1. + lifted * (lip > 0. ? .1 * exp(-.8 * lip) : -.12 * exp(.8 * lip));
  // The broken face splits into blocks, one a little cooler than the next.
  float block = 1.27 * p.x + .6 * notch.w;
  vec3 broken = mix(vec3(.46,.49,.55),vec3(.88,.81,.73),facing) * (.8 + .42 * hash12(vec2(floor(block),level)));
  broken *= 1. - .45 * step(.4,hash12(vec2(floor(block + .5),level + 7.))) * penLine(abs(fract(block + .5) - .5) / 1.27,.014,.004 + g);
  // Weather has rounded some of them off and split a ledge or two along the grain.
  float ledge = penLine(abs(lip + thick * (.35 + .3 * nick.w)),.006 + .02 * thick,.004 + g) * smoothstep(.45,.6,nick.y);
  broken *= (1. + .5 * (chips.z - .5) + .3 * close * (grit.y - .5)) * (1. - .4 * ledge);
  broken = mix(broken,broken * 1.28 + .05,smoothstep(.5,.7,.5 * chips.w + .5 * nick.x));
  slab *= mix(vec3(1.),broken,face);
  slab *= 1. - shade * lifted * mix(.34,.16,facing) * vec3(1.,.88,.7);
  slab *= 1. - .38 * lifted * penLine(abs(lip + thick),.014,.005 + 1.2 * g) * smoothstep(.2,.5,nick.w);
  slab += vec3(.21,.18,.125) * lifted * penLine(abs(lip - .035),.012 + .035 * notch.w,.006 + g) * smoothstep(.36,.62,.6 * chips.y + .4 * notch.x);

  // On the dry shoulders.
  if (g < .16) slab = mapLichen(slab,q,chips,grit,smoothstep(.5,.72,.55 * bed.x + .45 * grain.z + .5 * lit),close,g);

  // A few long cracks and more short ones, with whole stone between them.
  if (g < .05) {
    float show = 1. - smoothstep(.022,.05,g);
    vec2 bent = q + .07 * (chips.xy - .5) + .022 * (1. - smoothstep(.003,.011,g)) * (grit.xy - .5);
    slab = mix(slab,frostCracks(frostCracks(slab,bent + 2.3,sun,4.3,.86,.021,g,chips),bent,sun,1.9,.5,.011,g,chips),show);
  }

  slab = iceWorn(slab,q + vec2(1.7,.4),sun,.95 - .5 * lee,grain,chips,grit,g);
  slab = weathered(slab,p,sky,1. - .3 * lee,grain,chips,grit,g);

  // One vein of quartz crosses every joint without a step.
  float vein = p.y - 21. + .27 * p.x + 1.7 * kink(.043 * p.x + .1) + .5 * (grain.x - .5) + .16 * (chips.z - .5);
  float quartz = penLine(abs(vein),.018 + .15 * grain.x * grain.x,.012 + g) * smoothstep(.3,.5,.6 * grain.y + .4 * chips.w);
  slab = mix(slab, vec3(.86,.825,.74) * (.88 + .2 * chips.x), .6 * quartz);

  // The joint itself: a dark line, a worn edge on the lower slab.
  float gap = abs(joint.x);
  // It closes to a hairline wherever no soil has got in.
  float open = smoothstep(.02,.34,joint.z);
  float crack = penLine(gap,.004 + .03 * open * chips.z,.005 + 1.7 * g) * (.22 + .78 * open);
  float spur = penLine(joint.y,.013,.004 + 1.7 * g);
  slab *= 1. - .3 * open * (1. - smoothstep(.03,.7,gap + .5 * (chips.x - .4))) * step(joint.x,0.) * smoothstep(.2,.55,.6 * grain.w + .4 * chips.w);
  if (g < .024) {
    float skinned = (.1 + .5 * smoothstep(.44,.66,.6 * grain.y + .4 * bed.w)) * (1. - smoothstep(.013,.024,g));
    slab = spalls(spalls(slab,q + 7.7,sun,skinned,chips,grit,.34,g),q,sun,.8 * skinned,chips.zwxy,grit.zwxy,.83,g);
  }
  slab += vec3(.15,.128,.1) * open * penLine(abs(joint.x - .062),.026,.01 + g) * smoothstep(.36,.6,chips.y);
  slab *= 1. - .64 * max(crack,.7 * spur);
  // Along a seam that stands open the edge has spalled off in small flat chips,
  // each a fresh facet with a dark step behind it.
  float side_ = abs(fract(1.83 * p.x + .71 * p.y + .1 * joint.w) - .5) + abs(fract(2.61 * p.y - .67 * p.x + .3) - .5);
  float bite = open * .5 * max(0.,side_ + .5 * (grain.y - .5) - .52) - gap, scoop = washSoft(bite,0.,.004 + g);
  if (open > .02 && bite > -.04) {
    slab = mix(slab,slab * (joint.x > 0. ? vec3(1.2,1.13,1.03) : vec3(.86,.88,.92)),.8 * scoop * (1. - crack));
    slab *= 1. - .42 * open * penLine(abs(bite),.0045,.003 + g);
  }

  // What frost has split off lies along the foot of the seam.
  float spoil = lifted * smoothstep(.03,.12,thick) * smoothstep(-.02,.03,-lip - thick) * (1. - smoothstep(.1,.75,-lip - thick)) * smoothstep(.35,.6,grain.x);
  if (g < .02 && max(open,spoil) > .1) {
    float spilt = open * smoothstep(-.75,-.1,joint.x) * (1. - smoothstep(.05,.3,joint.x)) * smoothstep(.3,.6,.5 * grain.x + .5 * bed.y);
    spilt = max(spilt,spoil);
    vec2 noon_ = sky;
    slab = rubble(rubble(slab,p + 3.1,noon_,.55 * spilt,.13,g),p,noon_,.55 * spilt,.29,g);
  }

  // The old pile of stones half way up has settled into what broke off it: chips,
  // grit and a little black soil, thickest in its lee.
  float heap_ = length(p - vec2(1.5,70.3) + .4 * sky) + 1.1 * (grain.x - .5) + .5 * (chips.y - .5);
  if (heap_ < 3. && g < .06) {
    float strewn_ = 1. - smoothstep(1.3,3.,heap_), sunk = 1. - smoothstep(1.2,2.1,heap_ + .5 * (chips.x - .5));
    slab = mix(slab,vec3(.31,.25,.18) * (.75 + .5 * grit.y),.72 * sunk);
    slab *= 1. - .25 * strewn_;
    slab = gritBed(slab,p,g,.5 * strewn_);
    if (g < .03) slab = rubble(rubble(rubble(slab,p + 3.1,sky,.62 * strewn_,.12,g),p + 1.7,sky,.6 * strewn_,.23,g),p,sky,.5 * strewn_,.47,g);
  }

  // Whatever grows here takes the light off the stone at its own foot.
  vec2 at = uDrying.xy + p.x * uDrying.wz * vec2(1.,-1.) + p.y * uDrying.zw;
  vec2 nest = (at - uLitter.xy) * uLitter.z;
  float foot = 0.;
  if (uLitter.z > 0. && max(abs(nest.x),abs(nest.y)) < .49)
    foot = textureLod(tLitter,nest + .5,0.).r * (1. - smoothstep(.36,.49,max(abs(nest.x),abs(nest.y))));
  // Soil is thin here. It lies in the crack and round what is rooted in it,
  // and everywhere between the stone comes through, strewn with grit.
  // A plant that stands out on the slab has a pocket of its own.
  float pocket = smoothstep(.04,.2,foot);
  float bank = min(peatEdge(joint,p),.74 + 1.6 * (1. - smoothstep(.0,.09,foot)) - 2.7 * foot + 1.1 * (grain.x - .5) + .8 * (chips.y - .5)) + .5 * (grain.w - .5) + .24 * (chips.w - .5), peat = 0., moss = 0.;
  if (bank < 1.3) {
    float deep = max(smoothstep(1.02,1.3,joint.z),pocket), roll = 1. + .9 * lit - .13 * lee;
    vec4 knob = vnoise4(p * vec2(1.21,1.07) + .7 * grain.xy + 63.);
    float crumbs = .42 * (chips.x - .5) + .24 * close * (grit.w - .5);
    // A knob of rock comes up through it, less often close to a root.
    float open_ = deep * washSoft(knob.x + crumbs - .5 * smoothstep(.02,.3,foot),.41,.05 + 2. * g);
    bank += crumbs;
    float brink = bank + .14 + .3 * deep * grain.z;
    peat = (1. - washSoft(brink,0.,.05 + g)) * (1. - open_) * smoothstep(.3,.62,max(joint.z,pocket) + .3 * (grain.z - .5));
    vec3 earth = mix(vec3(.265,.2,.135),vec3(.47,.385,.27),washSoft(.6 * chips.z + .4 * knob.z + .2 * (grit.x - .5),.5,.05 + 2. * g));
    earth *= 1. + close * (.34 * (grit.y - .5) - .2 * smoothstep(.62,.8,grit.z));
    slab = mix(slab,earth,.9 * peat);
    slab *= 1. - .3 * close * peat * (1. - smoothstep(.0,.09,-brink));
    float strewn = close * deep * (1. - smoothstep(.1,.9,abs(bank - .1)));
    if (strewn > 0.) slab = mix(slab,vec3(.3,.25,.2),.6 * strewn * flecks(p,.047,.0045,.004,.55,31.,g)) + vec3(.14,.125,.1) * strewn * flecks(p + vec2(3.7,1.3),.058,.005,.0045,.45,47.,g);
    // Moss and reindeer lichen sit in cushions about the roots, each with its
    // own light and shade. The same heap a little nearer the sun tells which
    // way it leans.
    float near_ = smoothstep(0.,.16,foot), rim = max(near_ * (1. - smoothstep(.05,.42,abs(bank + .04))),.8 * smoothstep(.45,.75,joint.z) * (1. - smoothstep(.02,.13,abs(joint.x))));
    float edge = max(near_,.5 * peat) * deep * (1. - smoothstep(.05,.4,abs(bank - .22)));
    if (max(rim,edge) > .02) {
      vec4 heap = .62 * vnoise4(p * 7.7 + .5 * chips.xy + 7.) + .38 * vnoise4(p * 19. + chips.yx), sunny = .62 * vnoise4((p + .035 * sky) * 7.7 + .5 * chips.xy + 7.) + .38 * vnoise4((p + .02 * sky) * 19. + chips.yx);
      heap = .5 + 1.3 * (heap - .5); sunny = .5 + 1.3 * (sunny - .5);
      vec2 crumb = .4 * (grit.xy - .5) * close, brim = vec2(.88 - .33 * rim,.92 - .28 * edge), soft = vec2(.05 + 4. * g);
      vec2 tuft = clamp((heap.xy + crumb - brim) / soft + .5,0.,1.), above = clamp((sunny.xy + crumb - brim) / soft + .5,0.,1.);
      slab *= 1. - .42 * max(above.x * (1. - tuft.x),above.y * (1. - tuft.y)) * vec3(1.,.95,.84);
      vec2 lean = .5 + 2.6 * (heap.xy - sunny.xy) + .9 * crumb.yx + .3 * (chips.yw - .5);
      vec3 green = mix(vec3(.17,.21,.105),vec3(.43,.435,.2),smoothstep(.3,.75,lean.x)) * (1. + .5 * close * (grit.z - .5));
      vec3 grey = mix(vec3(.42,.455,.38),vec3(.74,.74,.61),smoothstep(.25,.75,lean.y));
      slab = mix(slab,grey * roll,.8 * tuft.y);
      slab = mix(slab,green * roll,.9 * tuft.x);
      moss = max(tuft.x,tuft.y);
    }
  }
  // The shade is tight at the stem, and lies a hand's breadth off on the side away
  // from the sun. Without that last bit a shrub hangs over the stone.
  float away_ = 0.;
  if (uLitter.z > 0. && max(abs(nest.x),abs(nest.y)) < .46) {
    vec2 noon = -vec2(uShadeMatrix[0].z,uShadeMatrix[2].z);
    noon *= uLitter.z / max(length(noon),1e-5);
    away_ = max(textureLod(tLitter,nest + .5 + .16 * noon,0.).r,.85 * textureLod(tLitter,nest + .5 + .34 * noon,0.).r) * (1. - smoothstep(.36,.46,max(abs(nest.x),abs(nest.y))));
  }
  slab *= mix(vec3(1.),vec3(.33,.38,.42),max(.35 * smoothstep(.06,.3,foot) + .65 * smoothstep(.3,.62,foot),.72 * uShadeStrength * smoothstep(.3,.62,away_ + .12 * (chips.x - .5))));

  // Crystals of feldspar and black mica, flat to the light. No gloss.
  if (close > 0.) {
    // They gather in swarms, with quiet stone between.
    float bare = close * (1. - .8 * max(peat,moss)) * smoothstep(.4,.7,.62 * grain.w + .38 * chips.z);
    slab *= 1. + bare * (.11 * (grit.w - .5) - .06 * smoothstep(.72,.88,grit.x));
    // Needles, leaves and frost-split chips blow along until a joint
    // or the foot of a sheet stops them.
    float drift = max(max(1. - smoothstep(.1,1.15,min(gap,joint.y)), shade * lifted),.9 * smoothstep(.012,.07,foot) * (1. - smoothstep(.3,.5,foot)));
    // Frost has crumbled the lips of a joint, and what came off lies where it fell.
    if (drift > .2 && g < .018) slab = rubble(rubble(slab,p + 2.7,sky,.62 * close * smoothstep(.2,.8,drift) * smoothstep(.4,.62,chips.w * .4 + grain.x * .6),.085,g),p + 6.1,sky,.4 * close * smoothstep(.3,.9,drift) * smoothstep(.42,.6,grain.y),.17,g);
    slab = groundScatter(slab,vWorld.xz,g,-.05 + .6 * drift,.34 + .3 * peat);
    slab = fallenNeedles(slab,p,g,.7 * drift);
  }
  return nestGrass(crackGrass(frostChips(grained(slab,q,grit,g),noon / max(length(noon),1e-5),.31),p,joint),at);
}

// The dark that belongs under whatever grows on bare stone, right at its foot and
// a little way off on the side the light does not reach.
vec3 underfoot(vec2 at) {
  vec2 nest = (at - uLitter.xy) * uLitter.z;
  float rim = max(abs(nest.x),abs(nest.y));
  if (uLitter.z <= 0. || rim > .48) return vec3(1.);
  vec2 noon = -vec2(uShadeMatrix[0].z,uShadeMatrix[2].z);
  noon *= uLitter.z / max(length(noon),1e-5);
  float foot = textureLod(tLitter,nest + .5,0.).r, lee = max(textureLod(tLitter,nest + .5 + .2 * noon,0.).r,.8 * textureLod(tLitter,nest + .5 + .42 * noon,0.).r);
  return mix(vec3(1.),vec3(.4,.46,.52),(1. - smoothstep(.4,.48,rim)) * max(smoothstep(.06,.5,foot),.75 * uShadeStrength * smoothstep(.1,.5,lee)));
}

// Red feldspar and blue-grey gneiss on Whistle Rock. The grain runs
// obliquely through the whole islet, including the apron at the landing.
vec3 whistleRock(vec2 p, float height, float g) {
  const mat2 strikeWise = mat2(.8,-.6,.6,.8);
  vec2 q = strikeWise * p;
  vec4 bed = vnoise4(q * vec2(.124,.37));
  // Old heat has folded the bands of the gneiss. Straight ones look like boards.
  vec4 bent = vnoise4(q * .19 + 61.);
  vec2 fold = q + vec2(1.3,2.9) * (bent.xy - .5) + vec2(.3,.7) * (bent.zw - .5);
  vec4 grain = vnoise4(fold * vec2(.71,1.7) + bed.zx * .64);
  vec4 chips = vnoise4(fold * vec2(2.9,4.7) + .45 * grain.xy);
  float near = 1. - smoothstep(.03,.11,g);
  vec4 grit = near > 0. ? vnoise4(q * vec2(27.,31.) + 2. * chips.xy) : vec4(.5);
  // Every wash breaks its edge on the grain of the stone.
  float ragged = .13 * (chips.x - .5) + .06 * near * (grit.x - .5), dried = .012 + 1.1 * g;
  float iron = .62 * bed.g + .26 * grain.b + .12 * chips.x;
  vec3 slab = mix(vec3(.183,.239,.29), vec3(.69,.5,.4), .46 * smoothstep(.34,.66,iron) + .4 * washSoft(iron + ragged,.49,dried));
  float feldspar = .49 * bed.r + .38 * grain.g + .13 * chips.w;
  slab = mix(slab, vec3(.86,.76,.62), .86 * (.5 * smoothstep(.38,.72,feldspar) + .5 * washSoft(feldspar - ragged,.54,dried)));
  slab *= .64 + .44 * grain.w + .26 * chips.z;
  // Long joints step sideways where a crosscut meets them.
  // Eased, or every bend in a seam is a corner cut with a knife.
  vec4 along = vnoise4(vec2(.72 * q.x,83.5));
  vec4 across = vnoise4(vec2(.89 * q.y,38.5));
  // Shorter kinks go by the way along alone, or a hairline turns to stitches.
  vec2 jog = vec2(textureLod(tNoise, vec2(5.3 * q.x + .5, 61.5) / 256., 0.).y,textureLod(tNoise, vec2(4.7 * q.y + .5, 67.5) / 256., 0.).y) - .5;
  vec2 snap = vec2(textureLod(tNoise, vec2(15.1 * q.x + .5, 71.5) / 256., 0.).y,textureLod(tNoise, vec2(13.7 * q.y + .5, 77.5) / 256., 0.).y);
  vec4 swing = vnoise4(q * vec2(.29,.34) + 141.);
  float split = .194 * (q.x + .29 * q.y) + .24 * (swing.x - .5) + .2 * across.z + .071 * sqrt(1.3 + (q.y - 4.) * (q.y - 4.)) + .016 * chips.x + .02 * jog.y + .005 * snap.y;
  float strike = .326 * q.y + .34 * (swing.y - .5) + .071 * sqrt(1.3 + (q.x + 2.) * (q.x + 2.)) + .17 * along.g + .072 * bed.b;
  strike += .04 * (fract(split) - .5) + .014 * chips.g + .019 * jog.x + .003 * snap.x;
  // How deep one has opened changes from stride to stride.
  vec2 deep_ = smoothstep(.25,.75,vnoise4(q * .83 + 19.).xy);
  float lip = (fract(strike + .5) - .5) / .326;
  float seam = (fract(split + .5) - .5) / .194;
  // Frost has opened each joint for a few strides here and there. Between them
  // it closes to a hair and is lost in the grain, so no slab is cut out whole.
  vec2 gape = vec2(vnoise(vec2(.33 * q.x,7.1 * floor(strike + .5) + 40.5)),vnoise(vec2(.41 * q.y + 3.,5.3 * floor(split + .5) + .5)));
  gape = smoothstep(.47,.74,gape + .3 * (swing.zw - .5) + .12 * (chips.zw - .5));
  // A long one stops short of a crosscut that is shut: it steps aside there.
  gape.x *= mix(smoothstep(.1,.8,abs(seam)),1.,gape.y);
  float broken = .49 + .51 * smoothstep(.16,.61, .55 * bed.a + .45 * chips.r);
  float slabId = hash12(floor(vec2(split,strike)));
  float cut = min(abs(lip),abs(seam));
  vec2 blend = vec2(abs(lip),abs(seam)) / (.023 + g + .9 * (1. - gape));
  slab *= 1. + .13 * (slabId - .5) * smoothstep(.0,1.,min(blend.x,blend.y));
  // Uneven washes catch on the long faces. Use two broken edges to
  // lift a patch of paper or stain it with a pool of indigo.
  vec2 brush = vec2(.83 * fold.x + .44 * fold.y, 1.9 * fold.y - .29 * along.x);
  vec4 planes = textureLod(tNoise,(brush + .5) / 256.,0.);
  float pool = min(planes.g + .31 * chips.x, .29 + .58 * grain.z + .29 * along.w);
  float dark = washSoft(pool,.678,.019 + 1.17 * g);
  float paleFace = washSoft(.68 * planes.a + .32 * grain.b,.627,.033 + 1.48 * g);
  float ink = penLine(abs(pool - .65), .013, .017 + 1.23 * g);
  slab *= 1. - vec3(.31,.25,.163) * dark - vec3(.23,.18,.14) * ink * grain.x;
  slab += vec3(.158,.134,.098) * paleFace * (.5 + .5 * along.g);
  if (near > 0.) slab = bristles(slab,fold.yx,1.2 * (grain.xz - .5) + .2 * (chips.xw - .5),chips,grit,vec2(near * smoothstep(.3,.52,.6 * grain.x + .4 * bed.a),smoothstep(.36,.62,.55 * grain.z + .45 * chips.y)),g);
  if (g < .16) slab = mapLichen(slab,q,chips,grit,smoothstep(.48,.7,.55 * bed.a + .45 * grain.z),near,g);
  // Thin wedges flake off along the strike. Two cuts at different
  // inclinations expose a cool face and a short warm facet above it.
  // Each is a splinter some strides long, drawn out to a point at both ends.
  float facet = strike * 2.84 + .59 * along.b - .27 * across.x + .087 * grain.a + .07 * (chips.y - .5);
  float wedge = fract(facet + .5) - .5;
  float splinter = smoothstep(.45,.75,vnoise(vec2(.37 * q.x + 9.,3.7 * floor(facet + .5) + .5)) + .16 * (chips.w - .5));
  float rise = splinter * (.29 * (along.w - .42) + .27 * (across.g - .45) + .085 * (grain.w - .5));
  float broad = .014 + g;
  float scale = smoothstep(.0,.25,splinter) * smoothstep(.08,.43,cut) * (1. - smoothstep(.11,.37,g));
  float wing = washSoft(wedge, min(.0,-rise),broad) - washSoft(wedge,.0,broad);
  float upstand = washSoft(wedge,.0,broad) - washSoft(wedge,max(.0,.58 * rise),broad);
  slab *= 1. - vec3(.42,.35,.26) * wing * scale;
  slab += vec3(.206,.172,.132) * upstand * scale;
  slab *= 1. - .38 * penLine(abs(wedge),.008,broad) * scale * smoothstep(.04,.18,rise);
  // Let the darker plane taper to a point, then pick out the chipped
  // edge. Both pieces meet along the same hairline of pooled pigment.
  float thick = (.034 + .22 * abs(along.w - .33) + .044 * chips.g) * gape.x * (.8 + .8 * jog.x) * (.12 + 1.5 * deep_.x * deep_.x);
  float aa = .013 + g;
  float shade = (washSoft(lip,-thick,aa) - washSoft(lip,.0,aa)) * smoothstep(0.,.3,gape.x);
  float bevel = (washSoft(lip,.0,aa) - washSoft(lip,.018 * gape.x + .34 * thick,aa)) * smoothstep(0.,.3,gape.x);
  float score = max(penLine(abs(lip),.002 + .021 * gape.x * snap.x,aa) * smoothstep(.04,.6,gape.x),
                    penLine(abs(seam),.0015 + .035 * gape.y * chips.z * snap.y,aa) * smoothstep(.04,.6,gape.y));
  slab *= 1. - broken * (.52 * shade + .24 * gape.x * (1. - smoothstep(.02,.21,abs(lip))));
  // Weather has worked back from every open one: grit and algae darken the stone
  // beside it, with a ragged edge, and the crack itself is half silted up.
  vec2 worn = (vec2(.05,.04) + .3 * chips.xz * chips.xz) * (.4 + 1.2 * deep_) * gape + .05 * (grit.xy - .5) * gape;
  float aged = max(1. - washSoft(abs(lip),worn.x,.03 + g),1. - washSoft(abs(seam),worn.y,.03 + g));
  slab *= 1. - vec3(.24,.27,.3) * aged * (.5 + chips.y);
  slab *= 1. - (.16 + .5 * smoothstep(.3,.7,.5 * chips.w + .5 * deep_.x)) * score;
  slab += vec3(.24,.2,.14) * broken * bevel * smoothstep(.3,.62,grain.y);
  slab += vec3(.2,.155,.105) * smoothstep(.1,.6,gape.y) * penLine(abs(seam - .031), .012,aa) * smoothstep(.36,.6,chips.y);
  // Frost cracks wander off across the whole stone between them.
  if (g < .05) {
    vec2 noon = -vec2(uShadeMatrix[0].z,uShadeMatrix[2].z);
    vec2 sun = strikeWise * vec2(dot(noon,uLanding.wz * vec2(1.,-1.)),dot(noon,uLanding.zw));
    vec2 bent = q + .07 * (chips.xy - .5) + .022 * (1. - smoothstep(.003,.011,g)) * (grit.xy - .5);
    slab = iceWorn(slab,q.yx + 3.1,sun.yx / max(length(sun),1e-5),.8,grain,chips,grit,g);
    slab = mix(slab,frostCracks(slab,bent.yx + 5.1,sun.yx / max(length(sun),1e-5),2.6,.92,.012,g,chips),1. - smoothstep(.022,.05,g));
    if (g < .026) {
      sun /= max(length(sun),1e-5);
      slab = mix(slab,frostCracks(slab,bent + 11.7,sun,1.4,.62,.007,g,chips.yzwx),1. - smoothstep(.014,.026,g));
      float skinned = (.12 + .55 * smoothstep(.42,.64,.55 * grain.x + .45 * bed.b)) * (1. - smoothstep(.014,.026,g));
      slab = spalls(spalls(slab,q.yx + 7.7,sun.yx,skinned,chips,grit,.36,g),q.yx,sun.yx,.8 * skinned,chips.zwxy,grit.zwxy,.88,g);
      float spilt = max(gape.x * (1. - smoothstep(.05,.5,abs(lip + .12))),.8 * gape.y * (1. - smoothstep(.05,.4,abs(seam)))) * smoothstep(.35,.6,grain.y);
      slab = rubble(rubble(slab,q + 5.3,sun,.75 * spilt,.13,g),q,sun,.5 * spilt,.27,g);
    }
  }
  {
    vec2 noon = -vec2(uShadeMatrix[0].z,uShadeMatrix[2].z), sun = vec2(dot(noon,uLanding.wz * vec2(1.,-1.)),dot(noon,uLanding.zw));
    slab = weathered(slab,p,sun / max(length(sun),1e-5),.95,grain,chips,grit,g);
  }
  // Water that has stood in a joint runs out down the stone and dries there: rust
  // from the iron in it, and next to that the black of old algae.
  vec4 seep = vnoise4(vec2(4.3 * q.x + .8 * chips.x,.62 * q.y + 9.));
  float ran = smoothstep(.1,.5,gape.x) * smoothstep(-1.5,-.02,lip) * step(lip,0.);
  slab *= mix(vec3(1.),vec3(1.1,.8,.56),.75 * ran * washSoft(seep.x + .16 * (grit.x - .5),.55 - .1 * ran,.05 + g));
  slab *= mix(vec3(1.),vec3(.55,.6,.64),.7 * ran * washSoft(seep.y + .16 * (grit.y - .5),.58 - .08 * ran,.05 + g));
  // Moss holds on in the joints that stand open, in short runs.
  float cushion = smoothstep(.45,.8,gape.x) * smoothstep(.42,.6,seep.z) * (1. - smoothstep(.014,.028,g));
  if (cushion > .02 && abs(lip) < .16) {
    float over = abs(lip + .02) - cushion * (.015 + .075 * grit.z * chips.y) - .02 * (grit.y - .5);
    slab *= 1. - .3 * cushion * (1. - smoothstep(-.01,.035,over));
    slab = mix(slab,mix(vec3(.13,.165,.085),vec3(.41,.42,.18),smoothstep(.25,.75,.5 * chips.w + .5 * grit.w)) * (.8 + .4 * grit.x),.88 * cushion * (1. - washSoft(over,0.,.008 + g)));
  }
  // A pale vein splits twice, like a ribbon of quartz crushed through the
  // granite. It swells and thins, and breaks off where the stone has slipped.
  float band = q.y + .23 * q.x - .43 * abs(q.x - 5.) + .123 * abs(q.x - 11.);
  band += .47 * along.b + .18 * bed.x + .14 * along.w + .06 * (chips.g - .5) + .02 * near * (grit.w - .5);
  float spur = band + .16 * abs(q.x - 6.) - 3.87;
  float vein = abs(band - 2.46) < .57 * abs(band - 9.7) ? band - 2.46 : .57 * (band - 9.7);
  if (abs(vein) > abs(spur) * 2. + .11 * smoothstep(.0,4.,abs(q.x - 6.))) vein = 2. * spur;
  float width = .01 + .2 * along.r * along.r + .02 * chips.w;
  float line = penLine(abs(vein),width,aa) * smoothstep(.34,.5,.6 * grain.y + .4 * chips.w);
  float milk = smoothstep(.12,.58,.47 * grain.b + .53 * chips.y);
  vec3 quartz = mix(vec3(.51,.553,.571),vec3(.95,.9,.8),chips.x);
  slab = mix(slab, quartz, (.3 + .4 * milk) * line);
  slab *= 1. - .22 * penLine(abs(vein + width + .012),.012,aa) * milk;
  // The wet face goes to indigo. Waves leave a broken crest of dried
  // mineral above it and a second, fainter mark of the high water.
  float splash = height + .21 * (grain.r - .5) + .082 * (chips.g - .5);
  float wet = 1. - smoothstep(.28,.45,splash);
  float damp = 1. - smoothstep(.35,.76,splash + .22 * (bed.w - .5));
  slab *= mix(vec3(1.),vec3(.56,.69,.76),damp);
  slab = mix(slab, vec3(.09,.16,.225) * (.57 + .76 * grain.g), .61 * wet);
  float crust = .66 * chips.z + .34 * grain.a;
  float edge = penLine(abs(splash - .36), .03,.021 + .34 * g);
  float high = penLine(abs(splash - .61 + .095 * bed.r), .022,.032 + .38 * g);
  slab += vec3(.52,.501,.416) * smoothstep(.29,.64,crust) * (edge + .48 * high);
  // Gulls whiten the low roost. Leave the outer side exposed to
  // the wash of the lake, with pale chalk trailing down the incline.
  vec2 roost = p - vec2(-3.06,1.58);
  float shelf = length(roost * vec2(.46,.77)) + .32 * (grain.z - .5);
  float lime = .42 * grain.a + .58 * chips.r + .32 * (1. - shelf);
  float pale = smoothstep(.587,.719,lime) * (1. - smoothstep(.78,1.35,shelf));
  slab = mix(slab,vec3(.891,.856,.756) * (.83 + .23 * chips.z),.75 * pale * (1. - .7 * wet));
  // Brittle patches of rock tripe collect on the raised side of each
  // joint. Inland, small pale crystals stand out from the dark matrix.
  if (g < .23) {
    float close = 1. - smoothstep(.085,.23,g);
    vec4 dots = vnoise4(q * vec2(5.6,8.9) + .32 * chips.wy);
    float colony = .44 * bed.a + .35 * chips.w + .21 * dots.g;
    colony += .13 * shade - .22 * damp + .076 * (grain.w - .5);
    float fleck = 1. - smoothstep(.009,.068,g);
    vec4 mica = vec4(.5);
    if (g < .068) mica = vnoise4(q * vec2(8.,32.) + dots.xz * .57);
    // The dry margin curls away from the rock in small scales.
    colony += (.14 * (mica.g - .5) + .086 * (dots.r - .5)) * fleck;
    float body = washSoft(colony,.765,.019 + 2.15 * g);
    float rim = penLine(abs(colony - .745),.014,.011 + 2.35 * g);
    float lipLight = penLine(abs(colony - .79),.012,.011 + 2.35 * g);
    float warmth = smoothstep(.32,.69,.65 * bed.x + .35 * chips.r);
    vec3 lichen = mix(vec3(.074,.145,.102),vec3(.685,.463,.104),warmth);
    slab = mix(slab,lichen * (.47 + .72 * dots.a),.83 * close * body);
    slab *= 1. - .3 * rim * close * smoothstep(.18,.6,dots.r);
    slab += vec3(.392,.328,.203) * lipLight * close * smoothstep(.24,.67,dots.b);
    if (g < .068) {
      // Mica cleaves into narrow fragments against the quartz.
      // Away from joints keep the face unbroken.
      float deposit = smoothstep(.57,.84,.48 * grain.x + .52 * dots.g + .18 * line + .21 * shade);
      float voids = smoothstep(.69,.83,mica.x + .14 * (dots.b - .5));
      slab *= 1. - .36 * deposit * fleck * voids;
      slab += vec3(.27,.249,.204) * smoothstep(.73,.91,mica.w) * fleck * deposit;
      float flakes = .73 * dots.w + .27 * mica.r;
      float flake = penLine(abs(flakes - .58), .034, .01 + 4.6 * g);
      slab += vec3(.27,.23,.16) * fleck * flake * body;
    }
  }
  // The damaged hull slewed a little as Tom pulled it ashore. The keel rode on
  // the high spots: there it rubbed the crust off and left red enamel, thick
  // where it caught the stone and dragged out dry behind.
  if (p.y > 1. && p.y < 17. && abs(p.x + 1.8) < 1.8 && g < .11) {
    float track = -1.23 - .065 * (p.y - 8.) - .63 * smoothstep(11.,16.,p.y) + .19 * sin(.79 * p.y);
    float u = p.x - track, fade = smoothstep(1.,4.,p.y) * (1. - smoothstep(15.7,17.,p.y)) * (1. - smoothstep(.032,.11,g));
    vec4 drag = vnoise4(vec2(u * 31.,p.y * 1.28));
    vec4 scratch = vnoise4(vec2(u * 71. + 6. * drag.x,p.y * 5.3) + 23.);
    float high = .45 * chips.r + .25 * grain.w + .3 * drag.y;
    float lane = 1. - washSoft(abs(u - .02) + .16 * (chips.y - .5) + .05 * (drag.z - .5),.07,.03 + g);
    slab = mix(slab,vec3(.86,.79,.68) * (.84 + .24 * grain.g),.5 * fade * lane * washSoft(high + .32 * (scratch.x - .5),.5,.06 + 5. * g));
    slab *= 1. - .27 * fade * lane * washSoft(scratch.y + .9 * (high - .5),.68,.08 + 5. * g);
    float run = p.y / 1.17, id = floor(run);
    vec4 r = textureLod(tNoise,vec2(id + .5,19.5) / 256.,0.);
    float t = (run - id - .3 * r.x) / (.3 + .4 * r.y) + .34 * (scratch.z - .5) + .1 * (chips.w - .5), off = u - .09 * (r.z - .5) - .03 * (chips.y - .5);
    float form = t > 0. && t < 1. ? smoothstep(0.,.3,t) * (1. - t) : 0.;
    float coat = washSoft((.026 + .05 * r.w) * form,abs(off) + .001,.005 + g) * step(.001,form);
    coat *= washSoft(scratch.w + .9 * (1. - t) * high,.52,.08 + 5. * g) * fade;
    vec3 enamel = mix(vec3(.47,.088,.045),vec3(.8,.215,.1),smoothstep(.2,.75,.6 * drag.w + .4 * chips.z));
    slab = mix(slab,enamel,.86 * coat);
  }
  slab = grained(slab,q.yx,grit,g);
  vec2 nest = (vWorld.xz - uLitter.xy) * uLitter.z;
  if (uLitter.z > 0. && g < .14 && max(abs(nest.x),abs(nest.y)) < .48) {
    float foot = textureLod(tLitter,nest + .5,0.).r;
    if (foot > .02) slab = mix(slab,bedded(slab,vWorld.xz,foot,vnoise4(vWorld.xz * 3.1),vnoise4(vWorld.xz * 11.),g),1. - smoothstep(.1,.14,g));
  }
  return nestGrass(slab * mix(vec3(1.),underfoot(vWorld.xz),.6),vWorld.xz);
}

// Gull Rock is a bare white apron under a colony of birds. Expose
// the long planed ridges above the water with a darker washed edge.
vec3 gullRock(vec3 base, vec2 point, float height, float g, float fine) {
  const mat2 strikeWise = mat2(.961,-.276,.276,.961);
  vec2 cut = strikeWise * point;
  vec4 drift = vnoise4(cut * vec2(.24,.47));
  float span = length((point - vec2(0.,7.)) * vec2(.79,1.));
  float area = 1. - smoothstep(12.,23.,span + 3.1 * (drift.y - .5));
  if (area <= 0.) return base;
  vec4 ribs = vnoise4(cut * vec2(.67,2.3) + .38 * drift.yz);
  vec4 chips = vnoise4(cut * vec2(2.6,5.1) + .5 * ribs.xy);
  float dry = smoothstep(-.17,.35, height + .27 * (ribs.x - .5)), near = fine * (1. - smoothstep(.03,.11,g));
  vec4 grit = near > 0. ? vnoise4(cut * vec2(27.,31.) + 2. * chips.xy) : vec4(.5);
  // Every wash breaks its edge on the grain of the stone.
  float ragged = .13 * (chips.x - .5) + .06 * near * (grit.x - .5), dried = .012 + 1.1 * g;
  float ridge = .63 * drift.b + .37 * ribs.g, rust = .62 * drift.w + .38 * ribs.x;
  vec3 granite = mix(vec3(.27,.296,.31),vec3(.694,.646,.563),.45 * smoothstep(.24,.79,ridge) + .55 * washSoft(ridge + ragged,.47,dried));
  granite = mix(granite,vec3(.66,.49,.37),.55 * washSoft(rust - ragged,.57,dried));
  granite *= .84 + .3 * ribs.z + .14 * chips.z;
  if (near > 0.) granite = bristles(granite,cut.yx,1.2 * (ribs.xz - .5) + .2 * (chips.xw - .5),chips,grit,vec2(near * smoothstep(.3,.52,.6 * ribs.x + .4 * drift.w),smoothstep(.36,.62,.55 * ribs.z + .45 * chips.y)),g);
  // Successive seasons leave a broken white crust from the gulls
  // above the splash zone. Rain washes thin fingers toward the lake.
  vec4 runoff = vnoise4(cut * vec2(3.1,.83) + .63 * ribs.xy);
  float crust = .42 * drift.r + .37 * runoff.g + .21 * ribs.y + .6 * ragged;
  float chalk = washSoft(crust,.53,.014 + dried) * smoothstep(.27,.7,height + .31 * (runoff.b - .5));
  vec3 lime = mix(vec3(.7,.679,.598), vec3(1.,.971,.885), runoff.x) * (.9 + .2 * chips.y);
  // It is thin before it is gone.
  chalk = .62 * chalk + .38 * smoothstep(.36,.56,crust) * smoothstep(.27,.7,height + .31 * (runoff.b - .5));
  granite = mix(granite, lime, .8 * chalk);
  granite *= 1. - .14 * penLine(abs(crust - .522),.006,.01 + g);
  if (g < .16) granite = mapLichen(granite,cut,chips,grit,smoothstep(.44,.66,.55 * drift.w + .45 * ribs.y),near,g);
  // Two long weathered cuts traverse the slab. Shift the shorter
  // cut rather than drawing an even lattice around the colony.
  // Each gapes for a few strides at a time and closes to a hair between.
  float jog = .16 * (textureLod(tNoise, vec2(4.9 * cut.x + .5, 61.5) / 256., 0.).y - .5);
  float cutA = cut.y - 2.6 - .53 * drift.b - .18 * runoff.g + jog;
  float cutB = cut.y - 9.4 + .81 * cut.x + .67 * drift.g + .31 * ribs.w + jog;
  cutB += .37 * abs(cut.x + 3.) - .23 * abs(cut.x - 2.7);
  float cleft = abs(cutA) < abs(cutB) ? cutA : cutB;
  float gape = smoothstep(.42,.72,.5 * drift.x + .2 * runoff.w + .5 * vnoise(vec2(.43 * cut.x,cleft == cutA ? 40.5 : 47.5)));
  granite *= 1. - .3 * gape * (1. - smoothstep(.03,.4,abs(cleft + .1)));
  granite *= 1. - .72 * smoothstep(0.,.3,gape) * penLine(abs(cleft), .002 + .03 * gape * chips.w, .006 + g);
  granite += vec3(.2,.17,.14) * gape * penLine(abs(cleft - .06), .024, .012 + g);
  if (near > 0. && g < .05) {
    vec2 noon = -vec2(uShadeMatrix[0].z,uShadeMatrix[2].z);
    vec2 sun = strikeWise * vec2(dot(noon,uLanding.wz * vec2(1.,-1.)),dot(noon,uLanding.zw));
    vec2 bent = cut + .07 * (chips.xy - .5) + .022 * (1. - smoothstep(.003,.011,g)) * (grit.xy - .5);
    granite = mix(granite,frostCracks(granite,bent.yx + 3.7,sun.yx / max(length(sun),1e-5),2.9,.75,.015,g,chips),1. - smoothstep(.022,.05,g));
  }
  return mix(base, granite, area * dry * .84);
}

// On the high shores the granite stands in broken beds. A face is painted the
// way the level stone is, in planes with a brush of their own, so roll it out
// flat first: x runs level along it and y up its fall. Laid on from above, a
// wash drags down a steep wall like smoke.
vec3 rockLedges(vec3 base, vec3 p, float g, float moss, float sun, float fine, float up) {
  // The caller lays this on thinly near the foot of a face, over a soft wash of
  // its own, and stone seen through that is fog. Where any of it shows, let it
  // show in full: return what the caller's thin coat turns into this.
  float coat = uFromMap * max(smoothstep(1.6,5.6,p.y) * (1. - smoothstep(.79,.992,vColor.b)),.49 * smoothstep(.7,2.4,p.y) * (1. - smoothstep(.71,.955,up)))
    * (1. - .16 * moss) * (1. - smoothstep(.24,.72,g));
  // Nothing of it comes through deep moss.
  if (coat < .008 || moss > .995) return base;
  const mat2 strike = mat2(.86,-.51,.51,.86);
  vec2 q = strike * p.xz, away = strike * vN.xz;
  vec4 belt = vnoise4(q * .113 + vec2(.023,-.041) * p.y + 81.);
  vec4 chip = vnoise4(q * .74 + vec2(.61,-.53) * p.y);
  // Where the hill turns a corner the brush turns with it, along a ragged edge.
  bool side = abs(away.x) * (.75 + .5 * chip.w) > abs(away.y);
  vec2 f = side ? vec2(q.y,-sign(away.x) * q.x) : vec2(q.x,-sign(away.y) * q.y);
  f.y = .77 * f.y + .64 * p.y;
  vec4 plane = vnoise4(f * vec2(.25,.34) + .42 * belt.xy + 11.);
  vec4 nick = vnoise4(f * vec2(1.7,2.6) + .6 * chip.zw);
  float close = fine > 0. ? 1. - smoothstep(.03,.1,g) : 0.;
  vec4 grit = close > 0. ? vnoise4(f * vec2(21.,24.) + 2. * nick.xy) : vec4(.5);
  // Every wash breaks its edge on the grain of the stone.
  float ragged = .11 * (nick.w - .5) + .07 * (chip.y - .5) + .06 * close * (grit.x - .5), aa = .014 + 1.1 * g;
  float iron = .6 * plane.w + .4 * belt.g + ragged, milk = .62 * plane.x + .38 * chip.z - ragged, cool = .64 * plane.y + .36 * chip.x + ragged;
  // Its edge is found in one place and lost in the next.
  vec3 bleed = .02 + aa + .3 * smoothstep(.42,.68,vnoise4(f * vec2(.47,.61) + 29.).xyz), hard = 1. - smoothstep(.03,.14,bleed);
  vec3 rock = mix(uRockA * vec3(.86,.95,1.03),uRockB * vec3(1.09,.98,.9),washSoft(iron,.5,bleed.x));
  rock = mix(rock,uRockB * vec3(1.3,1.27,1.16),.55 * washSoft(milk,.59,bleed.y));
  rock = mix(rock,uRockA * vec3(.68,.77,.86),(.68 - .52 * smoothstep(.72,.9,up)) * washSoft(cool,.56,bleed.z));
  // The rain washes its silt down over the gentle foot, and that is warmer.
  rock = mix(rock,vec3(.6,.53,.42) * (.7 + .6 * plane.z),.5 * smoothstep(.76,.95,up));
  // Pigment settles where one wash dries against the next.
  rock *= 1. - .14 * hard.x * penLine(abs(iron - .496),.008,.012 + g) - .13 * hard.z * penLine(abs(cool - .556),.008,.012 + g);

  // Ribs and hollows. One flank takes the light, the other lies in its own shade.
  vec2 noon = strike * -vec2(uShadeMatrix[0].z,uShadeMatrix[2].z);
  noon /= max(length(noon),1e-5);
  float raking = side ? noon.y : noon.x;
  float roll = raking * cos(1.05 * f.x + .24 * f.y + 4.6 * plane.z + 1.2 * chip.x) * (.3 + 1.3 * belt.w);
  float brush = .13 * roll + .5 * ragged;
  float crest = washSoft(brush,.075,.02 + 1.3 * g), lee = 1. - washSoft(brush,-.07,.022 + 1.3 * g);
  rock *= 1. + .13 * roll * vec3(.8,.72,.58);
  rock += vec3(.055,.045,.026) * crest;
  if (close > 0.) rock = bristles(rock,f.yx,1.2 * (chip.xz - .5) + .2 * (nick.xw - .5),nick,grit,vec2(close * smoothstep(.24,.46,.7 * chip.x + .3 * belt.y),smoothstep(.32,.56,.55 * chip.z + .45 * nick.y)),g);
  rock *= 1. - lee * vec3(.24,.17,.08);

  // Rain has run down the steep parts for ever and left long stains, black where
  // it lingers, rust beside it.
  float steep = 1. - smoothstep(.6,.9,up);
  vec4 rain = vnoise4(vec2(1.5 * f.x + .5 * (nick.x - .5) + .35 * chip.w,.17 * f.y) + 23.);
  rock *= mix(vec3(1.),vec3(.52,.53,.57),.75 * steep * washSoft(rain.x + .6 * ragged,.63,.04 + aa));
  rock *= mix(vec3(1.),vec3(1.14,.83,.55),.6 * steep * washSoft(rain.z + .6 * ragged,.65,.04 + aa));

  // The beds. Each breaks off in a ledge that runs for some metres and dies out
  // in whole stone: a sunlit lip, a cool broken face under it, shade at its foot.
  float bed = .43 * p.y + .07 * q.x - .05 * q.y + 1.5 * (belt.y - .5) + .4 * (plane.z - .5) + .13 * (chip.y - .5) + .04 * (nick.z - .5);
  // Counted in metres down the face, or a ledge on a gentle slope turns into a
  // band of mist.
  float level = floor(bed + .5), rise = (bed - level) / (.43 * max(sqrt(1. - up * up),.3)), wide = .012 + g;
  vec4 born = textureLod(tNoise,vec2(level + 40.5,61.5) / 256.,0.);
  float flat_ = smoothstep(.68,.9,up), runs = smoothstep(.4,.72,vnoise(vec2(.27 * f.x + 9. * born.x,3.7 * level + .5)) + .3 * (chip.z - .5)) * (1. - smoothstep(.84,.93,up));
  // Only a steep face shows the height of one. Lower down it is a lip.
  float thick = runs * (.05 + .51 * born.y * (1. - flat_)) * (.5 + nick.y), brink = washSoft(-rise,0.,wide);
  float face = brink - washSoft(-rise,thick,wide + .02);
  float block = .9 * f.x + .6 * nick.w;
  vec3 broken = mix(vec3(.4,.46,.56),vec3(.7,.68,.66),sun) * (.8 + .42 * hash12(vec2(floor(block),level)));
  broken *= 1. - .45 * step(.4,hash12(vec2(floor(block + .5),level + 7.))) * penLine(abs(fract(block + .5) - .5) / .9,.014,.004 + g);
  rock *= 1. + runs * (rise > 0. ? .12 * exp(-2.8 * rise) : 0.);
  rock *= mix(vec3(1.),broken,face);
  rock *= 1. - .42 * runs * max(0.,brink * exp((-3.2 - 11. * flat_) * max(0.,-rise - thick)) - face) * vec3(1.,.88,.7);
  rock *= 1. - .5 * runs * penLine(abs(rise + thick),.012,.6 * wide);
  rock += vec3(.21,.18,.125) * (.35 + .65 * sun) * runs * penLine(abs(rise - .025),.012 + .03 * nick.z,.6 * wide) * smoothstep(.34,.6,chip.y);

  if (fine > 0. && g < .29) {
    if (g < .16) rock = mapLichen(rock,f,nick,grit,smoothstep(.5,.72,.55 * plane.x + .45 * chip.z + .1 * roll),close,g);
    // Frost has opened a few long cracks, and more short ones.
    vec2 bent = f + .09 * (nick.xy - .5) + .022 * close * (grit.xy - .5), low = vec2(raking,.6);
    if (moss < .6 && g < .14) rock = mix(rock,frostCracks(rock,bent + 2.3,low,5.3,.8,.04,g,nick),1. - smoothstep(.09,.14,g));
    if (moss < .6 && g < .05) rock = mix(rock,frostCracks(rock,bent,low,2.1,.45,.014,g,nick),1. - smoothstep(.022,.05,g));
  }
  // Moss holds on in patches with a crisp edge, thickest along its rim.
  // It creeps up over the foot of the face, where the rain leaves its silt.
  float turf = moss + .8 * ragged + .36 * (nick.x - .5) + .34 * close * (grit.y - .5) + .3 * smoothstep(.78,.92,up) * smoothstep(.02,.2,moss), green = washSoft(turf,.5,.06 + .7 * g);
  vec3 lit = mix(rock * (1. - .22 * smoothstep(.2,.45,turf)),base * (1. + (1. - smoothstep(.8,.99,moss)) * (.24 * (nick.z - .5) + .1 * close * (grit.z - .5))),green);
  return mix(base,lit,washSoft(coat + .07 * ragged,.024,.02) / coat);
}

// A worn band of grit and small detached scales of granite. Project
// the fractures obliquely to break up long cuts across the trail.
vec3 treadLedges(vec3 base, vec2 q, float h, float mv2, float weight,
                 float offset, float verge, float footprint, float traverse, float steep, inout float path) {
  float strength = weight * (1. - smoothstep(.035,.115,footprint));
  float load = strength * (1. - smoothstep(.45,1.04,verge));
  vec2 p = mat2(.71,-.71,.71,.71) * q + vec2(.19,.24) * h;
  // On steep stretches the tread crosses the exposed strata. Keep
  // the gravel in shallow pockets beside the rock.
  load *= 1. - .75 * steep;
  vec4 bed = vnoise4(p * vec2(1.63,2.4));
  vec4 grit = vnoise4(p * 8.37 + bed.xy * .24);
  float split = .52 * bed.z + .28 * grit.y + .2 * mv2;
  // Bedrock comes up at the sides, worn flat. Boots keep the middle clear of it.
  float chip = washSoft(split + .07 * (grit.x - .5),.63,.035 + 2. * footprint) * mix(smoothstep(.16,.5,abs(offset)),1.,steep);
  float wick = smoothstep(.15,.53,bed.w);
  vec3 earth = mix(vec3(.31,.236,.166),vec3(.57,.477,.32),grit.w);
  base = mix(base,earth,load * (.25 + .37 * wick));
  float rim = max(smoothstep(.53,.62,split) - chip,0.) * mix(smoothstep(.16,.5,abs(offset)),1.,steep);
  vec3 shale = mix(vec3(.45,.41,.35),vec3(.7,.64,.54),grit.z);
  base = mix(base,shale,chip * load);
  base *= 1. - .27 * load * rim;
  path = max(path,.57 * load * (1. - chip));
  float lichen = smoothstep(.49,.71,bed.x + .32*(grit.z-.5));
  float margin = 1. - smoothstep(.05,.43,abs(abs(offset) - .99));
  base = mix(base,vec3(.25,.265,.115),lichen * strength * margin * .55);
  if (steep > 0.) {
    // Bare stone steps wear level across the incline. Break them up
    // with the same chipped edges and grit as the soil on either side.
    vec4 ledges = vnoise4(vec2(offset * 1.47,h * 2.71) + .3 * bed.xy);
    float line = h * 2.1 + .082 * offset + .37 * (ledges.y - .5)
      + .13 * (grit.z - .5) + .61 * (bed.z - .5) + .24 * (ledges.x - .5);
    float joint = fract(line + .5) - .5;
    float stepWeight = steep * strength * (1. - smoothstep(.57,1.18,verge))
      * smoothstep(.1,.49,.72 * ledges.z + .28 * grit.y);
    float shade = penLine(abs(joint + .095),.094,.043 + 2.7 * footprint);
    float edge = penLine(abs(joint - .056),.062,.038 + 2.7 * footprint);
    vec3 stepWash = mix(vec3(.18,.214,.233),vec3(.618,.583,.523),ledges.y);
    base = mix(base,stepWash,stepWeight * .85);
    base *= 1. - .42 * shade * stepWeight;
    base += vec3(.27,.214,.172) * edge * stepWeight;
  }
  // A fan of broken shale chips on the shoulder. Draw the dark bottom
  // of each fracture against the warm earth and pick out a thin bevel.
  float shoulder = traverse * strength * (1. - smoothstep(.23,.71,abs(verge - .86)));
  if (shoulder > 0. && footprint < .05) {
    // Bend each scatter with the soil wash, thinning from loose
    // clusters to individual grains as the rock shelves flatten.
    vec2 grid = p * 5. + .86 * bed.zy;
    vec4 scale = textureLod(tNoise,(floor(grid) + .5) / 256.,0.);
    vec2 d = fract(grid) - .5 + .35 * (scale.xy - .5);
    float size = .073 + .193 * scale.z;
    vec2 axis = normalize(scale.xy - vec2(.451,.52));
    d = vec2(dot(axis,d), dot(vec2(-axis.y,axis.x),d));
    float crack = max(max(abs(d.x),1.74 * abs(d.y)), abs(d.x + d.y)) - size;
    float grain = shoulder * (1. - smoothstep(.016,.05,footprint));
    float vein = smoothstep(.31,.66,bed.y) * grain * smoothstep(.1,.6,scale.x);
    float face = 1. - washSoft(crack,.0,.015 + 5. * footprint);
    float splitEdge = penLine(abs(crack - .016),.029, .018 + 5. * footprint);
    float silver = penLine(abs(crack + .041),.039, .022 + 5. * footprint);
    vec3 stone = mix(vec3(.16,.14,.121),vec3(.59,.54,.461),scale.w);
    stone *= .8 + .6 * smoothstep(-.07,.03,d.x + d.y);
    base *= 1. - .41 * splitEdge * vein;
    base = mix(base,stone,face * vein);
    base += vec3(.29,.254,.192) * silver * vein * smoothstep(.01,.08,d.x + d.y);
  }
  return base;
}

// The caller draws the ledges straight onto its own ribbon of a trail.
// groundMarks() lays that trail again, so they wait here until it has.
// Weight, metres across, verge and steepness, then its noise, footprint, traverse.
vec4 ledgeLoad = vec4(0.);
vec3 ledgeLie = vec3(0.);
// Not on the two islets where the caller lays bare rock over the trail.
bool relaid(vec2 p) {
  vec2 bay = p - uLanding.xy;
  return uFromMap > .5 && !((uShingle.z == 2. || uShingle.z == 6.) && dot(bay,bay) < 2116.);
}
vec3 trailLedges(vec3 base, vec2 q, float h, float mv2, float weight,
                 float offset, float verge, float footprint, float traverse, float steep, inout float path) {
  if (uPass != 0 || uFine <= 0. || !relaid(q)) return treadLedges(base,q,h,mv2,weight,offset,verge,footprint,traverse,steep,path);
  ledgeLoad = vec4(weight,offset,verge,steep);
  ledgeLie = vec3(mv2,footprint,traverse);
  return base;
}

// The caller lays every trail as one even ribbon. This takes it back off the
// lawn: the same sums as in palette.js, run backwards.
// x: metres across from the middle it chose, y: how worn the trail is here.
vec2 liftTrail(inout vec3 base, vec3 P, float slope, float moss, float own) {
  vec2 p = P.xz;
  float n2 = vnoise(p * .55 + 9.), lv = vnoise(p * 2.7 + 40.), mv = vnoise(p * .7 + 70.), mv2 = vnoise(p * 2.4 + 13.), sv = vnoise(p * 1.3 + 51.);
  float climb = smoothstep(.7,2.4,P.y) * (1. - smoothstep(.71,.955,slope));
  float traverse = step(vL.z,-.99) * smoothstep(-.8,2.,vL.y), grade = max(traverse,smoothstep(0.,.43,climb));
  float offset = vL.x + ((fbm(p * .11 + 3.) - .5) * 2.3 + (mv - .5) * .49) * (1. - .78 * grade);
  float verge = abs(offset) + (mv2 - .5) * .4 + (lv - .5) * .18;
  verge += traverse * (n2 - .5) * (.15 + .39 * smoothstep(.1,.8,verge));
  float worn = smoothstep(-1.6,1.4,vL.y + n2) * smoothstep(.51,.84,vColor.b) * mix(.28 + .35 * smoothstep(.7,3.2,P.y),1.,moss);
  float steep = traverse * (1. - smoothstep(.815,.93,slope)), bank = steep * smoothstep(.05,.8,verge);
  worn = max(worn,traverse * (.87 + .13 * n2) * (1. - .61 * bank)) * (1. - .88 * steep);
  vec3 soil = mix(mix(vec3(.62,.5,.345),vec3(.84,.72,.51),sv * .8),vec3(.773,.607,.395) * (.79 + .38 * sv),traverse);
  float left_ = (1. - (1. - smoothstep(.82,1.38,verge)) * worn * .32) * (1. - (1. - smoothstep(.47,.76,verge)) * worn * (.46 + .29 * n2));
  vec3 lawn = base;
  if (ledgeLie.z > 0.) {
    float lip = verge - .84 + .17 * (mv - .5), humus = traverse * smoothstep(.33,.69,mv) * (1. - smoothstep(.037,.12,ledgeLie.y));
    lawn -= vec3(.126,.106,.056) * humus * penLine(abs(lip - .1),.052,.07 + 1.5 * ledgeLie.y);
    lawn /= 1. - .31 * humus * penLine(abs(lip),.052,.055 + 1.5 * ledgeLie.y);
  }
  lawn = (lawn / (1. - .15 * worn * (1. - smoothstep(.025,.095,abs(verge - .63)))) - soil * (1. - left_)) / left_;
  base = mix(base,max(lawn,.25 * base),own);
  return vec2(offset,worn);
}

// How thick it stands: drifts some strides across, with open lawn between.
float driftAt(vec2 p) {
  return .34 * (sin(.71 * p.x + .43 * p.y + 1.9 * sin(.37 * p.y - .21 * p.x)) + .8 * sin(.88 * p.y - .52 * p.x + 1.6 * sin(.46 * p.x + .13 * p.y) + 2.));
}

// Here and there a tussock of sedge stands over the rest, broad in the blade
// and arching, with a lesser one at its foot. Most keep to the feet of plants.
// rim: which way is across a trail, how far off its middle this is, and how
// far out it is trodden.
vec3 shortSedge(vec3 base, vec3 P, vec3 n, float strength, float litter, vec2 beach, vec4 rim) {
  Stance s = stanceAt(P,n);
  float near = (1. - smoothstep(.014,.03,s.px)) * smoothstep(.12,.42,strength) * (1. - upon), some = .12 + .34 * driftAt(P.xz) + .55 * litter;
  if (near < .02 || some < .01) return base;
  const mat2 turn = mat2(.8,.6,-.6,.8);
  const float grid = 1.3;
  vec3 lawn = base;
  vec2 last = vec2(1e6);
  for (int k = 0; k < 2; k++) {
    vec2 cell = floor(turn * (P.xz - .8 * grid * float(k) * s.away) / grid);
    if (cell == last) continue;
    last = cell;
    vec4 r = textureLod(tNoise,(cell + vec2(17.5,88.5)) / 256.,0.);
    float load = near * smoothstep(0.,.06,some - .8 * r.w);
    if (load < .02) continue;
    vec2 d = P.xz - (cell + .5 + .3 * (r.xy - .5)) * grid * turn;
    for (int j = 1; j >= 0; j--) {
      vec4 q = j == 0 ? r : fract(r.yzwx * 5.7 + .31);
      if (j == 1) { if (q.w > .6) continue; }
      vec2 e = j == 0 ? d : d - .3 * normalize(q.xy - .5 + 1e-4);
      // None has its foot where boots come down.
      if (abs(rim.z - dot(rim.xy,e)) < rim.w - .06) continue;
      float tall = min((j == 0 ? .17 + .13 * r.z : .08 + .09 * q.z),.72 * s.climb);
      // One whose foot is in the sand is left out whole: its tips would hang
      // in the moss behind.
      float foot = P.y + dot(n.xz,e) / max(n.y,.3);
      if (foot < 1.1 && (vColor.r - dot(beach,e)) * (1. - smoothstep(.75,1.15,foot)) > .5) continue;
      float gold = smoothstep(.45,.8,q.y), bright = min(.45 + 1.7 * dot(lawn,vec3(.3,.5,.2)),1.15);
      base = tuft(base,e,s,q,vec4(.3 * tall + .035,tall,.0072 + .003 * q.x,.95),.5 * dot(vec2(.8,.6),s.across) + .5 * (q.z - .5),load,
        lawn * mix(vec3(.44,.56,.5),vec3(.56,.54,.4),gold),lawn * mix(vec3(1.65,1.66,.86),vec3(2.2,1.75,.76),gold),vec4(vec3(.72,.53,.2) * bright,.1 + .3 * gold));
    }
  }
  return base;
}

// How many metres past its lip the pond at Trout Dam reaches up its bank here:
// inlets a few strides wide, with moss between them right down to the water.
// inletAt() in world/understory.ts does the same sums, for what stands in them.
float inlet(vec2 p) {
  return 1.7 * smoothstep(-.1,1.4,sin(1.17 * p.x + .52 * p.y + 1.6 * sin(.71 * p.y - .43 * p.x)) + .7 * sin(1.9 * p.y - 1.3 * p.x + 1.));
}

// How much of what the lake and the wind leave behind lies along the turf here.
float wrack = 0.;
// Turf holds on in cushions out on the sand, and sand has blown into bays of it.
// m: metres in from the edge as an even hand would draw it.
float bayAt(vec2 p, float m) {
  float loose = 1. - smoothstep(.45,1.15,abs(m));
  if (loose <= 0.) return 0.;
  vec4 a = vnoise4(p * 3.1 + 71.);
  return loose * (.8 * smoothstep(.56,.76,a.x) * smoothstep(.55,0.,m) - .75 * smoothstep(.56,.76,a.y) * smoothstep(-.55,0.,m) + .6 * (vnoise(p * .9 + 3.) - .5));
}
// Whether some of the pond may lie on the ground hereabouts.
float wades = 0.;

// Between the clumps the turf is short. It comes up in little sprays of three or
// four blades from one foot, and all of a bed is combed one way. amount: how many
// came up, comb: which way they lie, lit: how many of them the sun picks out.
vec3 shortTurf(vec3 base, vec2 p, Stance s, float amount, float tall, float comb, float lit, float load, vec3 dark, vec3 light, vec3 straw) {
  const float grid = .088;
  const mat2 turn = mat2(.28,.96,-.96,.28);
  vec2 last = vec2(1e6);
  for (int k = 0; k < 3; k++) {
    vec2 cell = floor(turn * (p - .9 * grid * float(k) * s.away) / grid);
    if (cell == last) continue;
    last = cell;
    vec4 r = textureLod(tNoise,(cell + vec2(77.5,29.5)) / 256.,0.);
    if (r.w > amount) continue;
    vec2 d = p - (cell + .5 + .5 * (r.xy - .5)) * grid * turn;
    float side = dot(d,s.across), up = dot(d,s.away) * s.climb - s.lean * side, long_ = min(tall * (.55 + .9 * r.z),2.1 * grid * s.climb);
    if (up < -.004 || up > 1.1 * long_ || abs(side) > .3 * grid + 1.1 * long_) continue;
    // The root of it is dark, so that one spray stands clear of the next.
    base *= 1. - .34 * r.z * load * (1. - smoothstep(0.,.6 * long_,up)) * (1. - smoothstep(0.,.5 * grid,abs(side)));
    float sunny = smoothstep(-.12,.12,.16 + .62 * lit - fract(5.3 * r.x + r.y));
    for (int i = 0; i < 4; i++) {
      vec4 b = fract(r.yzwx * 7.3 + float(i) * vec4(.618,.414,.732,.236) + .19);
      float h = long_ * (.5 + .6 * b.z), t = up / h;
      if (t < 0. || t > 1.) continue;
      float x = .34 * grid * (b.x - .5) + up * (.42 * (float(i) - 1.5) + .4 * (b.y - .5) + comb * (.35 + .65 * t));
      float half_ = max(.0044 * (.6 + .5 * b.w) * (1. - t * t),.42 * s.px);
      base = mix(base,mix(mix(.86 * dark,light,(.1 + .45 * t) * (.3 + .7 * b.w) + sunny * (.2 + .5 * t)),straw,step(.95 - .1 * lit,b.x) * (.4 + .6 * t)),load * penLine(abs(side - x),half_,s.px));
    }
  }
  return base;
}

// Low herbs that keep their leaves flat to the ground: a whorl of four or six
// pointed ones with a rib down each, in small companies. Late in the year some
// have gone red and some carry a head of berries.
vec3 herbs(vec3 base, vec2 p, Stance s, float amount, float load, vec3 green, vec3 rust) {
  const float grid = .19;
  const mat2 turn = mat2(.6,.8,-.8,.6);
  vec2 q = turn * p / grid, cell = floor(q);
  vec4 r = textureLod(tNoise,(cell + vec2(211.5,161.5)) / 256.,0.);
  if (r.w > amount) return base;
  float R = .04 + .034 * r.z, sides = r.x > .45 ? 6. : 4.;
  vec2 d = (q - cell - .5) * grid - (.5 * grid - R - .012) * 2. * (r.xy - .5);
  float far = length(d);
  // Its shade falls away from the sun.
  vec2 noon = -vec2(uShadeMatrix[0].z,uShadeMatrix[2].z);
  base *= 1. - .36 * load * (1. - smoothstep(.5 * R,1.05 * R + .006,length(d + turn * (.012 * noon / max(length(noon),1e-5)))));
  if (far > R + s.px) return base;
  float a = atan(d.y,d.x) / 6.2831853 * sides + r.y * 3., leaf = floor(a + .5), w = (a - leaf) * 6.2831853 / sides, k = fract(.618 * leaf + r.z);
  float long_ = R * (.78 + .22 * k), u = far * cos(w), v = far * sin(w), t = u / long_;
  if (t > 1. || t < 0.) return base;
  float half_ = long_ * (sides > 5. ? .34 : .5) * sqrt(t) * (1. - t * t) * 1.5, gap = abs(v) - half_, aa = .6 * s.px / sqrt(clamp(s.climb,.12,1.));
  float body = 1. - smoothstep(-aa,aa,gap);
  vec3 leaf_ = mix(green,rust,smoothstep(.62,.9,fract(3.7 * r.x + .3 * k))) * (.72 + .5 * k) * (.8 + .35 * t) * (v * s.lit > 0. ? 1.12 : .86);
  leaf_ = mix(leaf_,leaf_ * 1.5 + .03,.5 * penLine(abs(v),.0016,s.px));
  leaf_ *= 1. - .45 * (1. - smoothstep(0.,.004 + aa,-gap));
  base = mix(base,leaf_,load * body);
  if (r.z > .66 && sides > 5.) {
    float bead = length(abs(d) - .0055);
    base = mix(base,vec3(.62,.12,.07),load * (1. - smoothstep(.006,.006 + s.px,bead)));
  }
  return base;
}

// The floor of a fen is lumpy. Between its beds the ground sinks into small black
// hollows with a film of water in them, bog moss heaps up in cushions the size of a
// bucket, and out of the rest sedge comes up in rosettes, gone to straw at the tips.
// Looked down on from a rise that is what tells it from a lawn.
vec3 fenFloor(vec3 base, vec3 lawn, vec2 p, Stance s, float load, float low_) {
  vec2 noon = -vec2(uShadeMatrix[0].z,uShadeMatrix[2].z);
  noon /= max(length(noon),1e-5);
  // Close to, the blades are drawn one by one, and a flat whorl would lie under them like a shadow.
  float above = smoothstep(.3,.8,s.climb) * smoothstep(.007,.0125,s.px), haze = .008 + 1.1 * s.px, lum = dot(lawn,vec3(.3,.5,.2)) + .012;
  vec4 a = vnoise4(p * .29 + 19.), b = vnoise4(p * 1.27 + 1.4 * a.xy), c = vnoise4(p * 5.1 + 2. * b.zw);
  vec4 pit = vnoise4(p * .66 + vec2(7.,31.));
  float rag = .34 * (b.x - .5) + .19 * (c.x - .5) + .16 * (a.z - .5), sink = pit.z + rag, heap = a.w + .3 * (b.y - .5) + .1 * (c.y - .5), bed = a.y + .34 * (b.z - .5) + .1 * (c.z - .5);
  float hollow = washSoft(sink,.7,1.6 * haze), moss_ = washSoft(heap,.57,haze) * (1. - hollow), sedge = washSoft(bed,.49,haze) * (1. - hollow) * (1. - .8 * moss_);
  // Lit where it faces the sun, dark where it falls away.
  vec2 on_ = p + .16 * noon;
  vec4 a2 = vnoise4(on_ * .29 + 19.), b2 = vnoise4(on_ * 1.27 + 1.4 * a2.xy);
  float falls = .9 * ((vnoise4(on_ * .66 + vec2(7.,31.)).z + .24 * (b2.x - .5)) - (pit.z + .24 * (b.x - .5))) - 1.1 * ((a2.w + .3 * (b2.y - .5)) - (a.w + .3 * (b.y - .5)));
  base *= 1. + load * clamp(-2.6 * falls,-.3,.34) * vec3(1.05,1.,.8);
  // Bog moss: gold, sea green, and wine where it is oldest.
  vec3 cushion = lum * mix(mix(vec3(1.36,1.3,.68),vec3(.93,1.18,.78),smoothstep(.4,.6,b.w)),vec3(1.42,.96,.68),smoothstep(.56,.74,a.x + .3 * (b.z - .5)) * .7);
  base = mix(base,cushion * (.8 + .5 * c.w),.6 * load * moss_);
  const float wide = .52;
  if (moss_ > .05 && s.px < .06) {
    vec2 q = p / wide, corner = floor(q - .5);
    float seen_ = load * mix(.4,1.,smoothstep(.005,.011,s.px));
    for (int k = 0; k < 4; k++) {
      vec2 cell = corner + vec2(float(k & 1),float(k >> 1));
      vec4 r = textureLod(tNoise,(cell + vec2(37.5,201.5)) / 256.,0.);
      if (r.w > .74) continue;
      float R = wide * (.2 + .3 * r.z);
      vec2 d = p - (cell + .5 + .5 * (r.xy - .5)) * wide;
      d.x += .16 * R * (c.z - .5) * 2.; d.y += .16 * R * (c.x - .5) * 2.;
      float t = length(d) / R, soft = s.px / R + .04;
      base *= 1. - .42 * seen_ * moss_ * (1. - smoothstep(.7,1.25,length(d - .24 * R * noon) / R)) * smoothstep(1. - soft,1. + soft,t);
      float body = 1. - smoothstep(1. - soft,1. + soft,t);
      if (body <= 0.) continue;
      vec3 tone = cushion * mix(vec3(.86,.98,1.),vec3(1.2,1.06,.84),fract(7.1 * r.x)) * (.98 - .42 * dot(d,noon) / R) * (.84 + .36 * c.w);
      base = mix(base,tone,.9 * seen_ * moss_ * body);
    }
  }
  // Sedge, each one its own whorl of leaves, laid over by the wind.
  const float apart = .74;
  if (sedge * above > .03 && s.px < .06) {
    float all_ = load * sedge * above;
    base = mix(base,lum * vec3(1.06,.95,.47),.34 * all_);
    vec2 q = p / apart, corner = floor(q - .5), swept = .17 * vec2(cos(5. * a.x),sin(5. * a.x));
    for (int k = 0; k < 4; k++) {
      vec2 cell = corner + vec2(float(k & 1),float(k >> 1));
      vec4 r = textureLod(tNoise,(cell + vec2(119.5,83.5)) / 256.,0.);
      if (r.w > .84) continue;
      vec2 d = p - (cell + .5 + .62 * (r.xy - .5)) * apart;
      float R = apart * (.34 + .34 * r.z), far = length(d);
      d -= swept * far;
      far = length(d);
      base *= 1. - .5 * all_ * (1. - smoothstep(.1,1.2,length(d - .1 * noon) / R));
      if (far > R) continue;
      // Two rounds of blades: long pale ones over short dark ones.
      for (int j = 0; j < 2; j++) {
        float rays = j == 0 ? 11. : 9., turn = (atan(d.y,d.x) + (r.x - .5 + .5 * float(j)) * far / R) / 6.2831853 * rays + 5. * r.y + .37 * float(j), leaf = floor(turn), w = turn - leaf - .5;
        leaf = mod(leaf,rays);
        vec2 own_ = fract(vec2(.618,.732) * leaf + r.yz * (3.1 + 2. * float(j)));
        float t = far / (R * (j == 0 ? .4 + .35 * own_.x : .55 + .45 * own_.x)), apart_ = abs(w + .5 * (own_.y - .5)) * 6.2831853 * far / rays, half_ = max(.5 * s.px,(.062 * R + .004) * (1.2 - t) * (.35 + 1.6 * min(t,.5)));
        float blade = (1. - smoothstep(half_ - .4 * s.px,half_ + .6 * s.px,apart_)) * (1. - smoothstep(.94,1.,t));
        if (blade <= 0.) continue;
        vec3 tone = lum * mix(vec3(.74,1.02,.46),mix(vec3(1.5,1.62,.7),vec3(2.7,2.02,.92),own_.y * (.35 + 1.1 * r.x)),smoothstep(.1,.85,t) * (j == 0 ? .5 : 1.)) * (1.02 - .34 * dot(d,noon) / R);
        base = mix(base,tone,.94 * all_ * blade);
      }
    }
  }
  // The hollows: a lip of turf that throws its shade in, black peat, and sky on it.
  // Water stands in some. The rest have dried to peat, with moss coming in from the side.
  float deep = washSoft(sink,.765,1.6 * haze) * smoothstep(.21,.36,vnoise(p * .23 + 77.) + .3 * (b.w - .5));
  vec3 peat = lum * mix(vec3(.84,.66,.42),vec3(.56,.47,.35),smoothstep(.7,.82,sink + .1 * (b.y - .5))) * (.66 + .68 * c.y);
  // Moss is back on it in crumbs, thickest along the brink.
  peat = mix(peat,lum * vec3(.78,1.12,.56) * (.8 + .5 * c.z),.75 * washSoft(c.w + .5 * (b.w - .5) - 1.6 * (sink - .76),.55,.06 + haze));
  vec4 lie = vnoise4(mat2(.8,.6,-.6,.8) * p * vec2(.9,2.6) + 1.1 * b.xy);
  peat = mix(peat,lum * vec3(.36,.52,.54) + vec3(.012,.026,.03) + (lum + .048) * vec3(.62,.82,.82) * (.72 * washSoft(lie.x,.57,.07 + 2. * s.px) + .3 * lie.y),deep * low_);
  base = mix(base,peat,.9 * load * hollow);
  base *= 1. - .42 * load * penLine(abs(sink - .712),.018,1.6 * haze) * smoothstep(-.09,.05,-falls);
  base += load * lum * vec3(.8,.66,.3) * penLine(abs(sink - .672),.014,1.6 * haze) * smoothstep(-.02,.06,falls);
  return base;
}

// What the year has let fall and nobody has picked up. Last summer's grass lies pressed
// flat in mats, combed one way, sticks come down out of the wood with a side shoot or two
// still on them, and leaves blow together between. Always in drifts, with clean moss
// from one to the next. load: how much of it may lie here,
// fen: in the bog there is more of the flat grass.
vec3 litterfall(vec3 base, vec3 lawn, vec2 p, Stance s, float load, float fen) {
  float fine_ = load * (1. - smoothstep(.013,.03,s.px));
  if (fine_ < .03) return base;
  vec4 lies = vnoise4(p * .33 + 151.), by = vnoise4(p * 1.7 + 1.5 * lies.xy);
  float lum = dot(lawn,vec3(.3,.5,.2)) + .015, heaped = smoothstep(.4,.64,lies.x + .4 * (by.x - .5)), haze = .03 + 5. * s.px;
  vec2 noon = -vec2(uShadeMatrix[0].z,uShadeMatrix[2].z);
  noon /= max(length(noon),1e-5);
  // The mats: a warm wash with a frayed edge, and pale strands over it.
  float mat_ = (.3 + .7 * fen) * washSoft(lies.y + .3 * (by.y - .5),.6,.05 + haze);
  if (mat_ > .02) {
    float comb = 5. * lies.w + .8 * by.w;
    vec2 q = vec2(dot(p,vec2(cos(comb),sin(comb))),dot(p,vec2(-sin(comb),cos(comb))));
    vec4 strand = vnoise4(vec2(2.1 * q.x + 2. * by.z,21. * q.y));
    float ends = washSoft(strand.x + .5 * (by.w - .5),.53,.08 + haze);
    base = mix(base,lum * vec3(1.32,1.02,.52),.42 * fine_ * mat_);
    base *= 1. - .22 * fine_ * mat_ * washSoft(strand.z,.56,.08 + haze);
    base = mix(base,lum * mix(vec3(1.7,1.36,.68),vec3(2.3,1.95,1.12),strand.y),.5 * fine_ * mat_ * ends * (1. - smoothstep(.005,.0115,s.px)));
  }
  // The sticks.
  for (int k = 0; k < 3; k++) {
    float grid = k == 0 ? 1.23 : k == 1 ? .83 : .57;
    mat2 turn = k == 1 ? mat2(.6,.8,-.8,.6) : mat2(.96,-.28,.28,.96);
    vec2 at = turn * p / grid + .37 * float(k), cell = floor(at);
    vec4 r = textureLod(tNoise,(cell + vec2(141.5,27.5) + 37. * float(k)) / 256.,0.);
    if (r.w > .1 + .5 * heaped) continue;
    vec2 d = ((at - cell - .5 - .12 * (r.xy - .5)) * grid) * turn;
    float way = 6.2832 * fract(3.1 * r.x + r.z), half_ = grid * (.16 + .26 * r.z), bow = .5 * (r.y - .5);
    vec2 u = vec2(dot(d,vec2(cos(way),sin(way))),dot(d,vec2(-sin(way),cos(way))));
    float t = u.x / half_;
    if (abs(t) > 1.05 || abs(u.y) > .5 * half_) continue;
    float knee = .035 * half_ * sin(11. * t + 20. * r.x), line = u.y - bow * half_ * (t * t - .33) - knee, thick = grid * (.0045 + .006 * r.y) * (1. - .55 * smoothstep(-.6,1.,t)) , aa = s.px;
    float ends = 1. - smoothstep(.97,1.03,abs(t));
    // Side shoots, each off at a slant and shorter toward the tip.
    float shoot = 9.;
    for (int j = 0; j < 3; j++) {
      float from_ = -.35 + .42 * float(j) + .2 * (r.z - .5), hand = j == 1 ? -1. : 1., v = (t - from_) * half_, long_ = half_ * (.42 - .1 * float(j));
      if (fract(5.3 * r.y + .37 * float(j)) > .72 || v < 0. || v > long_) continue;
      shoot = min(shoot,abs(line - hand * .62 * v * (1. - .3 * v / long_)) * .85 + .5 * thick * v / long_);
    }
    float lie = max(penLine(abs(line),thick,aa) * ends,penLine(shoot,.5 * thick,aa));
    vec2 nudge = vec2(dot(noon,vec2(cos(way),sin(way))),dot(noon,vec2(-sin(way),cos(way))));
    float under = penLine(abs(line + (1.6 * thick + .004) * (nudge.y > 0. ? 1. : -1.)),1.5 * thick,1.5 * aa) * ends;
    vec3 bark = mix(vec3(.3,.21,.14),vec3(.62,.55,.45),fract(7.7 * r.x + r.y)) * (.5 + 1.8 * lum) * (1. + .5 * clamp(line / thick,-1.,1.) * nudge.y);
    float moss_ = smoothstep(.55,.7,by.z + .3 * (r.x - .5));
    base *= 1. - .5 * fine_ * under;
    base = mix(base,mix(bark,lawn * 1.25,.6 * moss_),.94 * fine_ * lie);
  }
  // The leaves, brown and curled, a few still yellow.
  if (heaped > .05 && s.px < .014) {
    float near_ = fine_ * (1. - smoothstep(.007,.014,s.px));
    for (int k = 0; k < 2; k++) {
      float grid = k == 0 ? .2 : .13;
      vec2 at = (k == 0 ? mat2(.8,.6,-.6,.8) : mat2(.28,.96,-.96,.28)) * p / grid, cell = floor(at);
      vec4 r = textureLod(tNoise,(cell + vec2(61.5,97.5) + 19. * float(k)) / 256.,0.);
      if (r.w > .36 * heaped) continue;
      vec2 d = (at - cell - .5 - .36 * (r.xy - .5)) * grid;
      float way = 6.2832 * r.z, R = grid * (.1 + .22 * r.x * (.4 + r.y));
      vec2 u = vec2(dot(d,vec2(cos(way),sin(way))),dot(d,vec2(-sin(way),cos(way)))) / R;
      u.y += .3 * (r.y - .5) * u.x * u.x;
      float edge = abs(u.y) - (.5 + .14 * r.x) * (1. - u.x * u.x), aa = s.px / R;
      base *= 1. - .3 * near_ * (1. - smoothstep(0.,.5 + aa,edge));
      float hue = fract(6.1 * r.x + 2.3 * r.y);
      vec3 leaf = (hue < .5 ? mix(vec3(.3,.15,.07),vec3(.52,.3,.13),2. * hue) : hue < .87 ? vec3(.56,.37,.17) : vec3(.86,.64,.2)) * (.5 + 1.9 * lum);
      base = mix(base,leaf * (u.y > 0. ? 1.12 : .8) * (1. - .3 * penLine(abs(u.y),.07,aa)),.92 * near_ * (1. - smoothstep(-aa,aa,edge)));
    }
  }
  return base;
}

// The margin of a trail takes what the boots kick off it. Scuffed earth shows through the
// turf in patches with grit in it, stones lie sunk to the shoulders, and what grass comes
// up is short, dry and in small tufts. off: metres out from the edge of the tread.
vec3 verge(vec3 base, vec3 lawn, vec2 p, Stance s, float off, float load, float g) {
  float strip = load * smoothstep(-.05,.12,off) * (1. - smoothstep(.55 + .5 * vnoise(p * .37 + 5.),1.7,off)) * (1. - smoothstep(.022,.045,s.px));
  if (strip < .02) return base;
  vec4 a = vnoise4(p * .83 + 211.), b = vnoise4(p * 3.7 + 1.3 * a.xy);
  vec2 noon = -vec2(uShadeMatrix[0].z,uShadeMatrix[2].z);
  noon /= max(length(noon),1e-5);
  float lum = dot(lawn,vec3(.3,.5,.2)) + .012, worn = a.x + .42 * (b.x - .5) - .13 * smoothstep(.2,1.3,off), aa = .03 + 3. * g, bare_ = washSoft(worn,.55,aa);
  base = mix(base,mix(lum * vec3(1.3,.98,.6),lum * vec3(1.62,1.27,.82),washSoft(b.y,.52,.08 + aa)),.36 * strip * bare_);
  base *= 1. - .26 * strip * penLine(abs(worn - .53),.014,aa);
  base = gritBed(base,p,g,.27 * strip * washSoft(a.w + .34 * (b.z - .5) + .1 * bare_,.62,.05 + aa));
  float stony = smoothstep(.36,.6,a.y + .4 * bare_ - .1);
  base = rubble(rubble(base,p + 3.7,noon,.5 * strip * stony,.16,g),p + 11.3,noon,.46 * strip * stony,.34,g);
  if (s.px > .017) return base;
  // The tufts, the far ones first.
  float seen = strip * (1. - smoothstep(.011,.017,s.px));
  vec3 dark = lawn * vec3(.62,.62,.46), light = lum * vec3(2.5,2.2,1.);
  for (int k = 0; k < 3; k++) {
    float grid = k == 2 ? .47 : .29;
    vec2 cell = floor(mat2(.96,.28,-.28,.96) * (p - (k == 1 ? .0 : .8) * grid * s.away) / grid + 31.);
    vec4 r = textureLod(tNoise,(cell + vec2(3.5,71.5) + 53. * float(k)) / 256.,0.);
    if (r.w > .22 + .4 * smoothstep(.45,.62,a.z)) continue;
    vec2 d = p - ((cell - 31. + .5 + .5 * (r.xy - .5)) * grid) * mat2(.96,.28,-.28,.96);
    base = tuft(base,d,s,r,vec4(.12 * grid + .05 * r.z,(k == 2 ? .1 : .055) + .1 * r.x * r.x,.0044 + .002 * r.y,.7),.5 * (r.y - .5),seen,dark,mix(light,lum * vec3(1.55,2.15,.8),step(.4,fract(7.9 * r.x + r.y))),vec4(lum * vec3(2.7,2.15,1.05),.2));
  }
  return base;
}

// Out on the lawn the grass stands in drifts a few strides across: low stuff
// at the edge, big clumps crowding together in the heart. One is fine fescue,
// the next longer and laid over by the wind, and some have gone to straw. A
// stone's throw off a blade is too small to draw. There the brush sets down
// broader ones.
vec3 meadow(vec3 base, vec3 lawn, vec3 P, vec3 n, float strength, float wash, float fen, float shade, vec4 rim) {
  Stance s = stanceAt(P,n);
  vec2 seen = smoothstep(.25,.5,strength) * (1. - upon) * vec2(1. - smoothstep(.012,.024,s.px),smoothstep(.012,.022,s.px) * (1. - smoothstep(.055,.1,s.px)));
  // The broad washes carry on after the last blade is too small to draw.
  float washes = smoothstep(.25,.5,strength) * (1. - upon) * (1. - smoothstep(.1,.15,s.px));
  if (max(max(seen.x,seen.y),washes) < .02) return base;
  vec2 p = P.xz;
  // Where moss runs out over stone there are fewer clumps, not see-through ones.
  float thin = .7 * (1. - smoothstep(.3,.9,strength)), above = smoothstep(.45,1.1,s.climb), more = .5 * (wash - .5) + .2 - thin - .22 * above, few = .1 - thin - .16 * above, here = max(1.5 * driftAt(p) + more,few);
  if (here < -.15) return base;
  vec4 kind = vnoise4(p * .13 + 47.);
  // On ground that is brown already the straw would glow like brass.
  float soaked = fen * .75 * smoothstep(0.,.06,lawn.r - lawn.g) * (1. - smoothstep(1.3,2.4,P.y));
  if (soaked > .01) {
    vec3 mud = dot(lawn,vec3(.35,.5,.15)) * vec3(.98,.98,.84);
    base = mix(base,mud * base / max(lawn,vec3(.02)),soaked); lawn = mix(lawn,mud,soaked);
  }
  float brown = smoothstep(-.03,.05,lawn.r - lawn.g), laid = smoothstep(.42,.6,kind.x), gold = smoothstep(.42,.7,kind.y) * (1. - .8 * brown), bright = .8 + 1.9 * dot(lawn,vec3(.3,.5,.2));
  vec3 dark = lawn * mix(vec3(.6,.7,.56),vec3(.68,.64,.46),gold), fresh = mix(bright * mix(vec3(.55,.7,.23),vec3(.47,.6,.25),.6 * fen),lawn * vec3(1.9,1.85,1.3),.4), ripe = mix(bright * mix(vec3(.82,.69,.31),vec3(.7,.62,.28),.6 * fen),lawn * vec3(2.2,1.85,1.2),.35);
  vec4 dry = vec4(vec3(.72,.55,.24) * bright * (1. - .25 * brown),(1. - .7 * brown) * (.05 + .4 * smoothstep(.5,.65,kind.z) + .04 * fen) * (1. - .85 * smoothstep(.7,1.2,s.climb)));
  // The ground goes dark under it.
  base *= 1. - .22 * max(seen.x,seen.y) * smoothstep(0.,.5,here) * (1. - smoothstep(.05,.5,shade)) * vec3(1.,.7,.8);
  float wind = dot(vec2(.8,.6),s.across);
  // The lawn is no one cloth. Beds of grass, each combed its own way, stand between
  // quiet moss; mats of creeping leaves spread over some of that, and where neither
  // took hold the soil lies open. slow: some strides across, quick: a stride.
  float haze = 3. * s.px;
  vec4 slow = vnoise4(p * .43 + 3.), quick = vnoise4(p * 1.55 + 1.3 * slow.xy), broad_ = vnoise4(p * 5.3 + 2. * quick.xy);
  float ragged_ = .1 * (broad_.x - .5), field = .56 * slow.x + .34 * quick.x + .34 * clamp(here,-.3,.6) + ragged_ - .06 + .3 * wrack, bed = washSoft(field,.5,.035 + haze);
  float open_ = max(0.,1. - 1.7 * shade) * smoothstep(0.,.35,abs(rim.z) - rim.w + .2 + .3 * (wash - .5)), earthy = (lawn.r - lawn.g) * 7. + .5 * (slow.y - .5) + .36 * (quick.y - .5) + ragged_ * 1.6 - .02 * fen;
  float soil_ = washSoft(earthy,.17,.05 + haze) * (1. - .85 * bed), mossy = .62 * slow.z + .38 * quick.z + ragged_, carpet = washSoft(mossy,.575 - .03 * fen,.035 + haze) * (1. - bed) * (1. - soil_);
  vec4 nap = s.px < .05 ? vnoise4(p * 23. + 1.7 * broad_.zw) : vec4(.5);
  float dabs = 1. - smoothstep(.022,.05,s.px), wide_ = washes * smoothstep(.25,.5,strength);
  // Quiet moss is laid on with a broad brush.
  vec4 stroke = vnoise4(mat2(.86,.51,-.51,.86) * p * vec2(2.2,8.5) + 1.4 * slow.xy);
  base *= mix(vec3(1.),vec3(1.07,1.,.86),wide_ * open_ * (1. - bed));
  base *= 1. + .5 * wide_ * open_ * (1. - bed) * (1. - smoothstep(.03,.09,s.px)) * ((.6 * stroke.x + .4 * broad_.y - .5) * vec3(1.1,1.,.7) + .22 * washSoft(stroke.y,.6,.06 + haze) * vec3(1.,.9,.5) - .04);
  // Open soil: dark at its brink where the turf overhangs, crumbs on it.
  vec3 peat = mix(lawn * mix(vec3(1.18,.84,.62),vec3(.86,.72,.62),clamp(.4 * fen + slow.w - .2,0.,1.)),vec3(.2,.145,.085) * (.45 + 3.2 * dot(lawn,vec3(.3,.5,.2))),.35);
  peat *= .8 + .32 * quick.w + .4 * stroke.z * .5 + .42 * dabs * (nap.x - .5);
  // In a bog it is black and wet, and a little of the sky lies on it.
  float low_ = 1. - .7 * smoothstep(1.2,2.8,P.y);
  peat = mix(peat,peat * mix(vec3(.7,.72,.8),vec3(.6,.68,.8),low_) + vec3(.038,.052,.061) * washSoft(stroke.x,.58,.05 + haze),fen);
  base = openSoil(mix(base,peat,(.6 + .22 * fen) * wide_ * soil_ * open_),p,s.px,.8 * wide_ * soil_ * open_);
  base *= 1. - .3 * wide_ * open_ * penLine(abs(earthy - .13),.03,.02 + haze) * (1. - bed);
  // Creeping leaves: a mat of small dabs, bronze here and sea green there.
  vec3 creeping = lawn * mix(vec3(.78,.86,.74),mix(vec3(1.36,.96,.72),vec3(1.02,.98,.72),smoothstep(.4,.6,quick.w)),smoothstep(.42,.58,slow.w));
  // Bog moss is pale and yellow, and here and there gone red.
  creeping = mix(creeping,(dot(lawn,vec3(.3,.5,.2)) + .012) * mix(vec3(1.46,1.42,.71),mix(vec3(1.62,1.04,.61),vec3(1.24,.98,.68),low_),smoothstep(.53,.66,slow.w + .3 * (quick.w - .5))),.8 * fen);
  base = mix(base,creeping * (1. + .36 * dabs * (nap.y - .5) + .5 * (broad_.z - .5)),(.62 + .2 * fen) * wide_ * carpet * open_);
  base = mix(base,creeping * vec3(1.6,1.45,1.2),.24 * wide_ * dabs * carpet * open_ * washSoft(.62 * nap.z + .38 * broad_.w,.62,.04 + haze));
  // Moss swells: dark where it meets the ground, lit along the top.
  base *= 1. - .3 * wide_ * open_ * (1. - bed) * (1. - soil_) * penLine(abs(mossy - .565 + .03 * fen),.016,.016 + haze);
  base *= 1. + (.3 - .08 * fen) * wide_ * open_ * carpet * washSoft(mossy + .16 * (broad_.y - .5),.65,.04 + haze) * vec3(1.,.95,.7);
  // A bed is dark at its foot, and lighter and warmer over its crown.
  base *= 1. - .2 * wide_ * open_ * penLine(abs(field - .475),.03,.02 + haze) * vec3(.8,.75,1.);
  float crown_ = smoothstep(.5,.68,field + .5 * (quick.z - .5));
  base = mix(base,base * mix(vec3(.84,.9,.88),mix(vec3(1.24,1.2,.98),vec3(1.4,1.24,.88),gold),crown_),.75 * wide_ * bed * open_);
  if (fen > .02 && wide_ * open_ > .03) base = fenFloor(base,lawn,p,s,fen * wide_ * open_ * (1. - .35 * soil_),low_);
  base = litterfall(base,lawn,p,s,min(1.,1.4 * open_) * smoothstep(.25,.5,strength) * (1. - upon) * mix(.8,1.,fen) * (1. - bed * .5),fen);
  if (abs(rim.z) - rim.w < 2.2) base = verge(base,lawn,p,s,abs(rim.z) - rim.w,(1. - .6 * shade) * (1. - upon),s.px);
  float combed = 6.2832 * (slow.w + .35 * quick.w), mat_ = open_ * (1. - .55 * brown) * max(bed,.05 * (1. - soil_));
  float off_ = smoothstep(.0075,.012,s.px) * (1. - smoothstep(.028,.05,s.px)) * mat_ * smoothstep(.25,.5,strength) * (1. - upon);
  if (off_ > .02) {
    // A few strides off its blades run together into tufts of light and dark.
    float up_ = .4 * nap.x + .8 * broad_.x - .1, soft_ = .06 + 4. * s.px;
    base = mix(base,dark,.36 * off_ * washSoft(up_,.52,soft_));
    base = mix(base,mix(fresh,ripe,.8 * gold) * .74,.3 * off_ * (.3 + .7 * crown_) * washSoft(.4 * nap.y + .8 * broad_.z - .1,.58,soft_));
  }
  if (s.px < .0125 && shade < .5) {
    float close = 1. - smoothstep(.0085,.0125,s.px);
    base = shortTurf(base,p,s,.96 * mat_,mix(.034,.11,smoothstep(.32,.7,quick.z)) + .02 * laid,.75 * dot(vec2(cos(combed),sin(combed)),s.across) + .3 * laid * wind,crown_ * smoothstep(.4,.62,quick.y),close * seen.x,dark,mix(mix(fresh,ripe,.8 * gold),lawn * vec3(1.9,1.85,1.15),.3),.62 * dry.rgb);
    float herb = max(.9 * carpet,smoothstep(.56,.72,vnoise(p * .61 + 90.) + .22 * (wash - .5)) * (1. - bed)) * step(.45,abs(rim.z) - rim.w);
    if (herb > .02) base = herbs(base,p,s,.6 * herb,(1. - smoothstep(.0045,.0085,s.px)) * seen.x,min(lawn * vec3(1.2,1.4,.95) + vec3(.03,.05,.012),vec3(.34,.44,.2)),mix(vec3(.42,.16,.08),vec3(.5,.36,.12),kind.w));
  }
  // Far ones, small ones, big ones, each looked for here and a step closer.
  vec2 last = vec2(0.);
  // In the heart of a drift a second lot of the big ones closes the gaps.
  for (int k = seen.y < .02 ? 2 : 0; k < (seen.x < .02 ? 2 : here > .2 ? 8 : 6); k++) {
    int kindred = k / 2;
    float grid = kindred == 0 ? .8 : kindred == 1 ? .26 : .5;
    mat2 turn = kindred > 1 ? mat2(.8,.6,-.6,.8) : mat2(.96,.28,-.28,.96);
    // Every row of cells is slid along by its own amount, or they would line up.
    vec2 cell = turn * (p - .9 * grid * float(k & 1) * s.away) / grid;
    if (kindred == 3) cell += .5;
    float slid = 3.7 * fract(.618034 * floor(cell.y));
    cell = floor(cell + vec2(slid,0.));
    if ((k & 1) == 0) last = cell;
    else if (cell == last) continue;
    vec4 r = textureLod(tNoise,(cell + vec2(17.5,143.5) + 61. * float(kindred)) / 256.,0.);
    // A third of the small ones never came up, or they would stand like a sown row.
    float bare = fract(17.3 * r.w);
    if (kindred == 1 && bare < .42 + .4 * smoothstep(.7,1.2,s.climb)) continue;
    float half_ = grid * (.17 + .3 * r.z * (kindred == 1 ? .45 + .75 * bare : r.z));
    vec2 mid = cell + .5 - vec2(slid + (kindred == 3 ? .5 : 0.),kindred == 3 ? .5 : 0.);
    float amount = max(1.5 * driftAt(mid * grid * turn) + more,few), heart = kindred > 1 ? smoothstep(.2,.55,amount) : 0.;
    half_ = mix(half_,grid * (.36 + .12 * r.z),heart);
    vec2 d = p - (mid + 1.7 * (.5 - half_ / grid) * (r.xy - .5)) * grid * turn;
    float load = (kindred == 0 ? seen.y : seen.x) * smoothstep(0.,.08,amount - (kindred > 1 ? .22 + (kindred == 3 ? .3 : .5) * r.w : .55 * r.w));
    if (load < .02) continue;
    // Up to the feet of a shrub it thins out clump by clump. Each goes by the
    // shade at its own foot, so it is there or it is not, and its blades hang
    // out over the bare earth.
    vec2 root = p - d;
    if (shade > .015 && textureLod(tLitter,(root - uLitter.xy) * uLitter.z + .5,0.).r > .12 + .5 * fract(5.3 * r.x + r.z)) continue;
    // Those on the near bank stand up before the water. In the shallows some of
    // the big ones wade, and none is rooted further out.
    float stands = 1.;
    if (wades > 0.) {
      float flood = inlet(root) - 2.4 * (1. - textureLod(tLitter,(root - uLitter.xy) * uLitter.z + .5,0.).g);
      if (flood > -.1 && (kindred == 1 || flood > .1 + .6 * fract(5.7 * r.w + r.y))) continue;
      stands += .7 * smoothstep(-.6,0.,flood);
    }
    // Toward a trail as well, by how far its foot stands from the ragged edge.
    float off = abs(rim.z - dot(rim.xy,d)) - rim.w;
    if (off < .9 && off < .31 - .62 * vnoise(root * 2.7 + 5.) + .08 + .4 * fract(7.9 * r.y + r.w)) continue;
    float tall = stands * (kindred == 0 ? 1.7 : kindred == 1 ? .5 + .7 * bare * bare : .9 + 1.7 * r.x * r.x) * mix(.075 + .05 * r.x,.085 + .08 * r.x,laid) * (.65 + .5 * smoothstep(0.,.5,amount)) * (kindred == 1 ? 1. : .8 + .75 * smoothstep(.45,.62,kind.w));
    vec3 light = mix(fresh,ripe,smoothstep(.55,.95,.72 * r.y + .42 * gold)) * (1. - .3 * brown);
    // No two of quite one green.
    vec3 tint = mix(vec3(.84,1.02,1.1),vec3(1.16,1.,.78),fract(7.7 * r.x + r.w));
    base = tuft(base,d,s,r,vec4(kindred == 1 ? min(half_,1.2 * tall + .02) : half_,min(tall,1.6 * grid * s.climb),kindred == 0 ? .012 : (kindred == 1 ? .0046 : .0064) + .0026 * fract(9.1 * r.y),mix(.45 + .7 * fract(6.3 * r.z),.5,laid)),
      mix(.12,.42,laid) * wind + .8 * (r.y - .5),load,dark * tint,light * tint * (kindred == 0 ? .84 : 1.),kindred == 1 ? vec4(dry.rgb,min(dry.w,.19)) : dry);
  }
  return base;
}

// Two bits the planting has left at a spot of the soil map, under the shade.
int soilMark(vec2 at) {
  ivec2 size = textureSize(tLitter,0);
  // Many a spot falls right on the edge of a texel. Step off it, as Litter does.
  ivec2 spot = ivec2(floor(((at - uLitter.xy) * uLitter.z + .5) * vec2(size) + .04));
  return min(spot.x,spot.y) < 0 || max(spot.x,spot.y) >= size.x ? 0 : int(255. * texelFetch(tLitter,spot,0).r + .5) & 3;
}

// The cells the planting leaves its marks in, and the middle of one.
const mat2 MARKS = mat2(5. / 13.,12. / 13.,-12. / 13.,5. / 13.);
vec2 markCell(vec2 p) { return floor(MARKS * p / 2.5); }
vec2 markHeart(vec2 cell) { return 2.5 * (cell + .5) * MARKS; }

// Which way the metres across the trail grow, and if those along it do (1) or
// not (-1). This runs inside branches, where the slope of vL on the screen may
// not be asked for, so Litter writes the heading round the middle of a cell.
// All zero where no trail is near.
vec3 trailTurn(vec2 p) {
  if (abs(vL.z) < .99 || abs(vL.x) > 3. || uFromMap < .5 || uLitter.z <= 0.) return vec3(0.);
  vec2 heart = markHeart(markCell(p));
  int code = soilMark(heart + vec2(.25,0.)) + 4 * soilMark(heart + vec2(0.,.25))
    + 16 * soilMark(heart - vec2(.25,0.)) + 64 * soilMark(heart - vec2(0.,.25));
  float turn = 6.2831853 * (float(code & 127) - .5) / 127.;
  return code == 0 ? vec3(0.) : vec3(cos(turn),sin(turn),code > 127 ? -1. : 1.);
}

// Moss swells into cushions, a few to a clump with open ground between. The
// planting says where: Litter in world/understory.ts marks the middle of a
// cell in the soil map, clear of the trails, the landings and whatever is
// there to gather. Each cushion is half an egg. The line of sight meets it
// where it would if it stood there, so it has a lit crown, a dark side and
// an outline from any camera.
vec3 mossCushions(vec3 base, vec3 P, vec3 n, inout float moss) {
  vec3 sight = cameraPosition - P;
  float reach = max(length(sight.xz),.001), px = length(sight) * uPxK;
  float near = (1. - smoothstep(.026,.04,px)) * (1. - smoothstep(38.,52.,reach));
  if (uFromMap < .5 || uLitter.z <= 0. || near < .02) return base;
  vec2 away = -sight.xz / reach, side = away.yx * vec2(-1.,1.);
  // A cushion hides the ground behind it. Look in this cell and in the one
  // a step closer to the eye. Most hold nothing.
  vec2 here = markCell(P.xz), closer = markCell(P.xz - 1.5 * away);
  int first = soilMark(markHeart(here)), second = closer == here ? 0 : soilMark(markHeart(closer));
  if (max(first,second) < 2) return base;
  float climb = max(sight.y / reach - dot(n.xz,away) / max(n.y,.3),.05);
  // The sun that throws the shadows.
  vec3 sun = -normalize(vec3(uShadeMatrix[0].z,uShadeMatrix[1].z,uShadeMatrix[2].z));
  float hit = 0., shade = 0., rug = 0., rim = 0., outer = 0., tone = 0., hue = 0.;
  vec3 N = vec3(0.,1.,0.);
  vec2 at = vec2(0.), slant = 1.1 * sun.xz / max(sun.y,.3);
  float cotan = length(slant);
  // The mat and the shade stay inside the clump's own cell.
  vec2 rand = abs(fract(MARKS * P.xz / 2.5) - .5);
  float own = 1. - smoothstep(.4,.49,max(rand.x,rand.y));
  for (int k = 0; k < 2; k++) {
    int mark = k == 0 ? first : second;
    if (mark < 2) continue;
    vec2 cell = k == 0 ? here : closer, heart = markHeart(cell);
    vec4 seed = textureLod(tNoise,(cell + vec2(61.5,203.5)) / 256.,0.);
    vec2 d = P.xz - heart - (mark > 2 ? .3 : .8) * (seed.xy - .5);
    float broad = mark > 2 ? .3 + .17 * seed.z : .13 + .13 * seed.z;
    for (int j = 0; j < 5; j++) {
      vec4 r = fract(seed.yzxw * vec4(6.1,9.7,7.9,12.3) + float(j) * vec4(.38,.63,.27,.44));
      if (j > 2 && r.w > (mark > 2 ? .8 : .4)) continue;
      // Lesser ones lean on the first, no two the same size.
      float R = j == 0 ? broad : broad * (.34 + .5 * r.z);
      vec2 q = d - (j == 0 ? vec2(0.) : normalize(r.xy - .497) * (.72 * broad + R * (.1 + .7 * r.w * r.w)));
      float H = min(R * (.5 + .3 * r.w),1.4 * climb), span = 1.6 * R + H * max(1. / climb,cotan) + px;
      if (dot(q,q) > span * span) continue;
      if (k == 0) {
        rug = max(rug,own * (1. - length(q) / (1.6 * R)));
        shade = max(shade,own * (1. - smoothstep(.7 * R,1.36 * R + px,length(q + H * slant))));
      }
      float A = 1. / (R * R), S = climb / H, a = A + S * S, b = A * dot(q,away), c = A * dot(q,q) - 1., D = b * b - a * c;
      if (D <= 0. || b < 0. && c > 0.) continue;
      // How many pixels in from its outline, on the sky side and at the foot.
      float edge = D / (2. * A * px * length(vec2(a * dot(q,side),b / A * S * S / climb)));
      if (b < 0.) edge = min(edge,-.5 * R * c * mix(1.,climb,clamp(-b * R,0.,1.)) / px);
      outer = max(outer,edge);
      float s = (b + sqrt(D)) / a;
      if (s <= hit) continue;
      vec2 m = q - away * s;
      hit = s; rim = edge; at = m + 3.7 * r.xy; tone = r.y; hue = seed.x;
      N = normalize(vec3(m.x,climb * s * R * R / (H * H),m.y));
    }
  }
  if (rug <= 0. && shade <= 0. && hit <= 0.) return base;
  // Bog moss at Trout Dam, paler and here and there rusted. Elsewhere the
  // green of the place, with the odd clump of grey reindeer moss.
  vec2 marsh = P.xz - uTrout.xy;
  float bog = step(.5,dot(uTrout.zw,uTrout.zw)) * (1. - smoothstep(94.,124.,length(marsh)));
  vec3 green = mix(mix(uMossA,uMossB,hue) * vec3(.94,.98,.86),mix(uMarshA,uMarshB,hue) * vec3(.46,.55,.42),.12 + .7 * bog);
  green = mix(green,mix(vec3(.36,.4,.3),vec3(.27,.17,.09),step(.3,bog)),.6 * smoothstep(.8,.86,fract(7.3 * hue) + .06 * (tone - .5)));
  // They stand on a mat of the same moss, thin at its edge.
  vec4 patchy = vnoise4(P.xz * 7.1 + 3.);
  float under = smoothstep(.02,.6,rug + .7 * (patchy.x - .5)) * near;
  base = mix(base,green * (.6 + .5 * patchy.y),.5 * under);
  base *= 1. - .55 * near * shade * vec3(1.,.93,.84);
  moss *= 1. - .7 * under;
  if (hit <= 0.) return base;
  vec4 nap = vnoise4(at * 53.), clump = vnoise4(at * 14. + 5.);
  float lam = dot(N,sun) + .5 * (clump.x - .5) + .26 * (nap.x - .5);
  // Three tones, each with the edge of a loaded brush.
  vec3 paint = mix(green * vec3(.34,.46,.53),green * vec3(.74,.79,.74),smoothstep(.27,.4,lam));
  paint = mix(paint,green * vec3(1.22,1.18,.95) + vec3(.022,.02,0.),smoothstep(.58,.8,lam + .3 * (nap.w - .5)) * smoothstep(.2,.6,clump.z));
  // Sprigs catch the light one by one.
  paint *= 1. + .5 * (nap.y - .5) + .3 * (clump.y - .5);
  paint += vec3(.1,.1,.035) * smoothstep(.62,.8,nap.z) * smoothstep(.35,.8,lam);
  // Shade gathers where two lean together. The pen goes round the whole
  // clump, harder on the dark side, and the sprigs fray its outline.
  paint *= 1. - .5 * (1. - smoothstep(0.,.05 / px,rim)) * step(rim + .5,outer);
  outer -= (.022 * clump.w + .009 * nap.w) / px;
  float line = min(1.7,.008 / px) * (.45 + .8 * (1. - smoothstep(.1,.6,lam)) + .7 * (clump.w - .5));
  paint = mix(paint,vec3(.045,.062,.055),.8 * (1. - smoothstep(line,line + 1.1,outer)));
  float body = clamp(outer,0.,1.) * near;
  moss *= 1. - body;
  return mix(base,paint,body);
}

// Fallen needles lie together in small pockets of duff. Some pairs
// still meet at the sheath, while others have only a loose strand left.
vec3 fallenNeedles(vec3 base, vec2 p, float g, float density) {
  vec2 grid = mat2(.8,-.6,.6,.8) * p / .217;
  vec4 seed = textureLod(tNoise, (floor(grid) + vec2(91.5,.5)) / 256.,0.);
  float amount = smoothstep(-.05,.07,density - seed.w) * (1. - smoothstep(.006,.025,g));
  if (amount < .003) return base;
  vec2 d = (fract(grid) - .5 - .36 * (seed.yz - .5)) * .217;
  vec2 axis = normalize(seed.zy - vec2(.46,.51));
  vec2 at = vec2(dot(d,axis),dot(d,vec2(-axis.y,axis.x)));
  float halfLen = .023 + .028 * seed.x;
  float t = .5 + .5 * at.x / halfLen;
  float taper = max(0.,1. - abs(2.*t-1.));
  float bend = at.y + .033 * (seed.z - .38) * t * (1.-t);
  float width = .0013 + .0015 * taper;
  float ends = 1. - washSoft(abs(at.x),halfLen,g);
  float mainStem = penLine(abs(bend),width,g);
  float mate = penLine(abs(bend - .019 * t*(seed.y+.35)),width*.81,g)
    * smoothstep(.35,.51,seed.x) * (1. - smoothstep(.68,.86,t));
  vec3 pine = mix(vec3(.16,.095,.046),vec3(.65,.39,.16),seed.y);
  return mix(base,pine * (.65+.52*t),amount * ends * max(mainStem,mate)*.78);
}

// In the grass a folded leaf catches the sun along one half. On the tread
// or in sand the same stroke becomes the pale lip of a flake of granite.
vec3 groundScatter(vec3 base, vec2 p, float g, float abundance, float leaves) {
  const float cell = .37;
  const mat2 turn = mat2(.8, .6, -.6, .8);
  vec2 grid = turn * p / cell;
  vec4 seed = textureLod(tNoise, (floor(grid) + .5) / 256., 0.);
  // Where the scatter thins out its pieces are smaller, not half there.
  float grow = smoothstep(-.02,.1,abundance - seed.w), weight = (1. - smoothstep(.021,.058,g)) * smoothstep(0.,.25,grow);
  if (weight <= 0.) return base;
  // A drop of colour cannot run over into the next leaf's patch.
  vec2 tile = abs(fract(grid) - .5);
  weight *= 1. - smoothstep(.446,.5,max(tile.x,tile.y));
  vec2 d = (fract(grid) - .5 - .47 * (seed.xy - .5)) * cell;
  vec2 axis = normalize(seed.zy - vec2(.5,.47));
  vec2 at = vec2(dot(d,axis), dot(d,vec2(-axis.y,axis.x)));
  float radius = (.025 + .059 * seed.x) * (.4 + .6 * grow);
  float u = at.x / radius;
  float width = g * 1.7 + .0006;
  if (seed.z >= leaves) {
    // It must not leave its own patch, however low the eye.
    vec2 lie = seed.xy - .5;
    float R = .8 * radius, room = max(cell * (.45 - .3 * max(abs(lie.x),abs(lie.y))) - R,.01);
    vec3 stone = mix(vec3(.47,.45,.42),vec3(.76,.7,.58),seed.y);
    stone = mix(stone,vec3(.44,.5,.54),.55 * smoothstep(.4,.9,seed.z));
    return pebble(base,((fract(grid) - .5 - .3 * lie) * cell) * turn,axis * turn,R,min(.56 * R,.8 * room),stone,weight,0.);
  }
  // From further off it is only a speck.
  weight *= 1. - .75 * smoothstep(.009,.02,g);
  // Willow stays slender. Birch has a wider, toothed base, with sunlight
  // caught on one side of its bent midrib. Ochre bleeds out to the tips.
  float curl = fract(4.9*seed.z + 3.13*seed.y);
  float broad = smoothstep(.26,.81,curl);
  float x = at.x / ((.048 + .035*seed.x) * (.4 + .6 * grow));
  float y = at.y + .028*(seed.w-.4)*(1.-x*x);
  float v = y * (2.82 - 1.13*broad);
  float serration = abs(fract(5.*x + .13) - .5) * broad * .007 * (1. - smoothstep(.001,.009,g));
  float outline = abs(v) + serration - radius * max(.59,1.-.35*broad*x) * (1. - x*x);
  float body = 1. - washSoft(outline,0.,width);
  float ridge = washSoft(y,.001,width);
  float stem = penLine(abs(y),.0018,g) * (1. - smoothstep(1.1,1.25,-x)) * (1. - smoothstep(.55,.95,x));
  float veins = penLine(abs(fract(2.3*(x-.8*abs(v)/radius))-.5),.047,3.*g/radius);
  float rim = penLine(abs(outline),.0021,width) * (1. - .71*ridge);
  vec3 sienna = mix(vec3(.39,.108,.035),vec3(.84,.35,.064),curl);
  vec3 gold = mix(vec3(.74,.43,.083),vec3(.98,.74,.26),seed.x);
  vec3 ochre = mix(sienna,gold,smoothstep(.12,.84,seed.y+.19*x));
  vec3 russet = mix(vec3(.219,.094,.043),vec3(.50,.285,.062),seed.y);
  vec3 stain = mix(russet,ochre,smoothstep(.1,.65,seed.w+.19*seed.y))
    * (.73 + .36*ridge + .22*veins*broad);
  base *= 1. - weight * .21 * (1. - smoothstep(.0,.013+width,outline));
  base = mix(base,stain,body * weight * .82);
  base = mix(base,mix(vec3(.22,.113,.052),gold,body),stem*weight*.69);
  return base * (1. - .56 * rim * weight);
}

// One dry leaf, broad at the stalk and drawn out to a tip, one half of it in
// the light. d: metres from its middle, dir: which way it lies.
vec3 dryLeaf(vec3 base, vec2 d, vec2 dir, float half_, float wide, vec4 seed, vec3 eye, float near) {
  float x = dot(d,dir) / half_, y = dot(d,vec2(-dir.y,dir.x));
  if (abs(x) > 1.05 || abs(y) > wide + .016) return base;
  // What a pixel spans across the leaf. One that points at you is seen as
  // sharp along its sides as one that lies across.
  float g = eye.z * mix(1.,length(eye.xy),abs(dir.x * eye.y - dir.y * eye.x) / max(length(eye.xy),.001));
  float bend = y + .012 * (seed.w - .5) * (1. - x * x), width = 1.2 * g + .0005, close = 1. - smoothstep(.002,.007,g);
  float outline = abs(bend) - wide * (1. - .22 * x) * (1. - x * x) + .003 * abs(fract(5.5 * x + .2) - .5) * step(.4,seed.z);
  float body = 1. - washSoft(outline,0.,width), rib = washSoft(bend,0.,width);
  float veins = penLine(abs(fract(3.1 * (x - 9. * abs(bend))) - .5),.06,60. * g) * (1. - smoothstep(.002,.006,g));
  // Most have gone the brown of the ground. A few still burn.
  vec3 ink = mix(mix(vec3(.4,.17,.06),vec3(.62,.36,.12),seed.x),mix(vec3(.8,.42,.09),vec3(.93,.68,.24),seed.x),smoothstep(.38,.66,seed.y + .2 * x));
  ink = mix(ink,mix(vec3(.42,.29,.13),vec3(.66,.5,.22),seed.x),smoothstep(.5,.58,fract(7. * seed.w)));
  // Far off it is one touch of the brush. Two halves and a rib make a bean.
  ink *= mix(.98,.76 + .3 * rib,.35 + .65 * close) + .16 * veins;
  base *= 1. - near * .3 * (1. - smoothstep(-.004,.014 + width,outline - .004));
  base = mix(base,ink,body * near);
  float pen = near * (.12 + .88 * close);
  base = mix(base,.45 * ink,.7 * pen * body * penLine(abs(bend),.0014,g));
  return base * (1. - .55 * pen * penLine(abs(outline),.0018,width));
}

// The slab of Gull Rock lies over all the caller has strewn there. There is
// nothing left to lift off again.
float unburied(vec2 p) {
  vec2 bay = p - uLanding.xy;
  if (uShingle.z != 2. || dot(bay,bay) > 1600.) return 1.;
  return 1. - uShingle.w * (1. - smoothstep(16.,21.,length((vec2(dot(bay,uLanding.wz * vec2(1.,-1.)),dot(bay,uLanding.zw)) - vec2(0.,7.)) * vec2(.79,1.))));
}

// What the caller has laid over its own marks by now: the shade under a plant
// and how much still shows of the ground, then the share of the trail's dust.
vec4 laidOver(float path, float roots) {
  float clear = (1. - .32 * smoothstep(0.,.35,path)) * (1. - .6 * smoothstep(.7,.95,path));
  return vec4(clear * mix(vec3(1.),vec3(.49,.64,.68),.87 * roots),1. - clear);
}

// The caller strews its dry leaves evenly, as plain capsules. Leaves blow into
// drifts. Lay a real one over each where they lie thick, the same middle and
// the same lie, and lift the rest back off the moss.
vec3 dryLeaves(vec3 base, vec2 p, float footprint, float moss, float path, float roots, vec2 lane) {
  float g = max(.0001,footprint), near = (1. - smoothstep(.012,.022,g)) * smoothstep(0.,.3,moss) * unburied(p);
  if (vSoil.r < .2 || near <= 0.) return base;
  vec2 q = p / .24, cell = floor(q);
  float r = hash12(cell + 73.);
  if (r > .68) return base;
  vec2 mid = .32 + .36 * vec2(hash12(cell + 73. + 7.3),hash12(cell + 73. + 19.1)), d = (q - cell - mid) * .24;
  if (dot(d,d) > .0144) return base;
  vec2 dir = vec2(cos(r * 43.),sin(r * 43.)), at = p - d;
  vec4 seed = textureLod(tNoise,(cell + vec2(29.5,113.5)) / 256.,0.);
  // How strong the caller laid it, by its middle.
  float strong = vSoil.r * smoothstep(.18,.63,vSoil.r), mild = vnoise(at * 2.4 + 13.) - .5;
  float heap = smoothstep(.42,.8,vnoise4(at * vec2(.21,.34) + 42.).g + .33 * (vnoise(at * .7 + 70.) - .5) + .54 * mild) * strong;
  if (heap < .01) return base;
  // Boots scatter those in the lane.
  bool trodden = abs(vL.z) > .99 && abs(vL.x - dot(lane,d)) < 1. && seed.w < .8;
  if (trodden || heap < .14 + .42 * seed.y) {
    float t = clamp(dot(d,dir),-.037,.037), there = penLine(length(d - dir * t),.023,footprint) * smoothstep(3.,7.,.24 / g);
    there *= near * smoothstep(.8,1.,moss);
    if (there <= 0.) return base;
    mild = vnoise(p * 2.4 + 13.) - .5;
    float tone = vnoise(p * .7 + 70.), field = vnoise4(p * vec2(.21,.34) + 42.).g + .33 * (tone - .5) + .16 * mild;
    there *= smoothstep(.42,.8,field + .38 * mild) * strong;
    vec3 ink = mix(vec3(.27,.089,.027),vec3(.94,.62,.105),smoothstep(.3,.58,vnoise(p * 2.7 + 40.)));
    vec4 over = laidOver(path,roots);
    vec3 dust = over.a * vec3(.71,.59,.41);
    // Under a thick one nothing is left to go by. There it is straw over moss.
    vec3 straw = mix(vec3(.39,.29,.098),vec3(.69,.56,.21),tone);
    straw = mix(tone < .51 ? uMossA : uMossB,straw,.79 * vSoil.r * (.49 * smoothstep(.355,.385,field) + .34 * smoothstep(.575,.605,field) + .17 * field));
    vec3 clean = max((base - there * (ink * over.rgb + dust)) / max(1. - there,.25),.55 * base);
    return mix(clean,mix(base,straw * over.rgb + dust,min(1.,1.6 * there)),smoothstep(.35,.65,there));
  }
  // Which way the eye looks, how much longer a pixel is that way, and its width.
  vec3 eye = cameraPosition - vWorld;
  float reach = max(length(eye.xz),.001), climb = max(eye.y / reach + dot(vN.xz,eye.xz) / (reach * max(vN.y,.3)),.06);
  eye = vec3(eye.xz / (reach * climb),length(eye) * uPxK);
  // Large ones lie together, small ones between. As long as its patch allows.
  float grown = mix(.74,1.12,smoothstep(.34,.64,.7 * vnoise(at * .8 + 3.) + .3 * seed.z));
  vec2 room = .24 * min(mid,1. - mid) / max(abs(dir),.001);
  // In the thick of a drift another sticks out from under it.
  if (fract(3. * seed.x + heap) < .8 * heap) {
    vec4 other = fract(seed.yzwx * vec4(5.3,7.1,3.7,9.7));
    vec2 lie = vec2(dir.x * .5 - dir.y * .87,dir.x * .87 + dir.y * .5) * (other.w < .5 ? 1. : -1.);
    float half_ = .05 + .018 * other.z;
    vec2 off = .046 * lie, corner = abs((mid - .5) * .24 + off) + half_ * abs(lie);
    if (max(corner.x,corner.y) < .119) base = dryLeaf(base,d - off,lie,half_,.024 + .008 * other.y,other,eye,near);
  }
  return dryLeaf(base,d,dir,min(.089 * grown,min(room.x,room.y) - .001),.037 * mix(.8,1.,grown),seed,eye,near);
}

// How wide the worn earth of a trail is, in metres from its middle. Each side
// swells and pinches by itself, and it narrows away where nobody walks on.
float treadWidth(vec2 way) {
  vec4 slow = vnoise4(vec2(.31 * vL.y + 3.,11.5)), quick = vnoise4(vec2(1.07 * vL.y,43.5));
  vec2 sides = .62 + .8 * (slow.xy - .5) + .34 * (quick.xy - .5);
  return mix(sides.x,sides.y,smoothstep(-.25,.25,way.x)) - .9 * (1. - smoothstep(.15,.7,way.y));
}

// Where turf gives way to bare ground. smooth_: metres in from the edge as drawn
// by an even hand, below zero on the grass, inward: the way in, or zero if that
// is not known. Grass and earth reach into each other in tongues and islands.
// x: metres in from the edge that makes, y: earth, z: how much of it lies in the
// shade of the turf, w: how much turf has the light on its brink.
vec4 raggedEdge(vec2 p, float smooth_, vec2 inward, float g, vec3 P, vec3 n) {
  // What one pixel spans across the edge and along it. It is seen at a slant.
  vec3 sight = cameraPosition - P;
  float reach = max(length(sight.xz),.001), px = length(sight) * uPxK;
  vec2 away = -sight.xz / reach;
  float climb = max(sight.y / reach - dot(n.xz,away) / max(n.y,.3),.05), deep = px * sqrt(1. + 1. / (climb * climb));
  vec2 seen = dot(inward,inward) < .5 ? vec2(.7) : abs(vec2(dot(inward,away),inward.x * away.y - inward.y * away.x));
  float run = dot(seen,vec2(px,deep)), across = dot(seen,vec2(deep,px));
  vec4 a = vnoise4(p * 2.7 + 5.), b = vnoise4(p * 7.3 + 1.6 * a.xy), c = vnoise4(p * 19. + 1.3 * b.zw);
  float f1 = 1. - smoothstep(.16,.4,7.3 * run), f2 = 1. - smoothstep(.16,.4,19. * run);
  // Wide and narrow by turns, a bight here and a long straight there.
  smooth_ += .44 * (a.x - .5) + .74 * (vnoise(p * .81 + 19.) - .5);
  // For a few strides the turf holds its brink, then for a few it frays into
  // crumbs and thins out.
  float loose = smoothstep(.42,.62,vnoise(p * .62 + 27.)), rough = .36 + .34 * loose, fine = .17 + .3 * loose;
  float into = smooth_ + rough * f1 * (b.x - .5) + fine * f2 * (c.x - .5), blur = across * (1.4 + 1.8 * f1 + 1.8 * f2) + .5 * g + .09 * loose;
  // The same edge a few centimetres nearer the sun.
  vec2 noon = -vec2(uShadeMatrix[0].z,uShadeMatrix[2].z);
  vec2 off = .05 * noon / max(length(noon),1e-5);
  vec4 b2 = vnoise4((p + off) * 7.3 + 1.6 * a.xy), c2 = vnoise4((p + off) * 19. + 1.3 * b2.zw);
  float lit = smooth_ + dot(inward,off) + rough * f1 * (b2.x - .5) + fine * f2 * (c2.x - .5);
  float bare = washSoft(into,0.,blur), sunward = washSoft(lit,0.,blur + .02);
  return vec4(into,bare,bare * (1. - sunward),(1. - bare) * sunward);
}

// Old stones the trail has worn down to. They lie in the earth to the shoulders and
// boots have rubbed their backs smooth, a family of them here and one there.
vec3 cobbles(vec3 base, vec2 p, vec2 lane, float g, float own) {
  float near_ = own * (1. - smoothstep(.02,.034,g));
  if (near_ < .03) return base;
  for (int k = 0; k < 2; k++) {
    float grid = k == 0 ? 1.07 : .61;
    const mat2 turn = mat2(.92,.39,-.39,.92);
    vec2 at = turn * p / grid + 13. * float(k), cell = floor(at);
    vec4 r = textureLod(tNoise,(cell + vec2(151.5,63.5) + 29. * float(k)) / 256.,0.);
    if (r.w > .72) continue;
    vec2 d = ((at - cell - .5 - .5 * (r.xy - .5)) * grid) * turn, mid = p - d;
    float family = .6 * vnoise(mid * .33 + 87.) + .4 * vnoise(mid * 1.1 + 3.) + .2 * smoothstep(.2,.5,vSoil.g), off = abs(vL.x - dot(lane,d));
    float R = grid * (.07 + .15 * r.z * r.z) * smoothstep(0.,.14,family - .3 - .5 * r.w) * (1. - smoothstep(1.2,1.9,off));
    if (R < .02) continue;
    float way = 6.2832 * fract(3.7 * r.x + r.y);
    vec3 stone = mix(vec3(.4,.41,.42),vec3(.68,.61,.5),r.y) * (.94 + .16 * r.x);
    base = pebble(base,d * (1. + .16 * (vnoise(d * 17. + 40. * r.xy) - .5)),vec2(cos(way),sin(way)),R,R * (.2 + .2 * r.x),stone,near_,.3 + .4 * fract(5.1 * r.z));
  }
  return base;
}

// lay: what raggedEdge() found here.
// across: which way the metres across it grow.
vec3 layTrail(vec3 lawn, vec2 p, float off, vec4 lay, vec2 across, float g) {
  vec4 a = vnoise4(p * 2.7 + 5.), c = vnoise4(p * 11. + 9.);
  float close = 1. - smoothstep(.012,.045,g);
  // The grass by the edge is short and dry, with the earth showing through.
  float fray = 1. - smoothstep(0.,.7,-lay.x);
  vec3 turf = mix(lawn,lawn * vec3(1.18,1.05,.74) + vec3(.03,.024,.004),.75 * fray * smoothstep(.3,.6,a.w));
  // Long soft washes run with the feet: pale dust where they fall, damp earth
  // to the sides. Each dries with the edge of a loaded brush.
  vec4 dust = vnoise4(vec2(2.3 * off + .5 * a.z,.66 * vL.y + .3 * a.y));
  float deepIn = smoothstep(-.05,.6,lay.x), damp = smoothstep(.42,.66,vnoise(p * .67 + 31.)), tone = .52 * dust.x + .3 * a.y + .1 * c.x + mix(.09,.36,damp) * (deepIn - .55) + .07 - .07 * damp;
  // Most boots fall along one line that strays a little from side to side. There
  // the earth is packed pale and smooth, and sunk below the rest.
  float stray = off - .46 * (vnoise(vec2(.23 * vL.y + 8.,31.5)) - .5), walk = 1. - smoothstep(.05,.4,abs(stray) + .16 * (a.z - .5));
  walk *= smoothstep(.0,.3,lay.x);
  tone += .16 * walk;
  vec3 earth = mix(vec3(.4,.295,.2),vec3(.65,.5,.335),washSoft(tone,.33,.05 + 2. * g));
  earth = mix(earth,vec3(.8,.665,.455),.8 * washSoft(tone,.5,.04 + 2. * g));
  float dusk = shadowWash(vWorld);
  earth = mix(earth,vec3(.9,.79,.6),(.6 - .42 * dusk) * washSoft(tone + .2 * (dust.z - .5),.63,.04 + 2. * g));
  // The brush drags along the way and skips over the grain.
  vec4 drag = vnoise4(vec2(17. * off + 1.4 * c.y,1.9 * vL.y + a.x));
  earth *= 1. + close * (.13 * washSoft(drag.x + .3 * (c.z - .5),.6,.1) - .15 * washSoft(drag.y + .3 * (c.w - .5),.6,.1));
  // Grit gathers in shallow beds, each grain with its own light and shade.
  float bed = close * smoothstep(.42,.66,.6 * dust.w + .4 * c.y);
  if (bed > 0.) earth = mix(earth,vec3(.3,.235,.18),.6 * bed * flecks(p,.047,.0045,.004,.6,31.,g)) + vec3(.13,.115,.09) * bed * flecks(p + vec2(3.7,1.3),.058,.005,.0045,.5,47.,g);
  // One flank of the hollow faces the sun and the other lies off it.
  vec2 noon = -vec2(uShadeMatrix[0].z,uShadeMatrix[2].z);
  earth *= 1. - .3 * dot(across,noon) / max(length(noon),1e-5) * clamp(2.6 * stray,-1.,1.) * (1. - smoothstep(.3,.62,abs(stray)));
  // Shade falls hardest on damp earth. Pale dust holds what light there is.
  earth *= mix(vec3(1.),mix(vec3(1.02,.95,.9),vec3(1.4,1.2,1.06),walk),dusk);
  // The turf stands proud of it here and there, and elsewhere runs out level.
  earth *= 1. - .5 * lay.z * (.25 + .75 * smoothstep(.4,.62,a.z)) * vec3(.94,1.,1.06);
  turf *= 1. + .18 * lay.w;
  return mix(turf,earth,.95 * lay.y);
}

// The turf along a trail or a beach hangs out over the edge in clumps of every
// size, laid toward the open side, with bare lip between them.
// rim: which way the metres across the bare ground grow, how many there are here
// and how many it has. track: the same two for a trail that keeps its own w clear.
// It grows in runs: for some strides one thick hem, then hardly a blade.
float hemAt(vec2 p) {
  return smoothstep(-.3,.75,.62 * sin(1.31 * p.x + .77 * p.y + 1.5 * sin(.83 * p.y - .59 * p.x)) + .5 * sin(2.07 * p.y - 1.13 * p.x + 1.2 * sin(1.3 * p.x) + 2.));
}
vec3 turfFringe(vec3 base, vec3 lawn, vec3 P, vec3 n, vec4 rim, vec4 track, float own) {
  Stance s = stanceAt(P,n);
  float open_ = own * (1. - upon), seen = open_ * (1. - smoothstep(.016,.032,s.px)), afar = open_ * smoothstep(.013,.022,s.px) * (1. - smoothstep(.045,.07,s.px));
  if (max(seen,afar) < .02 || abs(rim.w - abs(rim.z)) > 1.1) return base;
  float gold = smoothstep(.35,.75,vnoise(P.xz * .31 + 12.)), bright = .45 + 1.7 * dot(lawn,vec3(.3,.5,.2)), over = -sign(rim.z) * dot(rim.xy,s.across);
  vec3 dark = lawn * mix(vec3(.48,.58,.48),vec3(.58,.56,.42),gold), light = lawn * mix(vec3(1.6,1.62,.86),vec3(1.95,1.65,.8),gold);
  const mat2 turn = mat2(.8,.6,-.6,.8);
  // From the water only the big clumps can be told, in fewer and broader strokes.
  for (int layer = 0; layer < 3; layer++) {
    float near = layer == 0 ? seen * (1. - smoothstep(.007,.013,s.px)) : layer == 1 ? seen : afar, grid = layer == 0 ? .13 : layer == 1 ? .27 : .7;
    if (near < .02) continue;
    vec2 last = vec2(1e6);
    for (int k = 0; k < 3; k++) {
      vec2 cell = floor(turn * (P.xz - .85 * grid * float(k) * s.away) / grid);
      if (cell == last) continue;
      last = cell;
      vec4 r = textureLod(tNoise,(cell + vec2(201.5,77.5)) / 256.,0.);
      float thick = hemAt((cell + .5) * grid * turn), verge = mix(.24,1.1,thick);
      // Little ones fill the thin stretches, big ones crowd the thick.
      if (r.w > (layer == 0 ? mix(.3,.5,thick) : mix(.3,.92,thick))) continue;
      float half_ = grid * mix(.17 + .22 * r.z,.36 + .12 * r.z,layer == 0 ? 0. : thick);
      vec2 d = P.xz - (cell + .5 + 1.6 * (.5 - half_ / grid) * (r.xy - .5)) * grid * turn;
      float spot = rim.w - abs(rim.z - dot(rim.xy,d));
      if (rim.w > 50. && spot > -1.2 && spot < 1.2) {
        // On a beach by the edge that makes, not by the even one.
        vec2 root = P.xz - d;
        spot += bayAt(root,spot) + .62 * (vnoise(root * 2.7 + 5.) - .5);
      }
      if (abs(track.z - dot(track.xy,d)) < track.w) continue;
      float tall = (layer == 0 ? .03 + .04 * r.z : layer == 1 ? .06 + .16 * r.y * r.y + .05 * thick : .12 + .3 * r.y * r.y + .1 * thick) * smoothstep(-verge,-.35 * verge,spot + .2 * (r.x - .5)) * (1. - smoothstep(.0,.26,spot + .4 * (r.y - .5)));
      if (tall < .034) continue;
      base = tuft(base,d,s,r,vec4(min(half_,1.15 * tall + .02),min(tall,2.3 * grid * s.climb),layer == 0 ? .0036 : layer == 1 ? .0048 : .014,.6),.7 * over + .5 * (r.y - .5),near,dark,light,vec4(vec3(.7,.53,.22) * bright,.06 + .13 * gold));
    }
  }
  return base;
}

// The caller lets a beach and the turf behind it melt into one another, like
// breath on glass. Take that apart again, by the same sums as in palette.js, and
// give the turf a brink with dark earth under it. shore: see rim above.
// sward: the colour of the turf by itself. Returns how much of this is a beach.
float layBeach(inout vec3 base, inout float moss, inout float sand, out vec3 sward, out vec4 shore, vec3 P, vec3 n, vec2 beach, float shade, float g) {
  sward = base; shore = vec4(0.);
  vec2 p = P.xz;
  float red = max(vColor.r,0.), close = 1. - smoothstep(.055,.18,g), n2 = vnoise(p * .55 + 9.), lv = vnoise(p * 2.7 + 40.);
  float wet = vColor.g + (vnoise(p * .21 + 33.) - .5) * .24 * step(.02,vColor.g), dry = 1. - smoothstep(.42,.58,wet);
  // The sand gives out inland, and higher up the bank.
  float high = clamp((P.y + (n2 - .5) * .5 - .75) / .4,0.,1.), low = 1. - high * high * (3. - 2. * high);
  float in_ = red * dry * low + close * .26 * (n2 - .5) - .5;
  vec2 drift = vec2(vnoise(p * .55 + vec2(9.14,9.)),vnoise(p * .55 + vec2(9.,9.14))) / .255 - n2 / .255;
  vec2 grade = dry * (low * beach + red * 15. * high * (1. - high) * (n.xz / max(n.y,.3) - .5 * drift)) + close * .26 * drift;
  float steep = clamp(length(grade),.12,.7), smooth_ = (in_ + close * .18 * (lv - .5)) / steep;
  if (abs(smooth_) > 1.4) return 0.;
  smooth_ += bayAt(p,smooth_);
  vec2 inward = grade / max(length(grade),1e-4);
  shore = vec4(-grade / steep,100.,100. + in_ / steep);
  // How much of the ground behind the beach is turf. Under the sand itself only
  // the caller's own sum can tell.
  float mv = vnoise(p * .7 + 70.), s = sand, turfy = smoothstep(.4,.8,moss / max(1. - s,.02));
  float under = vColor.b - uMoss.x + uMoss.z + .42 * (fbm(p * .33 + 20.) - .5) + min(.13,(P.y - 1.6) * .03);
  turfy = mix(turfy,washSoft(under,0.,.1) * washSoft(P.y,uMoss.y,.2),smoothstep(.6,.95,s));
  // The end of a trail runs out on the sand as it is.
  if (abs(vL.z) > .99) turfy *= smoothstep(.55,.95,abs(vL.x));
  vec3 dusk = mix(vec3(1.),vec3(.49,.64,.68),shade * (.73 + .27 * n2));
  // The two colours the caller has run together here.
  vec3 green = mix(uMossA,uMossB,washSoft(mv,.51,.1));
  green = mix(green,mix(uMarshA,uMarshB,washSoft(mv,.51,.1)),smoothstep(.15,.45,wet));
  vec4 field = vnoise4(p * vec2(.21,.34) + 42.).grba + (vec4(mv,lv,n2,mv) - .5) * vec4(.33,.48,.32,.48);
  field = vSoil * (.49 * clamp((field - vec4(.37,.38,.32,.3)) * 20. + .5,0.,1.) + .34 * clamp((field - vec4(.59,.61,.56,.53)) * 20. + .5,0.,1.) + .17 * field);
  green = mix(green,mix(vec3(.39,.29,.098),vec3(.69,.56,.21),mv),.79 * field.r);
  green = mix(green,mix(vec3(.087,.156,.132),vec3(.135,.25,.191),mv),.81 * field.b);
  green = mix(green,uRockA * .87,.91 * field.g);
  green = mix(green,vec3(.19,.155,.14),.88 * field.a) * dusk;
  vec3 pale = uSand * mix(vec3(1.03,.97,.83),vec3(.88,.91,.97),smoothstep(.24,.73,.59 * fbm(p * .11 + 3.) + .41 * n2)) * dusk;
  // Taking one off the other blows up whatever is amiss: trust it near its own side.
  vec3 grass = (base - s * pale) / max(1. - s,.35), grit = (base - (1. - s) * green) / max(s,.35);
  grass = mix(base,mix(clamp(grass,.6 * green,1.5 * green),green,smoothstep(.12,.5,s)),smoothstep(0.,.1,s));
  grit = mix(base,mix(clamp(grit,.5 * pale,1.2 * pale),pale,smoothstep(.12,.5,1. - s)),smoothstep(0.,.1,1. - s));
  sward = green;
  vec4 lay = raggedEdge(p,smooth_,inward,g,P,n), c = vnoise4(p * 11. + 9.);
  float fray = 1. - smoothstep(0.,.6,-lay.x);
  grass = mix(grass,grass * vec3(1.2,1.06,.74) + vec3(.03,.024,.004),.7 * fray * smoothstep(.35,.65,c.w));
  // Dark earth washes out from under the turf and thins on the sand.
  float humus = lay.y * (1. - smoothstep(.02,.34,lay.x + .22 * (c.x - .5)));
  grit = mix(grit,grit * vec3(.57,.48,.39),.8 * humus);
  grit *= 1. - .5 * lay.z * vec3(.94,1.,1.06);
  grass *= 1. + .22 * lay.w;
  // For a stride either way neither has quite won. The turf wears through to brown
  // soil in patches, and stains and crumbs of it lie out on the sand.
  vec4 crumb = vnoise4(p * 4.7 + .8 * c.xy + 31.), dust = vnoise4(p * 21. + crumb.zw + 3.);
  float torn = .14 * (dust.x - .5), wide_ = .7 + .9 * vnoise(p * .47 + 61.);
  float worn = washSoft(crumb.x + torn,.44 + .4 * smoothstep(0.,wide_,-lay.x),.03 + g), spilt = washSoft(crumb.y + .3 * (dust.y - .5) + .16 * (c.w - .5),.42 + .42 * smoothstep(0.,wide_,lay.x),.16 + g);
  vec3 soil = mix(vec3(.23,.17,.1),vec3(.43,.34,.215),.6 * crumb.z + .4 * dust.y) * dusk;
  grass = mix(grass,soil,.86 * worn * close);
  grit = mix(grit,grit * mix(vec3(.5,.43,.35),vec3(.92,.85,.74),smoothstep(.3,.65,dust.z)),.72 * spilt * close);
  // Bits of bark and reed.
  if (g < .02) grit = mix(grit,vec3(.24,.17,.1) * dusk,.75 * smoothstep(.1,.5,spilt + .3 - .4 * smoothstep(0.,1.2,lay.x)) * max(flecks(p,.083,.02,.0035,.5,17.,g),flecks(p + 5.1,.057,.009,.003,.4,53.,g)));
  wrack = turfy * close * (1. - smoothstep(.2,1.1,abs(lay.x - .1)));
  base = mix(base,mix(grass,grit,lay.y),turfy);
  moss = mix(moss,(1. - lay.y) * (1. - .8 * worn),turfy);
  sand = mix(sand,lay.y,turfy);
  return turfy;
}

// The bank of the trout pond. The dam's drawing ends in a pale lip of silt with
// a hard outer edge. Carry that silt on over the ground in tongues, let it sink
// into black peat and then into wet moss, so that no line runs round the water.
// from: metres from the outer edge of the lip, off the damp channel of the map.
vec3 pondside(vec3 base, vec2 p, float from, float g) {
  vec4 a = vnoise4(p * 1.3 + 7.), b = vnoise4(p * 4.7 + .8 * a.xy), c = vnoise4(p * 15. + b.zw);
  float close = 1. - smoothstep(.012,.05,g), blur = .04 + 2.4 * g;
  float ragged = from + .62 * (a.x - .5) + .34 * (b.x - .5) + .12 * close * (c.x - .5);
  float damp = 1. - smoothstep(.6,2.2,from + 1.1 * (a.y - .5));
  float peat = 1. - smoothstep(.3,1.15,ragged), silt = 1. - washSoft(ragged,.24,blur);
  // Wet moss: deeper and cooler, with the ground showing through it.
  base = mix(base,base * vec3(.72,.86,.92),.8 * damp);
  vec3 black = mix(vec3(.12,.1,.066),vec3(.07,.098,.082),smoothstep(.35,.65,a.z)) * (.82 + .36 * b.y);
  base = mix(base,black,.72 * peat * (.55 + .45 * b.w));
  // Silt the colour of the lip, laid in two washes, the paler one drier.
  vec3 mud = mix(vec3(.34,.245,.135),vec3(.52,.43,.225),washSoft(.6 * b.z + .4 * a.w,.47,blur));
  mud = mix(mud,vec3(.52,.55,.235),.8 * washSoft(.55 * a.y + .45 * b.x + .5 * (.12 - ragged),.5,blur));
  mud *= 1. + .16 * close * (c.y - .5);
  base = mix(base,mud,silt);
  // Where it has come up over its lip the water stands in the moss, clear and
  // shallow, and the bank round it is black and soft.
  float flood = inlet(p) - from + .5 * (a.w - .5) + .34 * (b.z - .5) + .07 * close * (c.z - .5);
  if (flood < -.5) return base;
  base = mix(base,black,.8 * smoothstep(-.42,-.02,flood + .3 * (b.w - .5)));
  if (flood < -.06) return base;
  // The pond's own strokes, in the dam's own frame: they run on over the bank.
  vec2 q = p - vec2(-524.47343,662.60855);
  q = vec2(-.45029 * q.x + .89288 * q.y,-.89288 * q.x - .45029 * q.y) * vec2(.96,7.4);
  float turn = vnoise(q * .42 - uTime * vec2(.25,.21)), stroke = .65 * vnoise(q + uTime * vec2(.27,-.67)) + .35 * turn;
  vec3 water = mix(vec3(.3,.36,.2),vec3(.2,.43,.38),smoothstep(.02,.6,flood + .3 * (b.x - .5)));
  water = mix(water,vec3(.1,.33,.34),smoothstep(.45,1.3,flood + .5 * (a.z - .5))) * (.85 + .23 * turn);
  water = mix(water,vec3(.72,.86,.8),.65 * smoothstep(.698,.81,stroke) * smoothstep(.1,.4,flood));
  // It dries with a dark edge, and the sky lies in a thin line inside that.
  water *= 1. - .45 * penLine(abs(flood - .015),.02,.8 * g);
  water += .16 * penLine(abs(flood - .075),.012,.8 * g) * smoothstep(.5,.65,b.y);
  return mix(base,water,washSoft(flood,0.,.02 + g));
}

// Where the soil is thin the caller lays flat, see-through discs, all facing
// one way. Stand a stone on each of them, the same middle and the same size.
// Everything goes by the middle of the stone, so none is ever cut in two.
// firm: where stones stand on bare rock as well as on moss.
vec3 fieldStones(vec3 base, vec3 P, float g, float moss, float firm, float open, float path, float roots, vec2 lane, vec2 beach, vec2 skirt) {
  float green = smoothstep(0.,.2,moss), near = (1. - smoothstep(.03,.058,g)) * max(green,firm) * unburied(P.xz);
  if (vSoil.g < .24 || near <= 0. || open <= 0.) return base;
  vec2 q = (P.xz + 3.5) / .41, first = floor(q - .5), away = P.xz - cameraPosition.xz;
  for (int k = 0; k < 4; k++) {
    // The far ones first, so a near one covers them.
    vec2 cell = first + vec2(away.x > 0. ? 1 - (k & 1) : k & 1,away.y > 0. ? 1 - (k >> 1) : k >> 1);
    if (hash12(cell + 5.) > .56) continue;
    float R = 1.15 * .41 * (.1 + .16 * hash12(cell + 5. + 8.8));
    vec2 d = (q - cell - vec2(.3 + .4 * hash12(cell + 5. + 5.3),.3 + .4 * hash12(cell + 5. + 2.9))) * .41;
    if (dot(d,d) > (R + .2) * (R + .2)) continue;
    // Is it stony there, clear of the tread and up from the sand?
    vec2 mid = P.xz - d;
    vec4 wave = vnoise4(mid * vec2(.21,.34) + 42.);
    float stony = wave.r + .48 * vnoise(mid * 2.7 + 40.) - .24, h = P.y + dot(vN.xz,d) / max(vN.y,.3);
    // The fainter the disc, the fewer stones: thin soil is not a rockery.
    float strong = vSoil.g * (.49 * step(.36,stony) + .34 * step(.59,stony) + .17 * stony);
    // Frost heaves them up together. Spread evenly they are dots on a cloth. A
    // strong disc hides the moss for good, so that one always gets its stone.
    float gathered = .6 * vnoise(mid * .31 + 19.) + .4 * vnoise(mid * .93 + 53.), verge_ = abs(vL.z) > .99 ? 1. - smoothstep(1.9,3.,abs(vL.x - dot(lane,d))) : 0., heaved = mix(.3 + .4 * verge_,1.,max(smoothstep(.45,.6,gathered),smoothstep(.36,.46,strong)));
    if (h < .3 || heaved * open * smoothstep(.16,.34,strong) < hash12(cell + 21.7) + .02) {
      // No stone here: lift the faint disc back off the moss, with the shade of
      // the plants that the caller laid over it. The trail has hidden its own.
      float brim = length(d * vec2(1.,1.5)) - R / 1.15, faint = near * green * min(strong,.4) * (1. - smoothstep(.3,.6,path)), flat_ = clamp(.5 - brim / g,0.,1.) * faint;
      base /= 1. - .63 * faint * penLine(abs(brim),.004,g) * smoothstep(-.4,.5,1.73 * d.y / R);
      vec4 over = laidOver(path,roots);
      base = max((base - flat_ * (mix(uRockA,uRockB,.5) * (.67 + .73 * vnoise(P.xz * 2.4 + 13.)) * over.rgb + over.a * vec3(.71,.59,.41))) / (1. - flat_),.6 * base);
      continue;
    }
    // In the tread boots have worn them down level with the earth.
    float worn = abs(vL.z) > .99 ? 1. - smoothstep(.7,1.15,abs(vL.x - dot(lane,d))) : 0.;
    R *= 1. - smoothstep(.22,.36,(vColor.r - dot(beach,d)) * (1. - smoothstep(.75,1.15,h)));
    if (R < .012) continue;
    vec4 r = textureLod(tNoise,(cell + vec2(11.5,157.5)) / 256.,0.);
    // They lie bare in drifts. Between those the moss has crept most of the way up.
    float buried = smoothstep(.4,.62,.68 * vnoise(mid * .43 + 7.) + .32 * r.w), mossy = buried * mix(skirt.x,1. - smoothstep(.12,.34,strong),skirt.y);
    R *= mix(.62 + .5 * r.y,1. + .95 * smoothstep(.64,.84,r.z),step(.5,fract(3.1 * r.z + r.x))) * (1. - worn) + worn;
    // Knock it into shape: a flank flattened here, a corner left there, one long and
    // the next one square.
    float bearing_ = atan(d.y,d.x), sides = 4. + floor(2.99 * r.w), turn_ = abs(fract((bearing_ + 6.28 * r.x) * sides / 6.2832) - .5) * 2.;
    vec2 shape = d * (1. + (.05 + .2 * r.y) * (.55 - turn_) + .13 * cos(2. * bearing_ + 9. * r.z) + .09 * (vnoise(d * 31. + 40. * r.xy) - .5)) * (1. - .45 * worn) + d * .45 * worn;
    vec3 stone = mix(vec3(.38,.39,.38),vec3(.72,.67,.56),r.x * r.x);
    stone = mix(mix(stone,vec3(.36,.39,.3),.5 * mossy),vec3(.56,.47,.35),.7 * worn);
    float lies = 3.14 * fract(3.7 * r.y + 1.9 * r.w);
    vec2 long_ = vec2(cos(lies),sin(lies));
    float sunk = .1 + .62 * smoothstep(.25,.9,fract(8.3 * r.w + 2.1 * r.x));
    base = pebble(base,shape,long_,R,R * (.24 + .42 * fract(5. * r.z)) * (1. - .55 * worn),stone,near,mix(max(sunk,.12 + .6 * mossy),.04,worn));
    // Some have a chip of their own lying against them.
    float small = R * (.3 + .3 * fract(7. * r.y)), turned = 6.28 * fract(9. * r.x);
    if (max(buried,worn) < .3 && fract(5. * r.w) > .4) base = pebble(base,d - (.95 * R + small) * vec2(cos(turned),sin(turned)),long_.yx,small,.55 * small,stone * 1.12,near,.1);
    if (worn < .3 && R > .1) base = pebble(base,d - (1.1 * R + .4 * small) * vec2(cos(turned + 1.1 + r.z),sin(turned + 1.1 + r.z)),long_,.55 * small,.34 * small,stone * .93,near,.3);
  }
  return base;
}

// A pocket of soil round a stem on bare stone, and the shade that belongs to it.
// A hand's width off the rock shows again. from: how near the stem it begins.
vec3 rooted(vec3 rock, float shade, float from, vec4 a, vec4 b) {
  rock = mix(rock,mix(vec3(.27,.2,.13),vec3(.45,.34,.21),b.y),.8 * smoothstep(from,from + .12,shade + .4 * (a.x - .5) + .2 * (b.x - .5)));
  return rock * (1. - .4 * smoothstep(from - .36,from + .14,shade) * vec3(1.,.9,.8));
}

// The Cairn's long spine. Pale shale lies bare along it, and what moss there is
// holds on in tongues with a thick rim. The caller lets the two run together,
// and that dries to the colour of mud. shown: how much of its shale lies here,
// from 0 in the moss to 1. Gives back how green it is.
float spineRock(inout vec3 base, vec2 p, vec2 laid, float shown, float roots, float own, vec4 wash, vec4 swipe, vec4 tooth, float close, float g) {
  float ragged = .2 * (swipe.x - .5) + .12 * (wash.w - .5) + .12 * close * (tooth.x - .5), aa = .02 + g;
  vec4 crumb = close > 0. ? vnoise4(p * 39. + 5. * swipe.zw) : vec4(.5);
  vec4 lobe = vnoise4(p * 1.43 + 71.);
  float edge = shown + ragged + .62 * (lobe.x - .5) + .34 * (vnoise(p * 4.1 + 3.) - .5) + .13 * close * (crumb.x - .5) - .62, green = 1. - washSoft(edge,0.,.05 + 1.6 * g);
  // A few crumbs of it have settled on the stone just beyond.
  green = max(green,close * washSoft(.55 * tooth.y + .3 * swipe.z + .15 * crumb.y - .9 * max(edge,0.),.6,.03 + 3. * g));
  vec4 bed = vnoise4(laid * vec2(.37,.13) + 5.);
  float iron = .6 * bed.x + .4 * wash.x + ragged, milk = .6 * bed.y + .4 * swipe.y - ragged, cool = .6 * bed.z + .4 * wash.z + ragged;
  vec3 rock = mix(vec3(.5,.495,.48),vec3(.73,.61,.48),.5 * smoothstep(.36,.62,iron) + .5 * washSoft(iron,.5,.03 + aa));
  rock = mix(rock,vec3(.86,.79,.66),.3 * smoothstep(.42,.7,milk) + .45 * washSoft(milk,.56,.02 + aa));
  rock = mix(rock,vec3(.35,.4,.44),.25 * smoothstep(.45,.7,cool) + .25 * washSoft(cool,.57,.02 + aa));
  rock *= 1. - .14 * penLine(abs(iron - .496),.008,.012 + g) - .13 * penLine(abs(cool - .566),.008,.012 + g);
  if (g < .16) rock = mapLichen(rock,p,swipe,tooth,smoothstep(.44,.66,.5 * bed.w + .5 * wash.y),close,g);
  rock = rooted(rock,roots,.62,wash,tooth);
  // Rain gathers along the moss, and the stone stays dark there.
  rock *= 1. - .3 * (1. - smoothstep(0.,.13,edge));
  vec3 cushion = mix(uMossA,uMossB,.7 * smoothstep(.3,.7,wash.y + .25 * (swipe.z - .5))) * (.74 + .3 * swipe.w);
  cushion = mix(base,cushion,.25 + .55 * smoothstep(.1,.5,shown));
  // Deep where it is wet, dry and golden on its shoulders. It swells at the rim.
  float dew = .5 * wash.x + .3 * swipe.z + .2 * tooth.w, thirst = .45 * wash.w + .35 * swipe.y + .2 * tooth.z;
  cushion *= mix(vec3(.66,.74,.72),vec3(1.),smoothstep(.36,.52,dew)) * (1. + .24 * close * (crumb.z - .5));
  cushion = mix(cushion,cushion * vec3(1.48,1.18,.72),.66 * smoothstep(.46,.62,thirst + .25 * smoothstep(-.2,0.,edge)));
  cushion *= 1. + .2 * smoothstep(-.1,-.03,edge) - .3 * smoothstep(-.025,0.,edge);
  base = mix(base,mix(rock,cushion,green),own);
  return green;
}

// On level stone what grows together stands in one bed: black soil that has blown in
// round the stems, crumbs on it, a brink where it thins out over the rock, and cushions
// of moss along that. shade: as Litter wrote it, deep at a stem and faint between two.
vec3 bedded(vec3 rock, vec2 p, float shade, vec4 a, vec4 b, float g) {
  float close = 1. - smoothstep(.012,.04,g), soft = .035 + 1.6 * g;
  vec4 c = close > 0. ? vnoise4(p * 31. + 2. * b.xy) : vec4(.5);
  float at = shade + .2 * (a.x - .5) + .13 * (b.x - .5) + .05 * close * (c.x - .5), soil = washSoft(at,.21,soft);
  vec3 earth = mix(vec3(.24,.185,.12),vec3(.43,.34,.23),washSoft(.6 * b.y + .4 * a.y,.52,.06 + g)) * (.84 + .36 * mix(.5,c.y,close));
  rock *= 1. - .2 * washSoft(at,.15,.1 + g) * vec3(.8,.9,1.);
  rock = mix(rock,earth,.88 * soil);
  rock *= 1. - .3 * penLine(abs(at - .235),.012,soft) * smoothstep(.35,.6,b.z);
  // Moss keeps to the brink, reindeer lichen just past it.
  float brim = a.z + .5 * (b.w - .5) + .14 * close * (c.z - .5), fringe = (1. - smoothstep(.05,.13,abs(at - .24))) * washSoft(brim,.5,.05 + g), pale_ = (1. - smoothstep(.02,.08,abs(at - .13))) * washSoft(a.w + .5 * (b.x - .5),.6,.05 + g);
  rock *= 1. - .3 * fringe * (1. - washSoft(brim,.56,.05 + g));
  rock = mix(rock,mix(vec3(.15,.2,.085),vec3(.4,.43,.16),smoothstep(.3,.7,.5 * b.w + .5 * mix(.5,c.w,close))),.85 * fringe);
  rock = mix(rock,vec3(.6,.62,.5) * (.7 + .5 * b.y),.6 * pale_);
  return rock * mix(vec3(1.),vec3(.55,.57,.58),smoothstep(.4,.85,shade));
}

// Round every root on a steep face the caller washes brown earth, as wide as the
// plant, and a cliff with a few shrubs on it goes all to mud. Take that off
// again, by the same sums, and lay a pocket of soil in the crack at the stem.
vec3 crevices(vec3 base, vec3 P, vec3 n, float dark, float stone, float g) {
  float own = uFromMap * max(smoothstep(1.1,1.5,P.y) * (1. - smoothstep(.8,.9,n.y)),smoothstep(.45,.7,stone)) * (1. - smoothstep(.1,.14,g));
  // Beside a trail other coats lie over it.
  if (abs(vL.z) > .99) own *= smoothstep(1.9,2.6,abs(vL.x));
  if (own <= 0.) return base;
  vec2 p = P.xz;
  float lv = vnoise(p * 2.7 + 40.), climb = smoothstep(.7,2.4,P.y) * (1. - smoothstep(.71,.955,n.y));
  float straw = .39 * smoothstep(.07,.33,dark) * smoothstep(.55,.7,lv) * (1. - smoothstep(.45,.92,dark));
  float earth = .67 * climb * smoothstep(.06,.44,dark + (lv - .46) * .084);
  vec3 rock = (base - straw * vec3(.69,.51,.23)) / (1. - straw) / mix(vec3(1.),vec3(.49,.64,.68),dark * (.73 + .27 * vnoise(p * .55 + 9.)));
  rock = max((rock - earth * vec3(.22,.147,.081) * (.82 + .41 * vnoise(p * 2.4 + 13.))) / (1. - earth),.5 * base);
  // The shade at the stem as Litter wrote it: the caller thins it on a slope.
  float shade = dark / mix(.24,1.,smoothstep(.41,.84,vColor.b));
  vec4 a = vnoise4(p * 3.1 + P.y * vec2(1.7,2.3)), b = vnoise4(p * 11. + P.y * vec2(7.3,5.9));
  float level = smoothstep(.8,.9,n.y);
  vec3 on_ = level < 1. ? rooted(rock,shade,.56,a,b) : rock;
  if (level > 0.) on_ = mix(on_,bedded(rock,p,shade,a,b,g),level);
  return mix(base,on_,own);
}

// What Litter has written for this spot into the damp channel, 0 to 255.
int soilNote(ivec2 spot) {
  ivec2 size = textureSize(tLitter,0);
  return min(spot.x,spot.y) < 0 || max(spot.x,spot.y) >= size.x ? 0 : int(255. * texelFetch(tLitter,spot,0).g + .5);
}

// A shrub on a cliff has its foot in something: a crack that runs along the face
// and opens into a ledge at the stem, with a pocket of soil and turf on it, a
// broken edge that catches the light and the dark of the overhang below. Litter
// leaves word of each of them, two to a cell.
vec3 footholds(vec3 base, vec3 P, vec3 n, float moss, float g) {
  float own = (1. - smoothstep(.86,.94,n.y)) * smoothstep(1.3,1.7,P.y) * (1. - smoothstep(.07,.11,g)) * (1. - smoothstep(.55,.9,moss));
  if (own < .02 || uFromMap < .5 || uLitter.z <= 0.) return base;
  vec2 down = n.xz / max(length(n.xz),1e-4), strike = vec2(-down.y,down.x), first = floor(MARKS * P.xz / 2.5 - .5);
  float close = 1. - smoothstep(.008,.03,g), aa = .004 + g;
  Stance s = stanceAt(P,n);
  for (int k = 0; k < 8; k++) {
    vec2 heart = markHeart(first + vec2(k >> 1 & 1,k >> 2));
    ivec2 spot = ivec2(floor(((heart - uLitter.xy) * uLitter.z + .5) * vec2(textureSize(tLitter,0)) + .04)) + ivec2(3 * (k & 1) - 3,1);
    int far = soilNote(spot);
    // A cell with no first plant has no second.
    if (far == 0) { k |= 1; continue; }
    ivec2 stem = ivec2(soilNote(spot + ivec2(1,0)),soilNote(spot + ivec2(2,0)));
    float R = float(far) / 200.;
    vec2 d = P.xz - heart - (vec2(stem) - 128.) / 70.;
    vec4 r = fract(vec4(91.7,47.3,63.1,29.9) * (R + dot(heart,vec2(.37,.71))));
    // Metres along the face and down it. No ledge is quite level.
    float u = dot(d,strike), v = dot(d,down) / max(n.y,.35) + .3 * (r.x - .5) * u, x = u / R;
    // Past the ends of the ledge there is only the crack.
    if (abs(x) > 2.4 || v > 1.7 * R || v < -R || abs(x) > 1. && abs(v) > .12 + 2. * g) continue;
    if (soilNote(spot + ivec2(0,1)) != ((far + stem.x + stem.y) & 255)) continue;
    vec4 a = vnoise4(vec2(u,v) * 4.3 + 37. * r.xy), b = vnoise4(vec2(u,v) * 15. + 53. * r.zw);
    float room = max(0.,1. - x * x), ragged = .5 * (a.x - .5) + .25 * (b.x - .5);
    float lip = R * room * (.2 + .22 * ragged) + .1 * (a.y - .5) * smoothstep(.0,.6,abs(x)) + .05 * close * (vnoise(vec2(u * 34.,3. * r.y)) - .5) * smoothstep(0.,.3,room), below = v - lip, back = -R * room * (.4 + .5 * ragged + .16 * r.y);
    // The crack thins out along the face on either side.
    float slit = .026 * (1. - smoothstep(.7,1.5 + .8 * r.z,abs(x))) * (.5 + b.y);
    vec3 rock = base;
    // Under the edge the rock is hollow, and what drips off it has stained the face.
    float hollow = R * room, deep = .05 + .09 * a.z;
    rock *= 1. - .3 * smoothstep(.0,.35,room) * smoothstep(.3,.7,a.w + .3 * (b.w - .5)) * step(0.,below) * (1. - smoothstep(.2 * R,1.5 * R,below)) * vec3(1.,.93,.86);
    rock *= 1. - .62 * smoothstep(0.,.3,room) * washSoft(below,0.,aa) * exp(-max(below,0.) / (deep + .12 * hollow)) * vec3(1.,.94,.84);
    rock *= 1. - .75 * penLine(abs(v - .1 * (a.y - .5)),slit,g) * step(.62,abs(x));
    rock += vec3(.14,.12,.085) * penLine(abs(v - .1 * (a.y - .5) + slit + .012),.007,g) * step(.62,abs(x)) * step(.012,slit) * close;
    // Soil on the ledge, and turf that has taken hold in it.
    float bed = washSoft(v - back,0.,aa + .01) * washSoft(-below,0.,aa) * step(.001,room);
    vec3 humus = mix(vec3(.16,.105,.065),vec3(.36,.25,.14),.55 * b.z + .45 * a.z) * (.7 + .6 * smoothstep(-.4 * R,.1 * R,v));
    vec3 turf = mix(uMossA,uMossB,a.w) * mix(vec3(.46,.5,.42),vec3(1.02,.88,.5),smoothstep(.3,.8,.6 * b.y + .4 * a.y + .3 * (r.w - .5)));
    humus = mix(humus,turf,.92 * smoothstep(.42,.62,.5 * a.w + .4 * b.w + .22 * r.z));
    rock = mix(rock,humus,bed);
    // The broken edge catches the light.
    rock = mix(rock,vec3(.74,.69,.6),bed * penLine(abs(below + .012),.011 * smoothstep(.45,.75,b.z),g) * .55 * smoothstep(.4,.6,a.z));
    // Darkest right at the stem.
    rock *= 1. - .6 * exp(-7. * (u * u + 1.7 * v * v) / (R * R)) * vec3(1.,.92,.84);
    base = mix(base,rock,own);
    // Grass leans out over the edge here and there.
    if (abs(x) > .95 || close < .02) continue;
    float each = .15, at = floor(u / each) + .5;
    vec4 q = fract(vec4(.618,.414,.732,.236) * (at + 9.5) + r);
    if (q.w > .62) continue;
    float reach = each * at / R, edge = R * (1. - reach * reach) * .16 - .3 * (r.x - .5) * each * at;
    vec2 e = d - strike * (each * (at + .3 * (q.x - .5))) - down * edge * max(n.y,.35);
    vec3 green = mix(uMossA,uMossB,q.y) * mix(vec3(1.),vec3(1.5,1.15,.5),smoothstep(.4,.8,r.w));
    base = tuft(base,e,s,q,vec4(.045 + .03 * q.z,min(.07 + .11 * q.x,.9 * s.climb),.0048,.7),.5 * dot(down,s.across) + .4 * (q.y - .5),own * close,green * vec3(.4,.5,.42),green * vec3(1.35,1.4,.9),vec4(.6,.45,.2,.15));
  }
  return base;
}

vec3 groundMarks(vec3 base, vec3 P, vec3 n, inout float moss, float sand,
                 float path, float footprint, float litter, float grass) {
  vec2 p = P.xz;
  float stone = clamp(1. - moss - sand,0.,1.) * (1. - path);
  // Drying Rocks runs on under the trees past its open apron. Carry
  // the same dry stone and joints over whatever is bare and level there.
  vec2 terrace = p - uDrying.xy;
  float apron = 0., level = 0., terraced = 0.;
  if (dot(terrace,terrace) < 124. * 124. && dot(uDrying.zw,uDrying.zw) > .5) {
    vec2 uv = vec2(dot(terrace, uDrying.wz * vec2(1.,-1.)), dot(terrace, uDrying.zw));
    float span = length((uv - vec2(-1.,34.)) * vec2(1.4,.71));
    apron = 1. - smoothstep(20.,34.,span);
    // The caller has already laid the clean middle. Don't draw it twice.
    if (span < 15. && litter < .02) {
      moss *= smoothstep(.08,.145,footprint);
      return base;
    }
    level = stone * smoothstep(.86,.95,n.y) * (1. - smoothstep(.07,.14,footprint)) * (1. - .8 * litter);
    terraced = 1. - smoothstep(106.,123.,length(terrace));
    level *= terraced;
    if (level > 0.) base = mix(base, dryingRocks(uv, footprint), .9 * level);
    // The caller lays a straw wash over moss at the end. None of it falls
    // on the dry stone.
    moss *= 1. - apron * (1. - smoothstep(.08,.145,footprint));
    if (apron > .99) return base;
  }
  vec3 lane = trailTurn(p);
  vec2 beach = sandward(p);
  float own = 0.; vec2 way = vec2(0.);
  if (abs(vL.z) > .99 && abs(vL.x) < 3. && relaid(p)) {
    own = smoothstep(.55,.9,moss + sand) * (1. - apron) * smoothstep(.7,.8,n.y) * (1. - smoothstep(.1,.14,footprint));
    if (own > 0.) way = liftTrail(base,P,n.y,moss,own);
    path *= 1. - own;
  }
  if (litter > .004) base = crevices(base,P,n,litter,stone * (1. - terraced),footprint);
  float sown = 0.; vec3 sward; vec4 shore;
  if (vColor.r > .2 && footprint < .1 && relaid(p) && max(moss,sand) > .5) sown = layBeach(base,moss,sand,sward,shore,P,n,beach,litter,footprint) * (1. - smoothstep(.06,.1,footprint));
  // Moss creeps up a stone only where there is moss. On bare grit the same
  // skirt took the colour of the grit, and the stone looked like a glass bead.
  // How green it is here, and whether a dry leaf hides it.
  vec2 skirt = vec2(smoothstep(-.03,.04,base.g - base.r),1. - smoothstep(.15,.24,base.b / max(base.r,.001)));
  if (vSoil.r > .2) base = dryLeaves(base,p,footprint,moss,path,litter,lane.xy);
  // By a marsh the beach is silt, not dune: grey-brown, dark and wet in the low spots.
  if (sand > .02 && dot(uTrout.zw,uTrout.zw) > .5) {
    float silt = sand * (1. - smoothstep(90.,118.,length(p - uTrout.xy))) * (1. - path);
    if (silt > .02) {
      vec4 lie = vnoise4(p * vec2(.47,.55) + 13.), rip = vnoise4(p * 2.9 + 1.4 * lie.xy);
      float pool = .62 * lie.x + .28 * rip.x + .1 * lie.w, damp = washSoft(pool,.47,.05 + 2. * footprint), wet = washSoft(pool,.6,.025 + 2. * footprint);
      base *= mix(vec3(1.),mix(vec3(.93,.92,.93),vec3(.69,.7,.735),damp),silt);
      base = mix(base,base * vec3(.7,.79,.9) + vec3(.03,.045,.056),silt * wet);
      base *= 1. - .16 * silt * penLine(abs(pool - .595),.008,.01 + footprint);
    }
  }
  // Use a shallow bias here. A steeper projection runs parallel to
  // the rock on some banks and stretches the flecks into long stripes.
  vec2 face = p + P.y * vec2(.073,.122);
  float g = max(.0001,footprint) * (1. + .7 * (1. - smoothstep(.36,.91,n.y)));
  float nearWash = 1. - smoothstep(.048,.15,g);
  vec4 wash = vnoise4(face * 1.38 + 81.);
  vec2 rake = mat2(.96,.28,-.28,.96) * face + .2 * wash.xy;
  vec4 swipe = vnoise4(rake * vec2(2.3,6.1));
  vec4 tooth = vnoise4(mat2(.8, .6, -.6, .8) * (face * 13. + wash.xy) + 29.);
  float fine = 1. - smoothstep(.022,.061,g);
  float pigment = .49 * wash.z + .51 * swipe.x + .17 * fine * (tooth.w - .5);
  float broken = washSoft(pigment,.58,.063 + 3.4*g);
  float gap = smoothstep(.31,.65,wash.w);
  base *= 1. + nearWash * (.28 * (pigment - .5) + .15 * (broken - .5) * gap);

  // Frost lifts the skin of any level stone, here as on Drying Rocks. The
  // Cairn's long spine shows through its moss: go by the colour there.
  vec2 cairn = p - uCairn.xy;
  float spine = 0., crest = 0., grassy = 9.;
  if (dot(cairn,cairn) < 81. * 81. && dot(uCairn.zw,uCairn.zw) > .5) {
    vec2 uv = vec2(dot(cairn,uCairn.wz * vec2(1.,-1.)),dot(cairn,uCairn.zw));
    crest = (1. - smoothstep(17.,31.,length((uv - vec2(0.,24.)) * vec2(1.,.71)))) * smoothstep(.25,.6,P.y);
    if (crest > 0.) {
      // The caller marks where its sheets of shale end with a wide soft line,
      // like a smear of soot. Take it off again, by the same sums.
      float stray = vnoise(p * .55 + 9.), worn = vnoise(p * .7 + 70.);
      vec2 laid = vec2(uv.x + .39 * stray + .54 * sin(uv.y * .23),uv.y);
      vec4 sheets = vnoise4(laid * vec2(.54,.113)), flakes = vnoise4(laid * vec2(1.46,.42) + .51 * sheets.xy);
      float exposure = .41 * sheets.y + .37 * sheets.w + .22 * flakes.b, smear = .39 * penLine(abs(exposure - .46),.012,.012 + .51 * footprint) * smoothstep(.21,.68,flakes.g);
      float shown = max(.81 * smoothstep(.24,.54,.57 * stray + .22 * worn + .21 * vnoise(p * 1.3 + 51.)),smoothstep(.33,.74,exposure + .17 * worn));
      shown *= (1. - smoothstep(19.,34.,length((uv - vec2(0.,24.)) * vec2(1.,.71)))) * smoothstep(.04,.47,P.y);
      base /= 1. - smear * shown * (1. - .9 * litter);
      // The mesh has a crease here and there. Fray it, or it is a ruled line, and
      // go by the moss that the map would have, which knows of no crease.
      float relaid_ = crest * (1. - smoothstep(.1,.145,footprint)) * smoothstep(.66,.8,n.y + .3 * (wash.w - .5) + .16 * (swipe.x - .5));
      if (relaid_ > 0.) {
        float soft = clamp((vColor.b - uMoss.x + .42 * (fbm(p * .33 + 20.) - .5) + min(.13,.03 * (P.y - 1.6)) + uMoss.z) / .3 + .5,0.,1.);
        float stony = max(shown,1. - max(moss,soft * uFromMap)), green = spineRock(base,p,laid,stony,litter,relaid_,wash,swipe,tooth,fine,g);
        spine = relaid_ * (1. - green);
        float was_ = moss;
        moss = mix(moss,green,relaid_);
        // Its grass leans out over the stone. Go by the broad lie of the moss, or
        // the edge of each small island would cut the blades off.
        grassy = mix(was_,1. - smoothstep(.52,.9,stony + .5 * (vnoise4(p * 1.43 + 71.).x - .5)),relaid_);
      }
    }
  }
  float bare = max(stone,spine) * smoothstep(.8,.93,n.y) * (1. - smoothstep(.02,.05,g)) * (1. - litter) * (1. - max(apron,level));
  if (bare > .02) {
    // A pale wash that dries with an edge, and bristle marks over it.
    vec2 q = mat2(.94,.34,-.34,.94) * p, noon = -vec2(uShadeMatrix[0].z,uShadeMatrix[2].z);
    vec4 pool = vnoise4(q * vec2(.9,.52) + .3 * wash.xy + 11.);
    float tide = pool.x + .14 * (tooth.x - .5), close = 1. - smoothstep(.012,.04,g);
    vec3 face = base * mix(vec3(.93,.95,.98),vec3(1.16,1.1,1.),washSoft(tide,.5,.02 + g));
    face *= 1. - .13 * penLine(abs(tide - .495),.006,.01 + g);
    if (close > 0.) face = bristles(face,q.yx,1.2 * (pool.xz - .5) + .2 * (tooth.xw - .5),swipe,tooth,vec2(close * smoothstep(.24,.46,pool.z),smoothstep(.32,.56,pool.w)),g);
    if (spine > .02) face = weathered(iceWorn(face,q.yx + 5.3,noon.yx / max(length(noon),1e-5),.75 * spine,wash,swipe,tooth,g),p,noon / max(length(noon),1e-5),.8 * spine,wash,swipe,tooth,g);
    face = frostCracks(face,p + .07 * (tooth.xy - .5),noon / max(length(noon),1e-5),2.6,.6,.013,g,tooth);
    base = mix(base,face,bare);
  }

  // Moss grows over old stumps and tussocks. The light rolls over each
  // swell and the hollows go cool. Keep it one quiet green: the plants
  // carry the pattern. The bog at Trout Dam rolls the most, and the bare
  // stone of Drying Rocks not at all.
  float turf = moss * (1. - path) * (1. - apron) * nearWash * smoothstep(.72,.93,n.y);
  if (turf > .01) {
    vec2 marsh = p - uTrout.xy;
    float bog = step(.5,dot(uTrout.zw,uTrout.zw)) * (1. - smoothstep(94.,124.,length(marsh)));
    vec2 sun = normalize(uLightDir.xz + vec2(.0001)) * .22;
    vec2 mound = p * .63 + .2 * wash.xz;
    vec4 near = vnoise4(mound + sun), far = vnoise4(mound - sun);
    float ragged = .1 * (swipe.y - .5) + .08 * fine * (tooth.x - .5);
    float swell = .35 * (near.x + far.x) + .15 * (near.z + far.z) + ragged;
    // Brown and green run together into mud round the trout pond. Lay a clean
    // lawn over it: moss and straw in shapes some metres across, a deeper
    // green where it dips, each with the edge of a dried wash.
    if (bog > 0.) {
      vec2 bank = vec2(dot(marsh,uTrout.wz * vec2(1.,-1.)),dot(marsh,uTrout.zw));
      float pond = min(length((bank - vec2(52.,53.)) * vec2(1.,.83)) - 10.,length((bank - vec2(44.,34.)) * vec2(1.,.68)) - 6.);
      float brown = smoothstep(.88,1.1,base.r / max(base.g,.001));
      // Off the bank only what has really gone brown is painted over.
      float mud = .85 * bog * turf * max((1. - smoothstep(3.,9.,pond)) * (.8 + .2 * brown),brown);
      if (mud > .02) {
        vec4 lie = vnoise4(p * .19 + .24 * wash.xy + 9.);
        float dip = .75 * lie.x + .25 * swell + .4 * ragged;
        vec3 lawn = mix(vec3(.135,.225,.1),vec3(.215,.245,.098),smoothstep(.42,.68,lie.z + .5 * ragged));
        lawn = mix(lawn,vec3(.082,.155,.096),.85 - .85 * smoothstep(.3,.5,dip));
        lawn *= .84 + .32 * swipe.x;
        base = mix(base,lawn,mud);
      }
    }
    float amount = turf * mix(.34,.72,bog);
    float slope = clamp(1.1 * (far.x - near.x) + .4 * (far.z - near.z),-.2,.22);
    base *= 1. + amount * slope * vec3(1.,.95,.76);
    // Soft washes that run into each other. A hard edge here reads as
    // camouflage from walking height.
    float crown = smoothstep(.52,.7,swell), pit = 1. - smoothstep(.3,.46,swell);
    base = mix(base, base * vec3(1.16,1.13,.84) + vec3(.012,.013,.0), amount * crown * (.5 + .4 * wash.y));
    base *= 1. - amount * pit * vec3(.24,.18,.15);
    // Open moss: deep and cool where it is wet, dry and golden on its shoulders,
    // with a nap that a small brush has picked out.
    {
      vec4 crumb = fine > 0. ? vnoise4(p * 39. + 5. * swipe.zw) : vec4(.5);
      float dew = .5 * wash.x + .3 * swipe.z + .2 * tooth.w, thirst = .45 * wash.w + .35 * swipe.y + .2 * tooth.z;
      vec3 nap = base * mix(vec3(.7,.77,.75),vec3(1.),smoothstep(.36,.52,dew)) * (1. + .3 * fine * (crumb.z - .5));
      nap = mix(nap,nap * vec3(1.4,1.18,.74),.66 * smoothstep(.46,.62,thirst) * smoothstep(-.03,.04,base.g - base.r));
      base = mix(base,nap,(.55 - .2 * bog) * turf);
    }
    // Sphagnum warms to old rose on a few of the driest cushions.
    float red = bog * turf * smoothstep(.6,.76,.6 * wash.w + .28 * swell + .12 * swipe.z);
    base = mix(base, vec3(.12,.05,.035) + .72 * base * vec3(1.22,.86,.74), .5 * red);
  }

  // The caller ends with a thin wash of straw over all moss, and that would lie
  // like mist over the blades. Lay it here, under them, and take it off there.
  float early = 1. - smoothstep(.1,.145,footprint);
  // The bog lay under that mist and was painted dark to match.
  float wide = step(.5,dot(uTrout.zw,uTrout.zw)) * (1. - smoothstep(94.,124.,length(p - uTrout.xy)));
  base *= 1. + .24 * wide * turf * early * vec3(1.,.97,.8);
  if (moss * early > .02) {
    float swath = fbm(p * vec2(.17,.31)) + .13 * vnoise(p * .55 + 9.) + .05 * (swipe.y - .5);
    base = mix(base,vec3(.5,.44,.2),.46 * (1. - uDark) * early * moss * (1. - path) * smoothstep(.69,.78,swath));
  }

  vec2 brink = p - uTrout.xy;
  vec3 dry_ = base;
  if (dot(brink,brink) < 8100. && dot(uTrout.zw,uTrout.zw) > .5 && footprint < .15) {
    vec2 nest = (p - uLitter.xy) * uLitter.z;
    vec2 bank = vec2(dot(brink,uTrout.wz * vec2(1.,-1.)),dot(brink,uTrout.zw));
    // The damp channel tells how far the pond is, but only round the pond.
    float outside = min(length((bank - vec2(52.,53.)) * vec2(1.,.83)) - 10.,length((bank - vec2(44.,34.)) * vec2(1.,.68)) - 6.);
    if (outside < 5. && max(abs(nest.x),abs(nest.y)) < .49) {
      float wet = textureLod(tLitter,nest + .5,0.).g;
      if (wet > .01) wades = 1.;
      if (wet > .01) base = mix(base,pondside(base,p,2.4 * (1. - wet),footprint),(1. - smoothstep(.09,.15,footprint)) * smoothstep(.7,.85,n.y) * (1. - smoothstep(3.4,5.,outside)));
    }
  }

  // Pressed earth, dragged into streaks along the track and into the
  // banks of roots. Leave the actual trail silhouette to the broad wash.
  float tread = path * (1. - sand);
  // Along its sides, not where it runs out on the sand.
  // Earth is kicked out over the grass for a few strides, and then there is none.
  float margin = 4. * path * (1. - path) * (1. - sand) * (.16 + .84 * smoothstep(.4,.64,vnoise(p * .57 + 47.)));
  float drift = smoothstep(.41,.68,wash.y * .72 + swipe.z * .28);
  // Pressed earth outside the moss: on stone and sand the caller's own ribbon stays.
  float soil = clamp(.74 * margin + .38 * tread + .65 * litter,0.,1.);
  base = mix(base,base * vec3(1.09,.79,.62),nearWash * soil * (.24 + .76 * drift));
  vec3 lawn = base;
  vec4 lay = vec4(-9.,0.,0.,0.);
  // Feet scatter on a beach, and the trail is lost in the sand.
  own *= 1. - smoothstep(.1,.8,sand + .7 * (wash.y - .5) + .3 * (tooth.z - .5));
  if (own > 0.) {
    lay = raggedEdge(p,treadWidth(way) - abs(way.x),-sign(way.x) * lane.xy,footprint,P,n);
    base = mix(base,layTrail(base,p,way.x,lay,lane.xy,footprint),own);
    base = cobbles(base,p,lane.xy,footprint,own);
    tread = max(tread,own * lay.y);
    margin = max(margin,own * (1. - smoothstep(.1,.55,abs(lay.x))) * (.2 + .8 * smoothstep(.4,.64,vnoise(p * .57 + 47.))));
    soil = max(soil,.6 * margin);
  }
  if (ledgeLoad.x > 0.) base = treadLedges(base,p,P.y,ledgeLie.x,ledgeLoad.x,ledgeLoad.y,mix(ledgeLoad.z,.78 - lay.x,own),ledgeLie.y,ledgeLie.z,ledgeLoad.w,path);
  if (sand > .02) {
    // Small ripples on wet sand. The granite has its own joints.
    float seam = .46*swipe.y + .54*wash.x + fine * .095*(tooth.z - .5) - .46;
    float edge = penLine(abs(seam),.032,3.5*g);
    float glint = penLine(abs(seam - .062),.026,3.5*g);
    float wet = 1. - smoothstep(.09,.38,P.y);
    base *= 1. + nearWash * gap * .098*sand * (.38*glint - .41*edge);
    base = mix(base,base * vec3(.59,.76,.82),sand*wet*nearWash*broken*.21);
    base += vec3(.032,.035,.022) * wet*sand*glint*fine * smoothstep(.44,.68,swipe.w);
  }
  if (sand > .01 && g < .048) {
    // Granulation collects in shallow beds, with a few bright
    // grains of quartz against finer, darker mineral dust.
    float pile = smoothstep(.32,.63,.43 * swipe.y + .57 * wash.z);
    vec4 coarse = vnoise4(p * vec2(25.,33.) + 2.3 * swipe.zw);
    vec4 dust = vnoise4(p * 114.);
    float mica = smoothstep(.71,.93,coarse.r) * (.29 + .71 * pile);
    float grains = (.35 * (dust.w - .5) + .23 * (dust.g - .5)) * crowd(85. * g);
    float grains2 = (.19 * (coarse.w - .5) - .21 * smoothstep(.62,.84,coarse.x)) * crowd(27. * g);
    base *= 1. + sand * (grains + grains2 + .093 * (pile - .5));
    base += vec3(.24,.19,.14) * sand * mica * crowd(g * 26.);
  }
  if (fine > 0.) {
    // The high values of the litter wash follow each real shrub's
    // runners on the banks. Pick out the exposed sections in old sienna.
    float root = smoothstep(.14,.62,litter) * (1. - smoothstep(.77,.944,n.y))
      * (1. - tread) * (1. - sand) * fine;
    if (root > 0.) {
      // Knuckled, thinner the further it is from its plant, and under the soil for a stride.
      float run = dot(p,vec2(.83,.58)) + .86 * wash.w + .11 * (swipe.x - .5) + .05 * (tooth.x - .5);
      float bend = fract(run + .5) - .5;
      float width = .004 + 1.4 * g;
      float fork = bend + .46 * (wash.x - .45);
      float above = smoothstep(.36,.54,.6 * swipe.w + .4 * wash.z), side = smoothstep(.42,.6,.6 * swipe.y + .4 * wash.x);
      float radius = (.006 + .042 * smoothstep(.2,.95,litter)) * (.72 + .56 * tooth.y);
      float stout = radius * above, thin = .55 * radius * side;
      float ridge = max(above * penLine(abs(bend),stout,width),side * penLine(abs(fork),thin,width));
      float rim = above * penLine(abs(bend - .45 * stout),.25 * stout,width);
      float shade = max(above * penLine(abs(bend + stout),1.2 * stout,width),side * penLine(abs(fork + thin),1.2 * thin,width));
      vec3 bark = mix(vec3(.13,.07,.042),vec3(.45,.29,.15),.6 * wash.w + .4 * tooth.z);
      base *= 1. - .51 * shade * root;
      base = mix(base,bark,ridge * root * .82);
      base += vec3(.22,.18,.1) * root * rim;
    }
    float leafy = moss * (1. - tread);
    // Windrows build beside a root or on the shoulder of a path. Keep
    // ochre leaves off open sand and exposed stone.
    // On a beach they lie in drifts, half of them broken small, with clean sand between.
    float gravel = sand > .02 ? smoothstep(.47,.64,.66 * vnoise(p * .58 + 63.) + .34 * vnoise(p * 2.3 + 5.)) : 0.;
    float amount = mix(.10 + .27*drift + .33*soil - .18*stone,.58 * gravel - .06,sand);
    if (sand > .02) base = gritBed(base,p,g,sand * (.44 * gravel * gravel * smoothstep(.3,.62,.5 * swipe.x + .5 * tooth.y) + .025));
    // Brown ground under plants and in the gaps of a lawn is soil, not a stain.
    float browned = smoothstep(.005,.05,base.r - base.g) * (1. - sand) * (1. - path) * (1. - stone) * (1. - smoothstep(0.,.3,max(tread,margin))) * smoothstep(.7,.85,n.y);
    if (browned > .02) base = openSoil(base,p,g,browned);
    amount += leafy * (.43 * smoothstep(.53,.82,swipe.y) - .091);
    // Stones work up through the tread in clusters, with clean earth between.
    amount -= .42 * tread * (1. - smoothstep(.36,.56,.7 * wash.z + .3 * swipe.x));
    amount += .5 * wrack;
    base = groundScatter(base,p,g,amount,max(leafy,.8 * spine));
    // Small groups of pine needles above a few strokes of darker peat.
    float accents = fine * smoothstep(.27,.59,swipe.z);
    base = fallenNeedles(base,p,g,accents * (.48 + .28*litter) * (1. - sand) + .4 * fine * wrack);
    // Let the brush drag through fine soil. Leave pinholes of the
    // paper colour in a stroke and small gaps where it skips the grain.
    vec2 grain = mat2(.6, .8, -.8, .6) * (face + .017 * swipe.wy);
    float close = 1. - smoothstep(.005,.019,g);
    vec4 fibre = vec4(.5);
    // Not on the tread: boots have pressed that smooth.
    float soilBrush = (1. - .86 * stone) * (1. - smoothstep(0.,.8,tread)) * (1. - .75 * leafy);
    if (close > .0 && soilBrush > 0.) {
      vec4 cut = vnoise4(grain * vec2(30.,62.) + 74.);
      vec4 scuff = vnoise4(grain.yx * vec2(26.,77.) - 39.);
      fibre = mix(cut,scuff,smoothstep(.23,.66,swipe.z));
    }
    // A few strides off the strokes run together into flecks, and flecks read
    // as camouflage. Let them sink into the wash there.
    float calm = mix(.26,.8,close), grit = mix(tooth.x, fibre.x, .54 * close);
    float ink = calm * smoothstep(.62,.86,grit) * (.21 + .09 * close);
    float dry = calm * smoothstep(.65,.86,mix(tooth.y, fibre.y, .59 * close));
    // On a bare slab the small mineral grains already carry the
    // texture. Save most of the parallel brush marks for soil.
    base *= 1. - soilBrush * accents * ink;
    base += vec3(.16,.134,.077) * fine * dry * (.31 + .69*broken) * soilBrush;
    base *= 1. + soilBrush * close * (.139 + .17 * drift) * (fibre.z - .5);
  }
  if (vSoil.g > 0.) base = fieldStones(base,P,g,moss,smoothstep(0.,.1,crest),(1. - smoothstep(.1,.5,apron)) * (1. - .5 * smoothstep(0.,.3,crest)) * smoothstep(.8,.88,n.y),path,litter,lane.xy,beach,skirt);
  base = mossCushions(base,P,n,moss);
  base = footholds(base,P,n,moss,g);
  // Last, over the leaves and with little else still in hand.
  // Thickest along the brink of a trail, where no boot comes down.
  float lush = (grassy < 8. ? grassy : moss) * (1. - path) * (1. - apron) * smoothstep(.58,.78,n.y) * (1. - smoothstep(.115,.148,footprint));
  // It stands thickest along the foot of a rock, where the rain runs off.
  float hem = 4. * moss * (1. - moss) * (1. - sand) * (1. - crest) * step(.02,lush);
  lush = max(lush,.8 * smoothstep(.12,.4,hem) * lush / max(moss,.1));
  // Sedge is at home in the bog. There is more of it, and it stands wider spread.
  float fen = step(.5,dot(uTrout.zw,uTrout.zw)) * (1. - smoothstep(70.,110.,length(brink)));
  vec4 brow = own > 0. ? vec4(lane.xy,way.x,treadWidth(way)) : vec4(0.,0.,9.,0.);
  if (lush > .1) base = meadow(base,wades > 0. ? dry_ : base,P,n,lush * max(own,1. - smoothstep(.05,.4,max(tread,margin))),wash.y + 1.1 * hem + .4 * fen + .8 * crest,fen,litter,brow);
  if (turf > .1) base = shortSedge(base,P,n,turf,litter + .6 * margin + .42 * fen,beach,brow);
  if (sown > 0.) base = turfFringe(base,mix(base,sward,sand),P,n,shore,abs(vL.z) > .99 ? vec4(lane.xy,vL.x,.7) : vec4(0.,0.,9.,0.),sown);
  moss *= 1. - early;
  return own > 0. ? turfFringe(base,lawn,P,n,brow,vec4(0.,0.,9.,0.),own) : base;
}
`;
