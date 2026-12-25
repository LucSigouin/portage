/** A single surface from the shoulders down to the wrists and the hind
 * toes. Draw the trunk as a coarse cage, leave windows for each limb,
 * then round the whole coat once before assigning the joints. */
import { Vector3 } from 'three';
import type { Builder } from '../b2/geo.js';
import { bindSkin } from './rig.ts';
import { ease, mixRgb, noise3, PAINTED, scaleRgb } from './sculpt.ts';
import type { Rgb } from './sculpt.ts';

type Coat = { back: Rgb; light: Rgb; shade: Rgb; chin: Rgb };
interface Knot {
  p: Vector3;
  color: Rgb;
  /** Travel from the chest (0) to the knee or wrist (1) to the hind toes (2). */
  travel: number;
  limb: string;
  normal: Vector3;
}
type Quad = [Knot,Knot,Knot,Knot];

function knot(p: Vector3, color: Rgb, limb = '', travel = 0): Knot {
  return { p, color, travel, limb, normal: new Vector3() };
}

function mean(points: Knot[]): Knot {
  const v = knot(new Vector3(), [0,0,0]);
  for (const p of points) {
    v.p.add(p.p);
    v.limb ||= p.limb;
    v.travel += p.travel;
    for (let i = 0; i < 3; i++) v.color[i] += p.color[i] / points.length;
  }
  v.travel /= points.length;
  v.p.divideScalar(points.length);
  return v;
}

function soften(cage: Knot[][], toeFur?: Coat): Quad[] {
  // Shared edge points keep the roots of the limbs watertight. Each
  // optional end cap becomes a fan of quads around the end's centre.
  const edges = new Map<Knot,Map<Knot,Knot>>();
  const neighbours = new Map<Knot,Set<Knot>>();
  const quads: Quad[] = [];
  const edge = (a: Knot,b: Knot) => {
    const mid = edges.get(a)?.get(b) ?? edges.get(b)?.get(a);
    if (mid) return mid;
    if (!edges.has(a)) edges.set(a,new Map());
    const p = mean([a,b]);
    edges.get(a)!.set(b,p);
    return p;
  };
  for (const face of cage) {
    const centre = mean(face);
    const mids = face.map((v,i) => edge(v, face[(i+1) % face.length]));
    face.forEach((p,i) => {
      const quad: Quad = [p,mids[i],centre,mids[(i+face.length-1)%face.length]];
      quads.push(quad);
      quad.forEach((v,j) => {
        if (!neighbours.has(v)) neighbours.set(v,new Set());
        neighbours.get(v)!.add(quad[(j+1)%4]).add(quad[(j+3)%4]);
      });
    });
  }
  // Relax the control points and midpoints together. Smooth across edges
  // including the fork of the leg, without changing the painted anchors.
  for (const weight of [.8,.53]) {
    const next = new Map<Knot,Vector3>();
    for (const [p,near] of neighbours) {
      const v = new Vector3();
      for (const n of near) v.add(n.p);
      next.set(p,v.divideScalar(near.size));
    }
    for (const [p,v] of next) p.p.lerp(v,weight);
  }
  // Flatten the weight-bearing sole on the ground plane before normals.
  for (const v of neighbours.keys()) {
    if (v.travel > 1.4) v.p.y = Math.max(.65,v.p.y);
  }
  // Shape the toe grooves before computing normals so the fur bends
  // over each toe. The soles remain continuous across the whole foot.
  if (toeFur) for (const v of neighbours.keys()) {
    const { x,y,z } = v.p;
    if (v.limb.startsWith('paw') && y < 98) {
      const spread = Math.abs(Math.abs(x)-39);
      const groove = ease(5,0,Math.abs(spread-9))*ease(96,73,y);
      v.p.y += 4.1*groove;
      v.p.z += 3.4*groove*ease(-171,-185,z);
      v.color = mixRgb(v.color,toeFur.shade,.78*groove);
      // Leave a warm edge under the toes against both paper and
      // the pale sunlit trail. The tops stay cream.
      const curl = ease(76,69,y)*.78 + .51*ease(-168,-150,z);
      v.color = mixRgb(v.color,toeFur.shade,curl);
    }
    if (v.travel < 2) continue;
    const spread = Math.abs(Math.abs(x)-107);
    const groove = ease(7,0,Math.abs(spread-13))*ease(-92,-130,z);
    v.color = mixRgb(v.color,toeFur.shade,.82*ease(18,5,y));
    v.color = mixRgb(v.color,toeFur.shade,groove*.68);
    v.p.z += 8*groove;
    v.p.y -= 4.5*groove*ease(20,32,y);
  }
  for (const q of quads) q.forEach((v,i) => {
    const u = q[(i+1)%4].p.clone().sub(v.p);
    const w = q[(i+3)%4].p.clone().sub(v.p);
    v.normal.add(u.cross(w).normalize());
  });
  for (const v of neighbours.keys()) v.normal.normalize();
  return quads;
}

// One set of brush coordinates across the red's cheek, neck and shoulder.
// Curve the grain round the thigh and shorten it over the muzzle.
export function redGrain(x: number, y: number, z: number, fleck: number): [number,number] {
  const side = Math.abs(x);
  const nose = Math.min(0,z+.119);
  const sweep = .39 + .30*ease(.05,.16,y);
  const ripple = .008*(fleck-.5) + .004*Math.sin(81*side+68*y+37*z);
  const flow = y + sweep*z - .44*side - .53*nose + ripple;
  const breast = ease(.061,.027,side) * ease(.01,-.062,z) * ease(.228,.182,y);
  const knee = ease(.069,.097,side) * ease(.146,.084,y);
  const curve = flow + knee*(.26*z+.006*Math.sin(51*z-24*y));
  const bridge = ease(.053,.016,side) * ease(.229,.272,y) * ease(-.088,-.144,z);
  const cross = curve*(1-breast)+breast*(side-.1*y);
  const brow = .149 - .77*side + .29*ripple;
  const along = 3.4*(z-y)+2.2*nose+.57*ripple + 5.9*(y-.246)*bridge;
  return [along, 4.8*(cross*(1-bridge)+brow*bridge)];
}

function paint(builder: Builder, id: number, quads: Quad[], hare: boolean): void {
  // Keep the joint pair in emission order. Adjacent faces share the knot,
  // hence the same weights, even at a crease in a tight pose.
  const raw = builder as unknown as { p:number[]; n:number[]; c:number[]; i:number[]; t:number[] };
  const points: Knot[] = [];
  let cursor = 0;
  bindSkin(builder, () => {
    const { limb, travel, p } = points[cursor++];
    // Carry the scruff with the cheek as the head turns.
    if (hare && !travel && p.y > 215 && p.z < 0) {
      return ['body','head',ease(215,330,p.y) * ease(-21,-144,p.z)];
    }
    if (!hare && !travel && p.y > 181 && p.z < 0) {
      return ['body','head',ease(181,268,p.y) * ease(-5,-78,p.z)];
    }
    if (travel > 1) return [limb,'foot' + limb.slice(4),travel-1];
    return ['body',limb || 'body',travel];
  }, () => {
    for (const [a,b,c,d] of quads) for (const v of [a,b,c,a,c,d]) {
      const { p, normal, travel } = v;
      const x = p.x/1000, y = p.y/1000, z = p.z/1000;
      const k = ease(0,.7,travel);
      raw.p.push(x,y,z);
      raw.n.push(normal.x,normal.y,normal.z);
      // Grizzled guard hairs on the hare’s back break into shorter
      // silver patches at the shoulder. Reds carry a deeper saddle.
      const fleck = noise3(x*62,y*93,z*79);
      const back = ease(.035,.17,y) * ease(-.35,.28,normal.y) * (1-k);
      const ripple = noise3(x*24,(y+.7*z)*31,(z-.65*y)*16);
      const mottling = hare ? .23*(fleck-.52)+.37*(ripple-.5) : .27*(ripple-.82);
      raw.c.push(...scaleRgb(v.color,.8 + .4*fleck + back*mottling));
      raw.i.push(id,0,PAINTED.FUR,0);
      if (hare) raw.t.push(0,0,.82-.27*k,.74);
      else raw.t.push(...redGrain(x,y,z,fleck),0,.24);
      points.push(v);
    }
  });
}

export function coatSurface(b: Builder, hare: boolean, coat: Coat, id: number): void {
  const cage: Knot[][] = [];
  const { back, shade, light, chin } = coat;
  const flank = mixRgb(back,light,.32);
  const nape = hare ? back : mixRgb(back,light,.67);
  const chestnut = mixRgb(back,shade,.4);
  // z, centre height, width, rise, drop. Millimetres in the resting pose.
  const stations = hare ? [
    [-148,308,39,48,50],[-125,257,67,102,98],[-99,214,90,129,131],
    [-55,185,113,130,134],[-27,172,121,131,129],[35,162,150,129,128],
    [108,149,143,124,109],[164,135,96,92,79],[187,127,38,49,41],
  ] : [
    [-131,220,46,65,42],[-109,196,63,99,76],[-75,168,71,119,89],
    [-40,137,78,117,96],[-23,130,93,96,103],[27,114,104,87,91],
    [80,104,91,74,75],[109,96,65,54,52],[126,91,26,31,29],
  ];
  const top = stations.map(([z,y,,up],i) => knot(new Vector3(0,y+up,z),i < 3 ? nape : back));
  const base = stations.map(([z,y,,,down]) => knot(new Vector3(0,y-down*(hare ? 1 : .9),z),chin));
  for (const s of [-1,1]) {
    const add = (...face: Knot[]) => cage.push(s === 1 ? face : face.reverse());
    // Wrap the belly under the haunches. On the red the lower corner
    // sits almost level with the centre seam across the whole abdomen.
    const drop = (i: number) => hare ? (i >= 4 && i <= 6 ? .59 : .78) : (i < 4 ? .66 : .8);
    const slice = stations.map(([z,y,w,up,down],i) => [
      top[i],knot(new Vector3(s*w*.76,y+.78*up,z),i < 3 ? nape : back),
      knot(new Vector3(s*w,y,z),flank),
      knot(new Vector3(s*w*(hare ? .53 : .44),y-drop(i)*down,z),i < 4 ? chin : mixRgb(flank,chin,.28)),base[i],
    ]);
    // The throat bows out under the chin. Leave room behind that
    // line for the moving shoulder, especially at full extension.
    if (hare) {
      for (const j of [3,4]) {
        slice[0][j].p.z = -185;
        slice[1][j].p.z = -147;
      }
    }
    const last = slice.length-1;
    add(...slice[0]);
    add(...slice[last].slice().reverse());
    for (let i = 0; i < last; i++) for (let j = 0; j < 4; j++) {
      if (j === 2 && [1,2,4,5].includes(i)) continue;
      add(slice[i][j],slice[i+1][j],slice[i+1][j+1],slice[i][j+1]);
    }
    for (const rear of [false,true]) {
      const limb = (rear ? 'hind' : 'paw') + s;
      const at = rear ? 4 : 1;
      let rim = [slice[at][2],slice[at+1][2],slice[at+2][2],slice[at+2][3],slice[at+1][3],slice[at][3]];
      // v turns from the back of the shin round the heel to the sole.
      const band = (x: number,y: number,z: number,w: number,d: number,turn: number,t: number,color: Rgb) => {
        const next = rim.map((_,i) => {
          const a = (i-1)*Math.PI/3;
          const v = d*Math.sin(a);
          const p = new Vector3(s*(x+w*Math.cos(a)),y-v*Math.sin(turn),z+v*Math.cos(turn));
          return knot(p,color,limb,t);
        });
        rim.forEach((v,i) => add(v,rim[(i+1)%6],next[(i+1)%6],next[i]));
        rim = next;
      };
      if (rear && hare) {
        band(96,116,43,70,97,.03,.33,flank);
        band(99,92,41,65,87,-.07,.59,flank);
        band(100,70,42,56,74,-.1,.8,back);
        band(99,56,45,38,49,-.13,.92,chestnut);
        band(99,43,54,26,34,.21,1,chestnut);
        band(99,29,53,25,29,.68,1.38,back);
        band(99,21,36,22,28,1.31,1.74,flank);
        band(99,19,16,20,23,1.57,1.96,flank);
        band(100,17,-35,23,23,1.57,2,mixRgb(back,chin,.33));
        band(103,20,-76,33,26,1.57,2,mixRgb(back,chin,.74));
        band(106,21,-104,38,27,1.57,2,chin);
        band(107,20,-121,37,26,1.57,2,chin);
        band(107,18,-133,36,22,1.57,2,chin);
        band(107,17,-141,26,13,1.57,2,chin);
      } else if (rear) {
        band(72,80,24,46,61,.04,.32,flank);
        band(68,58,17,43,59,.16,.72,flank);
        band(66,42,14,34,44,.09,.95,back);
        band(64,32,28,24,30,.24,1,chestnut);
        band(63,21,30,17,23,.95,1.46,chestnut);
        band(62,16,16,15,21,1.37,1.75,chestnut);
        band(61,14,4,14,20,1.57,2,chestnut);
        band(61,12,-19,17,16,1.57,2,back);
        band(62,12,-41,24,16,1.57,2,flank);
        band(63,10,-55,20,12,1.57,2,back);
      } else if (hare) {
        band(79,165,-86,38,44,0,.19,flank);
        band(76,142,-99,28,36,.16,.44,flank);
        band(65,126,-135,20,28,.69,.73,mixRgb(light,chin,.54));
        band(48,111,-162,18,21,.44,.95,chin);
        band(41,95,-171,25,25,.14,1,chin);
        band(40,83,-174,29,24,.09,1,chin);
        band(39,74,-174,23,18,0,1,chin);
        band(39,67,-173,16,10,0,1,chin);
      } else {
        band(61,141,-68,29,36,.12,.37,back);
        band(56,129,-86,21,24,.82,.8,flank);
        band(42,135,-111,14,16,1.43,1,light);
        band(29,131,-132,17,16,1.23,1,flank);
        band(23,121,-145,16,13,.85,1,back);
      }
      add(...rim);
    }
  }
  const quads = soften(cage,hare ? coat : undefined);
  if (hare) {
    // Break the brown summer coat into long streaks of gold and umber.
    for (const v of new Set(quads.flat())) {
      const { x,y,z } = v.p;
      const bib = ease(-57,-147,z)*ease(89,36,Math.abs(x));
      const stripe = noise3(x*.058,(y+.68*z)*.091,(z-y)*.014);
      const guard = noise3(x*.036,y*.029,z*.031);
      const saddle = ease(93,211,y) * ease(-.4,.32,v.normal.y);
      const cheek = ease(232,321,y)*ease(-31,-122,z);
      const patch = mixRgb(light,chin,.27*guard);
      const brindle = mixRgb(shade,patch,ease(.29,.79,stripe));
      let wash = mixRgb(v.color,brindle,.36*saddle);
      wash = mixRgb(wash,light,.31*cheek);
      wash = mixRgb(wash,chin,.87*bib*ease(331,233,y)*(1-ease(.81,1,v.travel)));
      v.color = scaleRgb(wash,.84+.31*guard);
    }
  } else {
    // A dark stripe where the orange summer coat gives way to the bib.
    // Break it up with warm guard hairs, silver at the shoulder.
    for (const v of new Set(quads.flat())) {
      const { x,y,z } = v.p;
      const side = Math.abs(x);
      const grain = noise3(x*.053, (y+.66*z)*.118, (z-y)*.019);
      const brass = noise3(x*.04, (y+.58*z)*.042, z*.024);
      const bib = ease(72,28,side) * ease(111,21,z);
      const stripe = ease(51,76,side) * ease(101,61,side) * ease(171,112,y) * ease(36,106,y);
      const mantle = ease(92,174,y) * ease(228,158,y);
      const gold = mixRgb(light, chin,.17*brass);
      const highlights = .45 * ease(.28,.79,grain) * (.87 + .63*mantle);
      let wash = mixRgb(v.color, gold, highlights*ease(25,63,y));
      wash = mixRgb(wash, shade, stripe*.89);
      const throat = ease(-80,-129,z) * ease(115,184,y);
      wash = mixRgb(wash, chin, bib*Math.max(.7*throat, .84*ease(247,151,y)*ease(-.34,-.86,v.normal.y)));
      v.color = scaleRgb(wash, .8+.32*brass+.29*(grain-.42)+.05*ease(151,237,y));
    }
  }
  paint(b,id,quads,hare);
}
