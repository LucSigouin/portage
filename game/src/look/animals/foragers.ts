/** Summer coats. Both neighbours sit up to listen, with their weight on the
 * folded hind feet. The chest, ears and hands follow the head into a nibble. */
import { coatSurface, redGrain } from './forager-fur.ts';
import { Euler, Quaternion, Vector3 } from 'three';
import { KIND } from '../b2/detail.js';
import { nextId, THIN } from '../b2/geo.js';
import type { Builder } from '../b2/geo.js';
import { Parts, bindSkin, buildModel, hash01 } from './rig.ts';
import type { Act, Model, Pose, Triple } from './rig.ts';
import { ease, easeRings, emitGrid, gridNormals, loft, mixRgb, noise3, PAINTED, rgb, scaleRgb } from './sculpt.ts';
import type { Rgb, Ring } from './sculpt.ts';

const RED = { back: rgb('#ad4624'), chin: rgb('#ffe5b3'), shade: rgb('#632429'), light: rgb('#ea873c') };
const BROWN = { back: rgb('#795039'), chin: rgb('#ffedcd'), shade: rgb('#392831'), light: rgb('#c99054') };
const ink = rgb('#281f29');
const pen = { kind: KIND.PLAIN, flat: true, id: THIN } as const;

// Dimensions below in millimetres. Shorter hair and a finer undercoat than
// the big animals, but in the same painted material and the same single mesh.
function point(x: number, y: number, z: number): Triple {
  return [x / 1000, y / 1000, z / 1000];
}

function ring(x: number, y: number, z: number, width = 0, depth = width, lift = 0): Ring {
  return { at: point(x,y,z), rx: width / 1000, ry: depth / 1000, lift: lift / 1000 };
}

function fur(seed: number, around: number, steps = 2, id = nextId()) {
  return {
    kind: PAINTED.FUR, seed, around, steps, id,
    frame: (_: Triple, _along: number, [u, v]: [number, number]): [number, number] => [u * 4, v * 6],
  };
}

function ticking(colour: Rgb, [x,y,z]: Triple): Rgb {
  return scaleRgb(colour, .79 + .42 * noise3(x * 62, y * 93, z * 79));
}

function chest(b: Builder, hare: boolean, id: number): void {
  const coat = hare ? BROWN : RED;
  coatSurface(b,hare,coat,id);
  if (hare) {
    // White flag of a snowshoe hare. The soft end turns up from
    // the rump, while the underside disappears into the belly fur.
    const tail = Array.from({ length: 9 }, (_,i) => {
      const angle = -.86 + i*(Math.PI/2+.86)/8;
      const u = Math.sin(angle), w = i===8 ? 0 : Math.cos(angle);
      return ring(2+3*u,144+24*u,202+46*u,47*w,45*w);
    });
    loft(b,tail,
    ({ normal,point:p,along }) => {
      const saddle = ease(.18,.88,normal[1]) * ease(.93,.51,along);
      return ticking(mixRgb(coat.chin,coat.light,saddle*.52),p);
    },{...fur(.8,17,1),frame:([x,y,z])=>[3*(y+z),3*x+.83*(y-z)],
      bend:([x,y,z],n)=>n.set(x-.002,y-.144,z-.202).normalize()});
  }
}

// Project each eyelid onto the same sections as the skull. The eye follows
// the cheek's slope all the way to the canthus, even in a three-quarter view.
function eye(b: Builder, skull: Ring[], h: number, z: number, hare: boolean, s: number): void {
  const rows = easeRings(skull,2);
  const cx = hare ? -50 : -47.5, cy = hare ? 14 : 10.5;
  const width = hare ? 19 : 14.1, height = hare ? 17.2 : 15.1;
  const surface = (y: number, d: number, lift: number): Vector3 => {
    const front = rows.findIndex(r => r.at[2] * 1000 >= z + d);
    const l = rows[front - 1], r = rows[front];
    const t = ((z + d) / 1000 - l.at[2]) / (r.at[2] - l.at[2]);
    const radius = (key: Ring): number => {
      const dy = (h + y) / 1000 - key.at[1];
      const v = dy / (key.ry + (dy > 0 ? key.lift ?? 0 : 0));
      return key.rx * Math.sqrt(Math.max(0,1 - v*v)) * (1 - (key.ridge ?? 0) * Math.max(0,v)**2);
    };
    return new Vector3(s * ((1-t) * radius(l) + t * radius(r) + lift / 1000), (h+y)/1000, (z+d)/1000);
  };
  const iris = rgb(hare ? '#be7637' : '#9e4f23');
  const pupil = rgb('#12101e');
  const sky = rgb(hare ? '#647297' : '#637496');
  const centre = surface(cy,cx,-18);
  const P: Vector3[][] = [], N: Vector3[][] = [], C: Rgb[][] = [], T: [number,number][][] = [];
  const lens = (x: number,y: number,glow = 0) => surface(
    cy + height * (y * (1 - .12*x*x) + .11 * x),
    cx + x * width + (hare ? 2.1*y : 3.2*y), .85 + (hare ? 5.3 : 4) * (1 - x*x - y*y) + glow);
  const facets = hare ? 20 : 18;
  for (const span of (hare ? [0,.49,.73,.89,1,1.14] : [0,.54,.76,.93,1,1.15])) {
    const points: Vector3[] = [], normals: Vector3[] = [], colours: Rgb[] = [], tex: [number,number][] = [];
    for (let i = 0; i <= facets; i++) {
      const angle = i * Math.PI / (facets/2);
      const x = span * Math.cos(angle), y = span * Math.sin(angle);
      const p = lens(x,y,span > 1 ? (hare ? 1.95 : 1.42) : 0);
      points.push(p);
      normals.push(p.clone().sub(centre).normalize());
      const glass = mixRgb(pupil,sky,.85 * ease(.22,.9,y));
      const bronze = mixRgb(glass, iris, ease(.4,.72,span) * ease(.6,-.55,y));
      const coat = hare ? BROWN : RED;
      const rim = mixRgb(coat.shade, coat.chin, .31+.69*ease(1,.23,Math.abs(x)));
      colours.push(span > 1 ? rim : mixRgb(bronze,ink,ease(.78,1,span)));
      tex.push([0,0]);
    }
    P.push(points); N.push(normals); C.push(colours); T.push(tex);
  }
  emitGrid(b,P,N,C,T,THIN,KIND.PLAIN,.13,s > 0);
  // A fleck of reflected sky hugs the cornea, even on the far eye.
  const glint = [0,1].map(span => Array.from({ length: 11 },(_,i) => {
    const a = i * Math.PI / 5;
    return lens((hare ? -.28 : -.31)+.14*span*Math.cos(a),.32+.17*span*Math.sin(a),.42);
  }));
  emitGrid(b,glint,glint.map(row=>row.map(p=>p.clone().sub(centre).normalize())),
    glint.map(row=>row.map(()=>[2.5,2.45,2.16])),glint.map(row=>row.map(()=>[0,0])),
    THIN,KIND.PLAIN,.13,s>0);
  const light = [0,1].map(span => Array.from({length:7},(_,i)=>{
    const a = i*Math.PI/3;
    return lens(.3+.072*span*Math.cos(a),.11+.082*span*Math.sin(a),.43);
  }));
  emitGrid(b,light,light.map(row=>row.map(p=>p.clone().sub(centre).normalize())),
    light.map(row=>row.map(()=>[.78,.93,1.28])),light.map(row=>row.map(()=>[0,0])),
    THIN,KIND.PLAIN,.13,s>0);
}

function face(b: Builder, hare: boolean, id: number): void {
  const c = hare ? BROWN : RED;
  const h = hare ? 333 : 255, z = hare ? -161 : -104;
  const scale = hare ? 1.21 : .93;
  const at = (x: number, y: number, d: number): Triple => point(x * scale,h + y * scale,z + d * scale);
  // The hare's long bridge slopes down from the ears. Give the red a
  // shorter snout, tucked chin and a full cheek beneath a domed forehead.
  const skull = hare ? [
    ring(0,314,-293,7,5), ring(0,314,-287,29,26,4), ring(0,314,-272,45,39,5),
    ring(0,314,-248,48,43,12), ring(0,314,-224,59,54,25), ring(0,314,-201,76,64,36),
    ring(0,314,-168,88,71,43), ring(0,314,-132,84,69,40), ring(0,314,-98,68,62,24),
    ring(0,314,-78,40,34,12), ring(0,314,-68),
  ] : [
    ring(0,240,-197,8,8), ring(0,240,-192,17,15,2), ring(0,240,-179,30,25,4),
    ring(0,240,-164,40,36,14), ring(0,240,-146,56,43,29), ring(0,240,-124,67,46,36),
    ring(0,240,-102,70,48,38), ring(0,240,-78,60,45,30), ring(0,240,-59,38,37,19), ring(0,240,-50),
  ];
  const sections = skull.map(r => ({ ...r, ridge: hare ? .24 : .32, keel: hare ? -.15 : -.21 }));
  loft(b, sections, ({ point: p, normal }) => {
    const y = p[1] * 1000 - h, d = p[2] * 1000 - z;
    const halo = Math.hypot((d + (hare ? 50-.12*(y-14) : 47.5-.21*(y-10.5))) * .85,
      y - (hare ? 14 : 10.5), hare ? 0 : Math.max(0,31-Math.abs(p[0])*1000));
    const cheek = hare ? ease(-7,-41,y) * ease(36,-78,d) : ease(-9,-25,y) * ease(1,-49,d);
    let colour = mixRgb(c.back,c.light,.66 * ease(-.7,.65,normal[1]));
    colour = mixRgb(colour, c.shade, .78 * ease(hare ? 62 : 44,21,halo));
    colour = mixRgb(colour, c.chin, Math.max(cheek, ease(hare ? 37 : 28,18,halo)));
    const hood = ease(18,36,y) * ease(-100,-35,d);
    const blaze = ease(hare ? 23 : 12,5,Math.abs(p[0])*1000) * ease(24,0,y);
    colour = mixRgb(colour,c.shade,(hare ? .54 : .27)*hood*noise3(p[0]*52,y*.043,d*.032));
    colour = mixRgb(colour,c.chin,blaze*.31);
    if (hare) {
      const gold = noise3(61*p[0],.079*y,.027*d);
      const ruff = ease(1,-32,y)*ease(28,-41,d);
      const temple = ease(-78,-8,d)*ease(68,14,y);
      colour = mixRgb(colour,c.light,.5*gold*temple);
      colour = mixRgb(colour,c.chin,.82*ruff);
    } else {
      // Deepen the ochre where the cheek turns into the scruff.
      const temple = ease(-37,49,d) * ease(61,12,y);
      const ruff = ease(-8,-27,y) * ease(21,-13,d);
      colour = mixRgb(colour,c.back,.25*temple);
      colour = mixRgb(colour,c.chin,.42*ruff);
    }
    return ticking(colour,p);
  }, { ...fur(hare ? .07 : .24,hare ? 24 : 20,2,id), slant: .32,
    frame: hare ? undefined : ([x,y,z]) => redGrain(x,y,z,noise3(x*62,y*93,z*79)),
    bend: ([x,y,z],normal) => {
      if (hare) {
        const neck = ease(-.203,-.119,z)*ease(.367,.267,y)*ease(.013,.06,Math.abs(x));
        normal.lerp(new Vector3(x*16,.47,.4).normalize(),.86*neck).normalize();
        return;
      }
      const neck = ease(-.144,-.075,z) * ease(.292,.234,y) * ease(-.94,-.22,normal.y);
      normal.lerp(new Vector3(x*18,.65,.55).normalize(), .82*neck).normalize();
      // Soften the turn of the jaw into the throat while retaining a
      // downward-facing chin under the whiskers.
      const jaw = ease(-.158,-.112,z) * ease(.24,.194,y) * ease(.008,.043,Math.abs(x));
      normal.lerp(new Vector3(x*22,-.29,-.22).normalize(), .72*jaw).normalize();
    },
  });
  const nose = hare ? rgb('#ab6560') : rgb('#aa6556');
  loft(b, [[-25,2,2],[-20,10,6],[-13,13,7],[-9,8,4],[-8,0,0]].map(([y,w,r]) => ({
    at: at(0,y,hare ? -110 : -99.6), rx: w * scale / 1000, ry: r * scale / 1000,
  })), ({ along, around }) => {
    const leather = mixRgb(ink,nose,ease(0,.78,along));
    if (hare) {
      const opening = ease(.24,.04,Math.abs(Math.sin(around*2*Math.PI)-.707));
      return mixRgb(leather,ink,opening*ease(.01,.34,along)*ease(.82,.51,along));
    }
    const cleft = Math.abs(Math.sin(around*2*Math.PI)-.71);
    const nostril = ease(.29,0,cleft) * ease(.02,.44,along) * ease(.75,.48,along);
    return mixRgb(leather,ink,nostril);
  }, { ...fur(.3,hare ? 16 : 12,1,THIN), kind: KIND.PLAIN });
  b.beam(at(0,-22,hare ? -110 : -102), at(0,-31,hare ? -106.6 : -97), .0015, '#382028', pen, 4);
  for (const s of [-1,1]) {
    eye(b,sections,h,z,hare,s);
    if (hare) {
      // Twin whisker pads curl out from the split lip. Seat each
      // whisker under the cream fur, then sweep back towards the ear.
      loft(b, [ring(18*s,304,-294,4,4),ring(18*s,304,-291,14,13),
        ring(18*s,304,-282,20,18),ring(18*s,304,-267,14,13)],
      ({ point:p, normal }) => ticking(mixRgb(c.chin,c.light,.31*ease(.12,.91,normal[1])),p),
      { ...fur(.62,9,2,id),
        bend: ([,y,z],normal) => {
          const roll = ease(-.292,-.276,z);
          normal.lerp(new Vector3(.42*s,(y-.313)*16,-.91),.49*roll).normalize();
        } });
      b.beam(at(0,-31,-106.6),at(8*s,-33,-106.6),.00145,'#382028',pen,3);
      b.beam(at(8*s,-33,-106.6),at(17*s,-30,-109.3),.00145,'#382028',{ ...pen, r2: .0003 },3);
    } else b.beam(at(0,-31,-97),at(16*s,-29,-94),.00145,'#382028',{ ...pen, r2: .0003 },3);
    for (let i = -1; i <= 1; i++) {
      // Taper the whiskers along an arc in two planes. Set their
      // roots under the skin so even the far cheek never shows a gap.
      const reach = (hare ? 84 : 78) - i*9 + s*(2+i*3);
      const whisker = [0,.26,.53,.78,1].map(t => {
        const x = s*((hare ? 20 : 18) + reach*t);
        const y = -24 + i*(4+14*t) + t*(hare ? 13-14*t : 17-16*t) + s*t*(1-i);
        const d = (hare ? -104 : -84) + 2*i + t*t*(23+8*i) + (hare ? (32-6*i)*t : (5-6*i)*t);
        const w = hare ? .00083-.00072*t : .00078-.00063*t;
        return { at: at(x,y,d), rx: w, ry: w };
      });
      loft(b,whisker,()=>rgb('#543438'),{ ...fur(.3,3,1,THIN), side:[0,1,0], kind:KIND.PLAIN, caps:false });
    }
  }
}

function ear(b: Builder, hare: boolean, s: number, id: number): void {
  const c = hare ? BROWN : RED;
  const root = rgb('#762f35');
  const rose = hare ? rgb('#df9280') : rgb('#eda17a');
  const keys = hare ? [[34,12,10],[77,23,18],[128,34,21],[177,39,19],[214,33,16],[241,22,11],[254,0,0]]
    : [[30,12,9],[55,22,13],[77,25,15],[96,21,11],[108,13,7],[117,0,0]];
  loft(b, keys.map(([h,w,r]) => ring(s * ((hare ? 27 : 23) + h * .11),
    (hare ? 333 : 255) + h, (hare ? -153 : -97) + h * .14, w, r)),
  ({ point: p, along: t, around }) => {
    if (!hare) {
      const aperture = Math.sin(around * Math.PI * 2 + s*(.22-.12*t));
      const cup = ease(.22,.41,t)*ease(.92,.71,t);
      const edge = ease(.53,.77,aperture) * cup;
      const fold = mixRgb(c.back,c.chin,edge*.92);
      const rim = mixRgb(fold,c.shade,.83*ease(.67,.96,t));
      const lining = mixRgb(c.shade,rose,ease(.12,.72,t));
      return ticking(mixRgb(rim,lining,cup*ease(.77,.96,aperture)),p);
    }
    // A pale folded lip surrounds a warm bowl. The dark tips
    // wrap further down the backs of the ears than the linings.
    const aperture = Math.sin(around * Math.PI * 2 + s*(.06+.08*t));
    const tip = ease(.53,.83,t-.14*aperture);
    const rim = ease(.26,.51,aperture)*ease(.13,.36,t);
    const edge = mixRgb(mixRgb(c.back,c.chin,.91*rim),ink,tip);
    const pink = mixRgb(root,rose,ease(.25,.64,t));
    const depth = ease(.66,.88,aperture)*ease(.17,.39,t)*ease(.89,.68,t);
    return ticking(mixRgb(edge,pink,depth),p);
  }, { ...fur(.36,hare ? 20 : 16,2,id),
    // Cup the inner face and leave a raised, folded rim. Keep the
    // attachment and the dark tip solid as the listening ear turns.
    relief: (t, angle, ring) => {
      const inner = Math.sin(angle + s * (hare ? .06 + .08*t : .22 - .12*t));
      const cup = ease(.07,.31,t) * (hare ? ease(.87,.56,t) : ease(.98,.77,t));
      return (hare ? -.67 : -.71) * ring.ry * cup * Math.max(0,inner) ** 6;
    },
    bend: ([,y],normal) => {
      const base = ease(hare ? .478 : .339,hare ? .395 : .297,y);
      normal.lerp(new Vector3(.44*s,.9,-.04),(hare ? .48 : .42)*base).normalize();
    },
  });
}

function brush(b: Builder): void {
  // Warm outer guard hairs sweep around the charcoal heart of the plume.
  // Keep the same material id all the way out to the individual wisps.
  const strand = nextId();
  const tip = rgb('#ffdc99');
  const spine = [
    ring(0,96,74), ring(0,103,122,18,19), ring(3,124,175,28,26),
    ring(12,166,210,41,42), ring(20,222,220,58,58), ring(23,285,207,68,69),
    ring(20,341,174,67,72), ring(8,384,130,60,61), ring(-11,411,82,50,47),
    ring(-36,419,45,30,31), ring(-55,431,16,12,13), ring(-63,445,-1),
  ];
  function shade(t: number, angle: number, p: Triple): Rgb {
    const sun = -Math.sin(angle);
    const hair = Math.sin(7 * angle + t * 6) * .22 + Math.cos(3 * angle - t * 8) * .19;
    const dark = mixRgb(RED.shade,RED.back,ease(-1.28,.34,sun + hair));
    const flame = mixRgb(dark,RED.light,ease(.1,1.56,sun + hair + t * .66));
    const guard = t + sun*.058 + hair*.15;
    const band = mixRgb(flame,RED.shade,.89*ease(.52,.81,guard));
    const grain = noise3(4.7*Math.sin(angle),4.7*Math.cos(angle),2.8*t,172);
    const sunlit = mixRgb(band,tip,ease(.7,1.01,guard));
    return scaleRgb(ticking(sunlit,p), .59 + .82*grain);
  }
  // Deform one skin. The longest guard hairs form little peaked ridges
  // that follow the flow and turn into individual wisps on the skyline.
  const rows = easeRings(spine,2);
  const centres = rows.map(r => new Vector3(...r.at));
  const smooth: Vector3[][] = [], P: Vector3[][] = [], C: Rgb[][] = [], T: [number,number][][] = [];
  const around = 16;
  let travel = 0;
  rows.forEach(({rx,ry},i) => {
    const along = i / (rows.length-1);
    const tangent = centres[Math.min(rows.length-1,i+1)].clone().sub(centres[Math.max(0,i-1)]).normalize();
    const side = new Vector3(1,0,0).addScaledVector(tangent,-tangent.x).normalize();
    const up = tangent.clone().cross(side);
    const row: Vector3[] = [], points: Vector3[] = [], colours: Rgb[] = [], tex: [number,number][] = [];
    if (i) travel += centres[i-1].distanceTo(centres[i]);
    for (let j = 0; j <= around; j++) {
      const a = (j % around)*2*Math.PI/around;
      const x = Math.cos(a), y = Math.sin(a);
      const height = noise3(2.7*x,2.7*y,i*.46,420);
      const reach = ease(.04,.3,along) * ease(1,.75,along);
      const outer = ease(.68,-.61,y);
      const tuft = reach * (.24+.76*outer) * (ease(.32,.85,height)-.34);
      row.push(centres[i].clone().addScaledVector(side,x*rx).addScaledVector(up,y*ry));
      const p = centres[i].clone()
        .addScaledVector(side,x*(rx+.012*tuft))
        .addScaledVector(up,y*(ry+.013*tuft))
        .addScaledVector(tangent,.012*tuft);
      points.push(p);
      colours.push(scaleRgb(shade(along,a,p.toArray()),1 + .55*tuft));
      tex.push([1.92*travel, .247*Math.asin(y) + .12*along + tuft*.024]);
    }
    smooth.push(row); P.push(points); C.push(colours); T.push(tex);
  });
  const normals = gridNormals(smooth,true,centres);
  emitGrid(b,P,normals,C,T,strand,PAINTED.FUR,.84,true);

  // Shingled locks, buried under their neighbours at the root. The
  // crest of each brush mark catches light before its edge tapers off.
  for (let j = 0; j < around; j++) {
    const outer = ease(.83,-.47,Math.sin(j*Math.PI*2/around));
    const count = outer > .4 ? 5 : 2;
    for (let k = 0; k < count; k++) {
      const roll = (salt: number) => hash01(j*17+k, 731+salt);
      const start = Math.round(2+k*14/(count-1)+roll(1)*3);
      const centre = ease(3,10,start) * ease(20,14,start);
      const fringe = ease(15,19,start);
      const rise = (.005+.008*roll(2))*(.65+.35*outer)*(.61+.39*centre+.35*fringe);
      const spread = .34+.47*roll(3);
      const drift = .84*(roll(4)-.5);
      const reach = roll(5)*(.004+.008*fringe);
      const glow = roll(6)*.33-.14;
      const patch: Vector3[][] = [], ns: Vector3[][] = [], hues: Rgb[][] = [], uv: [number,number][][] = [];
      for (let h = 0; h <= 2; h++) {
        const r = start+h;
        const span = [.68,1,0][h]*spread;
        const lip = [-.011,-.003,rise][h];
        const tangent = centres[r].clone().sub(centres[r-1]).normalize();
        const row = [], n = [], c = [], t: [number,number][] = [];
        for (let edge = -1; edge <= 1; edge++) {
          const slide = Math.max(-1, Math.min(1,span*edge+drift*h/2));
          const a = (j+Math.sign(slide)+around)%around;
          const offset = Math.abs(slide);
          const normal = normals[r][j].clone().lerp(normals[r][a],offset).normalize();
          const q = P[r][j].clone().lerp(P[r][a],offset)
            .addScaledVector(normal,lip - .006*Math.abs(edge)*span)
            .addScaledVector(tangent,reach*h/2);
          row.push(q);
          n.push(normal);
          c.push(scaleRgb(mixRgb(C[r][j],C[r][a],offset),1+(glow-.05*edge)*h*h/4));
          // Extend the brush frame of the underlying patch over
          // the lock to keep each stroke continuous at the root.
          const [u,v] = T[r][j];
          t.push([u+1.92*reach*h/2,v+(T[r][a][1]-v)*offset]);
        }
        patch.push(row); ns.push(n); hues.push(c); uv.push(t);
      }
      emitGrid(b,patch,ns,hues,uv,strand,PAINTED.FUR,.84,true);
    }
  }
}

// The hare's toes belong to its continuous coat. Only the squirrel
// has separate claws attached to the wrist and ankle joints.
function toes(b: Builder, s: number, id: number): void {
  const r = (x: number,y: number,z: number,w = 0,d = 0) => ring(s * x,y,z,w,d);
  // A shorter inner toe and four slender neighbours fan over the soil.
  for (let i = -2; i <= 2; i++) {
    const x = 64 + 8*i;
    const z = [-57,-76,-85,-78,-65][i+2];
    const pad = 1 - .055*i*i;
    loft(b,[r(x+2*i,.7,z+1),r(x+2*i,4,z+4,1.95*pad,2.55),r(x+i,7,z+9,4.55*pad,6.4),
      r(x,9,z+19,5.3,8.1),r(x-1-i*2,11,-34)],
    ({along}) => mixRgb(ink,mixRgb(RED.back,RED.light,.18),ease(.22,.48,along)),fur(.63,5,1,id));
  }
}

function fingers(b: Builder, s: number, id: number): void {
  const r = (x: number,y: number,z: number,w = 0,d = 0) => ring(s * x,y,z,w,d);
  for (let i = -1.5; i < 2; i++) {
    const x = 21+i*6.1, d = -151+i*i*1.7+i*1.1;
    loft(b,[r(x+8,129,-129),r(x+2,121,d+6,4.25,5.8),
      r(x,116,d,3.57,4.4),r(x-2,109+i,d,2.3,2),r(x-4,106+i+i*i,d+4)],
    ({along}) => mixRgb(RED.back,ink,ease(.52,1,along)),fur(.24,4,1,id));
  }
}

function build(hare: boolean): Model {
  const parts = new Parts();
  const coat = nextId(), mask = nextId();
  const h = hare ? .333 : .255, z = hare ? -.161 : -.104;
  parts.add('body', null, [0,.103,.064], (b) => chest(b,hare,coat));
  if (!hare) {
    // Follow the arc of the resting plume so neighbouring locks bend
    // along with the core when the tail streams out behind a bound.
    parts.add('tail', null, [0,.1,.112], b => bindSkin(b,
      (_,y,z) => ['tail','plume',ease(-.36,1.41,Math.atan2(y-.218,z-.043))], () => brush(b)));
    parts.add('plume', 'tail', [.02,.285,.207], () => {});
  }
  parts.add('head', 'body', [0,h - .05,z + .04], (b) => {
    if (hare) {
      // Carry the underside of the scruff with the sloping shoulder,
      // leaving the cheek and bridge free to look around.
      bindSkin(b, (_,y,d) => ['head','body',ease(-.161,-.077,d)*ease(.373,.284,y)],
        () => face(b,true,coat));
    } else face(b,false,coat);
  });
  for (const s of [-1, 1]) {
    parts.add('ear' + s, 'head', [s * (hare ? .034 : .035),h + .046,z], (b) => ear(b,hare,s,hare ? coat : mask));
    parts.add('hind' + s, null, [s * .066,.12,.064], () => {});
    parts.add('foot' + s, 'hind' + s, hare ? point(s*99,39,53) : point(s*66,28,33), (b) => { if (!hare) toes(b,s,coat); });
    parts.add('paw' + s, 'body', [s * (hare ? .092 : .066),h * .7,z * .44], (b) => { if (!hare) fingers(b,s,coat); });
  }
  return buildModel(hare ? 'hare' : 'squirrel', hare ? 61 : 62, parts.specs);
}

// Positive frame z selects the guard-hair brush. Keep a finer hand on
// the ear lining and white tail than the brindled shoulder and cheek.
export function hareModel(): Model {
  const model = build(true);
  const head = model.partNames.indexOf('head');
  const { position, normal, tex } = model;
  const axis = (n: number) => Math.abs(normal[n] + normal[n+3] + normal[n+6]);
  // Use the broadest plane of each face. A single projection pinches
  // at the breastbone and the rump, leaving rings in the painted coat.
  for (let i = 0; i < model.vertices; i += 3) {
    if (model.info[4*i+2] !== PAINTED.FUR) continue;
    const cheek = model.part[i] === head;
    const nx = axis(3*i), ny = axis(3*i+1), nz = axis(3*i+2);
    for (let j = i; j < i+3; j++) {
      const k = j*4;
      if (!cheek && tex[k+2] === 0) {
        // The ears and tail already have loft coordinates.
        tex[k+2] = .39;
        continue;
      }
      const x = position[j*3], y = position[j*3+1], z = position[j*3+2];
      const curl = .007 * noise3(x*38,y*54,z*33);
      const sweep = cheek ? .23 : .58;
      const flank = nx >= ny && nx >= nz;
      const along = flank ? z-sweep*y : ny > nz ? z-.14*x : y+.23*x;
      const across = flank ? y+sweep*z : ny > nz ? x+.14*z : x-.23*y;
      tex[k] = 5.9*along;
      tex[k+1] = 4.6*(across+curl);
      if (cheek) tex[k+2] = .58;
    }
  }
  return model;
}
export function squirrelModel(): Model {
  const model = build(false);
  // The small coat needs less shadow hatching. A negative frame z
  // selects the lighter pen in material.ts without shifting the grain.
  for (let i = 2; i < model.tex.length; i += 4) {
    if (model.info[i] === PAINTED.FUR) model.tex[i] = -1;
  }
  return model;
}

// The feeding pose cups the paws either side of the lip. Solve the
// shift from each fingertip's offset to the moving mouth in body space.
const headTurn = new Quaternion(), wristTurn = new Quaternion();
const angles = new Euler(), target = new Vector3(), fingertip = new Vector3();
const pivot = new Vector3(), rest = new Vector3();
const foldWrist = new Quaternion().setFromEuler(new Euler(1.33,0,0));

function cupPaw(pose: Pose, s: number, feed: number, nibble: number): void {
  const amount = ease(.12,.96,feed);
  const paw = 'paw'+s;
  const i = pose.index(paw)*3, h = pose.index('head')*3;
  const pivots = pose.model.pivots;
  headTurn.setFromEuler(angles.set(pose.turn[h],pose.turn[h+1],pose.turn[h+2]));
  target.set(s*.0155,.214+.007*nibble+s*.00045,-.2025)
    .sub(pivot.fromArray(pivots,h)).applyQuaternion(headTurn).add(pivot);
  pivot.fromArray(pivots,i);
  fingertip.set(s*.021,.116,-.151).sub(pivot);

  // Interpolate the fingertip itself so a half-raised paw follows the
  // mouth without dipping through the jaw as the wrist rotates.
  wristTurn.setFromEuler(angles.set(pose.turn[i],pose.turn[i+1],pose.turn[i+2]));
  rest.copy(fingertip).applyQuaternion(wristTurn);
  rest.x += pose.shift[i];
  rest.y += pose.shift[i+1];
  rest.z += pose.shift[i+2];
  wristTurn.slerp(headTurn.multiply(foldWrist),amount);
  angles.setFromQuaternion(wristTurn);
  rest.lerp(target.sub(pivot),amount).sub(fingertip.applyQuaternion(wristTurn));
  pose.set(paw,angles.x,angles.y,angles.z).move(paw,rest.x,rest.y,rest.z);
}

/**
 * A bound, by the share of it gone by. The hind toes push off from the spot they landed on, trail straight behind through the leap, then
 * swing under it past the forepaws to land ahead of the hips.
 */
interface Leap {
  /** Metres covered and climbed in one. */
  stride: number;
  rise: number;
  /** How the hind leg swings back under it: share of the bound, then the shin and the foot, radians from straight down toward the tail. */
  swing: readonly (readonly [number, number, number])[];
  /** Radians the chest dives to put the forepaws down, and they reach for the ground. */
  dive: number;
  reach: number;
}
const LEAPS: Record<'hare' | 'squirrel', Leap> = {
  squirrel: { stride: 0.87, rise: 0.145, swing: [[0.42, 1.1, 1.05], [0.57, 0.9, 0.3], [0.72, 0.4, -0.7], [0.87, -0.5, -1.25]], dive: 0.41, reach: 0.49 },
  hare: { stride: 1.53, rise: 0.22, swing: [[0.42, 1.2, 1.3], [0.57, 0.95, 0.4], [0.72, 0.4, -0.7], [0.87, -0.5, -1.25]], dive: 0.28, reach: 0.38 },
};
/** The hind feet leave the ground, unless a long leap has stretched them out already, and are down again. */
const OFF = 0.24;
const DOWN = 0.96;
/** As far back as the haunch draws a shin. */
const DRAWN = 1.4;

/** A short bound is lower, and the legs swing less in it. */
const boundShare = (kind: 'hare' | 'squirrel', stride = LEAPS[kind].stride): number => Math.min(1, stride / LEAPS[kind].stride);
/** Metres a forager climbs in a bound of so many metres. */
export const leapHeight = (kind: 'hare' | 'squirrel', stride?: number): number => LEAPS[kind].rise * (0.35 + 0.65 * boundShare(kind, stride));

const cubic = (t: number, a: number, da: number, b: number, db: number): number =>
  a + t * (da + t * (3 * (b - a) - 2 * da - db + t * (2 * (a - b) + da + db)));
/** 0 up to `from`, 1 at `peak`, 0 again from `to`. */
const swell = (share: number, from: number, peak: number, to: number): number => ease(from, peak, share) * ease(to, peak, share);

/** One hind leg set for a share of a bound of `stride` metres that climbs `rise`; `bound` 0 leaves it at rest. */
function swingHind(pose: Pose, side: number, kind: 'hare' | 'squirrel', stride: number, share: number, bound: number): void {
  const { pivots } = pose.model;
  const [hip, hock] = ['hind', 'foot'].map((part) => 3 * pose.index(part + side));
  const [hipY, hipZ, hockY, hockZ] = [pivots[hip + 1], pivots[hip + 2], pivots[hock + 1], pivots[hock + 2]];
  const [toeY, toeZ] = [0.001, kind === 'hare' ? -0.141 : -0.084];
  const shank = Math.hypot(hockY - hipY, hockZ - hipZ), foot = Math.hypot(toeY - hockY, toeZ - hockZ);
  const rise = leapHeight(kind, stride);
  // The shin and the foot, radians from straight down toward the tail, and how far the haunch gives, up and back, with the toes held
  // where they landed: the hock is behind the line from hip to toes, no higher than the haunch draws it.
  const planted = (at: number): number[] => {
    // The shin turns down before the leap has lifted it: a few millimetres keep the hock off the ground.
    const raised = 0.0045 * swell(at, 0, 0.03, 0.09);
    const [y, z] = [toeY - rise * Math.sin(Math.PI * at) ** 2 - raised, toeZ + stride * at];
    const reach = Math.min(Math.hypot(y - hipY, z - hipZ), (shank + foot) * 0.998);
    const inside = Math.acos(Math.max(-1, Math.min(1, (shank * shank + reach * reach - foot * foot) / (2 * shank * reach))));
    const shin = Math.min(DRAWN, Math.atan2(z - hipZ, hipY - y) + inside);
    const [down, back] = [hipY - shank * Math.cos(shin) - y, z - hipZ - shank * Math.sin(shin)];
    const sole = Math.atan2(back, down), slack = Math.hypot(back, down) - foot;
    return [shin, sole, raised - slack * Math.cos(sole), slack * Math.sin(sole)];
  };
  const off = Math.min(OFF, (-1.8 * toeZ + 0.06) / stride);
  let lie: number[];
  if (share <= off) lie = planted(share);
  else if (share >= DOWN) lie = planted(share - 1);
  else {
    const [left, landed] = [planted(off), planted(DOWN - 1)];
    const size = boundShare(kind, stride);
    const straight = (at: number, axis: number): number => left[axis] + (landed[axis] - left[axis]) * (at - off) / (DOWN - off);
    const knots = [[off, ...left], ...LEAPS[kind].swing.map(([at, ...angles]) =>
      [at, ...angles.map((angle, axis) => straight(at, axis) * (1 - size) + angle * size), 0, 0]), [DOWN, ...landed]];
    const next = knots.findIndex((knot) => knot[0] > share);
    const [a, b] = [knots[next - 1], knots[next]], wide = b[0] - a[0];
    // Off and down at the pace of the ground going by, so the toes neither scuff nor stamp.
    const [leaving, landing] = [planted(off - 0.004), planted(DOWN - 0.996)];
    const slope = (k: number, axis: number): number => k === 0 ? (left[axis - 1] - leaving[axis - 1]) / 0.004
      : k === knots.length - 1 ? (landing[axis - 1] - landed[axis - 1]) / 0.004
      : (knots[k + 1][axis] - knots[k - 1][axis]) / (knots[k + 1][0] - knots[k - 1][0]);
    lie = [1, 2, 3, 4].map((axis) => cubic((share - a[0]) / wide, a[axis], slope(next - 1, axis) * wide, b[axis], slope(next, axis) * wide));
  }
  const rest = [Math.atan2(hockZ - hipZ, hipY - hockY), Math.atan2(toeZ - hockZ, hockY - toeY)];
  const [shin, sole] = [bound * (rest[0] - lie[0]), bound * (rest[1] - lie[1])];
  pose.set('hind' + side, shin).move('hind' + side, 0, bound * lie[2], bound * lie[3]).set('foot' + side, sole - shin);
}

export function poseForager(pose: Pose, act: Act): void {
  const hare = pose.model.name === 'hare';
  const spring = act.gait, extend = Math.sin(act.t * Math.PI * 2) * spring;
  const kind = hare ? 'hare' : 'squirrel', leap = LEAPS[kind];
  const share = act.t - Math.floor(act.t), bound = ease(.26, .38, spring);
  // The clock moves its ears and tail only while it sits. `extra` is 1 on the run and eases off as it settles.
  const still = 1 - act.extra;
  const nibble = act.feed * (.8 + .2 * Math.sin(act.t * 21));
  const up = act.lift * .24 - (hare ? .39*act.feed + .12*nibble : .27*nibble) - spring * .48;
  // It takes off nose up and comes down on its forepaws, the hind feet still on their way under it.
  const dive = bound * leap.dive * swell(share, .5, .83, 1);
  const pitch = up + bound * .1 * swell(share, 0, .2, .45) - dive;
  const tilt = -.53 * up + .6 * dive - .53 * nibble + (hare ? .24*spring - .14*act.feed : .125*spring);
  const turn = act.look - (hare ? .21 * spring + .1 * extend : .1 * extend);
  pose.reset().set('body', pitch).set('head', tilt, turn, .09 * still * Math.sin(act.t * 2));
  const stretch = hare ? ease(.44,.96,spring) : 0;
  if (hare) {
    // Lengthen the nape over the shoulders as the back flattens.
    pose.move('head', 0, .013*stretch, -.018*stretch);
  }
  for (const s of [-1, 1]) {
    // The listening ear follows the sound. Its partner remains cocked
    // towards the woods, even when both ears would line up in profile.
    const listen = still * (1 - spring) * ease(.68,.98,Math.sin(act.t*(2.63+s*.32)+s));
    const twitch = .05 * still * Math.sin(act.t*8+s);
    if (hare) {
      const cock = (1-spring)*(.184+.116*act.lift);
      const fold = .015 + 1.085*spring - .144*act.lift + twitch - .018*listen;
      pose.set('ear'+s,fold+s*cock,-s*(.46+.24*listen),-s*(.32+.08*listen-.24*spring));
    } else {
      const fold = .05 + spring*.71 - act.lift*.26 + twitch;
      pose.set('ear'+s,fold + s*.19*(1-spring) + listen*.12,
        s*(-.32 - .22*listen), -s*(.24+.1*listen));
    }
    // Tuck the wrist up as the chest tilts towards the ground. Both reach down together as it lands.
    const land = bound * swell(share, .6, .84, 1);
    const offset = s * (.045 + spring * .18) * (1 - .7 * land);
    if (hare) {
      // Open the elbow into the jump, then point the wrists down on
      // approach. Keep the reaching paw below the lower jaw.
      const plant = ease(.25,.86,act.feed);
      const swing = .02 + extend*.19 + .41*nibble + .61*spring + offset*.74;
      pose.set('paw'+s, (swing - leap.reach*land)*(1-plant) - up*plant);
      const reach = (1 - spring) * (1 - nibble);
      const y = .004 + (s+1)*.012*reach - (.051-.02*s)*stretch;
      const z = s*(.039*act.lift-.017)*reach - (.102+.005*s)*stretch;
      // The toes rest 166 mm below the wrist pivot. Undo the pitch
      // of the chest to keep both forefeet still during each mouthful.
      if (plant > 0) {
        const pivots = pose.model.pivots;
        const hip = pose.index('body')*3, wrist = pose.index('paw'+s)*3;
        const y0 = pivots[wrist+1]-pivots[hip+1], z0 = pivots[wrist+2]-pivots[hip+2];
        const dy = y0 + .002-.067, dz = z0 - .225-.009*s+.173;
        const plantY = dy*Math.cos(up) + dz*Math.sin(up) - y0;
        const plantZ = dz*Math.cos(up) - dy*Math.sin(up) - z0;
        pose.move('paw'+s, 0, y+(plantY-y)*plant, z+(plantZ-z)*plant);
      } else pose.move('paw'+s, s*.008*spring, y, z);
    } else {
      // Reach forward as the jaw lowers, keeping the wrists clear of
      // the cheek even when the head turns away.
      pose.set('paw'+s, .08 + extend*.31 + .08*nibble - .04*spring + offset - leap.reach*land);
      const reach = ease(.5,1,spring);
      pose.move('paw'+s, s*(.012*reach - .004*nibble), .001*nibble+s*.002 + .013*reach, -.037*nibble - .062*reach);
      if (act.feed > .12) cupPaw(pose,s,act.feed,nibble);
    }
    // One hind foot trails the other a little on the way over.
    const over = Math.min(1, Math.max(0, (share - OFF) / (DOWN - OFF)));
    swingHind(pose, s, kind, act.stride ?? leap.stride, share - (s < 0 ? 0.045 * Math.sin(Math.PI * over) ** 2 : 0), bound);
  }
  if (!hare) {
    // Let the tip follow a beat behind. Draw the brush back to make
    // room for the ears when the squirrel sits up.
    const flick = act.t * 7.1, sway = act.t * 5.23, roll = still * Math.sin(act.t * 4);
    // Laid out behind in the leap, it lags the body into it and is thrown up over the back on landing.
    const late = (by: number): number => spring + bound * .62 * (Math.sin(Math.PI * (share - by)) ** 2 - Math.sin(Math.PI * share) ** 2);
    pose.set('tail', .54*late(.05) + .20*act.lift + .052*still*Math.sin(flick),
      .17*still*Math.cos(sway), .14*roll - .18*(1-spring));
    pose.set('plume', 1.23*late(.1) + .08*still*Math.sin(flick-.45),
      .14*still*Math.sin(sway), -.08*roll + .16*(1-spring));
  }
}
