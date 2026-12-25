import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { KIND } from '../b2/detail.js';
import { nextId, rng, THIN, type Builder, type Triple } from '../b2/geo.js';
import type { NodeStage } from '../nodes.ts';

const { cos, sin, PI } = Math;

function cap(b: Builder, rim: Vector3[], centre: Vector3, tone: string, id: number): void {
  const vertices = [];
  for (let j = 1; j < rim.length; j++) vertices.push(...rim[j - 1], ...centre, ...rim[j]);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  g.computeVertexNormals();
  b.add(g, tone, { id, kind: KIND.SOIL });
}

// Erosion leaves a succession of ledges, wider in front where the clay
// has slumped. Both levels share the same contours and the same undercut.
export function clayBank(b: Builder, state: boolean | NodeStage): void {
  const start = b.p.length;
  const close = typeof state === 'boolean';
  const count = close ? 36 : 10;
  const earth = nextId(), clay = nextId();
  const angle = (j: number) => 2 * PI * j / count;
  const contour = (h: number, width: number, depth: number, offset: number, cut = 0) =>
    Array.from({ length: count + 1 }, (_, j) => {
      const a = angle(j % count), x = -sin(a), z = cos(a);
      const scallop = .065 * sin(5 * a + h) + .049 * cos(9 * a - h * 2) + .03 * sin(17 * a + h);
      const hill = .87 - .18 * x + .068 * sin(4 * a + .2) + .036 * cos(9 * a);
      const bite = cut * Math.max(0, z) ** 2;
      const slip = Math.sin(Math.min(1, Math.max(0, h / .56)) * PI);
      const scar = .074 * sin(4 * a + 1.5) - .05 * sin(9 * a - .4) + .03 * cos(15 * a);
      return new Vector3(
        width * x * (1 + scallop) - .16 * h,
        h * hill + slip * scar,
        depth * z * (1 + scallop) + offset - bite + slip * scar * z * .33,
      );
    });
  const floor = contour(-.085, 1.29, .89, -.22);
  const lip = contour(.56, .91, .54, -.28);
  const crown = contour(.83, .73, .45, -.33);
  const top = contour(.89, .39, .25, -.32);
  const turf = [lip, contour(.62, .96, .58, -.26), contour(.76, .93, .54, -.28), crown, top];
  const moss = nextId();
  const greens = ['#5d6d37', '#7a8434', '#a3a846', '#849537', '#a5a948'];
  const patch = (j: number) => sin(angle(j) * 4) + sin(angle(j) * 7 + .59) * .56;
  const bankTone = (i: number, j: number) => {
    if (i < 2) return i ? '#8b5439' : '#503326';
    if (i === 2 && patch(j) < -.77) return '#ad753e';
    return greens[Math.max(0, Math.min(4, Math.floor(patch(j) + i - .5)))];
  };
  b.grid(turf, bankTone, () => earth, { kind: KIND.SOIL });
  if (close) {
    // Thin ruffles of moss spill across the lip and disguise the regular
    // edge. Socket both rows in the sod, leaving only the hem free.
    const border = (j: number) => patch(j) < -.52 || patch(j - 1) < -.52;
    const edge = turf[2].map((p, j) => {
      if (border(j)) return p;
      const a = angle(j), fall = .067 + patch(j) * .061 + .038 * sin(15 * a);
      return p.clone().add(new Vector3(-.067 * sin(a), -fall, .062 * cos(a)));
    });
    const fold = turf[2].map((p, j) => border(j) ? p.clone().lerp(crown[j], .53) : p.clone().lerp(crown[j], .44)
      .add(new Vector3(-.079 * sin(angle(j)), .043 + .024 * patch(j), .072 * cos(angle(j)))));
    b.grid([edge, fold, crown], (i, j) => patch(j) < -.52 ? null :
      (i === 0 ? greens[Number(patch(j) > .54)] : greens[2 + j % 3]), () => moss, { kind: KIND.SOIL });
  }
  const centre = new Vector3(-.2, .785, -.33);
  cap(b, top, centre, '#8c994b', earth);

  // Bent grass grows in fans, clustered at the high end. Thin pen tips
  // let the bright blades read without outlining them individually.
  const random = rng(2173);
  const tuft = (p: Vector3, size: number, stems: number) => {
    for (let i = 0; i < stems; i++) {
      const a = 2.4 * i + random();
      const h = size * (.58 + .47 * random());
      const run = size * (.38 + random() * .68);
      const dx = run * cos(a), dz = run * sin(a);
      const width = (close ? .008 : .022) + h * .041;
      const blade = (t: number, y: number, r: number) => [-1, 1].map(sign => new Vector3(
        p.x + dx * t - sin(a) * sign * width * r + .07 * t, p.y + y * h, p.z + dz * t + cos(a) * sign * width * r));
      const base = blade(.02, -.25, 1);
      const tip = blade(1, 1.15 - run * .96, .045);
      const straw = i % 4 === 0;
      const mid = blade(.39, .59, .85);
      b.grid(close ? [base, mid, tip] : [base, tip], j => j === 0 ? (straw ? '#b68d3e' : '#667b37') :
        (straw ? '#ffd868' : '#bfce52'), () => THIN, { kind: KIND.PLAIN });
    }
  };
  if (close) {
    for (const [j, height, stems] of [[1,.23,6], [5,.36,11], [7,.27,8], [14,.19,6], [19,.29,9], [24,.18,6],
      [28,.26,9], [29,.22,6], [33,.15,5]]) tuft(crown[j], height, stems);
    tuft(top[10], .33, 8);
    tuft(top[28], .27, 7);
    tuft(top[31], .18, 6);
    tuft(top[13], .3, 8);
    tuft(crown[4], .21, 6);
  } else {
    for (const j of [1, 2, 5, 8]) tuft(crown[j], .32, 4);
  }
  // Woody roots break out through the turf, split where the rain has
  // scoured the lip and trail into finer rootlets in front of the seam.
  const root = (r: number, points: Triple[]) => {
    const bark = nextId();
    const path = points.map(p => new Vector3(...p));
    const rings = path.map((p, i) => {
      const tangent = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize();
      const along = new Vector3(0, 0, 1).cross(tangent).normalize();
      const out = tangent.clone().cross(along);
      const radius = r * (1 - .94 * i / (path.length - 1));
      const ring = [along, out, along.clone().negate(), out.clone().negate(), along];
      return ring.map(v => p.clone().addScaledVector(v, radius));
    });
    b.grid(rings, (_, j) => ['#b97b40', '#8c522e', '#452c27', '#543326'][j],
      () => bark, { kind: KIND.BARK });
  };
  if (close) {
    root(.048, [[-.62,.68,.05], [-.62,.69,.23], [-.56,.57,.31], [-.58,.47,.36],
      [-.45,.4,.42], [-.39,.29,.47], [-.41,.22,.47], [-.35,.14,.55]]);
    root(.026, [[-.58,.47,.36], [-.69,.42,.34], [-.73,.31,.37], [-.83,.24,.34]]);
    root(.016, [[-.45,.4,.42], [-.51,.33,.45], [-.49,.26,.48]]);
    root(.033, [[.14,.56,.2], [.17,.56,.4], [.295,.44,.41], [.38,.36,.4], [.42,.32,.45], [.49,.17,.48]]);
    root(.016, [[.295,.44,.41], [.28,.34,.43], [.32,.28,.47]]);
    root(.052, [[-.83,.64,-.46], [-1.03,.57,-.44], [-1.08,.47,-.37], [-1.14,.38,-.41],
      [-1.22,.29,-.37], [-1.26,.16,-.23], [-1.23,.11,-.22]]);
    root(.024, [[-1.14,.38,-.41], [-1.17,.31,-.54], [-1.16,.22,-.57], [-1.17,.15,-.62]]);
    root(.042, [[.27,.48,-.64], [.35,.49,-.85], [.42,.39,-.9], [.38,.31,-.98], [.46,.15,-1.04]]);
    root(.023, [[.42,.39,-.9], [.54,.28,-.89], [.6,.24,-.98], [.65,.14,-.97]]);
  } else {
    root(.054, [[-.62,.64,.08], [-.56,.58,.31], [-.58,.43,.38], [-.39,.25,.49]]);
    root(.042, [[.27,.48,-.64], [.35,.49,-.85], [.46,.15,-1.04]]);
  }
  // The damp earth stains the ground just beyond the fallen clods.
  // Lower the outer edge below the trail to break the wash on slopes.
  if (close) {
    const stain = floor.map(p => new Vector3(p.x * .95, .075, p.z * .96));
    const hem = floor.map((p, i) => {
      const spread = 1.26 + .115 * cos(angle(i) * 8 + 1.6);
      const x = p.x * spread;
      return new Vector3(x, -.043 - Math.max(0, x - 1.4) * .18, (p.z + .2) * spread - .2);
    });
    b.grid([hem, stain], () => '#534633', () => THIN, { kind: KIND.SOIL });
    const crumbs = rng(3187);
    for (let j = 0; j < 44; j++) {
      const a = [1.12, -.43, -2.55, 1.75, .12, -1.32][j % 6] + (crumbs() - .5) * .51;
      const r = .043 + .081 * crumbs();
      const spread = 1.06 + .22 * crumbs();
      const x = -1.18 * sin(a) * spread, z = -.14 + .86 * cos(a) * spread;
      const points = Array.from({ length: 4 }, (_, k) => new Vector3(
        x - 1.2 * r * sin(a + k * PI / 2), -.035 - .18 * Math.max(0, x - 1.32), z + .9 * r * cos(a + k * PI / 2)));
      cap(b, [...points, points[0]], new Vector3(x - .25 * r, .7 * r, z),
        ['#89705b', '#9aa29b', '#bd8251', '#624832', '#a1a28e'][j % 5], THIN);
    }
  }
  // Flakes sheared from the lower shelves. The wide, dark skirts are
  // buried at their edges, so the clods sit in their own pigment stain.
  const clod = (x: number, z: number, w: number, d: number, h: number, cool: boolean) => {
    const random = rng(Math.floor(10000 * x + 18500 * z));
    const ink = nextId(), sides = close ? 6 : 4;
    const ring = (r: number, y: number) => {
      const points = Array.from({ length: sides }, (_, j) => {
        const a = j * 2 * PI / sides + z;
        const radius = r * (.8 + .38 * random());
        return new Vector3(x - w * radius * sin(a), y * (.84 + .27 * random()), z + d * radius * cos(a));
      });
      return [...points, points[0]];
    };
    const low = ring(1.23, -.07), high = ring(.56, h * .83);
    const heel = ring(1, .042);
    const body = cool ? '#779091' : '#a76c45';
    const crust = cool ? '#b9c0ae' : '#d39b5c';
    b.grid(close ? [low, heel, high] : [low, high], i => close && !i ? '#493b32' : body,
      () => ink, { kind: KIND.SOIL });
    cap(b, high, new Vector3(x - .08 * w, h, z), crust, ink);
  };
  if (close) {
    clod(-1.09, -.38, .25, .31, .24, false);
    clod(-1.15, -.04, .19, .22, .13, true);
    clod(.81, -.79, .26, .26, .27, false);
    clod(.98, -.65, .22, .16, .15, false);
    clod(.36, -.99, .18, .12, .11, true);
    clod(.99, .05, .26, .27, .24, false);
    clod(.89, .25, .15, .18, .14, true);
    clod(-.69, .45, .23, .18, .13, false);
  }

  const seam = (spent: boolean) => {
    const cut = spent ? .49 : 0;
    const rows = [
      floor, contour(.09, 1.2, .82, -.22, cut * .37), contour(.25, 1.12, .74, -.2, cut),
      contour(.33, 1.01, .63, -.21, cut), contour(.48, .99, .61, -.21, cut), lip,
    ];
    const fresh = ['#51423a', '#74827d', '#abb5a6', '#8e9ea1', '#55646b'];
    const hollow = ['#544039', '#674e43', '#76584c', '#4d3935', '#35292a'];
    const soil = ['#564138', '#81563e', '#b78356', '#925b3c', '#784734'];
    if (close && !spent) {
      // A pinched light line at the wet edge and a second dark vein that
      // disappears under the slump on the right.
      rows.splice(4, 0, contour(.39, .996, .642, -.21, cut), contour(.416, .988, .624, -.21, cut));
      rows.splice(2, 0, contour(.207, 1.106, .72, -.2, cut));
      fresh.splice(4, 0, '#c1c7b3', '#78878b');
      fresh.splice(2, 0, '#54605b');
      soil.splice(4, 0, '#c59466', '#8b6046');
      soil.splice(2, 0, '#634739');
    }
    const wet = (i: number, j: number) => cos(angle(j + .5)) > -.57 + .12 * sin(i * 1.7) + .08 * i;
    b.grid(rows, (i, j) => (wet(i, j) ? (spent ? hollow : fresh) : soil)[i],
      (i, j) => wet(i, j) ? clay : earth, { kind: KIND.SOIL });
    if (close) {
      // Anchor torn brush strokes to the exact folds of the ledge. The
      // dry fissures fork across the beds, wet glints run with the grain.
      const pen = rng(9427);
      const stroke = (path: Vector3[], width: Vector3, tone: string) => {
        const ribbon = path.map((p, k) => [-1, 1].map(side =>
          p.clone().addScaledVector(width, side * (.05 + sin(PI * k / (path.length - 1))))));
        b.grid(ribbon, () => tone, () => THIN, { kind: KIND.PLAIN });
      };
      const surface = (i: number, j: number, along: number) => {
        const a = angle(j + along);
        return rows[i][j].clone().lerp(rows[i][j + 1], along)
          .add(new Vector3(-.006 * sin(a), .003, .006 * cos(a)));
      };
      for (const j of [1, 5, 8, 13, 20, 23, 28, 31]) {
        const start = .36 + .34 * pen();
        const path = rows.slice(1, -1).map((_, i) => surface(i + 1, j, start + .23 * sin(2 * i + j)));
        const width = new Vector3(cos(angle(j)), 0, sin(angle(j))).multiplyScalar(.009);
        stroke(path, width, spent || !wet(3, j) ? '#452f29' : '#344449');
        stroke([path[2], surface(2, j, .83), surface(1, j, .96)], width, '#433c35');
      }
      if (!spent) {
        for (let j = 0; j < count; j++) {
          const wetEdge = wet(3, j);
          for (const i of [3, 6]) {
            const t = pen() * .65;
            const mid = surface(i, j, t + .17);
            const end = surface(i, j, t + .34);
            const tint = wetEdge ? (i === 3 ? '#dce0c5' : '#f5e5bd') : '#e3ad61';
            stroke([surface(i, j, t), mid, end], new Vector3(0, .004, .007), tint);
          }
        }
      }
    }
    if (!spent) {
      clod(-.39, .55, .31, .26, .21, true);
      clod(.65, .36, .25, .27, .27, true);
      if (close) {
        clod(-.13, .62, .18, .16, .12, true);
        clod(.42, .54, .19, .19, .15, true);
        clod(.61, .61, .12, .08, .09, true);
        clod(-.9, .22, .24, .21, .26, true);
      }
    }
  };
  if (close) seam(state);
  else {
    state.fresh(() => seam(false));
    state.spent(() => seam(true));
  }

  // Pool darker pigment under the turf, feather the foot into the trail
  // and let patches of warm light catch the higher ridges. Use local
  // coordinates so the washes join across the faces of a ledge.
  for (let k = start; k < b.p.length; k += 3) {
    const x = b.p[k], y = b.p[k + 1], z = b.p[k + 2];
    const ochre = sin(x * 13 + 7 * y + cos(z * 11)) * cos(14 * z - 4 * x);
    const shade = .14 * sin(11 * y + 7 * x - 3 * z) + .11 * cos(21 * z + x * 6);
    const stain = .15 * sin(33 * x + 13 * y) * cos(43 * y + 27 * z);
    const light = 1 + shade + stain + (y > .6 ? .12 : 0);
    const foot = y < 0 ? 1.68 : (y < .085 ? .52 : 1);
    b.c[k] = Math.min(1, b.c[k] * (light + ochre * .24) * foot);
    b.c[k + 1] = Math.min(1, b.c[k + 1] * (light + ochre * .1) * foot);
    b.c[k + 2] = Math.min(1, b.c[k + 2] * (light - ochre * .09) * foot);
  }
}
