import { rng } from '../../look/b2/geo.js';
import { inkMaterial, landmarkBoughMaterial } from '../../look/b2/palette.js';
import { OLD_PINES, brushOn, bunch, needlePad, ownInk, paintBoughs } from '../../look/art/boughs.ts';
import type { NeedlePad } from '../../look/art/boughs.ts';
import { CatmullRomCurve3, Color, Vector3 } from 'three';
import { siteOf } from '../../look/world/kit.ts';
import { nearGroundAt } from '../../look/ground.ts';
import { Pen, type P, K, THIN, nextId, add, polar, seq, sin, cos, half, tau, sides, ink, cream, hemp, bark, leaf } from './kit.ts';

// Both the painted studies and the beta use these same three drawings.
export function woodInk(draw?: (b: Pen) => void) {
  if (draw !== leaning && draw !== struck && draw !== blaze) return inkMaterial;
  landmarkBoughMaterial.uniforms.tBoughs.value ??= paintBoughs();
  return landmarkBoughMaterial;
}

const rock='#827e7c', char='#393437', ash='#5a5050';
const zero:P=[0,0,0];
const mix=(a:P,b:P,t:number):P=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
function limb(b:Pen,points:P[],r:number,c=bark,end=.014) {
  const id=nextId();
  const width=(i:number)=>r+(end-r)*i/(points.length-1);
  for(let i=1;i<points.length;i++) b.beam(points[i-1],points[i],width(i-1),c,{r2:width(i),id,kind:K.BARK},7);
}
function stone(b:Pen,p:P,r:number,c=rock) {
  b.oval(p,[r,.46*r,.77*r],c,[.06,b.rand()*5,.13],undefined,K.STONE,7);
  if(r>.5)b.oval(add(p,-.12*r,.38*r),[.63*r,.12*r,.41*r],'#99964f',[0,.3,.02],THIN,K.LEAF,7);
}
function roots(b:Pen,p:P,r:number,c=bark){
  for(let i=0;i<9;i++) {
    const a=i*tau/9+.3*b.rand(),q=polar(p,2.1*r,a,.59*r),tip=polar(p,r*(3.2+b.rand()*2),a+.44,-.05);
    limb(b,[add(p,0,1.54*r),q,tip],r*.6,c,.05);
    limb(b,[q,polar(p,3.7*r,a-.29,.11)],r*.23,c);
    if(i%2===0)stone(b,polar(p,r*3.36,a-.52),r*(.5+b.rand()));
  }
}

// A boulder at the foot of an old pine: a low, uneven dome, pale where it takes the light and dark where it beds into the
// soil, with moss that has crept over its crown. It lies as large as the smooth stone the rules measured, on the same dice.
const lichen = ['#8d9150', '#7b8147', '#9b9c58'];
function boulder(b: Pen, p: P, r: number, c = rock) {
  const turn = b.rand()*5, n = 13, m = 6, key = Math.round(turn*997), first = b.c.length, id = nextId();
  b.rand();
  if (r > .5) b.rand();
  const dice = b.rand;
  b.rand = rng(key + 1);
  const node = (i: number, j: number): P => {
    const a = tau*(j%n)/n, tilt = i === m ? half : -.42 + (half + .42)*i/m;
    const lump = 1 + .055*sin(a*2 + key) + .05*sin(a*5 + key*2.3)*cos(tilt);
    const x = r*lump*cos(tilt)*cos(a), z = .77*r*lump*cos(tilt)*sin(a), out = x*cos(turn) + z*sin(turn), back = z*cos(turn) - x*sin(turn);
    const dome = .46*r*(sin(tilt) + .05*sin(a*3 + key + i)*cos(tilt)) + .13*x - .06*back;
    return add(p, out, Math.max(dome, cushion(out/r, back/r)*r), back);
  };
  // The moss is a low cushion of its own, off to one side of the crown.
  const cushion = (x: number, z: number) => {
    const u = ((x + .12)*cos(.3) - z*sin(.3))/.66, v = ((x + .12)*sin(.3) + z*cos(.3))/.42, rim = 1 - u*u - v*v;
    return r > .5 && rim > 0 ? .34 + .16*Math.sqrt(rim) : -1;
  };
  // Each corner has its wash: dusky where the stone beds into the soil, pale where it takes the light, and moss that thins out
  // over the shoulder of its cushion.
  const points = seq(m + 1, i => seq(n + 1, j => vec(node(i, j)))), green = new Color(), dusk = new Color('#3c3837'), pale = new Color('#c4bba6');
  const pigment = points.map((ring, i) => ring.map(({x, y, z}, j) => {
    const tone = new Color(c).lerp(dusk, .62 - .62*ease(0, 3, i)).lerp(pale, .3*ease(2, 5, i) + .14*chip(j%n, key + i));
    const cover = ease(-.16, .1, cushion((x - p[0])/r, (z - p[2])/r) - (y - p[1])/r + .09*(chip(i, j%n + key) - .5));
    return tone.lerp(green.set(lichen[Math.floor(3*chip(i, j%n + key*3))]), .92*cover);
  }));
  b.grid(points, () => c, () => id, {kind: K.STONE});
  let at = first;
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) {
    pigment[i + x][j + y].toArray(b.c, at);
    at += 3;
  }
  b.rand = dice;
}

// The three standing pines share one stem. Everything that grows from it asks the
// stem where its skin is, so a limb starts in the bark and never in mid air.
interface Stem {
  id: number;
  height: number;
  at: (t: number) => P;
  radius: (t: number) => number;
  bark: (t: number, a: number) => string;
  /** The point of the bark at this share of the height and this bearing, or a little way off it. */
  skin: (t: number, a: number, lift?: number) => P;
}
const vec = (p: P) => new Vector3(...p);
const ease = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from)/(to - from)));
  return t*t*(3 - 2*t);
};
// A fixed roll for a plate of bark. It never draws from the layout's random stream.
const chip = (i: number, j: number) => {
  const v = sin(i*12.9898 + j*78.233)*43758.5453;
  return v - Math.floor(v);
};

// Deep umber plates at the foot, russet up the bole and thin cinnamon bark near the top. Each
// face of the trunk keeps its own value all the way up, so the hue turns slowly and no plate
// reads as a patch.
const umberBark = ['#6d4735', '#553528', '#80543d', '#603d2e'];
const roseBark = ['#87523a', '#6b402f', '#9c6040', '#784932'];
const cinnamon = ['#a9633a', '#8a4f2f', '#bd7543', '#985733'];
// Dead limbs weather to a warm silver.
const deadBark = ['#8a7462', '#69564a', '#a08a72', '#5c4a40'];
const wash = (a: string, b: string, t: number) => '#' + new Color(a).lerp(new Color(b), t).getHexString();
// Each wash of bark runs into the next one up the stem. Laid down cell by cell, as a grid does it, bark lies there in
// squares. The seams between two faces stay crisp.
function bleed(b: Pen, first: number, rows: number, faces: number, paint: (i: number, j: number) => string) {
  const pigment = seq(rows, i => seq(faces, j => new Color(paint(i, j))));
  let at = first;
  for (let i = 0; i < rows; i++) for (let j = 0; j < faces; j++) for (const step of [-1, 1, -1, 1, 1, -1]) {
    const next = pigment[Math.min(rows - 1, Math.max(0, i + step))][j];
    pigment[i][j].clone().lerp(next, .5).toArray(b.c, at);
    at += 3;
  }
}
const livingBark = (t: number, _a: number, roll: number) => {
  const warm = ease(.04, .56, t + .07*(roll - .5)), k = Math.floor(roll*97)%4;
  return warm < .5 ? wash(umberBark[k], roseBark[k], warm*2) : wash(roseBark[k], cinnamon[k], warm*2 - 1);
};

type Bark = (t: number, a: number, roll: number) => string;
// The pen's own typings keep two things to themselves: which way each corner faces, and the dice behind a piece's seed.
type OpenPen = Pen & {n: number[]; seedRand: () => number};
// What a root or a fork grows out of: how near a point lies to its bark (1 on it and under it, 0 a stem's width out), and which
// way that bark faces there.
type Wood = (p: Vector3, out: Vector3) => number;
const beside = (path: CatmullRomCurve3, width: (t: number) => number): Wood => {
  const line = seq(33, i => path.getPoint(i/32));
  return (p, out) => {
    let least = Infinity, at = 0;
    line.forEach((q, i) => { const d = q.distanceTo(p); if (d < least) { least = d; at = i; } });
    out.subVectors(p, line[at]).normalize();
    return 1 - ease(width(at/32), 2.1*width(at/32), least);
  };
};
// One root: a ridge of living wood, higher than wide where it leaves the stem and low and broad further out. Its crest wanders
// from side to side. It takes the light of the wood it grows from where the two meet, so no edge shows there, and it starts
// thin inside that wood, so no cut end shows either. `soil` is the ground it runs over. It sinks into that at a slant and
// narrows as it goes.
type Soil = (x: number, z: number) => number;
type Skin = (p: Vector3) => string;
function root(pen: Pen, points: P[], girth: number[], id: number, paint: (along: number, roll: number) => string, m: number, steps: number, from: Wood, key: number, soil: Soil, skin?: Skin): Wood {
  const b = pen as OpenPen;
  const path = new CatmullRomCurve3(points.map(vec)), spans = points.length - 1, n = spans*steps + 1, first = b.c.length, length = path.getLength();
  const width = (t: number) => { const k = Math.min(spans - 1e-6, t*spans), at = Math.floor(k); return girth[at] + (girth[at + 1] - girth[at])*ease(0, 1, k - at); };
  // The last two rings lie close together: the end is round.
  const rows = [...seq(n - 1, i => i/(n - 1)), 1 - 1.1*girth[spans]/length, 1];
  const rings = rows.map((t, i) => {
    // `u` runs to 1 at the fourth stretch, where the root is down on the soil. `s` counts quarters of a stretch.
    const s = t*spans*4, u = Math.min(1, s/16), w = width(t)*(1 + .1*sin(s*1.9 + key*2.3)*ease(.1, .4, u)*(1 - u))*(i < n ? 1 : .42), tall = 1.3 - .42*ease(0, .55, u) - .2*ease(.8, 1, u);
    const p = path.getPoint(t), along = path.getTangent(t), side = along.clone().cross(new Vector3(0, 1, 0)).normalize(), top = side.clone().cross(along);
    p.addScaledVector(side, .32*w*sin(s*.83 + key)*ease(.25, .6, u));
    return seq(m + 1, j => {
      const q = tau*(j%m)/m, crest = .35*sin(s*.6 + key*1.7), fold = 1 + .1*cos(q - crest) + .07*cos(3*(q - crest)) + .05*sin(5*q + s*.7 + key);
      return p.clone().addScaledVector(top, w*tall*fold*cos(q)).addScaledVector(side, -w*fold*sin(q));
    });
  });
  // Damp and dusky underneath and along the soil, dry on the crest.
  const out = new Vector3(), face = new Vector3();
  const clear = rings.map(ring => ring.map(({x, y, z}) => y - soil(x, z)));
  const shade = new Color('#241a1d'), earth = new Color('#35491f'), dug = new Color('#3a2d20'), pigment = seq(n + 1, i => seq(m, j => {
    const lit = cos(tau*j/m), roll = chip(Math.floor(i/5) + key*7, Math.floor(j/3)), low = 1 - ease(-.02, .17, clear[i][j]);
    const tone = new Color(paint(rows[i], roll)).lerp(shade, .24 - .24*lit + .16*low).lerp(earth.clone().lerp(dug, ease(.01, .05, -clear[i][j])), .82*low*low);
    // High on the stem it wears the stem's own plates, so nobody sees where it begins.
    return skin ? tone.lerp(new Color(skin(rings[i][j])), ease(.35, 1, from(rings[i][j], out))*(1 - ease(.06, .34, rows[i]))) : tone;
  }));
  // Along the soil the pen lets go of its flanks. A black line there would lay the root on the ground like a claw.
  const buried = (i: number, j: number) => (i > .8*n || cos(tau*(j + .5)/m) < .5) && Math.min(clear[i][j], clear[i][j + 1], clear[i + 1][j], clear[i + 1][j + 1]) < .06;
  b.grid(rings, () => bark, (i, j) => buried(i, j) ? THIN : id, {kind: K.BARK, tex: (i, j) => [rows[i]*length*.6, j*tau/m*girth[1]*.8, 0, key*.137%1]});
  let at = first;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) {
    pigment[i + x][(j + y)%m].toArray(b.c, at);
    // The first and the last side of a ring share their corners, and so their light.
    const near = from(rings[i + x][j + y], out);
    face.fromArray(b.n, at).lerp(out, .85*near).normalize().toArray(b.n, at);
    at += 3;
  }
  return beside(path, width);
}
// The old pines stand on roots that leave the stem in its own bark and run out under the soil in one sweep. They keep to the
// line of the roots the rules know (`LANDMARK_FOOTPRINTS`), and to their dice, so every stone lies where it lay. Further out
// they lie lower than a shin and follow the ground of the place where the tree stands.
// Those named in `low` leave the stem nearer the ground, clear of what is cut into the bark above them. `lie` says how much
// higher or lower a root lies half way out, where the rules measure it.
// How heavy each root is. Three or four of them carry the tree and fork on their way, the slight ones between them run out sooner.
// The rules hold the outline of these feet at the height of a shin (`LANDMARK_FOOTPRINTS`): any other weights would have to fit it too.
const HEFT = {
  leaning_pine: [1.1, .96, 1.42, .9, .94, 1.6, 1, .6, 1.27],
  blaze: [.75, 1.36, .85, .9, 1.5, .6, 1.26, .65, 1.15],
  struck_pine: [1.23, .81, .9, 1.55, .78, 1, 1.29, .65, .95],
};
function pineRoots(b: Pen, r: number, id: number, paint: Bark, stem: (t: number) => P, place: 'blaze' | 'leaning_pine' | 'struck_pine', lie: Record<number, number>, low: readonly number[] = []) {
  const bole = beside(new CatmullRomCurve3(seq(9, i => vec(stem(i*.02)))), t => r*(1 - .12*t + .39*(1 - .16*t)**15));
  const plates = plated(paint), skin: Skin = ({x, y, z}) => { const t = (y - stem(0)[1])/(stem(1)[1] - stem(0)[1]), c = axis(y); return plates(Math.max(0, t), Math.atan2(z - c[2], x - c[0])); };
  const site = siteOf(place), soil: Soil = (x, z) => site.ground(x, z, nearGroundAt);
  const laid = (from: P, reach: number, way: number, over: number): P => { const [x, , z] = polar(from, reach, way); return [x, soil(x, z) + over, z]; };
  const steep = stem(.2)[1] - stem(0)[1], axis = (y: number) => { let t = 0; for (let i = 0; i < 6; i++) t += .2*(y - stem(t)[1])/steep; return stem(t); };
  for (let i = 0; i < 9; i++) {
    const a = i*tau/9 + .3*b.rand(), knee = polar(zero, 2.1*r, a, .59*r), tip = polar(zero, r*(3.2 + b.rand()*2), a + .44, -.05);
    const dice = b.rand;
    b.rand = rng(i + 1);
    const high = low.includes(i) ? .62 : 1, far = add(mix(knee, tip, .52), 0, lie[i] ?? 0);
    // It climbs with the stem, whichever way that leans, and thins out inside it.
    const up = (y: number, reach: number, turn: number) => { const c = axis(y*high*r); return polar([c[0], y*high*r, c[2]], reach*r, a + turn); };
    const way = Math.atan2(tip[2] - knee[2], tip[0] - knee[0]), bend = (i%2 ? .5 : -.45) + .3*(b.rand() - .5), run = .5 + .45*b.rand();
    const bark = (along: number, roll: number) => wash(paint(.03, a, roll), '#3d2f2b', .4*ease(.3, 1, along));
    const heft = HEFT[place][i], long = ease(.6, 1.2, heft), last = mix(far, tip, .6 + .4*long);
    // It sinks into the soil with a round end, and the heavier it is, the further out.
    const line = [up(2.3 + .5*(heft - 1), .56, -.14), up(1.22, .92, -.07), knee, far, laid(mix(far, last, .68), 0, 0, .01), laid(last, .25*run*long, way + .5*bend, -.03), laid(last, .1 + .5*run*long, way + 1.3*bend, -.16)];
    const main = root(b, line, [.1*r, .34*r, .32*r + .03, .19*r + .05, .14*r + .05, .11*r + .05, .1*r + .04].map((w, k) => w*(k > 3 ? heft**1.5 : k ? heft : 1)), id, bark, 9, 4, bole, i, soil, skin);
    // Its forks part from it bit by bit: they start in its heart and leave it at a slant.
    const trace = new CatmullRomCurve3(line.map(vec)), on = (t: number, aside: number, down: number): P => { const [x, y, z] = trace.getPoint(t).toArray(); return polar([x, y - down*r, z], aside*r, a - half); };
    const spur = polar(zero, 3.7*r, a - .29), left = Math.atan2(spur[2] - knee[2], spur[0] - knee[0]);
    // The slight ones have no fork. The seeds of those that are gone fall all the same.
    const forks = heft > 1.2 ? 2 : heft > .8 ? 1 : 0, wide = .5 + .5*heft;
    if (forks) root(b, [on(.16, 0, .1), on(.26, .06, .08), on(.35, .2, .04), laid(mix(knee, spur, .66), 0, 0, .13*r), laid(spur, .1, left, -.02), laid(spur, .4 + .2*b.rand(), left - .35, -.12)],
      [.06*r, .17*r, .2*r, .15*r + .01, .11*r + .035, .09*r + .035].map(w => w*wide), id, bark, 7, 3, main, i + 9, soil);
    if (forks > 1) root(b, [on(.36, 0, .06), on(.45, -.05, .05), on(.54, -.15, .04), laid(far, .85*r, a + .9, .01), laid(far, 1.5*r, a + 1.15, -.1)], [.03*r, .1*r, .13*r, .1*r + .03, .08*r + .03].map(w => w*wide), id, bark, 6, 3, main, i + 18, soil);
    for (let gone = forks; gone < 2; gone++) (b as OpenPen).seedRand();
    b.rand = dice;
    // One roll for each of the three straight pieces that a root used to be made of.
    for (let roll = 0; roll < 3; roll++) b.rand();
    if (i%2 === 0) boulder(b, polar(zero, r*3.36, a - .52), r*(.5 + b.rand()));
  }
}

// The stem has fifteen faces. Long plates of bark run past several of its rings, then break at a different height on each face.
const FACES = 15, RINGS = 21;
const faceTurn = (t: number, j: number) => j*tau/FACES + .27*sin(t*5);
const plate = (i: number, j: number) => {
  const long = 3 + Math.floor(3*chip(j, 4));
  return chip(Math.floor(i/long + chip(j, 9)), j);
};
/** The colour of the stem's bark at a share of its height and a bearing. */
const plated = (paint: Bark) => (t: number, a: number) => {
  const i = Math.min(RINGS - 1, Math.floor(t*RINGS)), at = (i + .5)/RINGS, j = (Math.floor((a - faceTurn(t, 0))*FACES/tau)%FACES + FACES)%FACES;
  return paint(at, faceTurn(at, j + .5), plate(i, j));
};
function pineTrunk(b: Pen, centre: (t: number) => P, r: number, height: number,
  paint: Bark, id: number, broken = false, bare?: number): Stem {
  const n = FACES, m = RINGS, seed = b.rand(), turn = faceTurn;
  const radius = (t: number) => r*(1 - .77*t + .39*(1-t)**15);
  const node = (i: number, j: number) => {
    const t = i/m, k = (j%n + n)%n;
    // An unbroken stem thins out to its last shoot. The struck one ends in splinters.
    const end = i < m ? 1 : broken ? 1 : .14;
    return polar(centre(broken && i === m ? t + .046*sin(k*2.9) : t), end*radius(t)*(1 + .072*sin(k*3.77)), turn(t, j));
  };
  const first = b.c.length, tone = (i: number, j: number) => paint((i + .5)/m, turn((i + .5)/m, j + .5), plate(i, j));
  b.grid(seq(m + 1, i => seq(n + 1, j => vec(node(i, j)))), tone, () => id,
    {kind: K.BARK, tex: (i, j) => [i/m*height*.52, j*tau/n*r*.66, 0, seed]});
  bleed(b, first, m, n, tone);
  // The skin follows the flat faces of the sheet, so a raised flake sits on it.
  const skin = (t: number, j: number, lift = 0): P => {
    const y = Math.min(m - 1.001, Math.max(0, t*m)), i = Math.floor(y), k = Math.floor(j);
    const p = mix(mix(node(i, k), node(i, k+1), j - k), mix(node(i+1, k), node(i+1, k+1), j - k), y - i);
    return polar(p, lift, turn(t, j));
  };
  for (let i = 0; i < 26; i++) {
    const t = .035 + .84*((i*.618 + .1)%1), j = (i*5.73 + b.rand()*1.6)%n, roll = b.rand();
    if (bare !== undefined && cos(turn(t, j) - bare) > .3) continue;
    const span = (.62 + .7*b.rand())/height, wide = .52 + .3*b.rand(), slip = .5*(b.rand() - .5);
    // Two in three are only painted now. The dice of their six cells fall all the same: what grows on the stem rolls after them.
    if (i%3) { (b as OpenPen).seedRand(); for (let cell = 0; cell < 6; cell++) b.rand(); continue; }
    const face = [paint(t + .05, turn(t, j), Math.min(.99, roll*.5)), paint(t + .16, turn(t, j), roll)];
    // The bark runs on over it from the trunk.
    const rise = (k: number, l: number) => t + span*(k/3 + .06*l), aside = (k: number, l: number) => j + slip*k/3 + (l-1)*wide*[.35, 1, .84, .2][k], flake = nextId();
    b.grid(seq(4, k => seq(3, l => vec(skin(rise(k, l), aside(k, l), l === 1 ? .024*r/.55*[.3, 1, 1, .2][k] : -.003)))), (_, l) => face[l], () => flake,
      {kind: K.BARK, tex: (k, l) => [rise(k, l)*height*.52, aside(k, l)*tau/n*r*.66, 0, seed]});
  }
  // The fissures between the plates are painted (`BARK` in look/art/boughs.ts). These dice drew them as cords once, and what
  // grows on the stem still rolls after them.
  for (let i = 0; i < 24; i++) {
    const t = b.rand()*.72, j = b.rand()*n;
    if (bare === undefined || cos(turn(t, j) - bare) <= .3) (b as OpenPen).seedRand();
  }
  const face = (t: number, a: number) => (((a - turn(t, 0))*n/tau)%n + n)%n;
  return {id, height, at: centre, radius, bark: (t, a) => paint(t, a, .43), skin: (t, a, lift = 0) => skin(t, face(t, a), lift)};
}

// Where the rings of a limb lie, from a share of its length on: close together where it bends, further apart where it runs on.
function ringsOn(path: CatmullRomCurve3, from: number, n: number): number[] {
  const many = 40, line = seq(many + 1, i => path.getPointAt(Math.min(1, from + (1 - from)*i/many))), run = [0];
  for (let i = 1; i <= many; i++) {
    const turn = i < many ? line[i].clone().sub(line[i-1]).angleTo(line[i+1].clone().sub(line[i])) : 0;
    run.push(run[i-1] + 1/many + .2*turn);
  }
  return seq(n + 1, i => {
    const r = run[many]*(i/n)**1.1;
    let k = 1;
    while (k < many && run[k] < r) k++;
    return Math.min(1, from + (1 - from)*(k - 1 + (r - run[k-1])/(run[k] - run[k-1]))/many);
  });
}
// Wood that is drawn anew rolls dice of its own. The old ones fall as often as the piece that stood here used to roll them, so
// every needle after it stays where it was.
function recut(b: Pen, pieces: number, key: number, draw: () => void) {
  const pen = b as OpenPen, {rand, seedRand} = pen;
  pen.rand = rng(Math.round(1e4*Math.abs(key)) + 1);
  pen.seedRand = rng(Math.round(1e4*Math.abs(key)) + 7);
  draw();
  pen.rand = rand;
  pen.seedRand = seedRand;
  for (let i = 0; i < pieces; i++) { rand(); seedRand(); }
}

// One skin runs from the stem to the tip. Its first two rings lie on the trunk itself, a tall
// shoulder in the trunk's own bark, then the limb necks in and only after that begins its taper.
const limbBark = ['#6b4334', '#7f5038', '#5b392f', '#74482f'];
function grownLimb(b: Pen, stem: Stem, t: number, a: number, points: P[], r: number, end: number, tones = limbBark, n = 9) {
  const path = new CatmullRomCurve3(points.map(vec));
  const m = r > .1 ? 8 : 6, R = stem.radius(t), length = path.getLength(), seed = b.rand();
  const rings: Vector3[][] = [];
  // Heavier below the limb than above, the way a branch collar carries its load.
  for (const [out, tall, wide] of [[-.13*R, 2.5, 1.75], [.42*r, 1.66, 1.32]]) rings.push(seq(m + 1, j => {
    const q = tau*j/m, y = cos(q)*r*tall*(cos(q) < 0 ? 1.3 : .92);
    const s = t + y/stem.height;
    return vec(polar(stem.at(s), stem.radius(s) + out, a - sin(q)*r*wide/R));
  }));
  const from = Math.min(.45, (R + 1.25*r)/length), rows = ringsOn(path, from, n), girth = (u: number) => end + (r - end)*(1 - Math.max(0, u - from)/(1 - from))**.82;
  for (let i = 0; i <= n; i++) {
    const u = rows[i], v = (u - from)/(1 - from);
    const p = path.getPointAt(u), along = path.getTangentAt(u);
    const side = along.clone().cross(new Vector3(0, 1, 0)).normalize(), top = side.clone().cross(along);
    // It ends in a point, never in a cut.
    const w = girth(u)*(1 + .15*Math.exp(-v*11))*(i < n || n < 5 ? 1 : .25);
    rings.push(seq(m + 1, j => {
      const q = tau*j/m, k = w*(1 + .07*cos(q*3 + i*.9));
      return p.clone().addScaledVector(top, k*cos(q)).addScaledVector(side, -k*sin(q));
    }));
  }
  const first = b.c.length, tone = (i: number, j: number) => {
    const q = tau*(j + .5)/m;
    if (i < 2) return stem.bark(t, a);
    return cos(q) < -.3 ? tones[2] : tones[cos(q) > .55 ? 1 : chip(Math.floor(i/3), j) > .5 ? 0 : 3];
  };
  b.grid(rings, tone, () => stem.id, {kind: K.BARK, tex: (i, j) => [i*length/n*.6, j*tau/m*r*.8, 0, seed]});
  bleed(b, first, rings.length - 1, m, tone);
  return Object.assign(path, {girth});
}

// Wood that tore. A splinter is a slat that narrows to its tip, with a crook on its way where the grain let go.
const fresh = ['#ecd19c', '#c98f55', '#dcb478', '#9a6a42'];
function splinter(b: Pen, foot: P, tip: P, wide: number, c: string, id: number, crook = 0) {
  const from = vec(foot), way = vec(tip).sub(from), long = way.length(), side = way.clone().cross(new Vector3(.3, 1, .2)).normalize(), top = side.clone().cross(way).normalize();
  b.grid([[0, wide, 0], [.5, .62*wide, crook*long], [1, .03*wide, 0]].map(([t, w, off]) => seq(4, j => from.clone().addScaledVector(way, t)
    .addScaledVector(top, .4*w*cos(tau*(j%3)/3)).addScaledVector(side, off - w*sin(tau*(j%3)/3)))), () => c, () => id, {kind: K.WOOD, tex: (i, j) => [i*long*.5, j*wide, 0, (7*long)%1]});
}
// Where a limb broke: two or three long splinters of fresh wood and a short broad one, no two alike, and a strip of bark that came away
// with the rest and hangs off the edge. `way` is how the limb ran, `r` how stout it was there. It rolls dice of its own.
function tear(b: Pen, end: P, way: Vector3, r: number, key: number, id: number, c: string, reach = 1) {
  const dice = rng(Math.round(1e4*Math.abs(key)) + 5), run = way.clone().normalize(), side = run.clone().cross(new Vector3(0, 1, 0)).normalize(), top = side.clone().cross(run);
  const at = (out: number, q: number, w: number, drop = 0) => add(vec(end).addScaledVector(run, out).addScaledVector(top, w*cos(q)).addScaledVector(side, -w*sin(q)).toArray() as P, 0, -drop), turn = tau*dice();
  for (const [k, [long, wide]] of [[4.6, .62], [2.9, .55], [1.5, .85], [2.1, .4]].entries()) {
    const q = turn + k*1.75 + .5*dice(), l = long*(.8 + .45*dice())*reach*r;
    splinter(b, at(-.9*r, q, .42*r), at(l, q + .5*(dice() - .5), (.35 + .16*long*dice())*r), 1.25*wide*r, fresh[k], id, .09*(dice() - .5));
  }
  const q = 2.3 + 1.7*dice(), wide = .5 + .2*dice(), fall = (1.6 + 1.6*dice())*r;
  b.grid([[-1.9, .78, 0, 1], [-.1, 1.2, 0, 1], [1, 1.5, .3, .8], [1.3, 1.2, 1, .3]].map(([out, w, drop, broad]) => [-1, 1].map(edge => vec(at(out*r, q + edge*wide*broad, w*r, drop*fall)))), () => c, () => id, {kind: K.BARK, tex: (i, j) => [i*r*.8, j*r, 0, .3]});
}

// A dead limb snapped off short. The collar is still there and the end is torn, not sawn.
function stub(b: Pen, stem: Stem, t: number, a: number, len: number, tones: string[], torn = false) {
  const c = stem.at(t), R = stem.radius(t), r = Math.min(.1, .33*R), hand = sin(a*9 + t*40) > 0 ? 1 : -1;
  // It crooks to one side on its way from the collar and runs out in a splinter.
  const end = polar(c, R + len, a + hand*.16*len/(R + len), -.05*len + .06*hand*len);
  grownLimb(b, stem, t, a, [c, polar(c, R + .1, a, .03), polar(c, R + .55*len, a - hand*.08*len, -.04*len), end], r, r*(torn ? .7 : .42), tones, 3);
  // The storm that broke the struck one left its breaks open. The splinter that stood here keeps its dice.
  if (torn) { recut(b, 1, t + a, () => tear(b, polar(end, -.04, a), new Vector3(cos(a + hand*.25), -.05, sin(a + hand*.25)), .62*r, t + a, stem.id, tones[3])); return; }
  b.beam(polar(end, -.03, a), polar(end, .13 + .1*len, a + hand*.3, .07*len), r*.4, tones[1], {r2: r*.03, kind: K.BARK, id: stem.id}, 5);
}

// The forks beyond the first joint. With `on` a fork grows out of another limb: a point on the axis of that one, the way it runs and
// how stout it is. Its first ring lies inside that wood and is drawn out along it, most of all underneath, and it takes the
// light of the other where they meet: no edge shows there, and no cut end.
interface Joint { id: number; at: Vector3; way: Vector3; stout: number }
function pineLimb(b: Pen, points: P[], r: number, end: number, tones = limbBark, on?: Joint, n = (points.length - 1)*3, m = r > .09 ? 6 : 5) {
  const path = new CatmullRomCurve3(points.map(vec)), first = b.c.length;
  const seed = b.rand(), id = on?.id ?? nextId(), length = path.getLength(), base = on ? Math.min(r, .74*on.stout) : r;
  const steep = on ? path.getPointAt(.2).sub(on.at).normalize().cross(on.way).length() : 1, free = on ? Math.min(.35, (on.stout + .7*base)/Math.max(.45, steep)/length) : 0;
  const rows = on ? [0, ...ringsOn(path, free, n - 1)] : ringsOn(path, 0, n), out = new Vector3(), off = new Vector3(), face = new Vector3();
  // How near a point is to the bark of the other: 1 on it and under it, 0 two stems out.
  const near = (p: Vector3) => {
    if (!on) return 0;
    out.subVectors(p, on.at).addScaledVector(on.way, -out.dot(on.way));
    return Math.max(0, 1 - Math.max(0, out.length() - on.stout)/(1.7*on.stout));
  };
  const rings = rows.map((u, i) => {
    const p = path.getPointAt(u), along = path.getTangentAt(u);
    const side = along.clone().cross(new Vector3(0, 1, 0)).normalize(), top = side.clone().cross(along);
    const w = (end + (base - end)*(1 - u)**.85)*(on ? 1 : 1 + .45*Math.exp(-i*1.5))*(i < n ? 1 : .25);
    return seq(m + 1, j => {
      const q = p.clone().addScaledVector(top, w*cos(tau*j/m)).addScaledVector(side, -w*sin(tau*j/m));
      if (on) {
        const close = near(q)**2, lift = off.subVectors(q, p).dot(on.way);
        q.addScaledVector(on.way, lift*close*(q.y < p.y ? 1.2 : .7));
      }
      return q;
    });
  });
  b.grid(rings, (_, j) => cos(tau*(j + .5)/m) < -.3 ? tones[2] : tones[j%2], () => id,
    {kind: K.BARK, tex: (i, j) => [rows[i]*length*.6, j*tau/m*r*.8, 0, seed]});
  if (on) {
    let at = first;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) {
      const close = ease(.05, .95, near(rings[i + x][j + y]));
      if (close) face.fromArray((b as OpenPen).n, at).lerp(out.normalize(), .85*close).normalize().toArray((b as OpenPen).n, at);
      at += 3;
    }
  }
  return Object.assign(path, {id});
}

// A pad of white pine needles: small forks of tufts pointing out every way from the twig, blue and heavy beneath, pale
// where they stand up into the sun. A pad is far wider than it is deep, so a limb carries layered clouds with sky
// between them.
const needleWash = ['#1f4b4e', '#2f665a', '#4d805d', '#7ca259', '#b2bc5f', '#d3cb6e'];
const shadeWash = ['#244f5c', '#366a69', '#548471', '#83a36a', '#b3bb6e', '#cfc97c'];
// `heft` makes a pad larger or smaller than its needles count for: their number, and with it the dice, goes by `radius` alone.
function pineTip(b: Pen, p: P, radius: number, direction: number, light: number, sweep = .14, heft = 1) {
  const ramp = sin(direction*2.36 + p[1]) > .27 ? shadeWash : needleWash;
  const id = nextId(), turn = b.rand()*tau, roll = () => b.rand() - .5;
  // The twig runs on into the pad, no thicker than the wood that brings it.
  b.beam(p, polar(p, .3*radius, direction, .16*radius), .03, bark, {r2: .009, id, kind: K.BARK}, 4);
  // The pad runs out along its bough: broad where the twig enters, narrow at the end, and the end lifts to the light.
  // A third of them are heavy and lie domed over the limb, a third are thin and lifted, and some hang off its end. The turn of the pad says which.
  const depth = b.rand(), lot = turn*3.7%1, heavy = lot > .66, thin = lot < .34, tall = heavy ? .7 + .14*depth : thin ? .4 + .12*depth : .56 + .14*depth;
  const curl = (heavy ? .02 : thin ? .24 : lot > .5 ? -.3 : .2)*.68/tall, dome = heavy ? .26 : thin ? .06 : .12;
  const round = needlePad(p, radius*heft*(heavy ? 1.02 : thin ? 1.12 : 1.06), radius*heft*tall, sweep, direction), c = cos(direction), s = sin(direction);
  const pad: NeedlePad = {...round, at: (x, y, z) => {
    const out = x*c + z*s, aside = z*c - x*s, u = out*(1 + .15*out), v = aside*(.97 - .24*out);
    return round.at(u*c - v*s, y + curl*out*Math.abs(out) - dome*aside*aside, u*s + v*c);
  }};
  // The forks of a ring fan out ahead of the twig, the longest straight on.
  const fan = (k: number, n: number) => (k - (n - 1)/2)*4.9/n;
  // The forks stay about as long on a great pad as on a small one. A great pad only holds more of them.
  const long = (.4 + .32*radius)/radius, wide = .47*long, edge = Math.max(.08, 1.08 - long);
  const fork = (foot: P, bearing: number, pitch: number, from: number, k: number, lean: number, tone: number, tint: number, span = 1) =>
    bunch(b, ownInk(id, b.p.length/9), ramp[Math.min(5, light + tone)], K.NEEDLE, 8 + (k + Math.floor(turn*9))%4,
      brushOn(pad, foot, bearing, pitch, from, long*span*(.9 + .22*b.rand()), wide*(.92 + .2*b.rand()), lean), tint*(.95 + .14*b.rand()), pad, k%3 > 0);
  // One whole spray lies through the pad and closes its heart. It is turned well over: level, it would be a flat strip.
  bunch(b, ownInk(id, b.p.length/9), ramp[light + 1], K.NEEDLE, 3, brushOn(pad, [0,-.05,0], direction + .4*roll(), .1, -.35, 1.2, .72, (turn > 3.1 ? .7 : -.7) + .3*roll()), .78, pad);
  const [under, rim, shoulder, crest] = radius < .6 ? [2,6,5,3] : radius < .92 ? [4,9,8,5] : [5,12,11,8];
  for (let k = 0; k < under; k++) fork([0,-.05,0], direction + .8*fan(k, under) + .5*roll(), -.6 - .3*b.rand(), edge*.4, k, .7*roll(), k%2, .98, .86);
  for (let k = 0; k < rim; k++) {
    const aside = fan(k, rim);
    fork([0,0,0], direction + aside + .34*roll(), -.06 + .5*roll(), edge*(.97 - .035*aside*aside + .26*roll()), k, (k%2 ? .95 : -.95) + .6*roll(), 1, 1.04, k%3 ? .96 : 1.14);
  }
  // Two young shoots stand clear of a broad pad, one on ahead and one to a side, so that no two pads end alike. What they
  // look like comes from the turn of the pad: the dice of the drawing stay as they fell.
  if (radius > .6) for (const k of [0, 1]) {
    const lot = turn*(7.3 + 4.1*k)%1, left = (turn > 3.1 ? 1 : -1)*(k ? -1 : 1);
    bunch(b, ownInk(id, b.p.length/9), ramp[Math.min(5, light + 1)], K.NEEDLE, 8 + (Math.floor(turn*9) + 1 + 2*k)%4,
      brushOn(pad, [0,0,0], direction + left*(k ? .9 + 1.1*lot : .1 + .4*lot), .06 + .2*lot, edge + .07 + .13*lot, long*(.98 + .14*lot), .37*long, left*(.85 + .4*lot)), .97, pad);
  }
  // These stand on the shoulder and show their face to the side, like shingles, lower down the further out they are. None
  // reaches past the rim.
  const room = 1.1 - .65*long;
  for (let k = 0; k < shoulder; k++) {
    const a = direction + 1.12*fan(k, shoulder) + .4*roll(), steep = .8 + .3*b.rand(), out = room*(.3 + .6*b.rand());
    fork([out*cos(a), .3 - .6*out, out*sin(a)], a, steep, -.06, 3*k, (k%2 ? .3 : -.3) + .5*roll(), k%3 ? 1 : 2, 1.13, .95);
  }
  for (let k = 0; k < crest; k++) {
    const out = edge*.75*Math.sqrt((k + .5)/crest), a = turn + k*2.4;
    fork([out*cos(a), .12, out*sin(a)], a + roll(), .95 + .35*b.rand(), .04, k, .6*roll(), 2, 1.36, .92);
  }
}

const fruitWash=['#284336','#375936','#607e39','#8d9e42','#acb649','#d4bd59'];
function fruitTip(b:Pen,p:P,r:number,angle:number,light:number){
  const n=13,id=nextId();
  const rays=seq(n,()=>.86+b.rand()*.27);
  const shape=(i:number,j:number):P=>{
    const a=j*tau/n,k=rays[j%n];
    const w=[.04,.72,1,.73,.39,0][i]*r*k;
    const x=cos(a)*w,z=sin(a)*w*.92;
    const y=[-.35,-.23,-.2,.123,.31,.39][i]*r*1.52 +r*(k-1)*.72+x*.15;
    return add(p,x*cos(angle)-z*sin(angle),y,z*cos(angle)+x*sin(angle));
  };
  b.sheet(5,n,shape,(i,j)=>fruitWash[Math.min(5,Math.max(0,i-1+light+(rays[j]<.91?-1:0)))],K.LEAF,id);
}
// One living limb. A shoulder in the bark, a sag under its own weight, then a tip that turns
// back up to the light. `fill` sets how full its plumes are, so no two tiers weigh the same.
function spray(b:Pen,stem:Stem,t:number,a:number,len:number,lift:number,light:number,fill=1,sweep=.14){
  const c=stem.at(t), R=stem.radius(t);
  const skew = .39 * sin(a*1.73 + len*.67);
  const r=Math.min(.062+.036*len,.56*R), neck=Math.min(R+.17,.4*len);
  const joint=polar(c,len*.47,a+.12+skew*.34,lift*.44-.16+skew*.27);
  const elbow=polar(c,len*.75,a-.06+skew*.21,lift*.56-.11+skew*.19);
  const tip=polar(c,len,a,lift);
  // The needles hang where this line runs. The wood keeps to it and is more crooked: it leaves the trunk level or climbing, the higher
  // the steeper, sways to one side and back, sinks under its load and lifts at its tip.
  const line = new CatmullRomCurve3([c,polar(c,neck,a+.03,.04+.12*lift),joint,elbow,tip].map(vec));
  const hand = sin(a*5.3+t*17) > 0 ? 1 : -1, sway = (.035+.02*sin(a*3.1+t*23))*len*hand;
  const out = polar(c,neck,a-.1*hand,neck*(-.1+.62*ease(.4,.95,t)+.2*sin(a*7.1+t*31)));
  const wood = [c,out,polar(mix(out,joint,.52),sway,a+half,.035*len),add(joint,0,-.02*len),polar(mix(joint,elbow,.55),-sway,a+half,-.03*len),elbow,polar(mix(elbow,tip,.5),.7*sway,a+half,-.03*len),tip];
  const branch = grownLimb(b,stem,t,a,wood,r,.034), places = seq(61,i=>branch.getPointAt(i/60));
  // A fork leaves the limb a little below its pad and slants away from it.
  const fromLimb = (p: P, back: number): Joint => {
    const far = places.map(q=>q.distanceTo(vec(p))), u = Math.max(.2,far.indexOf(Math.min(...far))/60-back);
    return {id: stem.id, at: branch.getPointAt(u), way: branch.getTangentAt(u), stout: branch.girth(u)};
  };
  // The last shoot of a pad goes on from the wood that carries it.
  const last = (from: P, to: P, bend: number) => recut(b,1,from[0]+to[2],()=>pineLimb(b,[from,polar(mix(from,to,.5),.05*bend,a+half,-.05),to],.027,.006,limbBark,undefined,3,4));
  // One side of a limb is heavy and sinks, the other holds less and stands higher, so the sky shows between the two.
  const laden = sin(a*9.7+t*41) > 0 ? 1 : -1;
  for(const s of sides){
    const heft = s === laden ? 1.1 : .74;
    // The forks leave at different joints and follow the real curve.
    const fork = line.getPointAt(.58 + s*(.07+.2*skew)).toArray() as P;
    const end=polar(fork,(.43+.12*s*skew)*len,a+s*(1.04+skew),lift*.36+.19+s*skew+(s === laden ? -.09 : .11)*len);
    const on = fromLimb(fork,.05+.03*s*hand), root = on.at.toArray() as P;
    const knee=polar(mix(root,end,.36),.07*len,a,-.03-.02*len), bow=polar(mix(root,end,.72),.02*len,a+s*half,-.03*len);
    pineLimb(b,[root,knee,bow,end],.024+.38*r,.026,limbBark,on,6);
    pineTip(b,end,(len*.3+.19)*fill,a+s*.76,light,sweep,heft);
    const shoot = polar(end,.47,a+s*1.34,.22 + .18*s*skew);
    last(end,shoot,s);
    pineTip(b,shoot,.5*fill,a+s*.9,light+1,sweep,heft);
  }
  pineTip(b,tip,(.3*len+.3)*fill,a,light+1,sweep);
  if (skew > -.19) pineTip(b,add(joint,0,.06),(.19*len+.21)*fill,a,light,sweep);
  const shoot = polar(tip,.47,a,.22+skew*.5);
  last(tip,shoot,hand);
  pineTip(b,shoot,.48*fill,a,light+1,sweep);
}
function trunk(b:Pen,centre:(t:number)=>P,r:number,c:string[],broken=false){
  const n=15,m=21;
  const radius=(t:number)=>r*(1-.77*t+.39*(1-t)**15);
  const surface=(t:number,j:number,extra=0)=>polar(centre(t),radius(t)*(1+.072*sin(j*3.77))+extra,j*tau/n+.27*sin(t*5));
  b.sheet(m,n,(i,j)=>{
    const t=i/m;
    return surface(broken&&i===m?t+.046*sin((j%n)*2.9):t,j);
  },(_,j)=>c[j%c.length],K.BARK);
  for(let i=0;i<33;i++) {
    const t=b.rand()*.81,a=b.rand()*n;
    b.stroke(seq(6,j=>surface(t+.023*j,a+.075*sin(j+i),.006)),r*(.031+b.rand()*.041),i%3?ink:hemp);
  }
  for(let i=0;i<6;i++){
    const a=i*2.4,t=.21+.056*i;
    const p=centre(t),q=polar(p,r*(1.7+b.rand()),a,.26);
    b.branch(p,q,r*.31,c[1],r*.136);
  }
}
// Blades that rise together and arch over, each with its own green.
function sedge(b:Pen,foot:P,count:number,tall:number,reach:number){
  for(let j=0;j<count;j++){
    const a=j*2.4,from=polar(foot,.04+.03*sin(j*5),a),long=.78+.22*sin(j*3.7),blade=(i:number,k:number):P=>{
      const t=i/4,p=polar(from,long*reach*t**1.7,a+.3*sin(j),long*tall*(1.5*t-.72*t*t));
      return polar(p,(k-1)*.026*(1-t**2.4),a+half);
    };
    b.sheet(4,2,blade,(i,k)=>['#5f7435','#93a042','#b5a94c','#7c8f3b'][(j+i*k)%4],K.LEAF,nextId());
  }
}
// The crown of the leaning pine, bough by bough. The lake wind has combed it for a hundred years: two or three pads have grown
// together into one mass, next to it a limb runs out bare, a small tuft stands alone, and no two boughs lie at one height or one
// slope. `veer` is how far a limb turns with the wind on its way out and `sag` how deep it hangs in between. The limbs leave the stem
// near where the far drawing has them (`OLD_PINES`), so little jumps where the two change places.
// Each pad: where its twig leaves the limb, to which side, how long that twig is and how far it climbs; then the size of the pad, how
// steeply it is tilted, how thick it is and how far its end hangs.
type WindPad = [at: number, side: number, out: number, up: number, size: number, tilt: number, thick: number, droop: number];
// What stands on the bare stretch near the stem: how far out on the limb, how far round it (0 on top, half a turn beneath), how long its
// twig is, and the size of its tuft. A twig without one is dead.
type BareTwig = [at: number, round: number, out: number, size: number];
interface WindBough { t: number; a: number; long: number; lift: number; veer: number; sag: number; light: number; pads: WindPad[]; climb?: number; bare?: BareTwig[] }
const WINDBLOWN: WindBough[] = [
  // The lowest limb is nearly spent: bare wood, and a few tufts at its end.
  {t: .345, a: -1.4, long: 2.95, lift: .52, veer: -.12, sag: .2, light: 0, pads: [[1, 0, 0, .12, 1.12, .2, .54, .1], [.7, .95, .75, .22, .8, .06, .5, 0], [.8, -.9, .6, .36, .66, .24, .5, .06]], climb: .3, bare: [[.2, 1.9, .3, 0], [.5, .25, .42, .44]]},
  {t: .4, a: .94, long: 1.6, lift: 1.05, veer: -.35, sag: .1, light: 0, pads: [[1, 0, 0, .04, .98, .26, .56, 0], [.62, -.9, .6, .26, .7, .1, .54, 0]], climb: .55, bare: [[.22, 2.4, .24, 0], [.42, .7, .3, .4]]},
  // The great shelf over the water. Three pads have closed into one, and a fourth hangs off its end.
  {t: .515, a: -1.92, long: 3.35, lift: .66, veer: .12, sag: .22, light: 0, pads: [[.62, -.9, .95, .3, 1.12, .1, .7, .1], [.66, .85, .85, .5, 1.05, .18, .68, .06], [.88, 0, .15, .34, 1.4, .1, .74, .2], [1, .3, .7, -.24, .9, -.26, .5, .3], [1, -.6, .75, .12, .9, .04, .5, .22]], climb: .42, bare: [[.17, -.6, .34, 0], [.28, 2.3, .3, 0], [.32, -.7, .36, .42], [.5, .5, .34, .42]]},
  // A long bare arm that its load has bent down over the years.
  {t: .575, a: -.5, long: 3, lift: -.42, veer: -.15, sag: -.12, light: 0, pads: [[1, 0, 0, .05, 1.06, -.16, .62, .3], [.84, .9, .6, .2, .7, .1, .58, 0]], climb: .3, bare: [[.2, .4, .4, 0], [.33, -2.2, .3, 0], [.42, -.7, .36, .42], [.6, .9, .34, .46], [.72, -1.2, .3, .36]]},
  // One small tuft that stands alone.
  {t: .635, a: 1.33, long: 1.6, lift: .72, veer: -.6, sag: .1, light: 1, pads: [[1, 0, 0, .04, .96, .14, .42, .06], [.66, -.9, .55, .14, .6, .05, .44, .08]], climb: .55, bare: [[.24, -2.2, .26, 0], [.42, .6, .3, .4]]},
  {t: .665, a: 2.75, long: 2.9, lift: .5, veer: .45, sag: .26, light: 0, pads: [[.96, 0, .1, .1, 1.2, .06, .46, .12], [.66, .9, 1, .24, .92, .14, .44, .06], [.7, -.9, .95, .1, .86, .02, .44, .12], [1, -.45, .85, .08, .76, .1, .4, .16]], climb: .6, bare: [[.16, .5, .3, 0], [.27, -2.2, .28, 0], [.3, -.5, .3, .36], [.58, 2.5, .32, .38]]},
  // The heavy mass of the lee side. It lies in front of the crown and closes with it.
  {t: .72, a: -1.95, long: 3.5, lift: .72, veer: .08, sag: .34, light: 0, pads: [[.7, .85, .9, .5, 1.12, .16, .74, .08], [.68, -.95, 1.1, .4, 1.12, .12, .7, .08], [.9, .1, .25, .38, 1.4, .1, .76, .2], [1, -.55, .85, .06, 1.02, -.08, .5, .3], [1, .5, .7, -.08, .84, -.18, .5, .34]], climb: .5, bare: [[.16, -.7, .36, 0], [.25, 2.2, .32, 0], [.3, -2.5, .34, .4], [.47, .5, .34, .42], [.58, 2.2, .34, .38]]},
  {t: .77, a: -.4, long: 2.85, lift: .92, veer: -.3, sag: .28, light: 1, pads: [[.92, 0, .1, .26, 1.32, .16, .74, .08], [.7, -.9, .85, .5, 1.06, .24, .7, 0], [.72, .85, .75, .3, .86, .12, .6, .06], [1, .4, .7, -.02, .82, -.12, .5, .26]], climb: .55, bare: [[.18, .7, .3, 0], [.3, -.6, .38, .44], [.45, 2.3, .34, .4]]},
  {t: .86, a: 1.11, long: 2.3, lift: .95, veer: -.85, sag: .2, light: 1, pads: [[1, 0, .1, .04, 1.16, .1, .48, .1], [.6, .85, .95, .2, .9, .16, .46, .06], [.7, -.95, .95, .12, .92, .04, .46, .12]], climb: .55, bare: [[.2, -2.1, .26, 0], [.36, .6, .32, .42]]},
  // The top is one cloud on three limbs, highest over the stem and drawn out to a long tail down the wind.
  {t: .9, a: -2.3, long: 3.75, lift: 1.12, veer: .26, sag: .2, light: 1, pads: [[.6, .85, .85, .5, 1.16, .18, .76, .04], [.62, -.9, 1, .4, 1.05, .16, .7, .04], [.86, 0, .25, .32, 1.4, .1, .74, .14], [1, -.4, 1, .16, 1.02, .06, .44, .16], [1, .6, .75, .02, .9, -.08, .48, .26]], climb: .5, bare: [[.16, .5, .3, 0], [.26, -2.3, .32, .4], [.38, 2.2, .34, .4]]},
  {t: .945, a: -.35, long: 1.75, lift: .8, veer: -.7, sag: .1, light: 1, pads: [[1, 0, 0, .1, 1.18, .16, .74, .04], [.62, .85, .65, .26, .82, .24, .6, 0], [.7, -.9, .65, .32, .92, .2, .68, 0]], climb: .4, bare: [[.3, -2.2, .26, .36]]},
  {t: .975, a: -1.8, long: 2.4, lift: 1, veer: .05, sag: .08, light: 1, pads: [[.84, 0, .05, .16, 1.36, .14, .78, .06], [1, .15, .85, .06, 1.02, -.02, .46, .18], [.5, .95, .7, .42, .95, .2, .72, 0], [.5, -.95, .75, .4, 1, .2, .72, 0]], climb: .4, bare: [[.25, 2.3, .26, .36]]},
];
// Which way a pad is drawn out: the way of its twig, turned some way down the wind, which blows along the lean of the stem.
const downWind = (a: number, share: number) => Math.atan2((1 - share)*sin(a) - share, (1 - share)*cos(a));
// What a pad or a tuft hangs on: a limb or a fork, the share of its length where the needles sit, and where on it the first twig may start.
interface Hold { path: CatmullRomCurve3; u: number; id: number; least?: number }
// A twig of the last order: three-sided, thickest where it leaves the wood. It runs on with that wood first and then bends to its tip.
function windTwig(b: Pen, id: number, foot: Vector3, way: Vector3, tip: Vector3, r: number, tone: string, n = 3, crook = 0) {
  const span = foot.distanceTo(tip), run = tip.clone().sub(foot).normalize(), side = new Vector3(-run.z, 0, run.x), first = foot.clone().addScaledVector(run.clone().addScaledVector(way, .9).normalize(), .42*span).addScaledVector(side, .16*crook*span);
  const at = (t: number) => foot.clone().multiplyScalar((1 - t)**2).addScaledVector(first, 2*t*(1 - t)).addScaledVector(tip, t*t);
  b.grid(seq(n + 1, i => {
    const t = i/n, p = at(t), along = at(Math.min(1, t + .1)).sub(at(Math.max(0, t - .1))).normalize();
    const aside = along.clone().cross(Math.abs(along.y) > .97 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)).normalize(), top = aside.clone().cross(along), w = i < n ? r*(1 - .75*t) : 0;
    return seq(4, j => p.clone().addScaledVector(top, w*cos(tau*j/3)).addScaledVector(aside, -w*sin(tau*j/3)));
  }), () => tone, () => id, {kind: K.BARK, tex: (i, j) => [i/n*span*.6, j*r, 0, .3]});
  // It ends in a point, and there the second half of a face has no breadth: those three go.
  const {p, n: facing, c, t, i} = b as unknown as Record<'p' | 'n' | 'c' | 't' | 'i', number[]>;
  for (let k = 0; k < 3; k++) {
    for (const list of [p, facing, c]) list.splice(list.length - 9*k - 9, 9);
    for (const list of [t, i]) list.splice(list.length - 12*k - 12, 12);
  }
}
// A pad of needles that the wind has shaped: thick in the middle, blunt to windward and frayed out to lee. It is built of the same forks
// of tufts as the others (`pineTip`), but is tilted as a whole, may hang at its end, and is as deep as it is told to be. `held` is the
// limb or fork that carries it, and how far along that it sits.
function windPad(b: Pen, p: P, size: number, way: number, light: number, tilt: number, thick: number, droop: number, key: number, held: Hold) {
  const dice = rng(Math.round(9973*key) + 11), roll = () => dice() - .5, ramp = key*7.3%1 > .5 ? shadeWash : needleWash, id = nextId(), tall = size*thick;
  const round = needlePad(p, size, tall, .1, way), c = cos(way), s = sin(way);
  const line = (out: number) => (tilt*out - droop*Math.max(0, out)**2)/thick;
  const pad: NeedlePad = {...round,
    at: (x, y, z) => {
      const out = x*c + z*s, aside = z*c - x*s, u = out*(1 + .17*out), v = aside*(.95 - .22*out);
      return round.at(u*c - v*s, y + line(out) - .24*aside*aside, u*s + v*c);
    },
    // Its light goes by how high a needle lies in the pad, not by the slope of the whole.
    shade: q => round.shade([q[0], q[1] - tall*line(Math.max(-1, Math.min(1.2, ((q[0] - p[0])*c + (q[2] - p[2])*s)/size))), q[2]]),
  };
  const long = (.4 + .3*size)/size, wide = .47*long, edge = Math.max(.08, 1.06 - long), turn = dice()*tau;
  const fan = (k: number, n: number) => (k - (n - 1)/2)*4.9/n;
  const fork = (foot: P, bearing: number, pitch: number, from: number, k: number, lean: number, tone: number, tint: number, span = 1) =>
    bunch(b, ownInk(id, b.p.length/9), ramp[Math.min(5, light + tone)], K.NEEDLE, 8 + (k + Math.floor(turn*9))%4,
      brushOn(pad, foot, bearing, pitch, from, long*span*(.88 + .26*dice()), wide*(.92 + .2*dice()), lean), tint*(.94 + .16*dice()), pad, k%3 > 0);
  // Three straight pieces of wood rolled these dice.
  for (let old = 0; old < 6; old++) dice();
  // The wood divides once more below it: thin twigs leave the fork one after the other, bend up and run in among the needles.
  // From below one sees what holds them up.
  const own = rng(Math.round(9973*key) + 29), lot = () => own() - .5;
  const hands: [number, number, number][] = size < .6 ? [[.1*lot(), .6, .05]] : [[.12*lot(), .74, .04], [.72 + .3*lot(), .6, .3], [-.8 + .3*lot(), .56, .52]];
  if (size > 1.1) hands.push([(turn > 3.1 ? 1.7 : -1.7) + .3*lot(), .5, .74]);
  for (const [turn, reach, back] of hands) {
    const u = Math.max(held.least ?? .1, held.u - back*(.5 + .4*size)/held.path.getLength()), foot = held.path.getPointAt(u), tip = vec(pad.at(reach*cos(way + turn), .02 + .1*own(), reach*sin(way + turn)));
    windTwig(b, held.id, foot, held.path.getTangentAt(u), tip, .013 + .011*size, limbBark[back > .2 ? 1 : 3], 2, lot());
  }
  bunch(b, ownInk(id, b.p.length/9), ramp[light + 1], K.NEEDLE, 3, brushOn(pad, [0, -.05, 0], way + .4*roll(), .08, -.4, 1.2, .72, (turn > 3.1 ? .7 : -.7) + .3*roll()), .78, pad);
  const [under, rim, shoulder, crest] = size < .52 ? [1, 5, 4, 2] : size < .6 ? [2, 6, 5, 3] : size < .92 ? [4, 9, 8, 5] : size < 1.12 ? [5, 13, 13, 10] : [7, 16, 19, 16];
  for (let k = 0; k < under; k++) fork([.2*roll(), -.1, .2*roll()], way + .8*fan(k, under) + .5*roll(), -.55 - .4*dice(), edge*.4, k, .7*roll(), k%2, .96, .8);
  // The hem: blunt to windward. To lee every other fork runs on and leaves a gap beside it.
  for (let k = 0; k < rim; k++) {
    const aside = fan(k, rim), lee = cos(aside) > .2;
    fork([0, -.06 + .16*roll(), 0], way + aside + .34*roll(), -.04 + .5*roll(), edge*(.95 - .035*aside*aside + (lee ? .2*(k%2) - .04 : 0) + .2*roll()), k, (k%2 ? .95 : -.95) + .6*roll(), 1, 1.02, lee && k%2 ? 1.12 : .94);
  }
  const room = 1.08 - .65*long;
  for (let k = 0; k < shoulder; k++) {
    const a = way + 1.12*fan(k, shoulder) + .4*roll(), out = room*(.28 + .6*dice());
    fork([out*cos(a), .32 - .55*out, out*sin(a)], a, .72 + .34*dice(), -.06, 3*k, (k%2 ? .3 : -.3) + .5*roll(), k%3 ? 1 : 2, 1.12, .95);
  }
  // Over the middle they stand highest, and lean down the wind.
  for (let k = 0; k < crest; k++) {
    const out = edge*.72*Math.sqrt((k + .5)/crest), a = turn + k*2.4;
    fork([out*cos(a), .3 - .3*out, out*sin(a)], way + .7*roll() + (k%3 - 1)*.9, .5 + .36*dice(), .04, k, .6*roll(), 2, 1.34, .9);
  }
}
// The last shoot of the stem, which holds up the middle of the cloud.
function windLeader(b: Pen, stem: Stem) {
  const top = stem.at(1), way = stem.at(1).map((x, k) => x - stem.at(.94)[k]) as P, on = (t: number, up: number, aside: number): P => [top[0] + t*way[0] + aside, top[1] + t*way[1] + up, top[2] + t*way[2]];
  const path = pineLimb(b, [on(-1.2, 0, 0), on(-.2, 0, 0), on(.35, .2, -.1), on(.7, .55, -.22)], 1.02*stem.radius(.93), .02, cinnamon, undefined, 7, 6);
  windPad(b, on(.72, .66, -.22), 1.15, downWind(-1.9, .3), 2, .14, .72, .06, .61, {path, u: 1, id: path.id, least: .5});
}
// The wood of a limb. A tall collar in the bark of the stem draws out into it, and it thins all the way: a little with every step and a
// little more behind each fork (`forks`), which takes its share. Where a fork leaves, the wood is swollen.
function windWood(b: Pen, stem: Stem, t: number, a: number, path: CatmullRomCurve3, r: number, forks: number[], n: number) {
  const m = r > .1 ? 7 : 6, R = stem.radius(t), length = path.getLength(), seed = b.rand(), rings: Vector3[][] = [];
  for (const [out, tall, wide] of [[-.13*R, 2.7, 1.85], [.3*r, 1.8, 1.42]]) rings.push(seq(m + 1, j => {
    const q = tau*j/m, s = t + cos(q)*r*tall*(cos(q) < 0 ? 1.3 : .92)/stem.height;
    return vec(polar(stem.at(s), stem.radius(s) + out, a - sin(q)*r*wide/R));
  }));
  const from = Math.min(.3, 1.3*r/length), rows = ringsOn(path, from, n);
  const girth = (u: number) => (.022 + (r - .022)*(1 - Math.max(0, u - from)/(1 - from))**.9)*forks.reduce((w, f) => w*(1 - .13*ease(f - .02, f + .1, u) + .1*Math.exp(-(((u - f)/.035)**2))), 1);
  rows.forEach((u, i) => {
    const p = path.getPointAt(u), along = path.getTangentAt(u), side = along.clone().cross(new Vector3(0, 1, 0)).normalize(), top = side.clone().cross(along);
    const w = girth(u)*(1 + .22*Math.exp(-(u - from)*length/(1.6*r)))*(i < n ? 1 + .05*sin(i*2.3 + 40*seed) : .2);
    rings.push(seq(m + 1, j => p.clone().addScaledVector(top, w*(1 + .07*cos(tau*j/m*3 + i*.9))*cos(tau*j/m)).addScaledVector(side, -w*(1 + .07*cos(tau*j/m*3 + i*.9))*sin(tau*j/m))));
  });
  const first = b.c.length, tone = (i: number, j: number) => {
    const q = tau*(j + .5)/m;
    if (i < 2) return stem.bark(t, a);
    return cos(q) < -.3 ? limbBark[2] : limbBark[cos(q) > .55 ? 1 : chip(Math.floor(i/3), j) > .5 ? 0 : 3];
  };
  b.grid(rings, tone, () => stem.id, {kind: K.BARK, tex: (i, j) => [i < 2 ? .2*i : rows[i - 2]*length*.6 + .3, j*tau/m*r*.8, 0, seed]});
  bleed(b, first, rings.length - 1, m, tone);
  return girth;
}
function windBough(b: Pen, stem: Stem, {t, a, long, lift, veer, sag, light, pads, climb = .5, bare = []}: WindBough, k: number) {
  const c = stem.at(t), R = stem.radius(t), r = Math.min(.064 + .037*long, .58*R), hand = k%2 ? 1 : -1, dice = rng(911 + 37*k), roll = () => dice() - .5;
  // The pads hang where this line runs: out from the stem, down under its load, to one side and back, and up at its tip.
  const on = (u: number, aside = 0): P => polar(polar(c, u*long, a + veer*u*u, lift*u**1.25 - sag*sin(Math.PI*u)*(.6 + .4*u)), aside*hand*long, a + veer*u + half);
  const neck = Math.min(R + .2, .3*long)/long;
  const guide = new CatmullRomCurve3([c, add(on(neck), 0, .5*sag), on(.36, .045), on(.55, -.02), on(.74, -.045), on(.89, .015), on(1)].map(vec));
  const seats = pads.map(([at, side, out, up, size]) => {
    const u = Math.min(.985, at), low = u - .04 - .07*Math.min(1, Math.abs(side)), way = guide.getTangentAt(low), bearing = Math.atan2(way.z, way.x);
    return {end: polar(guide.getPointAt(u).toArray() as P, out, bearing + side, up), way: downWind(bearing + side*.7, .3), size, own: out > .4};
  });
  // The wood grew toward them. It leaves the stem lower down and climbs at a slant, bows over, runs out under its load and lifts at its
  // end, all in one line that wanders a little and has no corner.
  // On the side the stem leans away from, that would make a hook of it: there it leaves close below its pads.
  const drop = climb*long*.36*(1 - .85*Math.max(0, sin(a))), s = t - drop/stem.height, root = vec(polar(stem.at(s), stem.radius(s), a)), tip = vec(on(1)), mid = vec(on(.54, .02)), across = tip.clone().sub(root);
  const flat = (v: Vector3, pitch: number) => new Vector3(v.x, 0, v.z).normalize().multiplyScalar(cos(pitch)).setY(sin(pitch));
  const first = root.distanceTo(mid), last = mid.distanceTo(tip), level = Math.atan2(across.y, Math.hypot(across.x, across.z)), over = Math.max(-.5, Math.min(.35, .75*level - .06));
  const one = root.clone().addScaledVector(flat(new Vector3(cos(a), 0, sin(a)), climb + .1), .4*first), two = mid.clone().addScaledVector(flat(across, over), -.36*first), three = mid.clone().addScaledVector(flat(across, over), .36*last);
  const four = tip.clone().addScaledVector(flat(tip.clone().sub(mid), Math.min(1, level + .42 + .2*dice())), -.36*last), aside = flat(across, 0).cross(new Vector3(0, 1, 0)), turn = tau*dice(), swing = .026*long;
  const bow = (from: Vector3, p: Vector3, q: Vector3, to: Vector3, v: number) => from.clone().multiplyScalar((1 - v)**3).addScaledVector(p, 3*v*(1 - v)**2).addScaledVector(q, 3*v*v*(1 - v)).addScaledVector(to, v**3);
  const path = new CatmullRomCurve3(seq(11, i => {
    const u = i/10, p = u < .5 ? bow(root, one, two, mid, 2*u) : bow(mid, three, four, tip, 2*u - 1), loose = swing*sin(Math.PI*u)**.7;
    return p.addScaledVector(aside, loose*sin(8.5*u + turn)).add(new Vector3(0, .7*loose*cos(7*u + 2*turn), 0));
  }), false, 'centripetal');
  const reach = path.getLength(), spots = seq(61, i => path.getPointAt(i/60)), nearest = (p: Vector3) => { const far = spots.map(q => q.distanceTo(p)), least = Math.min(...far); return {u: far.indexOf(least)/60, off: least}; };
  // A fork leaves the limb well before its pad, at a slant, and no two leave it at one place.
  const forks = seats.map((seat, i) => ({...seat, i, ...nearest(vec(seat.end))})).map(seat => ({...seat, from: seat.u - seat.off*(.8 + .5*dice())/reach})).sort((p, q) => q.from - p.from);
  let before = 1;
  for (const fork of forks) if (fork.own) before = fork.from = Math.max(.24, Math.min(fork.from, before - .09, .84));
  const girth = windWood(b, stem, s, a, path, r, forks.filter(({own}) => own).map(({from}) => from), long > 2.7 ? 12 : 10);
  for (const {i, own, from, end, way, size, u} of forks) {
    const [, side, , , , tilt, thick, droop] = pads[i], centre = vec(end), glow = light + (i%3 === 2 ? 0 : 1), key = k + .13*i + .07;
    let held: Hold = {path, u: Math.max(.3, Math.min(1, u + .06)), id: stem.id, least: .3};
    if (own) {
      const foot = path.getPointAt(from), along = path.getTangentAt(from), span = foot.distanceTo(centre), run = centre.clone().sub(foot).normalize(), off = new Vector3(-run.z, 0, run.x).multiplyScalar((.07 + .08*dice())*span*(side > 0 ? -1 : 1));
      // It goes on with the limb for a while, turns off, sinks a little and comes up into the pad from below.
      const turn = foot.clone().addScaledVector(along.clone().multiplyScalar(.95).add(run).normalize(), .4*span).add(off), rise = centre.clone().addScaledVector(run, -.3*span).addScaledVector(off, -.5).add(new Vector3(0, -.16*span, 0));
      const line = seq(5, n => bow(foot, turn, rise, centre, n/4).toArray() as P);
      const wood = pineLimb(b, line, Math.max(.026, .66*girth(from)), .012, limbBark, {id: stem.id, at: foot, way: along, stout: girth(from)}, 5, span > .9 ? 5 : 4);
      held = {path: wood, u: .97, id: stem.id, least: .34};
    }
    windPad(b, add(end, 0, .1*size), size, way, glow, tilt, thick, droop, key, held);
  }
  // On the bare stretch near the stem stand short dead twigs, then living ones with a tuft each: above the limb and below it, at uneven
  // steps, and never where a pad hides them.
  const clear = (p: Vector3, room: number) => seats.every(({end, size}) => Math.hypot(p.x - end[0], 1.5*(p.y - end[1]), p.z - end[2]) > .78*size + room);
  for (const [n, [u, round, out, size]] of bare.entries()) {
    const foot = path.getPointAt(u), along = path.getTangentAt(u), level = along.clone().cross(new Vector3(0, 1, 0)).normalize(), top = level.clone().cross(along);
    const off = top.multiplyScalar(cos(round)).addScaledVector(level, sin(round)), dir = off.clone().addScaledVector(along, size ? .8 : .45).normalize(), end = foot.clone().addScaledVector(dir, out + girth(u)).add(new Vector3(0, size ? .16*out : .08*out*roll(), 0));
    const wide = Math.min(.5*girth(u), .014 + .03*out);
    if (!size) { windTwig(b, stem.id, foot, along, end, wide, deadBark[n%2 ? 1 : 0], 3, 2.4*roll()); continue; }
    if (!clear(end, .1)) continue;
    windTwig(b, stem.id, foot, along, end, wide, limbBark[1], 2, 1.6*roll());
    const twig = new CatmullRomCurve3([foot, foot.clone().lerp(end, .5), end]);
    windPad(b, end.toArray() as P, size, downWind(Math.atan2(dir.z, dir.x), .25), light + (cos(round) > 0 ? 1 : 0), .2*roll(), .62, .1, k + .37 + .11*n, {path: twig, u: .95, id: stem.id, least: .6});
  }
}
export function leaning(b:Pen){
  const {stem: f, height, radius}=OLD_PINES.leaning_pine;
  const wood=nextId();
  boulder(b,[0,-.41,.31],2.03,'#746155');
  pineRoots(b,.61,wood,livingBark,f,'leaning_pine',{1:.07,6:.05,8:-.07});
  const stem=pineTrunk(b,f,radius,height,livingBark,wood);
  recut(b,0,2.26,()=>WINDBLOWN.forEach((bough,i)=>windBough(b,stem,bough,i)));
  recut(b,0,2.27,()=>windLeader(b,stem));
  for(const [t,a,len] of [[.25,1.9,.5],[.3,2.75,.34],[.455,2.2,.7],[.59,2.2,.4]])stub(b,stem,t,a,len,deadBark);
  const old=grownLimb(b,stem,.29,-2.216,[f(.29),polar(f(.29),.55,-2.216,-.03),[-1.22,3.13,-4.16],[-1.84,3.43,-4.87]],.13,.018,deadBark);
  const twig=old.getPointAt(.62).toArray() as P;
  limb(b,[twig,polar(twig,.42,-1.4,.1),polar(twig,.86,-1.7,.36)],.042,deadBark[1]);
  // Two tussocks of sedge in the lee of the roots.
  sedge(b,[.5,.3,1.97],26,.86,.43);
  sedge(b,[1.21,.32,1.74],12,.62,.17);
}

// A blaze: the bark chopped away down to the sapwood, `high` metres up the stem. The cut lies on the wood itself. Strokes of the
// axe run across it, the bark round it has a torn amber edge, and gum has run from its foot. An old one has gone grey, and
// the tree has begun to close over it.
function chopped(b: Pen, stem: Stem, high: number, a: number, wide: number, tall: number, seed: number, old = false) {
  const n = 24, id = nextId(), R = stem.radius(high/stem.height)*1.06;
  const spot = ([u, v]: number[], lift: number): P => stem.skin((high + tall*v)/stem.height, a + wide*u/R, lift);
  // Narrower towards the foot, with a torn shoulder where the bark was levered off.
  const edge = (q: number, k = 1) => {
    const torn = k*(1 + .05*sin(q*5 + high*3) + .035*sin(q*9 + 1) + .02*sin(q*17 + high));
    return [Math.sign(cos(q))*Math.abs(cos(q))**.78*torn, Math.sign(sin(q))*Math.abs(sin(q))**.86*torn];
  };
  // The strokes fell one under the other. Each left a level hollow, and the wood is darkest where a stroke stopped.
  const m = old ? 7 : tall > .5 ? 14 : 8, l = 6, first = b.c.length;
  const cut = seq(m + 1, i => {
    const q = (i/m - .5)*(tau/2 - .24), right = edge(q), left = edge(tau/2 - q);
    return seq(l + 1, j => [left[0] + (right[0] - left[0])*j/l, left[1] + (right[1] - left[1])*j/l]);
  });
  b.grid(cut.map((row, i) => row.map((at, j) => vec(spot(at, .03 - (i%2 ? .011 : 0) + .006*chip(i, j))))), () => cream, () => id,
    {kind: K.WOOD, tex: (i, j) => [tall*cut[i][j][1], 1.7*wide*cut[i][j][0], 0, seed]});
  const [sap, heart, stain, rim] = (old ? ['#a2835f', '#b59872', '#83694c', '#5f4633'] : ['#f3d6a0', '#fdebc2', '#dfb273', '#cf8a45']).map(tone => new Color(tone));
  const pigment = cut.map((row, i) => row.map(([, v], j) => {
    const near = Math.max(Math.abs(2*j/l - 1), Math.abs(v));
    return sap.clone().lerp(heart, .8*chip(j, 5 + Math.floor(i/3))).lerp(stain, (i%2 ? .42 : 0) + .3*ease(.2, -1, v)).lerp(rim, .7*ease(.78, 1.02, near));
  }));
  let c = first;
  for (let i = 0; i < m; i++) for (let j = 0; j < l; j++) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) {
    pigment[i + x][j + y].toArray(b.c, c);
    c += 3;
  }
  const lip = old ? ['#7a5540', '#8d6348', '#5b3c2e'] : ['#d7934c', '#8a4d2f', '#5a3629'];
  b.grid([[.965, .03], [1.03, .056], [1.09, .048], [1.19, -.012]].map(([k, lift]) => seq(n + 1, j => vec(spot(edge(tau*j/n, k), lift + (.01*sin(j*2.3) + .008*sin(j*5.1))*(lift > .04 ? 1 : 0))))),
    i => lip[i], () => stem.id, {kind: K.BARK, tex: (i, j) => [tau*j/n*(wide + tall)*.3, i*.05, 0, high]});
  if (old || tall > .5) return;
  // Gum has welled up at the foot of the lower cut and run down the bark in one drop.
  const top = edge(-half - .09, 1.06);
  b.sheet(5, 2, (i, j) => {
    const t = i/5, broad = [.016, .011, .009, .012, .019, .002][i];
    return stem.skin((high + tall*(top[1] - .5*t))/stem.height, a + (wide*top[0] + .012*sin(t*4 - .9) + (j - 1)*broad)/R, j === 1 ? .05 - .012*t : .02);
  }, i => ['#e8a650', '#d98f3a', '#cd7f31', '#d88d38', '#efb863'][i], K.PLAIN);
}

export function blaze(b:Pen){
  const {stem: f, height, radius, limbs}=OLD_PINES.blaze;
  const wood=nextId();
  pineRoots(b,.53,wood,livingBark,f,'blaze',{0:-.12,3:-.1},[6,7]);
  const stem=pineTrunk(b,f,radius,height,livingBark,wood);
  for(const [t,a,len,h,light,fill] of limbs)spray(b,stem,t,a,len,h,light,fill);
  for(const [t,a,len] of [[.235,.5,.42],[.29,-2.5,.6],[.33,1.9,.36],[.555,-.35,.95],[.585,2.7,.62],[.61,1.1,.4]])stub(b,stem,t,a,len,deadBark);
  const crown = f(1);
  const lead = polar(crown,.64,.18,.16), side = polar(crown,.42,2.9,.02);
  const leader = pineLimb(b,[add(crown,0,-.35),polar(crown,.2,.18,.12),lead],.085,.03);
  pineLimb(b,[add(crown,0,-.3),polar(crown,.2,2.9,-.02),side],.06,.024);
  const flag = polar(lead,.88,.3,-.26);
  // The leader ends in a point: the twig that goes on from it starts a little further back, in the wood.
  pineLimb(b,[leader.getPoint(.82).toArray() as P,polar(lead,.45,.24,-.2),flag],.045,.018);
  pineTip(b,lead,1.2,.18,2);
  pineTip(b,flag,.82,.18,1);
  pineTip(b,side,.62,2.9,1);
  // The leader ends in a tuft of its own, between the two. It rolls its own dice.
  const crownDice = b.rand;
  b.rand = rng(1538);
  pineTip(b,add(crown,0,.1),.56,1.7,2);
  // The last shoot of the stem carries it.
  recut(b,0,1.538,()=>pineLimb(b,[add(crown,0,-.25),add(crown,.02,-.06,.01),add(crown,0,.1)],.05,.012,limbBark,undefined,3,4));
  b.rand = crownDice;
  chopped(b,stem,2.04,-1.61,.33,.6,.859);
  chopped(b,stem,.95,-1.59,.25,.3,.052);
  chopped(b,stem,1.319,-.596,.19,.34,.052,true);
  // Preserve the original ground layout independently of needle count.
  // These rocks and roots define the landmark's collision footprint.
  const tree = b.rand;
  b.rand = rng(2272097180);
  for(let i=0;i<18;i++)b.block(polar([0,.044,-.52],.61+.89*b.rand(),i*2.4),[.22,.053,.1],i%3?cream:hemp,K.WOOD,[.18,i,.31]);
  for(let i=0;i<5;i++)boulder(b,[-1.17-i*.25,.14,.52*sin(i)],.41+.29*b.rand());
  b.rand = tree;
}

function jag(b:Pen,p:P,a:number,length:number,r:number,c:string){
  const knee=polar(p,length*.57,a,.19+.1*length);
  const q=polar(p,length,a+.19,.54+.33*length);
  limb(b,[p,knee,q],r,c,.026);
  limb(b,[knee,polar(knee,.42,a-1,.48),polar(knee,.78,a-1,.92)],r*.46,c);
  limb(b,[mix(knee,q,.71),polar(q,.43,a+1.24,.27)],r*.27,c);
}
// Dead wood without its bark, grey-brown and lit along its back, so that the grain shows against a bright sky. `radii` one for each point.
const bleached = ['#b39c83', '#8c7560', '#66554a', '#a08970'];
function deadWood(b: Pen, points: P[], radii: number[], id: number, n: number, m: number) {
  const path = new CatmullRomCurve3(points.map(vec)), long = path.getLength(), seed = b.rand();
  const thick = (u: number) => { const t = u*(radii.length - 1), k = Math.min(radii.length - 2, Math.floor(t)); return radii[k] + (radii[k + 1] - radii[k])*(t - k); };
  b.grid(seq(n + 1, i => {
    const u = i/n, p = path.getPointAt(u), along = path.getTangentAt(u), side = along.clone().cross(new Vector3(0, 1, 0)).normalize(), top = side.clone().cross(along), w = thick(u)*(1 + .07*sin(i*2.6 + seed*9));
    return seq(m + 1, j => p.clone().addScaledVector(top, w*cos(tau*(j%m)/m)).addScaledVector(side, -w*sin(tau*(j%m)/m)));
  }), (i, j) => bleached[cos(tau*(j + .5)/m) < -.6 ? 2 : (i + 2*j)%7 === 1 ? 3 : j%2], () => id, {kind: K.BARK, tex: (i, j) => [i/n*long*.5, j*tau/m*radii[0]*.9, 0, seed]});
  return path;
}
// Where such a bough broke: a pale heart that narrows out of the wood and stands open in splinters, no two alike.
function torn(b: Pen, end: P, way: Vector3, r: number, id: number, reaches: number[]) {
  const run = way.clone().normalize(), side = run.clone().cross(new Vector3(0, 1, 0)).normalize(), top = side.clone().cross(run);
  const at = (out: number, q: number, w: number) => vec(end).addScaledVector(run, out).addScaledVector(top, w*cos(q)).addScaledVector(side, -w*sin(q));
  b.grid([[-.6*r, .97*r], [.9*r, .74*r], [1.5*r, .1*r]].map(([out, w]) => seq(6, j => at(out + (j%5%2 ? .35*r : 0)*(w < r*.9 ? 1 : 0), tau*(j%5)/5, w))), (_, j) => fresh[[0, 2, 1, 0, 2][j]], () => id, {kind: K.WOOD, tex: (i, j) => [i*r, j*r, 0, .4]});
  for (const [k, long] of reaches.entries()) { const q = .5 + k*tau/reaches.length; splinter(b, at(.2*r, q, .5*r).toArray() as P, at(long, q + .3, (.5 + .2*(k%2))*r).toArray() as P, .55*r, fresh[k%3], id, .06*sin(k*2.3)); }
}
// The low limb of the struck pine that the storm broke. A stout stub stands out from the stem with its pale heart torn open, and under it the
// rest of the limb hangs straight down by a strap of its own bark, its broken head up, with the stumps of a few twigs on it.
function hung(b: Pen, p: P, a: number, long: number, r: number, drop: number) {
  const id = nextId(), end = polar(p, long, a + .04, .1*long);
  deadWood(b, [p, polar(p, .16, a, .03), polar(p, .55*long, a - .05, .1*long), end], [1.5*r, 1.12*r, .95*r, .86*r], id, 4, 7);
  torn(b, end, new Vector3(cos(a), .32, sin(a)), .84*r, id, [.55, .24, .38]);
  // The bough: one line with a slight bend in it, thinning evenly to a snapped end.
  const head = polar(end, .2, a, -.42), low = polar(head, .24*drop, a - .1, -drop), piece = nextId();
  const line = deadWood(b, [head, polar(head, .15*drop, a, -.45*drop), low], [.82*r, .54*r, .2*r], piece, 6, 6);
  torn(b, head, line.getTangentAt(0).negate(), .82*r, piece, [.28, .44, .18]);
  splinter(b, low, polar(low, .07, a, -.24), .22*r, fresh[1], piece, .05);
  // Its twigs grew towards its tip, so they point down now, and all of them are snapped.
  for (const [u, turn, reach, fall] of [[.34, .25, .5, -.42], [.55, 2.9, .4, -.36], [.74, -.2, .3, -.3]]) {
    const from = polar(line.getPointAt(u).toArray() as P, .3*r, a + turn), knee = polar(from, .5*reach, a + turn, .42*fall);
    deadWood(b, [from, knee, polar(knee, .5*reach, a + turn + .35, .58*fall)], [.3*r, .2*r, .07*r], piece, 3, 4);
  }
  // The strap: bark from the under-side of the stub, over the gap and down the bough on the side of the stem. A thinner one has torn half through.
  const strap = (points: [P, number][], tone: string) => b.grid(points.map(([q, w]) => seq(4, j => { const t = tau*(j%3)/3 + half; return vec(polar(polar(q, .28*w*sin(t), a), w*cos(t), a + half)); })), (_, j) => j === 1 ? bleached[2] : tone, () => piece, {kind: K.BARK, tex: (i, j) => [i*.16, j*r*.7, 0, .6]});
  strap([[polar(end, -.34, a, -.98*r), .5*r], [polar(end, -.03, a, -.98*r), .62*r], [polar(head, -.55*r, a, .1), .55*r], [polar(head, -.72*r, a, -.2), .6*r], [polar(head, -.5*r, a, -.52), .16*r]], '#7d5a42');
  strap([[polar(end, -.12, a, -.6*r), .26*r], [polar(end, .11, a - .1, -1.4*r), .2*r], [polar(head, 0, a, -.12), .24*r]], fresh[1]);
}
// A dead limb of the struck pine: its bearing, how far it reaches, the slope it leaves at, how much that slope turns on its way (down
// under its own weight, or up as it did when it still grew towards the light), how far it swings aside, how stout it is and whether the
// storm has snapped it (`reach`: how far the splinters stand out, `hangs`: how long the bough is that hangs from the break, see `hung`). Each fork: where it leaves, to which side, how long it is and how it slopes.
interface Dead { a: number; long: number; lift: number; turn: number; swing: number; r: number; snapped?: boolean; reach?: number; hangs?: number; forks?: [at: number, side: number, long: number, lift: number][] }
function dead(b: Pen, p: P, {a, long, lift, turn, swing, r, snapped, reach = 1, hangs, forks = []}: Dead, c: string) {
  const tones = [c, ash, '#27242a', c];
  // What stood here once was made of five straight pieces.
  recut(b, 5, a + long + lift, () => {
    if (hangs) { hung(b, p, a, long, r, hangs); return; }
    // It grew in fits and starts: no two lengths of it are alike, and there is a crook between them.
    const parts = [.2, .34, .22, .24], line: P[] = [p];
    let t = 0;
    for (const [i, part] of parts.entries()) {
      const pitch = lift + turn*(t + part/2) + (i%2 ? -.16 : .12)*(1 - i*.15), way = a + swing*(sin(2.6*t + .4) - .4) + (i%2 ? .13 : -.1)*Math.sign(swing || 1);
      line.push(polar(line[i], part*long*cos(pitch), way, part*long*sin(pitch)));
      t += part;
    }
    const end = snapped ? .66*r : .01, main = pineLimb(b, line, r*1.15, end, tones, undefined, long > .9 ? 8 : 5, 5);
    const girth = (u: number) => end + (r - end)*(1 - u)**.85;
    // Torn, not sawn.
    if (snapped) tear(b, mix(line[3], line[4], .9), main.getTangentAt(1), .72*r, a + long, main.id, c, reach);
    for (const [at, side, reach, up] of forks) {
      const from = main.getPointAt(at), way = main.getTangentAt(at), foot = from.toArray() as P, bearing = Math.atan2(way.z, way.x) + side;
      const knee = polar(foot, .42*reach*cos(up - .25), bearing, .42*reach*sin(up - .25)), far = polar(knee, .58*reach*cos(up + .3), bearing - .45*side, .58*reach*sin(up + .3));
      pineLimb(b, [foot, knee, mix(knee, far, .55), far], .7*girth(at), .008, tones, {id: main.id, at: from, way, stout: girth(at)}, 5, 4);
    }
  });
}
// How the limbs stand on the charred side of the stem, by the share of its height: a snapped one low down, a long one that hangs, one
// that still forks, stubs between them, and bare wood where the bolt ran.
const CHARRED: [t: number, limb: Dead][] = [
  [.235, {a: 2.85, long: .62, lift: -.1, turn: -.6, swing: .3, r: .14, snapped: true, reach: 1.3}],
  [.33, {a: 3.25, long: 1.05, lift: .3, turn: -.35, swing: .3, r: .155, hangs: 1.65}],
  [.395, {a: 2.6, long: .36, lift: .5, turn: .2, swing: -.2, r: .1, snapped: true}],
  [.535, {a: 3.05, long: 1.25, lift: .1, turn: 1.05, swing: -.4, r: .135, snapped: true, reach: 1.3, forks: [[.4, .95, .9, .15]]}],
  [.59, {a: 2.5, long: .9, lift: -.35, turn: -.3, swing: .4, r: .075}],
  [.735, {a: 3.3, long: .95, lift: .75, turn: -.9, swing: .35, r: .125, snapped: true, reach: 1.3}],
];
// And on the fallen top, by the share of its length. The rules stop a walker at these (`LANDMARK_FOOTPRINTS`): bearings and lengths were
// chosen so that together they fill the outline that was measured, and none reaches out of it.
const FALLEN: [along: number, limb: Dead][] = [
  [.28, {a: 4.94, long: 2.3, lift: .69, turn: -.39, swing: -.37, r: .13, forks: [[.41, -.85, .9, .1]]}],
  [.34, {a: 2.04, long: 2.06, lift: .8, turn: -.6, swing: .2, r: .12, forks: [[.43, -.7, .97, .19], [.64, .99, .93, .14]]}],
  [.46, {a: 5.04, long: 2.28, lift: .48, turn: -.92, swing: .37, r: .13, forks: [[.4, .89, 1.12, -.24], [.64, .96, .89, .14]]}],
  [.36, {a: 1.18, long: 1.75, lift: .31, turn: -.09, swing: .2, r: .11, snapped: true, reach: .8}],
  [.53, {a: 2.11, long: 2.29, lift: .56, turn: -.13, swing: -.29, r: .12, forks: [[.51, -.8, .92, -.45], [.72, .78, .62, .42]]}],
  [.54, {a: 4.36, long: 1.75, lift: .78, turn: -.74, swing: .31, r: .1, snapped: true, forks: [[.51, -.65, .84, .98]]}],
  [.62, {a: 3.95, long: 2.41, lift: .73, turn: -.63, swing: -.22, r: .115, forks: [[.38, .93, .8, .51], [.75, 1.02, 1.16, -.47]]}],
  [.71, {a: 2.17, long: 2.29, lift: 1.09, turn: -.24, swing: -.54, r: .1, forks: [[.45, .71, .89, -.2]]}],
  [.73, {a: 1.05, long: .53, lift: .83, turn: .05, swing: .21, r: .08, snapped: true}],
  [.84, {a: 4.43, long: 1.93, lift: .33, turn: .03, swing: -.45, r: .09, forks: [[.4, .86, .91, .73]]}],
  [.85, {a: 2.3, long: 1.95, lift: .33, turn: .05, swing: -.18, r: .08, forks: [[.47, -.97, .58, .49]]}],
  [.9, {a: 4.04, long: 1.64, lift: .19, turn: .17, swing: -.52, r: .07, forks: [[.33, .73, .54, .83]]}],
  [.5, {a: 4.8, long: 1.3, lift: .35, turn: -.9, swing: .2, r: .09}],
  [.13, {a: 1.8, long: .4, lift: .9, turn: .1, swing: .2, r: .1, snapped: true, reach: .6}],
];
export function struck(b:Pen){
  const {stem: f, height, radius, limbs}=OLD_PINES.struck_pine;
  for(const [x,z,r] of [[0,0,1.82],[1.25,-.33,1.023],[-1.02,.54,.91],[-.51,-1.31,.787]])boulder(b,[x,-r*.32,z],r,char);
  const wood=nextId(), scorched=['#39343a',ash,'#2f2b32','#4a4247'];
  const halfBurnt:Bark=(t,a,roll)=>cos(a+.12+.3*sin(t*9))>.34+.3*(roll-.5)
    ? livingBark(t+.1,a,roll) : scorched[Math.floor(roll*97)%4];
  pineRoots(b,.62,wood,halfBurnt,f,'struck_pine',{0:.06,1:.05,4:.05,8:.03});
  const stem=pineTrunk(b,f,radius,height,halfBurnt,wood,true,2.643);
  for(const [t,a,len,h,light,fill] of limbs)spray(b,stem,t,a,len,h,light,fill,.12);
  for(const [t,a,len] of [[.22,.9,.5],[.31,-.8,.42],[.37,1.5,.6]])stub(b,stem,t,a,len,deadBark,true);
  // Preserve the fallen branch, splinters and charred breaks.
  const tree = b.rand;
  b.rand = rng(939065782);
  // Four stood here. Their dice fall as before, and what is drawn now takes none of them.
  for(let i=0;i<4;i++){ b.rand(); recut(b,5,i,()=>{}); }
  const dice = b.rand, seeds = (b as OpenPen).seedRand;
  b.rand = rng(431); (b as OpenPen).seedRand = rng(432);
  for(const [t,limb] of CHARRED)dead(b,polar(f(t),.72*stem.radius(t),limb.a),limb,char);
  b.rand = dice; (b as OpenPen).seedRand = seeds;
  const torn:P[]=[[-.46,.51,.22],[-2.64,.5,.82],[-5.42,.62,1.42],[-7.1,.85,1.76],[-9.2,.98,2.21]];
  limb(b,torn,.411,char,.145);
  for(let i=0;i<11;i++){
    // Eleven limbs in two shapes stood here (`FALLEN` has the new ones). The splinters after them roll the same dice.
    recut(b,5,i,()=>{});
    const base=polar(torn[0],.268,i*2.4,.14*sin(i));
    const tip=add(base,.17,.54+b.rand()*1.91,.22*sin(i));
    recut(b,1,i+.5,()=>splinter(b,base,tip,.13,i%3?hemp:cream,nextId(),.05*sin(i*2.7)));
  }
  const rest = b.rand, grain = (b as OpenPen).seedRand;
  b.rand = rng(433); (b as OpenPen).seedRand = rng(434);
  for(const [u,limb] of FALLEN)dead(b,mix(torn[Math.min(3,Math.floor(u*4))],torn[Math.min(3,Math.floor(u*4))+1],u*4-Math.min(3,Math.floor(u*4))),limb,ash);
  // Its thin end tore off too.
  tear(b,torn[4],vec(torn[4]).sub(vec(torn[3])),.15,9.2,nextId(),char,.4);
  b.rand = rest; (b as OpenPen).seedRand = grain;
  // A ragged pale cut follows the trunk all the way through the stripped side.
  b.sheet(41,6,(i,j)=>{
    const t=i/42,a=2.643+.33*sin(t*15)+.13*cos(t*49);
    const r=.59*(1-.77*t+.39*(1-t)**15);
    return polar(f(t),r*(1.11+.043*sin(i*4+j)),a+(.33+.11*cos(i))*(j-3));
  },(_,j)=>[ink,'#bc733e',cream,'#f6c275','#9a5932',ink][j],K.WOOD);
  for(let i=0;i<7;i++){
    // Three long splinters and four short ones stand up out of the break, the way the grain runs. Two dice for each fall as they did.
    const p=polar(f(.933),.13,i*2.4),lean=.2+.24*b.rand(),long=[2.05,.75,1.5,.5,1.05,.65,1.75][i]*(.88+.2*b.rand());
    recut(b,1,i+.7,()=>splinter(b,p,add(p,-lean*long+.1*cos(i*2.4),long,.14*long*sin(i*2.4)),[.21,.21,.18,.22,.18,.2,.17][i],i%3===1?char:fresh[i%3],wood,.07*cos(i*3.1)));
  }
  b.rand = tree;
}

export function snags(b:Pen, onIsland=false){
  const trees=[[-6,-2,11],[-2.5,3,8],[1.5,-3.5,12.5],[4.5,1.5,7],[7,-1,9.5],[-4,6,6],[2,6.5,10]];
  trees.forEach(([x,z,h],i)=>{
    const f=(t:number):P=>[x+t*t*cos(i*13.4)+sin(t*9+i)*.13,h*t,z+t*sin(i)];
    trunk(b,f,.39,[char,'#27242a',ash,'#48403e'],true);
    roots(b,f(0),.44,char);
    for(let j=0;j<6;j++)jag(b,f(.33+.111*j),j*2.37+i,.79+1.37*b.rand(),.13,char);
    for(let j=0;j<4;j++){
      const p=polar(f(.932),.111,1.58*j);
      b.beam(p,polar(p,.41*b.rand(),j,.43+1.24*b.rand()),.091,j%3?char:'#cd9761',{r2:.01},5);
    }
    b.stroke(seq(8,j=>polar(f(.61+j*.051),.39*(1.11-.785*(.61+j*.051)),i+.12*sin(j))),.045,'#bd8c59');
  });
  b.branch([-7,.31,3.5],[3,.39,4.2],.31,ash,.25);
  for(let i=0;i<22;i++){
    // Leave room to gather the spruce between the two eastern snags on Blue Burn.
    const p:P=onIsland && i===21 ? [-7.2,.19,4] : onIsland && i===8 ? [-6,.19,-1]
      : [7.8*sin(i*2.41),.19,5.8*cos(i*4.3)+1.2];
    for(let j=0;j<4;j++){
      const tip=polar(p,.52,j*1.5,.41+b.rand()*.61);
      limb(b,[p,tip],.061);
      fruitTip(b,tip,.69,j,i%2);
      for(let k=0;k<4;k++) b.oval(polar(tip,.59,j+k*.38,.24+.18*sin(k)),[.118,.125,.12],k%2?'#454576':'#65789d',zero,THIN,K.PLAIN,6);
    }
  }
}

function apple(b:Pen,p:P,r:number){
  const c=b.rand()<.19?'#ec8627':b.rand()<.5?'#cd3020':'#af2122';
  b.oval(p,[r,r*.97,r],c,zero,undefined,K.PLAIN,8);
  b.oval(add(p,-.38*r,.42*r,.78*r),[r*.17,r*.26,r*.13],'#ffbb54',zero,THIN,K.PLAIN,6);
  b.stroke([p,add(p,.35*r,1.44*r)],r*.09,bark);
  leaf(b,add(p,0,r),add(p,-1.25*r,1.56*r,.36*r),r*.38,'#82902e',.66);
}

export function orchard(b:Pen){
  const {ground}=siteOf('orchard_rows');
  for(const [x,z,size,d] of [[-4.6,-1.8,1.25,1],[4.2,2.6,1.15,-1]]){
    const p:P=[x,ground(x,z),z],q=add(p,.41*d,1.41*size,.13);
    roots(b,p,.38);
    limb(b,[p,add(p,-.12*d,.71),q],.39,bark,.249);
    for(let j=0;j<7;j++){
      const a=j*2.39+d, tip=polar(q,j===6?.19:size*(1.31+.53*b.rand()),a,j===6?2.67:1.25+.75*b.rand());
      const elbow=add(mix(q,tip,.53),0,-.34,.17*sin(a));
      limb(b,[q,elbow,tip],.18,bark,.083);
      fruitTip(b,add(tip,0,.22),1.57,a,0);
      for(let k=0;k<6;k++){
        const t=a+k*1.06,s=polar(tip,1.15,t,.29+.53*sin(2*k+j));
        limb(b,[elbow,mix(tip,s,.54),s],.068);
        fruitTip(b,s,.79+.311*b.rand(),t,+(s[1]>tip[1]+.4));
        const end=polar(s,.647,t,-.288);
        if(k<3||k===5){
          b.stroke([s,end],.024,bark);
          apple(b,add(end,0,-.205),.166);
          if(k===1)apple(b,add(end,.216,-.124,.21),.132);
        }
        if(k%2===0)for(let u=0;u<5;u++)leaf(b,end,polar(end,.396,u*1.24,.24*cos(u)),.109,'#acb241',u*.77);
      }
    }
    for(let j=0;j<12;j++){
      const at=polar(p,.66+b.rand()*1.88,j*2.4);
      if(j%2)apple(b,add(at,0,.14),.144);
      else for(let k=0;k<7;k++) leaf(b,at,polar(at,.431,k,.22+.17*sin(k)),.094,'#95a546');
    }
  }
  // The ladder, its rungs and the split-ash picking basket sit together at the lower tree.
  const foot:P=[-2.21,ground(-3.2,-.4),.26],top=add(foot,-1.39,3.14,-1.4);
  const at=(s:number,t:number)=>add(mix(foot,top,t),s*.34,0,-s*.23);
  for(const s of sides)b.branch(at(s,0),at(s,1),.069,'#be7333',.06);
  for(let j=1;j<=8;j++)b.branch(at(-1,j*.111),at(1,j*.111),.052,hemp);
  const base=add(foot,.91,0,.21);
  b.form(base,[[0,.31,.31],[.51,.429,.429],[.51,.39,.39],[.3,.32,.32]],(_,j)=>j%2?hemp:'#bb7435',K.CANE);
  for(let j=0;j<5;j++)b.band(add(base,0,.025+j*.12),.319+.028*j,.025,j%2?'#975434':bark);
  b.stroke(seq(13,i=>add(base,.427*cos(i*tau/24),.47+.46*sin(i*tau/24))),.03,bark);
  for(let j=0;j<6;j++)apple(b,polar(base,j===5?0:.266,j*1.256,j===5?.613:.48),.154);
}

export function reeds(b:Pen){
  for(let i=0;i<19;i++){
    const a=i*2.4,r=Math.sqrt((i+.3)/19);
    const p:P=[4.81*r*cos(a),0,3.12*r*sin(a)],h=1.42+.94*b.rand()-.16*p[2];
    for(let j=0;j<18;j++){
      const t=j*2.4,v=polar(p,b.rand()*.446,t),height=h*(.48+.47*b.rand());
      const reach=.29+.77*b.rand(),w=.053+.072*b.rand();
      const c=['#4e672f','#818832','#a8ab42','#c19432','#728539'][j%5];
      const blade=(k:number,l:number):P=>{
        const s=k/8,f=sin(2.02*s)*height;
        const q=polar(v,s**1.7*reach,t,f);
        return polar(add(q,.299*s*s,l===1?w*.37:0),w*(l-1)*(1-s**4),t+1.571);
      };
      b.sheet(8,2,blade,(_,k)=>k?c:'#566d36',K.LEAF,j%4?THIN:nextId());
      if(j%3===0)b.stroke(seq(7,k=>blade(k,1)),.012,hemp);
    }
    for(let j=0;j<3;j++){
      const q=polar(p,.38,j*2.094),end=add(q,.393+.28*cos(i+j*2),h+.36*sin(j*2+i),.22*cos(i));
      b.beam(q,end,.03,'#76873f',{r2:.018,id:THIN});
      const low=mix(q,end,.81),up=mix(q,end,1.016);
      b.beam(low,up,.08,j===0?'#a45a24':'#6b3620',{r2:.072,kind:K.CANE},8);
      b.beam(up,mix(q,end,1.083),.016,hemp,{id:THIN});
      b.stroke([add(low,-.025,.043,.076),add(up,-.026,-.05,.069)],.009,'#d69a4e');
    }
  }
  for(const [x,z] of [[-2,3.34],[-1,2.77],[2,3.03],[4.02,.987],[-4.88,.79],[.697,2.85]]){
    for(let k=0;k<3;k++){
      const p=polar([x,.001*k,z],.53,k*2.1);
      b.sheet(2,19,(i,j)=>polar(p,.36*i,j*.306,.013*i+.02*sin(j)),k%2?'#538052':'#708e46',K.LEAF);
      if(!k){
        for(let j=0;j<9;j++)leaf(b,p,polar(p,.242,j*.697,.186+.14*sin(2.11*j)),.085,cream,j*.25);
        b.oval(add(p,0,.119),[.117,.146,.117],'#ffc644');
      }
    }
  }
}
