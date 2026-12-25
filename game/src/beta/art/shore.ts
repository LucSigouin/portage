import { Pen, K, THIN, nextId, half, sides, seq, tau, cos, sin, polar, add, bark, hemp, ink, cream, leaf } from './kit.ts';
import type { P } from './kit.ts';
import { bindSkin, smooth } from '../../look/animals/rig.ts';
import { plumage, tint, vane } from '../../look/art/plumage.js';

import { Vector3 } from 'three';
import { emitGrid, gridNormals, PAINTED } from '../../look/animals/sculpt.ts';

// Rectrices overlap from the outside in. A dark subterminal band and
// pale, slightly worn edges distinguish the first summer tail in flight.
function youngGullTail(b: Pen, id: number) {
  const profile = [[0,.5],[.27,.89],[.55,1],[.72,.97],[.91,.81],[.976,.54],[1,.06]];
  for (let i = -5; i <= 5; i++) {
    const f = i / 5;
    const reach = .178 - f * f * .009 + .002 * sin(2.1 * i);
    b.sheet(6, 2, (j,k) => {
      const [t,w] = profile[j];
      const d = (1 - k) * w * .0136;
      return [f * (.033 + .046 * t) + d,
        .227 + .027 * t - .008 * f * f - .0033 * Math.abs(k - 1) * w + .006 * sin(t * Math.PI),
        -.189 - t * reach + d * f * .26];
    }, (j,k) => j === 5 ? '#d6c4a9' : j >= 3 ? (k ? '#453839' : '#493c3a') :
      (i + k) % 2 === 0 ? '#9c856d' : '#b7a38a', K.PLAIN, id);
  }
}

type GullJoint = 'all' | 'body' | 'fold' | 'head' | 'jaw' | 'legs' | 'toesL' | 'toesR';
export function gull(b: Pen, joint: GullJoint = 'all', body = nextId()) {
  const tip = '#48393a', pink = '#ce7860';
  const speckled = tint('#efe4d6', '#826e60');
  // The plate and the game use the same young bird. Only the animation
  // splits the toes from the tarsi and the folded wing from the back.
  b.at([0, 0, 0], [0, Math.PI, 0], 1, () => {
    if (joint === 'body' || joint === 'all') {
      if (joint === 'all') youngGullTail(b, body);
      else bindSkin(b, x => ['fanL','fanR',smooth(-.11,.11,x)], () => youngGullTail(b, body));
      bindSkin(b, (_, y, z) => ['body', 'head', smooth(.208, .31, y) * smooth(.02, .1, -z)], () => {
        const breast = plumage(b, [
          [-273, 0, -273, 243, -273, 243], [-229, 52, -233, 253, -227, 212], [-161, 85, -159, 272, -161, 161],
          [-55, 106, -55, 295, -47, 111], [26, 108, 19, 295, 64, 108],
          [109, 91, 76, 287, 152, 136], [182, 82, 101, 289, 202, 184],
          [230, 72, 110, 294, 229, 239], [268, 66, 108, 304, 243, 280],
          [302, 71, 99, 321, 258, 308], [328, 73, 98, 341, 264, 331],
          [353, 66, 107, 364, 253, 358], [378, 52, 125, 386, 229, 384],
          [393, 27, 148, 398, 203, 398], [401, 0, 176, 403, 176, 403],
        ], (a, [, y, z]) => speckled(.31 + .38 * a - .0021 * z + Math.max(y - 260, 0) * .0032),
        { id: body, contour: true, sides: 20 });
        for (const s of sides) {
          // Place the eye and all its bands on the same triangles as
          // the cheek so the mask follows even the largest begging tilt.
          const rings = [[16, .237, .48], [13.26, .162, 1.41], [11.52, .142, 2.51],
            [9.07, .111, 3.73], [.01, .001, 4.08]];
          const socket = (a: number, y: number, h: number): P => {
            const [x, v, z] = breast(s, 340 + y + 6.5*a, -.394 + a, h);
            return [x / 1000, v / 1000, z / 1000];
          };
          b.sheet(4, 17, (i,j) => {
            const [height, width, rise] = rings[i];
            return socket(width*cos(j*tau/17), height*sin(j*tau/17), rise);
          }, (i,j) => (j < 8 ? ['#886854','#35252a','#633b2a','#191723'] :
            ['#c79d72','#4c3230','#a46739','#151927'])[i], K.PLAIN, body);
          for (const [a, y, r, tone] of [[-.037, 3.3, 2.44, '#fff6db'], [.036,-4.31,1.19,'#90b3c6']] as const) {
            b.sheet(1, 7, (i,j) => socket(a + i*r*cos(j*tau/7)/77, y + i*r*sin(j*tau/7), 5.07), tone, K.PLAIN, body);
          }
          for (const [y,a,d,tone] of [[349,-.77,1,'#b88b65'], [355,-.67,1,'#f7e7cb'],
            [318,-.42,-1,'#b28767'], [337,-.19,-1,'#bea079'], [330,-.126,-1,'#e2ceb0']] as const) {
            vane(b, breast, s, [[y,a,.002],[y+6*d,a+.13,.043],[y+8*d,a+.275,.043],
              [y+6*d,a+.376,.004]], tone, body, 1.52);
          }
          const streak = tint('#986e52', '#ede2cd');
          for (let i = 0; i < 29; i++) {
            const y = 199 + b.rand()*191, a = -1.32 + b.rand()*2.5;
            if (y > 310 && y < 372 && a < -.03 && a > -.98) continue;
            const length = 17 + 14*b.rand();
            const width = .018 + .025*b.rand();
            const curl = .09 + .062*sin(i*2.41);
            const rows = [[0,.07],[.328,.84],[.71,1],[1,.14]].map(([t,w]) =>
              sides.map(k => {
                const h = a + width*k*w + curl*(1 - t) - .037*sin(t*half*2);
                return new Vector3(...breast(s,y - (1-t)*length,h,1.23))
                  .multiplyScalar(.001).applyMatrix4(b.root!);
              }));
            const tones = rows.map((row,r) => row.map((_,k) =>
              streak([.53,.08,.19,.72][r] + .115*k + .177*sin(i*3.7) + (a < -.28 ? .21 : 0))));
            const tex = rows.map(row => row.map((): [number,number] => [0,0]));
            emitGrid(b, rows, gridNormals(rows,false), tones, tex, body, K.PLAIN, b.rand());
          }
        }
      });
    }
    for (const s of sides) {
      if (joint === 'fold' || joint === 'all') {
        const coverts = tint('#57473e', '#b9a890');
        const skin = plumage(b, [
          [-318, 256, 0, 0, s * 26], [-262, 251, 24, 23, s * 42],
          [-146, 240, 49, 53, s * 67], [-32, 228, 53, 75, s * 77],
          [48, 225, 36, 58, s * 78], [141, 211, 0, 0, s * 43],
        ], (a, [x, y, z]) => {
          const broken = .07 * sin(x * .17 + y * .137 - z * .069) + .062 * sin(y * .225 + z * .09);
          return coverts(.45 + .37 * a + z * .00175 + broken);
        }, { id: body });
        for (let j = 0; j < 6; j++) {
          const a = -.97 + .367 * j;
          const end = [-353,-363,-355,-342,-318,-295][j];
          const profile = [[0,.12],[.068,.612],[.269,1],[.61,1],[.84,.84],[1,.61]];
          b.sheet(5,2,(i,q) => {
            const [t,w] = profile[i];
            const z = end * (1-t) - 145*t;
            const k = q-1;
            const [x,y] = skin(s, Math.max(-235,z), a + .241*w*k, t > .82 ? -.95 : k ? .86 : 2.58);
            const f = Math.max(0,(-235-z)/(-235-end));
            return [(x*(1-f) + s*(15 + 3.53*j + k*5.97*w)*f) / 1000,
              (y*(1-f) + (254 + j*3.17 + 4.76*k*w)*f) / 1000, z/1000];
          }, (i,q) => i === 0 ? '#c2aa89' : q === 0 ? tip : j%2 ? '#60504a' : '#59453e', K.PLAIN, body);
        }
        // The juvenile coverts wear unevenly. Pull the buff fringe
        // towards the shaft on one side of each overlapping feather.
        const wash = tint('#514038','#dfc09c');
        for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) {
          const phase = 2.38*i + 2.54*j + .68*s;
          const a = -.926 + j*.369 + .067*sin(phase);
          const z = -218 + 72*i + 16*sin(phase*.845) + 4.66*(j-2)**2;
          const width = .193 + .031*cos(phase);
          const len = 141 - 16*i + 17*sin(phase*.61);
          const rows = [[0,.101],[.171,.83],[.478,1],[1,.201]].map(([t,w]) =>
            [-1,0,1].map(k => {
              const u = Math.min(96,z + t*len + k*w*(9 + 8*cos(phase)));
              const h = a + k*width*w + .13*t + .085*sin(t*half);
              const lift = 1.81 + .46*i + (k === 0 ? 1.89 : 0) - 8*t*t;
              return new Vector3(...skin(s,u,h,lift)).multiplyScalar(.001).applyMatrix4(b.root!);
            }));
          const tones = rows.map((row,r) => row.map((_,k) => {
            const buff = [.94,.427,.126,.17][r] + .098*cos(phase + r) + .038*i + .042*a;
            return wash(buff + [-.011,.086,.135][k]);
          }));
          const grain = rows.map(row => row.map((p): [number,number] => [4.5*p.z, 4.6*p.y]));
          emitGrid(b, rows, gridNormals(rows,false), tones, grain, body, PAINTED.FUR, b.rand());
        }
      }
      const x = s * .041, foot: P = [x, .01, -.038];
      if (joint === 'legs' || joint === 'all') {
        const rows = [
          [.167,-.054,.021], [.119,-.057,.018], [.106,-.062,.011], [.093,-.071,.0078],
          [.087,-.073,.0094], [.078,-.069,.0078], [.022,-.044,.0052], [.01,-.038,.0061],
        ];
        b.sheet(7,6,(i,j) => {
          const [y,z,r] = rows[i];
          const swing = [.003,.007,.009,.011,.011,.01,.003,0][i];
          return [x + r*cos(j*tau/6),y,z + swing*s + 1.09*r*sin(j*tau/6)];
        }, (i,j) => i < 2 ? '#d4bda0' : j === 1 ? '#f8ad84' : i === 4 || j === 4 ? '#994848' : pink,
        K.PLAIN, nextId());
      }
      if (joint === (s > 0 ? 'toesL' : 'toesR') || joint === 'all') {
        // A shallow scoop between the toes, with a raised knuckle and
        // tapered nail. Turn each foot a little away from the other.
        const webId = nextId();
        const toes: P[] = [-1, 0, 1].map(i => [x + .032 * i + .007 * s, .005, i ? .018 - s * i * .004 : .04]);
        const scallop = (i: number): P => [x + .014 * i + .006 * s, .0035, .023 - s * i * .003];
        const arc = [toes[0], scallop(-1), toes[1], scallop(1), toes[2]];
        const knuckle = arc.map(([u, , v], i): P =>
          [x + (u - x) * .47, i % 2 ? .006 : .01, foot[2] + (v - foot[2]) * .47]);
        b.sheet(4, 2, (i, j) => j === 2 ? arc[i] : j ? knuckle[i] : add(foot, (i - 2) * .001),
          (_, j) => j ? '#f6ac83' : '#df866c', K.PLAIN, webId);
        for (const [i, end] of toes.entries()) {
          const mid = knuckle[i * 2];
          b.beam(foot, mid, .0046, '#c06c55', { id: webId, r2: .0038 }, 4);
          b.beam(mid, end, .0038, '#ba624c', { id: webId, r2: .0028 }, 4);
          b.beam(end, add(end, (i - 1) * .003, -.004, .006), .0027, '#643f37', { id: webId, r2: .0003 }, 4);
        }
        b.beam(foot, add(foot, s * .003, -.006, -.016), .004, '#ad5946', { id: webId, r2: .001 }, 4);
      }
    }
    if (joint !== 'head' && joint !== 'jaw' && joint !== 'all') return;
    const billId = nextId();
    // The shorter lower mandible fits just inside the hook. The warm
    // mouth lining and chin turn together as the young gull begs.
    const options = { id: billId, sides: 10, steps: 1, soft: false };
    if (joint !== 'head') {
      plumage(b, [[232,311,22,8],[253,311,21,8],[287,311,16,6],[311,309,14,8],
        [322,309,10,5],[327,308,5,3],[329,308,0,0]], ink, options);
      plumage(b, [[234,317,22,1],[253,318,21,2],[287,317,16,1.8],[311,316,14,2.1],
        [323,313,10,1.2],[327,310,6,1],[329,308,0,0]], '#da8858', {...options,sides:6});
      const tongue = [[.259,.318,.011],[.272,.322,.009],[.284,.321,.007],[.302,.318,.005],[.308,.317,.0004]];
      b.sheet(4,2,(i,j) => {
        const [z,y,w] = tongue[i];
        return [(j-1)*w, y - .002*Math.abs(j-1), z];
      }, (i,j) => i === 0 ? '#9a4940' : j ? '#ca7354' : '#e78b62', K.PLAIN, billId);
      if (joint === 'jaw') return;
    }
    plumage(b, [[234,324,23,10],[253,328,22,14],[287,324,17,9],[302,323,16,9],[311,322,15,9],
      [318,321,13,9],[323,319,11,9],[331,313,7,8],[335,307,4,5],[337,298,0,0]], '#655051', options);
    if (joint === 'head') {
      bindSkin(b, (_, y) => ['head','jaw',smooth(.322,.314,y)], () => {
        // The sides stretch at the lip but stay close to the cheek
        // halfway down the opening, forming a curved commissure.
        const curve = [[-.02,.251],[-.019,.273],[-.012,.268],[0,.265],[.012,.268],[.019,.273],[.02,.251]];
        b.sheet(4,6,(i,j) => {
          const [x,z] = curve[j];
          const corner = sin(i * half / 2) * (x/.02)**2;
          return [x * (1 - .12 * corner), .322 - .002*i, z - .009*corner];
        }, (i,j) => j === 0 || j === 5 ? '#96533f' : i > 1 ? '#7b3940' : '#4b2b34', K.PLAIN, billId);
      });
    }
    // A fine cool ridge on the dark young bill catches the open sky.
    const ridge = [[.252,.342,.001],[.284,.335,.004],[.31,.331,.0035],[.323,.328,.002],[.332,.32,.0005]];
    b.sheet(4, 1, (i,j) => [(2*j-1)*ridge[i][2],ridge[i][1],ridge[i][0]], '#a79785', K.PLAIN, billId);
    for (const s of sides) b.oval([s * .0173, .324, .281], [.002, .0022, .008], ink, [0, -.137 * s, 0], billId);
  });
}

function rushes(b:Pen,p:P,s:number) {
  b.at(p,[0,0,0],s,()=>{
    for(let i=0;i<12;i++){
      const a=i*2.395;
      const h=.09+b.rand()*.215;
      const q=polar([0,0,0],.051,a);
      b.sheet(5,1,(j,k)=>{
        const t=j/5;
        return polar(polar(q,.128*t*t,a,t*h),.015*(k-.5)*(1-t*t),a+half);
      },['#6c8740','#a3a047','#455e36','#b3b45e'][i%4],K.LEAF);
    }
  });
}
export function nest(b: Pen) {
  // A mud sill holds the hollow above the chop. Push out the water side
  // and flatten the uphill lip where the parents climbed over it.
  const bowl = (r: number, a: number, y: number): P => {
    const warp = .027 * sin(3 * a) + .044 * sin(5 * a + .6) + .024 * sin(8 * a);
    const lip = r * (.047 * sin(2 * a) + .022 * cos(5 * a) - .014 * sin(a));
    return [r * (1 + warp) * cos(a), y + lip, r * (.86 + warp) * sin(a)];
  };
  const profile = [[.401, -.086], [.391, .012], [.347, .099], [.295, .162],
    [.236, .163], [.173, .104], [.115, .088], [0, .086]];
  b.sheet(7, 28, (i, j) => bowl(profile[i][0], j * tau / 28, profile[i][1]),
    i => ['#392e28', '#553420', '#764e2d', '#654523', '#62422c', '#503526', '#432f29'][i], K.PLAIN);

  // Draw upright along the profile as well as around it, so the thin
  // outer strands stay on the mud even on the steep side of the sill.
  const tones = ['#ad753e', '#f4c56d', '#c49048', '#8d9147', '#f0ce89', '#a87344', '#b6a04c'];
  const reed = (a: number, row: number, lift: number): P => {
    const i = Math.floor(row), f = row - i;
    const [r, y] = profile[i], [r2, y2] = profile[i + 1];
    const side = Math.min(1, (3 - row) / 1.75);
    return bowl(r + (r2 - r) * f + lift * side, a, y + (y2 - y) * f + lift * (1 - .8 * Math.abs(side)));
  };
  for (let i = 0; i < 97; i++) {
    const start = i * 2.4;
    const row = 1.14 + 4.16 * b.rand();
    const span = (.68 + .996 * b.rand()) * (i % 3 ? 1 : -1);
    const width = .079 + b.rand() * .128;
    const lift = b.rand() * .017 + .009;
    const id = i % 9 ? THIN : nextId();
    b.sheet(7, 2, (j, k) => {
      const t = j / 7;
      const a = start + span * t;
      const axis = Math.max(1.21, row + .32 * sin(t * 4 + i) - .26 * t ** 4);
      const twist = Math.abs(k - 1) * (.006 + .003 * sin(7 * t + i));
      const cross = axis + (k - 1) * width * (.92 - .73 * t ** 3);
      const wave = .007 * sin(7 * t + i) - .024 * (1 - t) ** 3 + .017 * t ** 5;
      return reed(a, cross, lift - twist + wave);
    }, (_, k) => k ? tones[i % tones.length] : ['#be8743', '#dda559', '#935f32', '#8f773b'][i % 4], K.PLAIN, id);
  }
  // Fine dry stalks cross the broader rushes. A handful lies pressed
  // flat against the inside of the bowl.
  for (let i = 0; i < 71; i++) {
    const a = 2.399 * i, row = i % 5 === 0 ? 5.85 : 1.34 + 3.98 * b.rand();
    const len = .73 + .8 * b.rand(), lean = .94 * (b.rand() - .5);
    b.sheet(5, 1, (j, k) => {
      const t = j / 5;
      return reed(a + len * t, row + lean * t + .18 * sin(t * 5 + a) + k * (.134 - .091 * t),
        (row > 5.5 ? .01 : .028) + .009 * sin(5 * t + i));
    }, ['#edbd74', '#966336', '#ad7d42', '#f5d99d', '#6a4c31'][i % 5], K.PLAIN, i % 6 ? THIN : nextId());
  }
  rushes(b, [-.319, -.058, -.123], 1.35);
  rushes(b, [.319, .014, .11], 1.02);
  for (const [x, h, s] of [[-.355, .297, -.089], [-.328, .382, -.041], [-.317, .344, .063]]) {
    const base: P = [x, -.084, -.152];
    const tip: P = [x + s, h, -.162];
    const head = nextId();
    b.beam(base, tip, .006, '#71813d', { id: head, r2: .003 });
    const levels = [[-.121, .003], [-.113, .013], [-.087, .015], [.005, .014], [.018, .006], [.025, .001]];
    b.sheet(5, 7, (i, j) => {
      const [y, r] = levels[i];
      return polar(add(tip, s * y / (h + .084)), r, j * tau / 7, y);
    }, (i, j) => i === 4 ? hemp : j < 3 ? '#8a422b' : '#633326', K.PLAIN, head);
  }
  // A barred feather has caught across the near lip. Stagger the cream
  // marks on either side of the shaft and nick the outer vane.
  const id = nextId();
  const vane = (t: number, s: number): P => {
    const angle = 1.614 - .721 * t;
    const notch = t === .375 || t === .8125 ? .55 : 1;
    const width = Math.max(0, sin(Math.PI * t)) ** .65 * (s < 0 ? .026 : .038 * notch);
    return bowl(.278 + .024 * sin(t * 4) + width * s, angle, .198 + .005 * sin(t * 6) - Math.abs(s) * .004 - .014 * s);
  };
  b.sheet(16, 4, (i, j) => vane(i / 16 + Math.abs(j - 2) * .018 * sin(i * tau / 32), j / 2 - 1),
    (i, j) => (i === 3 || i === 7 || i === 10) && (j === 0 || j === 3 || i === 7) ? cream : j === 1 ? '#243337' : ink,
    K.PLAIN, id);
  b.stroke(seq(11, i => add(vane((i - 1) / 9, 0), 0, .002)), .0018, '#e9cc98');
  for (const side of sides) for (let i = 0; i < 9; i++) {
    const root = i * .024;
    b.sheet(3, 1, (j, k) => {
      const t = j / 3;
      return vane(root + .107 * t + k * (.019 - .015 * t), side * t * (1.32 + .24 * cos(19 * i)));
    }, i % 3 ? '#5a5351' : '#917d65', K.PLAIN, THIN);
  }
}

// Scallops cut across the grain. Offset the broken heartwood toward the
// fall, leaving a few fibres sticking out of the torn hinge.
function gnawed(b: Pen, p: P, h: number, r: number, fall: number) {
  const n = 24;
  const rim = seq(n, j => .52 + .11 * cos(j * tau / n - fall) + .13 * b.rand());
  const tooth = seq(n, () => b.rand());
  const id = nextId();
  const point = (i: number, j: number, lift = 0) => {
    const a = j * tau / n, k = rim[j % n], t = tooth[j % n];
    const root = Math.max(0, sin(5 * a + fall)) ** 3 * (1 + .37 * sin(2 * a));
    const level = [-.048, .073, .245, k - .042, k, k * .64 + .296, .818 + .041 * t, .895 + .04 * t, .935 + .052 * t, .937][i];
    const width = [1.56 + 1.08 * root, 1.25 + .58 * root, 1 + .25 * root, .963, .97, .71, .44, .275, .19, 0][i];
    const lean = r * (.19 * level + .14 * Math.max(0, i - 5) / 4);
    return polar(polar(p, lean, fall, h * level), r * (width * (.932 + .135 * t) + lift), a + .12 * sin(5 * level));
  };
  const pared = ['#c0874c', '#ebb875', '#f7d497', '#f5c485', '#ffdda1'];
  b.sheet(9, n, point, (i, j) => {
    if (i < 4) return i === 0 ? '#503a31' : ['#754834', '#835239', '#674034', bark, '#965c3b'][Math.floor(tooth[j] * 5)];
    if (i === 8) return '#ae723c';
    return pared[Math.min(4, Math.floor(3.7 * tooth[j]) + (i > 5 ? 1 : 0))];
  }, i => i < 4 ? K.BARK : K.WOOD, id, 1);
  for (let j = 0; j < n; j++) {
    const t = tooth[j];
    // The two incisors leave short paired grooves in the bevel.
    if (j % 3 === 0) for (const offset of [.15, .52]) {
      const row = t > .4 ? 5 : 4;
      b.sheet(3, 1, (i, k) => {
        const a = point(row, j, .028), c = point(row, j + 1, .028), d = point(row + 1, j, .028);
        const u = offset + (k - .5) * (i === 0 || i === 3 ? .027 : .193);
        const v = i * (.31 - .098 * t) + (k ? .033 : .088);
        return add(a, (c[0] - a[0]) * u + (d[0] - a[0]) * v, (c[1] - a[1]) * u + (d[1] - a[1]) * v,
          (c[2] - a[2]) * u + (d[2] - a[2]) * v);
      }, i => i === 2 ? cream : '#bb7437', K.PLAIN, THIN);
    }
    // Long fissures taper out inside the bark and pale slashes break up the cuts.
    if (t > .32) b.sheet(3, 1, (i, side) => {
      const a = point(i + 1, j, .026), c = point(i + 1, j + 1, .026);
      const f = (side ? .33 : .06) * (i === 1 || i === 2 ? 1 : .04);
      return add(a, (c[0] - a[0]) * f, (c[1] - a[1]) * f, (c[2] - a[2]) * f);
    }, t > .83 ? '#bb7542' : '#402c29', K.PLAIN, THIN);
    if (j % 2 === 0) {
      const a = point(4, j, .023), c = point(5, j + 1, .023), d = point(6, j + 2, .034);
      b.sheet(2, 1, (i, k) => add([a, c, d][i], 0, k * (i === 1 ? .011 : .001)),
        t > .49 ? '#ae6935' : cream, K.PLAIN, THIN);
    }
    if (j % 4 === 1 && t > .25) {
      const start = point(7, j), end = point(8, j + 1);
      b.beam(start, polar(end, r * .13, fall, h * (.023 + .046 * t)), r * .103, t > .5 ? cream : hemp,
        { r2: .0018, id: THIN, kind: K.WOOD }, 3);
    }
  }
}

// Cup each shaving along the grain, with a torn end and a dark rind.
function shavings(b: Pen, p: P, r: number, fall: number, count: number) {
  for (let i = 0; i < count; i++) {
    const a = fall + (b.rand() - .5) * (i % 3 ? tau : 2.1);
    const base = polar(p, r * (1.48 + 3 * b.rand() ** 1.65), a, .004);
    const turn = tau * b.rand(), len = .034 + b.rand() * .093;
    const width = .009 + b.rand() * .018, curl = .004 + .017 * b.rand();
    const tone = [hemp, '#efc17d', cream, '#b27b43'][i % 4];
    b.sheet(3, 2, (j, k) => {
      const along = [.04, .33, .69, k === 1 ? .78 : 1][j] - .5;
      const side = (k - 1) * [.21, .93, .78, .47][j] + .24 * along;
      const lift = Math.abs(side) * .005 + curl * along * (along + .68);
      return polar(polar(base, len * along, turn, lift), width * side, turn - half);
    }, (j, k) => !j && i % 3 === 0 ? bark : k ? tone : i % 4 ? '#edbe80' : '#a26235',
    K.PLAIN, i % 5 ? THIN : nextId());
  }
}

// Strip the long shoot in patches, leaving one fork attached to the crook.
function peeled(b: Pen, p: P, turn: number, scale: number, s: number) {
  b.at(p, [0, turn, 0], scale, () => {
    const id = nextId();
    const branch = (t: number, a: number, r: number): P =>
      [t, .029 + .011 * cos(9 * t) + r * cos(a), s * (.055 * sin(6 * t + .35) + r * sin(a))];
    const row = [-.485, -.449, -.385, -.27, -.168, -.07, .046, .146, .24, .348, .441, .485];
    b.sheet(row.length - 1, 9, (i, j) => {
      const a = j * tau / 9;
      const end = i === 0 || i === row.length - 1;
      const x = row[i] + (end ? 0 : .016 * cos(3 * a + i * 1.37));
      return branch(x, a, end ? 0 : .032 - .017 * x + .003 * sin(a * 4));
    }, (i, j) => {
      if (i === 0 || i === row.length - 2) return cream;
      if (i <= 2 + 1.3 * cos(j * tau / 9) || (j > 4 && i < 7)) return j % 3 ? bark : '#8d5834';
      return j % 4 ? '#e7b475' : '#f4cb8c';
    }, K.WOOD, id, 0);
    for (const [a, start, len] of [[.53, -.21, .59], [1.37, -.23, .34], [4.94, -.19, .42], [5.39, -.18, .38], [5.94, -.095, .48]]) {
      b.sheet(8, 1, (i, k) => {
        const x = start + len * i / 8;
        const spread = (.09 + .18 * sin(i * .49)) * (k - .5);
        return branch(x, a + spread + .1 * sin(i), .035 - .017 * x);
      }, a > 5 ? '#fbd499' : '#914e30', K.WOOD, THIN, 0);
    }
    const fork = branch(-.077, 0, 0), elbow: P = [.047, .069, -.113 * s];
    b.beam(fork, elbow, .021, '#a96b3e', { id, r2: .016 });
    b.beam(elbow, [.189, .03, -.176 * s], .016, hemp, { id, r2: .008 });
    b.beam(elbow, [.064, .092, -.172 * s], .01, bark, { id, r2: .003 });
    // A single curl of bark springs up where the peeling stopped.
    b.sheet(7, 1, (i, j) => {
      const t = i / 7;
      return branch(-.16 + .1 * sin(t * 2.8), (j - .5) * (.72 - .55 * t), .034 + .064 * t * t);
    }, i => i < 4 ? bark : '#ae6d39', K.BARK, id);
  });
}

export function stumps(b: Pen) {
  for (const [x, z, h, r, fall, count] of [[0, 0, .42, .084, 2.3, 23], [.68, -.24, .29, .063, .22, 14], [-.5, .43, .55, .101, 4.58, 38]]) {
    const p: P = [x, 0, z];
    gnawed(b, p, h, r, fall);
    // Fragments along the bark split off in small curls.
    for (let j = 0; j < 7; j++) {
      const a = j * tau / 7 + fall;
      b.sheet(5, 1, (i, k) => {
        const t = i / 5;
        return polar(p, r * (.78 + .59 * sin(t * 1.9)), a + (k - .5) * (.18 - .143 * t),
          h * (.31 + .1 * sin(a * 3) + .158 * t));
      }, i => i === 4 ? '#deb572' : '#ad6c3f', K.BARK, THIN, 1);
    }
    shavings(b, p, r, fall, count);
  }
  rushes(b, [-.624, -.013, .397], .87);
  rushes(b, [.723, -.009, -.134], .63);
  const sprout: P = [.157, 0, .04];
  for (let j = 0; j < 4; j++) leaf(b, sprout, polar(sprout, .127, j - .9, .08 + .04 * sin(j * 3)), .027, '#778f45');
  peeled(b, [-.36, 0, -.426], -.097, .94, 1);
  peeled(b, [.407, 0, .438], -.61, .73, -1);
}

export function tracks(b:Pen) {
  const centre:P=[0,0,0];
  for(let i=0;i<10;i++){
    const p:P=[(i%2?.212:-.212)+.087*sin(1.2*i),.013,1.741-i*.391];
    for(const s of sides){
      const toe=add(p,s*.052);
      b.oval(toe,[.058,.024,.14],'#88613d',[0,s*.229,0],THIN,K.SOIL,9);
      b.oval(add(toe,0,.013,-.009),[.042,.019,.115],'#3a2d28',[0,s*.245,0],THIN,K.SOIL,9);
      b.oval(add(p,s*.073,0,.151),[.025,.012,.038],bark,centre,THIN,K.SOIL,7);
    }
  }
}
