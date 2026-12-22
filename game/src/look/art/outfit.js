import {
  T,
  K,
  moved,
  sides,
  half,
  nextId,
  twig,
  rod,
  ring,
  stud,
  sheet,
  disc,
  oval,
  shift,
  pointBetween,
  loft,
  gold,
  red,
  straw,
  plain,
  cloth,
} from './drawing.js';
import { PAL } from '../b2/palette.js';
import { lantern } from './equipment.js';
import { cedar, tea, cream, honey, iron, flag, wood, tin, paint, flat, up } from './kit.js';

import { FINISHES } from '../../data/finishes.ts';

const lake = '#236466',
  pine = '#22474a',
  canvas = '#f8e7bf',
  brass = '#d88924',
  rope = '#824a26';
const range = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);
const stay = (b, pts, id, r = 0.009) => rod(b, pts, r, rope, id, K.ROPE, 7);

// Clip each piece of the motif to the cloth facets. The drawing follows
// the curve of the cloth even when we look straight down the boom.
function paintOnSail(b, id, mesh) {
  // Carry the fabric normals across the paint so fine folds don't pick
  // up a second set of hatch marks where the motif crosses a seam.
  const faces = [],
    normals = new Map();
  for (const [i, row] of mesh.entries())
    for (const [j, p] of row.entries()) {
      const v = (q) => new T.Vector3(...q);
      const dy = v(mesh[Math.min(i + 1, mesh.length - 1)][j]).sub(v(mesh[Math.max(0, i - 1)][j]));
      const dz = v(row[Math.min(j + 1, row.length - 1)]).sub(v(row[Math.max(0, j - 1)]));
      normals.set(p, dy.cross(dz).normalize());
    }
  const cross = (a, b, c) => (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
  function face(a, c, d) {
    // The grid walks up the mast, then aft along the foot.
    const area = cross(a, c, d);
    const along = ([y, z]) => [0, y, z];
    const distance = (p, q) => (v) => cross(p, q, along(v)) / area;
    faces.push({
      a,
      c,
      d,
      edges: [distance(c, d), distance(d, a), distance(a, c)],
      lo: Math.min(a[1], c[1], d[1]),
      hi: Math.max(a[1], c[1], d[1]),
    });
  }
  for (let i = 1; i < mesh.length; i++)
    for (let j = 1; j < mesh[i].length; j++) {
      const lo = mesh[i - 1],
        hi = mesh[i];
      face(lo[j - 1], hi[j - 1], lo[j]);
      face(hi[j - 1], hi[j], lo[j]);
    }
  function clip(poly, side) {
    const out = [];
    let a = poly[poly.length - 1],
      da = side(a);
    for (const q of poly) {
      const dq = side(q);
      if (da * dq < 0) out.push(pointBetween(a, q, da / (da - dq)));
      if (dq >= 0) out.push(q);
      a = q;
      da = dq;
    }
    return out;
  }
  return (rows, col, depth) => {
    const verts = [],
      shading = [];
    for (let i = 1; i < rows.length; i++) {
      const [y, x, w] = rows[i - 1],
        [h, z, r] = rows[i];
      const strip = [
        [y, x - w],
        [h, z - r],
        [h, z + r],
        [y, x + w],
      ];
      for (const { a, c, d, edges, lo, hi } of faces) {
        if (h < lo || y > hi) continue;
        let poly = strip;
        for (const side of edges) {
          poly = clip(poly, side);
          if (poly.length < 3) break;
        }
        if (poly.length < 3) continue;
        const stamp = (q, s) => [a[0] * edges[0](q) + c[0] * edges[1](q) + d[0] * edges[2](q) + s * depth, ...q];
        const ns = poly.map((q) =>
          new T.Vector3()
            .addScaledVector(normals.get(a), edges[0](q))
            .addScaledVector(normals.get(c), edges[1](q))
            .addScaledVector(normals.get(d), edges[2](q))
            .normalize()
            .toArray(),
        );
        for (const s of sides) {
          const pts = poly.map((q) => stamp(q, s));
          for (let j = 2; j < pts.length; j++) {
            if (Math.abs(cross(pts[0], pts[j - 1], pts[j])) < 1e-10) continue;
            verts.push(...pts[0], ...pts[j - 1], ...pts[j]);
            shading.push(...ns[0], ...ns[j - 1], ...ns[j]);
          }
        }
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(shading, 3));
    b.add(geo, col, { id, ...plain });
  };
}

// The cut of the sail. The painted island and both faces of its sun are
// mapped to the same triangles as the sail, including the belly in the wind.
// Keep the motifs in sail coordinates. Each strip is cut against the same
// grid as the cloth so neither face detaches as the breeze fills it.
function insignia(patch, finish) {
  const { lake } = FINISHES[finish];
  const loon = finish === 'loon', pilot = finish === 'pilot';
  const ink = loon?'#12283b':pilot?'#99341d':'#182954';
  const disk=(x,y,w,h,col,d)=>patch(range(30).map((f)=>{const a=Math.PI*(f-.5)*.996;return [y+h*Math.sin(a),x,w*Math.cos(a)]}),col,d);
  if (loon) {
    disk(.95,3.025,.499,.497,'#f0a121',.010);
    // A common loon. Long bill and low back, red eye, two white bars on the neck.
    patch([[2.637,1.061,.388],[2.714,1.128,.549],[2.753,1.11,.628],[2.78,.982,.503],[2.838,.95,.391],[2.877,.914,.19]],ink,.013);
    patch([[2.74,.575,.118],[2.852,.606,.156],[2.976,.588,.101],[3.1,.55,.119],[3.194,.551,.096]],ink,.0146);
    disk(.523,3.136,.157,.137,ink,.015);
    patch([[3.066,.46,.083],[3.119,.31,.234],[3.165,.47,.095]],ink,.0158);
    disk(.466,3.156,.038,.032,'#f74722',.018);
    for(let j=0;j<2;j++)patch([[2.923+j*.058,.611,.101],[2.954+j*.058,.605,.105]],canvas,.018);
    for(let j=0;j<5;j++)disk(.864+j*.105,2.805-j*.014,.031,.023,canvas,.017);
  }
  if (pilot) {
    disk(.925,3,.527,.529,'#ffb124',.0106);
    // Vintage aircraft seen in plan, poised above the waves.
    const main='#1d3443';
    patch([[2.555,.913,.041],[2.955,.914,.088],[3.192,.913,.105],[3.37,.913,.093],[3.477,.914,.059],[3.5,.915,.005]],main,.0154);
    patch([[2.988,.913,.108],[3.032,.913,.473],[3.113,.913,.851],[3.18,.913,.828],[3.195,.913,.079]],main,.0154);
    patch([[2.565,.914,.083],[2.60,.914,.272],[2.68,.914,.27],[2.702,.914,.061]],main,.0154);
    patch([[3.293,.914,.326],[3.32,.914,.23]],main,.015);
    for(const k of [-1,1]){
      const x=.913+k*.59;
      patch([[3.095,x,.046],[3.18,x,.047]],canvas,.019);
      const f=.914+k*.211;
      patch([[2.775,f,.032],[3.044,f,.036]],ink,.0148);
    }
  }
  if (finish === 'bell') {
    disk(.962,3.014,.523,.502,'#31527d',.010);
    for (const [x,y,w] of [[1.55,3.363,.12],[.3,3.139,.175],[1.63,2.915,.093],[.296,2.735,.068]]) {
      patch([[y-w,x,.001],[y-w*.2,x,.022],[y,x,w*.82],[y+w*.2,x,.022],[y+w,x,.001]],'#eeaa2d',.0124);
    }
    disk(.941,3.34,.09,.097,'#ffba3c',.0125);
    disk(.94,2.672,.104,.102,'#f78e29',.0126);
    patch([[2.695,.946,.426],[2.77,.944,.416],[2.862,.942,.309],[3.153,.941,.25],[3.237,.941,.196],[3.292,.941,.112],[3.31,.941,.04]],'#ffba36',.0148);
    patch([[2.77,.944,.404],[2.815,.944,.349]],'#a64624',.017);
    patch([[2.89,.825,.034],[3.13,.822,.031],[3.211,.843,.012]],'#ffeeba',.0168);
  }
  for (const [i,w] of [.72,.45,.25].entries())patch([[2.55-i*.089,1.022+.097*i,w],[2.596-i*.09,1.042+.097*i,w*.94]],pilot?'#225963':lake,.022);
}

function sail(b, id, finish) {
  const { lake, trim: scarlet } = FINISHES[finish];
  const edge = [0, 0.023, 0.062, 0.093, 0.126, 0.228, 0.35, 0.52, 0.69, 0.843, 0.935, 0.974, 1];
  const columns = range(22);
  function uv(u, v) {
    const z = 0.092 + (2.463 - 0.889 * v) * u;
    return [
      0.051 + 0.112 * z - 0.394 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI),
      1.859 + 0.087 * z + v * (1.518 + 0.431 * z),
      z - 0.4,
    ];
  }
  const mesh = edge.map((v) => columns.map((u) => uv(u, v)));
  sheet(b, mesh, (i) => [scarlet, canvas, scarlet, lake, canvas, '#fff0ce', canvas, '#fff0ce', canvas, '#fff0ce', scarlet, canvas][i], id);
  for (const i of [4, 5, 7, 9, 10]) rod(b, mesh[i], 0.004, '#bb8552', id, K.ROPE, 25, 4);
  for (const u of [0, 1])
    rod(
      b,
      edge.map((v) => uv(u, v)),
      0.016,
      honey,
      id,
      K.ROPE,
      15,
    );
  for (const v of [0, 1])
    twig(b, shift(uv(0, v), -0.055, v ? 0.02 : -0.06, -0.049), shift(uv(1, v), 0, v ? 0.021 : -0.059, 0.101), 0.047, 0.033, cedar, {
      id,
      ...wood,
    });
  for (const t of range(8)) {
    const hoop = uv(0, t);
    ring(b, [0, hoop[1], -0.367], 0.082, 0.013, iron, id, up, [1, 1.214, 1], K.METAL);
    for (const v of [0, 1]) {
      const q = uv(t, v);
      ring(b, shift(q, 0, v ? 0.026 : -0.034, 0), 0.057, 0.009, rope, id, [0, half, 0]);
    }
  }
  const patch = paintOnSail(b, id, mesh);
  if (finish !== 'pines') return insignia(patch, finish);
  const sun = range(24).map((f) => {
    const a = Math.PI * (f - 0.5) * 0.997;
    return [2.964 + 0.481 * Math.sin(a), 1.158, 0.481 * Math.cos(a)];
  });
  patch(sun, '#e35528', 0.0115);
  for (const [x, h, w] of [
    [0.734, 0.394, 0.161],
    [0.953, 0.79, 0.233],
    [1.267, 0.518, 0.153],
  ]) {
    const y = 2.627;
    patch(
      [
        [y - 0.032, x, 0.023],
        [y + h * 0.84, x, 0.017],
      ],
      pine,
      0.0145,
    );
    for (let j = 0; j < 3; j++) {
      const a = y + h * (0.106 + 0.226 * j),
        q = w * (1 - j * 0.215);
      patch(
        [
          [a, x, q],
          [a + 0.085 * h, x, q * 0.625],
          [a + h * 0.438, x, 0.002],
        ],
        pine,
        0.0164 + j * 0.0016,
      );
    }
  }
  patch(
    [
      [2.556, 1.091, 0.682],
      [2.589, 1.056, 0.614],
      [2.661, 1.023, 0.337],
      [2.678, 0.978, 0.126],
    ],
    pine,
    0.0229,
  );
  for (let k = 0; k < 3; k++) {
    const y = 2.497 - k * 0.065,
      c = 1.091 + k * 0.122,
      w = 0.391 - k * 0.096;
    patch(
      [
        [y - 0.014, c, w],
        [y + 0.017, c, w * 0.944],
      ],
      lake,
      0.0172,
    );
  }
}

export function mast(b, hull) {
  const id = nextId(),
    z = -0.4;
  twig(b, [0, hull.floor, z], [0, 4.563, z], 0.067, 0.037, cedar, { id, ...wood });
  for (const y of [0.368, 0.509, 1.796, 3.396, 4.291, 4.49]) disc(b, [0, y, z], 0.082 - 0.005 * y, 0.092, iron, id, flat);
  oval(b, gold, [0, 4.586, z], [0.078, 0.096, 0.078], id);
  const rail = hull.gunwale(z) + 0.034;
  b.box(hull.halfBeam(z) * 2 + 0.085, 0.051, 0.095, tea, { pos: [0, rail, z], ...wood });
  for (const s of sides) {
    const x = s * hull.halfBeam(z);
    stay(
      b,
      [
        [0, 3.854, z],
        [x, rail, z],
      ],
      nextId(),
      0.01,
    );
    b.box(0.098, 0.083, 0.113, iron, { pos: [x, rail, z], ...tin });
    stud(b, [x, rail + 0.044, z], 0.018, nextId());
  }
  const bow = hull.bow * 0.974;
  stay(
    b,
    [
      [0, 4.418, z],
      [-0.082, hull.gunwale(bow) + 0.052, bow],
    ],
    nextId(),
  );
  stay(
    b,
    [
      [-0.047, 0.795, z],
      [0, 4.332, z],
    ],
    id,
  );
  for (let i = 0; i < 4; i++)
    ring(b, [-0.072 - i * 0.013, 0.805, z], 0.103, 0.012, straw, id, [0, half, 0.023 * i], [0.72, 1.12, 1], K.ROPE);
  b.box(0.181, 0.122, 0.189, iron, { pos: [0, 1.824, z + 0.036], ...tin });
}
export function rigSail(b, furled, finish = 'pines') {
  const id = nextId(),
    z = -0.4;
  if (!furled) {
    sail(b, nextId(), finish);
    stay(
      b,
      [
        [0.231, 4.253, 1.241],
        [0.147, 4.456, 0.433],
        [0, 4.516, -0.4],
      ],
      id,
      0.013,
    );
  } else {
    const a = [0.01, 1.812, -0.387],
      q = [0.335, 2.033, 2.233];
    twig(b, a, q, 0.049, 0.037, honey, { id, ...wood });
    twig(b, shift(a, 0, 0.206), shift(pointBetween(a, q, 0.682), 0, 0.192), 0.043, 0.037, cedar, { id, ...wood });
    const roll = (t) => shift(pointBetween(a, q, t), 0, 0.113, 0);
    for (let i = 0; i < 13; i++) {
      const p = roll(0.057 + 0.07 * i);
      oval(b, i === 1 || i === 11 ? FINISHES[finish].flag : i % 2 ? canvas : '#e1c482', p, [0.117, 0.108, 0.205], id, [-0.085, 0.126, 0], 11);
    }
    for (const t of [0.199, 0.49, 0.837]) {
      const p = roll(t);
      for (const k of [-1, 0, 1]) ring(b, shift(p, 0, 0, 0.023 * k), 0.136, 0.013, tea, id, [0, 0.124, 0], [1, 1.122, 1], K.ROPE);
    }
    stay(
      b,
      [
        [0, 4.491, z],
        [0.191, 2.151, 1.24],
      ],
      id,
    );
  }
}
// The pole and bail are drawn relative to the deck, even on a shorter bow.
export function bowLight(b, mount, deck, lit) {
  const id = nextId();
  moved(b, [0, deck - 0.554, mount + 2.929], flat, () => {
    // Bow lamp. A shepherd's crook clears the stay and holds the bail.
    b.box(0.312, 0.076, 0.139, tea, { pos: [0, 0.554, -2.929], ...wood });
    b.cyl(0.055, 0.065, 0.257, iron, { pos: [0.062, 0.443, -2.921], ...tin }, 8);
    for (const x of [-0.117, 0.117]) b.bolt(x, 0.592, -2.92, brass, 0.018);
    for (const y of [0.646, 0.673, 0.7]) ring(b, [0.062, y, -2.921], 0.052, 0.009, straw, nextId(), up, undefined, K.ROPE);
    twig(b, [0.062, 0.527, -2.921], [0.062, 1.793, -2.921], 0.042, 0.037, honey, { id, ...wood });
    rod(
      b,
      [
        [0.062, 1.721, -2.921],
        [0.062, 1.97, -2.984],
        [0.061, 2.011, -3.238],
        [0.061, 1.889, -3.346],
      ],
      0.027,
      iron,
      id,
      K.METAL,
    );
    ring(b, [0.061, 1.864, -3.346], 0.056, 0.013, gold, id, [0, half, 0]);
    for (const y of [0.633, 1.737]) disc(b, [0.062, y, -2.921], 0.055, 0.076, iron, id, flat);
    moved(b, [0.061, 1.242, -3.346], [0, -half, 0], () => lantern(b, 0, 0, 0, lit, lit ? 1 : 0));
  });
}

// A shallow arched canvas roof on two hoops. Roll the sides up so the
// stern paddler can still see and work the paddle over the rail.
export function awning(b, hull, fore, aft, top, finish = 'pines') {
  const { lake, trim, bands } = FINISHES[finish];
  const edge = finish === 'pines' ? red : trim;
  const id = nextId();
  const at = (z, u) => {
    const t = u * Math.PI;
    const x = hull.halfBeam(z) + 0.035,
      y = hull.gunwale(z) + 0.02;
    return [x * Math.cos(t), y + (top - y) * Math.sin(t), z];
  };
  const sample = (t, u) => {
    const p = at(fore - 0.032 + t * (aft - fore + 0.064), 0.254 + 0.492 * u);
    return shift(p, 0.037 * Math.cos(u * Math.PI), 0.036 - 0.037 * Math.sin(t * Math.PI), 0);
  };
  const cuts = [0, 0.054, 0.112, 0.145, 0.331, 0.359, 0.606, 0.638, 0.828, 0.86, 0.912, 0.956, 1];
  sheet(
    b,
    cuts.map((t) => range(16).map((u) => sample(t, u))),
    (i) => [edge, canvas, lake, bands[0], canvas, bands[1], canvas, bands[2], lake, canvas, edge, trim][i],
    id,
  );
  for (const u of [0, 1]) {
    const a = sample(0, u),
      q = sample(1, u);
    twig(b, a, q, 0.068, 0.053, lake, { id, ...cloth }, 9);
    for (const t of [0.109, 0.861]) ring(b, pointBetween(a, q, t), 0.068, 0.013, tea, id);
    for (const z of [fore, aft]) stay(b, [at(z, u), sample(z === fore ? 0.02 : 0.976, u)], id);
  }
}

export function radio(b, x, y, z) {
  const id = nextId();
  b.box(0.64, 0.056, 0.322, tea, { pos: [x - 0.034, y - 0.015, z], ...wood });
  moved(b, [x, y + 0.164, z], [0, -half, 0], () => {
    b.box(0.282, 0.286, 0.432, lake, { id, ...paint });
    for (const s of sides) {
      const face = nextId();
      b.box(0.292, 0.244, 0.024, cream, { pos: [0, 0, s * 0.223], id: face, ...paint });
      for (let i = 0; i < 4; i++) b.box(0.244, 0.017, 0.024, iron, { pos: [0, 0.094 - i * 0.03, s * 0.234], id: face, ...plain });
      for (const x of [-0.081, 0.081]) disc(b, [x, -0.063, s * 0.254], 0.042, 0.049, iron, face);
    }
    rod(
      b,
      [
        [-0.107, 0.135, 0.13],
        [-0.103, 0.216, 0.13],
        [0.113, 0.216, 0.13],
        [0.113, 0.137, 0.13],
      ],
      0.016,
      iron,
      id,
    );
  });
  // The tuning scale, stations and a pair of ivory dials face aft.
  b.box(0.267, 0.187, 0.017, cream, { pos: [x + 0.041, y + 0.159, z + 0.145], ...paint });
  b.box(0.244, 0.072, 0.016, iron, { pos: [x + 0.041, y + 0.19, z + 0.157], ...paint });
  for (let i = -6; i <= 6; i++)
    b.box(0.007, i % 3 ? 0.018 : 0.038, 0.009, i === -1 ? red : cream, { pos: [x + 0.041 + i * 0.017, y + 0.19, z + 0.168], ...plain });
  for (const d of [-0.047, 0.129]) {
    disc(b, [x + d, y + 0.109, z + 0.159], 0.032, 0.025, iron, nextId());
    disc(b, [x + d, y + 0.109, z + 0.174], 0.022, 0.012, gold, nextId());
  }
  moved(b, [x, y - 0.473, z - 2.569], flat, () => {
    twig(b, [0.166, 0.742, 2.594], [0.166, 2.784, 2.594], 0.028, 0.016, iron, { id, ...tin });
    for (let i = 0; i < 3; i++) {
      const d = 0.388 - 0.079 * i;
      twig(b, [0.16, 2.122 + 0.213 * i, 2.594 - d], [0.164, 2.122 + 0.213 * i, 2.594 + d], 0.016, 0.017, iron, { id, ...tin });
    }
    oval(b, red, [0.166, 2.784, 2.594], [0.044, 0.052, 0.044], id);
  });
}
export function pennant(b, x, y, z, finish = 'pines') {
  moved(b, [x, y - 1.658, z - 3.061], flat, () => {
    moved(b, [0, 1.658, 3.061], [0, -half, 0], () => flag(b, 0.762, 0.316, FINISHES[finish].flag, cream));
  });
}

// A hollowed cedar log to port and three salvaged drums to starboard.
// Both wear the expedition's vermilion bands and pale pinstriping.
export function float(b, x) {
  const id = nextId();
  moved(b, [x, 0, 0], [half, 0, 0], () => {
    if (x > 0) {
      for (const z of [-1.12, 0, 1.12]) {
        const barrel = nextId();
        const rim = (offset, r, thickness, col) => disc(b, [0, z + offset, -0.02], r, thickness, col, barrel, flat, K.METAL, 14);
        rim(0, 0.197, 1.08, PAL.barrelBlue);
        for (const sign of sides) {
          rim(sign * 0.525, 0.207, 0.032, lake);
          rim(sign * 0.346, 0.204, 0.082, red);
          rim(sign * 0.38, 0.207, 0.016, cream);
          rim(sign * 0.315, 0.207, 0.016, cream);
          rim(sign * 0.539, 0.173, 0.014, '#49677a');
          disc(b, [0.072, z + sign * 0.55, -0.09], 0.028, 0.018, brass, barrel, flat, K.METAL, 8);
        }
      }
      return;
    }
    const profile = [
      [-1.901, 0.016, -0.289],
      [-1.712, 0.119, -0.167],
      [-1.279, 0.187, -0.051],
      [-0.819, 0.197, 0],
      [0.861, 0.197, 0],
      [1.241, 0.182, -0.034],
      [1.613, 0.105, -0.141],
      [1.77, 0.015, -0.211],
    ];
    loft(
      b,
      '#8d6d4d',
      profile.map(([z, r, y]) => [z, r, r * 0.853, y]),
      { id, kind: K.WOOD, sides: 12 },
    );
    for (const sign of sides) {
      const seam = (t) => profile.map(([z, r, y]) => [sign * r * Math.cos(t), z, y + 0.855 * r * Math.sin(t)]);
      sheet(b, [seam(-0.567), seam(-0.267)], cream, id, K.PAINT);
      sheet(b, [seam(-0.267), seam(0.132), seam(0.485)], lake, id, K.PAINT);
    }
    rod(
      b,
      profile.map(([z, r, y]) => [0, z, y - r * 0.862]),
      0.033,
      cedar,
      id,
      K.WOOD,
      12,
    );
    for (const z of [-1.178, -0.537, 0.607, 1.196]) {
      const r = Math.abs(z) > 1 ? 0.196 : 0.206;
      disc(b, [0, z, r < 0.2 ? -0.034 : 0], r, 0.139, red, id, flat, K.PAINT, 14);
      for (const k of sides) ring(b, [0, z + k * 0.061, r < 0.2 ? -0.034 : 0], r, 0.012, cream, id, up);
    }
  });
}

export function chest(b, metal) {
  const id = nextId(),
    body = metal ? '#7e8789' : '#dd8c25';
  b.box(0.831, 0.373, 0.583, body, { pos: [0, 0.187, 0], id, ...(metal ? tin : wood) });
  b.box(0.856, 0.109, 0.603, metal ? '#89a59e' : '#ffb631', { pos: [0, 0.407, 0], id, ...paint });
  for (const x of [-0.323, 0.323]) {
    b.box(0.064, 0.463, 0.623, tea, { pos: [x, 0.234, 0], ...tin });
    for (const z of [-0.316, 0.316]) for (const y of [0.053, 0.405]) stud(b, [x, y, z], 0.02, nextId(), gold);
  }
  for (const s of sides) {
    b.box(0.136, 0.157, 0.04, iron, { pos: [0, 0.327, s * 0.308], ...tin });
    disc(b, [0, 0.321, 0.335 * s], 0.039, 0.028, gold, id);
    rod(
      b,
      [
        [-0.141, 0.184, 0.292 * s],
        [-0.115, 0.102, 0.364 * s],
        [0.118, 0.102, 0.364 * s],
        [0.142, 0.184, 0.292 * s],
      ],
      0.018,
      brass,
      id,
      K.METAL,
    );
  }
}

export function freight(b) {
  // Strapped blanket and weatherproof sack, beside the cargo rack's provisions.
  for (const x of [-0.292, 0, 0.292]) b.box(0.208, 0.067, 0.668, cedar, { pos: [x, 0.029, 0], ...wood });
  b.box(0.603, 0.262, 0.557, '#73844e', { pos: [0, 0.196, 0], ...cloth });
  const id = nextId();
  for (const x of [-0.201, 0.201]) b.box(0.048, 0.276, 0.572, tea, { pos: [x, 0.196, 0], id, ...cloth });
  for (let i = 0; i < 2; i++) {
    const y = 0.388 + 0.118 * i;
    b.box(0.62, 0.108, 0.531, i ? canvas : '#d28f32', { pos: [0, y, 0], id, ...cloth });
    for (const x of [-0.21, 0.21]) b.box(0.052, 0.116, 0.55, i ? red : tea, { pos: [x, y, 0], id, ...cloth });
  }
}
